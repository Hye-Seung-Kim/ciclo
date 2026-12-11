/**
 * Ciclo API server (Node ≥ 22 runs this TypeScript file directly; one dependency, the Anthropic SDK).
 *
 *   POST /api/ask      Ask Ciclo → IBM watsonx.ai chat (Granite) grounded in the rider's battery summary,
 *                      with Anthropic Claude as an optional second text backend (see AI_TEXT).
 *   GET  /api/health   Which backend is active.
 *   *                  In production, serves the built app from ../dist.
 *
 * Env (.env in the project root, see .env.example):
 *   WATSONX_APIKEY, WATSONX_PROJECT_ID, WATSONX_URL (e.g. https://us-south.ml.cloud.ibm.com), WATSONX_MODEL
 *   ANTHROPIC_API_KEY, ANTHROPIC_MODEL (default claude-opus-5-5): optional, for Ask and insights only
 *   AI_TEXT: text backends in the order tried, default "watsonx,claude" (Claude answers only if watsonx fails)
 * Without credentials the server answers from built-in rules (source: "rules") so the demo still works.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

const PORT = Number(process.env.PORT ?? 8787);
const APIKEY = process.env.WATSONX_APIKEY ?? process.env.WATSONX_API_KEY ?? "";
const PROJECT_ID = process.env.WATSONX_PROJECT_ID ?? "";
const WX_URL = (process.env.WATSONX_URL ?? "https://us-south.ml.cloud.ibm.com").replace(/\/$/, "");
const MODEL = process.env.WATSONX_MODEL ?? process.env.WATSONX_MODEL_ID ?? "ibm/granite-4-h-small";
const WX_VERSION = process.env.WATSONX_VERSION ?? "2024-10-08";
/** Vision model for reading battery labels (must support image_chat in your watsonx project). */
const VISION_MODEL = process.env.WATSONX_VISION_MODEL ?? "mistralai/mistral-small-3-1-24b-instruct-2503";
/** Tried in order when a model is rate-limited (free plans cap concurrent requests per model). */
const VISION_MODELS = [VISION_MODEL, "meta-llama/llama-4-maverick-17b-128e-instruct-fp8", "mistralai/mistral-medium-2505"].filter((m, i, a) => a.indexOf(m) === i);
const HAS_WATSONX = Boolean(APIKEY && PROJECT_ID);
const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";
const claude = process.env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 30_000, maxRetries: 1 }) : null;
type TextBackend = "watsonx" | "claude";
/** Text backends for Ask and insights, in the order tried; only the ones with credentials. Label/charger scans stay on watsonx. */
const TEXT_ORDER = (process.env.AI_TEXT ?? "watsonx,claude")
  .split(",")
  .map((p) => p.trim())
  .filter((p, i, a): p is TextBackend => a.indexOf(p) === i && ((p === "watsonx" && HAS_WATSONX) || (p === "claude" && claude !== null)));
const DIST = fileURLToPath(new URL("../dist/", import.meta.url));

type Ctx = {
  tempF: number;
  units: "mi" | "km";
  language: string;
  shift: { start: string; end: string };
  session: string;
  plan: { covered: number; short: number; advice: string };
  batteries: {
    id: string; level: number; health: number; status: string; safetyMark: string; chargeCount: number; made: string;
    drainingFaster: boolean; hoursLeft: number; milesPerFullCharge: number; replaceAround: string; recalled: boolean;
  }[];
  recentOvernightCharges: number;
};
type Answer = {
  text: string;
  emergency?: boolean;
  stats?: { label: string; value: string; note?: string }[];
  links?: { label: string; to: string }[];
  source: Source;
};
type Source = TextBackend | "rules";

/* ---------------- watsonx.ai ---------------- */

let token: { value: string; exp: number } | null = null;
async function iamToken(): Promise<string> {
  if (token && token.exp - 60_000 > Date.now()) return token.value;
  const res = await fetch("https://iam.cloud.ibm.com/identity/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "urn:ibm:params:oauth:grant-type:apikey", apikey: APIKEY }),
  });
  if (!res.ok) throw new Error(`IAM ${res.status}`);
  const j = (await res.json()) as { access_token: string; expiration: number };
  token = { value: j.access_token, exp: j.expiration * 1000 };
  return token.value;
}

const LANG: Record<string, string> = { en: "English", ko: "Korean", es: "Spanish", zh: "Chinese", bn: "Bengali", fr: "French", ar: "Arabic" };

