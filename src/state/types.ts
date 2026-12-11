/** Ciclo domain model. Everything the screens show is derived from this state (see store.tsx, lib/energy.ts). */

export type SafetyMark = "UL 2849" | "UL 2271" | "none" | "unknown";
export type BatteryStatus = "ok" | "watch" | "stopped" | "recalled" | "retired";
export type Place = "home" | "work" | "other";

export interface Battery {
  /** Sticker letter, also the id: "A", "B", "C"… */
  id: string;
  /** Optional nickname (B10 Battery settings). */
  name?: string;
  /** State of charge, 0–100. */
  level: number;
  /** Estimated health (state of health), 0–100. */
  health: number;
  capacityAh: number;
  voltage: number;
  /** Month the pack was made, e.g. "2024-03". */
  made: string;
  model?: string;
  safetyMark: SafetyMark;
  chargeCount: number;
  /** ISO date the rider started using this pack. */
  inUseSince: string;
  status: BatteryStatus;
  /** Health dropping faster than expected (B2 "Draining faster this week"). */
  drainingFaster?: boolean;
  /** Charger checked against the pack (O6 / B7). */
  charger?: { outputV: number; outputA: number; matches: boolean; checkedAt: string };
  lastSafetyCheck?: string;
  /** When retired: why, and when. */
  retired?: { at: string; reason: "replaced" | "damaged" | "recalled"; returnedTo?: string };
  recall?: { notice: string; maker: string; announcedAt: string };
  /** Last lookup in the U.S. CPSC recalls database (by maker / model from the label). */
  recallCheck?: { status: "none" | "found" | "unavailable" | "unknown"; at: string; message: string; recalls?: { title: string; date: string; url: string }[] };
  /**
   * Range log: one point a day of miles per full charge at mild temperature, measured as GPS miles over the % drop the
   * rider confirmed from the bike's display. Dates and numbers only. This is what the Granite TTM forecast reads.
   */
  rangeLog?: { d: string; mi: number }[];
  /** Latest Granite TTM forecast for this pack (server/lib/forecast.ts → forecast/service.py). */
  forecast?: {
    /** Month the measured range trend reaches 70% of new (null: no decline yet). */
    replaceAround: string | null;
    at: string;
    model: string;
    /** Days of history TTM read (90 or 180). */
    days: number;
    healthNow?: number;
    /** Granite TTM: average miles per full charge (mild weather) over the next 30–60 days. */
    nextRange?: number;
    horizonDays?: number;
  };
}

export type Session =
  | { kind: "idle" }
  | { kind: "riding"; batteryId: string; startedAt: string; startLevel: number }
  | { kind: "charging"; batteryId: string; startedAt: string; startLevel: number; place: Place; fullAt?: string };

export interface Shift {
  /** 24h "HH:MM" */
  start: string;
  end: string;
}

export type LogType = "charge" | "ride" | "swap" | "bump" | "safety" | "shift" | "unplug" | "battery";

export interface LogEntry {
  id: string;
  at: string; // ISO
  type: LogType;
  batteryId?: string;
  toBatteryId?: string;
  fromLevel?: number;
  toLevel?: number;
  miles?: number;
  /** Ride distance measured by GPS, or estimated from time × average pace. */
  milesFrom?: "gps" | "estimate";
  minutes?: number;
  place?: Place;
  overnight?: boolean;
  /** Bump severity (H9) or safety-check result (B3). */
  severity?: "small" | "hard" | "fall";
  ok?: boolean;
  note?: string;
}

export interface Settings {
  name: string;
  borough: string;
  units: "mi" | "km";
  language: string; // BCP-47, e.g. "en", "ko", "es"
  notify: { unplug: boolean; swap: boolean; cold: boolean; drain: boolean };
  permissions: { location: boolean; notifications: boolean };
  /** Demo time acceleration for rides/charging (1 = real time). */
  demoSpeed: number;
}

export interface AskMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
  /** Emergency answer (A2), rendered as the red "Get out now" card. */
  emergency?: boolean;
  /** Small stat cards under an answer (A1), e.g. "26 mi in July" vs "19 mi now". */
  stats?: { label: string; value: string; note?: string }[];
  links?: { label: string; to: string }[];
  /** Answered from on-device rules because the model was unreachable (A4). */
  offline?: boolean;
  pending?: boolean;
}

export interface CicloState {
  version: 1;
  onboarded: boolean;
  /** ISO date the rider finished onboarding; the first ~7 days are "learning" (H0). */
  startedAt: string;
  batteries: Battery[];
  session: Session;
  shift: Shift;
  log: LogEntry[];
  settings: Settings;
  /** Current temperature. `live` once it came from Open-Meteo; `place` is what it was looked up for. */
  weather: { tempF: number; updatedAt: string; place?: string; live?: boolean };
  ask: AskMessage[];
  /** Ask questions waiting for a connection (A4 "Saved. Sends when you're online"). */
  askQueue: string[];
  notifications: { id: string; at: string; title: string; body: string; read: boolean; kind: string; to?: string }[];
  /** The rider has set their usual shift (H0 checklist). */
  shiftSet?: boolean;
  /** AI-written coaching lines (watsonx, or Claude when configured), cached by a key so they are only regenerated when the facts change. */
  insights?: Record<string, { key: string; text: string; source: AiSource }>;
  /** Battery being added in the onboarding / add-battery scan flow. */
  draft?: Partial<Battery> & { id: string };
}

/** Who wrote an AI line: a model backend on the server, or the app's built-in rules. */
export type AiSource = "watsonx" | "claude" | "rules";
