/** B8 Recall notice (Figma 3136:781). Uses the battery's stored recall, or the demo notice from the design. */
import { useNavigate } from "react-router-dom";
import { useCiclo } from "../../state/store";
import { fmtMade } from "../../lib/format";
import { Screen } from "../../ui";
import { useRouteBattery, demoRecall, OFFICIAL_RECALLS_URL } from "./logic";
import { Missing } from "./shared";
import s from "./batteries.module.css";

/** The half-year production window that contains the pack's made month, e.g. "Jan to Jun 2025". */
function madeWindow(made: string) {
  const [y, m] = made.split("-").map(Number);
  return (m || 1) <= 6 ? `Jan to Jun ${y}` : `Jul to Dec ${y}`;
}

export default function Recall() {
  const b = useRouteBattery();
  const { actions } = useCiclo();
  const navigate = useNavigate();
  if (!b) return <Missing />;
  const recall = b.recall ?? demoRecall();
  const announced = new Date(recall.announcedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  const markStopped = () => {
    if (!b.recall) actions.markRecalled(b.id, recall);
    actions.stopUsing(b.id);
    navigate("/batteries", { replace: true });
  };

  return (
    <Screen tabBar={false}>
      <div className={s.header}>
        <button type="button" className={s.backBtn} onClick={() => navigate(-1)} aria-label="Back" style={{ borderRadius: 12 }}>
          <img src="/icons/back.svg" width={20} height={20} alt="" />
        </button>
        <h1 className={s.headerTitle}>Recall notice</h1>
      </div>

      <section className={s.dangerCard} aria-labelledby="recall-title">
        <div className={s.recallHead}>
          <span className={s.recallIcon}>
            <img src="/icons/batteries-alert-white.svg" width={18.4} height={18.4} alt="" />
          </span>
          <div className={s.stack}>
            <h2 id="recall-title" className={s.recallTitle}>
              Battery {b.id} is recalled
            </h2>
            <span className={s.timeSub}>Fire risk · {announced}</span>
          </div>
        </div>
        <p className={s.recallBody}>{recall.notice}</p>
      </section>

      <section className={s.listCard + " " + s.listCard20}>
        <div className={s.kvRow + " " + s.kvPad}>
          <span>Model</span>
          <span>{b.model ?? "Unknown"}</span>
        </div>
        <span className={s.divider} />
        <div className={s.kvRow + " " + s.kvPad}>
          <span>Made</span>
          <span>{madeWindow(b.made)}</span>
        </div>
        <span className={s.divider} />
        <div className={s.kvRow + " " + s.kvPad}>
          <span>Your battery</span>
          <span>Made {fmtMade(b.made)}</span>
        </div>
      </section>

      <h2 className={s.sectionLabel}>What to do</h2>
      <ul className={s.listCard + " " + s.listCard20} style={{ margin: 0, listStyle: "none" }}>
        <li className={s.todo}>
          <img src="/icons/batteries-plug-ink.svg" width={20} height={20} alt="" className={s.icon20} />
          Stop charging and riding it now
        </li>
        <li className={s.divider} aria-hidden="true" />
        <li className={s.todo}>
          <img src="/icons/batteries-store.svg" width={20} height={20} alt="" className={s.icon20} />
          Ask the seller for a free replacement
        </li>
        <li className={s.divider} aria-hidden="true" />
        <li className={s.todo}>
          <img src="/icons/batteries-recycle.svg" width={20} height={20} alt="" className={s.icon20} />
          Never put it in the trash
        </li>
      </ul>

      <span className={s.grow} />
      <button type="button" className={s.dangerBtn} onClick={markStopped}>
        Mark {b.id} as stopped
      </button>
      <a href={OFFICIAL_RECALLS_URL} target="_blank" rel="noopener noreferrer" className={s.extLink}>
        Read the official notice
        <img src="/icons/batteries-ext.svg" width={16} height={16} alt="" className={s.icon16} />
        <span className="sr-only" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
          (opens cpsc.gov)
        </span>
      </a>
    </Screen>
  );
}