function systemPrompt(ctx: Ctx): string {
  return [
    "You are Ciclo, a battery assistant for e-bike delivery riders in New York City.",
    "Answer in 2–4 short sentences, plain words, no markdown. Speak in work units (hours, deliveries, miles), not just percentages.",
    `Reply in ${LANG[ctx.language] ?? "English"} unless the rider writes in another language; then match the rider.`,
    "Only use the rider data below. If the data does not answer the question, say what you don't know.",
    "You give practical guidance, not a safety guarantee. For any sign of smoke, fire, heat, swelling, hissing or a burning smell:",
    "tell them to stop, move away from the battery, get outside and call 911. Never tell anyone a damaged battery is safe.",
    "Recommend certified packs (UL 2849 or UL 2271) and never suggest throwing lithium batteries in the trash.",
    "Facts about this rider (computed by the app; trust them over your own arithmetic):",
    ...facts(ctx),
  ].join("\n");
}

/** Plain-language facts so the model doesn't have to interpret raw fields (it confused hours with deliveries). */
function facts(ctx: Ctx): string[] {
  const u = ctx.units === "km" ? "km" : "mi";
  const k = ctx.units === "km" ? 1.609 : 1;
  const lines = [
    `- Weather: ${ctx.tempF}°F${ctx.tempF <= 32 ? " (cold: about 20% less range today)" : ""}.`,
    `- Shift today: ${ctx.shift.start} to ${ctx.shift.end} (${ctx.plan.covered + ctx.plan.short} hours long).`,
    ctx.plan.short > 0
      ? `- Today's plan: the batteries cover ${ctx.plan.covered} hours of riding, which is ${ctx.plan.short} hours SHORT of the shift. App advice: ${ctx.plan.advice}.`
      : `- Today's plan: the batteries cover the whole shift (${ctx.plan.covered} hours).`,
    `- Right now the rider is ${ctx.session === "riding" ? "riding" : ctx.session === "charging" ? "charging a battery" : "not riding"}.`,
  ];
  for (const b of ctx.batteries) {
    lines.push(
      `- Battery ${b.id}: ${b.level}% charged now, about ${b.hoursLeft} hours of riding left before the 20% reserve. ` +
        `A full charge goes about ${Math.round(b.milesPerFullCharge * k)} ${u}. Health ${b.health}% after ${b.chargeCount} charges` +
        `${b.drainingFaster ? ", losing health faster than usual" : ""}. Safety mark: ${b.safetyMark}. ` +
        `Replace around ${b.replaceAround}.${b.status === "stopped" ? " The rider stopped using it." : ""}${b.recalled ? " It is RECALLED: do not use it." : ""}`,
    );
  }
  lines.push(`- Charged overnight ${ctx.recentOvernightCharges} times recently (leaving it on after full adds wear).`);
  return lines;
}

type Msg = { role: "user" | "assistant"; content: string };

