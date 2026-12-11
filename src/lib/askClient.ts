/**
 * Ask Ciclo client. POST /api/ask → server/ (IBM watsonx.ai, Granite). The server receives a compact,
 * location-free summary of the rider's batteries so answers are grounded in their own data.
 * If the request fails (offline, server down) the caller shows the A4 offline state and queues the question.
 */
import type { AiSource, CicloState } from "../state/types";
import { planShift, hoursLeft, milesPerFullCharge, replaceAround } from "./energy";

export interface AskAnswer {
  text: string;
  emergency?: boolean;
  stats?: { label: string; value: string; note?: string }[];
  links?: { label: string; to: string }[];
  /** Which model answered ("watsonx" or "claude"), or "rules" when the server fell back to built-in answers. */
  source: AiSource;
}

/** What the model may see. No GPS, addresses or names. */
export function buildContext(state: CicloState) {
  const plan = planShift(state);
  return {
    tempF: state.weather.tempF,
    units: state.settings.units,
    language: state.settings.language,
    shift: state.shift,
    session: state.session.kind,
    plan: { covered: plan.covered, short: plan.short, advice: plan.advice },
    batteries: state.batteries
      .filter((b) => b.status !== "retired")
      .map((b) => ({
        id: b.id,
        level: Math.round(b.level),
        health: b.health,
        status: b.status,
        safetyMark: b.safetyMark,
        chargeCount: b.chargeCount,
        made: b.made,
        drainingFaster: !!b.drainingFaster,
        hoursLeft: Math.round(hoursLeft(b, state.weather.tempF) * 10) / 10,
        milesPerFullCharge: Math.round(milesPerFullCharge(b, state.weather.tempF)),
        replaceAround: replaceAround(b).toISOString().slice(0, 7),
        recalled: b.status === "recalled",
      })),
    recentOvernightCharges: state.log.filter((e) => e.type === "charge" && e.overnight).length,
  };
}

export async function ask(question: string, state: CicloState, signal?: AbortSignal): Promise<AskAnswer> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline");
  const history = state.ask.filter((m) => !m.pending).slice(-8).map((m) => ({ role: m.role, text: m.text }));
  // Same origin on the web; the deployed API URL inside the Capacitor app (VITE_API_BASE).
  const base = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
  const res = await fetch(`${base}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, history, context: buildContext(state) }),
    signal,
  });
  if (!res.ok) throw new Error(`ask failed: ${res.status}`);
  return (await res.json()) as AskAnswer;
}

/** Emergency words are handled on the device first, before any network call (A2). */
export function isEmergency(q: string): boolean {
  return /smok|fire|flame|burn|spark|hiss|pop|swell|bulg|melt|smell|연기|불|타는|부풀/i.test(q);
}
