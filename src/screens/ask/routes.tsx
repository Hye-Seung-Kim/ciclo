import type { RouteObject } from "react-router-dom";
import AskScreen from "./AskScreen";

/** Routes for this flow. See docs/BUILD-NOTES.md for the path table. A0–A4 are states of one screen. */
export const routes: RouteObject[] = [{ path: "/ask", element: <AskScreen /> }];