async function watsonxChat(system: string, messages: Msg[], maxTokens: number): Promise<string> {
  const access = await iamToken();
  const res = await fetch(`${WX_URL}/ml/v1/text/chat?version=${WX_VERSION}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ model_id: MODEL, project_id: PROJECT_ID, messages: [{ role: "system", content: system }, ...messages], max_tokens: maxTokens, temperature: 0.2 }),
  });
  if (!res.ok) throw new Error(`watsonx ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = j.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("watsonx: empty answer");
  return text;
}

async function claudeChat(system: string, messages: Msg[]): Promise<string> {
  // Claude needs the conversation to start with the rider.
  const first = messages.findIndex((m) => m.role === "user");
  const res = await claude!.beta.messages.create({
    model: CLAUDE_MODEL,
    // Thinking is always on for this model and counts toward max_tokens; length is set by the prompt.
    max_tokens: 4000,
    output_config: { effort: "low" }, // short chat answers: low effort keeps them fast
    // If Claude declines on a safety classifier, the API retries on a fallback model inside the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages: messages.slice(first < 0 ? messages.length : first),
  });
  if (res.stop_reason === "refusal") throw new Error(`claude refused (${res.stop_details?.category ?? "unknown"})`);
  const text = res.content
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("")
    .trim();
  if (!text) throw new Error(`claude: empty answer (${res.stop_reason})`);
  return text;
}

/** First backend that answers, in TEXT_ORDER; null when none is configured or all failed (caller uses rules). */
async function generate(system: string, messages: Msg[], maxTokens: number, tag: string): Promise<{ text: string; source: TextBackend } | null> {
  for (const backend of TEXT_ORDER) {
    try {
      const text = backend === "watsonx" ? await watsonxChat(system, messages, maxTokens) : await claudeChat(system, messages);
      return { text, source: backend };
    } catch (e) {
      const err = e as Error;
      const detail = e instanceof Anthropic.APIError ? `claude ${e.status}: ${err.message.slice(0, 200)}` : err.message;
      console.warn(`[${tag}] ${backend} failed:`, detail);
    }
  }
  return null;
}

/* ---------------- Grounding: stats and links computed from the rider's data ---------------- */

function mentioned(q: string, ctx: Ctx) {
  const m = q.match(/\b([A-H])\b/);
  return ctx.batteries.find((b) => b.id === m?.[1]) ?? ctx.batteries.find((b) => b.drainingFaster) ?? ctx.batteries[0];
}
const dist = (mi: number, ctx: Ctx) => (ctx.units === "km" ? `${Math.round(mi * 1.609)} km` : `${Math.round(mi)} mi`);
const monthName = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

function extras(q: string, ctx: Ctx): Pick<Answer, "stats" | "links"> {
  const b = mentioned(q, ctx);
  if (!b) return {};
  if (/dying|drain|faster|range|health|replace|old|new/i.test(q)) {
    const nominal = Math.round(b.milesPerFullCharge / (b.health / 100) / (b.drainingFaster ? 0.7 : 1));
    return {
      stats: [
        { label: "when new", value: dist(nominal, ctx) },
        { label: "now", value: dist(b.milesPerFullCharge, ctx), note: `-${Math.max(0, 100 - Math.round((b.milesPerFullCharge / nominal) * 100))}%` },
      ],
      links: [
        { label: `Open Battery ${b.id}`, to: `/batteries/${b.id}` },
        { label: "Plan replacement", to: `/calendar/get-ready/${b.id}` },
      ],
    };
  }
  if (/overnight|charg/i.test(q)) return { links: [{ label: "Charge log", to: `/batteries/${b.id}/charges` }] };
  return {};
}

/* ---------------- Built-in answers (no credentials, or watsonx unreachable) ---------------- */

function rulesAnswer(q: string, ctx: Ctx): string {
  const b = mentioned(q, ctx);
  if (/overnight/i.test(q))
    return `It works, but leaving a pack on the charger after it's full adds wear and heat. Charge where you can hear a smoke alarm, never by your bed or door, and unplug at full. You left a battery on overnight ${ctx.recentOvernightCharges} times recently.`;
  if (b && /dying|drain|faster/i.test(q))
    return `${b.id} now goes about ${dist(b.milesPerFullCharge, ctx)} on a full charge at ${ctx.tempF}°F. Its health is about ${b.health}% after ${b.chargeCount} charges${b.drainingFaster ? ", and it dropped faster this week" : ""}. It's fine for short shifts; plan to replace it around ${monthName(b.replaceAround)}.`;
  if (b && /replace|new battery|buy/i.test(q))
    return `${b.id} is at about ${b.health}% health. Most riders replace around 70%, which for ${b.id} is about ${monthName(b.replaceAround)}. When you do, pick a UL 2849 or UL 2271 pack with the same voltage, and drop the old one at a battery drop-off, never the trash.`;
  if (/cold|winter|snow|freez/i.test(q))
    return `At ${ctx.tempF}°F expect roughly 20% less range. Keep the spare pack warm in your bag, charge indoors at room temperature, and let a cold pack warm up before charging.`;
  if (/shift|today|enough|cover|last/i.test(q))
    return `Your packs cover about ${ctx.plan.covered} h of your ${ctx.shift.start}–${ctx.shift.end} shift${ctx.plan.short ? `, ${ctx.plan.short} h short` : ""}. ${ctx.plan.advice}.`;
  return `I can help with range, charging, swapping and when to replace a battery. Your packs: ${ctx.batteries.map((x) => `${x.id} ${x.level}%`).join(", ")}.`;
}

const EMERGENCY = /smok|fire|flame|burn|spark|hiss|swell|bulg|melt|smell|연기|불|타는|부풀/i;

async function handleAsk(body: { question?: string; history?: { role: string; text: string }[]; context?: Ctx }): Promise<Answer> {
  const q = String(body.question ?? "").slice(0, 1000);
  const ctx = body.context as Ctx;
  if (!q || !ctx) throw Object.assign(new Error("question and context required"), { status: 400 });
  if (EMERGENCY.test(q)) {
    return {
      emergency: true,
      source: "rules",
      text: "Get out now. Leave the room and close the door behind you. Call 911 once you are outside. Don't try to move it or put it out.",
    };
  }
  const grounded = extras(q, ctx);
  const messages: Msg[] = [
    ...(body.history ?? []).slice(-6).map((m) => ({ role: m.role === "assistant" ? ("assistant" as const) : ("user" as const), content: String(m.text) })),
    { role: "user", content: q },
  ];
  const ai = await generate(systemPrompt(ctx), messages, 300, "ask");
  return ai ? { ...ai, ...grounded } : { text: rulesAnswer(q, ctx), source: "rules", ...grounded };
}

/* ---------------- Label scan (watsonx vision) ---------------- */

type LabelFields = {
  capacityAh?: number;
  voltage?: number;
  wattHours?: number;
  made?: string; // YYYY-MM
  safetyMark?: "UL 2849" | "UL 2271" | "none" | "unknown";
  model?: string;
  maker?: string;
};
type ScanResult =
  | { ok: true; fields: LabelFields; missing: string[]; source: "watsonx" }
  | { ok: false; reason: "not-a-label" | "unreadable" | "no-model"; message: string };

const SCAN_PROMPT = `You read the specification label of an e-bike / e-scooter lithium battery pack from a photo.
Return ONLY a JSON object, no prose, with these keys:
{"isBatteryLabel": boolean, "capacityAh": number|null, "voltage": number|null, "wattHours": number|null,
 "made": "YYYY-MM"|null, "safetyMark": "UL 2849"|"UL 2271"|"none"|"unknown", "model": string|null, "maker": string|null}
Rules:
- isBatteryLabel is false if the photo is not a battery or battery label (for example a person, an ID card, a document, a screen).
- capacityAh: nominal capacity in Ah (convert mAh to Ah). voltage: nominal voltage in V (e.g. 36, 48, 52). wattHours: Wh if printed, else null.
- made: manufacture date as YYYY-MM if printed (look for MFG, Date, production date, or a date code), else null.
- safetyMark: "UL 2849" or "UL 2271" only if that standard number is printed on the label; "none" if the label is readable and shows neither; "unknown" if unclear.
- Do not guess values that are not visible. Use null instead.`;

function parseJsonLoose(text: string): Record<string, unknown> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
}
const num = (v: unknown) => (typeof v === "number" && isFinite(v) && v > 0 ? v : typeof v === "string" && parseFloat(v) > 0 ? parseFloat(v) : undefined);

