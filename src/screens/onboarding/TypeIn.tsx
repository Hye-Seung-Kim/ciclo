import { useState, type FormEvent } from "react";
import { Button, Screen, TopBar } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo } from "../../state/hooks";
import type { SafetyMark } from "../../state/types";
import { fmtMade } from "../../lib/format";
import { P, useEnsureDraft, useFlow } from "./flow";
import s from "./TypeIn.module.css";

type Choice = "UL 2271" | "UL 2849" | "UL 2272" | "none" | "unknown";
const CHOICES: { value: Choice; title: string; sub?: string }[] = [
  { value: "UL 2271", title: "UL 2271", sub: "Battery pack" },
  { value: "UL 2849", title: "UL 2849", sub: "Whole e-bike system" },
  { value: "UL 2272", title: "UL 2272", sub: "Scooter or other device" },
  { value: "none", title: "No mark" },
  { value: "unknown", title: "Not sure", sub: "We'll check your photo" },
];

/**
 * UL 2272 is a scooter / hoverboard standard, not one NYC accepts for e-bike batteries, and the shared
 * SafetyMark type has no value for it, so it is stored as "unknown" (the rider then sees O8).
 */
const toMark = (c: Choice): SafetyMark => (c === "UL 2272" ? "unknown" : c);

function months(): { value: string; label: string }[] {
  const out = [];
  const d = new Date();
  d.setDate(1);
  for (let i = 0; i < 12 * 10; i++) {
    const v = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    out.push({ value: v, label: fmtMade(v) });
    d.setMonth(d.getMonth() - 1);
  }
  return out;
}

/** O3b Type in the label. */
export default function TypeIn() {
  const draft = useEnsureDraft();
  const { actions } = useCiclo();
  const { go } = useFlow();
  const [monthList] = useState(months);

  const [cap, setCap] = useState(draft?.capacityAh ? String(draft.capacityAh) : "");
  const [volt, setVolt] = useState(draft?.voltage ? String(draft.voltage) : "");
  const [made, setMade] = useState(draft?.made ?? "");
  const [mark, setMark] = useState<Choice | null>(draft?.safetyMark ?? null);

  const capN = Number(cap);
  const voltN = Number(volt);
  const valid = capN > 0 && capN < 100 && voltN > 0 && voltN < 200 && !!made;

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    actions.updateDraft({ capacityAh: capN, voltage: voltN, made, safetyMark: toMark(mark ?? "unknown") });
    go(P.history);
  };

  return (
    <Screen tabBar={false} contentClassName={s.content}>
      <TopBar title="Type in the label" />
      <p className={s.intro}>Find these on the sticker on your battery.</p>

      <form className={s.form} onSubmit={save}>
        <div className={s.card}>
          <div className={s.pair}>
            <label className={s.field}>
              <span className={s.label}>Capacity</span>
              <span className={s.box}>
                <input
                  className={s.input}
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="1"
                  placeholder="13"
                  value={cap}
                  onChange={(e) => setCap(e.target.value)}
                  required
                />
                <span className={s.unit}>Ah</span>
              </span>
            </label>
            <label className={s.field}>
              <span className={s.label}>Voltage</span>
              <span className={s.box}>
                <input
                  className={s.input}
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="1"
                  placeholder="48"
                  value={volt}
                  onChange={(e) => setVolt(e.target.value)}
                  required
                />
                <span className={s.unit}>V</span>
              </span>
            </label>
          </div>

          <label className={s.field}>
            <span className={s.label}>Made</span>
            <span className={s.box}>
              <select className={cx(s.input, s.select, !made && s.placeholder)} value={made} onChange={(e) => setMade(e.target.value)} required>
                <option value="" disabled>
                  Choose month
                </option>
                {monthList.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <img className={s.down} src="/icons/onboarding-down.svg" width={18} height={18} alt="" />
            </span>
          </label>

          <fieldset className={s.marks}>
            <legend className={s.label}>Safety mark on the label</legend>
            <div className={s.options}>
              {CHOICES.map((c) => (
                <label key={c.value} className={cx(s.option, mark === c.value && s.optionOn)}>
                  <input className={s.radio} type="radio" name="mark" value={c.value} checked={mark === c.value} onChange={() => setMark(c.value)} />
                  <img src={mark === c.value ? "/icons/onboarding-radio-on.svg" : "/icons/onboarding-radio-off.svg"} width={20} height={20} alt="" />
                  <span className={s.optionText}>
                    <span className={s.optionTitle}>{c.title}</span>
                    {c.sub && <span className={s.optionSub}>{c.sub}</span>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <p className={s.recall}>
          <img src="/icons/onboarding-spark-brand.svg" width={16} height={16} alt="" />
          We'll check the mark against recall lists
        </p>

        <div className={s.grow} />
        <Button type="submit" disabled={!valid}>
          Save
        </Button>
      </form>
    </Screen>
  );
}
