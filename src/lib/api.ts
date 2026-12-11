/**
 * Client calls to the Ciclo API (server/index.ts). All AI runs on IBM watsonx.ai server-side:
 *   /api/scan-charger  charger label photo → output V / A (vision model)
 *   /api/recall        maker / model → U.S. CPSC recalls lookup
 *   /api/insight       short coaching lines from the rider's own data (Granite, or Claude if configured), with a rule-based fallback
 */
import { useEffect } from "react";
import type { AiSource, CicloState } from "../state/types";
import { useCiclo } from "../state/store";
import { buildContext } from "./askClient";

const base = () => (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

async function postJson<T>(path: string, body: unknown, ms = 60_000): Promise<T> {
  const res = await fetch(`${base()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return (await res.json()) as T;
}

export type ChargerScan =
  | { ok: true; fields: { outputV: number; outputA: number | null } }
  | { ok: false; reason: string; message: string };

export async function scanCharger(image: string): Promise<ChargerScan> {
  try {
    return await postJson<ChargerScan>("/api/scan-charger", { image });
  } catch {
    return { ok: false, reason: "offline", message: "Couldn't reach Ciclo. Type the output in instead." };
  }
}

export type RecallResult = { status: "none" | "found" | "unavailable" | "unknown"; message: string; recalls: { title: string; date: string; url: string }[] };

export async function checkRecall(maker?: string, model?: string): Promise<RecallResult> {
  try {
    const q = new URLSearchParams({ maker: maker ?? "", model: model ?? "" });
    const res = await fetch(`${base()}/api/recall?${q}`, { signal: AbortSignal.timeout(30_000) });
    return (await res.json()) as RecallResult;
  } catch {
    return { status: "unavailable", message: "Couldn't check recalls right now.", recalls: [] };
  }
}

/**
 * An AI-written line (watsonx Granite) for `kind`, regenerated only when `key` changes.
 * Shows `fallback` (the app's rule-based text) until the answer arrives, and whenever AI is unavailable.
 */
export function useInsight(kind: "tomorrow" | "month" | "today", key: string, fallback: string, facts: string[] = []): { text: string; ai: boolean; by: AiSource } {
  const { state, actions } = useCiclo();
  const cached = state.insights?.[kind];
  const fresh = cached?.key === key;
  useEffect(() => {
    if (fresh || !key) return;
    let alive = true;
    postJson<{ text: string; source: AiSource }>("/api/insight", { kind, context: buildContext(state as CicloState), facts, fallback }, 30_000)
      .then((r) => alive && actions.setInsight(kind, { key, text: r.text || fallback, source: r.source }))
      .catch(() => alive && actions.setInsight(kind, { key, text: fallback, source: "rules" }));
    return () => {
      alive = false;
    };
    // Only refetch when the facts key changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, key, fresh]);
  return key && fresh && cached ? { text: cached.text, ai: cached.source !== "rules", by: cached.source } : { text: fallback, ai: false, by: "rules" };
}