async function handleScan(body: { image?: string }): Promise<ScanResult> {
  const image = String(body.image ?? "");
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(image)) throw Object.assign(new Error("image (data URL) required"), { status: 400 });
  if (!APIKEY || !PROJECT_ID) return { ok: false, reason: "no-model", message: "Label reading needs IBM watsonx.ai. Type the values in instead." };

  const raw = await visionJson(SCAN_PROMPT, image);
  if (!raw) return { ok: false, reason: "unreadable", message: "Couldn't read the label. Try again with less glare." };
  if (raw.isBatteryLabel === false) return { ok: false, reason: "not-a-label", message: "That doesn't look like a battery label." };

  const marks = ["UL 2849", "UL 2271", "none", "unknown"] as const;
  const mark = String(raw.safetyMark ?? "unknown").toUpperCase().replace(/\s+/g, " ");
  const fields: LabelFields = {
    capacityAh: num(raw.capacityAh),
    voltage: num(raw.voltage),
    wattHours: num(raw.wattHours),
    made: typeof raw.made === "string" && /^\d{4}-\d{2}$/.test(raw.made) ? raw.made : undefined,
    safetyMark: marks.find((m) => m.toUpperCase() === mark) ?? "unknown",
    model: typeof raw.model === "string" && raw.model.trim() ? raw.model.trim().slice(0, 40) : undefined,
    maker: typeof raw.maker === "string" && raw.maker.trim() ? raw.maker.trim().slice(0, 40) : undefined,
  };
  // Derive what the label implies: Wh = V × Ah.
  if (!fields.capacityAh && fields.wattHours && fields.voltage) fields.capacityAh = Math.round((fields.wattHours / fields.voltage) * 10) / 10;
  if (!fields.capacityAh && !fields.voltage) return { ok: false, reason: "unreadable", message: "Couldn't find the capacity or voltage on the label." };
  const missing = (["capacityAh", "voltage", "made"] as const).filter((k) => fields[k] == null);
  return { ok: true, fields, missing, source: "watsonx" };
}

