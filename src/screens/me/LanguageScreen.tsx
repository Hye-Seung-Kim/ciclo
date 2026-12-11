/** M3 Language. */
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Screen, TopBar } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo } from "../../state/hooks";
import { LANGUAGES } from "./languages";
import s from "./Me.module.css";

export default function LanguageScreen() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const current = state.settings.language;

  useEffect(() => {
    document.documentElement.lang = current;
  }, [current]);

  return (
    <Screen>
      <TopBar title="Language" onBack={() => navigate("/me")} />
      <p className={s.note}>Alerts, tips and Ask answers will use this language.</p>
      <div className={s.list} role="radiogroup" aria-label="Language">
        {LANGUAGES.map((l, i) => {
          const on = l.code === current;
          return (
            <div key={l.code}>
              {i > 0 && <div className={s.divider} />}
              <button type="button" role="radio" aria-checked={on} className={s.langRow} onClick={() => actions.setSettings({ language: l.code })}>
                <span className={s.stack} lang={l.code}>
                  <span className={cx(s.langNative, on && s.langOn)} dir="auto">
                    {l.native}
                  </span>
                  {l.native !== l.english && !on && (
                    <span className={s.langEnglish} lang="en">
                      {l.english}
                    </span>
                  )}
                </span>
                {on && <img src="/icons/me-check.svg" width={20} height={20} alt="" />}
              </button>
            </div>
          );
        })}
      </div>
      <p className={s.mixed}>
        <img src="/icons/ask-spark-16.svg" width={16} height={16} alt="" />
        Ask also understands mixed languages
      </p>
    </Screen>
  );
}
