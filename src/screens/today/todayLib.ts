/** Today flow helpers: views, log statistics, gauge geometry, reminders. Pure functions over CicloState. */
import type { Battery, CicloState, LogEntry } from "../../state/types";
import { MPH, coldFactor, hoursLeft, liveLevel, planShift, usable } from "../../lib/energy";

const DAY = 86_400_000;
export const LEARNING_DAYS = 7;

/** Day N of the learning week (1-based), or 0 once it is over. */
export function learningDay(state: Pick<CicloState, "startedAt">, now = Date.now()): number {
  const days = Math.floor((now - Date.parse(state.startedAt)) / DAY);
  return days >= 0 && days < LEARNING_DAYS ? days + 1 : 0;
}

export type TodayView = "first-days" | "plan" | "riding" | "charging";

export function pickView(state: CicloState, forced: string | null, now = Date.now()): TodayView {
  if (forced === "first-days") return "first-days";
  if (forced === "plan") return "plan";
  if (state.session.kind === "riding") return "riding";
  if (state.session.kind === "charging") return "charging";
  return learningDay(state, now) ? "first-days" : "plan";
}

/** Cold-weather range drop in %, e.g. 20 at 31°F. */
export function rangeDropPct(tempF: number): number {
  return Math.round((1 - coldFactor(tempF)) * 100);
}

/** Batteries with their live level (rides/charges in progress included). */
export function liveBatteries(state: CicloState, now: number): Battery[] {
  const { session, weather, settings } = state;
  return state.batteries.map((b) => ({ ...b, level: liveLevel(b, session, weather.tempF, now, settings.demoSpeed) }));
}

/** planShift on live levels, so the gauge and cards follow an active ride/charge. */
export function livePlan(state: CicloState, now: number) {
  return planShift({ ...state, batteries: liveBatteries(state, now) });
}

/** The pack to suggest next while riding `currentId`: most hours left among the others. */
export function nextPack(state: CicloState, currentId: string | undefined, now: number): Battery | undefined {
  return liveBatteries(state, now)
    .filter((b) => usable(b) && b.id !== currentId)
    .sort((a, b) => hoursLeft(b, state.weather.tempF) - hoursLeft(a, state.weather.tempF))[0];
}

// ---------- Log statistics ----------

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** Minutes a ride entry covered: its own minutes, else until the next swap that day, else miles / pace. */
export function rideMinutes(e: LogEntry, log: LogEntry[]): number {
  if (e.minutes != null) return e.minutes;
  const start = Date.parse(e.at);
  const next = log.find(
    (x) => x.type === "swap" && x.batteryId === e.batteryId && Date.parse(x.at) > start && sameDay(new Date(x.at), new Date(start)),
  );
  if (next) return (Date.parse(next.at) - start) / 60000;
  return ((e.miles ?? 0) / MPH) * 60;
}

export function inLastDays(log: LogEntry[], days: number, now = Date.now()): LogEntry[] {
  const from = now - days * DAY;
  return log.filter((e) => {
    const t = Date.parse(e.at);
    return t > from && t <= now;
  });
}

export interface WeekStats {
  miles: number;
  hours: number;
  charges: number;
}

export function weekStats(log: LogEntry[], now = Date.now()): WeekStats {
  const week = inLastDays(log, 7, now);
  const rides = week.filter((e) => e.type === "ride");
  const miles = rides.reduce((s, e) => s + (e.miles ?? 0), 0);
  const shiftMin = week.filter((e) => e.type === "shift").reduce((s, e) => s + (e.minutes ?? 0), 0);
  const rideMin = rides.reduce((s, e) => s + rideMinutes(e, log), 0);
  return { miles: Math.round(miles), hours: Math.round((shiftMin || rideMin) / 60), charges: week.filter((e) => e.type === "charge").length };
}

export const HIST_FROM = 8; // 8 AM
export const HIST_TO = 23; // 11 PM (inclusive)

/** Riding minutes per clock hour over the last 4 weeks, 8 AM–11 PM. */
export function hourHistogram(log: LogEntry[], now = Date.now()): number[] {
  const bins = Array.from({ length: HIST_TO - HIST_FROM + 1 }, () => 0);
  for (const e of inLastDays(log, 28, now)) {
    if (e.type !== "ride") continue;
    let t = Date.parse(e.at);
    let left = rideMinutes(e, log);
    while (left > 0) {
      const d = new Date(t);
      const h = d.getHours();
      const inHour = Math.min(left, 60 - d.getMinutes());
      if (h >= HIST_FROM && h <= HIST_TO) bins[h - HIST_FROM] += inHour;
      left -= inHour;
      t += inHour * 60000;
    }
  }
  return bins;
}

export function hourLabel(h: number, withSuffix = true): string {
  const s = h % 12 === 0 ? 12 : h % 12;
  return withSuffix ? `${s} ${h < 12 ? "AM" : "PM"}` : String(s);
}

