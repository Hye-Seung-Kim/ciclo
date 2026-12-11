/** B1 Batteries (Figma 3070:161). */
import { Link, useNavigate } from "react-router-dom";
import { useCiclo, useNow } from "../../state/hooks";
import { milesLeft, planShift, replaceAround } from "../../lib/energy";
import { ordinal } from "../../lib/format";
import { BatteryBadge, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { activePacks, displayName, monthYear } from "./logic";
import { StatusTag, Fades } from "./shared";
import s from "./batteries.module.css";

const WEEK = 7 * 86_400_000;

export default function BatteriesList() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const now = useNow(5000);
  const temp = state.weather.tempF;
  const packs = activePacks(state);
  const live = (id: string) => actions.level(id);

  const plan = planShift({ ...state, batteries: state.batteries.map((b) => ({ ...b, level: live(b.id) })) });
  const range = Math.round(packs.filter((b) => b.status === "ok" || b.status === "watch").reduce((t, b) => t + milesLeft(b, temp, live(b.id)), 0));
  const toWatch = packs.filter((b) => b.status !== "ok").length;

  // Weekly safety check: the pack checked longest ago (watch packs first).
  const due = [...packs]
    .filter((b) => b.status === "ok" || b.status === "watch")
    .map((b) => ({ b, last: b.lastSafetyCheck ? Date.parse(b.lastSafetyCheck) : 0 }))
    .sort((x, y) => (x.b.status === "watch" ? 0 : 1) - (y.b.status === "watch" ? 0 : 1) || x.last - y.last)[0];
  const dueNow = due && now - due.last >= WEEK;
  const dueText = due
    ? dueNow
      ? `Weekly safety check · due today`
      : `Weekly safety check · next in ${Math.max(1, Math.ceil((due.last + WEEK - now) / 86_400_000))} days`
    : null;

  return (
    <Screen overlay={<Fades />}>
      <div className={s.b1Head}>
        <h1>Batteries</h1>
        <span className={s.spacer} />
        <Link to="/batteries/compare" className={s.b1Action}>
          Compare
        </Link>
        <Link to="/batteries/add" className={s.b1Action}>
          <img src="/icons/batteries-plus.svg" width={18} height={18} alt="" className={s.icon18} />
          Add
        </Link>
      </div>

      <section className={s.summary} aria-label="Today">
        <div className={s.summaryStats}>
          <div className={s.stat}>
            <span className={s.statValue}>{range} mi</span>
            <span className={s.statLabel}>Range today</span>
          </div>
          <span className={s.statSep} />
          <div className={s.stat}>
            <span className={s.statValue}>{packs.length}</span>
            <span className={s.statLabel}>Batteries</span>
          </div>
          <span className={s.statSep} />
          <div className={s.stat}>
            <span className={cx(s.statValue, toWatch > 0 && s.statCaution)}>{toWatch}</span>
            <span className={s.statLabel}>To watch</span>
          </div>
        </div>
        <div className={s.stack} style={{ gap: 8 }}>
          <h2 className={s.orderTitle}>
            <img src="/icons/batteries-spark-dark.svg" width={14} height={14} alt="" className={s.icon14} />
            Suggested order for today
          </h2>
          <ol className={s.order} style={{ margin: 0, listStyle: "none" }}>
            {plan.items.length === 0 && <li className={s.orderEmpty}>No battery ready to ride</li>}
            {plan.items.map((it, i) => {
              const last = i === plan.items.length - 1 && it.battery.status === "watch";
              return (
                <li key={it.battery.id} style={{ display: "contents" }}>
                  {i > 0 && <img src="/icons/batteries-chev-dark.svg" width={14} height={14} alt="" className={s.icon14} />}
                  <span className={cx(s.orderItem, last && s.orderLast)}>
                    <BatteryBadge letter={it.battery.id} light />
                    {ordinal(it.order)}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {packs.map((b) => {
        const lvl = Math.round(live(b.id));
        const danger = b.status === "stopped" || b.status === "recalled";
        return (
          <button key={b.id} type="button" className={s.packCard} onClick={() => navigate(`/batteries/${b.id}`)} aria-label={`${displayName(b)}, ${b.health}% health`}>
            <span className={s.row}>
              <BatteryBadge letter={b.id} />
              <span className={s.packName}>{b.name ? `${displayName(b)} · ${b.name}` : displayName(b)}</span>
              <StatusTag b={b} />
              <span className={s.spacer} />
              <span className={s.packLevel}>{lvl}% charged</span>
              <span className={s.openBtn}>
                <img src="/icons/batteries-ne.svg" width={16} height={16} alt="" className={s.icon16} />
              </span>
            </span>
            <span className={s.packNums}>
              <span className={s.stack}>
                <span className={s.bigPct}>{b.health}%</span>
                <span className={s.smallLabel}>health</span>
              </span>
              <span className={s.spacer} />
              <span className={s.stack} style={{ alignItems: "flex-end" }}>
                <span className={s.replaceVal}>{danger ? "Now" : monthYear(replaceAround(b))}</span>
                <span className={s.smallLabel}>{danger ? "replace" : "replace around"}</span>
              </span>
            </span>
            <span className={s.healthBar}>
              <span className={cx(s.healthFill, b.status === "watch" && s.fillCaution, danger && s.fillDanger)} style={{ width: `${b.health}%` }} />
            </span>
            {b.status === "watch" && b.drainingFaster && (
              <span className={s.drainNote}>
                <img src="/icons/batteries-spark-caution.svg" width={16} height={16} alt="" className={s.icon16} />
                Draining faster this week
              </span>
            )}
            {danger && (
              <span className={cx(s.drainNote, s.dangerNote)}>
                <img src="/icons/batteries-alert.svg" width={18} height={18} alt="" className={s.icon16} />
                {b.status === "recalled" ? "Recalled. Don't ride or charge it." : "Stopped. Don't ride or charge it."}
              </span>
            )}
          </button>
        );
      })}

      {due && dueText && (
        <Link to={`/batteries/${due.b.id}/safety-check`} className={s.infoRow}>
          <img src="/icons/batteries-shield.svg" width={20} height={20} alt="" className={s.icon20} />
          <span>{dueText}</span>
          <img src="/icons/batteries-chev-brand.svg" width={18} height={18} alt="" className={s.icon18} />
        </Link>
      )}

      {packs.length === 0 && (
        <Link to="/batteries/add" className={s.infoRow}>
          <img src="/icons/batteries-plus.svg" width={20} height={20} alt="" className={s.icon20} />
          <span>Add your first battery</span>
          <img src="/icons/batteries-chev-brand.svg" width={18} height={18} alt="" className={s.icon18} />
        </Link>
      )}
    </Screen>
  );
}
