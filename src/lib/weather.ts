/**
 * Live weather for the energy model (cold cuts range). Open-Meteo, no key.
 * Location: the phone's position rounded to 0.1° (~10 km) when the rider allowed location,
 * otherwise their borough, otherwise New York City. Precise coordinates never leave the phone.
 */
import { useEffect, useRef } from "react";
import { useCiclo } from "../state/hooks";
import { demoTempF } from "./demo";

/** Borough centroids [lat, lon], used when the phone's position isn't available (weather, map). */
export const BOROUGHS: Record<string, [number, number]> = {
  manhattan: [40.78, -73.97],
  brooklyn: [40.65, -73.95],
  queens: [40.73, -73.79],
  bronx: [40.84, -73.86],
  "the bronx": [40.84, -73.86],
  "staten island": [40.58, -74.15],
};
export const NYC: [number, number] = [40.71, -74.01];
const REFRESH_MS = 30 * 60_000;

function position(allowed: boolean): Promise<[number, number] | null> {
  if (!allowed || !("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve([Math.round(p.coords.latitude * 10) / 10, Math.round(p.coords.longitude * 10) / 10]),
      () => resolve(null),
      { maximumAge: 10 * 60_000, timeout: 10_000, enableHighAccuracy: false },
    ),
  );
}

export async function fetchTempF(lat: number, lon: number): Promise<number> {
  const q = new URLSearchParams({ latitude: String(lat), longitude: String(lon), current: "temperature_2m", temperature_unit: "fahrenheit" });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`weather ${res.status}`);
  const j = (await res.json()) as { current?: { temperature_2m?: number } };
  const t = j.current?.temperature_2m;
  if (typeof t !== "number") throw new Error("weather: no temperature");
  return Math.round(t);
}

/** Keeps state.weather current (on launch, every 30 min, and when the app comes back to the foreground). */
export function useWeather() {
  const { state, actions } = useCiclo();
  const ref = useRef({ state, actions });
  // Latest state for the timers below; updated after render, not during it.
  useEffect(() => {
    ref.current = { state, actions };
  });
  const allowed = state.settings.permissions.location;
  const borough = state.settings.borough.trim().toLowerCase();

  useEffect(() => {
    let busy = false;
    const update = async (force: boolean) => {
      const { state: st } = ref.current;
      // Demo mode with a pinned temperature (/demo): keep it, don't fetch the live weather.
      const pinned = demoTempF();
      if (pinned != null) {
        if (st.weather.tempF !== pinned || !st.weather.live) ref.current.actions.setWeather(pinned, "demo");
        return;
      }
      if (busy || (!force && Date.now() - Date.parse(st.weather.updatedAt) < REFRESH_MS && st.weather.live)) return;
      busy = true;
      try {
        const here = await position(allowed);
        const [lat, lon] = here ?? BOROUGHS[borough] ?? NYC;
        const tempF = await fetchTempF(lat, lon);
        // A demo temperature may have been pinned while this request was in flight: don't overwrite it.
        if (demoTempF() != null) return;
        ref.current.actions.setWeather(tempF, here ? "near you" : BOROUGHS[borough] ? st.settings.borough : "New York City");
        const { state: now, actions } = ref.current;
        const today = new Date().toDateString();
        if (tempF <= 32 && now.onboarded && now.settings.notify.cold && !now.notifications.some((n) => n.kind === "cold" && new Date(n.at).toDateString() === today)) {
          actions.notify({ title: "Cold day", body: `${tempF}°F. Range drops about 20% today.`, kind: "cold", to: "/today/cold" });
        }
      } catch (e) {
        console.warn("[weather]", (e as Error).message);
      } finally {
        busy = false;
      }
    };
    void update(true);
    const t = setInterval(() => void update(false), 5 * 60_000);
    const onVisible = () => document.visibilityState === "visible" && void update(false);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [allowed, borough]);
}
