/** B2 Battery detail (Figma 3070:242). Also the screen behind the B9 and B14 sheets. */
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCiclo, useNow } from "../../state/hooks";
import type { Battery } from "../../state/types";
import { coldFactor, minutesLostPerDay, ttmForecast } from "../../lib/energy";
import { BatteryBadge, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import HealthChart from "./HealthChart";
import { useRouteBattery, displayName, monthYear, healthPerMonth, milesAt, monthTemp, forecastDates } from "./logic";
import { StatusTag, Fades, Missing } from "./shared";
import s from "./batteries.module.css";

const DAY = 86_400_000;

export default function Detail({ overlay }: { overlay?: ReactNode }) {
  const b = useRouteBattery();
  if (!b) return <Missing />;
  return <DetailView b={b} overlay={overlay} />;
}

function DetailView({ b, overlay }: { b: Battery; overlay?: ReactNode }) {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const temp = state.weather.tempF;
  const now = new Date(useNow(60_000));
  const L = b.id;

  // Time cost (B2 → B13)
  const lost = minutesLostPerDay(b, temp);
  const swapMin = Math.round((lost * 0.6) / 5) * 5;
  const rangeMin = Math.max(0, lost - swapMin);
  const watch = b.status !== "ok";

  // Health vs two months ago, and vs similar packs of the same age.
  const rate = healthPerMonth(b);
  const twoAgo = new Date(now);
  twoAgo.setMonth(now.getMonth() - 2);
  const drop = Math.round(rate * 2);
  const ageMonths = Math.max(0, (now.getTime() - Date.parse(b.inUseSince)) / (30.44 * DAY));
  const typicalMid = Math.max(70, Math.min(98, Math.round(100 - ageMonths * 2)));
  const typLo = Math.max(60, typicalMid - 4);
  const typHi = Math.min(100, typicalMid + 4);
  const { now: endNow, unplug: endUnplug } = forecastDates(b, now);
  const ttm = ttmForecast(b, now.getTime());

  // Miles per full charge: now vs new, and the last six months (seasonal temperature + wear).
  const milesNow = Math.round(milesAt(b, b.health, temp));
  const milesNew = Math.round(milesAt(b, 100, temp, false));
  const pctOfNew = Math.round((milesNow / milesNew) * 100);
  // Only months the rider has actually owned this pack (a new pack has no history to compare).
  const owned = Math.min(6, Math.max(1, Math.floor(ageMonths) + 1));
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    const back = 5 - i;
    const health = Math.min(100, b.health + back * rate);
    const t = back === 0 ? temp : monthTemp(d.getMonth());
    return { label: d.toLocaleDateString("en-US", { month: "short" }), miles: Math.round(milesAt(b, health, t, back === 0)), now: back === 0 };
  }).slice(6 - owned);
  const maxMiles = Math.max(...months.map((m) => m.miles), 1);
  const firstMonth = months[0];
  const sinceDelta = months.length >= 3 ? Math.round(((milesNow - firstMonth.miles) / firstMonth.miles) * 100) : 0;
  const coldCut = Math.max(0, Math.round(milesAt(b, b.health, 60, false) * (1 - coldFactor(temp))));

  // Charging habits, last 30 days.
  const charges = state.log.filter((e) => e.type === "charge" && e.batteryId === b.id && Date.parse(e.at) > now.getTime() - 30 * DAY);
  const overnight = charges.filter((e) => e.overnight).length;
  const overnightPct = charges.length ? Math.round((overnight / charges.length) * 100) : 0;

  const chev = <img src="/icons/batteries-chev18.svg" width={18} height={18} alt="" className={s.icon18} />;

  return (
    <Screen overlay={<><Fades />{overlay}</>}>
      <div className={s.header}>
        <button type="button" className={s.backBtn} onClick={() => navigate("/batteries")} aria-label="Back">
          <img src="/icons/back.svg" width={20} height={20} alt="" />
        </button>
        <BatteryBadge letter={L} />
        <h1 className={s.detailTitle}>{displayName(b)}</h1>
        <span className={s.spacer} />
        <StatusTag b={b} size="md" />
      </div>

      {b.status === "recalled" && (
        <Link to={`/batteries/${L}/recall`} className={s.alertBanner}>
          <img src="/icons/batteries-alert.svg" width={18} height={18} alt="" className={s.icon18} />
          <span>{L} is recalled. Read what to do.</span>
          {chev}
        </Link>
      )}
      {b.status === "stopped" && (
        <Link to={`/batteries/${L}/replace`} className={s.alertBanner}>
          <img src="/icons/batteries-alert.svg" width={18} height={18} alt="" className={s.icon18} />
          <span>You stopped using {L}{b.recall ? " (recalled)" : ""}. Replace it when you can.</span>
          {chev}
        </Link>
      )}

      <Link to="/batteries/compare" className={cx(s.timeCost, !watch && s.timeCostOk)}>
        <span className={s.row} style={{ gap: 12 }}>
          <span className={s.timeIcon}>
            <img src="/icons/batteries-clock-caution.svg" width={20} height={20} alt="" className={s.icon20} />
          </span>
          <span className={s.stack} style={{ flex: 1 }}>
            <span className={s.timeHead}>{lost > 0 ? `${L} costs you about ${lost} min a day` : `${L} costs you no time yet`}</span>
            <span className={s.timeSub}>Compared with when it was new</span>
          </span>
        </span>
        <span className={s.breakdown}>
          <span className={s.breakItem}>
            <img src="/icons/batteries-swap.svg" width={16} height={16} alt="" className={s.icon16} />
            <span className={s.stack}>
              <span className={s.breakVal}>{swapMin} min</span>
              <span className={s.breakLbl}>Extra swap trips</span>
            </span>
          </span>
          <span className={s.breakSep} />
          <span className={s.breakItem}>
            <img src="/icons/batteries-route.svg" width={16} height={16} alt="" className={s.icon16} />
            <span className={s.stack}>
              <span className={s.breakVal}>{rangeMin} min</span>
              <span className={s.breakLbl}>Shorter range</span>
            </span>
          </span>
        </span>
      </Link>

      <section className={s.card} aria-label="Health forecast">
        <div className={s.row} style={{ alignItems: "flex-end" }}>
          <div className={s.stack}>
            <span className={s.smallLabel}>Health</span>
            <span className={s.row}>
              <span className={s.healthVal}>{b.health}%</span>
              {drop > 0 && <span className={s.tag} style={{ padding: "5px 12px" }}>−{drop} pts vs {twoAgo.toLocaleDateString("en-US", { month: "short" })}</span>}
            </span>
          </div>
          <span className={s.spacer} />
          <span className={s.forecastTag}>
            <img src="/icons/spark-brand.svg" width={16} height={16} alt="" className={s.icon16} />
            Forecast
          </span>
        </div>
        <div className={s.stack} style={{ gap: 8 }}>
          <div className={s.typicalBar} aria-hidden="true">
            <span style={{ left: 0, right: 0, background: "var(--color-fill-soft)" }} />
            <span style={{ left: 0, width: `${b.health}%`, background: watch ? "var(--color-caution)" : "var(--color-brand)" }} />
            <span style={{ left: `${typLo}%`, width: `${typHi - typLo}%`, background: "var(--color-brand-4)" }} />
          </div>
          <div className={s.legend}>
            <span>
              <span className={s.swatch} style={{ background: watch ? "var(--color-caution)" : "var(--color-brand)" }} />
              {L} {b.health}%
            </span>
            <span>
              <span className={s.swatch} style={{ background: "var(--color-brand-4)" }} />
              Similar batteries {typLo} to {typHi}%
            </span>
          </div>
        </div>
        <HealthChart b={b} now={now} />
        <div className={s.stack} style={{ gap: 6 }}>
          <div className={s.lineKey}>
            <span className={s.lineSwatch} style={{ background: "var(--color-caution-icon, #a86a00)" }} />
            <span>As you charge now</span>
            <strong>{monthYear(endNow)}</strong>
          </div>
          <div className={s.lineKey}>
            <span className={s.lineSwatch} style={{ background: "var(--color-brand)" }} />
            <span>Unplug when full</span>
            <strong>{monthYear(endUnplug)}</strong>
          </div>
        </div>
        {ttm && (
          <p className="t-micro" style={{ color: "var(--color-text-secondary)" }}>
            From {ttm.days} days of your rides.
            {ttm.nextRange != null && ` IBM Granite TTM expects about ${Math.round(ttm.nextRange)} mi per full charge in mild weather over the next ${ttm.horizonDays ?? 60} days.`}
          </p>
        )}
        <span className={s.divider} />
        <Link to={`/batteries/${L}/how`} className={s.howRow}>
          <img src="/icons/info.svg" width={14} height={14} alt="" className={s.icon14} />
          <span>How we estimate health</span>
          <img src="/icons/batteries-chev14.svg" width={14} height={14} alt="" className={s.icon14} />
        </Link>
      </section>

      <section className={s.card} style={{ gap: 16 }} aria-label="Miles per full charge">
        <div className={s.stack} style={{ gap: 2 }}>
          <span className={s.smallLabel} style={{ fontWeight: 500 }}>
            Miles per full charge
          </span>
          <span className={s.milesVal}>
            <span className={s.bigPct}>{milesNow} mi</span>
            {sinceDelta < 0 && (
              <span className={s.milesDelta}>
                −{Math.abs(sinceDelta)}% since {new Date(now.getFullYear(), now.getMonth() - (months.length - 1), 1).toLocaleDateString("en-US", { month: "long" })}
              </span>
            )}
          </span>
        </div>
        <div className={s.stack} style={{ gap: 8 }}>
          <div className={s.vsNew}>
            <span>{pctOfNew}% of its range when new</span>
            <span className={s.spacer} />
            <span>{milesNew} mi new</span>
          </div>
          <div className={s.typicalBar} aria-hidden="true">
            <span style={{ left: 0, right: 0, background: "var(--color-fill-soft)" }} />
            <span style={{ left: 0, width: `${Math.min(100, pctOfNew)}%`, background: watch ? "var(--color-caution)" : "var(--color-brand)" }} />
          </div>
        </div>
        <div className={s.bars} role="img" aria-label={`Miles per charge by month: ${months.map((m) => `${m.label} ${m.miles}`).join(", ")}`}>
          {months.map((m) => (
            <div key={m.label} className={s.barCol} aria-hidden="true">
              <span className={cx(m.now && watch && s.barNowLabel)}>{m.miles}</span>
              <span className={cx(s.bar, m.now && (watch ? s.barNow : s.barNowOk))} style={{ height: Math.max(8, (m.miles / maxMiles) * 104) }} />
              <span>{m.label}</span>
            </div>
          ))}
        </div>
        <div className={s.note}>
          <img src="/icons/batteries-spark-muted.svg" width={14} height={14} alt="" className={s.icon14} />
          <span>{coldCut > 0 ? `Cold months cut about ${coldCut} mi. The rest is wear.` : "Mild weather now. Changes are from wear."}</span>
        </div>
      </section>

      <section className={s.card} style={{ gap: 10 }} aria-label="Charging habits">
        <div className={s.row}>
          <span className={s.smallLabel}>Charging habits</span>
          <span className={s.spacer} />
          <span className="t-micro">last 30 days</span>
        </div>
        {charges.length === 0 ? (
          <span className={s.smallLabel}>No charges logged for {L} yet.</span>
        ) : (
          <>
            <div className={s.habitBar} aria-hidden="true">
              {overnightPct < 100 && <span style={{ flex: 100 - overnightPct, background: "var(--color-brand)" }} />}
              {overnightPct > 0 && <span style={{ flex: overnightPct, background: "var(--color-caution)" }} />}
            </div>
            <div className={s.stack} style={{ gap: 6 }}>
              <div className={s.habitRow}>
                <span className={s.sq} style={{ background: "var(--color-brand)" }} />
                <span>Unplugged on time</span>
                <strong>{100 - overnightPct}%</strong>
              </div>
              <div className={s.habitRow}>
                <span className={s.sq} style={{ background: "var(--color-caution)" }} />
                <span>Left overnight</span>
                <strong>{overnightPct}%</strong>
              </div>
            </div>
          </>
        )}
      </section>

      <nav className={cx(s.listCard, s.listCard20)} style={{ padding: "0 20px" }} aria-label={`${displayName(b)} details`}>
        <Link to={`/today/level?battery=${L}&back=/batteries/${L}`} className={s.moreRow}>
          <span>Update charge level</span>
          {chev}
        </Link>
        <span className={s.divider} />
        <Link to={`/batteries/${L}/charges`} className={s.moreRow}>
          <span>Charge log</span>
          {chev}
        </Link>
        <span className={s.divider} />
        <Link to={`/batteries/${L}/safety-check`} className={s.moreRow}>
          <span>Safety check</span>
          {chev}
        </Link>
        <span className={s.divider} />
        <Link to={`/batteries/${L}/label`} className={s.moreRow}>
          <span>Label and charger</span>
          {chev}
        </Link>
        <span className={s.divider} />
        <Link to={`/batteries/${L}/settings`} className={s.moreRow}>
          <span>Battery settings</span>
          {chev}
        </Link>
        <span className={s.divider} />
        <Link to={`/batteries/${L}/report`} className={cx(s.moreRow, s.moreBrand)}>
          <span>Share battery report</span>
          <img src="/icons/batteries-share.svg" width={18} height={18} alt="" className={s.icon18} />
        </Link>
      </nav>
    </Screen>
  );
}
