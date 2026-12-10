import type { RouteObject } from "react-router-dom";
import TodayIndex from "./Today";
import MapScreen from "./MapScreen";
import Pattern from "./Pattern";
import Full from "./Full";
import Done from "./Done";
import LevelSheet from "./Level";
import { BumpSheet, ChargeSheet, ColdSheet, LocationOffSheet, ShiftSheet, SwapSheet } from "./Sheets";

/** Routes for this flow. See docs/BUILD-NOTES.md for the path table. */
export const routes: RouteObject[] = [
  { path: "/today", element: <TodayIndex /> }, // H0 / H1 / H2 / H3 by state (?view=first-days | plan)
  { path: "/today/charge", element: <ChargeSheet /> }, // H4 (?battery=B)
  { path: "/today/map", element: <MapScreen /> }, // H5
  { path: "/today/pattern", element: <Pattern /> }, // H6
  { path: "/today/shift", element: <ShiftSheet /> }, // H7
  { path: "/today/swap", element: <SwapSheet /> }, // H8
  { path: "/today/bump", element: <BumpSheet /> }, // H9 (?battery=B)
  { path: "/today/full", element: <Full /> }, // H10
  { path: "/today/location-off", element: <LocationOffSheet /> }, // H11
  { path: "/today/done", element: <Done /> }, // H12
  { path: "/today/cold", element: <ColdSheet /> }, // H13
  { path: "/today/level", element: <LevelSheet /> }, // Update charge level (?battery=B&back=/batteries/B)
];
