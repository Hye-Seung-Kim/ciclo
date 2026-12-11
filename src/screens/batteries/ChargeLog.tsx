/** B6 Charge log (Figma 3124:684). */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCiclo } from "../../state/hooks";
import { fmtDuration } from "../../lib/format";
import { BatteryBadge, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useRouteBattery, monthDay } from "./logic";
import { Missing } from "./shared";
import s from "./batteries.module.css";

const PLACE = { home: "Home", work: "Work", other: "Other" } as const;

export default function ChargeLog() {
  const b = useRouteBattery();
  const { state } = useCiclo();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<"all" | "overnight">("all");
  if (!b) return <Missing />;
  const all = state.log.filter((e) => e.type === "charge" && e.batteryId === b.id).sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
  const rows = filter === "all" ? all : all.filter((e) => e.overnight);

  return (
    <Screen>
      <div className={s.header}>
        <button type="button" className={s.backBtn} onClick={() => navigate(-1)} aria-label="Back">
          <img src="/icons/back.svg" width={20} height={20} alt="" />
        </button>
        <h1 className={s.headerTitle}>Charge log</h1>
        <span className={s.spacer} />
        <BatteryBadge letter={b.id} />
      </div>
      <div className={s.seg} role="radiogroup" aria-label="Filter charges">
        {(["all", "overnight"] as const).map((v) => (
          <button key={v} type="button" role="radio" aria-checked={filter === v} onClick={() => setFilter(v)}>
            {v === "all" ? "All" : "Overnight"}
          </button>
        ))}
      </div>
      <section className={s.listCard} aria-label={`Charges for battery ${b.id}`}>
        {rows.length === 0 && <p className={s.empty}>{filter === "all" ? `No charges logged for ${b.id} yet.` : "No overnight charges. Nice."}</p>}
        {rows.map((e, i) => (
          <div key={e.id} className={s.stack}>
            {i > 0 && <span className={s.divider} />}
            <div className={s.logRow}>
              <span className={cx(s.logIcon, e.overnight && s.logIconNight)}>
                <img src={`/icons/batteries-${e.overnight ? "moon" : "bolt"}.svg`} width={16.56} height={16.56} alt="" />
              </span>
              <div className={s.stack} style={{ gap: 2, flex: 1 }}>
                <span className={s.logMain}>
                  {e.fromLevel ?? "?"}% → {e.toLevel ?? "?"}%{e.overnight && <span className={cx(s.tag, s.tagR6)}>Overnight</span>}
                </span>
                <span className={s.logSub}>
                  {[monthDay(e.at), e.place ? PLACE[e.place] : null, e.minutes != null ? fmtDuration(e.minutes) : null].filter(Boolean).join(" · ")}
                </span>
              </div>
            </div>
          </div>
        ))}
      </section>
    </Screen>
  );
}
