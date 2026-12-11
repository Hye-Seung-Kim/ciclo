/** B5 Battery report (Figma 3118:690): a shareable summary for selling or trading in a pack. */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCiclo, useNow } from "../../state/hooks";
import { replaceAround } from "../../lib/energy";
import { monthsBetween } from "../../lib/format";
import { BatteryBadge, Button, Screen } from "../../ui";
import { useRouteBattery, displayName, monthYear, monthDay, hash, reportId, reportText } from "./logic";
import { StatusTag, Missing } from "./shared";
import s from "./batteries.module.css";

/** A QR-style code (finder squares + a pattern derived from the report id). Visual only, not a scannable QR. */
function QrMark({ value }: { value: string }) {
  const N = 21;
  const cells: [number, number][] = [];
  const inFinder = (x: number, y: number) => (x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9);
  let seed = hash(value);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      if (inFinder(x, y)) continue;
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      if ((seed >>> 16) & 1) cells.push([x, y]);
    }
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} fill="var(--color-ink)" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="var(--color-fill-soft)" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="var(--color-ink)" />
    </g>
  );
  return (
    <svg viewBox={`-2 -2 ${N + 4} ${N + 4}`} className={s.qr} role="img" aria-label={`Report code ${value}`} shapeRendering="crispEdges">
      {finder(0, 0)}
      {finder(N - 7, 0)}
      {finder(0, N - 7)}
      {cells.map(([x, y]) => (
        <rect key={`${x}.${y}`} x={x} y={y} width={1} height={1} fill="var(--color-ink)" />
      ))}
    </svg>
  );
}

export default function Report() {
  const b = useRouteBattery();
  const { state } = useCiclo();
  const navigate = useNavigate();
  const [msg, setMsg] = useState("");
  const nowMs = useNow(60_000);
  if (!b) return <Missing />;
  const checks = state.log.filter((e) => e.type === "safety" && e.batteryId === b.id);
  const lastCheckOk = checks.length ? checks[checks.length - 1].ok : undefined;
  const months = monthsBetween(b.inUseSince);
  const marked = b.safetyMark === "UL 2849" || b.safetyMark === "UL 2271";
  const id = reportId(b);
  const text = reportText(b, b.lastSafetyCheck);
  const check = <img src="/icons/batteries-check.svg" width={16} height={16} alt="passed" className={s.icon16} />;

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: `${displayName(b)} report`, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setMsg("Report copied. Paste it in a message.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMsg("Couldn't share. Try Save PDF.");
    }
  };

  return (
    <Screen tabBar={false}>
      <div className={s.header}>
        <button type="button" className={s.backBtn} onClick={() => navigate(-1)} aria-label="Back">
          <img src="/icons/back.svg" width={20} height={20} alt="" />
        </button>
        <h1 className={s.headerTitle}>Battery report</h1>
      </div>
      <article className={s.report} aria-label={`${displayName(b)} report`}>
        <div className={s.row}>
          <span className={s.reportBrand}>ciclo</span>
          <span className={s.spacer} />
          <span className={s.reportKind}>Battery report</span>
        </div>
        <div className={s.row} style={{ gap: 10 }}>
          <BatteryBadge letter={b.id} />
          <span className={s.packName}>{displayName(b)}</span>
          <span className={s.spacer} />
          <StatusTag b={b} />
        </div>
        <div className={s.stack}>
          <span className={s.reportHealth}>{b.health}%</span>
          <span className={s.smallLabel}>health · replace around {monthYear(replaceAround(b))}</span>
        </div>
        <span className={s.divider} />
        <div className={s.grid2}>
          <div className={s.kv}>
            <span>Charges</span>
            <span>{b.chargeCount}</span>
          </div>
          <div className={s.kv}>
            <span>In use</span>
            <span>
              {months} {months === 1 ? "month" : "months"}
            </span>
          </div>
          <div className={s.kv}>
            <span>Safety mark</span>
            <span>
              {marked ? b.safetyMark : b.safetyMark === "none" ? "None" : "Unknown"}
              {marked && check}
            </span>
          </div>
          <div className={s.kv}>
            <span>Last safety check</span>
            <span>
              {b.lastSafetyCheck ? monthDay(b.lastSafetyCheck) : "Not yet"}
              {b.lastSafetyCheck && lastCheckOk !== false && check}
            </span>
          </div>
        </div>
        <span className={s.divider} />
        <div className={s.qrRow}>
          <QrMark value={id} />
          <div className={s.stack} style={{ gap: 2 }}>
            <span className="t-sub-m">Issued {new Date(nowMs).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
            <span className="t-micro">ID {id}</span>
          </div>
        </div>
      </article>
      <span className={s.grow} />
      <p className={s.centerNote} role="status">
        {msg || "Show this when you sell or trade in a battery."}
      </p>
      <div className={s.btnRow}>
        <Button variant="secondary" onClick={() => window.print()}>
          Save PDF
        </Button>
        <Button onClick={share}>Share</Button>
      </div>
    </Screen>
  );
}
