import type { CapacitorConfig } from "@capacitor/cli";

// Hybrid shell: the same React build runs in the browser and inside iOS/Android.
// Add platforms with `npx cap add ios` / `npx cap add android`, then `npm run build && npx cap sync`.
// The Ask API must be reachable from the phone: set VITE_API_BASE to the deployed server URL when building for native.
const config: CapacitorConfig = {
  appId: "com.ciclo.app",
  appName: "Ciclo",
  webDir: "dist",
  backgroundColor: "#f3f4f6",
};

export default config;
