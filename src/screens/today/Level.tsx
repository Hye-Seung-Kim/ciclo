/**
 * Update charge level (sheet over Today). Level 0 data: the rider tells Ciclo what the bike's display shows,
 * which corrects the estimate and restarts a running ride/charge from that value.
 * Not a Figma frame: it reuses the H4 sheet layout.
 */
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BatteryBadge, Button, Sheet, TextButton } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo } from "../../state/hooks";
import { usable } from "../../lib/energy";
import { TodayView } from "./Today";
import s from "./today.module.css";

export default function LevelSheet() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const back = params.get("back") ?? "/today";
  const packs = state.batteries.filter(usable);
  const [id, setId] = useState(params.get("battery") ?? (state.session.kind !== "idle" ? state.session.batteryId : packs[0]?.id) ?? "");
  const current = id ? actions.level(id) : 0;
  const [value, setValue] = useState(current);
  const close = () => navigate(back, { replace: true });

  return (
    <>
      <TodayView />
      <Sheet label="Update charge level" onClose={close}>
        <h1 className="t-large">What does your bike show?</h1>
        <p className="t-sub">Ciclo estimates the level from time and weather. Correct it when the display says something else.</p>
        {packs.length > 1 && (
          <div className={s.choiceRow} role="radiogroup" aria-label="Battery">
            {packs.map((b) => (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={b.id === id}
                className={cx(s.choice, b.id === id && s.choiceOn)}
                onClick={() => {
                  setId(b.id);
                  setValue(actions.level(b.id));
                }}
              >
                <BatteryBadge letter={b.id} />
                {actions.level(b.id)}%
              </button>
            ))}
          </div>
        )}
        <label className={s.levelLabel}>
          <span className="t-display">{value}%</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={value}
            onChange={(e) => setValue(Number(e.target.value))}
            aria-label={`Battery ${id} level`}
            className={s.levelRange}
          />
        </label>
        <div className={s.quickRow}>
          {[20, 40, 60, 80, 100].map((v) => (
            <button key={v} type="button" className={cx(s.quick, value === v && s.quickOn)} onClick={() => setValue(v)}>
              {v}%
            </button>
          ))}
        </div>
        <Button
          disabled={!id}
          onClick={() => {
            actions.setLevel(id, value);
            close();
          }}
        >
          Save {value}% for {id}
        </Button>
        <TextButton onClick={close}>Cancel</TextButton>
      </Sheet>
    </>
  );
}
