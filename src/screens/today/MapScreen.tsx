/**
 * H5 Today · riding map. Real OpenStreetMap tiles (washed out to match the design) centred on the phone's position,
 * with a range ring drawn to scale from the miles the pack has left. The position stays on the phone: it is
 * only used to pick which tiles to load and is never stored.
 */
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { BatteryBadge, Screen, cx } from "../../ui";
import { useCiclo } from "../../state/store";
import { fmtDuration, fmtTime } from "../../lib/format";
import { useRide } from "./useRide";
import s from "./today.module.css";

const TILE = 256;
const EARTH = 156_543.03392; // metres per pixel at zoom 0 on the equator

/** Web-Mercator world pixel of a lat/lon at zoom z. */
function worldPx(lat: number, lon: number, z: number) {
  const n = TILE * 2 ** z;
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
}

/** Tiles covering a w × h box whose point (cx, cy) is at the given position. */
function Tiles({ lat, lon, z, w, h, cx, cy }: { lat: number; lon: number; z: number; w: number; h: number; cx: number; cy: number }) {
  const p = worldPx(lat, lon, z);
  const left = p.x - cx;
  const top = p.y - cy;
  const tiles = [];
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + h) / TILE); ty++) {
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + w) / TILE); tx++) {
      const max = 2 ** z;
      const x = ((tx % max) + max) % max;
      tiles.push(
        <img
          key={`${tx}/${ty}`}
          src={`https://tile.openstreetmap.org/${z}/${x}/${ty}.png`}
          alt=""
          width={TILE}
          height={TILE}
          className={s.tile}
          style={{ position: "absolute", left: tx * TILE - left, top: ty * TILE - top, width: TILE, height: TILE }}
        />,
      );
    }
  }
  return <>{tiles}</>;
}

export function MapView() {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const { pack, mins, miles, next, swapAt } = useRide();
  const allowed = state.settings.permissions.location;
  const [pos, setPos] = useState<{ lat: number; lon: number } | null>(null);
  const [located, setLocated] = useState<"unknown" | "on" | "off">("unknown");
  const layer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 393, h: 852 });

  useEffect(() => {
    if (!allowed || !("geolocation" in navigator)) return;
    // Follow the rider while this screen is open. Kept in memory only.
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setPos({ lat: p.coords.latitude, lon: p.coords.longitude });
        setLocated("on");
      },
      () => setLocated("off"),
      { maximumAge: 30_000, timeout: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [allowed]);

  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const mi = Math.round(miles * 10) / 10;
  // Pick the zoom where the range ring is about 150 px across its radius, then draw it to scale.
  const lat = pos?.lat ?? 40.71;
  const mpp0 = EARTH * Math.cos((lat * Math.PI) / 180);
  const metres = Math.max(0.2, miles) * 1609.34;
  const z = Math.max(7, Math.min(16, Math.floor(Math.log2((mpp0 * 150) / metres))));
  const d = Math.max(40, (2 * metres) / (mpp0 / 2 ** z));
  const centerY = Math.min(372, size.h * 0.44);

  return (
    <Screen className={cx(s.root, s.mapScreen)} contentClassName={s.mapContentWrap}>
      <div className={s.mapLayer} aria-hidden="true" ref={layer}>
        {pos ? <Tiles lat={pos.lat} lon={pos.lon} z={z} w={size.w} h={size.h} cx={size.w / 2} cy={centerY} /> : <img src="/img/today-map.jpg" alt="" className={cx(s.mapImg, s.mapWaiting)} />}
        <div className={s.mapVeil} />
        {!pos && <p className={s.mapStatus}>{located === "off" ? "Can't find your location" : "Finding you…"}</p>}
        <div className={s.mapCenter} style={{ top: centerY }}>
          <div className={s.ring} style={{ width: d, height: d }} />
          {pack && (
            <span className={s.ringLabel} style={{ top: -d / 2 + 32 }}>
              {pack.id} reaches about {mi} mi
            </span>
          )}
          <img src="/icons/today-halo.svg" width={56} height={56} className={s.halo} alt="" />
          <img src="/icons/today-you.svg" width={22} height={22} className={s.you} alt="" style={{ opacity: pos ? 1 : 0.4 }} />
        </div>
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
      <p className={s.attrib}>© OpenStreetMap contributors</p>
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

export default function MapScreen() {
  const { state } = useCiclo();
  if (!state.settings.permissions.location) return <Navigate to="/today/location-off" replace />;
  return <MapView />;
}
