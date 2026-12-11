/**
 * Emergency-detection: single shared word list used by both the client and the server.
 *
 * Any question matching these patterns bypasses the AI and shows the evacuation
 * instructions immediately — no network call, no AI, even when offline.
 *
 * Design principles
 * ─────────────────
 * Fail safe: when in doubt, prefer a false positive (show 911 steps) over a false
 * negative (send a thermal-runaway question to an AI). "smell" is kept even though
 * it matches "does it smell normal?" — the evacuation card is harmless there.
 *
 * Word-boundary discipline: English "fire" uses \b so "fired" and "fireproof" do
 * not trip. Korean 불 uses a negative lookahead to exclude 불량 (defective),
 * 불편 (inconvenient), and other non-emergency 불-compounds.
 *
 * Language coverage: en, ko, es, zh, bn, fr, ar — matching the app's language list
 * in src/screens/me/languages.ts. Translations cover thermal-runaway signals
 * (smoke, fire, flames, sparks, hissing, swelling, melting, burning smell, very hot).
 *
 * Adding a new language: add terms below and add test cases in
 * server/lib/emergency.test.ts before shipping.
 */

export const EMERGENCY_PATTERN = new RegExp(
  [
    // English
    "smok",                           // smoke, smoky
    "\\bfire\\b",                     // on fire (not "fired", "fireproof")
    "flame",                          // flames
    "burn",                           // burning, burnt
    "spark",                          // sparks
    "hiss",                           // hissing
    "pop",                            // popped, pop — "popular" etc. are acceptable false positives
    "swell",                          // swelling
    "bulg",                           // bulging
    "melt",                           // melting
    "smell",                          // burning smell (accepted FP for "smells normal?")
    "very[- ]?hot",                   // very hot to the touch

    // Korean (ko)
    "연기",                            // smoke
    "불(?!량|편|구|법|필|명|안|가|리|임|하)", // fire 불 — excludes 불량, 불편, etc.
    "타는",                            // burning smell
    "부풀",                            // swelling
    "뜨거워",                           // very hot
    "화재",                            // fire / conflagration

    // Spanish (es)
    "humo",                           // smoke
    "fuego",                          // fire
    "llama",                          // flames (llama / llamas)
    "chispa",                         // sparks (chispa / chispas)
    "quemado",                        // burned / burning smell
    "\\barde\\b",                     // it burns
    "muy[- ]?caliente",               // very hot

    // Chinese (zh)
    "冒烟",                            // smoking
    "着火",                            // on fire
    "火花",                            // sparks
    "起火",                            // catch fire
    "燃烧",                            // burning
    "发烫",                            // burning hot

    // Bengali (bn)
    "ধোঁয়া",                           // smoke
    "আগুন",                            // fire
    "জ্বলছে",                           // burning
    "পুড়ছে",                            // burning up

    // French (fr)
    "fum[eé]e",                       // fumée (smoke)
    "\\bfeu\\b",                      // feu (fire) — not "feuille" (leaf)
    "flamme",                         // flames
    "[eé]tincelle",                   // étincelles (sparks)
    "br[uû]l",                        // brûler, brûlé, brule
    "tr[eè]s[- ]?chaud",              // très chaud (very hot)

    // Arabic (ar)
    "دخان",                           // smoke
    "حريق",                           // fire
    "شرار",                           // sparks stem (شرارة / شرارات)
    "حترق",                           // burning stem (يحترق / تحترق)
    "نار",                            // fire / flames (Arabic \b unreliable on non-ASCII)
    "ساخن[- ]?جداً",                   // very hot
  ].join("|"),
  "i",
);

export function isEmergency(question: string): boolean {
  return EMERGENCY_PATTERN.test(question);
}
