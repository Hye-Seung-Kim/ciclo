import type { RouteObject } from "react-router-dom";
import MeScreen from "./MeScreen";
import LanguageScreen from "./LanguageScreen";
import NotificationsScreen from "./NotificationsScreen";
import LockScreen from "./LockScreen";

/** Routes for this flow. See docs/BUILD-NOTES.md for the path table. */
export const routes: RouteObject[] = [
  { path: "/me", element: <MeScreen /> },
  { path: "/me/delete", element: <MeScreen dialog /> },
  { path: "/me/language", element: <LanguageScreen /> },
  { path: "/me/notifications", element: <NotificationsScreen /> },
  { path: "/demo/lock", element: <LockScreen variant="alerts" /> },
  { path: "/demo/lock-charging", element: <LockScreen variant="charging" /> },
];
