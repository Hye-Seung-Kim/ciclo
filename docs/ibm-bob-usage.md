# How we used IBM Bob

> Fill this in with what you actually did in Bob (prompts, screenshots, coins). Keep it factual: judges may ask to see the sessions.

## Summary

Most of the app was built with Claude Code from our Figma design. We used IBM Bob, within the 50-coin allowance, for focused review and test work on the parts that matter most for rider safety and trust:

| # | Task in Bob | Files | What Bob suggested | What we kept | Coins |
|---|---|---|---|---|---|
| 1 | Unit tests for the shift planner and energy model (edge cases: empty packs, all packs "watch", 0 h shift, very cold days) | `src/lib/energy.ts` | | | |
| 2 | Review of the Ask API: input limits, error handling, and that no location or personal data reaches watsonx.ai | `server/index.ts`, `src/lib/askClient.ts` | | | |
| 3 | Architecture explanation of the repo for this document / the README | whole repo | | | |

## Evidence

- Screenshots: `docs/bob/` (one per session: prompt + result)
- Commits that include Bob's changes are tagged `[Bob]` in the message.

## Other AI tools

- Claude Code: implementation of the screens from Figma, state and energy model, API server.
- IBM watsonx.ai (Granite): runtime model behind "Ask Ciclo".
