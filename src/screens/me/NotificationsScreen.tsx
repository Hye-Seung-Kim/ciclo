/** N3 Notifications: Today / Earlier, unread dots, tap to open. Everything is marked read on open. */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Screen, TopBar } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo } from "../../state/hooks";
import type { CicloState } from "../../state/types";
import { fmtTime } from "../../lib/format";
import s from "./Me.module.css";

type Note = CicloState["notifications"][number];

function iconFor(kind: string): { icon: string; caution?: boolean } {
  const k = kind.toLowerCase();
  if (/unplug|full|charg/.test(k)) return { icon: "me-n-bolt" };
  if (/swap|replace/.test(k)) return { icon: "me-n-swap" };
  if (/cold|weather/.test(k)) return { icon: "me-n-snow" };
  if (/drain/.test(k)) return { icon: "me-n-pulse", caution: true };
  return { icon: "me-n-alert" };
}

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

export default function NotificationsScreen() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  // Remember what was unread when the screen opened, so the dots stay visible while everything is marked read.
  const [unread] = useState(() => new Set(state.notifications.filter((n) => !n.read).map((n) => n.id)));
  const { markAllRead } = actions;
  const hasUnread = state.notifications.some((n) => !n.read);
  useEffect(() => {
    if (hasUnread) markAllRead();
  }, [hasUnread, markAllRead]);

  const sorted = [...state.notifications].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const today = sorted.filter((n) => isToday(n.at));
  const earlier = sorted.filter((n) => !isToday(n.at));

  const group = (title: string, items: Note[], showTime: boolean) =>
    items.length > 0 && (
      <>
        <h2 className={s.groupTitle}>{title}</h2>
        <div className={s.list}>
          {items.map((n, i) => {
            const { icon, caution } = iconFor(n.kind);
            const body = (
              <>
                <span className={cx(s.nIcon, caution && s.nIconCaution)}>
                  <img src={`/icons/${icon}.svg`} width={16.56} height={16.56} alt="" />
                </span>
                <span className={s.nStack}>
                  <span className={s.nHead}>
                    <span className={s.nTitle}>{n.title}</span>
                    <span className={s.nTime}>
                      {showTime ? fmtTime(n.at) : new Date(n.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </span>
                  </span>
                  <span className={s.nBody}>{n.body}</span>
                </span>
                {unread.has(n.id) ? <span className={s.nDot} aria-label="Unread" /> : null}
              </>
            );
            return (
              <div key={n.id}>
                {i > 0 && <div className={s.divider} />}
                {n.to ? (
                  <button type="button" className={s.nRow} onClick={() => navigate(n.to!)}>
                    {body}
                  </button>
                ) : (
                  <div className={s.nRow}>{body}</div>
                )}
              </div>
            );
          })}
        </div>
      </>
    );

  return (
    <Screen>
      <TopBar title="Notifications" onBack={() => navigate("/me")} />
      {sorted.length === 0 && <p className={s.empty}>No notifications yet. Ciclo will tell you when to unplug, swap or check a battery.</p>}
      {group("Today", today, true)}
      {group("Earlier", earlier, false)}
    </Screen>
  );
}
