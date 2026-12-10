import type { RouteObject } from "react-router-dom";
import Welcome from "./Welcome";
import Permissions from "./Permissions";
import ScanLayout from "./Scan";
import TypeIn from "./TypeIn";
import ScanFailed from "./ScanFailed";
import Check from "./Check";
import History from "./History";
import Charger from "./Charger";
import Ready from "./Ready";
import NoMark from "./NoMark";

/**
 * Onboarding (O1–O8). The scan sheets share one pathless layout so the camera screen stays mounted
 * behind them. Every step keeps the query string (`?from=batteries` when B11 Add battery opens the scan).
 */
export const routes: RouteObject[] = [
  { path: "/welcome", element: <Welcome /> },
  { path: "/onboarding", element: <Permissions /> },
  { path: "/onboarding/permissions", element: <Permissions /> },
  { path: "/onboarding/type", element: <TypeIn /> },
  { path: "/onboarding/ready", element: <Ready /> },
  {
    element: <ScanLayout />,
    children: [
      { path: "/onboarding/scan", element: null },
      { path: "/onboarding/scan-failed", element: <ScanFailed /> },
      { path: "/onboarding/check", element: <Check /> },
      { path: "/onboarding/history", element: <History /> },
      { path: "/onboarding/charger", element: <Charger /> },
      { path: "/onboarding/no-mark", element: <NoMark /> },
    ],
  },
];
