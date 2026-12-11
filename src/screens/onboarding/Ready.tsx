import { useEffect, useState } from "react";
import { checkRecall, type RecallResult } from "../../lib/api";
import { Navigate } from "react-router-dom";
import { Button, Sheet, TextButton } from "../../ui";
import { useCiclo } from "../../state/hooks";
import { P, hasMark, markLabel, nextLetter, useFlow } from "./flow";
import { Surface } from "./parts";
import o from "./onboarding.module.css";
import s from "./Ready.module.css";

function Check() {
  return <img className={o.kvIcon} src="/icons/onboarding-check-sm.svg" width={18} height={18} alt="" />;
}

/** O7 Battery ready (sheet): summary of the draft, then commit it. */
export default function Ready() {
  const { state, actions } = useCiclo();
  const { go, navigate, search, fromBatteries, finishPath } = useFlow();
  const [done, setDone] = useState(false);
  const d = state.draft;
  // Recall lookup (U.S. CPSC database) by the maker / model read from the label.
  const [recall, setRecall] = useState<RecallResult | null>(null);
  const model = d?.model;
  useEffect(() => {
    let alive = true;
    checkRecall(model?.split(" ")[0], model?.split(" ").slice(1).join(" ")).then((r) => alive && setRecall(r));
    return () => {
      alive = false;
    };
  }, [model]);
  const recallCheck = () => (recall ? { status: recall.status, at: new Date().toISOString(), message: recall.message, recalls: recall.recalls } : undefined);

  if (!d) return done ? null : <Navigate to={P.scan + search} replace />;

  const letter = d.id;
  const marked = hasMark(d.safetyMark);
  const ch = d.charger;

  const finish = () => {
    setDone(true);
    actions.commitDraft(recall ? { recallCheck: recallCheck() } : undefined);
    // Only the first run finishes onboarding (it also starts the learning week on Today).
    if (!state.onboarded) actions.completeOnboarding();
    navigate(finishPath, { replace: true });
  };

  const another = () => {
    setDone(true);
    actions.commitDraft(recall ? { recallCheck: recallCheck() } : undefined);
    // startDraft() would still see the old battery list in this render, so pick the next letter here.
    actions.startDraft(nextLetter(state.batteries, [letter]));
    go(P.scan);
  };

  return (
    <>
      <Surface />
      <Sheet label={`Battery ${letter} is set up`} onClose={finish} className={o.sheet}>
        <img className={s.mark} src="/img/onboarding-ciclo-mark.svg" width={88} height={88} alt="" />
        <h1 className={o.title}>Battery {letter} is set up</h1>
        <p className={o.lead}>
          Still learning {letter}. Sharper after 10 charges.
        </p>
        <div className={o.list}>
          <div className={o.kv}>
            <span className={o.kvKey}>Safety mark</span>
            <span className={`${o.kvVal} ${marked ? "" : o.kvCaution}`}>{marked ? d.safetyMark : markLabel(d.safetyMark)}</span>
            {marked && <Check />}
          </div>
          <div className={o.kv}>
            <span className={o.kvKey}>Charger</span>
            <span className={`${o.kvVal} ${ch && !ch.matches ? o.kvCaution : ""}`}>{!ch ? "Not checked" : ch.matches ? "Matches" : "Doesn't match"}</span>
            {ch?.matches && <Check />}
          </div>
          <div className={o.kv}>
            <span className={o.kvKey}>Recall</span>
            <span className={`${o.kvVal} ${recall?.status === "found" ? o.kvCaution : ""}`}>
              {!recall
                ? "Checking…"
                : recall.status === "none"
                  ? "None found"
                  : recall.status === "found"
                    ? `${recall.recalls.length} found`
                    : recall.status === "unknown"
                      ? "No model to check"
                      : "Couldn't check now"}
            </span>
            {recall?.status === "none" && <Check />}
          </div>
        </div>
        <Button onClick={finish}>{fromBatteries ? "Go to Batteries" : "Go to Today"}</Button>
        <TextButton onClick={another}>Add another battery</TextButton>
      </Sheet>
    </>
  );
}
