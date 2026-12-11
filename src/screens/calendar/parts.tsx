import { Link, useLocation } from "react-router-dom";
import { cx } from "../../ui/cx";
import { useCiclo, useNow } from "../../state/hooks";
import { bannerText, monthLong, monthShort, overnightThisMonth } from "./data";
import { useInsight } from "../../lib/api";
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
  const charges = state.log.filter((e) => e.type === "charge" && new Date(e.at).getMonth() === now.getMonth() && new Date(e.at).getFullYear() === now.getFullYear()).length;
  // The banner's habit tip is written by watsonx Granite from this month's charging; the rule text shows meanwhile.
  // Needs some charging history first; with none, the rule text is all there is to say.
  const insight = useInsight("month", charges >= 3 ? `${now.getFullYear()}-${now.getMonth()}|${charges}|${overnight}` : "", bannerText(overnight), [
    `This month: ${charges} charges, ${overnight} left on the charger overnight.`,
  ]);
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
        <p className={s.bannerText}>{insight.text}</p>
      </section>
    </>
  );
}
