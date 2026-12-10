import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Button, Screen, Toggle, TopBar } from "../../ui";
import { useCiclo, useNow } from "../../state/store";
import { minutesLostPerDay, replaceAround } from "../../lib/energy";
import { DOLLARS_PER_MIN, loadSavings, replaceWindow, storeSavings, watchBattery, type Savings } from "./data";
import s from "./calendar.module.css";

/** C2 Get ready for B */
export default function GetReady() {
  const { id = "" } = useParams();
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const [plan, setPlan] = useState<Savings>(loadSavings);
  const now = new Date(useNow(60_000));
  const b = state.batteries.find((x) => x.id === id && x.status !== "retired") ?? (id ? undefined : watchBattery(state.batteries)?.battery);
  if (!b) return <Navigate to="/calendar" replace />;

  const lost = minutesLostPerDay(b, state.weather.tempF);
  const dollars = Math.round(lost * DOLLARS_PER_MIN);
  const { from } = replaceWindow(replaceAround(b));
  const days = Math.max(1, Math.ceil((+from - +now) / 86_400_000));
  const left = Math.max(0, plan.goal - plan.saved);
  const perDay = Math.ceil(left / days);
  const byMonth = from.toLocaleDateString("en-US", { month: "long" });
  const pct = Math.min(100, (plan.saved / plan.goal) * 100);

  const update = (patch: Partial<Savings>) => {
    const next = { ...plan, ...patch };
    setPlan(next);
    storeSavings(next);
  };

  const setReminder = (on: boolean) => {
    update({ reminder: on });
    if (on) {
      actions.notify({
        title: "Savings reminder on",
        body: `We'll remind you each day to put $${perDay} toward a new ${b.id}.`,
        kind: "savings",
        to: `/calendar/get-ready/${b.id}`,
      });
    }
  };

  return (
    <Screen>
      <TopBar title={`Get ready for ${b.id}`} />

      <section className={s.costCard}>
        <p>{b.id} is costing you</p>
        <p>{lost > 0 ? `about ${lost} min a day` : "almost no time yet"}</p>
        <p>{lost > 0 ? `About $${dollars} in deliveries` : "Its range is still close to a new pack"}</p>
      </section>

      <section className={s.saveCard} aria-labelledby="cal-save">
        <h2 id="cal-save">Save for a certified battery</h2>
        <div className={s.saveAmount}>
          <strong>${plan.saved}</strong>
          <span>of ${plan.goal}</span>
        </div>
        <div className={s.progress} role="progressbar" aria-valuemin={0} aria-valuemax={plan.goal} aria-valuenow={plan.saved} aria-label="Saved so far">
          <div style={{ width: `${pct}%` }} />
        </div>
        <div className={s.savePlan}>
          <span>{left > 0 ? `$${perDay} a day gets you there by ${byMonth}` : "You have enough for a certified battery"}</span>
          {left > 0 && (
            <button type="button" className={s.addSaved} aria-label={`Add $${perDay} to savings`} onClick={() => update({ saved: Math.min(plan.goal, plan.saved + perDay) })}>
              + ${perDay}
            </button>
          )}
        </div>
        <div className={s.hr} />
        <div className={s.toggleRow}>
          <span>Daily reminder</span>
          <Toggle on={plan.reminder} onChange={setReminder} label="Daily reminder" />
        </div>
      </section>

      <div className={s.spacer} />
      <Button onClick={() => navigate(`/calendar/replace/${b.id}`)}>How to replace {b.id}</Button>
    </Screen>
  );
}
