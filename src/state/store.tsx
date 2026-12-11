/**
 * Ciclo app state: one reducer, persisted to localStorage (device-only — "rides are never saved" off the phone).
 * Screens read state with useCiclo() and change it only through the actions below.
 */
import { useEffect, useMemo, useReducer, type ReactNode } from "react";
import { CicloContext } from "./context";
import type { AiSource, AskMessage, Battery, CicloState, LogEntry, Place, Settings, Shift } from "./types";
import { createEmpty, createSeed } from "./seed";
import { liveLevel, rangePoint } from "../lib/energy";
import { gpsMilesSoFar, takeGpsMiles } from "../lib/rideTracker";

const KEY = "ciclo:v2"; // v2: first launch starts empty (real batteries); demo data is opt-in

type Action =
  | { type: "replace"; state: CicloState }
  | { type: "patch"; patch: Partial<CicloState> }
  | { type: "battery"; id: string; patch: Partial<Battery> }
  | { type: "log"; entry: LogEntry }
  | { type: "settings"; patch: Partial<Settings> }
  | { type: "draft"; patch: Partial<Battery> };

function reducer(s: CicloState, a: Action): CicloState {
  switch (a.type) {
    case "replace":
      return a.state;
    case "patch":
      return { ...s, ...a.patch };
    case "battery":
      return { ...s, batteries: s.batteries.map((b) => (b.id === a.id ? { ...b, ...a.patch } : b)) };
    case "log":
      return { ...s, log: [...s.log, a.entry] };
    case "settings":
      return { ...s, settings: { ...s.settings, ...a.patch } };
    case "draft":
      // Merge inside the reducer so several updates in one event all apply.
      return { ...s, draft: { ...(s.draft ?? { id: "D" }), ...a.patch } };
  }
}

function load(): CicloState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CicloState;
      if (parsed.version === 1) return parsed;
    }
  } catch {
    /* storage unavailable: start fresh */
  }
  return createEmpty();
}

const uid = () => Math.random().toString(36).slice(2, 10);
const nowIso = () => new Date().toISOString();

