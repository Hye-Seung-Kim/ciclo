import { useState } from "react";
import { Button, Sheet, TextButton } from "../../ui";
import { P, useFlow } from "./flow";
import o from "./onboarding.module.css";
import s from "./NoMark.module.css";

const SELLER_MSG =
  "Hi, does this e-bike battery have a UL 2849 or UL 2271 certification? Please send a photo of the label or the certificate. NYC only allows certified batteries.";

/** O8 No safety mark (sheet) — shown instead of O7 when the label has no UL 2849 / UL 2271 mark. */
export default function NoMark() {
  const { go } = useFlow();
  const [open, setOpen] = useState<"seller" | "pick" | null>(null);
  const [copied, setCopied] = useState(false);

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ text: SELLER_MSG });
      else {
        await navigator.clipboard.writeText(SELLER_MSG);
        setCopied(true);
      }
    } catch {
      /* share sheet dismissed */
    }
  };

  const toggle = (k: "seller" | "pick") => setOpen(open === k ? null : k);

  return (
    <Sheet label="No safety mark found" onClose={() => go(P.charger, { replace: true })} className={o.sheet}>
      <span className={`${o.iconTile} ${o.iconTileDanger}`}>
        <img src="/icons/onboarding-alert.svg" width={30.24} height={30.24} alt="" />
      </span>
      <h1 className={o.title}>No safety mark found</h1>
      <p className={o.lead}>No UL 2849 or UL 2271 mark. Higher fire risk.</p>
      <div className={o.list}>
        <button type="button" className={s.row} onClick={() => go(P.scan)}>
          <span>Scan again in better light</span>
          <img src="/icons/onboarding-chev.svg" width={18} height={18} alt="" />
        </button>
        <div>
          <button type="button" className={s.row} onClick={() => toggle("seller")} aria-expanded={open === "seller"}>
            <span>Ask the seller for the UL mark</span>
            <img className={open === "seller" ? s.chevOpen : s.chev} src="/icons/onboarding-chev.svg" width={18} height={18} alt="" />
          </button>
          {open === "seller" && (
            <div className={s.more}>
              <p>"{SELLER_MSG}"</p>
              <button type="button" className={s.moreLink} onClick={share}>
                {copied ? "Copied" : "Send this message"}
              </button>
            </div>
          )}
        </div>
        <div>
          <button type="button" className={s.row} onClick={() => toggle("pick")} aria-expanded={open === "pick"}>
            <span>How to pick a safe battery</span>
            <img className={open === "pick" ? s.chevOpen : s.chev} src="/icons/onboarding-chev.svg" width={18} height={18} alt="" />
          </button>
          {open === "pick" && (
            <ul className={s.more}>
              <li>Look for UL 2849 (whole e-bike) or UL 2271 (battery) on the label.</li>
              <li>Buy from the bike's maker or a shop that shows the certificate.</li>
              <li>Skip used, rebuilt or very cheap packs.</li>
              <li>Use only the charger made for this battery.</li>
            </ul>
          )}
        </div>
      </div>
      <Button onClick={() => go(P.scan)}>Scan again</Button>
      <TextButton onClick={() => go(P.ready)}>Add it anyway</TextButton>
    </Sheet>
  );
}
