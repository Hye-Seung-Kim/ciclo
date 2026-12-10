import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

// Inside the Capacitor shell the app fills the screen (no desktop phone frame).
if ((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) {
  document.documentElement.classList.add("native");
}

// Service worker for system notifications on phones (web only; the native shell doesn't use it).
if ("serviceWorker" in navigator && !document.documentElement.classList.contains("native")) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
