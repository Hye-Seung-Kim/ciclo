import { useState } from "react";
import { Button, Sheet, TextButton, Toggle } from "../../ui";
import { useCiclo } from "../../state/store";
import { P, useFlow } from "./flow";
import { Surface } from "./parts";
import o from "./onboarding.module.css";
import s from "./Permissions.module.css";

/** Ask the browser / WebView for location. Resolves false when denied, unsupported or no answer within 10 s. */
function askLocation(): Promise<boolean> {
  if (!("geolocation" in navigator)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(false), 10_000);
    navigator.geolocation.getCurrentPosition(
      () => (clearTimeout(t), resolve(true)),
      () => (clearTimeout(t), resolve(false)),
      { maximumAge: 600_000, timeout: 10_000 },
    );
  });
}

async function askNotifications(): Promise<boolean> {
  if (typeof Notification === "undefined") return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  try {
    return (await Notification.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

/** O2 Permissions (sheet). */
export default function Permissions() {
  const { actions } = useCiclo();
  const { go, navigate } = useFlow();
  const [want, setWant] = useState({ location: true, notifications: true });
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof want, v: boolean) => {
    const next = { ...want, [k]: v };
    setWant(next);
    actions.setPermissions(next);
  };

  const onContinue = async () => {
    setBusy(true);
    // Ask one after the other so the two system prompts don't stack.
    const location = want.location ? await askLocation() : false;
    const notifications = want.notifications ? await askNotifications() : false;
    actions.setPermissions({ location, notifications });
    go(P.scan);
  };

  return (
    <>
      <Surface />
      <Sheet label="Two quick permissions" onClose={() => navigate(P.welcome)} className={o.sheet}>
        <h1 className={o.title}>Two quick permissions</h1>
        <div className={o.list}>
          <div className={s.row}>
            <span className={s.icon}>
              <img src="/icons/onboarding-location.svg" width={20} height={20} alt="" />
            </span>
            <span className={s.text}>
              <span className={s.name}>Location</span>
              <span className={s.sub}>Distance only, never your route</span>
            </span>
            <Toggle on={want.location} onChange={(v) => set("location", v)} label="Location" />
          </div>
          <div className={s.row}>
            <span className={s.icon}>
              <img src="/icons/onboarding-bell.svg" width={20} height={20} alt="" />
            </span>
            <span className={s.text}>
              <span className={s.name}>Notifications</span>
              <span className={s.sub}>Unplug, swap, cold days</span>
            </span>
            <Toggle on={want.notifications} onChange={(v) => set("notifications", v)} label="Notifications" />
          </div>
        </div>
        <Button onClick={onContinue} disabled={busy}>
          {busy ? "Asking…" : "Continue"}
        </Button>
        <TextButton onClick={() => go(P.scan)}>Not now</TextButton>
      </Sheet>
    </>
  );
}
