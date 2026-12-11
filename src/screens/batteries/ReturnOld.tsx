/** B12 Return old battery (Figma 3148:974). */
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCiclo } from "../../state/hooks";
import { BatteryBadge, Button, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useRouteBattery } from "./logic";
import { Missing } from "./shared";
import s from "./batteries.module.css";

const PLACES = [
  { name: "Bike or battery shop", sub: "Most take them back free", icon: "store" },
  { name: "Special Waste Drop Off", sub: "One in every borough", icon: "pin" },
  { name: "SAFE Disposal event", sub: "Pop up events around the city", icon: "cal" },
] as const;

export default function ReturnOld() {
  const b = useRouteBattery();
  const { actions } = useCiclo();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [place, setPlace] = useState<string>(PLACES[0].name);
  const [leaving, setLeaving] = useState(false);
  if (!b) return leaving ? null : <Missing />;
  const addNext = params.get("then") === "scan";

  const markReturned = () => {
    setLeaving(true);
    actions.retireBattery(b.id, "replaced", place);
    if (addNext) {
      // B9 "Yes, add the new battery": the new pack keeps the sticker letter.
      actions.startDraft(b.id);
      navigate("/onboarding/scan?from=batteries", { replace: true });
    } else {
      navigate("/batteries", { replace: true });
    }
  };

  return (
    <Screen>
      <div className={s.header}>
        <button type="button" className={s.backBtn} onClick={() => navigate(-1)} aria-label="Back" style={{ borderRadius: 12 }}>
          <img src="/icons/back.svg" width={20} height={20} alt="" />
        </button>
        <h1 className={s.headerTitle}>Return old {b.id}</h1>
        <span className={s.spacer} />
        <BatteryBadge letter={b.id} />
      </div>

      <div className={s.trashCard} role="note">
        <img src="/icons/batteries-trash.svg" width={20} height={20} alt="" className={s.icon20} />
        <div className={s.stack} style={{ gap: 2 }}>
          <strong>Never in the trash or recycling</strong>
          <span>It&apos;s illegal in NYC and can start a fire in a garbage truck.</span>
        </div>
      </div>

      <h2 className={s.sectionLabel}>Before you go</h2>
      <div className={s.listCard}>
        <div className={s.prepRow}>
          <img src="/icons/batteries-tape.svg" width={20} height={20} alt="" className={s.icon20} />
          Tape both metal ends or bag it alone
        </div>
      </div>

      <h2 className={s.sectionLabel} id="drop-label">
        Where to drop it
      </h2>
      <div className={s.listCard} role="radiogroup" aria-labelledby="drop-label">
        {PLACES.map((p, i) => {
          const on = place === p.name;
          return (
            <div key={p.name} className={s.stack}>
              {i > 0 && <span className={s.divider} />}
              <button type="button" role="radio" aria-checked={on} className={cx(s.optRow, s.optRow12)} onClick={() => setPlace(p.name)}>
                <span className={cx(s.iconTile, !on && s.iconTileSoft)} style={{ borderRadius: 12 }}>
                  <img src={`/icons/batteries-${p.icon === "store" && on ? "store-brand" : p.icon}.svg`} width={20} height={20} alt="" className={s.icon20} />
                </span>
                <span className={s.stack} style={{ gap: 2, flex: 1 }}>
                  <span className={s.tileTitle}>{p.name}</span>
                  <span className="t-sub">{p.sub}</span>
                </span>
                <span className={cx(s.radioDot, on && s.radioDotOn)} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>

      <button type="button" className={s.damaged} onClick={() => navigate(`/batteries/${b.id}/stop?reason=damaged`)}>
        <img src="/icons/batteries-alert-caution.svg" width={16} height={16} alt="" className={s.icon16} />
        Swollen, leaking or hot? Don&apos;t carry it in.
      </button>

      <span className={s.grow} />
      <Button onClick={markReturned}>Mark {b.id} as returned</Button>
    </Screen>
  );
}
