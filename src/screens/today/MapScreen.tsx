/** H5 Today · riding map. A static map illustration (no map SDK) with a range ring sized from miles left. */
import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { BatteryBadge, Screen, cx } from "../../ui";
import { useCiclo } from "../../state/store";
import { fmtDuration, fmtTime } from "../../lib/format";
import { useRide } from "./useRide";
import s from "./today.module.css";

/** Figma: a 300 px ring for 7.2 mi. */
const PX_PER_MILE = 300 / 7.2;

export function MapView() {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const { pack, mins, miles, next, swapAt } = useRide();
  const allowed = state.settings.permissions.location;
  const [located, setLocated] = useState<"unknown" | "on" | "off">("unknown");

  useEffect(() => {
    if (!allowed || !("geolocation" in navigator)) return;
    let live = true;
    // Ask once so the dot reflects a real fix. The position is never stored or sent anywhere.
    navigator.geolocation.getCurrentPosition(
      () => live && setLocated("on"),
      () => live && setLocated("off"),
      { maximumAge: 60_000, timeout: 10_000 },
    );
    return () => {
      live = false;
    };
  }, [allowed]);

  const mi = Math.round(miles * 10) / 10;
  const d = Math.max(96, Math.min(340, miles * PX_PER_MILE));

  return (
    <Screen className={cx(s.root, s.mapScreen)} contentClassName={s.mapContentWrap}>
      <div className={s.mapLayer} aria-hidden="true">
        <img src="/img/today-map.jpg" alt="" className={s.mapImg} />
        <div className={s.mapVeil} />
        <div className={s.mapCenter}>
          <div className={s.ring} style={{ width: d, height: d }} />
          {pack && (
            <span className={s.ringLabel} style={{ top: -d / 2 + 32 }}>
              {pack.id} reaches about {mi} mi
            </span>
          )}
          <img src="/icons/today-halo.svg" width={56} height={56} className={s.halo} alt="" />
          <img src="/icons/today-you.svg" width={22} height={22} className={s.you} alt="" style={{ opacity: located === "off" ? 0.5 : 1 }} />
          <div className={s.homePin}>
            <span className={s.homeDot}>
              <img src="/icons/today-home.svg" width={16} height={16} alt="" />
            </span>
            <span className={s.homeLabel}>Home charger</span>
          </div>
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
      <p className={s.attrib}>© Mapbox © OpenStreetMap</p>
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