function useActions(state: CicloState, dispatch: (a: Action) => void) {
  return useMemo(() => {
    const tempF = state.weather.tempF;
    const speed = state.settings.demoSpeed;
    const battery = (id: string) => state.batteries.find((b) => b.id === id);
    const current = (id: string) => {
      const b = battery(id);
      return b ? Math.round(liveLevel(b, state.session, tempF, Date.now(), speed)) : 0;
    };
    const log = (e: Omit<LogEntry, "id" | "at"> & { at?: string }) => dispatch({ type: "log", entry: { id: uid(), at: nowIso(), ...e } });

    /** Close whatever session is running and write its result back to the battery. */
    const closeSession = () => {
      const s = state.session;
      if (s.kind === "idle") return;
      const level = current(s.batteryId);
      const mins = Math.round(((Date.now() - Date.parse(s.startedAt)) / 60000) * speed);
      dispatch({ type: "battery", id: s.batteryId, patch: { level } });
      if (s.kind === "riding") {
        const b = battery(s.batteryId)!;
        // Real GPS distance when it was tracked; otherwise time × average delivery pace (7.4 mph).
        const gps = takeGpsMiles(s.startedAt);
        const miles = gps ?? Math.round((mins / 60) * 7.4 * 10) / 10;
        log({ type: "ride", batteryId: b.id, fromLevel: s.startLevel, toLevel: level, minutes: mins, miles, milesFrom: gps != null ? "gps" : "estimate" });
      } else {
        const b = battery(s.batteryId)!;
        log({ type: "charge", batteryId: b.id, fromLevel: s.startLevel, toLevel: level, minutes: mins, place: s.place });
        dispatch({ type: "battery", id: b.id, patch: { chargeCount: b.chargeCount + 1 } });
      }
      dispatch({ type: "patch", patch: { session: { kind: "idle" } } });
    };

    return {
      /** Escape hatch for flow-specific state changes not covered below. */
      patchState: (patch: Partial<CicloState>) => dispatch({ type: "patch", patch }),
      battery,
      /** Live level of a pack, including an active ride or charge. */
      level: current,
      completeOnboarding: () => dispatch({ type: "patch", patch: { onboarded: true, startedAt: nowIso() } }),
      setPermissions: (p: Partial<Settings["permissions"]>) =>
        dispatch({ type: "settings", patch: { permissions: { ...state.settings.permissions, ...p } } }),

      // Onboarding / add-battery draft
      startDraft: (id?: string) => {
        const used = new Set(state.batteries.filter((b) => b.status !== "retired").map((b) => b.id));
        const letter = id ?? "ABCDEFGH".split("").find((l) => !used.has(l)) ?? "D";
        dispatch({ type: "patch", patch: { draft: { id: letter } } });
        return letter;
      },
      updateDraft: (patch: Partial<Battery>) => dispatch({ type: "draft", patch }),
      commitDraft: (extra?: Partial<Battery>) => {
        const d = state.draft ? { ...state.draft, ...extra } : undefined;
        if (!d) return;
        const b: Battery = {
          level: 100, health: 100, capacityAh: 13, voltage: 48, made: "2026-01", safetyMark: "unknown", chargeCount: 0,
          inUseSince: nowIso(), status: "ok", ...d,
        };
        const exists = state.batteries.some((x) => x.id === b.id && x.status !== "retired");
        dispatch({ type: "patch", patch: { batteries: exists ? state.batteries.map((x) => (x.id === b.id ? b : x)) : [...state.batteries, b], draft: undefined } });
        log({ type: "battery", batteryId: b.id, note: "added" });
      },

      // Riding / charging
      startRide: (batteryId: string) => {
        closeSession();
        dispatch({ type: "patch", patch: { session: { kind: "riding", batteryId, startedAt: nowIso(), startLevel: current(batteryId) } } });
      },
      swapTo: (toId: string) => {
        const s = state.session;
        const fromId = s.kind === "riding" ? s.batteryId : undefined;
        const fromLevel = fromId ? current(fromId) : undefined;
        closeSession();
        if (fromId) log({ type: "swap", batteryId: fromId, toBatteryId: toId, fromLevel, toLevel: current(toId) });
        dispatch({ type: "patch", patch: { session: { kind: "riding", batteryId: toId, startedAt: nowIso(), startLevel: current(toId) } } });
      },
      endRide: () => closeSession(),
      startCharging: (batteryId: string, place: Place) => {
        if (state.session.kind === "riding" && state.session.batteryId === batteryId) closeSession();
        else if (state.session.kind === "charging") closeSession();
        dispatch({ type: "patch", patch: { session: { kind: "charging", batteryId, place, startedAt: nowIso(), startLevel: current(batteryId) } } });
      },
      stopCharging: () => closeSession(),
      unplugged: () => {
        const s = state.session;
        closeSession();
        if (s.kind === "charging") log({ type: "unplug", batteryId: s.batteryId });
      },

      setShift: (shift: Shift) => {
        dispatch({ type: "patch", patch: { shift, shiftSet: true } });
      },
      /** The rider corrects a pack's level to what the bike display shows; a running ride/charge restarts from it. */
      setLevel: (id: string, level: number) => {
        const v = Math.max(0, Math.min(100, Math.round(level)));
        const s = state.session;
        // A level confirmed from the bike's display during a GPS-tracked ride is a real range measurement:
        // GPS miles over the % actually used. One point a day goes into the pack's range log (for Granite TTM).
        const b = battery(id);
        const gps = s.kind === "riding" && s.batteryId === id ? gpsMilesSoFar(s.startedAt) : null;
        const used = s.kind === "riding" ? s.startLevel - v : 0;
        let rangeLog = b?.rangeLog;
        if (b && gps != null && gps >= 1 && used >= 10) {
          const point = { d: nowIso().slice(0, 10), mi: rangePoint(gps, used, state.weather.tempF) };
          const prev = rangeLog?.at(-1);
          rangeLog = prev?.d === point.d
            ? [...rangeLog!.slice(0, -1), { d: point.d, mi: Math.round(((prev.mi + point.mi) / 2) * 100) / 100 }]
            : [...(rangeLog ?? []), point].slice(-400);
        }
        dispatch({ type: "battery", id, patch: { level: v, rangeLog } });
        if (s.kind !== "idle" && s.batteryId === id) dispatch({ type: "patch", patch: { session: { ...s, startedAt: nowIso(), startLevel: v } } });
        log({ type: "battery", batteryId: id, toLevel: v, note: "level corrected" });
      },
      setForecast: (id: string, forecast: NonNullable<Battery["forecast"]>) => dispatch({ type: "battery", id, patch: { forecast } }),
      setInsight: (kind: string, entry: { key: string; text: string; source: AiSource }) =>
        dispatch({ type: "patch", patch: { insights: { ...(state.insights ?? {}), [kind]: entry } } }),
      logBump: (batteryId: string, severity: "small" | "hard" | "fall", note?: string) => log({ type: "bump", batteryId, severity, note }),
      recordSafetyCheck: (batteryId: string, ok: boolean, note?: string) => {
        log({ type: "safety", batteryId, ok, note });
        dispatch({ type: "battery", id: batteryId, patch: { lastSafetyCheck: nowIso(), ...(ok ? {} : { status: "stopped" as const }) } });
      },
      updateBattery: (id: string, patch: Partial<Battery>) => dispatch({ type: "battery", id, patch }),
      stopUsing: (id: string) => {
        if (state.session.kind !== "idle" && state.session.batteryId === id) closeSession();
        dispatch({ type: "battery", id, patch: { status: "stopped" } });
      },
      retireBattery: (id: string, reason: "replaced" | "damaged" | "recalled", returnedTo?: string) => {
        // Keep the sticker letter free for the replacement: the retired pack gets a new id.
        const b = battery(id);
        if (!b) return;
        const retiredId = `${id}-${Date.now().toString(36)}`;
        const retired: Battery = { ...b, id: retiredId, name: `Old ${id}`, status: "retired", retired: { at: nowIso(), reason, returnedTo } };
        dispatch({ type: "patch", patch: { batteries: state.batteries.map((x) => (x.id === id ? retired : x)) } });
      },
      markRecalled: (id: string, recall: NonNullable<Battery["recall"]>) => dispatch({ type: "battery", id, patch: { status: "recalled", recall } }),

      // Settings
      setSettings: (patch: Partial<Settings>) => dispatch({ type: "settings", patch }),
      toggleNotify: (k: keyof Settings["notify"]) =>
        dispatch({ type: "settings", patch: { notify: { ...state.settings.notify, [k]: !state.settings.notify[k] } } }),
      setWeather: (tempF: number, place?: string) => dispatch({ type: "patch", patch: { weather: { tempF, updatedAt: nowIso(), place, live: true } } }),
      deleteHistory: () => dispatch({ type: "patch", patch: { log: [], ask: [], notifications: [] } }),
      /** Load the demo rider (Ana, batteries A/B/C, four weeks of history) for presenting. */
      resetDemo: () => {
        setSavings({ saved: 212, goal: 500, reminder: true });
        dispatch({ type: "replace", state: createSeed() });
      },
      /** Wipe everything and start onboarding with the rider's own batteries. */
      startOver: () => {
        setSavings(null);
        dispatch({ type: "replace", state: createEmpty() });
      },

      // Ask
      addAsk: (m: Omit<AskMessage, "id" | "at">) => {
        const msg: AskMessage = { id: uid(), at: nowIso(), ...m };
        dispatch({ type: "patch", patch: { ask: [...state.ask, msg] } });
        return msg.id;
      },
      setAsk: (ask: AskMessage[]) => dispatch({ type: "patch", patch: { ask } }),
      setAskQueue: (askQueue: string[]) => dispatch({ type: "patch", patch: { askQueue } }),

      // Notifications
      notify: (n: { title: string; body: string; kind: string; to?: string }) =>
        dispatch({ type: "patch", patch: { notifications: [{ id: uid(), at: nowIso(), read: false, ...n }, ...state.notifications] } }),
      markAllRead: () => dispatch({ type: "patch", patch: { notifications: state.notifications.map((n) => ({ ...n, read: true })) } }),
    };
  }, [state, dispatch]);
}

export type Ctx = { state: CicloState; actions: ReturnType<typeof useActions> };

export function CicloProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);
  const actions = useActions(state, dispatch);
  const value = useMemo(() => ({ state, actions }), [state, actions]);
  return <CicloContext.Provider value={value}>{children}</CicloContext.Provider>;
}

/** Savings plan (C2) lives under its own key; demo / start over set or clear it. */
function setSavings(v: { saved: number; goal: number; reminder: boolean } | null) {
  try {
    if (v) localStorage.setItem("ciclo:savings", JSON.stringify(v));
    else localStorage.removeItem("ciclo:savings");
  } catch {
    /* ignore */
  }
}