/* ---------------- Charger label (watsonx vision) ---------------- */

const CHARGER_PROMPT = `You read the label of a lithium battery charger (e-bike / scooter charger brick) from a photo.
Return ONLY JSON: {"isChargerLabel": boolean, "outputV": number|null, "outputA": number|null, "inputV": string|null, "safetyMark": string|null}
- outputV / outputA: the OUTPUT (DC) rating, e.g. "Output: 54.6V ⎓ 2A" → 54.6 and 2. Not the input (100-240V AC).
- isChargerLabel is false if this is not a charger label (for example a battery label, a person, a document).
- Do not guess. Use null when not visible.`;

async function visionJson(prompt: string, image: string, maxTokens = 300): Promise<Record<string, unknown> | null> {
  const access = await iamToken();
  for (const model of VISION_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(`${WX_URL}/ml/v1/text/chat?version=${WX_VERSION}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          model_id: model,
          project_id: PROJECT_ID,
          max_tokens: maxTokens,
          temperature: 0,
          messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: image } }] }],
        }),
      });
      if (res.ok) {
        const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        return parseJsonLoose(j.choices?.[0]?.message?.content ?? "");
      }
      const body = (await res.text()).slice(0, 200);
      console.warn(`[vision] ${model} ${res.status} ${body}`);
      if (res.status !== 429 && res.status < 500) return null;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
    }
  }
  return null;
}

async function handleChargerScan(body: { image?: string }) {
  const image = String(body.image ?? "");
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(image)) throw Object.assign(new Error("image (data URL) required"), { status: 400 });
  if (!APIKEY || !PROJECT_ID) return { ok: false, reason: "no-model", message: "Label reading needs IBM watsonx.ai. Type the output in instead." };
  const raw = await visionJson(CHARGER_PROMPT, image);
  if (!raw) return { ok: false, reason: "unreadable", message: "Couldn't read the charger label. Try again or type it in." };
  if (raw.isChargerLabel === false) return { ok: false, reason: "not-a-label", message: "That doesn't look like a charger label." };
  const outputV = num(raw.outputV);
  const outputA = num(raw.outputA);
  if (!outputV) return { ok: false, reason: "unreadable", message: "Couldn't find the output voltage on the label." };
  return { ok: true, fields: { outputV, outputA: outputA ?? null }, source: "watsonx" };
}

/* ---------------- Recall check (U.S. CPSC recalls database) ---------------- */

async function handleRecall(q: { maker?: string; model?: string }) {
  const terms = [q.maker, q.model].filter((t): t is string => !!t && t.trim().length > 1).map((t) => t.trim());
  if (!terms.length) return { status: "unknown", message: "No maker or model on the label to look up.", recalls: [] };
  try {
    const found: { title: string; date: string; url: string }[] = [];
    for (const term of terms) {
      const url = `https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallTitle=${encodeURIComponent(term)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      const data = (await res.json()) as unknown;
      if (!Array.isArray(data) || (data.length === 1 && typeof data[0] === "string")) throw new Error("cpsc unavailable");
      for (const r of data as { Title?: string; RecallDate?: string; URL?: string; Products?: { Name?: string }[] }[]) {
        const text = `${r.Title ?? ""} ${(r.Products ?? []).map((p) => p.Name).join(" ")}`;
        if (/batter|e-?bike|scooter|lithium/i.test(text)) found.push({ title: r.Title ?? "Recall", date: (r.RecallDate ?? "").slice(0, 10), url: r.URL ?? "https://www.cpsc.gov/Recalls" });
      }
    }
    return found.length
      ? { status: "found", message: `${found.length} recall${found.length > 1 ? "s" : ""} match this label.`, recalls: found.slice(0, 5) }
      : { status: "none", message: `No CPSC recalls match ${terms.join(" ")}.`, recalls: [] };
  } catch (e) {
    console.warn("[recall]", (e as Error).message);
    return { status: "unavailable", message: "The recall database didn't answer. Ciclo will check again later.", recalls: [] };
  }
}

/* ---------------- Insights (watsonx Granite): short coaching lines grounded in the rider's log ---------------- */

const INSIGHT_ASK: Record<string, string> = {
  tomorrow:
    "Write the rider's plan for tomorrow in ONE or TWO short sentences: which battery to start with, what to charge tonight, and to unplug at full. Use the battery letters.",
  month:
    "Write ONE short sentence (max 22 words) with the single most useful habit change for this month, based on the charging facts. Be specific (numbers, battery letters).",
  today:
    "Write ONE short sentence (max 20 words) explaining today's plan to the rider: why this order or what to charge when.",
};

async function handleInsight(body: { kind?: string; context?: Ctx; facts?: string[]; fallback?: string }) {
  const kind = String(body.kind ?? "");
  const fallback = String(body.fallback ?? "").slice(0, 400);
  if (!INSIGHT_ASK[kind] || !body.context) throw Object.assign(new Error("kind and context required"), { status: 400 });
  const ctx = body.context;
  const system = [
    "You are Ciclo, a battery coach for e-bike delivery riders. Plain words, no markdown, no greetings.",
    `Reply in ${LANG[ctx.language] ?? "English"}.`,
    "Only use the facts below. Never invent numbers. Never promise a battery is safe.",
    "Facts:",
    ...facts(ctx),
    ...(body.facts ?? []).slice(0, 20).map((f) => `- ${String(f).slice(0, 200)}`),
    fallback ? `- The app's own rule-based advice is: "${fallback}" (stay consistent with it).` : "",
  ].join("\n");
  const ai = await generate(system, [{ role: "user", content: INSIGHT_ASK[kind] }], 120, "insight");
  const text = ai?.text.replace(/^["']|["']$/g, "");
  return ai && text ? { text, source: ai.source } : { text: fallback, source: "rules" };
}

/* ---------------- HTTP ---------------- */

function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}
async function readJson(req: IncomingMessage, limit = 100_000): Promise<unknown> {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > limit) throw Object.assign(new Error("too large"), { status: 413 });
  }
  return raw ? JSON.parse(raw) : {};
}
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".ico": "image/x-icon",
  ".mjs": "text/javascript", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2",
};
async function serveStatic(path: string, res: ServerResponse) {
  const safe = normalize(decodeURIComponent(path)).replace(/^(\.\.[/\\])+/, "");
  let file = join(DIST, safe);
  try {
    if (!file.startsWith(DIST) || !(await stat(file)).isFile()) throw new Error();
  } catch {
    file = join(DIST, "index.html"); // SPA fallback
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404).end("Build the app first: npm run build");
  }
}

