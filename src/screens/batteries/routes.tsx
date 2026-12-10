import type { RouteObject } from "react-router-dom";
import BatteriesList from "./BatteriesList";
import Detail from "./Detail";
import { SafetyCheck, StopUsing } from "./SafetyCheck";
import Report from "./Report";
import ChargeLog from "./ChargeLog";
import LabelCharger from "./LabelCharger";
import Recall from "./Recall";
import { HowScreen, ReplaceScreen } from "./Sheets";
import Settings from "./Settings";
import AddBattery from "./AddBattery";
import ReturnOld from "./ReturnOld";
import Compare from "./Compare";

/** Routes for this flow. See docs/BUILD-NOTES.md for the path table. */
export const routes: RouteObject[] = [
  { path: "/batteries", element: <BatteriesList /> }, // B1
  { path: "/batteries/add", element: <AddBattery /> }, // B11
  { path: "/batteries/compare", element: <Compare /> }, // B13
  { path: "/batteries/:id", element: <Detail /> }, // B2
  { path: "/batteries/:id/safety-check", element: <SafetyCheck /> }, // B3
  { path: "/batteries/:id/stop", element: <StopUsing /> }, // B4
  { path: "/batteries/:id/report", element: <Report /> }, // B5
  { path: "/batteries/:id/charges", element: <ChargeLog /> }, // B6
  { path: "/batteries/:id/label", element: <LabelCharger /> }, // B7
  { path: "/batteries/:id/recall", element: <Recall /> }, // B8
  { path: "/batteries/:id/replace", element: <ReplaceScreen /> }, // B9 (sheet over B2)
  { path: "/batteries/:id/settings", element: <Settings /> }, // B10
  { path: "/batteries/:id/return", element: <ReturnOld /> }, // B12
  { path: "/batteries/:id/how", element: <HowScreen /> }, // B14 (sheet over B2)
];
