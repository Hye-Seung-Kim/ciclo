# Ciclo

Battery management for e-bike delivery riders who own their batteries. Ciclo turns what the phone already knows (shift hours, riding time, weather) and what the rider tells it (battery label, charges) into work-sized answers: *how many hours do my batteries cover today, when should I charge or swap, and when is it time to replace a pack?*

Built for the IBM challenge. Fleet tools exist for companies; Ciclo is "fleet intelligence for people without a fleet".

## Run it

```bash
npm install
npm run api      # Ask Ciclo API on :8787 (IBM watsonx.ai; built-in answers until .env is set)
npm run dev      # app on http://localhost:5180 (proxies /api to :8787)
```

On a desktop the app is shown in a phone frame; on a phone (or in the native shell) it fills the screen.
First launch starts empty: scan your own battery labels in onboarding and Ciclo manages those batteries.
"Explore with demo data" (Welcome) or Me → "Load demo data" loads a demo rider (Ana, Brooklyn, batteries A/B/C, four weeks of history) for presenting; Me → "Start over" wipes the phone back to first launch.

### IBM watsonx.ai

Copy `.env.example` to `.env` and set `WATSONX_APIKEY`, `WATSONX_PROJECT_ID`, `WATSONX_URL`, `WATSONX_MODEL` (a Granite chat model available in your project/region). `GET /api/health` shows which backend is active.

### Native (Capacitor)

```bash
npx cap add ios        # or android (needs Xcode / Android Studio)
VITE_API_BASE=https://<deployed-api> npm run build
npx cap sync && npx cap open ios
```

### Production (single server)

`npm start` builds the app and serves it plus `/api` from `server/index.ts` on `$PORT`.

## How it works

| Layer | What | Where |
|---|---|---|
| UI | React + Vite screens implemented from the Figma file (Onboarding, Today, Batteries, Calendar, Ask, Me) | `src/screens/*` |
| State | Rider data on the device only (localStorage). Rides and locations are never sent anywhere. | `src/state/` |
| Energy model | Transparent baseline: usable charge × full-pack hours (health × cold factor × drain trend), 20% reserve. Plans the shift, ride countdown, charge times, replace-around month. | `src/lib/energy.ts` |
| Label scan | Camera photo → quick on-device quality check (dark / glare / blur) → IBM watsonx.ai vision model returns capacity, voltage, Wh, date made, safety mark, model. Photos are not stored. | `server/index.ts` (`/api/scan`), `src/lib/scanClient.ts` |
| Ask Ciclo | IBM watsonx.ai chat (Granite) with a compact, location-free summary of the rider's batteries as context; safety words are handled on the device first (Get out / call 911) and work offline. | `server/index.ts`, `src/lib/askClient.ts` |
| Hybrid app | Capacitor shell for iOS/Android around the same build | `capacitor.config.ts` |

### Honest limits (demo)

- Battery labels are read from the photo by a watsonx.ai vision model (`/api/scan`); the rider confirms or corrects every value before it is saved.
- Forecasts use the baseline model above, tuned to the demo data. A model trained on real ride logs (for example IBM Granite TTM time-series forecasting) is the next step, not part of this build.
- Ciclo gives practical guidance, not a battery-safety guarantee.
- All rider data in the demo is fictional.

## Usage flow

See `docs/FLOW.md` for the real usage order (first launch → add batteries → learning week → daily shifts → replacement) and where AI is used.

## AI tools used

See `docs/ibm-bob-usage.md`.
