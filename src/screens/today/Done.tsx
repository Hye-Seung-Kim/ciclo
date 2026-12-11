/** H12 Shift done — today's rides, swaps and per-battery levels from the log. */
import { useNavigate } from "react-router-dom";
import { BatteryBadge, Button, Icon, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo, useNow } from "../../state/hooks";
import { fmtDay, fmtTime } from "../../lib/format";
import { hhmm, todaySummary, tomorrowAdvice } from "./todayLib";
import { useInsight } from "../../lib/api";
import s from "./today.module.css";

export default function Done() {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const now = useNow(60_000);
  const sum = todaySummary(state, now);
  // "Tomorrow" is written by watsonx Granite from today's log; the rule-based advice shows until it arrives.
  const rule = tomorrowAdvice(state.batteries);
  const levels = state.batteries.filter((b) => b.status !== "retired").map((b) => `${b.id}${Math.round(b.level / 5) * 5}`).join(",");
  const tomorrow = useInsight("tomorrow", `${new Date(now).toDateString()}|${levels}`, rule, [
    `Today: ${sum.miles} mi ridden, ${sum.swaps} swaps, ${hhmm(sum.minutes)} h on shift.`,
    ...sum.perBattery.map((b) => (b.from != null && b.to != null ? `Battery ${b.id} went from ${Math.round(b.from)}% to ${Math.round(b.to)}% today.` : `Battery ${b.id} was not used today.`)),
  ]);

  return (
    <Screen className={s.root} contentClassName={s.doneContent}>
      <header className={s.headerStack}>
        <p className="t-sub">
          {fmtDay(now)} · {fmtTime(now)}
        </p>
        <h1 className="t-large">Shift done</h1>
      </header>
      <section className={s.stats} aria-label="Today">
        <div className={cx(s.statsRow, s.statsRowTight)}>
          <Stat value={String(sum.miles)} unit="mi" label="ridden" />
          <span className={s.statDivider} />
          <Stat value={hhmm(sum.minutes)} unit="h" label="on shift" />
          <span className={s.statDivider} />
          <Stat value={String(sum.swaps)} label={sum.swaps === 1 ? "swap" : "swaps"} />
        </div>
      </section>
      <section className={s.nextCard} aria-label="Batteries today">
        <h2 className="t-sub">Batteries today</h2>
        {sum.perBattery.map((b) => (
          <div key={b.id} className={s.batteryRow}>
            <BatteryBadge letter={b.id} />
            <span className="t-body">Battery {b.id}</span>
            <span className="t-body-m">{b.from != null && b.to != null ? `${Math.round(b.from)}% → ${Math.round(b.to)}%` : "Not used"}</span>
          </div>
        ))}
      </section>
      <section className={s.tomorrow} aria-label="Tomorrow">
        <h2 className={s.tomorrowHead}>
          <Icon name="spark-brand" size={16} />
          Tomorrow
        </h2>
        <p className={s.tomorrowBody}>{tomorrow.text}</p>
        {tomorrow.ai && <p className="t-micro">Written by {tomorrow.by === "claude" ? "Claude" : "IBM watsonx"} from your rides</p>}
      </section>
      <span className={s.grow} />
      <Button onClick={() => navigate("/today?view=plan", { replace: true })}>Plan tomorrow</Button>
    </Screen>
  );
}

function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div className={s.stat}>
      <span className={s.statValue}>
        <span className={s.statNum}>{value}</span>
        {unit && <span className="t-sub-m c-secondary">{unit}</span>}
      </span>
      <span className="t-caption">{label}</span>
    </div>
  );
}
