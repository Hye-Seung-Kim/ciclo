import { Navigate, useParams } from "react-router-dom";
import { Screen, TopBar } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo, useNow } from "../../state/hooks";
import { fmtDuration, fmtTime } from "../../lib/format";
import type { LogEntry } from "../../state/types";
import { dayKey, fullAt, minutesAfterFull, parseDayKey, placeLabel } from "./data";
import s from "./calendar.module.css";

interface Row {
  key: string;
  at: number;
  icon: string;
  size?: number;
  caution?: boolean;
  title: string;
  sub?: string;
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

function fmtHoursShort(mins: number): string {
  const h = Math.round((mins / 60) * 2) / 2;
  return `${h % 1 === 0 ? h.toFixed(0) : h.toFixed(1)} h`;
}

function rowsFor(entries: LogEntry[], now: number): Row[] {
  const rows: Row[] = [];
  const rides = entries.filter((e) => e.type === "ride").sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const miles = round1(rides.reduce((t, e) => t + (e.miles ?? 0), 0));
  const shifts = entries.filter((e) => e.type === "shift");

  for (const sh of shifts) {
    const start = Date.parse(sh.at);
    const firstRide = rides.find((r) => Date.parse(r.at) >= start) ?? rides[0];
    rows.push({ key: `${sh.id}-start`, at: start, icon: "calendar-route-16", title: firstRide?.batteryId ? `Started shift on ${firstRide.batteryId}` : "Started shift" });
    const end = start + (sh.minutes ?? 0) * 60_000;
    if (sh.minutes && end <= now) {
      rows.push({ key: `${sh.id}-end`, at: end, icon: "calendar-flag-16", title: "Shift done", sub: miles ? `${miles} mi` : undefined });
    }
  }

  for (const e of entries) {
    const at = Date.parse(e.at);
    switch (e.type) {
      case "ride":
        // With a shift logged, the shift start/swaps tell the story; otherwise list each ride.
        if (!shifts.length) rows.push({ key: e.id, at, icon: "calendar-route-16", title: `Rode ${round1(e.miles ?? 0)} mi on ${e.batteryId ?? "a battery"}`, sub: e.minutes ? fmtDuration(e.minutes) : undefined });
        break;
      case "swap":
        rows.push({ key: e.id, at, icon: "calendar-swap-16", title: `Swapped ${e.batteryId} for ${e.toBatteryId}`, sub: e.fromLevel != null ? `${e.batteryId} at ${Math.round(e.fromLevel)}%` : undefined });
        break;
      case "charge": {
        const range = e.fromLevel != null && e.toLevel != null ? `${Math.round(e.fromLevel)}% to ${Math.round(e.toLevel)}%` : undefined;
        if (e.overnight) {
          rows.push({ key: e.id, at, icon: "calendar-moon-16", caution: true, title: `Plugged in ${e.batteryId} overnight`, sub: `Full by ${fmtTime(fullAt(e))}` });
        } else {
          rows.push({ key: e.id, at, icon: "calendar-bolt-16", title: `Charged ${e.batteryId} ${placeLabel(e)}`, sub: [e.minutes ? fmtDuration(e.minutes) : undefined, range].filter(Boolean).join(" · ") || undefined });
        }
        break;
      }
      case "unplug":
        rows.push({ key: e.id, at, icon: "calendar-bolt-16", title: `Unplugged ${e.batteryId}` });
        break;
      case "safety":
        rows.push({ key: e.id, at, icon: "calendar-shield-brand", size: 18, title: "Safety check", sub: e.ok === false ? `Stopped using ${e.batteryId}` : `${e.batteryId} · All clear` });
        break;
      case "bump": {
        const sev = e.severity === "fall" ? "Fall" : e.severity === "hard" ? "Hard bump" : "Small bump";
        rows.push({ key: e.id, at, icon: "calendar-shield-brand", size: 18, title: "Logged a bump", sub: `${sev}${e.batteryId ? ` · ${e.batteryId}` : ""}` });
        break;
      }
      case "battery":
        rows.push({ key: e.id, at, icon: "calendar-bolt-16", title: `Added battery ${e.batteryId ?? ""}`.trim() });
        break;
    }
  }
  return rows.sort((a, b) => a.at - b.at);
}

/** C5 Day view */
export default function Day() {
  const { date } = useParams();
  const { state } = useCiclo();
  const nowMs = useNow(60_000);
  const day = parseDayKey(date);
  if (!day) return <Navigate to="/calendar/month" replace />;

  const key = dayKey(day);
  const entries = state.log.filter((e) => dayKey(e.at) === key);
  const shiftMin = entries.filter((e) => e.type === "shift").reduce((t, e) => t + (e.minutes ?? 0), 0);
  const rideMin = entries.filter((e) => e.type === "ride").reduce((t, e) => t + (e.minutes ?? 0), 0);
  const miles = round1(entries.filter((e) => e.type === "ride").reduce((t, e) => t + (e.miles ?? 0), 0));
  const charges = entries.filter((e) => e.type === "charge");
  const overnight = charges.filter((e) => e.overnight).sort((a, b) => minutesAfterFull(b) - minutesAfterFull(a))[0];
  const rows = rowsFor(entries, nowMs);
  const title = day.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

  return (
    <Screen>
      <TopBar title={title} />

      <section className={s.dayStats} aria-label="Day summary">
        <div className={s.dayStat}>
          <strong>{fmtHoursShort(shiftMin || rideMin)}</strong>
          <span>On shift</span>
        </div>
        <div className={s.dayStatDivider} />
        <div className={s.dayStat}>
          <strong>{miles} mi</strong>
          <span>Ridden</span>
        </div>
        <div className={s.dayStatDivider} />
        <div className={s.dayStat}>
          <strong>{charges.length}</strong>
          <span>{charges.length === 1 ? "Charge" : "Charges"}</span>
        </div>
      </section>

      {overnight && (
        <section className={s.caution} role="note">
          <img src="/icons/calendar-moon-note.svg" width={20} height={20} alt="" />
          <div>
            <strong>
              {overnight.batteryId} stayed plugged in {fmtHoursShort(minutesAfterFull(overnight))} after full
            </strong>
            <span>That's the habit wearing it down fastest.</span>
          </div>
        </section>
      )}

      {rows.length === 0 ? (
        <p className={s.empty}>Nothing logged this day.</p>
      ) : (
        <ol className={s.timeline} aria-label="Timeline">
          {rows.map((r) => (
            <li key={r.key} className={s.tlRow}>
              <time dateTime={new Date(r.at).toISOString()}>{fmtTime(r.at)}</time>
              <span className={cx(s.tlIcon, r.caution && s.tlIconCaution)}>
                <img src={`/icons/${r.icon}.svg`} width={r.size ?? 16} height={r.size ?? 16} alt="" />
              </span>
              <span className={s.tlText}>
                <strong>{r.title}</strong>
                {r.sub && <span>{r.sub}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Screen>
  );
}
