import { useNavigate } from "react-router-dom";
import { BatteryBadge, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo, useNow } from "../../state/hooks";
import { CalendarHeader } from "./parts";
import { dayKey, marksByDay, monthDay, monthShort, replaceWindow, watchBattery } from "./data";
import s from "./calendar.module.css";

const WEEKDAYS = [
  ["S", "Sunday"],
  ["M", "Monday"],
  ["T", "Tuesday"],
  ["W", "Wednesday"],
  ["T", "Thursday"],
  ["F", "Friday"],
  ["S", "Saturday"],
] as const;

function MonthGrid() {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const now = new Date(useNow(60_000));
  const todayKey = dayKey(now);
  const marks = marksByDay(state.log);
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  const cells: (Date | null)[] = Array.from({ length: first.getDay() }, () => null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(now.getFullYear(), now.getMonth(), d));
  while (cells.length % 7) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <section className={s.monthCard} aria-label="This month">
      <div className={s.weekdays}>
        {WEEKDAYS.map(([l, full], i) => (
          <abbr key={i} title={full}>
            {l}
          </abbr>
        ))}
      </div>
      {weeks.map((w, i) => (
        <div key={i} className={s.week}>
          {w.map((d, j) => {
            if (!d) return <span key={j} className={s.cell} />;
            const k = dayKey(d);
            const m = marks.get(k);
            const isToday = k === todayKey;
            const future = !isToday && d > now;
            const cls = cx(s.day, isToday ? s.dayToday : m?.overnight ? s.dayOvernight : m?.any && s.dayActive);
            const parts = [monthDay(d)];
            if (isToday) parts.push("today");
            if (m?.charges) parts.push(`${m.charges} ${m.charges === 1 ? "charge" : "charges"}`);
            if (m?.overnight) parts.push("left charging overnight");
            if (m?.rides) parts.push(`${m.rides} ${m.rides === 1 ? "ride" : "rides"}`);
            return (
              <span key={j} className={s.cell}>
                {future ? (
                  <span className={cls} aria-label={parts.join(", ")}>
                    {d.getDate()}
                  </span>
                ) : (
                  <button
                    type="button"
                    className={cls}
                    aria-label={parts.join(", ")}
                    aria-current={isToday ? "date" : undefined}
                    onClick={() => navigate(`/calendar/day/${k}`)}
                  >
                    {d.getDate()}
                  </button>
                )}
              </span>
            );
          })}
        </div>
      ))}
      <div className={s.monthLegend}>
        <span>
          <img src="/icons/calendar-dot-overnight.svg" width={14} height={14} alt="" />
          Left charging overnight
        </span>
        <span>
          <img src="/icons/calendar-dot-today.svg" width={14} height={14} alt="" />
          Today
        </span>
      </div>
    </section>
  );
}

function ReplaceTimeline() {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const now = new Date(useNow(60_000));
  const watch = watchBattery(state.batteries);
  if (!watch) return null;
  const { from, to } = replaceWindow(watch.at);
  const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() + i, 1));
  const on = (d: Date) => +d === +from || +d === +to;
  // Within the 6-month strip the month names are enough (Figma: "Mar to Apr"); further out, add the year.
  const beyond = +to > +months[months.length - 1];
  const label = `Replace around ${monthShort(from)} to ${monthShort(to)}${beyond ? ` ${to.getFullYear()}` : ""}`;
  return (
    <section className={s.replaceCard}>
      <button type="button" className={s.replaceRow} onClick={() => navigate(`/calendar/get-ready/${watch.battery.id}`)}>
        <BatteryBadge letter={watch.battery.id} />
        <strong>{label}</strong>
        <img src="/icons/calendar-spark.svg" width={16} height={16} alt="" />
      </button>
      <ol className={s.months} aria-label={`Next six months. ${label}`}>
        {months.map((d) => (
          <li key={+d} className={on(d) ? s.monthOn : undefined}>
            {monthShort(d)}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** C1 Calendar · month */
export default function Month() {
  return (
    <Screen>
      <CalendarHeader />
      <MonthGrid />
      <ReplaceTimeline />
    </Screen>
  );
}
