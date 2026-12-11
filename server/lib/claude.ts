/**
 * Anthropic Claude client.
 * The client instance is created once at startup and shared.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { Msg } from "./watsonx.ts";

export type ClaudeConfig = {
  client: Anthropic;
  model: string;
};

export async function claudeChat(cfg: ClaudeConfig, system: string, messages: Msg[]): Promise<string> {
  // Claude needs the conversation to start with the rider.
  const first = messages.findIndex((m) => m.role === "user");
  const res = await cfg.client.beta.messages.create({
    model: cfg.model,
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
