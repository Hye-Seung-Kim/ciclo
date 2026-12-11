/**
 * /api/ask handler and the multi-backend text generator.
 */
import Anthropic from "@anthropic-ai/sdk";
import { type WatsonxConfig, watsonxChat, type Msg } from "./watsonx.ts";
import { type ClaudeConfig, claudeChat } from "./claude.ts";
import { type Ctx, type Answer, systemPrompt, extras, rulesAnswer } from "./prompts.ts";
import { isEmergency, EMERGENCY_ANSWER } from "./emergency.ts";

export type TextBackend = "watsonx" | "claude";

export type GeneratorConfig = {
  textOrder: TextBackend[];
  watsonx: WatsonxConfig | null;
  claude: ClaudeConfig | null;
};

/** First backend that answers, in textOrder; null when none is configured or all failed (caller uses rules). */
export async function generate(
  cfg: GeneratorConfig,
  system: string,
  messages: Msg[],
  maxTokens: number,
  tag: string,
): Promise<{ text: string; source: TextBackend } | null> {
  for (const backend of cfg.textOrder) {
    try {
      const text =
        backend === "watsonx" && cfg.watsonx
          ? await watsonxChat(cfg.watsonx, system, messages, maxTokens)
          : backend === "claude" && cfg.claude
            ? await claudeChat(cfg.claude, system, messages)
            : null;
      if (text !== null) return { text, source: backend };
    } catch (e) {
      const err = e as Error;
      const detail = e instanceof Anthropic.APIError ? `claude ${e.status}: ${err.message.slice(0, 200)}` : err.message;
      console.warn(`[${tag}] ${backend} failed:`, detail);
    }
  }
  return null;
}

export async function handleAsk(
  cfg: GeneratorConfig,
  body: { question?: string; history?: { role: string; text: string }[]; context?: Ctx },
): Promise<Answer> {
  const q = String(body.question ?? "").slice(0, 1000);
  const ctx = body.context as Ctx;
  if (!q || !ctx) throw Object.assign(new Error("question and context required"), { status: 400 });
  if (isEmergency(q)) return EMERGENCY_ANSWER;
  const grounded = extras(q, ctx);
  const messages: Msg[] = [
    ...(body.history ?? []).slice(-6).map((m) => ({
      role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
      content: String(m.text),
    })),
    { role: "user", content: q },
  ];
  const ai = await generate(cfg, systemPrompt(ctx), messages, 300, "ask");
  return ai ? { ...ai, ...grounded } : { text: rulesAnswer(q, ctx), source: "rules", ...grounded };
}
