import { BatteryBadge, Screen } from "../../ui";
import { cx } from "../../ui/cx";
import o from "./onboarding.module.css";

/** Four-step progress dashes at the top of the scan sheets (O4 = 2, O5 = 3, O6 = 4). */
export function Steps({ at, of = 4 }: { at: number; of?: number }) {
  return (
    <div className={o.steps} role="img" aria-label={`Step ${at} of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={cx(o.step, i < at && o.stepOn)} />
      ))}
    </div>
  );
}

export function Who({ letter }: { letter: string }) {
  return (
    <div className={o.who}>
      <BatteryBadge letter={letter} />
      <span className={o.whoText}>Battery {letter}</span>
    </div>
  );
}

/** Light, empty surface used as "the screen behind" for O2 and O7. */
export function Surface() {
  return (
    <Screen tabBar={false} className={o.surface}>
      <span />
    </Screen>
  );
}
