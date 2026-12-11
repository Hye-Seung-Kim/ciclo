/** H10 Full · unplug now. Reached when a charging pack hits 100% (or from the lock-screen live activity). */
import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { BatteryBadge, Button, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo, useNow } from "../../state/hooks";
import { CHARGE_PCT_PER_HOUR } from "../../lib/energy";
import { fmtDuration, fmtTime } from "../../lib/format";
import { fullPrompt, scheduleReminder } from "./todayLib";
import s from "./today.module.css";

const REMIND_MIN = 5;

export default function Full() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const now = useNow(15_000);
  const [asking, setAsking] = useState(false);
  const session = state.session;
  if (session.kind !== "charging") return <Navigate to="/today" replace />;

  const speed = state.settings.demoSpeed;
  const place = { home: "Home", work: "Work", other: "Other" }[session.place];
  // Real clock time the pack reached 100% (demo speed compresses charging time).
  const fullAtReal = Date.parse(session.startedAt) + (((100 - session.startLevel) / CHARGE_PCT_PER_HOUR) * 3_600_000) / speed;
  const agoMin = Math.max(0, (now - fullAtReal) / 60000);
  const isFull = now >= fullAtReal;
  const id = session.batteryId;

  const unplugged = () => {
    actions.unplugged();
    navigate("/today", { replace: true });
  };

  const remind = async () => {
    setAsking(true);
    let allowed = typeof Notification !== "undefined" && Notification.permission === "granted";
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        allowed = (await Notification.requestPermission()) === "granted";
        actions.setPermissions({ notifications: allowed });
      } catch {
        allowed = false;
      }
    }
    const ms = (REMIND_MIN * 60_000) / Math.max(1, speed);
    const notify = actions.notify;
    fullPrompt.shownFor = session.startedAt;
    fullPrompt.snoozeUntil = Date.now() + ms;
    scheduleReminder(ms, () => {
      const title = `Unplug battery ${id}`;
      const body = "It's full. Staying plugged in adds heat.";
      notify({ title, body, kind: "unplug", to: "/today/full" });
      if (allowed) {
        try {
          new Notification(title, { body, tag: `ciclo-unplug-${id}` });
        } catch {
          /* some browsers only allow notifications from a service worker */
        }
      }
    });
    navigate("/today", { replace: true });
  };

  return (
    <Screen dark tabBar={false} className={s.root} contentClassName={s.fullContent}>
      <p className={s.infoRow} style={{ width: "auto" }}>
        <BatteryBadge letter={id} className={s.fullBadge} />
        <span className={cx("t-sub-m", s.onDark)}>
          Battery {id} · {place}
        </span>
      </p>
      <h1 className={s.fullTitle}>{isFull ? "Full. Unplug it now." : "Almost full. Unplug soon."}</h1>
      <p className={cx("t-body", s.onDark)}>
        {isFull ? `Full since ${fmtTime(fullAtReal)} · ${agoMin < 1 ? "just now" : `${fmtDuration(agoMin)} ago`}` : `Full at about ${fmtTime(fullAtReal)}`}
      </p>
      <div className={s.fullBar} role="img" aria-label="100% charged" />
      <div className={cx(s.darkNote, s.onDark)}>
        <img src="/icons/today-flame.svg" width={20} height={20} alt="" />
        <span>Staying plugged in adds heat and wears the battery out faster.</span>
      </div>
      <span className={s.grow} />
      <Button onClick={unplugged}>I unplugged it</Button>
      <Button className={s.darkBtn} onClick={remind} disabled={asking}>
        Remind me in {REMIND_MIN} min
      </Button>
    </Screen>
  );
}
