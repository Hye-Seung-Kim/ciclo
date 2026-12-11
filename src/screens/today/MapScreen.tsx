/**
 * H5 Today · riding map. A live vector map centred on the phone's position, with the range the pack has left drawn
 * as a real circle on the map (to scale, stays put when you pan or zoom).
 *   - Mapbox GL JS + Mapbox "Light" when VITE_MAPBOX_TOKEN (a public pk.* token) is set at build time;
 *   - otherwise MapLibre GL + OpenFreeMap "positron" (OpenStreetMap data, no key).
 * The position stays on the phone: it is only used to place the map and is never stored. The map library is loaded
 * on demand so it doesn't weigh down the rest of the app.
 */
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import type { GeoJSONSource, Map as MlMap, Marker } from "maplibre-gl";
import { BatteryBadge, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo } from "../../state/hooks";
import { fmtDuration, fmtTime } from "../../lib/format";
import { useRide } from "./useRide";
import { BOROUGHS, NYC as NYC_LATLON } from "../../lib/weather";
import s from "./today.module.css";

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;
const MAPBOX_STYLE = "mapbox://styles/mapbox/light-v11";
const OFM_STYLE = "https://tiles.openfreemap.org/styles/positron";
type MarkerCtor = new (o: { element: HTMLElement; anchor?: "bottom"; offset?: [number, number] }) => Marker;
const NYC: [number, number] = [-73.97, 40.71];
const BRAND = "#2E5BFF";

/** A circle of `miles` radius around [lon, lat] as a GeoJSON polygon (64 points). */
function circle([lon, lat]: [number, number], miles: number) {
  const km = miles * 1.609;
  const dLat = km / 110.574;
  const dLon = km / (111.32 * Math.cos((lat * Math.PI) / 180));
  const ring: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    ring.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [ring] } };
}

