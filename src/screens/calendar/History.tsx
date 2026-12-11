import { useNavigate } from "react-router-dom";
import { Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo, useNow } from "../../state/hooks";
import { fmtDuration } from "../../lib/format";
import type { LogEntry } from "../../state/types";
import { CalendarHeader } from "./parts";
import { dayKey, inMonth, monthDay, placeLabel } from "./data";
import s from "./calendar.module.css";

interface Item {
  key: string;
  at: number;
  icon: string;
  caution?: boolean;
  title: string;
  sub?: string;
  subCaution?: boolean;
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

/** Turn one day's log into the rows shown in C1b (rides are folded into one "Rode N mi" row). */
function itemsForDay(entries: LogEntry[]): Item[] {
  const items: Item[] = [];
  const rides = entries.filter((e) => e.type === "ride");
  if (rides.length) {
    const miles = rides.reduce((t, e) => t + (e.miles ?? 0), 0);
    const order: string[] = [];
    for (const r of [...rides].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
      if (r.batteryId && order[order.length - 1] !== r.batteryId) order.push(r.batteryId);
    }
    items.push({
      key: `ride-${rides[0].id}`,
      at: Math.min(...rides.map((r) => Date.parse(r.at))),
      icon: "calendar-route-brand",
      title: `Rode ${round1(miles)} mi`,
      sub: order.length ? (order.length === 1 ? `On ${order[0]}` : order.join(" then ")) : undefined,
    });
  }
  for (const e of entries) {
    const at = Date.parse(e.at);
    if (e.type === "charge") {
      const range = e.fromLevel != null && e.toLevel != null ? `${Math.round(e.fromLevel)}% to ${Math.round(e.toLevel)}%` : undefined;
      items.push({
        key: e.id,
        at,
        icon: e.overnight ? "calendar-moon-caution" : "calendar-bolt-brand",
        caution: e.overnight,
        title: `Charged ${e.batteryId ?? "a battery"} ${placeLabel(e)}`,
        sub: e.overnight ? "Left on overnight" : [range, e.minutes ? fmtDuration(e.minutes) : undefined].filter(Boolean).join(" · "),
        subCaution: e.overnight,
      });
    } else if (e.type === "safety") {
      items.push({ key: e.id, at, icon: "calendar-shield-brand", title: "Safety check", sub: e.ok === false ? `Stopped using ${e.batteryId}` : "All clear", subCaution: e.ok === false });
    } else if (e.type === "bump") {
      const sev = e.severity === "fall" ? "Fall" : e.severity === "hard" ? "Hard bump" : "Small bump";
      items.push({ key: e.id, at, icon: "calendar-shield-brand", title: "Logged a bump", sub: `${sev}${e.batteryId ? ` · ${e.batteryId}` : ""}` });
    } else if (e.type === "battery") {
      items.push({ key: e.id, at, icon: "calendar-bolt-brand", title: `Added battery ${e.batteryId ?? ""}`.trim() });
    }
  }
  return items.sort((a, b) => b.at - a.at);
}

/** C1b Calendar · History */
export default function History() {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const now = new Date(useNow(60_000));
  const todayKey = dayKey(now);

  const byDay = new Map<string, LogEntry[]>();
  for (const e of inMonth(state.log, now)) {
    const k = dayKey(e.at);
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const groups = [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([k, entries]) => ({ k, items: itemsForDay(entries) }))
    .filter((g) => g.items.length);

  return (
    <Screen>
      <CalendarHeader />
      {groups.length === 0 && <p className={s.empty}>Nothing logged this month yet. Rides, charges and checks show up here.</p>}
      {groups.map(({ k, items }) => {
        const label = monthDay(new Date(`${k}T12:00:00`));
        return (
          <section key={k} style={{ display: "contents" }} aria-label={label}>
            <h2 className={s.groupLabel}>{k === todayKey ? `Today, ${label}` : label}</h2>
            <div className={s.listCard}>
              {items.map((it) => (
                <button key={it.key} type="button" className={s.entry} onClick={() => navigate(`/calendar/day/${k}`)}>
                  <span className={cx(s.entryIcon, it.caution && s.entryIconCaution)}>
                    <img src={`/icons/${it.icon}.svg`} width={18} height={18} alt="" />
                  </span>
                  <span className={s.entryText}>
                    <strong>{it.title}</strong>
                    {it.sub && <span className={it.subCaution ? s.cautionSub : undefined}>{it.sub}</span>}
                  </span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </Screen>
  );
}
