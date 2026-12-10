/** Calendar flow: everything here is derived from state.log and state.batteries. */
import type { Battery, LogEntry } from "../../state/types";
import { minutesToFull, replaceAround, usable } from "../../lib/energy";

const DAY = 86_400_000;

/** Local calendar key "YYYY-MM-DD". */
export function dayKey(d: Date | string | number): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

/** "2026-12-08" → local Date at midnight (null when malformed). */
export function parseDayKey(key: string | undefined): Date | null {
  const m = key?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(+d) ? null : d;
}

export const monthLong = (d: Date) => d.toLocaleDateString("en-US", { month: "long" });
export const monthShort = (d: Date) => d.toLocaleDateString("en-US", { month: "short" });
export const monthDay = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function placeLabel(e: LogEntry): string {
  return e.place === "home" ? "at home" : e.place === "work" ? "at work" : "on the go";
}

export function inMonth(log: LogEntry[], ref: Date): LogEntry[] {
  return log.filter((e) => {
    const d = new Date(e.at);
    return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
  });
}

/** Overnight charges this month (the blue banner). */
export function overnightThisMonth(log: LogEntry[], now = new Date()): number {
  return inMonth(log, now).filter((e) => e.type === "charge" && e.overnight).length;
}

export function bannerText(count: number): string {
  if (count === 0) return "No batteries left charging overnight this month. Unplugging at full slows wear.";
  return `You left a battery charging overnight ${count} ${count === 1 ? "time" : "times"}. Unplug at full to slow wear.`;
}

interface WeekStats {
  charges: number;
  overnight: number;
  /** Miles per full charge, extrapolated from ride drain (null when nothing was ridden). */
  range: number | null;
}

function weekStats(log: LogEntry[], start: number, end: number): WeekStats {
  const inWin = log.filter((e) => {
    const t = Date.parse(e.at);
    return t > start && t <= end;
  });
  const charges = inWin.filter((e) => e.type === "charge");
  const rides = inWin.filter((e) => e.type === "ride" && e.miles != null && e.fromLevel != null && e.toLevel != null);
  const miles = rides.reduce((s, e) => s + (e.miles ?? 0), 0);
  const used = rides.reduce((s, e) => s + Math.max(0, (e.fromLevel ?? 0) - (e.toLevel ?? 0)), 0) / 100;
  return { charges: charges.length, overnight: charges.filter((e) => e.overnight).length, range: used > 0 ? miles / used : null };
}

/** This week (last 7 days) against the 7 days before it. */
export function summaryStats(log: LogEntry[], now = Date.now()) {
  return { cur: weekStats(log, now - 7 * DAY, now), prev: weekStats(log, now - 14 * DAY, now - 7 * DAY) };
}

export function signed(n: number): string {
  if (n > 0) return `+${n}`;
  if (n < 0) return `−${Math.abs(n)}`;
  return "±0";
}

/** The pack closest to needing replacement (C0 "Get ready for B", C1 timeline). */
export function watchBattery(batteries: Battery[]): { battery: Battery; at: Date } | null {
  const list = batteries.filter(usable).map((b) => ({ battery: b, at: replaceAround(b) }));
  if (!list.length) return null;
  list.sort((a, b) => +a.at - +b.at || (a.battery.status === "watch" ? -1 : 1));
  return list[0];
}

/** "Replace around Mar to Apr": the month before the forecast and the forecast month. */
export function replaceWindow(at: Date): { from: Date; to: Date } {
  const to = new Date(at.getFullYear(), at.getMonth(), 1);
  const from = new Date(to.getFullYear(), to.getMonth() - 1, 1);
  return { from, to };
}

export interface DayMark {
  charges: number;
  overnight: boolean;
  rides: number;
  any: boolean;
}

export function marksByDay(log: LogEntry[]): Map<string, DayMark> {
  const m = new Map<string, DayMark>();
  for (const e of log) {
    const k = dayKey(e.at);
    const cur = m.get(k) ?? { charges: 0, overnight: false, rides: 0, any: false };
    cur.any = true;
    if (e.type === "charge") {
      cur.charges++;
      if (e.overnight) cur.overnight = true;
    }
    if (e.type === "ride") cur.rides++;
    m.set(k, cur);
  }
  return m;
}

/** Minutes a pack stayed plugged in after reaching full. */
export function minutesAfterFull(e: LogEntry): number {
  if (e.type !== "charge" || e.minutes == null) return 0;
  return Math.max(0, e.minutes - minutesToFull(e.fromLevel ?? 0));
}

/** When a charge reached 100%. */
export function fullAt(e: LogEntry): Date {
  return new Date(Date.parse(e.at) + minutesToFull(e.fromLevel ?? 0) * 60_000);
}

/** Midnight-UTC seed dates read as the wrong month west of Greenwich; nudge to midday. */
export function safeDate(iso: string): Date {
  return new Date(Date.parse(iso) + 12 * 3_600_000);
}

/** Letter shown on a retired pack's badge ("Old A" → "A"). */
export function pastLetter(b: Battery): string {
  const fromName = b.name?.match(/([A-Z])$/)?.[1];
  return fromName ?? b.id.replace(/^O(?=[A-Z])/, "").replace(/-.*/, "").slice(0, 1);
}

/* ---------- Savings plan (C2), kept in localStorage ---------- */

export interface Savings {
  saved: number;
  goal: number;
  reminder: boolean;
}
const SAVINGS_KEY = "ciclo:savings";
/** A new rider starts with nothing saved; goal ≈ price of a certified 48 V pack. */
const SAVINGS_DEFAULT: Savings = { saved: 0, goal: 500, reminder: false };


export function loadSavings(): Savings {
  try {
    const raw = localStorage.getItem(SAVINGS_KEY);
    if (raw) {
      const v = JSON.parse(raw) as Partial<Savings>;
      return { ...SAVINGS_DEFAULT, ...v };
    }
  } catch {
    /* ignore */
  }
  return SAVINGS_DEFAULT;
}

export function storeSavings(s: Savings): void {
  try {
    localStorage.setItem(SAVINGS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

/** Rough delivery earnings per riding minute (NYC app pay ≈ $18/h). */
export const DOLLARS_PER_MIN = 18 / 60;
