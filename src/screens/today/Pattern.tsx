/** H6 Your riding pattern — computed from the ride/charge log. Distance and time only. */
import { BatteryBadge, Screen, TopBar } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo, useNow } from "../../state/hooks";
import { milesPerFullCharge, usable } from "../../lib/energy";
import { HIST_FROM, describePeaks, hourHistogram, peakGroups, weekStats } from "./todayLib";
import type { Battery } from "../../state/types";
import s from "./today.module.css";

const AXIS = [8, 11, 14, 17, 20, 23];
const axisLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "a" : "p"}`;

/** Range now vs when the pack was healthy (no faster drain). */
function rangeTrend(b: Battery, tempF: number) {
  const now = Math.round(milesPerFullCharge(b, tempF));
  const before = Math.round(milesPerFullCharge({ ...b, drainingFaster: false }, tempF));
  const down = before - now;
  const since = new Date(b.lastSafetyCheck ?? b.inUseSince).toLocaleDateString("en-US", { month: "long" });
  return { now, note: down >= 1 ? `down ${down} mi since ${since}` : "steady", down: down >= 1 };
}

export default function Pattern() {
  const { state } = useCiclo();
  const now = useNow(60_000);
  const week = weekStats(state.log, now);
  const bins = hourHistogram(state.log, now);
  const max = Math.max(1, ...bins);
  const groups = peakGroups(bins);
  const peaks = new Set(groups.flat());
  const packs = state.batteries.filter(usable);

  return (
    <Screen className={s.root}>
      <TopBar title="Your riding pattern" />
      <p className={s.lead}>Distance and time only. Routes are never saved.</p>

      <section className={s.stats} aria-label="This week">
        <h2 className={cx("t-sub", s.statsHead)} style={{ lineHeight: "normal" }}>
          This week
        </h2>
        <div className={s.statsRow}>
          <Stat value={week.miles} unit="mi" label="ridden" />
          <span className={s.statDivider} />
          <Stat value={week.hours} unit="h" label="on shift" />
          <span className={s.statDivider} />
          <Stat value={week.charges} label={week.charges === 1 ? "charge" : "charges"} />
        </div>
      </section>

      <section className={cx(s.nextCard)} aria-label="When you ride most">
        <h2 className="t-sub">When you ride most</h2>
        <div>
          <div className={s.hist} role="img" aria-label={groups.length ? `Busiest around ${describePeaks(groups)}` : "No rides yet"}>
            {bins.map((v, i) => (
              <span key={i} className={cx(s.bar, peaks.has(HIST_FROM + i) && s.barPeak)} style={{ height: Math.max(4, Math.round((v / max) * 80)) }} />
            ))}
          </div>
          <div className={s.histAxis} aria-hidden="true" style={{ marginTop: 8 }}>
            {AXIS.map((h) => (
              <span key={h} style={{ left: `${((h - HIST_FROM) / bins.length) * 100}%` }}>
                {axisLabel(h)}
              </span>
            ))}
          </div>
        </div>
        <p className="t-sub c-ink">{groups.length ? `Busiest around ${describePeaks(groups)}.` : "Ride a few shifts to see your busy hours."}</p>
      </section>

      <section className={s.nextCard} aria-label="Range per full charge">
        <h2 className="t-sub">Range per full charge</h2>
        {packs.map((b, i) => {
          const t = rangeTrend(b, state.weather.tempF);
          return (
            <div key={b.id} style={{ display: "contents" }}>
              {i > 0 && <div className={s.line} />}
              <div className={s.rangeRow}>
                <BatteryBadge letter={b.id} />
                <span className="t-body-m">{t.now} mi</span>
                <span className={cx("t-sub", t.down && s.down)} style={{ flex: 1 }}>
                  {t.note}
                </span>
              </div>
            </div>
          );
        })}
      </section>
    </Screen>
  );
}

function Stat({ value, unit, label }: { value: number; unit?: string; label: string }) {
  return (
    <div className={cx(s.stat, s.statIndent)}>
      <span className={s.statValue}>
        <span className={s.statNum}>{value}</span>
        {unit && <span className="t-sub-m c-secondary">{unit}</span>}
      </span>
      <span className="t-caption">{label}</span>
    </div>
  );
}
