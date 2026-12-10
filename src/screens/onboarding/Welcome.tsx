import { useNavigate } from "react-router-dom";
import { Screen } from "../../ui";
import { useCiclo } from "../../state/store";
import { P } from "./flow";
import s from "./Welcome.module.css";

const LANGS: Record<string, string> = { en: "English", es: "Español", ko: "한국어", zh: "中文", bn: "বাংলা", fr: "Français", ar: "العربية" };

/** O1 Welcome (dark). */
export default function Welcome() {
  const navigate = useNavigate();
  const { state, actions } = useCiclo();
  const lang = LANGS[state.settings.language.split("-")[0]] ?? state.settings.language;

  return (
    <Screen tabBar={false} dark className={s.screen} contentClassName={s.content}>
      <header className={s.header}>
        <span className={s.wordmark} aria-label="Ciclo">
          ciclo
        </span>
        <button type="button" className={s.lang} onClick={() => navigate("/me/language")} aria-label={`Language: ${lang}`}>
          {lang}
        </button>
      </header>

      <div className={s.logo} aria-hidden="true">
        <img className={s.glow} src="/img/onboarding-glow.svg" width={500} height={500} alt="" />
        <img className={s.tl} src="/img/onboarding-seg-tl.svg" width={128.32} height={113.67} alt="" />
        <img className={s.tr} src="/img/onboarding-seg-tr.svg" width={80.32} height={65.67} alt="" />
        <img className={s.l} src="/img/onboarding-seg-l.svg" width={92.4104} height={140.74} alt="" />
        <img className={s.bl} src="/img/onboarding-seg-bl.svg" width={128.32} height={113.67} alt="" />
        <img className={s.br} src="/img/onboarding-seg-br.svg" width={128.32} height={113.67} alt="" />
      </div>

      <div className={s.spacer} />

      <div className={s.copy}>
        <h1 className={s.headline}>
          Know when to charge.
          <br />
          Know when to replace.
        </h1>
        <p className={s.body}>Ciclo tracks each ebike battery's cycle. No extra hardware, just your phone.</p>
      </div>

      <button type="button" className={s.start} onClick={() => navigate(P.permissions)}>
        Let's start
      </button>
      <button
        type="button"
        className={s.demo}
        onClick={() => {
          actions.resetDemo();
          navigate("/today");
        }}
      >
        Explore with demo data
      </button>
    </Screen>
  );
}
