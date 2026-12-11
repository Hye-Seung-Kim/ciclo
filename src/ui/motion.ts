/**
 * Motion helpers. Pages and sheets are routes, so a new page renders while the old one is still mounted:
 * the next page reads overlayOnScreen() during its first render to know whether it is replacing a sheet
 * (then it shouldn't play a page entrance, and a sheet replacing a sheet crossfades instead of sliding up again).
 */
import { useLayoutEffect } from "react";

let overlays = 0;

/** Call in every sheet/dialog: counts it as on screen while mounted. */
export function useOverlayMark() {
  useLayoutEffect(() => {
    overlays++;
    return () => {
      overlays--;
    };
  }, []);
}

/** True while a sheet or dialog is mounted (read it in a useState initializer of the next page). */
export const overlayOnScreen = () => overlays > 0;

export const prefersReducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Must match the .sheetOut / .dimOut animation length in ui.module.css. */
export const SHEET_EXIT_MS = 220;
