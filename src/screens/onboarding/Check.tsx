import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Button, Sheet, TextButton } from "../../ui";
import { useCiclo } from "../../state/hooks";
import type { Battery, SafetyMark } from "../../state/types";
import { fmtMade } from "../../lib/format";
import { P, markLabel, useFlow } from "./flow";
import { Steps } from "./parts";
import o from "./onboarding.module.css";

type Field = "capacity" | "voltage" | "made" | "mark";
const THIS_MONTH = new Date().toISOString().slice(0, 7);
const MARKS: SafetyMark[] = ["UL 2849", "UL 2271", "none", "unknown"];

/** O4 Check what we read (sheet over the camera). Every value can be corrected inline. */
export default function Check() {
  const { state, actions } = useCiclo();
  const { go } = useFlow();
  const d = state.draft;
  const [editing, setEditing] = useState<Field | null>(null);
  const [val, setVal] = useState("");

  const start = (f: Field, v: string) => {
    setEditing(f);
    setVal(v);
  };
  const commit = (f: Field, raw = val) => {
    const n = Number(raw);
    const patch: Partial<Battery> = {};
    if (f === "capacity" && n > 0 && n < 100) patch.capacityAh = Math.round(n * 10) / 10;
    if (f === "voltage" && n > 0 && n < 200) patch.voltage = Math.round(n * 10) / 10;
    if (f === "made" && /^\d{4}-\d{2}$/.test(raw)) patch.made = raw;
    if (f === "mark" && MARKS.includes(raw as SafetyMark)) patch.safetyMark = raw as SafetyMark;
    if (Object.keys(patch).length) actions.updateDraft(patch);
    setEditing(null);
  };
  const keys = (f: Field) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") commit(f);
    if (e.key === "Escape") setEditing(null);
  };

  const wh = d?.capacityAh && d?.voltage ? Math.round(d.capacityAh * d.voltage) : undefined;

  const row = (f: Field, label: string, shown: ReactNode, editor: ReactNode, initial: string) => (
    <div className={o.kv}>
      <span className={o.kvKey}>{label}</span>
      {editing === f ? (
        <span className={o.kvVal}>{editor}</span>
      ) : (
        <>
          <span className={o.kvVal}>{shown}</span>
          <button type="button" className={o.iconBtn} onClick={() => start(f, initial)} aria-label={`Edit ${label.toLowerCase()}`}>
            <img src="/icons/onboarding-edit.svg" width={16} height={16} alt="" />
          </button>
        </>
      )}
    </div>
  );

  const num = (f: Field, unit: string, label: string) => (
    <>
      <input
        className={o.inlineInput}
        type="number"
        inputMode="decimal"
        autoFocus
        aria-label={label}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onBlur={() => commit(f)}
        onKeyDown={keys(f)}
      />{" "}
      <span className={o.unit}>{unit}</span>
    </>
  );

  return (
    <Sheet label="Is this right?" onClose={() => go(P.scan, { replace: true })} className={o.sheet}>
      <Steps at={2} />
      <span className={`${o.iconTile} ${o.iconTileLg}`}>
        <img src="/icons/onboarding-scan-check.svg" width={30} height={30} alt="" />
      </span>
      <h1 className={o.title}>Is this right?</h1>
      <p className={o.spark}>
        <img src="/icons/onboarding-spark-brand.svg" width={16} height={16} alt="" />
        Read from your photo
      </p>
      <div className={o.list}>
        {row(
          "capacity",
          "Capacity",
          d?.capacityAh ? `${d.capacityAh} Ah${wh ? ` · ${wh} Wh` : ""}` : "—",
          num("capacity", "Ah", "Capacity in amp hours"),
          String(d?.capacityAh ?? ""),
        )}
        {row("voltage", "Voltage", d?.voltage ? `${d.voltage} V` : "—", num("voltage", "V", "Voltage"), String(d?.voltage ?? ""))}
        {row(
          "made",
          "Made",
          d?.made ? fmtMade(d.made) : "—",
          <input
            className={`${o.inlineInput} ${o.inlineWide}`}
            type="month"
            autoFocus
            aria-label="Month made"
            value={val}
            max={THIS_MONTH}
            onChange={(e) => setVal(e.target.value)}
            onBlur={() => commit("made")}
            onKeyDown={keys("made")}
          />,
          d?.made ?? "",
        )}
        {row(
          "mark",
          "Safety mark",
          markLabel(d?.safetyMark),
          <select
            className={`${o.inlineInput} ${o.inlineWide}`}
            autoFocus
            aria-label="Safety mark"
            value={val}
            onChange={(e) => commit("mark", e.target.value)}
            onBlur={() => setEditing(null)}
          >
            {MARKS.map((m) => (
              <option key={m} value={m}>
                {markLabel(m)}
              </option>
            ))}
          </select>,
          d?.safetyMark ?? "unknown",
        )}
      </div>
      <Button onClick={() => go(P.history)} disabled={!d?.capacityAh || !d?.voltage}>
        Looks right
      </Button>
      <TextButton onClick={() => go(P.scan, { replace: true })}>Retake photo</TextButton>
    </Sheet>
  );
}
