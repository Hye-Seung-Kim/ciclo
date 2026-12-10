/**
 * Battery label reading. The captured photo goes to POST /api/scan, where IBM watsonx.ai (a vision model)
 * returns the printed values. The photo is not stored on the server.
 */
import type { Battery, SafetyMark } from "../state/types";

export type ScanFail = "not-a-label" | "unreadable" | "no-model" | "offline" | "dark" | "glare" | "flat";

export interface ScanOk {
  ok: true;
  fields: { capacityAh?: number; voltage?: number; wattHours?: number; made?: string; safetyMark?: SafetyMark; model?: string; maker?: string };
  missing: string[];
}
export interface ScanErr {
  ok: false;
  reason: ScanFail;
  message: string;
}

export async function scanLabel(image: string, signal?: AbortSignal): Promise<ScanOk | ScanErr> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, reason: "offline", message: "You're offline. Type the values in, or try again when you have signal." };
  }
  const base = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
  try {
    const res = await fetch(`${base}/api/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image }),
      signal,
    });
    if (!res.ok) return { ok: false, reason: "unreadable", message: "Couldn't read the label right now." };
    return (await res.json()) as ScanOk | ScanErr;
  } catch {
    return { ok: false, reason: "offline", message: "Couldn't reach Ciclo. Type the values in, or try again." };
  }
}

/** Map what the label shows onto the battery draft. */
export function toDraft(f: ScanOk["fields"]): Partial<Battery> {
  const patch: Partial<Battery> = {};
  if (f.capacityAh) patch.capacityAh = Math.round(f.capacityAh * 10) / 10;
  if (f.voltage) patch.voltage = Math.round(f.voltage * 10) / 10;
  if (f.made) patch.made = f.made;
  if (f.safetyMark) patch.safetyMark = f.safetyMark;
  const model = [f.maker, f.model].filter(Boolean).join(" ");
  if (model) patch.model = model;
  return patch;
}

/** Why the last scan failed, for the O3c sheet (module state survives the route change). */
let lastFailure: { reason: ScanFail; message: string } | null = null;
export const setScanFailure = (f: { reason: ScanFail; message: string } | null) => {
  lastFailure = f;
};
export const getScanFailure = () => lastFailure;
