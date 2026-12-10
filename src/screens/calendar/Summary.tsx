import { useNavigate } from "react-router-dom";
import { Screen } from "../../ui";
import { useCiclo, useNow } from "../../state/store";
import { chargesByWeek, minutesLostPerDay } from "../../lib/energy";
import { CalendarHeader } from "./parts";
import { signed, summaryStats, watchBattery } from "./data";
import s from "./calendar.module.css";

const BAR_MAX = 72; // px, tallest week in the Figma chart (56 + 2 + 14)

function Delta({ n, bad, unit = "" }: { n: number; bad: boolean; unit?: string }) {
  return <span className={bad ? s.deltaBad : undefined}>{`${signed(n)}${unit} vs last week`}</span>;
}

function WeekChart() {
  const { state } = useCiclo();
  const weeks = chargesByWeek(state.log);
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const scale = BAR_MAX / max;
  const summary = weeks.map((w) => `${w.label}: ${w.count} charges, ${w.overnight} overnight`).join("; ");
  return (
    <section className={s.chartCard}>
      <div className={s.chartHead}>
        <h2>Charges by week</h2>
        <span className={s.legendSwatch}>overnight</span>
      </div>
      <div className={s.bars} role="img" aria-label={`Charges by week. ${summary}`}>
        {weeks.map((w) => {
          const day = (w.count - w.overnight) * scale;
          const night = w.overnight * scale;
          const gap = day > 0 && night > 0 ? 2 : 0;
          const h = Math.max(1, day + night + gap);
          return (
            <div key={w.label} className={s.bar}>
              <svg height={h} aria-hidden="true">
                {night > 0 && <rect x="0" y="0" width="100%" height={night} rx="3" fill="var(--color-caution)" />}
                {day > 0 && <rect x="0" y={night + gap} width="100%" height={day} rx="3" fill="var(--color-brand)" />}
              </svg>
              <span>{w.label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** C0 Calendar · Summary */
export default function Summary() {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const { cur, prev } = summaryStats(state.log, useNow(60_000));
  const watch = watchBattery(state.batteries);
  const range = cur.range != null ? Math.round(cur.range) : null;
  const rangeDelta = cur.range != null && prev.range != null ? Math.round(cur.range) - Math.round(prev.range) : null;

  return (
    <Screen>
      <CalendarHeader />

      <section className={s.stats} aria-label="This week">
        <div className={s.statRow}>
          <img src="/icons/calendar-bolt.svg" width={20} height={20} alt="" />
          <span className={s.statLabel}>Charges</span>
          <span className={s.statValue}>
            <strong>{cur.charges}</strong>
            <Delta n={cur.charges - prev.charges} bad={false} />
          </span>
        </div>
        <div className={s.statRow}>
          <img src="/icons/calendar-moon.svg" width={20} height={20} alt="" />
          <span className={s.statLabel}>Left overnight</span>
          <span className={s.statValue}>
            <strong>{cur.overnight}</strong>
            <Delta n={cur.overnight - prev.overnight} bad={cur.overnight > prev.overnight} />
          </span>
        </div>
        <div className={s.statRow}>
          <img src="/icons/calendar-route.svg" width={20} height={20} alt="" />
          <span className={s.statLabel}>Avg range per charge</span>
          <span className={s.statValue}>
            <strong>{range != null ? `${range} mi` : "–"}</strong>
            {rangeDelta != null && <Delta n={rangeDelta} bad={rangeDelta < 0} />}
          </span>
        </div>
      </section>

      <WeekChart />

      {watch && (
        <button type="button" className={s.linkCard} onClick={() => navigate(`/calendar/get-ready/${watch.battery.id}`)}>
          <span className={s.linkText}>
            <strong>Get ready for {watch.battery.id}</strong>
            <span>About {minutesLostPerDay(watch.battery, state.weather.tempF)} min lost a day</span>
          </span>
          <img src="/icons/calendar-chev.svg" width={20} height={20} alt="" />
        </button>
      )}
    </Screen>
  );
}
