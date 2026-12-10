/**
 * Background alerts while the app is open (or in a background tab): "unplug, it's full" and "swap soon".
 * Each fires once per session. They go to the in-app notification list, and to the system notification
 * center when the rider allowed notifications. (In the native shell these become local notifications.)
 */
import { useEffect, useRef } from "react";
import { useCiclo, useNow } from "../state/store";
import { liveLevel, minutesLeft } from "./energy";

function systemNotify(title: string, body: string, to?: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const opts = { body, icon: "/icon-192.png", badge: "/icon-192.png", data: { to }, tag: title };
  // Android Chrome and installed iOS web apps only allow notifications through the service worker.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (reg) return reg.showNotification(title, opts);
      try {
        new Notification(title, opts);
      } catch {
        /* not supported */
      }
    });
    return;
  }
  try {
    new Notification(title, opts);
  } catch {
    /* not supported */
  }
}

export function useAlerts() {
  const { state, actions } = useCiclo();
  const now = useNow(15_000);
  const fired = useRef(new Set<string>());
  const { session, settings, weather } = state;

  useEffect(() => {
    if (session.kind === "idle") return;
    const b = state.batteries.find((x) => x.id === session.batteryId);
    if (!b) return;
    const level = liveLevel(b, session, weather.tempF, now, settings.demoSpeed);
    const key = `${session.kind}:${session.batteryId}:${session.startedAt}`;

    if (session.kind === "charging" && level >= 100 && settings.notify.unplug && !fired.current.has(key)) {
      fired.current.add(key);
      actions.notify({ title: `${b.id} is full`, body: "Unplug it now. Staying on the charger adds wear.", kind: "unplug", to: "/today/full" });
      systemNotify(`Ciclo · ${b.id} is full`, "Unplug it now. Staying on the charger adds wear.", "/today/full");
    }
    if (session.kind === "riding" && settings.notify.swap && !fired.current.has(key)) {
      const mins = minutesLeft(b, weather.tempF, level);
      const spare = state.batteries.find((x) => x.id !== b.id && (x.status === "ok" || x.status === "watch") && x.level > 50);
      if (mins <= 15) {
        fired.current.add(key);
        const body = spare ? `${b.id} has about ${Math.round(mins)} min left. Swap to ${spare.id} soon.` : `${b.id} has about ${Math.round(mins)} min left. Plan a charge.`;
        actions.notify({ title: "Swap soon", body, kind: "swap", to: "/today/swap" });
        systemNotify("Ciclo · Swap soon", body, "/today/swap");
      }
    }
  }, [now, session, settings, weather.tempF, state.batteries, actions]);
}
