/** Pure helpers for the Batteries flow (B1–B14). */
import { useParams } from "react-router-dom";
import { useCiclo } from "../../state/hooks";
import type { Battery, CicloState } from "../../state/types";
import { fullHours, MPH, RESERVE, replaceAround } from "../../lib/energy";
import { monthsBetween } from "../../lib/format";

/** Packs the rider still has (anything not retired). */
export const activePacks = (st: Pick<CicloState, "batteries">) => st.batteries.filter((b) => b.status !== "retired");

/** The battery for the `:id` route param (undefined when it does not exist or is retired). */
export function useRouteBattery(): Battery | undefined {
  const { id = "" } = useParams();
  const { state } = useCiclo();
  return state.batteries.find((x) => x.id === id && x.status !== "retired");
}

export const listWords = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export const displayName = (b: Battery) => `Battery ${b.id}`;

/** "Mar 2027" */
export const monthYear = (d: Date | string | number) => new Date(d).toLocaleDateString("en-US", { month: "short", year: "numeric" });
/** "Mar 27" (compact table cell) */
export const monthYY = (d: Date) => `${d.toLocaleDateString("en-US", { month: "short" })} ${String(d.getFullYear()).slice(2)}`;
/** "Dec 8" */
export const monthDay = (d: Date | string | number) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** Health points lost per month (same trend replaceAround() uses). */
export const healthPerMonth = (b: Battery) => (b.drainingFaster ? 1.0 : 0.6);

/** Lifetime miles: the logged rides, or (for packs older than the log) charges × a typical 20 mi per charge. */
export function milesRidden(b: Battery, log: CicloState["log"]): number {
  const logged = log.filter((e) => e.type === "ride" && e.batteryId === b.id).reduce((t, e) => t + (e.miles ?? 0), 0);
  return Math.round(Math.max(logged, b.chargeCount * 20));
}

/** Miles per full charge for a pack at a given health and temperature (lib/energy formula, health overridden). */
export function milesAt(b: Battery, health: number, tempF: number, withDrain = true): number {
  const h = fullHours({ ...b, health, drainingFaster: withDrain ? b.drainingFaster : false }, tempF);
  return ((100 - RESERVE) / 100) * h * MPH;
}

/** Typical NYC monthly average temperature (°F), used to explain seasonal range changes. */
export const NYC_AVG_F = [33, 35, 43, 53, 63, 72, 77, 76, 69, 57, 47, 38];
export const monthTemp = (month: number) => NYC_AVG_F[((month % 12) + 12) % 12];

/** Deterministic small hash for ids and QR patterns. */
export function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Report id, e.g. "CB-2048-B". */
export const reportId = (b: Battery) => `CB-${1000 + (hash(b.id + b.made + b.inUseSince) % 9000)}-${b.id}`;

/** A Li-ion pack's full-charge voltage is ~4.2 V per cell (48 V nominal → 54.6 V). */
export const chargerFits = (b: Battery, outputV: number) => Math.abs(outputV - (b.voltage / 3.7) * 4.2) <= 1.2;


/** Demo notice (text from the Figma frame) for packs that have no stored recall. */
export function demoRecall(): NonNullable<Battery["recall"]> {
  return {
    notice: "The maker recalled this model because some packs can overheat while charging.",
    maker: "Battery maker",
    announcedAt: new Date().toISOString(),
  };
}


export const OFFICIAL_RECALLS_URL = "https://www.cpsc.gov/Recalls";


export function addMonths(d: Date, m: number) {
  const x = new Date(d);
  x.setMonth(x.getMonth() + m);
  return x;
}

/** Forecast dates: as charged now vs. unplugging when full (slower wear). */
export function forecastDates(b: Battery, now = new Date()) {
  // Same month every screen shows (Granite TTM when fresh, else the rule-based trend).
  const at = replaceAround(b, now);
  const months = Math.max(0, (at.getFullYear() - now.getFullYear()) * 12 + at.getMonth() - now.getMonth());
  return {
    now: addMonths(now, months),
    unplug: addMonths(now, Math.round(months / 0.75)),
  };
}


export function reportText(b: Battery, lastCheck?: string) {
  const lines = [
    `Ciclo battery report · ${displayName(b)}`,
    `Health ${b.health}% · replace around ${monthYear(replaceAround(b))}`,
    `Charges: ${b.chargeCount} · In use: ${monthsBetween(b.inUseSince)} months`,
    `Safety mark: ${b.safetyMark === "none" ? "None" : b.safetyMark === "unknown" ? "Unknown" : b.safetyMark}`,
    lastCheck ? `Last safety check: ${monthDay(lastCheck)}` : "No safety check yet",
    `Issued ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · ID ${reportId(b)}`,
  ];
  return lines.join("\n");
}

