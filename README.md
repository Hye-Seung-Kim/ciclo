# Ciclo

**Live app: [ciclo-iota.vercel.app](https://ciclo-iota.vercel.app/)** (open it on a phone; on a desktop it shows in a phone frame)

| | |
|---|---|
| Demo scenes | [ciclo-iota.vercel.app/demo](https://ciclo-iota.vercel.app/demo): one button per scene, see "Demo scenes" below |
| Pitch deck | [Figma Slides](https://www.figma.com/slides/0kCZ84qtXwwi0QmC6Ymo0y) |
| Demo video | [youtu.be/GfuWUWww660](https://youtu.be/GfuWUWww660) |
| IBM Bob evidence | [Session summary page](https://ciclo-iota.vercel.app/bob/ciclo-ibm-bob.html) (source: [`public/bob/ciclo-ibm-bob.html`](public/bob/ciclo-ibm-bob.html)) · [`docs/ibm-bob-usage.md`](docs/ibm-bob-usage.md) · commits tagged `[Bob]` |
| Sources and data | [`docs/SOURCES.md`](docs/SOURCES.md) (problem statistics) · [`docs/DATA.md`](docs/DATA.md) (what is real, what is simulated) |
| Team | Seren Kim, School of Visual Arts · Hyejin Jeon, Pratt Institute |

> The app is on Vercel; the API and the Granite TTM forecast service run on Render
> ([`/api/health`](https://ciclo-api-h5ca.onrender.com/api/health)). On Render's free plan they sleep after 15 minutes
> without traffic, so the first request after that can take about a minute.

Battery management for e-bike delivery riders who own their batteries. Ciclo turns what the phone already
knows (shift hours, riding time, weather) and what the rider tells it (battery label, charger, charges) into
work-sized answers: *how many hours do my batteries cover today, when should I charge or swap, and when is it
time to replace a pack?*

Built for the IBM challenge. Fleet tools exist for companies; Ciclo is "fleet intelligence for people without
a fleet". The UI is implemented from our Figma file (Onboarding, Today, Batteries, Calendar, Ask, Me).

## Setup

```bash
npm install
cp .env.example .env   # add IBM watsonx.ai credentials (optional, see below)
npm run api            # API on http://localhost:8787
npm run dev            # app on http://localhost:5180 (proxies /api to :8787)
npm test               # unit tests

# Optional: the Granite TTM forecast service (Python 3.11–3.13; about 1 GB with PyTorch)
python3.11 -m venv forecast/.venv && forecast/.venv/bin/pip install -r forecast/requirements.txt
npm run forecast       # http://localhost:8790; set FORECAST_URL=http://localhost:8790 in .env
```

No database: rider data lives on the device (localStorage, key `ciclo:v2`). Two small services:
- the **API server** (`server/`, Node ≥ 22 runs the TypeScript directly; only dependency the Anthropic SDK): watsonx.ai,
  Claude, recalls, and the app in production;
- the **forecast service** (`forecast/`, Python): IBM Granite TTM on each battery's range log.

Without watsonx credentials or the forecast service everything still runs; features fall back as described under
"Fallbacks".

On a desktop the app is shown in a phone frame; on a phone (or in the native shell) it fills the screen.
First launch starts empty: scan your own battery labels and Ciclo manages those batteries.
"Explore with demo data" (Welcome) or Me → "Load demo data" loads a demo rider (Ana, Brooklyn, batteries A/B/C,
four weeks of history); Me → "Start over" wipes the phone back to first launch.

`GET /api/health` shows which text backends are active, in the order tried, e.g.
`{"backend": "watsonx:ibm/granite-4-h-small → claude:claude-opus-5-5", "vision": "<model>"}`, or `{"backend": "rules"}`.

## Architecture

```
forecast/
  service.py        Python service: IBM Granite TTM (r2.1 daily models) on a battery's range log
  requirements.txt  granite-tsfm (pulls PyTorch and transformers)
server/
  index.ts          Entry: reads env, picks the text backends, starts the server
  lib/
    watsonx.ts      watsonx.ai client: IAM token + /ml/v1/text/chat, vision with model fallback
    claude.ts       Optional Claude text backend
    prompts.ts      System prompt, facts(), grounded stats/links, built-in rule answers
    emergency.ts    Emergency words → fixed "get out / call 911" answer (never sent to a model)
    ask.ts          POST /api/ask: backends in AI_TEXT order, then rules
    insight.ts      POST /api/insight
    scan.ts         POST /api/scan, /api/scan-charger (label photos)
    recall.ts       GET /api/recall (U.S. CPSC recalls)
    forecast.ts     POST /api/forecast → the Python forecast service (FORECAST_URL)
    router.ts       Routes, JSON helpers, static files from dist/ in production
src/
  App.tsx           Router, phone frame, alerts hook
  state/
    types.ts        Domain model (Battery, Session, LogEntry, Settings…)
    store.tsx       Reducer + provider, persisted to localStorage; all rider actions
    hooks.ts        useCiclo(), useNow()
    seed.ts         Demo rider (createSeed) and empty first launch (createEmpty)
  lib/
    energy.ts       Deterministic energy model: hours per pack, shift plan, live level, replace-around month
    energy.test.ts  Unit tests for it (node:test)
    askClient.ts    Ask client + buildContext(): the location-free summary the model is allowed to see
    scanClient.ts   Battery label scan client
    api.ts          Charger scan, recall lookup, useInsight() (cached AI lines with rule-based fallback)
    alerts.ts       "Full, unplug" / "Swap soon" notifications
    weather.ts      Live temperature (Open-Meteo)
    rideTracker.ts  GPS ride distance (running total only)
    image.ts        Photo → data URL (downscaled)
  screens/          onboarding · today · batteries · calendar · ask · me (one folder per tab, Figma frame ids in comments)
  ui/               Shared components (Screen, Sheet, Button, BatteryBadge…)
docs/
  FLOW.md           Real usage order (first launch → add batteries → learning week → shifts → replacement)
  BUILD-NOTES.md    Route table and Figma frame mapping
  ibm-bob-usage.md  How IBM Bob was used
capacitor.config.ts Capacitor shell for iOS / Android
```

The numbers on screen (hours covered, % left, minutes to full, replace-around month) come from
`src/lib/energy.ts`, not from a model: full-pack hours = 6.25 h × (pack Wh / 624) × health × cold factor ×
drain trend, with a 20% reserve. The model's job is to read labels and explain these numbers in plain words.

## IBM watsonx.ai

Live and working. `server/lib/watsonx.ts` does a real IAM token exchange (`iam.cloud.ibm.com/identity/token`,
cached until expiry), then calls `/ml/v1/text/chat?version=2024-10-08`. Two kinds of model are used:

| Where in the app | Endpoint | Model | What it does |
|---|---|---|---|
| Onboarding O3 Scan, Add battery | `POST /api/scan` | Vision: `mistralai/mistral-small-3-1-24b-instruct-2503` (default) | Reads the battery label photo → capacity (Ah), voltage, Wh, date made, safety mark (UL 2849 / UL 2271), maker, model. Returns `isBatteryLabel: false` for non-labels (ID cards, people, screens). |
| Onboarding O6 Charger | `POST /api/scan-charger` | Same vision models | Reads the charger's DC output (e.g. 54.6 V / 2 A), checked against the pack's voltage. |
| Ask tab (A0–A4) | `POST /api/ask` | Granite: `ibm/granite-4-h-small` | Answers free-text questions about the rider's own batteries, in the rider's language. |
| Today H12 Shift done | `POST /api/insight` (`kind: "tomorrow"`) | Granite | Writes "Tomorrow": which pack to start with, what to charge tonight. |
| Calendar banner | `POST /api/insight` (`kind: "month"`) | Granite | One habit tip for the month, only after ≥ 3 charges this month. |

Shift done marks the AI-written line ("Written by IBM watsonx from your rides", or "Claude" when Claude wrote it);
the Calendar banner does not mark it yet. `/api/insight` also accepts `kind: "today"`, which no screen calls yet.

### Anthropic Claude (optional second text backend)

Ask and the insight lines can also be answered by Claude (`claude-opus-5-5`, Anthropic SDK, effort `low`). Set
`ANTHROPIC_API_KEY` in `.env`; `AI_TEXT` sets the order the text backends are tried in:

| `AI_TEXT` | Ask / insights |
|---|---|
| `watsonx,claude` (default) | Granite answers; Claude only when watsonx fails (rate limit, outage), then the built-in rules |
| `claude,watsonx` | Claude first, Granite as the backup |
| `watsonx` | Granite only (Claude is never called) |

Claude gets exactly the same system prompt and facts as Granite, so grounding, safety and privacy below apply to both.
Label and charger scans always use the watsonx vision models. The response's `source` field (`"watsonx"`, `"claude"`
or `"rules"`) says which one answered. Server-side refusal fallback (`fallbacks: "default"`) is on: if Claude
declines a request, the API retries it on a fallback model in the same call.

### Grounding

- **Ask and insights** get the rider's data as plain-language facts (`facts()` in `server/lib/prompts.ts`), built from
  `buildContext()` in `src/lib/askClient.ts`: shift, today's plan, each pack's level, hours left, health, safety
  mark, replace-around month, overnight charges. Earlier versions passed raw fields and Granite confused hours
  of riding with deliveries; stating the facts in sentences fixed that. The system prompt says to trust these
  numbers over its own arithmetic and never invent numbers.
- **Insights** also get the app's own rule-based sentence and are told to stay consistent with it.
- **Stats and links** under an Ask answer (e.g. "when new 52 mi / now 38 mi", "Plan replacement") are computed
  by the server from the same data, not generated by the model.
- **Safety**: emergency words (smoke, fire, swelling, hissing, burning smell, also in Korean) never reach the
  model. Both the app (`isEmergency`) and the server return a fixed "Get out now / call 911" answer, so it works
  offline. The prompt forbids saying a damaged battery is safe and recommends certified packs.
- **Label scan**: "Do not guess values that are not visible. Use null instead." Missing fields are listed
  and the rider confirms or corrects every value (O4 "Is this right?") before anything is saved. Wh is derived
  as V × Ah when only two of the three are printed.

## IBM Granite TTM forecast (Python)

`forecast/service.py` runs **IBM Granite TTM** (TinyTimeMixer, `ibm-granite/granite-timeseries-ttm-r2`, Apache-2.0,
about 0.5 M parameters, runs on a laptop CPU) through IBM's `granite-tsfm` package.

- **Input, per battery: its range log.** One value a day: miles per full charge in mild weather, measured as GPS miles
  over the battery % the rider confirmed from the bike's display during a ride (`setLevel` in `src/state/store.tsx`;
  cold days are scaled back up with the same cold factor the app uses). Days without a reading are interpolated.
  Dates and numbers only, never locations.
- **Model choice:** the daily r2.1 variants `180-60-ft-l1-r2.1` (180 days of history → 60-day forecast) or, with
  90–179 days of history, `90-30-ft-r2.1`. Under 90 days the service answers `short-history` and the app keeps its
  rule-based estimate. Values are standard-scaled per series before inference, as the model card requires.
- **Output:** TTM's range forecast for the next 30–60 days (`forecast`, `nextRange`; stored with the pack), and a
  replacement month: when the trend of the measured history reaches 70% of the pack's range when new. The battery
  screen says "Forecast from 180 days of your rides with IBM Granite TTM" under the month; it does not print TTM's
  mild-weather miles next to the screen's own today's-weather miles, which would read like two different answers. That month feeds `replaceAround()`, so every screen
  (battery list and detail, Calendar, Compare, the report, and the facts Ask sees) uses the same month while the
  forecast is fresh (two weeks).
- **Why the month is not taken from TTM itself:** TTM is a short-horizon forecaster. On a slow decline (about 1% of
  range a month) its 60-day forecast stays nearly flat, and mixing it into the trend pushed battery B's month from
  April to November 2027. So TTM gives the near-term range and the measured trend gives the month.
- **Demo data:** the demo rider has simulated range logs since each pack was first used (B: 243 days, so the 180-day
  model; A: 117 days, the 90-day model; C: 54 days, too new, so rule-based). Results on real riders are not measured.

`npm run forecast` starts it on port 8790; the API calls it when `FORECAST_URL` is set.

### Privacy

The model (Granite or Claude) sees no GPS, addresses or names: `buildContext()` sends battery facts, shift times, temperature and
language only. Label photos are sent to watsonx for reading and are not stored by the server. The forecast
service gets a battery's range log (dates and miles per full charge) and nothing else.

## Live data (no demo values)

- **On a phone the app is the whole screen.** Any touch device, an installed home-screen app (PWA manifest) or the
  Capacitor shell gets a full-screen layout with safe areas; the phone's own status bar (time, battery, signal)
  shows above it. The mock status bar exists only in the desktop preview frame, and shows the real local time.
- **Ride distance**: measured by GPS while a ride runs (`src/lib/rideTracker.ts`, location allowed): fixes worse than
  50 m and impossible jumps are dropped, only the running total is kept, never the route. Without enough fixes it
  falls back to time × 7.4 mph, and the log entry says which (`milesFrom: "gps" | "estimate"`).
- **System notifications** ("full, unplug", "swap soon") go through a service worker (`public/sw.js`), which Android
  Chrome requires; tapping one opens the matching screen.
- **Weather**: `src/lib/weather.ts` reads the current temperature from [Open-Meteo](https://open-meteo.com) (no key)
  on launch, every 30 minutes and when the app returns to the foreground. It asks for the phone's position rounded
  to 0.1° (about 10 km) if location is allowed, otherwise the rider's borough (Me → profile), otherwise New York
  City. A "Cold day" notification is posted at ≤ 32°F. The temperature drives the cold factor in the energy model.
- **Map (H5)**: a live vector map centred on the phone's real position: [Mapbox GL JS](https://docs.mapbox.com/mapbox-gl-js/)
  with the Mapbox "Light" style when `VITE_MAPBOX_TOKEN` is set, otherwise [MapLibre GL](https://maplibre.org) with
  [OpenFreeMap](https://openfreemap.org) tiles (no key). The range the pack has left is drawn as a real circle on the map,
  so it stays to scale when the rider pans or zooms. The map library loads only when the map opens. The map provider
  sees which tiles are loaded (and Mapbox counts map loads); the position itself is not stored.
- **Profile**: name and borough are set by the rider (Me → tap the profile card).
- **Savings (C2)**: a new rider starts at $0 of a $500 goal; only "Load demo data" fills in the demo amounts.

### Fallbacks

| Feature | Without credentials, or when watsonx fails |
|---|---|
| Label / charger scan | `no-model` / `unreadable` → O3c Scan failed shows the actual reason → O3b type the values in |
| Ask | Next backend in `AI_TEXT` (Claude, if configured), then built-in rule answers from the same facts (`source: "rules"`); offline → question queued (A4) and sent later |
| Insights | Next backend in `AI_TEXT`; the app's rule-based sentence is shown until (and unless) a model answers |
| Forecast | No `FORECAST_URL`, service down, or under 90 days of range log → `{ ok: false }`; the rule-based replacement month stays |
| Recall | Not an AI call: U.S. CPSC recalls database (`saferproducts.gov`). If it doesn't answer, the app says "Couldn't check now", never a fake "none found". |

The server's `source` field (`"watsonx"`, `"claude"` or `"rules"`) tells the app which one answered.

### Setting this up fresh

- **Env vars**: `WATSONX_APIKEY` (or `WATSONX_API_KEY`), `WATSONX_PROJECT_ID`, `WATSONX_URL`
  (e.g. `https://us-south.ml.cloud.ibm.com`), `WATSONX_MODEL` (or `WATSONX_MODEL_ID`), optional
  `WATSONX_VISION_MODEL`; optional `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `AI_TEXT`; optional `VITE_MAPBOX_TOKEN` (a public `pk.` token,
  read at build time, so set it where the app is built; restrict it to your domains in the Mapbox account). `.env` is gitignored.
- **Project ID must be the UUID**, from the watsonx.ai project's *Manage → General* tab, not the project name.
- **Use `/ml/v1/text/chat`**, not `/ml/v1/text/generation` (deprecated; Granite 4 is chat-tuned). Images are
  sent as `image_url` content parts in the same chat call.
- **The vision model must support image chat in your project/region.** Free plans limit concurrent requests per
  model, so on HTTP 429 / 5xx the server waits, retries once, then tries
  `meta-llama/llama-4-maverick-17b-128e-instruct-fp8` and `mistralai/mistral-medium-2505`.
- To see which models your account has:
  ```bash
  curl -s "$WATSONX_URL/ml/v1/foundation_model_specs?version=2024-10-08&limit=200" \
    -H "Authorization: Bearer $TOKEN" | jq -r '.resources[].model_id'
  ```

## Native (Capacitor)

```bash
npx cap add ios        # or android (needs Xcode / Android Studio)
VITE_API_BASE=https://<deployed-api> npm run build
npx cap sync && npx cap open ios
```

## Production (single server)

`npm start` builds the app and serves it plus `/api` from the same Node server on `$PORT`.

## Demo scenes (`/demo`)

For recording the presentation: open `/demo` (locally or on the live site). Each button loads the right data and opens
the screen; the AI steps are live, the rider's history in scenes 2–3 is simulated.

| Scene | Button sets up | Opens |
|---|---|---|
| 1 · Register with one photo (watsonx vision) | Empty phone + demo mode: sample label photos to tap in the scan and charger steps (48 V UL 2849, 36 V UL 2271, 52 V with no safety mark) | Welcome |
| 2 · Today's plan (energy model) | Demo rider A/B/C; optionally pins the deck's 31°F morning so the plan reads "charge B at lunch, 7 of 10 h" on any day | Today |
| 3 · B is fading (Granite TTM, Granite) | Demo rider + real Granite TTM forecasts (waits for them) | Battery B |

`/demo/labels` shows fictional battery and charger labels large on a battery-case mockup (←/→ to switch, H hides
the hint): open it full screen on a laptop and scan it with the phone's camera in scene 1.
`/demo/card?t=Title&s=Subtitle` shows a full-screen title card (e.g. "4 weeks later · Simulated ride history").
Demo mode lasts for the browser tab; "Turn demo mode off" on `/demo` brings back live weather and hides the samples.

## Deployment (Vercel + Render)

- **App → Vercel** (`vercel.json`: every non-`/api` path serves `index.html`). Build-time env vars:
  `VITE_API_BASE` = the API's URL on Render, `VITE_MAPBOX_TOKEN` = the Mapbox public token.
- **API and forecast service → Render** (`render.yaml` Blueprint):
  - `ciclo-api`: Node 24, `node server/index.ts`. Env: `WATSONX_*`, optional `ANTHROPIC_API_KEY`,
    `ALLOWED_ORIGINS=https://ciclo-iota.vercel.app` (CORS for the app), `FORECAST_URL` = the forecast service's URL.
  - `ciclo-forecast`: Docker (`forecast/Dockerfile`, CPU-only PyTorch, model weights baked in). Uses about 350 MB of memory.
- Render's free plan sleeps after 15 minutes without traffic; the first request after that takes about a minute.

## Testing

- `npm test`: 252 unit tests (Node's built-in test runner), written with IBM Bob and extended by us:
  - the energy model (`src/lib/energy.test.ts`): pack-size scaling, health, cold factor, the 20% reserve, shift plans
    (no packs, all packs "watch", 0-hour shift, very cold day), time to full, replace-around month, weekly charge counts;
  - emergency detection (`server/lib/emergency.test.ts`): smoke, fire, sparks, swelling, burning smell and "very hot" in
    all 7 app languages, everyday words that must not trigger it (불량, 불편, "fired"), and that app and server agree.
  - privacy (`src/lib/askClient.test.ts`, `server/lib/prompts.test.ts`): starting from the full demo rider, what reaches a
    model has an exact, fixed set of fields and no name, borough, place, GPS, route, notes or model numbers, and the
    prompt always carries the safety rules (911, never call a damaged battery safe, UL 2849 / UL 2271).
- `npm run typecheck` and `npm run lint` (oxlint) pass with 0 warnings.
- After IBM Bob split the server into modules, the old and new servers were run side by side with AI keys off and
  returned identical responses on every route (Ask rule answers, emergency, insights, scans, errors, static files).

The UI flows were checked end to end in headless Chrome against the running app and live watsonx: empty phone → scan a
real battery label photo → confirm → charger photo → recall check → Today → set shift → ride → correct level →
end shift → AI "Tomorrow", plus a crawl that taps every button on every route, and a screen-by-screen
comparison with the Figma frames. Those scripts are not part of the repo.

## Honest limits

- **Forecasts:** hours, range and plans use the transparent energy model above. The replacement month uses Granite
  TTM's service when a pack has 90+ days of range log, otherwise the rule-based trend. TTM runs zero-shot (not
  fine-tuned on battery data), the demo's range logs are simulated, and accuracy on real riders has not been measured.
  Granite TSPulse (unusual drain) is still a next step.
- **Deployment:** the Vercel site serves only the app; the Node API and the Python forecast service run on Render
  (see Deployment). If they are asleep or down, the live site uses the built-in fallbacks.
- **Battery %** is estimated from time, pack size, health and temperature; Ciclo has no connection to the bike.
  The rider corrects it from the bike's display ("Bike shows a different %?").
- **In the browser**, GPS and alerts only run while the app is open. Counting with the screen locked needs the
  native shell with a background-location plugin. On iPhone, web notifications only work after "Add to Home Screen".
- Ciclo gives practical guidance, not a battery-safety guarantee.
- The CPSC recalls lookup works ("no recalls found" seen live); a "recall found" result has not been seen live.
- All rider data in the demo is fictional.

## AI tools used

How the work was split, stated plainly:

| Tool | Role | Where it shows |
|---|---|---|
| **Claude Code** and other AI coding assistants | Generated the first version of the code: screens from the Figma file, state, energy model, API server | Commit history up to the start of the Bob phase |
| **IBM Bob** | Refactoring, review and tests of the generated code (energy model, Ask API, privacy of what reaches watsonx.ai) | `docs/ibm-bob-usage.md` and the [session summary page](https://ciclo-iota.vercel.app/bob/ciclo-ibm-bob.html) (7 sessions, about 47 Bob coins): each session's task, what Bob found, what we kept; commits tagged `[Bob]` |
| **IBM watsonx.ai** | Runtime AI in the app: Granite for Ask and tips, vision models for label reading | "IBM watsonx.ai" above |
| **Anthropic Claude** (optional) | Runtime backup text backend for Ask and tips (`AI_TEXT`) | "Anthropic Claude" above |

Every AI-generated change was reviewed and tested by us before it was committed.
