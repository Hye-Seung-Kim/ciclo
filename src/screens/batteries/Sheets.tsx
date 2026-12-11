/** B9 Replace B (Figma 3136:842) and B14 How we estimate (Figma 3189:1131): sheets over B2. */
import { useNavigate } from "react-router-dom";
import { useCiclo } from "../../state/hooks";
import { monthsBetween } from "../../lib/format";
import { BatteryBadge, Button, Sheet, TextButton } from "../../ui";
import Detail from "./Detail";
import { useRouteBattery, milesRidden } from "./logic";
import s from "./batteries.module.css";

function ReplaceSheet() {
  const b = useRouteBattery();
  const { state } = useCiclo();
  const navigate = useNavigate();
  if (!b) return null;
  const close = () => navigate(`/batteries/${b.id}`, { replace: true });
  const months = monthsBetween(b.inUseSince);

  return (
    <Sheet label={`Did you replace ${b.id}?`} onClose={close}>
      <div className={s.sheetHead}>
        <BatteryBadge letter={b.id} />
        <h2>Did you replace {b.id}?</h2>
      </div>
      <div className={s.sumBox}>
        <div>
          <strong>
            {months} {months === 1 ? "month" : "months"}
          </strong>
          <span>in use</span>
        </div>
        <div>
          <strong>{b.chargeCount.toLocaleString("en-US")}</strong>
          <span>charges</span>
        </div>
        <div>
          <strong>{milesRidden(b, state.log).toLocaleString("en-US")} mi</strong>
          <span>ridden</span>
        </div>
      </div>
      <ul className={s.softList} style={{ margin: 0, listStyle: "none" }}>
        <li className={s.softRow}>
          <img src="/icons/batteries-archive.svg" width={20} height={20} alt="" className={s.icon20} />
          {b.id} moves to past batteries
        </li>
        <li className={s.divider} aria-hidden="true" />
        <li className={s.softRow}>
          <img src="/icons/batteries-edit.svg" width={20} height={20} alt="" className={s.icon20} />
          Your new battery keeps sticker {b.id}
        </li>
      </ul>
      <Button onClick={() => navigate(`/batteries/${b.id}/return?then=scan`)}>Yes, add the new battery</Button>
      <TextButton onClick={close}>Not yet</TextButton>
    </Sheet>
  );
}

function HowSheet() {
  const b = useRouteBattery();
  const { state } = useCiclo();
  const navigate = useNavigate();
  if (!b) return null;
  const close = () => navigate(`/batteries/${b.id}`, { replace: true });
  const since = new Date(b.inUseSince).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const items = [
    { icon: "batteries-bolt-ink", title: `${b.chargeCount.toLocaleString("en-US")} charges logged`, sub: `Since ${since}` },
    { icon: "batteries-route-ink", title: `${milesRidden(b, state.log).toLocaleString("en-US")} mi ridden`, sub: "Miles per charge, every charge" },
    { icon: "batteries-snow-ink", title: "Cold days adjusted", sub: "So winter does not look like wear" },
    { icon: "batteries-spark-ink", title: "Range model + Granite TTM", sub: "Forecast updates after every charge" },
  ];

  return (
    <Sheet label={`How we estimate ${b.id}'s health`} onClose={close}>
      <h2 className={s.howTitle}>How we estimate {b.id}&apos;s health</h2>
      <p className={s.howLead}>Ciclo learns from your own charges and rides, not from a lab test.</p>
      <ul className={s.softList} style={{ margin: 0, listStyle: "none", alignItems: "stretch" }}>
        {items.map((it, i) => (
          <li key={it.icon} style={{ display: "contents" }}>
            {i > 0 && <span className={s.divider} style={{ background: "var(--color-line)" }} />}
            <div className={`${s.softRow} ${s.softRow12}`}>
              <img src={`/icons/${it.icon}.svg`} width={20} height={20} alt="" className={s.icon20} />
              <div className={s.howItem}>
                <span>{it.title}</span>
                <span>{it.sub}</span>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className={s.fine}>An estimate, not a safety certificate.</p>
      <Button onClick={close}>Got it</Button>
    </Sheet>
  );
}

export const ReplaceScreen = () => <Detail overlay={<ReplaceSheet />} />;
export const HowScreen = () => <Detail overlay={<HowSheet />} />;
