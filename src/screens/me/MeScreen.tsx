/** M1 Me (and M2 Delete history, rendered as a dialog over M1 at /me/delete). */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Dialog, Screen, Sheet, TextButton, Toggle } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo } from "../../state/hooks";
import type { Settings } from "../../state/types";
import { languageName } from "./languages";
import s from "./Me.module.css";

const BOROUGHS = ["Manhattan", "Brooklyn", "Queens", "Bronx", "Staten Island"];

/** Name and borough (the borough sets where the weather is read when location is off). */
function ProfileSheet({ onClose }: { onClose: () => void }) {
  const { state, actions } = useCiclo();
  const [name, setName] = useState(state.settings.name);
  const [borough, setBorough] = useState(state.settings.borough);
  return (
    <Sheet label="Your profile" onClose={onClose}>
      <h1 className="t-large">Your profile</h1>
      <p className="t-sub">Stays on this phone. The borough is used for the weather when location is off.</p>
      <label className={s.field}>
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="given-name" maxLength={40} />
      </label>
      <div className={s.chips} role="radiogroup" aria-label="Borough">
        {BOROUGHS.map((b) => (
          <button key={b} type="button" role="radio" aria-checked={borough === b} className={cx(s.chip, borough === b && s.chipOn)} onClick={() => setBorough(borough === b ? "" : b)}>
            {b}
          </button>
        ))}
      </div>
      <Button
        onClick={() => {
          actions.setSettings({ name: name.trim(), borough });
          onClose();
        }}
      >
        Save
      </Button>
      <TextButton onClick={onClose}>Cancel</TextButton>
    </Sheet>
  );
}

const NOTIFY: { key: keyof Settings["notify"]; label: string; icon: string }[] = [
  { key: "unplug", label: "Unplug when full", icon: "me-bolt" },
  { key: "swap", label: "Swap and replace", icon: "me-swap" },
  { key: "cold", label: "Cold weather", icon: "me-snow" },
  { key: "drain", label: "Unusual drain", icon: "me-pulse" },
];

export default function MeScreen({ dialog = false }: { dialog?: boolean }) {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const { settings } = state;
  const active = state.batteries.filter((b) => b.status !== "retired");
  const initials = settings.name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "ME";
  const unread = state.notifications.filter((n) => !n.read).length;

  useEffect(() => {
    document.documentElement.lang = settings.language;
  }, [settings.language]);

  const closeDialog = () => navigate("/me", { replace: true });
  const [editing, setEditing] = useState(false);

  return (
    <Screen
      overlay={
        editing ? (
          <ProfileSheet onClose={() => setEditing(false)} />
        ) : (
          dialog && (
          <Dialog onClose={closeDialog} label="Delete your history?">
            <span className={s.dialogIcon}>
              <img src="/icons/me-trash-lg.svg" width={23.92} height={23.92} alt="" />
            </span>
            <h2 className={s.dialogTitle}>Delete your history?</h2>
            <p className={s.dialogBody}>Rides, charges and safety checks will be erased. Your batteries stay.</p>
            <div className={s.dialogGap} />
            <button
              type="button"
              className={s.dangerBtn}
              onClick={() => {
                actions.deleteHistory();
                closeDialog();
              }}
            >
              Delete history
            </button>
            <button type="button" className={s.cancelBtn} onClick={closeDialog}>
              Cancel
            </button>
          </Dialog>
          )
        )
      }
    >
      <h1 className="t-large">Me</h1>

      <section className={s.card}>
        <button type="button" className={s.row} onClick={() => setEditing(true)} aria-label="Edit your profile">
          <span className={s.avatar} aria-hidden="true">
            {initials}
          </span>
          <span className={s.stack}>
            <span className={s.name}>{settings.name || "You"}</span>
            <span className={s.sub}>
              {active.length} {active.length === 1 ? "battery" : "batteries"}
              {settings.borough ? ` · ${settings.borough}` : ""}
            </span>
          </span>
          <img src="/icons/me-chev-20.svg" width={20} height={20} alt="" />
        </button>
      </section>

      <section className={cx(s.card, s.gap12)} aria-labelledby="me-notify">
        <div className={s.cardHead}>
          <h2 id="me-notify" className={s.cardLabel}>
            Notifications
          </h2>
          <button type="button" className={s.seeAll} onClick={() => navigate("/me/notifications")}>
            {unread > 0 && <span className={s.unreadDot} aria-hidden="true" />}
            {unread > 0 ? `${unread} new` : "See all"}
          </button>
        </div>
        {NOTIFY.map((n) => (
          <div key={n.key} className={s.row}>
            <img src={`/icons/${n.icon}.svg`} width={20} height={20} alt="" />
            <span className={s.rowLabel}>{n.label}</span>
            <span className={s.toggleBox}>
              <Toggle on={settings.notify[n.key]} onChange={() => actions.toggleNotify(n.key)} label={n.label} />
            </span>
          </div>
        ))}
      </section>

      <section className={cx(s.card, s.gap12)}>
        <div className={s.row}>
          <img src="/icons/me-ruler.svg" width={20} height={20} alt="" />
          <span className={s.rowLabel} id="me-units">
            Distance
          </span>
          <div className={s.seg} role="radiogroup" aria-labelledby="me-units">
            {(["mi", "km"] as const).map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={settings.units === u}
                className={cx(s.segBtn, settings.units === u && s.segOn)}
                onClick={() => actions.setSettings({ units: u })}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
        <div className={s.divider} />
        <button type="button" className={s.row} onClick={() => navigate("/me/language")}>
          <img src="/icons/me-globe.svg" width={20} height={20} alt="" />
          <span className={s.rowLabel}>Language</span>
          <span className={s.value}>{languageName(settings.language)}</span>
          <img src="/icons/me-chev-18.svg" width={18} height={18} alt="" />
        </button>
      </section>

      <section className={cx(s.card, s.gap12)}>
        <div className={cx(s.row, s.rowTop)}>
          <img src="/icons/me-route.svg" width={20} height={20} alt="" />
          <span className={s.privacy}>Routes are never saved</span>
        </div>
        <div className={s.divider} />
        <button type="button" className={s.row} onClick={() => navigate("/me/delete")}>
          <img src="/icons/me-trash.svg" width={20} height={20} alt="" />
          <span className={s.danger}>Delete my history</span>
        </button>
      </section>

      <button
        type="button"
        className={s.reset}
        onClick={() => {
          if (!window.confirm("Start over? Your batteries and history on this phone will be erased.")) return;
          actions.startOver();
          navigate("/welcome");
        }}
      >
        Start over with my own batteries
      </button>
      <button
        type="button"
        className={s.reset}
        onClick={() => {
          actions.resetDemo();
          navigate("/today");
        }}
      >
        Load demo data
      </button>
    </Screen>
  );
}
