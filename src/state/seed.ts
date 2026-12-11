/**
 * Demo seed: a rider in Brooklyn with three packs, matching the Figma screens
 * (Ana R., batteries A/B/C, 11 AM–9 PM shift, 31°F). All values are fictional demo data.
 */
import type { Battery, CicloState, LogEntry } from "./types";
import { milesPerFullCharge } from "../lib/energy";

const DAY = 86_400_000;

function at(daysAgo: number, hh: number, mm = 0): string {
  const d = new Date(Date.now() - daysAgo * DAY);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
}
function monthsAgo(n: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  return d.toISOString();
}

/** Deterministic 0–1 noise. */
const rand = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Simulated range log since the pack was first used: on most work days the rider confirmed the bike's % during a
 * GPS-tracked ride, giving miles per full charge at mild temperature. Health falls along the pack's trend
 * (faster for a pack that drains faster), with ±4% measurement noise. Fictional demo data.
 */
function demoRangeLog(b: Battery, salt: number): { d: string; mi: number }[] {
  const days = Math.floor((Date.now() - Date.parse(b.inUseSince)) / DAY);
  const rate = b.drainingFaster ? 1.0 : 0.6; // health points a month
  const out: { d: string; mi: number }[] = [];
  for (let d = days; d >= 1; d--) {
    if (d % 7 === 3 || rand(d * 31 + salt) < 0.3) continue; // day off, or no confirmed reading that day
    const health = Math.min(100, b.health + (rate * d) / 30.44);
    const mi = milesPerFullCharge({ ...b, health, drainingFaster: false }, 70) * (1 + (rand(d * 17 + salt * 7) - 0.5) * 0.08);
    out.push({ d: new Date(Date.now() - d * DAY).toISOString().slice(0, 10), mi: Math.round(mi * 100) / 100 });
  }
  return out;
}

let seq = 0;
const id = () => `s${++seq}`;