/** Peak hours (≥ 85% of the busiest), grouped: [[11], [16, 17], [21]]. */
export function peakGroups(bins: number[]): number[][] {
  const max = Math.max(...bins);
  if (max <= 0) return [];
  const groups: number[][] = [];
  bins.forEach((v, i) => {
    if (v < max * 0.85) return;
    const h = HIST_FROM + i;
    const last = groups[groups.length - 1];
    if (last && last[last.length - 1] === h - 1) last.push(h);
    else groups.push([h]);
  });
  return groups;
}

/** "11 AM, 4 to 5 PM and 9 PM" */
export function describePeaks(groups: number[][]): string {
  const parts = groups.map((g) => {
    if (g.length === 1) return hourLabel(g[0]);
    const a = g[0];
    const b = g[g.length - 1];
    const samePeriod = a < 12 === b < 12;
    return `${samePeriod ? hourLabel(a, false) : hourLabel(a)} to ${hourLabel(b)}`;
  });
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** Busiest single hour, e.g. "5 PM". */
export function busiestHour(bins: number[]): string | undefined {
  const max = Math.max(...bins);
  if (max <= 0) return undefined;
  return hourLabel(HIST_FROM + bins.lastIndexOf(max));
}

// ---------- Today's shift summary (H12) ----------

export interface ShiftSummary {
  miles: number;
  minutes: number;
  swaps: number;
  perBattery: { id: string; from?: number; to?: number }[];
}

export function todaySummary(state: CicloState, now = Date.now()): ShiftSummary {
  const today = new Date(now);
  const entries = state.log.filter((e) => sameDay(new Date(e.at), today));
  const rides = entries.filter((e) => e.type === "ride");
  const used = new Map<string, { from?: number; to?: number }>();
  for (const r of rides) {
    if (!r.batteryId) continue;
    const cur = used.get(r.batteryId);
    used.set(r.batteryId, { from: cur?.from ?? r.fromLevel, to: r.toLevel });
  }
  const order = [...used.keys()];
  const rest = state.batteries.filter((b) => usable(b) && !used.has(b.id)).map((b) => b.id);
  return {
    miles: Math.round(rides.reduce((s, e) => s + (e.miles ?? 0), 0) * 10) / 10,
    minutes: rides.reduce((s, e) => s + rideMinutes(e, state.log), 0),
    swaps: entries.filter((e) => e.type === "swap").length,
    perBattery: [...order.map((id) => ({ id, ...used.get(id) })), ...rest.map((id) => ({ id }))],
  };
}

/** "Start with C. Charge A and B tonight and unplug them when full." */
export function tomorrowAdvice(batteries: Battery[]): string {
  const packs = batteries.filter(usable);
  if (!packs.length) return "Add a battery to plan tomorrow.";
  const fullest = [...packs].sort((a, b) => b.level - a.level)[0];
  const toCharge = packs.filter((b) => b.level < 90).map((b) => b.id);
  const start = `Start with ${fullest.id}.`;
  if (!toCharge.length) return `${start} All batteries are ready.`;
  const list = toCharge.length === 1 ? toCharge[0] : `${toCharge.slice(0, -1).join(", ")} and ${toCharge[toCharge.length - 1]}`;
  return `${start} Charge ${list} tonight and unplug ${toCharge.length === 1 ? "it" : "them"} when full.`;
}

/** "9:50" from minutes. */
export function hhmm(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}

// ---------- Gauge geometry (Figma "Shift hours": R 92, r 74, 6px parallel gaps) ----------

export function gaugeSegments(count: number, size = 184, outer = 92, inner = 74, gap = 6): string[] {
  const c = size / 2;
  const half = gap / 2;
  const pt = (r: number, a: number) => `${(c + r * Math.sin(a)).toFixed(2)} ${(c - r * Math.cos(a)).toFixed(2)}`;
  const step = (2 * Math.PI) / count;
  return Array.from({ length: count }, (_, i) => {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    const o0 = a0 + Math.asin(half / outer);
    const o1 = a1 - Math.asin(half / outer);
    const i0 = a0 + Math.asin(half / inner);
    const i1 = a1 - Math.asin(half / inner);
    const large = o1 - o0 > Math.PI ? 1 : 0;
    return `M${pt(outer, o0)} A${outer} ${outer} 0 ${large} 1 ${pt(outer, o1)} L${pt(inner, i1)} A${inner} ${inner} 0 ${large} 0 ${pt(inner, i0)} Z`;
  });
}

// ---------- Unplug reminder (survives navigation) ----------

let reminderTimer: ReturnType<typeof setTimeout> | undefined;
/** Sessions for which H10 was already shown automatically, and snoozes. */
export const fullPrompt = { shownFor: "", snoozeUntil: 0 };

export function scheduleReminder(ms: number, fire: () => void) {
  if (reminderTimer) clearTimeout(reminderTimer);
  reminderTimer = setTimeout(() => {
    reminderTimer = undefined;
    fire();
  }, ms);
}
