/** B10 Battery settings (Figma 3136:884). */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCiclo } from "../../state/store";
import type { CicloState } from "../../state/types";
import { BatteryBadge, Button, Dialog, Screen } from "../../ui";
import { activePacks, useRouteBattery, listWords, displayName, demoRecall } from "./logic";
import { Missing } from "./shared";
import s from "./batteries.module.css";

const LETTERS = ["A", "B", "C", "D", "E"];


/** Move a pack to a new sticker letter, keeping its log and any running session. */
function relabel(state: CicloState, from: string, to: string): Partial<CicloState> {
  const sw = (id?: string) => (id === from ? to : id);
  const session = state.session.kind === "idle" ? state.session : { ...state.session, batteryId: sw(state.session.batteryId)! };
  return {
    batteries: state.batteries.map((b) => (b.id === from && b.status !== "retired" ? { ...b, id: to } : b)),
    log: state.log.map((e) => (e.batteryId === from || e.toBatteryId === from ? { ...e, batteryId: sw(e.batteryId), toBatteryId: sw(e.toBatteryId) } : e)),
    session,
  };
}

export default function Settings() {
  const b = useRouteBattery();
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const [name, setName] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  // Set together with a change that removes this :id, so we follow our own navigate() instead of redirecting.
  const [leaving, setLeaving] = useState(false);
  if (!b) return leaving ? null : <Missing />;
  const used = activePacks(state)
    .map((x) => x.id)
    .filter((id) => id !== b.id);
  const usedShown = used.filter((l) => LETTERS.includes(l));
  const value = name ?? b.name ?? "";

  const saveName = () => {
    if (name == null) return;
    const v = name.trim();
    actions.updateBattery(b.id, { name: v || undefined });
    setName(null);
  };
  const pick = (l: string) => {
    if (l === b.id || used.includes(l)) return;
    setLeaving(true);
    actions.patchState(relabel(state, b.id, l));
    navigate(`/batteries/${l}/settings`, { replace: true });
  };
  const rescan = () => {
    actions.patchState({ draft: { ...b } });
    navigate("/onboarding/scan?from=batteries");
  };
  const remove = () => {
    setLeaving(true);
    actions.retireBattery(b.id, "replaced");
    navigate("/batteries", { replace: true });
  };
  const demoRecallNow = () => {
    actions.markRecalled(b.id, demoRecall());
    navigate(`/batteries/${b.id}/recall`);
  };

  return (
    <Screen
      overlay={
        confirm && (
          <Dialog label={`Remove ${displayName(b)}?`} onClose={() => setConfirm(false)}>
            <h2 className={s.dialogTitle}>Remove {displayName(b)}?</h2>
            <p className={s.dialogText}>It moves to past batteries. Its history stays on this phone.</p>
            <div className={s.dialogBtns}>
              <button type="button" className={s.dangerBtn} onClick={remove}>
                Remove
              </button>
              <Button variant="soft" onClick={() => setConfirm(false)}>
                Cancel
              </Button>
            </div>
          </Dialog>
        )
      }
    >
      <div className={s.header}>
        <button type="button" className={s.backBtn} onClick={() => navigate(`/batteries/${b.id}`)} aria-label="Back" style={{ borderRadius: 12 }}>
          <img src="/icons/back.svg" width={20} height={20} alt="" />
        </button>
        <h1 className={s.headerTitle}>{displayName(b)}</h1>
        <span className={s.spacer} />
        <BatteryBadge letter={b.id} />
      </div>

      <section className={s.card} style={{ gap: 8 }}>
        <label htmlFor="battery-name" className={s.smallLabel}>
          Name
        </label>
        <div className={s.nameField}>
          <input
            id="battery-name"
            value={value}
            placeholder="Add a name, like Gray pack"
            maxLength={24}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
          />
          <img src="/icons/batteries-edit18.svg" width={18} height={18} alt="" className={s.icon18} />
        </div>
      </section>

      <section className={s.card} style={{ gap: 10 }}>
        <h2 className={s.smallLabel} id="sticker-label" style={{ fontWeight: 400 }}>
          Sticker
        </h2>
        <div className={s.stickers} role="radiogroup" aria-labelledby="sticker-label">
          {LETTERS.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={l === b.id} disabled={used.includes(l)} className={s.sticker} onClick={() => pick(l)}>
              {l}
            </button>
          ))}
        </div>
        {usedShown.length > 0 && (
          <p className="t-caption c-muted">
            {listWords(usedShown)} {usedShown.length === 1 ? "is" : "are"} already used.
          </p>
        )}
      </section>

      <nav className={s.listCard + " " + s.listCard20}>
        <button type="button" className={s.moreRow} onClick={rescan}>
          <span>Rescan label</span>
          <img src="/icons/batteries-chev18.svg" width={18} height={18} alt="" className={s.icon18} />
        </button>
        <span className={s.divider} />
        <button type="button" className={s.moreRow} onClick={() => navigate(`/batteries/${b.id}/replace`)}>
          <span>Replace this battery</span>
          <img src="/icons/batteries-chev18.svg" width={18} height={18} alt="" className={s.icon18} />
        </button>
        <span className={s.divider} />
        <button type="button" className={s.moreRow + " " + s.moreDanger} onClick={() => setConfirm(true)}>
          <span>Remove battery</span>
        </button>
      </nav>

      {b.status !== "recalled" && !b.recall && (
        <button type="button" className={s.demoLink} onClick={demoRecallNow}>
          Demo: simulate a recall for {b.id}
        </button>
      )}
    </Screen>
  );
}
