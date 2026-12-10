import { Screen, TopBar } from "../../ui";
import { useCiclo } from "../../state/store";
import { fmtMonthYear, monthsBetween } from "../../lib/format";
import { pastLetter, safeDate, watchBattery } from "./data";
import s from "./calendar.module.css";

/** C4 Past batteries */
export default function Past() {
  const { state } = useCiclo();
  const past = state.batteries
    .filter((b) => b.status === "retired")
    .map((b) => {
      const from = safeDate(b.inUseSince);
      const to = b.retired ? safeDate(b.retired.at) : new Date();
      return { b, from, to, months: monthsBetween(from, to), letter: pastLetter(b) };
    })
    .sort((a, b) => (a.b.name ?? a.b.id).localeCompare(b.b.name ?? b.b.id));
  const avg = past.length ? Math.round(past.reduce((t, p) => t + p.months, 0) / past.length) : 0;
  const watch = watchBattery(state.batteries);

  return (
    <Screen>
      <TopBar title="Past batteries" />
      {past.length === 0 ? (
        <p className={s.empty}>No past batteries yet. When you replace a pack, it moves here.</p>
      ) : (
        <>
          <ul className={s.pastCard} style={{ margin: 0, listStyle: "none" }}>
            {past.map(({ b, from, to, months, letter }) => (
              <li key={b.id} className={s.pastRow}>
                <span className={s.pastBadge} aria-hidden="true">
                  {letter}
                </span>
                <span className={s.linkText}>
                  <strong>{b.name ?? `Old ${letter}`}</strong>
                  <span>
                    {fmtMonthYear(from)} to {fmtMonthYear(to)}
                  </span>
                </span>
                <strong>
                  {months} {months === 1 ? "month" : "months"}
                </strong>
              </li>
            ))}
          </ul>
          <p className={s.note}>
            <img src="/icons/calendar-spark-18.svg" width={18} height={18} alt="" />
            <span>
              Past batteries lasted about {avg} {avg === 1 ? "month" : "months"}.
              {watch ? ` This shapes ${watch.battery.id}'s forecast.` : " This shapes your forecasts."}
            </span>
          </p>
        </>
      )}
    </Screen>
  );
}
