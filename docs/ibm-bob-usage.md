# How we used IBM Bob

> Fill in each row only after the session is done, from what Bob actually did. Keep it factual: judges may ask to
> see the sessions. Delete rows you didn't do.

## Role

The first version of the code was generated with Claude Code and other AI coding assistants, from our Figma design.
IBM Bob was used after that, for **refactoring, review and tests**: reading the generated code as a whole and making
it cleaner, safer and easier to check, on the parts that matter most for rider safety and trust.

## Sessions

About 47 Bob coins in total (of 50), over 7 sessions. Summary page: [`public/bob/ciclo-ibm-bob.html`](../public/bob/ciclo-ibm-bob.html) ([live](https://ciclo-iota.vercel.app/bob/ciclo-ibm-bob.html)). Every Bob change was checked before it was committed (typecheck, lint, tests, build,
a browser crawl of 26 screens, and live watsonx calls).

| # | Task in Bob | Files | What Bob did | What we kept | Commit |
|---|---|---|---|---|---|
| 1 | Unit tests for the energy model and shift planner | `src/lib/energy.test.ts`, `package.json` | 58 tests with Node's built-in runner (no new dependency): pack-size scaling, health, cold factor, 20% reserve, shift plans incl. no packs / all "watch" / 0-hour shift / very cold day, time to full, replace-around month, weekly charge counts | All of it; `npm test` passes. Bob's tests flagged 3 issues: two real bugs in `planShift` (pack order by letter instead of hours; "covers the whole shift" with no usable packs), fixed by us with tests updated (59/59); the third was a false alarm (the demo comment uses the seeded health values) | `bcabed9`, fixes in the next commit |
| 2 | Split `server/index.ts` into modules without changing behaviour | `server/index.ts`, `server/lib/*` | One 480-line file became an 80-line entry plus 9 modules (watsonx, claude, prompts, emergency, ask, insight, scan, recall, router) | All of it. We ran the old and new server side by side: identical responses on every route; live watsonx Ask, insight and label scan work | `801cdbf` |
| 3 | Safety and privacy review: no location or name reaches a model, emergency words never reach a model, input limits, fallbacks | `src/lib/askClient.ts`, `server/lib/*` | Review only, 5 findings: `pop` missing from the server's emergency list; emergency words not re-checked when queued questions are sent; malformed JSON returned 500 instead of 400; no timeout on watsonx calls; no question length limit on the client | `pop` and the shared list: fixed in session 5. Malformed JSON → 400 and timeouts on every watsonx call (15 s login, 30 s chat, 45 s per vision model): fixed by us after the review. Queued questions: emergency words are caught before a question is queued, and the server checks again. The server already cuts questions at 1,000 characters | `beaec46`; our fix in the next commit |
| 4 | Clear the React fast-refresh lint warnings | `src/state/hooks.ts`, `src/state/context.ts`, `src/ui/cx.ts`, imports across `src/` | Moved `useCiclo`, `useNow`, the context and `cx` into their own files; screens only changed import paths | All of it; lint has 0 warnings | `598d024` |
| 5 | Emergency detection: tests in every app language, then fix | `src/lib/emergency.ts` (new, shared), `server/lib/emergency.ts`, `src/lib/askClient.ts`, `server/lib/emergency.test.ts` | Found that the app and server had two different word lists, only English and Korean were covered, and everyday Korean (불량, 불편) or "I got fired" showed the 911 screen. Moved to one shared list covering en, ko, es, zh, bn, fr, ar, kept "fail safe" (doubtful cases still show the emergency steps), added tests | All of it; `npm test` passes 173/173 | `beaec46` |
| 6 | Privacy tests: what a model can and cannot see | `src/lib/askClient.test.ts`, `server/lib/prompts.test.ts`, `test-loader.mjs` | Tests that `buildContext()` on the full demo rider has an exact set of fields with no name, borough, GPS, route, notes, charger or model numbers, and that the prompt always includes the safety rules; a small import hook so Node can load the Vite-style app files | All of it. We then switched the hook to Node's current API (the old one printed deprecation warnings) and added one end-to-end test (demo rider → `buildContext()` → prompt); 245/245 pass | `4990106`, follow-up `dada569` |
| 7 | Review of the Python Granite TTM service and its Node proxy: input handling, scaling, model choice by history length, the 70% replacement math, privacy, fallback | `forecast/service.py`, `server/lib/forecast.ts` | Review only: no high-severity findings | Nothing to change | — |

## Evidence

- Screenshots or exported session reports: `docs/bob/` (one per session: prompt and result)
- Commits that include Bob's changes are tagged `[Bob]` in the message, so `git log --grep "\[Bob\]"` lists them.

## Other AI tools

- **Claude Code** and other AI coding assistants: code generation (screens from Figma, state, energy model, API server).
- **IBM watsonx.ai**: runtime models in the app (Granite for Ask and tips, vision models for labels).
- **Anthropic Claude**: optional runtime backup for Ask and tips.
