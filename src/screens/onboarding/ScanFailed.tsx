import { Button, Sheet, TextButton } from "../../ui";
import { P, useFlow } from "./flow";
import { getScanFailure } from "../../lib/scanClient";
import s from "./ScanFailed.module.css";

const TIPS = [
  { icon: "onboarding-sun", title: "Too much glare", sub: "Tilt the battery or move out of direct light" },
  { icon: "onboarding-focus", title: "Out of focus", sub: "Hold the phone about a hand away" },
  { icon: "onboarding-crop", title: "Label cut off", sub: "Fit all four corners in the frame" },
];

/** O3c Scan failed (sheet over the camera). */
const HEADLINE: Record<string, string> = {
  dark: "The photo is too dark",
  glare: "Too much glare on the label",
  flat: "The photo is out of focus",
  "not-a-label": "That isn't a battery label",
  offline: "Couldn't reach Ciclo",
  "no-model": "Label reading is off",
};

export default function ScanFailed() {
  const { go } = useFlow();
  const failure = getScanFailure();
  const sub = (failure && (failure.message || HEADLINE[failure.reason])) || "Try one of these";
  return (
    <Sheet label="Couldn't read the label" onClose={() => go(P.scan, { replace: true })} className={s.sheet}>
      <div className={s.head}>
        <span className={s.icon}>
          <img src="/icons/onboarding-scan-caution.svg" width={22} height={22} alt="" />
        </span>
        <span className={s.headText}>
          <h1 className={s.title}>Couldn't read the label</h1>
          <span className={s.sub}>{sub}</span>
        </span>
      </div>
      <ul className={s.list}>
        {TIPS.map((t) => (
          <li key={t.title} className={s.row}>
            <img src={`/icons/${t.icon}.svg`} width={20} height={20} alt="" />
            <span className={s.rowText}>
              <span className={s.rowTitle}>{t.title}</span>
              <span className={s.sub}>{t.sub}</span>
            </span>
          </li>
        ))}
      </ul>
      <Button onClick={() => go(P.scan, { replace: true })}>Try again</Button>
      <TextButton onClick={() => go(P.type)}>Type it in instead</TextButton>
    </Sheet>
  );
}
