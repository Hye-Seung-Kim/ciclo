/**
 * H5 Today · riding map. A live vector map (MapLibre GL + OpenFreeMap "positron" tiles from OpenStreetMap data,
 * no API key) centred on the phone's position, with the range the pack has left drawn as a real circle on the map
 * (to scale, stays put when you pan or zoom). The position stays on the phone: it is only used to place the map
 * and is never stored. MapLibre is loaded on demand so it doesn't weigh down the rest of the app.
 */
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import type { GeoJSONSource, Map as MlMap, Marker } from "maplibre-gl";
import { BatteryBadge, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo } from "../../state/hooks";
import { fmtDuration, fmtTime } from "../../lib/format";
import { useRide } from "./useRide";
import s from "./today.module.css";

const STYLE = "https://tiles.openfreemap.org/styles/positron";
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
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const you = useRef<Marker | null>(null);
  const label = useRef<Marker | null>(null);
  const framed = useRef(false);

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
      const [ml, worker] = await Promise.all([
        import("maplibre-gl"),
        import("maplibre-gl/dist/maplibre-gl-worker.mjs?url"),
        import("maplibre-gl/dist/maplibre-gl.css"),
      ]);
      // The worker URL is computed at runtime inside MapLibre, so the bundler can't see it; hand it over.
      ml.setWorkerUrl(worker.default);
      if (dead || !box.current) return;
      const m = new ml.Map({ container: box.current, center: NYC, zoom: 11, attributionControl: false, pitchWithRotate: false, dragRotate: false });
      // OpenFreeMap's highway-shield layers carry a filter MapLibre rejects (console warnings); a delivery map doesn't need shields.
      m.setStyle(STYLE, { transformStyle: (_prev, next) => ({ ...next, layers: next.layers.filter((l) => !l.id.startsWith("highway-shield")) }) });
      m.touchZoomRotate.disableRotation();
      map.current = m;
      const dot = document.createElement("div");
      dot.className = s.youMarker;
      dot.innerHTML = '<img src="/icons/today-halo.svg" width="56" height="56" alt=""><img src="/icons/today-you.svg" width="22" height="22" alt="">';
      you.current = new ml.Marker({ element: dot });
      const tag = document.createElement("span");
      tag.className = s.ringLabel;
      label.current = new ml.Marker({ element: tag, anchor: "bottom", offset: [0, -4] });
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
    if (!m || !ready || !pos) return;
    const r = Math.max(0.1, miles);
    (m.getSource("range") as GeoJSONSource | undefined)?.setData(circle(pos, r));
    you.current?.setLngLat(pos).addTo(m);
    const top: [number, number] = [pos[0], pos[1] + (r * 1.609) / 110.574];
    if (label.current && pack) {
      label.current.getElement().textContent = `${pack.id} reaches about ${mi} mi`;
      label.current.setLngLat(top).addTo(m);
    }
    if (!framed.current) {
      framed.current = true;
      const c = circle(pos, r).geometry.coordinates[0];
      const lons = c.map((p) => p[0]);
      const lats = c.map((p) => p[1]);
      m.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: fitPadding(m.getContainer()), duration: 0, maxZoom: 15 });
    }
  }, [ready, pos, miles, mi, pack]);
  return (
    <Screen className={cx(s.root, s.mapScreen)} contentClassName={s.mapContentWrap}>
      <div className={s.mapLayer} aria-hidden="true">
        <div ref={box} className={s.mapBox} />
        {!pos && <p className={s.mapStatus}>{located === "off" ? "Can't find your location" : "Finding you…"}</p>}
      </div>
      <nav className={s.mapToggle} aria-label="View">
        <Link to="/today">Card</Link>
        <span className={s.mapOn} aria-current="page">
          Map
        </span>
      </nav>
      <p className={s.privacy}>
        <img src="/icons/today-lock.svg" width={14} height={14} alt="" />
        Route not saved
      </p>
      <p className={s.srOnly}>{pack ? `Battery ${pack.id} reaches about ${mi} miles from you.` : ""}</p>
      <span className={s.grow} />
      <p className={s.attrib}>© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors</p>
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