export function MapView() {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const { pack, mins, miles, next, swapAt } = useRide();
  const allowed = state.settings.permissions.location;
  const [pos, setPos] = useState<[number, number] | null>(null);
  const [located, setLocated] = useState<"unknown" | "on" | "off">("unknown");
  // Location off (or not found): show the range around the rider's borough, else New York City, and say so.
  const boroughKey = state.settings.borough.trim().toLowerCase();
  const area = BOROUGHS[boroughKey] ? state.settings.borough.trim() : "New York City";
  const approx = !pos && (!allowed || located === "off");
  const [aLat, aLon] = BOROUGHS[boroughKey] ?? NYC_LATLON;
  const atLon = pos ? pos[0] : approx ? aLon : null;
  const atLat = pos ? pos[1] : approx ? aLat : null;
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const you = useRef<Marker | null>(null);
  const label = useRef<Marker | null>(null);
  const framed = useRef<"real" | "approx" | null>(null);

  useEffect(() => {
    if (!allowed || !("geolocation" in navigator)) return;
    // Follow the rider while this screen is open. Kept in memory only.
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setPos([p.coords.longitude, p.coords.latitude]);
        setLocated("on");
      },
      () => setLocated("off"),
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [allowed]);

  // Create the map once.
  useEffect(() => {
    let dead = false;
    void (async () => {
      let m: MlMap;
      let MarkerC: MarkerCtor;
      const options = { center: NYC, zoom: 11, attributionControl: false as const, pitchWithRotate: false, dragRotate: false };
      if (MAPBOX_TOKEN) {
        const [{ default: mb }] = await Promise.all([import("mapbox-gl"), import("mapbox-gl/dist/mapbox-gl.css")]);
        if (dead || !box.current) return;
        // Same API surface as MapLibre for everything used here (markers, a GeoJSON source, fitBounds).
        m = new mb.Map({ ...options, container: box.current, accessToken: MAPBOX_TOKEN, style: MAPBOX_STYLE, projection: "mercator" }) as unknown as MlMap;
        MarkerC = mb.Marker as unknown as MarkerCtor;
      } else {
        const [ml, worker] = await Promise.all([
          import("maplibre-gl"),
          import("maplibre-gl/dist/maplibre-gl-worker.mjs?url"),
          import("maplibre-gl/dist/maplibre-gl.css"),
        ]);
        // The worker URL is computed at runtime inside MapLibre, so the bundler can't see it; hand it over.
        ml.setWorkerUrl(worker.default);
        if (dead || !box.current) return;
        const lm = new ml.Map({ ...options, container: box.current });
        // OpenFreeMap's highway-shield layers carry a filter MapLibre rejects (console warnings); a delivery map doesn't need shields.
        lm.setStyle(OFM_STYLE, { transformStyle: (_prev, next) => ({ ...next, layers: next.layers.filter((l) => !l.id.startsWith("highway-shield")) }) });
        m = lm;
        MarkerC = ml.Marker;
      }
      m.touchZoomRotate.disableRotation();
      map.current = m;
      const dot = document.createElement("div");
      dot.className = s.youMarker;
      dot.innerHTML = '<img src="/icons/today-halo.svg" width="56" height="56" alt=""><img src="/icons/today-you.svg" width="22" height="22" alt="">';
      you.current = new MarkerC({ element: dot });
      const tag = document.createElement("span");
      tag.className = s.ringLabel;
      label.current = new MarkerC({ element: tag, anchor: "bottom", offset: [0, -4] });
      m.on("load", () => {
        m.addSource("range", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "range-fill", type: "fill", source: "range", paint: { "fill-color": BRAND, "fill-opacity": 0.1 } });
        m.addLayer({ id: "range-line", type: "line", source: "range", paint: { "line-color": BRAND, "line-opacity": 0.5, "line-width": 1.5 } });
        if (!dead) setReady(true);
      });
    })();
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  const mi = Math.round(miles * 10) / 10;

  // Place the rider, the range circle and its label; frame the circle the first time we know where they are.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || atLon == null || atLat == null) return;
    const at: [number, number] = [atLon, atLat];
    const r = Math.max(0.1, miles);
    (m.getSource("range") as GeoJSONSource | undefined)?.setData(circle(at, r));
    // The "you" dot only for a real position, never for the borough fallback.
    if (pos) you.current?.setLngLat(pos).addTo(m);
    else you.current?.remove();
    const top: [number, number] = [at[0], at[1] + (r * 1.609) / 110.574];
    if (label.current && pack) {
      label.current.getElement().textContent = `${pack.id} reaches about ${mi} mi`;
      label.current.setLngLat(top).addTo(m);
    }
    // Frame once per kind of position (refit when a real fix replaces the borough fallback).
    const kind = pos ? "real" : "approx";
    if (framed.current !== kind) {
      framed.current = kind;
      const c = circle(at, r).geometry.coordinates[0];
      const lons = c.map((p) => p[0]);
      const lats = c.map((p) => p[1]);
      m.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: fitPadding(m.getContainer()), duration: 0, maxZoom: 15 });
    }
  }, [ready, atLon, atLat, pos, miles, mi, pack]);
  return (
    <Screen className={cx(s.root, s.mapScreen)} contentClassName={s.mapContentWrap}>
      <div className={s.mapLayer} aria-hidden="true">
        <div ref={box} className={s.mapBox} />
        {atLon == null && <p className={s.mapStatus}>Finding you…</p>}
      </div>
      <nav className={s.mapToggle} aria-label="View">
        <Link to="/today">Card</Link>
        <span className={s.mapOn} aria-current="page">
          Map
        </span>
      </nav>
      <p className={s.privacy}>
        <img src="/icons/today-lock.svg" width={14} height={14} alt="" />
        {approx ? `Around ${area} · location off` : "Route not saved"}
      </p>
      <p className={s.srOnly}>{pack ? `Battery ${pack.id} reaches about ${mi} miles from you.` : ""}</p>
      <span className={s.grow} />
      {MAPBOX_TOKEN ? (
        <p className={s.attrib}>
          {/* Mapbox's own logo (styled by mapbox-gl.css); its default spot would sit under the card below. */}
          <a className="mapboxgl-ctrl-logo" href="https://www.mapbox.com/" target="_blank" rel="noopener noreferrer" aria-label="Mapbox" />
          <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener noreferrer">© Mapbox</a>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>
          <a href="https://apps.mapbox.com/feedback/" target="_blank" rel="noopener noreferrer">Improve this map</a>
        </p>
      ) : (
        <p className={s.attrib}>© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors</p>
      )}
      {pack && (
        <button type="button" className={cx(s.live, s.mapLive)} onClick={() => navigate("/today")} aria-label={`Battery ${pack.id}, ${fmtDuration(mins)}, ${mi} miles left. Show card view`}>
          <span className={s.liveRow}>
            <BatteryBadge letter={pack.id} className={s.liveBadge} />
            <span className={s.liveValue}>{fmtDuration(mins)}</span>
            <span className={cx("t-sub", s.muted)}>· {mi} mi left</span>
          </span>
          <span className={cx(s.glow, s.glow22)}>
            <span className={s.glowFill} style={{ width: `calc((100% - 8px) * ${pack.level / 100})` }} />
          </span>
          {next && (
            <span className={s.swapLine}>
              <img src="/icons/today-swap-18.svg" width={18} height={18} alt="" />
              <span className="t-sub-m" style={{ color: "var(--color-card)" }}>
                Swap to {next.id} around {fmtTime(swapAt)}
              </span>
            </span>
          )}
        </button>
      )}
    </Screen>
  );
}

/** Room for the toggle + "Route not saved" chip on top and the card on the bottom; on short screens only the bottom gives way, so the circle (at least 120 px) always fits. */
function fitPadding(el: HTMLElement) {
  const side = Math.min(24, Math.round(el.clientWidth * 0.05));
  return { top: 150, bottom: Math.max(0, Math.min(300, el.clientHeight - 150 - 120)), left: side, right: side };
}

export default function MapScreen() {
  const { state } = useCiclo();
  if (!state.settings.permissions.location) return <Navigate to="/today/location-off" replace />;
  return <MapView />;
}
