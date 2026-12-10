import type { RouteObject } from "react-router-dom";
import Summary from "./Summary";
import Month from "./Month";
import History from "./History";
import GetReady from "./GetReady";
import Replace from "./Replace";
import Past from "./Past";
import Day from "./Day";

/** Routes for this flow. See docs/BUILD-NOTES.md for the path table. */
export const routes: RouteObject[] = [
  { path: "/calendar", element: <Summary /> },
  { path: "/calendar/month", element: <Month /> },
  { path: "/calendar/history", element: <History /> },
  { path: "/calendar/get-ready/:id", element: <GetReady /> },
  { path: "/calendar/replace/:id", element: <Replace /> },
  { path: "/calendar/past", element: <Past /> },
  { path: "/calendar/day/:date", element: <Day /> },
];
