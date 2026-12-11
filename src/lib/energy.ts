/**
 * Ciclo energy model (Level 0: phone data + what the rider tells us).
 *
 * This is a transparent baseline, not a battery-safety diagnosis:
 *   hours a pack covers = usable charge × full-pack hours
 *   full-pack hours     = BASE_HOURS × health × cold factor × drain factor
 * usable charge keeps a RESERVE so the rider is never planned down to 0%.
 * The numbers are tuned so the seeded demo matches the Figma "Today" screen
 * (A 92% → 3 h, C 100% → 3.5 h, B 41% → 0.5 h with the seeded health 91 / 96 / 74%; 7 h of a 10 h shift at 31°F,
 * plan hours rounded down to the half hour so they never exceed the ride countdown).
 * A learned model (e.g. IBM Granite TTM on the rider's own ride log) would replace fullHours().
 */
import type { Battery, CicloState, LogEntry, Session } from "../state/types";

export const BASE_HOURS = 6.25; // a healthy pack, mild weather, typical delivery pace
export const RESERVE = 20; // % kept back
export const MPH = 7.4; // average delivery riding pace incl. stops
export const CHARGE_PCT_PER_HOUR = 22; // 2 A charger on a ~13 Ah pack, roughly

export function coldFactor(tempF: number): number {
  if (tempF <= 32) return 0.8; // "31°F · range down about 20%"
  if (tempF <= 45) return 0.9;
  if (tempF >= 95) return 0.92;
  return 1;
}

/** BASE_HOURS is for a 48 V × 13 Ah (624 Wh) pack; bigger or smaller packs scale with their energy. */
export const BASE_WH = 624;

export function fullHours(b: Battery, tempF: number): number {
  const drain = b.drainingFaster ? 0.85 : 1;
  const size = b.capacityAh > 0 && b.voltage > 0 ? (b.capacityAh * b.voltage) / BASE_WH : 1;
  return BASE_HOURS * size * (b.health / 100) * coldFactor(tempF) * drain;
}

export function hoursLeft(b: Battery, tempF: number, level = b.level): number {
  return (Math.max(0, level - RESERVE) / 100) * fullHours(b, tempF);
}

export function milesLeft(b: Battery, tempF: number, level = b.level): number {
  return hoursLeft(b, tempF, level) * MPH;
}

/** Miles on a full charge at this temperature (B2 "Miles per full charge"). */
export function milesPerFullCharge(b: Battery, tempF: number): number {
  return ((100 - RESERVE) / 100) * fullHours(b, tempF) * MPH;
}

/** % per minute while riding. */
export function drainPerMinute(b: Battery, tempF: number): number {
  return 100 / (fullHours(b, tempF) * 60);
}

export const roundHalf = (h: number) => Math.round(h * 2) / 2;
/** Down to the half hour: a plan never promises more riding than the live countdown will show. */
export const floorHalf = (h: number) => Math.floor(h * 2 + 1e-9) / 2;

export function usable(b: Battery) {
  return b.status === "ok" || b.status === "watch";
}

export function shiftHours(shift: { start: string; end: string }): number {
  const [sh, sm] = shift.start.split(":").map(Number);
  const [eh, em] = shift.end.split(":").map(Number);
  return Math.max(0, eh + em / 60 - (sh + sm / 60));
}

export interface PlanItem {
  battery: Battery;
  hours: number;
  order: number; // 1st, 2nd, 3rd
}

export interface ShiftPlan {
  shiftHours: number;
  covered: number;
  short: number;
  items: PlanItem[];
  /** Headline advice, e.g. "Charge B at lunch to cover your shift". */
  advice: string;
  adviceKind: "ok" | "charge" | "swap" | "short";
  /** Battery the advice is about. */
  focusId?: string;
}

/** Order packs fullest-first (most hours first) and see how much of the shift they cover. */
export function planShift(state: Pick<CicloState, "batteries" | "shift" | "weather">): ShiftPlan {
  const temp = state.weather.tempF;
  const total = shiftHours(state.shift);
  const packs = state.batteries.filter(usable);
  const withHours = packs.map((b) => ({ battery: b, hours: floorHalf(hoursLeft(b, temp)) }));
  // Ride the pack with the most hours first, "watch" packs last; equal hours keep sticker order (A, B, C).
  withHours.sort((a, b) => {
    const wa = a.battery.status === "watch" ? 1 : 0;
    const wb = b.battery.status === "watch" ? 1 : 0;
    if (wa !== wb) return wa - wb;
    return b.hours - a.hours || a.battery.id.localeCompare(b.battery.id);
  });
  const items: PlanItem[] = withHours.map((x, i) => ({ ...x, order: i + 1 }));
  const covered = items.reduce((s, x) => s + x.hours, 0);
  const short = Math.max(0, roundHalf(total - covered));
  let advice = "Your batteries cover the whole shift";
  let adviceKind: ShiftPlan["adviceKind"] = "ok";
  let focusId: string | undefined;
  if (items.length === 0) {
    // Every pack is stopped, recalled or retired: nothing to plan with.
    advice = "No battery ready to ride. Add one or check your packs";
    adviceKind = "short";
  } else if (short > 0) {
    // The emptiest pack is the one worth charging during a break.
    const emptiest = [...items].sort((a, b) => a.battery.level - b.battery.level)[0];
    if (emptiest) {
      // Charging the emptiest pack from lunch (while riding the others) recovers up to ~3 h of riding.
      if (short <= 3) {
        advice = `Charge ${emptiest.battery.id} at lunch to cover your shift`;
        adviceKind = "charge";
      } else {
        advice = `About ${fmtHours(short)} short. Plan a swap or a long charge`;
        adviceKind = "short";
      }
      focusId = emptiest.battery.id;
    }
  }
  return { shiftHours: total, covered: Math.min(total, covered), short, items, advice, adviceKind, focusId };
}

