import { Button, Sheet, TextButton } from "../../ui";
import { P, useFlow } from "./flow";
import s from "./ScanFailed.module.css";

const TIPS = [
  { icon: "onboarding-sun", title: "Too much glare", sub: "Tilt the battery or move out of direct light" },
  { icon: "onboarding-focus", title: "Out of focus", sub: "Hold the phone about a hand away" },
  { icon: "onboarding-crop", title: "Label cut off", sub: "Fit all four corners in the frame" },
];

/** O3c Scan failed (sheet over the camera). */
export default function ScanFailed() {
  const { go } = useFlow();
  return (
    <Sheet label="Couldn't read the label" onClose={() => go(P.scan, { replace: true })} className={s.sheet}>
      <div className={s.head}>
        <span className={s.icon}>
          <img src="/icons/onboarding-scan-caution.svg" width={22} height={22} alt="" />
        </span>
        <span className={s.headText}>
          <h1 className={s.title}>Couldn't read the label</h1>
          <span className={s.sub}>Try one of these</span>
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
