# How we used IBM Bob

> Fill in each row only after the session is done, from what Bob actually did. Keep it factual: judges may ask to
> see the sessions. Delete rows you didn't do.

## Role

The first version of the code was generated with Claude Code and other AI coding assistants, from our Figma design.
IBM Bob was used after that, for **refactoring, review and tests**: reading the generated code as a whole and making
it cleaner, safer and easier to check, on the parts that matter most for rider safety and trust.

## Sessions

| # | Task in Bob | Files | What Bob suggested | What we kept | Commit | Coins |
|---|---|---|---|---|---|---|
| 1 | Refactor the energy model and shift planner; add unit tests for edge cases (no packs, all packs "watch", 0 h shift, very cold day) | `src/lib/energy.ts` | | | | |
| 2 | Review the API server: input limits, error handling, and that no location or personal data reaches watsonx.ai | `server/index.ts`, `src/lib/askClient.ts` | | | | |
| 3 | Refactor `server/index.ts` into smaller modules (watsonx client, grounding, routes) without changing behaviour | `server/` | | | | |
| 4 | Clear the remaining lint warnings (React fast-refresh exports) | `src/ui/index.tsx`, `src/state/store.tsx` | | | | |

## Evidence

- Screenshots or exported session reports: `docs/bob/` (one per session: prompt and result)
- Commits that include Bob's changes are tagged `[Bob]` in the message, so `git log --grep "\[Bob\]"` lists them.

## Other AI tools

- **Claude Code** and other AI coding assistants: code generation (screens from Figma, state, energy model, API server).
- **IBM watsonx.ai**: runtime models in the app (Granite for Ask and tips, vision models for labels).
- **Anthropic Claude**: optional runtime backup for Ask and tips.
