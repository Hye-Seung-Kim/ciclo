/**
 * HTTP utilities: JSON send/read, static file serving, and the request router.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

import { type WatsonxConfig } from "./watsonx.ts";
import { type GeneratorConfig, handleAsk } from "./ask.ts";
import { handleInsight } from "./insight.ts";
import { handleScan, handleChargerScan } from "./scan.ts";
import { handleRecall } from "./recall.ts";
import { forecastHealth, handleForecast } from "./forecast.ts";

export type RouterConfig = {
  port: number;
  dist: string;
  generator: GeneratorConfig;
  watsonx: WatsonxConfig | null;
  /** Label for the health endpoint, e.g. "watsonx:granite-4-h-small → claude:claude-opus-5-5" */
  backendLabel: string;
  /** Vision model name shown in /api/health, or null when not configured. */
  visionLabel: string | null;
  /** Granite TTM forecast service (forecast/service.py), or null. */
  forecastUrl: string | null;
  /** Web origins allowed to call /api from another domain (the app on Vercel), e.g. https://ciclo-iota.vercel.app */
  allowedOrigins: string[];
};

/** CORS for the app hosted on another domain. Returns true when the request was a preflight and is answered. */
function cors(req: IncomingMessage, res: ServerResponse, allowed: string[]): boolean {
  const origin = req.headers.origin;
  if (origin && allowed.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  if (req.method === "OPTIONS") {
    if (origin && allowed.includes(origin)) {
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Max-Age", "86400");
    }
    res.writeHead(204).end();
    return true;
  }
  return false;
}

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
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error("invalid JSON"), { status: 400 });
  }
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".ico": "image/x-icon",
  ".mjs": "text/javascript", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2",
};

async function serveStatic(dist: string, path: string, res: ServerResponse) {
  const safe = normalize(decodeURIComponent(path)).replace(/^(\.\.[/\\])+/, "");
  let file = join(dist, safe);
  try {
    if (!file.startsWith(dist) || !(await stat(file)).isFile()) throw new Error();
  } catch {
    file = join(dist, "index.html"); // SPA fallback
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404).end("Build the app first: npm run build");
  }
}

export function createRouter(cfg: RouterConfig) {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname.startsWith("/api/") && cors(req, res, cfg.allowedOrigins)) return;
    try {
      if (url.pathname === "/api/health")
        return send(res, 200, { ok: true, backend: cfg.backendLabel, vision: cfg.visionLabel, forecast: cfg.forecastUrl ? "granite-ttm" : null });

      if (url.pathname === "/api/scan-charger" && req.method === "POST")
        return send(res, 200, await handleChargerScan(cfg.watsonx, (await readJson(req, 6_000_000)) as never));

      if (url.pathname === "/api/recall")
        return send(res, 200, await handleRecall({ maker: url.searchParams.get("maker") ?? "", model: url.searchParams.get("model") ?? "" }));

      if (url.pathname === "/api/insight" && req.method === "POST")
        return send(res, 200, await handleInsight(cfg.generator, (await readJson(req)) as never));

      if (url.pathname === "/api/scan" && req.method === "POST")
        return send(res, 200, await handleScan(cfg.watsonx, (await readJson(req, 6_000_000)) as never));

      if (url.pathname === "/api/forecast/health")
        return send(res, 200, await forecastHealth(cfg.forecastUrl));

      if (url.pathname === "/api/forecast" && req.method === "POST")
        return send(res, 200, await handleForecast(cfg.forecastUrl, (await readJson(req, 300_000)) as never));

      if (url.pathname === "/api/ask" && req.method === "POST")
        return send(res, 200, await handleAsk(cfg.generator, (await readJson(req)) as never));

      if (url.pathname.startsWith("/api/"))
        return send(res, 404, { error: "not found" });

      return serveStatic(cfg.dist, url.pathname, res);
    } catch (e) {
      const err = e as Error & { status?: number };
      send(res, err.status ?? 500, { error: err.message });
    }
  });
}