export function fmtHours(h: number): string {
  const r = roundHalf(h);
  return `${r % 1 === 0 ? r.toFixed(0) : r.toFixed(1)} h`;
}

/** Level of a battery right now, given an active riding/charging session. */
export function liveLevel(b: Battery, session: Session, tempF: number, now: number, speed: number): number {
  if (session.kind === "idle" || session.batteryId !== b.id) return b.level;
  const mins = ((now - Date.parse(session.startedAt)) / 60000) * speed;
  if (session.kind === "riding") return Math.max(0, session.startLevel - mins * drainPerMinute(b, tempF));
  return Math.min(100, session.startLevel + (mins / 60) * CHARGE_PCT_PER_HOUR);
}

/** Minutes until a charging pack reaches 100%. */
export function minutesToFull(level: number): number {
  return Math.max(0, ((100 - level) / CHARGE_PCT_PER_HOUR) * 60);
}

/** Riding minutes left until the reserve on this pack. */
export function minutesLeft(b: Battery, tempF: number, level: number): number {
  return hoursLeft(b, tempF, level) * 60;
}

/** A Granite TTM forecast counts for two weeks; after that the rule-based estimate is used until a new one arrives. */
export const FORECAST_FRESH_MS = 14 * 86_400_000;
export function ttmForecast(b: Battery, now = Date.now()) {
  const f = b.forecast;
  return f?.replaceAround && now - Date.parse(f.at) < FORECAST_FRESH_MS ? f : undefined;
}

/** Miles per full charge at mild temperature for a pack's range log (cold days are scaled back up). */
export function rangePoint(miles: number, pctUsed: number, tempF: number): number {
  return Math.round((miles / (pctUsed / 100) / coldFactor(tempF)) * 100) / 100;
}

/**
 * "Replace around" month. A fresh forecast from the pack's own range log (measured trend, with Granite TTM's
 * near-term forecast; see forecast/service.py) wins; otherwise the rule-based trend: health falls ~0.6 points a month
 * (1.0 when draining faster), replace at 70%.
 */
export function replaceAround(b: Battery, from = new Date()): Date {
  const ttm = ttmForecast(b, from.getTime());
  if (ttm?.replaceAround) {
    const [y, m] = ttm.replaceAround.split("-").map(Number);
    const d = new Date(y, m - 1, 15);
    return d < from ? new Date(from) : d;
  }
  const perMonth = b.drainingFaster ? 1.0 : 0.6;
  const months = Math.max(0, (b.health - 70) / perMonth);
  const d = new Date(from);
  d.setMonth(d.getMonth() + Math.round(months));
  return d;
}

/** Daily cost of a weakening pack in lost delivery time (B2 "B costs you about 40 min a day"). */
export function minutesLostPerDay(b: Battery, tempF: number): number {
  const size = b.capacityAh > 0 && b.voltage > 0 ? (b.capacityAh * b.voltage) / BASE_WH : 1;
  const healthy = BASE_HOURS * size * coldFactor(tempF);
  return Math.max(0, Math.round((healthy - fullHours(b, tempF)) * 60 * 0.35 / 5) * 5);
}

/** Charges per week over the last 4 weeks (C0 chart). */
export function chargesByWeek(log: LogEntry[], now = new Date()): { label: string; count: number; overnight: number }[] {
  const weeks: { label: string; count: number; overnight: number }[] = [];
  for (let w = 3; w >= 0; w--) {
    const end = new Date(now);
    end.setDate(end.getDate() - w * 7);
    const start = new Date(end);
    start.setDate(start.getDate() - 7);
    const inWeek = log.filter((e) => e.type === "charge" && Date.parse(e.at) > +start && Date.parse(e.at) <= +end);
    weeks.push({ label: `W${4 - w}`, count: inWeek.length, overnight: inWeek.filter((e) => e.overnight).length });
  }
  return weeks;
}
