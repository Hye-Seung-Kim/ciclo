import { useRef, useState, type ChangeEvent } from "react";
import { scanCharger } from "../../lib/api";
import { fileToDataUrl } from "../../lib/image";
import { isDemoMode, SAMPLE_CHARGERS, sampleFile } from "../../lib/demo";
import { Button, Sheet, TextButton } from "../../ui";
import { useCiclo } from "../../state/hooks";
import { P, chargerMatches, chargerVoltsFor, hasMark, useFlow } from "./flow";
import { Steps, Who } from "./parts";
import o from "./onboarding.module.css";

/** O6 Charger check (sheet): the charger's printed output vs the pack. */
export default function Charger() {
  const { state, actions } = useCiclo();
  const { go } = useFlow();
  const d = state.draft;
  const letter = d?.id ?? "";
  const packV = d?.voltage ?? 48;
  const packAh = d?.capacityAh ?? 13;
  const expectedV = chargerVoltsFor(packV);

  // Start from the charger this pack should use; the rider corrects it from the charger's label.
  const [volts, setVolts] = useState(String(d?.charger?.outputV ?? expectedV));
  const [amps, setAmps] = useState(String(d?.charger?.outputA ?? 2));
  const [editing, setEditing] = useState(false);
  const [reading, setReading] = useState(false);
  const [readMsg, setReadMsg] = useState<string | null>(null);
  const [readFromPhoto, setReadFromPhoto] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  /** Photo of the charger brick's label → watsonx vision reads the DC output (V / A). */
  const onPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) await readPhoto(f);
  };
  const [demo] = useState(isDemoMode);
  const readPhoto = async (f: File) => {
    setReading(true);
    setReadMsg(null);
    try {
      const r = await scanCharger(await fileToDataUrl(f));
      if (r.ok) {
        setVolts(String(r.fields.outputV));
        if (r.fields.outputA) setAmps(String(r.fields.outputA));
        setReadFromPhoto(true);
        setEditing(false);
      } else setReadMsg(r.message);
    } catch {
      setReadMsg("That file couldn't be opened as a photo.");
    }
    setReading(false);
  };

  const v = Number(volts);
  const a = Number(amps);
  const valid = v > 0 && a > 0;
  const matches = valid && chargerMatches(packV, packAh, v, a);
  const nextPath = hasMark(d?.safetyMark) ? P.ready : P.noMark;

  const onContinue = () => {
    if (valid) actions.updateDraft({ charger: { outputV: v, outputA: a, matches, checkedAt: new Date().toISOString() } });
    go(nextPath);
  };

  return (
    <Sheet label="Now the charger" onClose={() => go(P.history, { replace: true })} className={o.sheet}>
      <Steps at={4} />
      {letter && <Who letter={letter} />}
      <span className={o.iconTile}>
        <img src="/icons/onboarding-plug.svg" width={30.24} height={30.24} alt="" />
      </span>
      <h1 className={o.title}>Now the charger</h1>
      <p className={o.lead}>A wrong charger can overheat the battery.</p>
      <Button variant="soft" onClick={() => fileRef.current?.click()} disabled={reading}>
        {reading ? "Reading the charger label…" : readFromPhoto ? "Scan the charger label again" : "Scan the charger label"}
      </Button>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
      {demo && (
        <div className={o.samples} aria-label="Sample charger labels (demo)">
          {SAMPLE_CHARGERS.map((c) => (
            <button key={c.src} type="button" className={o.sample} disabled={reading} onClick={async () => readPhoto(await sampleFile(c.src))}>
              <img src={c.src} alt="" />
              <span>{c.label}</span>
            </button>
          ))}
        </div>
      )}
      {readMsg && (
        <p className={o.note} role="status">
          {readMsg}
        </p>
      )}
      <div className={o.list}>
        <div className={o.kv}>
          <span className={o.kvKey}>Charger output{readFromPhoto ? " · read from photo" : ""}</span>
          {editing ? (
            <span className={o.kvVal}>
              <input
                className={o.inlineInput}
                style={{ width: 72, padding: "4px 6px" }}
                type="number"
                inputMode="decimal"
                step="0.1"
                autoFocus
                aria-label="Charger output volts"
                value={volts}
                onChange={(e) => setVolts(e.target.value)}
              />{" "}
              <span className={o.unit}>V</span>
              <input
                className={o.inlineInput}
                style={{ width: 48, padding: "4px 6px" }}
                type="number"
                inputMode="decimal"
                step="0.5"
                aria-label="Charger output amps"
                value={amps}
                onChange={(e) => setAmps(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && setEditing(false)}
              />{" "}
              <span className={o.unit}>A</span>
            </span>
          ) : (
            <span className={o.kvVal}>{valid ? `${v} V · ${a} A` : "—"}</span>
          )}
          <button
            type="button"
            className={o.iconBtn}
            onClick={() => setEditing(!editing)}
            aria-label={editing ? "Done editing charger output" : "Edit charger output"}
          >
            <img src={editing ? "/icons/onboarding-check-sm.svg" : "/icons/onboarding-edit.svg"} width={16} height={16} alt="" />
          </button>
        </div>
        <div className={o.kv}>
          <span className={o.kvKey}>{letter ? `Fits Battery ${letter}` : "Fits this battery"}</span>
          <span className={`${o.kvVal} ${matches ? "" : o.kvCaution}`}>{matches ? "Yes" : "No"}</span>
          {matches && <img className={o.kvIcon} src="/icons/onboarding-check-sm.svg" width={18} height={18} alt="" />}
        </div>
      </div>
      {!matches && valid && (
        <p className={o.note} role="status">
          A {packV} V pack needs a {expectedV} V charger at {Math.round(Math.max(2, packAh * 0.5) * 10) / 10} A or less. Don't charge with this one.
        </p>
      )}
      <Button onClick={onContinue}>Continue</Button>
      <TextButton onClick={() => go(nextPath)}>Skip for now</TextButton>
    </Sheet>
  );
}
