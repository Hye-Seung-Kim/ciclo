/**
 * Shared helpers for the onboarding / add-battery scan flow.
 * The flow keeps its query string (`?from=batteries` when entered from B11 Add battery) on every step,
 * so the last step knows whether to finish on Today or back on Batteries.
 */
import { useCallback, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Battery, SafetyMark } from "../../state/types";
import { useCiclo } from "../../state/store";

export const P = {
  welcome: "/welcome",
  permissions: "/onboarding/permissions",
  scan: "/onboarding/scan",
  type: "/onboarding/type",
  failed: "/onboarding/scan-failed",
  check: "/onboarding/check",
  history: "/onboarding/history",
  charger: "/onboarding/charger",
  ready: "/onboarding/ready",
  noMark: "/onboarding/no-mark",
} as const;

/**
 * What the label stub "reads". We have no OCR model on device yet, so a successful capture fills the
 * draft with the values printed on the demo pack (the O4 frame): 13 Ah, 48 V, made Mar 2024, UL 2849.
 */
export const STUB_LABEL: Partial<Battery> = { capacityAh: 13, voltage: 48, made: "2024-03", safetyMark: "UL 2849" };

export function useFlow() {
  const navigate = useNavigate();
  const location = useLocation();
  const search = location.search;
  const fromBatteries = new URLSearchParams(search).get("from") === "batteries";

  const go = useCallback((path: string, opts?: { replace?: boolean }) => navigate(path + search, opts), [navigate, search]);

  /** Back one step; when the page was opened directly (no history) fall back to the flow's entry. */
  const back = useCallback(
    (fallback?: string) => {
      if (location.key !== "default") navigate(-1);
      else navigate(fallback ?? (fromBatteries ? "/batteries/add" : P.welcome), { replace: true });
    },
    [location.key, navigate, fromBatteries],
  );

  return { go, back, search, fromBatteries, finishPath: fromBatteries ? "/batteries" : "/today", navigate };
}

/** Start a draft battery when the scan / type step is entered without one. */
export function useEnsureDraft(active = true) {
  const { state, actions } = useCiclo();
  const missing = !state.draft;
  useEffect(() => {
    if (active && missing) actions.startDraft();
  }, [active, missing, actions]);
  return state.draft;
}

/** The pack is certified for e-bikes (NYC Local Law 39 accepts UL 2849 or UL 2271). */
export const hasMark = (m?: SafetyMark) => m === "UL 2849" || m === "UL 2271";

export function markLabel(m?: SafetyMark): string {
  if (!m) return "—";
  if (m === "none") return "No mark";
  if (m === "unknown") return "Not sure";
  return m;
}

/** Full-charge voltage of a Li-ion pack with this nominal voltage (48 V → 13 cells → 54.6 V). */
export function chargerVoltsFor(nominalV: number): number {
  const cells = Math.round(nominalV / 3.7);
  return Math.round(cells * 4.2 * 10) / 10;
}

/** A charger fits when its output is the pack's full-charge voltage and it charges at no more than ~0.5 C. */
export function chargerMatches(nominalV: number, capacityAh: number, outV: number, outA: number): boolean {
  return Math.abs(outV - chargerVoltsFor(nominalV)) <= 0.6 && outA > 0 && outA <= Math.max(2, capacityAh * 0.5);
}

/** Next free sticker letter, counting the pack that is about to be committed. */
export function nextLetter(batteries: Battery[], reserved: string[] = []): string {
  const used = new Set([...batteries.filter((b) => b.status !== "retired").map((b) => b.id), ...reserved]);
  return "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((l) => !used.has(l)) ?? "Z";
}
