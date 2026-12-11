/**
 * Forecasts from each pack's own range log. For each pack with a range log, asks POST /api/forecast
 * (→ forecast/service.py) at most once a day and stores the result on the pack: Granite TTM's range forecast for the
 * next 30–60 days, and the replacement month from the measured trend, which replaceAround() uses while it is fresh.
 * Only dates and miles per full charge are sent, never locations. If the service is off or the history is too short
 * (under 90 days), nothing changes and the rule-based estimate stays.
 */
import { useEffect } from "react";
import { useCiclo } from "../state/hooks";
import { milesPerFullCharge, usable } from "./energy";

const base = () => (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
const tried = new Set<string>(); // one attempt per pack and day while the app is open

type Result = { ok: boolean; replaceAround?: string | null; model?: string; contextDays?: number; horizonDays?: number; healthNow?: number; nextRange?: number };

export function useForecasts() {
  const { state, actions } = useCiclo();
  // Re-check when a pack, its range log or its forecast changes.
  const key = state.batteries.map((b) => `${b.id}:${b.status}:${b.rangeLog?.length ?? 0}:${b.forecast?.at ?? ""}`).join("|");

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    const due = state.batteries.filter(
      (b) => usable(b) && (b.rangeLog?.length ?? 0) > 0 && b.forecast?.at.slice(0, 10) !== today && !tried.has(`${b.id}:${today}`),
    );
    for (const b of due) {
      tried.add(`${b.id}:${today}`);
      const newRange = milesPerFullCharge({ ...b, health: 100, drainingFaster: false }, 70);
      fetch(`${base()}/api/forecast`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ series: b.rangeLog, newRange }),
        signal: AbortSignal.timeout(100_000), // the forecast service may need about a minute to wake up
      })
        .then((r) => (r.ok ? (r.json() as Promise<Result>) : null))
        .then((r) => {
          if (r?.ok && r.model) {
            actions.setForecast(b.id, {
              replaceAround: r.replaceAround ?? null, at: new Date().toISOString(), model: r.model, days: r.contextDays ?? 0,
              horizonDays: r.horizonDays, healthNow: r.healthNow, nextRange: r.nextRange,
            });
          }
        })
        .catch(() => {});
    }
    // `key` captures every input that matters; state/actions are read fresh when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
