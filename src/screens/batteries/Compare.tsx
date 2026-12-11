/** B13 Compare batteries (Figma 3152:1088). */
import { Fragment } from "react";
import { useNavigate } from "react-router-dom";
import { useCiclo } from "../../state/hooks";
import type { Battery } from "../../state/types";
import { milesPerFullCharge, minutesLostPerDay, replaceAround } from "../../lib/energy";
import { BatteryBadge, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { activePacks, monthYY } from "./logic";
import s from "./batteries.module.css";

export default function Compare() {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const temp = state.weather.tempF;
  const packs = activePacks(state);
  const worst = packs.length > 1 ? [...packs].sort((a, b) => a.health - b.health)[0] : undefined;
  const best = packs.length > 1 ? [...packs].filter((b) => b.status === "ok" || b.status === "watch").sort((a, b) => b.health - a.health)[0] : undefined;
  const flagged = worst && (worst.status !== "ok" || worst.health < 80) ? worst : undefined;

  const rows: { label: string; value: (b: Battery) => string }[] = [
    { label: "Health", value: (b) => `${b.health}%` },
    { label: "Miles per charge", value: (b) => String(Math.round(milesPerFullCharge(b, temp))) },
    { label: "Charges", value: (b) => String(b.chargeCount) },
    { label: "Time lost a day", value: (b) => `${minutesLostPerDay(b, temp)} min` },
    { label: "Replace around", value: (b) => (b.status === "stopped" || b.status === "recalled" ? "Now" : monthYY(replaceAround(b))) },
  ];

  return (
    <Screen>
      <div className={s.header}>
        <button type="button" className={s.backBtn} onClick={() => navigate(-1)} aria-label="Back" style={{ borderRadius: 12 }}>
          <img src="/icons/back.svg" width={20} height={20} alt="" />
        </button>
        <h1 className={s.headerTitle}>Compare</h1>
      </div>

      {packs.length === 0 ? (
        <p className={s.empty}>Add a battery to compare.</p>
      ) : (
        <div className={s.table} role="table" aria-label="Compare batteries">
          <div className={cx(s.tr, s.trHead)} role="row">
            <span className={s.th} role="columnheader">
              <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Measure</span>
            </span>
            {packs.map((b) => (
              <span key={b.id} className={s.td} role="columnheader" style={{ height: 28 }}>
                <BatteryBadge letter={b.id} />
              </span>
            ))}
          </div>
          {rows.map((r) => (
            <Fragment key={r.label}>
              <span className={s.divider} />
              <div className={s.tr} role="row">
                <span className={s.th} role="rowheader">
                  {r.label}
                </span>
                {packs.map((b) => (
                  <span key={b.id} className={cx(s.td, flagged?.id === b.id && s.tdWorst)} role="cell">
                    {r.value(b)}
                  </span>
                ))}
              </div>
            </Fragment>
          ))}
        </div>
      )}

      {best && (
        <div className={s.insight}>
          <img src="/icons/batteries-spark-brand18.svg" width={18} height={18} alt="" className={s.icon18} />
          <div className={s.stack} style={{ gap: 2 }}>
            <strong>Use {best.id} first on long shifts</strong>
            <span>
              {flagged && flagged.id !== best.id
                ? `Until you replace ${flagged.id}, keep it for short runs near home.`
                : "All your batteries are healthy. Rotate them so they wear evenly."}
            </span>
          </div>
        </div>
      )}
    </Screen>
  );
}
