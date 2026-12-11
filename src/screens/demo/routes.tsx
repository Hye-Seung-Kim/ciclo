import type { RouteObject } from "react-router-dom";
import DemoScenes, { DemoCard } from "./DemoScenes";

export const routes: RouteObject[] = [
  { path: "/demo", element: <DemoScenes /> },
  { path: "/demo/card", element: <DemoCard /> },
];
