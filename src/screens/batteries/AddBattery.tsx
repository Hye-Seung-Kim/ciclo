/** B11 Add battery (Figma 3143:885). */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCiclo } from "../../state/hooks";
import { Button, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { activePacks, listWords } from "./logic";
import s from "./batteries.module.css";


export default function AddBattery() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const [moveNote, setMoveNote] = useState(false);
  const have = activePacks(state)
    .map((b) => b.id)
    .sort();
  // Same rule as actions.startDraft(): first free sticker letter.
  const next = "ABCDEFGH".split("").find((l) => !have.includes(l));

  const go = (path: string) => {
    actions.startDraft(next);
    navigate(path);
  };
  const chev = <img src="/icons/batteries-chev16.svg" width={16} height={16} alt="" className={s.icon16} />;

  return (
    <Screen>
      <div className={s.header}>
        <button type="button" className={s.backBtn} onClick={() => navigate(-1)} aria-label="Back" style={{ borderRadius: 12 }}>
          <img src="/icons/back.svg" width={20} height={20} alt="" />
        </button>
        <h1 className={s.headerTitle}>Add a battery</h1>
      </div>
      {next ? (
        <>
          <p className={s.intro}>Put sticker {next} on first to tell your batteries apart.</p>
          <div className={s.stickerCard}>
            <span className={s.bigLetter} aria-hidden="true">
              {next}
            </span>
            <div className={s.stack} style={{ gap: 2 }}>
              <span className="t-headline">Next sticker: {next}</span>
              <span className="t-sub">{have.length ? `You have ${listWords(have)}` : "This is your first battery"}</span>
            </div>
          </div>
        </>
      ) : (
        <p className={s.intro}>You already have {have.length} batteries. Remove or replace one to add another.</p>
      )}

      <h2 className={s.sectionLabel}>How do you want to add it?</h2>
      <div className={s.listCard}>
        <button type="button" className={s.optRow} onClick={() => go("/onboarding/scan?from=batteries")} disabled={!next}>
          <span className={s.iconTile} style={{ borderRadius: 12 }}>
            <img src="/icons/batteries-scan20.svg" width={20} height={20} alt="" className={s.icon20} />
          </span>
          <span className={s.stack} style={{ gap: 2, flex: 1 }}>
            <span className={s.optTitle}>
              Scan the label <span className={s.bestTag}>Best</span>
            </span>
            <span className="t-sub">Reads model and safety mark</span>
          </span>
          {chev}
        </button>
        <span className={s.divider} />
        <button type="button" className={s.optRow} onClick={() => go("/onboarding/type?from=batteries")} disabled={!next}>
          <span className={cx(s.iconTile, s.iconTileSoft)} style={{ borderRadius: 12 }}>
            <img src="/icons/batteries-kbd.svg" width={20} height={20} alt="" className={s.icon20} />
          </span>
          <span className={s.stack} style={{ gap: 2, flex: 1 }}>
            <span className={s.optTitle}>Type it in</span>
            <span className="t-sub">If the label is worn or missing</span>
          </span>
          {chev}
        </button>
        <span className={s.divider} />
        <button type="button" className={s.optRow} onClick={() => setMoveNote((v) => !v)} aria-expanded={moveNote} aria-controls="move-note">
          <span className={cx(s.iconTile, s.iconTileSoft)} style={{ borderRadius: 12 }}>
            <img src="/icons/batteries-swap20.svg" width={20} height={20} alt="" className={s.icon20} />
          </span>
          <span className={s.stack} style={{ gap: 2, flex: 1 }}>
            <span className={s.optTitle}>Move from another phone</span>
            <span className="t-sub">Keeps its charge history</span>
          </span>
          {chev}
        </button>
        {moveNote && (
          <p id="move-note" className={s.optNote} role="status">
            Moving a battery from another phone is not available yet. Ciclo keeps history on the phone only. Scan the label to add it here.
          </p>
        )}
      </div>
      <span className={s.grow} />
      <Button onClick={() => go("/onboarding/scan?from=batteries")} disabled={!next}>
        Scan the label
      </Button>
    </Screen>
  );
}
