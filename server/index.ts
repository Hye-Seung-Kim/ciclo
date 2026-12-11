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
 *   FORECAST_URL: the Granite TTM forecast service (forecast/service.py), e.g. http://localhost:8790; optional
 *   ALLOWED_ORIGINS: comma-separated web origins allowed to call the API from another domain (the app on Vercel)
 * Without credentials the server answers from built-in rules (source: "rules") so the demo still works.
 */
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

import { type WatsonxConfig } from "./lib/watsonx.ts";
import { type ClaudeConfig } from "./lib/claude.ts";
import { type TextBackend } from "./lib/ask.ts";
import { createRouter } from "./lib/router.ts";

/* ---- Configuration ---- */

const PORT = Number(process.env.PORT ?? 8787);
const APIKEY = process.env.WATSONX_APIKEY ?? process.env.WATSONX_API_KEY ?? "";
const PROJECT_ID = process.env.WATSONX_PROJECT_ID ?? "";
const WX_URL = (process.env.WATSONX_URL ?? "https://us-south.ml.cloud.ibm.com").replace(/\/$/, "");
const MODEL = process.env.WATSONX_MODEL ?? process.env.WATSONX_MODEL_ID ?? "ibm/granite-4-h-small";
const WX_VERSION = process.env.WATSONX_VERSION ?? "2024-10-08";
/** Vision model for reading battery labels (must support image_chat in your watsonx project). */
const VISION_MODEL = process.env.WATSONX_VISION_MODEL ?? "mistralai/mistral-small-3-1-24b-instruct-2503";
/** Tried in order when a model is rate-limited (free plans cap concurrent requests per model). */
const VISION_MODELS = [VISION_MODEL, "meta-llama/llama-4-maverick-17b-128e-instruct-fp8", "mistralai/mistral-medium-2505"].filter(
  (m, i, a) => a.indexOf(m) === i,
);
const HAS_WATSONX = Boolean(APIKEY && PROJECT_ID);
const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";

const watsonxCfg: WatsonxConfig | null = HAS_WATSONX
  ? { apiKey: APIKEY, projectId: PROJECT_ID, url: WX_URL, model: MODEL, version: WX_VERSION, visionModels: VISION_MODELS }
  : null;

const claudeClient = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 30_000, maxRetries: 1 })
  : null;

const claudeCfg: ClaudeConfig | null = claudeClient ? { client: claudeClient, model: CLAUDE_MODEL } : null;

const TEXT_ORDER = (process.env.AI_TEXT ?? "watsonx,claude")
  .split(",")
  .map((p) => p.trim())
  .filter(
    (p, i, a): p is TextBackend =>
      a.indexOf(p) === i && ((p === "watsonx" && HAS_WATSONX) || (p === "claude" && claudeClient !== null)),
  );

const backendName = (b: TextBackend) => (b === "watsonx" ? `watsonx:${MODEL}` : `claude:${CLAUDE_MODEL}`);

const DIST = fileURLToPath(new URL("../dist/", import.meta.url));

/* ---- Start ---- */

createRouter({
  port: PORT,
  dist: DIST,
  generator: { textOrder: TEXT_ORDER, watsonx: watsonxCfg, claude: claudeCfg },
  watsonx: watsonxCfg,
  backendLabel: TEXT_ORDER.length ? TEXT_ORDER.map(backendName).join(" → ") : "rules",
  visionLabel: HAS_WATSONX ? VISION_MODEL : null,
  forecastUrl: process.env.FORECAST_URL ? process.env.FORECAST_URL.replace(/\/$/, "") : null,
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean),
}).listen(PORT, () => {
  console.log(
    `Ciclo API on http://localhost:${PORT} (text: ${
      TEXT_ORDER.length
        ? TEXT_ORDER.map(backendName).join(" → ")
        : "built-in answers: set WATSONX_* or ANTHROPIC_API_KEY in .env"
    })`,
  );
});
