import { Link, useLocation } from "react-router-dom";
import { cx } from "../../ui";
import { useCiclo, useNow } from "../../state/store";
import { bannerText, monthLong, monthShort, overnightThisMonth } from "./data";
import s from "./calendar.module.css";

const TABS = [
  { to: "/calendar", label: "Summary" },
  { to: "/calendar/month", label: "Calendar" },
  { to: "/calendar/history", label: "History" },
] as const;

/** "December 2026", Summary / Calendar / History switcher and the monthly insight banner. */
export function CalendarHeader() {
  const { state } = useCiclo();
  const { pathname } = useLocation();
  const now = new Date(useNow(60_000));
  const overnight = overnightThisMonth(state.log, now);
  return (
    <>
      <h1 className={cx("t-large", s.monthTitle)}>
        <span>{monthLong(now)}</span>
        <span>{now.getFullYear()}</span>
      </h1>
      <nav className={s.tabs} aria-label="Calendar views">
        {TABS.map((t) => {
          const on = pathname.replace(/\/$/, "") === t.to;
          return (
            <Link key={t.to} to={t.to} replace className={cx(s.tab, on && s.tabOn)} aria-current={on ? "page" : undefined}>
              {t.label}
            </Link>
          );
        })}
      </nav>
      <section className={s.banner} aria-label="This month">
        <span className={s.bannerChip}>{monthShort(now)}</span>
        <p className={s.bannerText}>{bannerText(overnight)}</p>
      </section>
    </>
  );
}
