/** B7 Label and charger (Figma 3124:769). */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCiclo } from "../../state/hooks";
import type { Battery } from "../../state/types";
import { Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useRouteBattery, monthYear, monthDay, chargerFits } from "./logic";
import { Missing } from "./shared";
import s from "./batteries.module.css";

const markText = (m: Battery["safetyMark"]) => (m === "none" ? "None found" : m === "unknown" ? "Unknown" : m);

export default function LabelCharger() {
  const b = useRouteBattery();
  const { actions } = useCiclo();
  const navigate = useNavigate();
  const [rechecked, setRechecked] = useState(false);
  if (!b) return <Missing />;
  const ch = b.charger;

  const rescanLabel = () => {
    // Keep everything we know about this pack; the scan flow fills in what it reads.
    actions.patchState({ draft: { ...b } });
    navigate("/onboarding/scan?from=batteries");
  };
  const recheck = () => {
    if (!ch) return;
    actions.updateBattery(b.id, { charger: { ...ch, matches: chargerFits(b, ch.outputV), checkedAt: new Date().toISOString() } });
    setRechecked(true);
  };

  return (
    <Screen>
      <div className={s.header}>
        <button type="button" className={s.backBtn} onClick={() => navigate(-1)} aria-label="Back">
          <img src="/icons/back.svg" width={20} height={20} alt="" />
        </button>
        <h1 className={s.headerTitle}>Label and charger</h1>
      </div>

      <section className={s.card} aria-label="Battery label">
        <div className={s.row} style={{ gap: 12 }}>
          <span className={s.iconTile}>
            <img src="/icons/batteries-scan.svg" width={18.4} height={18.4} alt="" />
          </span>
          <div className={s.stack}>
            <span className={s.tileTitle}>Battery {b.id} label</span>
            <span className={s.tileSub}>Scanned {monthYear(b.inUseSince)}</span>
          </div>
        </div>
        <span className={s.divider} />
        <div className={s.kvRow}>
          <span>Capacity</span>
          <span>
            {b.capacityAh} Ah · {Math.round(b.capacityAh * b.voltage)} Wh
          </span>
        </div>
        <span className={s.divider} />
        <div className={s.kvRow}>
          <span>Voltage</span>
          <span>{b.voltage} V</span>
        </div>
        <span className={s.divider} />
        <div className={s.kvRow}>
          <span>Made</span>
          <span>{monthYear(new Date(Number(b.made.slice(0, 4)), Number(b.made.slice(5, 7) || 1) - 1, 1))}</span>
        </div>
        <span className={s.divider} />
        <div className={s.kvRow}>
          <span>Safety mark</span>
          <span className={cx(b.safetyMark === "none" && s.bad)}>{markText(b.safetyMark)}</span>
        </div>
        <button type="button" className={s.linkText} onClick={rescanLabel}>
          Rescan label
        </button>
      </section>

      <section className={s.card} aria-label="Charger">
        <div className={s.row} style={{ gap: 12 }}>
          <span className={s.iconTile}>
            <img src="/icons/batteries-plug-brand.svg" width={18.4} height={18.4} alt="" />
          </span>
          <div className={s.stack}>
            <span className={s.tileTitle}>Charger</span>
            <span className={s.tileSub} role="status">
              {ch ? (rechecked ? "Checked just now" : `Scanned ${monthDay(ch.checkedAt)}`) : "Not checked yet"}
            </span>
          </div>
        </div>
        {ch ? (
          <>
            <span className={s.divider} />
            <div className={s.kvRow}>
              <span>Output</span>
              <span>
                {ch.outputV} V · {ch.outputA} A
              </span>
            </div>
            <span className={s.divider} />
            <div className={s.kvRow}>
              <span>Fits Battery {b.id}</span>
              <span className={cx(!ch.matches && s.bad)}>{ch.matches ? "Yes" : "No"}</span>
              {ch.matches ? (
                <img src="/icons/batteries-check18.svg" width={18} height={18} alt="" className={s.icon18} />
              ) : (
                <img src="/icons/batteries-alert.svg" width={18} height={18} alt="" className={s.icon18} />
              )}
            </div>
            {!ch.matches && <p className={s.tileSub}>Use the charger that came with this battery. A wrong charger can overheat it.</p>}
            <button type="button" className={s.linkText} onClick={recheck}>
              Rescan charger
            </button>
          </>
        ) : (
          <button type="button" className={s.linkText} onClick={() => navigate("/onboarding/charger?from=batteries")}>
            Check charger
          </button>
        )}
      </section>
    </Screen>
  );
}
