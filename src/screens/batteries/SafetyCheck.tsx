/** B3 Safety check (Figma 3070:342) and B4 Stop using (Figma 3088:567). */
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCiclo } from "../../state/hooks";
import { BatteryBadge, Button, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useRouteBattery, displayName } from "./logic";
import { Missing } from "./shared";
import s from "./batteries.module.css";

const QUESTIONS = [
  { key: "hot", icon: "flame", text: "Hot when it is not charging?", reason: "Overheating reported" },
  { key: "smell", icon: "wind", text: "Any strange smell?", reason: "Strange smell reported" },
  { key: "swollen", icon: "swell", text: "Swollen or cracked case?", reason: "Swollen case reported" },
] as const;
type Key = (typeof QUESTIONS)[number]["key"];

export function SafetyCheck() {
  const b = useRouteBattery();
  const { actions } = useCiclo();
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<Record<Key, boolean>>({ hot: false, smell: false, swollen: false });
  if (!b) return <Missing />;
  const yes = QUESTIONS.filter((q) => answers[q.key]);

  const done = () => {
    if (yes.length) {
      actions.recordSafetyCheck(b.id, false, yes.map((q) => q.key).join(","));
      navigate(`/batteries/${b.id}/stop?reason=${yes[0].key}`, { replace: true });
    } else {
      actions.recordSafetyCheck(b.id, true);
      navigate(`/batteries/${b.id}`, { replace: true });
    }
  };

  return (
    <Screen tabBar={false}>
      <div className={s.header}>
        <button type="button" className={s.backBtn} onClick={() => navigate(-1)} aria-label="Back">
          <img src="/icons/back.svg" width={20} height={20} alt="" />
        </button>
        <span className={s.spacer} />
        <BatteryBadge letter={b.id} />
        <span className={s.headerMeta}>{displayName(b)}</span>
      </div>
      <div className={s.titleBlock}>
        <h1>Quick safety check</h1>
        <p>Takes 20 seconds.</p>
      </div>
      <section className={s.card}>
        {QUESTIONS.map((q, i) => (
          <div key={q.key} className={s.stack} style={{ gap: 12 }}>
            {i > 0 && <span className={s.divider} />}
            <span className={s.question} id={`q-${q.key}`}>
              <img src={`/icons/batteries-${q.icon}.svg`} width={20} height={20} alt="" className={s.icon20} />
              {q.text}
            </span>
            <div className={s.yesNo} role="radiogroup" aria-labelledby={`q-${q.key}`}>
              <button type="button" role="radio" aria-checked={!answers[q.key]} onClick={() => setAnswers({ ...answers, [q.key]: false })}>
                No
              </button>
              <button type="button" role="radio" className={s.yesOn} aria-checked={answers[q.key]} onClick={() => setAnswers({ ...answers, [q.key]: true })}>
                Yes
              </button>
            </div>
          </div>
        ))}
      </section>
      <section className={cx(s.dangerCard, yes.length > 0 && s.dangerCardOn)} aria-live="polite">
        <h2>
          <img src="/icons/batteries-alert.svg" width={18} height={18} alt="" className={s.icon18} />
          If anything is yes
        </h2>
        <p>Stop using it. Keep it away from your bed and door. Smoke or fire: get out, call 911.</p>
      </section>
      <Button onClick={done}>Done</Button>
    </Screen>
  );
}

export function StopUsing() {
  const b = useRouteBattery();
  const { actions } = useCiclo();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  if (!b) return <Missing />;
  const key = params.get("reason");
  const reason =
    QUESTIONS.find((q) => q.key === key)?.reason ??
    (key === "damaged" ? "Damaged battery reported" : b.status === "recalled" ? "Recalled by the maker" : "Stopped for safety");

  return (
    <Screen tabBar={false} contentClassName={s.stopContent}>
      <div className={s.stopIcon}>
        <img src="/icons/batteries-alert-lg.svg" width={35.2} height={35.2} alt="" />
      </div>
      <div className={s.stopTitle}>
        <h1>Stop using {b.id}</h1>
        <span className={s.stopReason}>
          <BatteryBadge letter={b.id} />
          {reason}
        </span>
      </div>
      <ul className={s.steps} style={{ margin: 0, listStyle: "none" }}>
        <li className={s.step}>
          <span className={s.stepIcon}>
            <img src="/icons/batteries-plug.svg" width={18} height={18} alt="" className={s.icon18} />
          </span>
          Unplug it. Don&apos;t ride or charge it.
        </li>
        <li className={s.divider} aria-hidden="true" />
        <li className={s.step}>
          <span className={s.stepIcon}>
            <img src="/icons/batteries-door.svg" width={18} height={18} alt="" className={s.icon18} />
          </span>
          Keep it away from your bed and door.
        </li>
        <li className={s.divider} aria-hidden="true" />
        <li className={s.step}>
          <span className={cx(s.stepIcon, s.stepIconDanger)}>
            <img src="/icons/batteries-phone.svg" width={18} height={18} alt="" className={s.icon18} />
          </span>
          Smoke or fire: get out and call 911.
        </li>
      </ul>
      <span className={s.grow} />
      <a href="tel:911" className={s.dangerBtn}>
        Call 911
      </a>
      <Button
        variant="secondary"
        onClick={() => {
          actions.stopUsing(b.id);
          navigate(`/batteries/${b.id}`, { replace: true });
        }}
      >
        I moved it safely
      </Button>
    </Screen>
  );
}
