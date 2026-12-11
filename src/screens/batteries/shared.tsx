/** Components shared by the Batteries flow (B1–B14). */
import { Navigate } from "react-router-dom";
import type { Battery } from "../../state/types";
import { cx } from "../../ui/cx";
import s from "./batteries.module.css";

/** Rendered when the :id param does not match a current battery. */
export function Missing() {
  return <Navigate to="/batteries" replace />;
}

/** Small status chip: Watch / Stopped / Recalled. */
export function StatusTag({ b, size = "sm" }: { b: Battery; size?: "sm" | "md" }) {
  const label = b.status === "watch" ? "Watch" : b.status === "stopped" ? "Stopped" : b.status === "recalled" ? "Recalled" : null;
  if (!label) return null;
  return <span className={cx(s.tag, size === "md" && s.tagMd, b.status !== "watch" && s.tagDanger)}>{label}</span>;
}

export function Fades() {
  return (
    <>
      <div className={s.topFade} aria-hidden="true" />
      <div className={s.bottomFade} aria-hidden="true" />
    </>
  );
}

