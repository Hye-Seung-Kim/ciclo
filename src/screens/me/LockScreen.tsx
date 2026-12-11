/**
 * N1 / N2 — simulated iOS lock screens for the presentation.
 * Live date/time, Ciclo notifications from state, and a live activity computed from state.session.
 */
import { Link } from "react-router-dom";
import { StatusBar } from "../../ui";
import { useCiclo, useNow } from "../../state/hooks";
import type { CicloState } from "../../state/types";
import { liveLevel, milesLeft, minutesLeft, minutesToFull, usable } from "../../lib/energy";
import { fmtDistance, fmtDuration, fmtTime } from "../../lib/format";
import s from "./Lock.module.css";

function ago(iso: string, now: number): string {
  const mins = Math.round((now - Date.parse(iso)) / 60000);
  if (mins >= 0 && mins < 1) return "now";
  if (mins >= 0 && mins < 60) return `${mins} min ago`;
  const d = new Date(iso);
  const today = new Date(now);
  if (d.toDateString() === today.toDateString()) return fmtTime(d);
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "Battery A is full" + "Unplug it now." → "Battery A is full. Unplug it now." */
const sentence = (title: string, body: string) => `${/[.!?]$/.test(title) ? title : `${title}.`} ${body}`;

function LiveActivity({ state, now }: { state: CicloState; now: number }) {
  const { session, weather, settings } = state;
  if (session.kind === "idle") {
    return (
      <Link to="/today" className={s.live}>
        <div className={s.liveTop}>
          <span className={s.liveLabel}>Ciclo</span>
        </div>
        <p className={s.liveIdle}>Start a ride or a charge in Ciclo to see it here.</p>
      </Link>
    );
  }
  const b = state.batteries.find((x) => x.id === session.batteryId);
  if (!b) return null;
  const level = liveLevel(b, session, weather.tempF, now, settings.demoSpeed);
  let tag: { icon: string; text: string };
  let big: string;
  let side: string;
  if (session.kind === "riding") {
    const left = minutesLeft(b, weather.tempF, level);
    const next = state.batteries
      .filter((x) => x.id !== b.id && usable(x))
      .sort((x, y) => y.level - x.level)[0];
    tag = next
      ? { icon: "me-lock-swap", text: `Swap to ${next.id} at ${fmtTime(now + left * 60000)}` }
      : { icon: "me-lock-swap", text: `Head home at ${fmtTime(now + left * 60000)}` };
    big = `${fmtDuration(left)} left`;
    side = fmtDistance(milesLeft(b, weather.tempF, level), settings.units);
  } else {
    const toFull = minutesToFull(level);
    tag = { icon: "me-lock-bolt", text: "Unplug at full" };
    big = toFull < 1 ? "Full · unplug now" : `Full in ${fmtDuration(toFull)}`;
    side = `${Math.round(level)}%`;
  }
  return (
    <Link to="/today/full" className={s.live} aria-label={`${session.kind === "riding" ? "Riding" : "Charging"} ${b.id}: ${big}`}>
      <div className={s.liveTop}>
        <span className={s.badge}>{b.id.replace(/-.*/, "").slice(0, 2)}</span>
        <span className={s.liveLabel}>{session.kind === "riding" ? "Riding" : "Charging"}</span>
        <span className={s.spacer} />
        <span className={s.liveTag}>
          <img src={`/icons/${tag.icon}.svg`} width={16} height={16} alt="" />
          {tag.text}
        </span>
      </div>
      <div className={s.liveMid}>
        <span className={s.liveBig}>{big}</span>
        <span className={s.spacer} />
        <span className={s.liveLabel}>{side}</span>
      </div>
      <div className={s.glowBar}>
        <span className={s.glowLevel} style={{ width: `calc((100% - 8px) * ${Math.max(0.03, Math.min(1, level / 100))})` }} />
      </div>
    </Link>
  );
}

export default function LockScreen({ variant }: { variant: "alerts" | "charging" }) {
  const { state } = useCiclo();
  const now = useNow(1000);
  const date = new Date(now).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const time = new Date(now).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?[AP]M$/i, "");

  let notes: { id: string; text: string; when: string; to?: string }[];
  if (variant === "charging") {
    const sess = state.session;
    notes =
      sess.kind === "charging"
        ? [{ id: "charging", text: `Charging ${sess.batteryId}. I'll tell you when to unplug.`, when: ago(sess.startedAt, now), to: "/today" }]
        : state.notifications.slice(0, 1).map((n) => ({ id: n.id, text: sentence(n.title, n.body), when: ago(n.at, now), to: n.to }));
  } else {
    notes = [...state.notifications]
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, 4)
      .map((n) => ({ id: n.id, text: sentence(n.title, n.body), when: ago(n.at, now), to: n.to }));
  }

  return (
    <main className={s.lock} aria-label="Lock screen (demo)">
      <img className={s.glow1} src="/icons/me-lock-glow1.svg" width={700} height={700} alt="" />
      <img className={s.glow2} src="/icons/me-lock-glow2.svg" width={560} height={560} alt="" />
      <StatusBar dark />
      <div className={s.clock}>
        <img src="/icons/me-lock.svg" width={18} height={18} alt="" />
        <p className={s.date}>{date}</p>
        <p className={s.time}>{time}</p>
      </div>
      <div className={s.bottom}>
        <ul className={s.notes} aria-label="Notifications">
          {notes.map((n) => {
            const inner = (
              <>
                <span className={s.appIcon}>
                  <img src="/icons/me-ciclo-mark.svg" width={24} height={24} alt="" />
                </span>
                <span className={s.noteStack}>
                  <span className={s.noteHead}>
                    <span className={s.app}>Ciclo</span>
                    <span className={s.spacer} />
                    <span className={s.when}>{n.when}</span>
                  </span>
                  <span className={s.noteText}>{n.text}</span>
                </span>
              </>
            );
            return (
              <li key={n.id}>
                {n.to ? (
                  <Link to={n.to} className={s.note}>
                    {inner}
                  </Link>
                ) : (
                  <div className={s.note}>{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
        <LiveActivity state={state} now={now} />
      </div>
      <span className={s.light} aria-hidden="true">
        <img src="/icons/me-lock-light.svg" width={22} height={22} alt="" />
      </span>
      <span className={s.camera} aria-hidden="true">
        <img src="/icons/me-lock-camera.svg" width={22} height={22} alt="" />
      </span>
    </main>
  );
}