const backendName = (b: TextBackend) => (b === "watsonx" ? `watsonx:${MODEL}` : `claude:${CLAUDE_MODEL}`);

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  try {
    if (url.pathname === "/api/health") return send(res, 200, { ok: true, backend: TEXT_ORDER.length ? TEXT_ORDER.map(backendName).join(" → ") : "rules", vision: HAS_WATSONX ? VISION_MODEL : null });
    if (url.pathname === "/api/scan-charger" && req.method === "POST") return send(res, 200, await handleChargerScan((await readJson(req, 6_000_000)) as never));
    if (url.pathname === "/api/recall") return send(res, 200, await handleRecall({ maker: url.searchParams.get("maker") ?? "", model: url.searchParams.get("model") ?? "" }));
    if (url.pathname === "/api/insight" && req.method === "POST") return send(res, 200, await handleInsight((await readJson(req)) as never));
    if (url.pathname === "/api/scan" && req.method === "POST") return send(res, 200, await handleScan((await readJson(req, 6_000_000)) as never));
    if (url.pathname === "/api/ask" && req.method === "POST") return send(res, 200, await handleAsk((await readJson(req)) as never));
    if (url.pathname.startsWith("/api/")) return send(res, 404, { error: "not found" });
    return serveStatic(url.pathname, res);
  } catch (e) {
    const err = e as Error & { status?: number };
    send(res, err.status ?? 500, { error: err.message });
  }
}).listen(PORT, () => {
  console.log(`Ciclo API on http://localhost:${PORT} (text: ${TEXT_ORDER.length ? TEXT_ORDER.map(backendName).join(" → ") : "built-in answers: set WATSONX_* or ANTHROPIC_API_KEY in .env"})`);
});
