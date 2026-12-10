/**
 * Ciclo API server (no dependencies; Node ≥ 22 runs this TypeScript file directly).
 *
 *   POST /api/ask      Ask Ciclo → IBM watsonx.ai chat (Granite) grounded in the rider's battery summary.
 *   GET  /api/health   Which backend is active.
 *   *                  In production, serves the built app from ../dist.
 *
 * Env (.env in the project root, see .env.example):
 *   WATSONX_APIKEY, WATSONX_PROJECT_ID, WATSONX_URL (e.g. https://us-south.ml.cloud.ibm.com), WATSONX_MODEL
 * Without credentials the server answers from built-in rules (source: "rules") so the demo still works.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.PORT ?? 8787);
const APIKEY = process.env.WATSONX_APIKEY ?? process.env.WATSONX_API_KEY ?? "";
const PROJECT_ID = process.env.WATSONX_PROJECT_ID ?? "";
const WX_URL = (process.env.WATSONX_URL ?? "https://us-south.ml.cloud.ibm.com").replace(/\/$/, "");
const MODEL = process.env.WATSONX_MODEL ?? process.env.WATSONX_MODEL_ID ?? "ibm/granite-4-h-small";
const WX_VERSION = process.env.WATSONX_VERSION ?? "2024-10-08";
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
  source: "watsonx" | "rules";
};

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

async function askWatsonx(question: string, history: { role: string; text: string }[], ctx: Ctx): Promise<string> {
  const access = await iamToken();
  const messages = [
    { role: "system", content: systemPrompt(ctx) },
    ...history.slice(-6).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.text })),
    { role: "user", content: question },
  ];
  const res = await fetch(`${WX_URL}/ml/v1/text/chat?version=${WX_VERSION}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ model_id: MODEL, project_id: PROJECT_ID, messages, max_tokens: 300, temperature: 0.2 }),
  });
  if (!res.ok) throw new Error(`watsonx ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = j.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("watsonx: empty answer");
  return text;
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
  if (APIKEY && PROJECT_ID) {
    try {
      return { text: await askWatsonx(q, body.history ?? [], ctx), source: "watsonx", ...grounded };
    } catch (e) {
      console.warn("[ask] watsonx failed, using rules:", (e as Error).message);
    }
  }
  return { text: rulesAnswer(q, ctx), source: "rules", ...grounded };
}

/* ---------------- HTTP ---------------- */

function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}
async function readJson(req: IncomingMessage): Promise<unknown> {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 100_000) throw Object.assign(new Error("too large"), { status: 413 });
  }
  return raw ? JSON.parse(raw) : {};
}
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".ico": "image/x-icon",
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

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  try {
    if (url.pathname === "/api/health") return send(res, 200, { ok: true, backend: APIKEY && PROJECT_ID ? `watsonx:${MODEL}` : "rules" });
    if (url.pathname === "/api/ask" && req.method === "POST") return send(res, 200, await handleAsk((await readJson(req)) as never));
    if (url.pathname.startsWith("/api/")) return send(res, 404, { error: "not found" });
    return serveStatic(url.pathname, res);
  } catch (e) {
    const err = e as Error & { status?: number };
    send(res, err.status ?? 500, { error: err.message });
  }
}).listen(PORT, () => {
  console.log(`Ciclo API on http://localhost:${PORT} (${APIKEY && PROJECT_ID ? `watsonx ${MODEL}` : "built-in answers: set WATSONX_* in .env"})`);
});
