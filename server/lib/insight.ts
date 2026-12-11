/**
 * /api/insight handler — short AI-written coaching lines.
 */
import { type GeneratorConfig, generate } from "./ask.ts";
import { type Ctx, LANG, facts } from "./prompts.ts";

const INSIGHT_ASK: Record<string, string> = {
  tomorrow:
    "Write the rider's plan for tomorrow in ONE or TWO short sentences: which battery to start with, what to charge tonight, and to unplug at full. Use the battery letters.",
  month:
    "Write ONE short sentence (max 22 words) with the single most useful habit change for this month, based on the charging facts. Be specific (numbers, battery letters).",
  today:
    "Write ONE short sentence (max 20 words) explaining today's plan to the rider: why this order or what to charge when.",
};

export async function handleInsight(
  cfg: GeneratorConfig,
  body: { kind?: string; context?: Ctx; facts?: string[]; fallback?: string },
) {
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
  const ai = await generate(cfg, system, [{ role: "user", content: INSIGHT_ASK[kind] }], 120, "insight");
  const text = ai?.text.replace(/^["']|["']$/g, "");
  return ai && text ? { text, source: ai.source } : { text: fallback, source: "rules" };
}
