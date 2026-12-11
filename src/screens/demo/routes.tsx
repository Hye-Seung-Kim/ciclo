import type { RouteObject } from "react-router-dom";
import DemoScenes, { DemoCard } from "./DemoScenes";
import DemoLabels from "./Labels";

export const routes: RouteObject[] = [
  { path: "/demo", element: <DemoScenes /> },
  { path: "/demo/card", element: <DemoCard /> },
  { path: "/demo/labels", element: <DemoLabels /> },
];
