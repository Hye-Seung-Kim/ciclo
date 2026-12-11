/**
 * /demo/labels: fictional battery and charger labels shown large on a battery-case mockup, for scanning with a real
 * phone camera in the demo video (open this full screen on a laptop). ←/→ or tap the sides to switch; the small
 * index at the bottom can be hidden with H. Not real products.
 */
import { useEffect, useState } from "react";
import s from "./labels.module.css";

type Spec = { kind: "battery" | "charger"; brand: string; title: string; model: string; rows: [string, string][]; mark?: "ul2849" | "ul2271"; foot: string };

const LABELS: Spec[] = [
  {
    kind: "battery", brand: "VOLTRIDE", title: "Li-ion Battery Pack", model: "VR-4817S",
    rows: [["Nominal Voltage", "48V"], ["Rated Capacity", "17.5Ah / 840Wh"], ["Charge Voltage", "54.6V"], ["MFG Date", "2025/06"]],
    mark: "ul2849", foot: "Certified to UL 2849 · CE · Do not dispose in household waste · Keep away from fire",
  },
  {
    kind: "battery", brand: "CITYVOLT", title: "E-Bike Battery", model: "CV-3610",
    rows: [["Voltage", "36V"], ["Capacity", "10400mAh"], ["Charge Voltage", "42V"], ["Manufactured", "2023-03"]],
    mark: "ul2271", foot: "Tested to UL 2271 · Use only the original charger · Recycle properly",
  },
  {
    kind: "battery", brand: "RAPIDO POWER", title: "Lithium Battery", model: "RP-5214",
    rows: [["Rated Voltage", "52V"], ["Rated Capacity", "14Ah 728Wh"], ["Production date", "2022-11"]],
    foot: "CE · RoHS · Made in China",
  },
  {
    kind: "charger", brand: "VOLTRIDE", title: "Li-ion Battery Charger", model: "VC-5420",
    rows: [["Input", "100–240V~ 50/60Hz 1.5A"], ["Output", "54.6V ⎓ 2.0A"], ["For", "48V Li-ion packs"]],
    foot: "Indoor use only · Unplug when fully charged",
  },
  {
    kind: "charger", brand: "CITYVOLT", title: "Battery Charger", model: "CVC-4220",
    rows: [["Input", "AC 100–240V 50/60Hz"], ["Output", "DC 42V 2A"], ["For", "36V Li-ion batteries"]],
    foot: "Indoor use only · Keep dry",
  },
];

export default function DemoLabels() {
  const [i, setI] = useState(0);
  const [index, setIndex] = useState(true);
  const go = (d: number) => setI((x) => (x + d + LABELS.length) % LABELS.length);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key.toLowerCase() === "h") setIndex((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const l = LABELS[i];
  return (
    <div className={s.stage}>
      <button type="button" className={s.prev} onClick={() => go(-1)} aria-label="Previous label" />
      <button type="button" className={s.next} onClick={() => go(1)} aria-label="Next label" />
      <div key={i} className={l.kind === "battery" ? s.pack : s.brick}>
        <div className={s.label}>
          <p className={s.brand}>
            {l.brand} <span>· {l.title}</span>
          </p>
          <p className={s.model}>Model: {l.model}</p>
          <dl className={s.rows}>
            {l.rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className={s.foot}>
            {l.mark && <span className={s.ul}>UL</span>}
            {l.foot}
          </p>
        </div>
      </div>
      {index && (
        <p className={s.index}>
          {i + 1} / {LABELS.length} · ← → to switch · H hides this
        </p>
      )}
    </div>
  );
}
