import { useState } from "react";
import { Button, Segmented, Sheet, TextButton } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo } from "../../state/hooks";
import { P, useFlow } from "./flow";
import { Steps, Who } from "./parts";
import o from "./onboarding.module.css";
import s from "./History.module.css";

type Age = "new" | "lt6" | "6to12" | "gt12";
type Range = "same" | "less" | "much";

const AGES: { value: Age; label: string; months: number; health: number }[] = [
  { value: "new", label: "It is new", months: 0, health: 100 },
  { value: "lt6", label: "Under 6 months", months: 3, health: 97 },
  { value: "6to12", label: "6 to 12 months", months: 9, health: 92 },
  { value: "gt12", label: "Over a year", months: 18, health: 84 },
];
const RANGES: { value: Range; label: string; health: number }[] = [
  { value: "same", label: "Just as far", health: 98 },
  { value: "less", label: "A bit less", health: 86 },
  { value: "much", label: "Much less", health: 70 },
];

/**
 * Starting health estimate from what the rider tells us: the average of what this age usually means
 * and how far the pack still goes compared to new. The learned model refines it after ~10 charges.
 */
function estimate(age: Age, range: Range) {
  const a = AGES.find((x) => x.value === age)!;
  const r = RANGES.find((x) => x.value === range)!;
  const since = new Date();
  since.setMonth(since.getMonth() - a.months);
  return { health: Math.round((a.health + r.health) / 2), inUseSince: since.toISOString() };
}

/** O5 Battery history (sheet). */
export default function History() {
  const { state, actions } = useCiclo();
  const { go } = useFlow();
  const [age, setAge] = useState<Age | null>(null);
  const [range, setRange] = useState<Range>("same");
  const letter = state.draft?.id ?? "";

  const pickAge = (a: Age) => {
    setAge(a);
    if (a === "new") setRange("same");
  };

  const next = () => {
    if (!age) return;
    actions.updateDraft(estimate(age, range));
    go(P.charger);
  };

  return (
    <Sheet label="How old is it?" onClose={() => go(P.check, { replace: true })} className={o.sheet}>
      <Steps at={3} />
      {letter && <Who letter={letter} />}
      <h1 className={o.title}>How old is it?</h1>
      <div className={o.list} role="radiogroup" aria-label="How old is it?">
        {AGES.map((a) => (
          <button
            key={a.value}
            type="button"
            role="radio"
            aria-checked={age === a.value}
            className={cx(s.choice, age === a.value && s.on)}
            onClick={() => pickAge(a.value)}
          >
            <span>{a.label}</span>
            {age === a.value && <img src="/icons/onboarding-check.svg" width={20} height={20} alt="" />}
          </button>
        ))}
      </div>
      <p className={s.label}>
        Compared to new, it goes
      </p>
      <Segmented options={RANGES} value={range} onChange={setRange} label="Compared to new, it goes" />
      <Button onClick={next} disabled={!age}>
        Next
      </Button>
      {/* Not sure: keep the defaults (full health, in use from today); the model learns it from charges. */}
      <TextButton onClick={() => go(P.charger)}>Not sure</TextButton>
    </Sheet>
  );
}
