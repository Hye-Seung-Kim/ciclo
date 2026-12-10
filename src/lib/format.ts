/** Formatting helpers shared by all screens. */

export function fmtTime(d: Date | string | number): string {
  return new Date(d).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}
/** "11 AM", "9 PM" (drops :00). */
export function fmtHourShort(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return m === 0 ? d.toLocaleTimeString("en-US", { hour: "numeric" }).replace(" ", " ") : fmtTime(d);
}
export function fmtDay(d: Date | string | number): string {
  return new Date(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
export function fmtMonthYear(d: Date | string | number): string {
  return new Date(d).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}
/** "2024-03" → "Mar 2024" */
export function fmtMade(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}
export function fmtDuration(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} m` : `${h} h`;
}
export function fmtDistance(mi: number, units: "mi" | "km"): string {
  return units === "km" ? `${Math.round(mi * 1.609 * 10) / 10} km` : `${Math.round(mi * 10) / 10} mi`;
}
export function ordinal(n: number): string {
  return n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`;
}
export function monthsBetween(a: string | number | Date, b: string | number | Date = Date.now()): number {
  const da = new Date(a);
  const db = new Date(b);
  return Math.max(0, (db.getFullYear() - da.getFullYear()) * 12 + db.getMonth() - da.getMonth());
}
export function relativeDay(d: string | number | Date): string {
  const day = new Date(d);
  const today = new Date();
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(day.toDateString()).getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return day.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