function seedLog(): LogEntry[] {
  const log: LogEntry[] = [];
  // 28 days of shifts: ride on A then C, B for the tail; charges at home overnight or at the shop.
  for (let d = 27; d >= 1; d--) {
    if (d % 7 === 3) continue; // a day off each week
    const miles = 36 + ((d * 7) % 9); // ~40 mi a day: ~21 mi per full charge, as in the Figma summary
    log.push({ id: id(), at: at(d, 11), type: "shift", minutes: 600 });
    log.push({ id: id(), at: at(d, 11, 5), type: "ride", batteryId: "A", miles: Math.round(miles * 0.42), fromLevel: 100, toLevel: 24 });
    log.push({ id: id(), at: at(d, 14, 40), type: "swap", batteryId: "A", toBatteryId: "C", fromLevel: 24, toLevel: 100 });
    log.push({ id: id(), at: at(d, 14, 45), type: "ride", batteryId: "C", miles: Math.round(miles * 0.42), fromLevel: 100, toLevel: 22 });
    log.push({ id: id(), at: at(d, 18, 30), type: "swap", batteryId: "C", toBatteryId: "B", fromLevel: 22, toLevel: 100 });
    log.push({ id: id(), at: at(d, 18, 35), type: "ride", batteryId: "B", miles: Math.round(miles * 0.15), fromLevel: 100, toLevel: 30 });
    const overnight = d % 5 === 0;
    log.push({ id: id(), at: at(d, 21, 40), type: "charge", batteryId: "A", fromLevel: 24, toLevel: 100, place: "home", minutes: overnight ? 610 : 220, overnight });
    log.push({ id: id(), at: at(d, 12, 30), type: "charge", batteryId: "C", fromLevel: 22, toLevel: 100, place: "work", minutes: 210 });
  }
  log.push({ id: id(), at: at(1, 21, 50), type: "charge", batteryId: "B", fromLevel: 8, toLevel: 100, place: "home", minutes: 580, overnight: true, note: "Left plugged in after full" });
  log.push({ id: id(), at: at(6, 16, 20), type: "bump", batteryId: "B", severity: "small" });
  log.push({ id: id(), at: at(9, 10, 30), type: "safety", batteryId: "B", ok: true });
  return log.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

export function createSeed(): CicloState {
  seq = 0;
  const state: CicloState = {
    version: 1,
    onboarded: true,
    startedAt: new Date(Date.now() - 30 * DAY).toISOString(), // four weeks of history: past the learning week, so Today opens on the plan (H1)
    batteries: [
      {
        id: "A", level: 92, health: 91, capacityAh: 13, voltage: 48, made: "2025-08", model: "EB-4813",
        safetyMark: "UL 2849", chargeCount: 96, inUseSince: monthsAgo(4), status: "ok",
        charger: { outputV: 54.6, outputA: 2, matches: true, checkedAt: monthsAgo(4) },
      },
      {
        id: "B", level: 41, health: 74, capacityAh: 13, voltage: 48, made: "2024-03", model: "EB-4813",
        safetyMark: "UL 2849", chargeCount: 248, inUseSince: monthsAgo(8), status: "watch", drainingFaster: true,
        charger: { outputV: 54.6, outputA: 2, matches: true, checkedAt: monthsAgo(8) },
        lastSafetyCheck: at(9, 10, 30),
      },
      {
        id: "C", level: 100, health: 96, capacityAh: 13, voltage: 48, made: "2026-06", model: "EB-4813",
        safetyMark: "UL 2849", chargeCount: 40, inUseSince: monthsAgo(2), status: "ok",
        charger: { outputV: 54.6, outputA: 2, matches: true, checkedAt: monthsAgo(2) },
      },
      {
        id: "OA", name: "Old A", level: 0, health: 62, capacityAh: 10, voltage: 48, made: "2021-01",
        safetyMark: "unknown", chargeCount: 410, inUseSince: "2021-03-01T12:00:00.000Z", status: "retired",
        retired: { at: "2022-05-01T12:00:00.000Z", reason: "replaced", returnedTo: "Bike shop" },
      },
      {
        id: "OB", name: "Old B", level: 0, health: 66, capacityAh: 13, voltage: 48, made: "2024-01",
        safetyMark: "UL 2271", chargeCount: 330, inUseSince: "2024-06-01T12:00:00.000Z", status: "retired",
        retired: { at: "2025-05-01T12:00:00.000Z", reason: "replaced", returnedTo: "SAFE Disposal event" },
      },
    ],
    session: { kind: "idle" },
    shift: { start: "11:00", end: "21:00" },
    log: seedLog(),
    settings: {
      name: "Ana R.",
      borough: "Brooklyn",
      units: "mi",
      language: "en",
      notify: { unplug: true, swap: true, cold: true, drain: true },
      permissions: { location: false, notifications: false },
      demoSpeed: 30,
    },
    // Replaced by the live temperature (lib/weather.ts) as soon as the app opens.
    weather: { tempF: 50, updatedAt: new Date(0).toISOString() },
    ask: [],
    askQueue: [],
    notifications: [
      { id: "n2", at: at(1, 22, 5), title: "B drains faster", body: "Take a 20 second safety check.", read: true, kind: "drain", to: "/batteries/B/safety-check" },
      { id: "n3", at: at(7, 9, 0), title: "Recall check", body: "No recalls for A, B or C.", read: true, kind: "recall" },
    ],
  };
  // Range logs for the packs in use (what the Granite TTM forecast reads); C is too new for a forecast yet.
  state.batteries = state.batteries.map((b, i) => (b.status === "retired" ? b : { ...b, rangeLog: demoRangeLog(b, i + 1) }));
  return state;
}

/**
 * A real first launch: no batteries, no history. The rider's own packs are added by scanning their labels
 * (onboarding), and everything after that is computed from what they log.
 */
export function createEmpty(): CicloState {
  const demo = createSeed();
  return {
    ...demo,
    onboarded: false,
    startedAt: new Date().toISOString(),
    batteries: [],
    session: { kind: "idle" },
    log: [],
    settings: { ...demo.settings, name: "", borough: "", permissions: { location: false, notifications: false }, demoSpeed: 1 },
    ask: [],
    askQueue: [],
    notifications: [],
    draft: undefined,
  };
}
