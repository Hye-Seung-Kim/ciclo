/**
 * Real ride distance from the phone's GPS while a ride is running (location allowed).
 * Only the running total is kept (localStorage), never the points or the route.
 * Limit: a browser / WebView only gets positions while the app is open; a native background-location plugin
 * is needed to keep counting with the screen locked. Rides without enough fixes fall back to time × average pace.
 */
import { useEffect } from "react";
import { useCiclo } from "../state/store";

const KEY = "ciclo:ride-gps";
type Saved = { startedAt: string; metres: number; fixes: number };

let watch: number | null = null;
let current: Saved | null = null;
let last: { lat: number; lon: number; t: number } | null = null;

function load(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
  } catch {
    return null;
  }
}
function save() {
  try {
    if (current) localStorage.setItem(KEY, JSON.stringify(current));
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6_371_000;
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function onFix(p: GeolocationPosition) {
  if (!current || p.coords.accuracy > 50) return;
  const here = { lat: p.coords.latitude, lon: p.coords.longitude, t: p.timestamp };
  if (last) {
    const d = haversine(last, here);
    const secs = Math.max(1, (here.t - last.t) / 1000);
    // Ignore jitter (smaller than the fix's accuracy) and jumps faster than an e-bike can go (~45 mph).
    if (d < Math.min(20, p.coords.accuracy) ) return;
    if (d / secs > 20) {
      last = here;
      return;
    }
    current.metres += d;
  }
  current.fixes += 1;
  last = here;
  save();
}

export function startTracking(startedAt: string) {
  if (watch != null && current?.startedAt === startedAt) return;
  stopTracking();
  const saved = load();
  current = saved?.startedAt === startedAt ? saved : { startedAt, metres: 0, fixes: 0 };
  last = null;
  save();
  if ("geolocation" in navigator) {
    watch = navigator.geolocation.watchPosition(onFix, () => {}, { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 });
  }
}

export function stopTracking() {
  if (watch != null && "geolocation" in navigator) navigator.geolocation.clearWatch(watch);
  watch = null;
  last = null;
}

/** GPS miles for the ride that started at `startedAt`, or null when there weren't enough fixes. Clears the total. */
export function takeGpsMiles(startedAt: string): number | null {
  const s = current?.startedAt === startedAt ? current : load();
  stopTracking();
  current = null;
  save();
  if (!s || s.startedAt !== startedAt || s.fixes < 3) return null;
  return Math.round((s.metres / 1609.34) * 10) / 10;
}

/** GPS miles so far in the running ride (null if not tracking). */
export function gpsMilesSoFar(startedAt: string): number | null {
  const s = current?.startedAt === startedAt ? current : null;
  return s && s.fixes >= 3 ? Math.round((s.metres / 1609.34) * 10) / 10 : null;
}

/** Starts / stops GPS distance tracking with the ride session. Real time only (not in sped-up demo mode). */
export function useRideTracking() {
  const { state } = useCiclo();
  const s = state.session;
  const on = s.kind === "riding" && state.settings.permissions.location && state.settings.demoSpeed === 1;
  const startedAt = s.kind === "riding" ? s.startedAt : "";
  useEffect(() => {
    if (on) startTracking(startedAt);
    else stopTracking();
  }, [on, startedAt]);
}
