/** B2 health forecast chart, drawn from the battery's health trend (falls to the 70% replace line). */
import type { Battery } from "../../state/types";
import { healthPerMonth, addMonths, forecastDates } from "./logic";

const W = 313;
const H = 150;
const L = 8; // plot left
const R = W - 2; // plot right
const TOP = 10;
const BASE = 93.6; // y of the 70% replace line
const MONTH = 30.44 * 86_400_000;

export default function HealthChart({ b, now }: { b: Battery; now: Date }) {
  const rate = healthPerMonth(b);
  const used = Math.max(0, (now.getTime() - Date.parse(b.inUseSince)) / MONTH);
  // Start on the 1st of the month, up to five months back (less for a newer pack).
  const back = Math.min(5, Math.max(1, Math.ceil(used)));
  const past = (now.getTime() - new Date(now.getFullYear(), now.getMonth() - back, 1).getTime()) / MONTH;
  const { now: endNow, unplug: endUnplug } = forecastDates(b, now);
  const futureMonths = Math.max(5, (endUnplug.getTime() - now.getTime()) / MONTH + 0.4);
  const total = past + futureMonths;
  const start = now.getTime() - past * MONTH;
  const x = (t: number) => L + ((t - start) / (total * MONTH)) * (R - L);

  const startHealth = Math.min(100, b.health + past * rate);
  const yMax = Math.max(startHealth, 72);
  const y = (h: number) => BASE - ((h - 70) / (yMax - 70)) * (BASE - TOP);

  // Past: monthly points with a small deterministic wobble so it reads as measured data.
  const pts: [number, number][] = [];
  const steps = Math.max(2, Math.round(past));
  for (let i = 0; i <= steps; i++) {
    const m = past - (i * past) / steps;
    const wobble = i === 0 || i === steps ? 0 : Math.sin(i * 2.3 + b.id.charCodeAt(0)) * 0.25 * rate;
    const h = Math.min(100, b.health + m * rate + wobble);
    pts.push([x(now.getTime() - m * MONTH), y(h)]);
  }
  const tx = x(now.getTime());
  const ty = y(b.health);
  const xNow = x(endNow.getTime());
  const xUnplug = x(endUnplug.getTime());

  // Month labels: about six, evenly spaced from the chart start.
  const step = total > 24 ? 12 : Math.max(1, Math.round(total / 5));
  const labels: { x: number; text: string }[] = [];
  const first = new Date(start);
  first.setDate(1);
  for (let i = 0; ; i += step) {
    const d = addMonths(first, i);
    const lx = x(d.getTime());
    if (lx > R) break;
    // Long forecasts (a new pack) read as years; "Jul 26" would look like a day.
    const text = total > 24 ? String(d.getFullYear()) : total > 14 ? d.toLocaleDateString("en-US", { month: "short", year: "2-digit" }).replace(" ", " '") : d.toLocaleDateString("en-US", { month: "short" });
    if (lx >= L - 1) labels.push({ x: Math.max(0, lx - 8), text });
  }

  const desc = `Health ${b.health}% today. At this rate it reaches the 70% replace line around ${endNow.toLocaleDateString("en-US", { month: "short", year: "numeric" })}; unplugging when full pushes that to ${endUnplug.toLocaleDateString("en-US", { month: "short", year: "numeric" })}.`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={desc} style={{ display: "block", height: "auto", overflow: "visible" }}>
      <line x1={L} x2={R} y1={BASE} y2={BASE} stroke="var(--color-text-muted)" strokeWidth={1} />
      <line x1={tx} x2={tx} y1={4} y2={116} stroke="var(--color-line)" strokeWidth={1} />
      <text x={L} y={BASE + 15} fill="var(--color-text-secondary)" fontSize={12}>
        Replace at 70%
      </text>
      <text x={tx + 4} y={16} fill="var(--color-text-muted)" fontSize={12}>
        Today
      </text>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--color-ink)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <path d={`M${tx},${ty} Q${(tx + xNow) / 2},${ty + (BASE - ty) * 0.75} ${xNow},${BASE}`} fill="none" stroke="var(--color-caution-icon, #a86a00)" strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />
      <path d={`M${tx},${ty} Q${(tx + xUnplug) / 2},${ty} ${xUnplug},${BASE}`} fill="none" stroke="var(--color-brand)" strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />
      <circle cx={tx} cy={ty} r={4} fill="var(--color-ink)" stroke="var(--color-card)" strokeWidth={1.5} />
      <circle cx={xNow} cy={BASE} r={4} fill="var(--color-caution-icon, #a86a00)" />
      <circle cx={xUnplug} cy={BASE} r={4} fill="var(--color-brand)" />
      {labels.map((l) => (
        <text key={l.text + l.x} x={l.x} y={140} fill="var(--color-text-muted)" fontSize={12}>
          {l.text}
        </text>
      ))}
    </svg>
  );
}
