# Ciclo: real usage flow

The order a rider actually goes through, the screen for each step, and where AI (IBM watsonx.ai) is used.
Demo data ("Explore with demo data" on Welcome, or Me → Load demo data) skips steps 1–2.

| # | Step | Screens | What happens | AI |
|---|---|---|---|---|
| 1 | Install, first launch | O1 Welcome → O2 Permissions | Empty phone. Location / notifications are asked once (both optional). | |
| 2 | Add each battery | O3 Scan → (O3c failed / O3b type it in) → O4 Is this right? → O5 How old is it? → O6 Charger → O7 Ready (or O8 No safety mark) → "Add another battery" loops | Photo of the battery label → values confirmed by the rider → age sets starting health → charger output checked against the pack → recall lookup. Each pack gets the next sticker letter (A, B, C…). | **Vision model** reads the battery label (Ah, V, Wh, made, UL mark, model) and the charger label (output V / A). Non-labels are rejected. |
| 3 | Learning week (days 1–7) | H0 Today · first days | Checklist: scan batteries ✓, **set your shift** (H7), log a charge (H4), first safety check (B3). **Start ride / Charge work from day one**: every ride and charge is what Ciclo learns from. | |
| 4 | Every shift | H1 Plan → H2 Riding (H5 map) → H8 Swap → H12 Shift done | Plan: hours each pack covers vs the shift (health × pack size × cold). Riding: live countdown, swap suggestion, **"Bike shows a different %?"** corrects the estimate (Level 0 data). End shift → summary. | **Granite** writes "Tomorrow" on Shift done from the day's log (rule-based text until it answers). |
| 5 | Charging | H4 Start charging → H3 Charging → H10 Full · unplug | Live %, full-at time; correct the level if the charger shows otherwise. | |
| 6 | Alerts (app open or in background tab) | N3 Notifications, system notifications | "X is full, unplug" and "Swap soon" (≤15 min left), once per session, if enabled in Me. | |
| 7 | Anytime questions | A0–A4 Ask | Answers grounded in the rider's own battery facts; emergency words → "Get out / call 911" on device, offline too. | **Granite** chat |
| 8 | Weekly / monthly | B1 Batteries, B2 detail, B3 safety check, C0–C5 Calendar | Health trend, time lost a day, charge habits, monthly insight. | **Granite** writes the monthly habit tip in the Calendar banner (after ≥3 charges this month) |
| 9 | Battery ageing → replacement | B2 → C2 Get ready (savings) → C3 How to replace → B9 Replace → B12 Return old → step 2 for the new pack | Replace-around month (from the pack's own range log once it has 90+ days), savings plan, drop-off, then scan the new pack. | **Granite TTM** forecasts range from the range log (confirmed % + GPS miles); vision again for the new label |
| 10 | Problems | H9 Log a bump → B3 Safety check → B4 Stop using; B8 Recall | Hard hit / fall asks for a safety check; any "yes" stops the pack. | |

## AI endpoints (server/lib/)

| Endpoint | Model | Fallback |
|---|---|---|
| `POST /api/scan` | watsonx vision: `mistralai/mistral-small-3-1-24b-instruct-2503` (default), then llama-4-maverick, mistral-medium if rate-limited | Scan failed sheet → type it in |
| `POST /api/scan-charger` | same vision models | Type the output in |
| `POST /api/ask` | Granite chat (`WATSONX_MODEL_ID`, default `ibm/granite-4-h-small`) | Built-in answers |
| `POST /api/insight` | Granite chat | The app's rule-based sentence |
| `POST /api/forecast` | IBM Granite TTM (`forecast/service.py`, Python) on the pack's range log: 60-day range forecast; replacement month from the measured trend | Rule-based replacement month (no service, or under 90 days of history) |
| `GET /api/recall` | — (U.S. CPSC recalls database) | "Couldn't check now" (never a fake "none found") |

Free watsonx plans limit concurrent requests per model; the vision endpoint retries and switches models on HTTP 429.
