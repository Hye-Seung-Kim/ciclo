# Data in Ciclo: what is real and what is simulated

## Real, live data
| What | Where it comes from |
|---|---|
| Battery and charger labels | A photo the rider takes, read by a watsonx.ai vision model; the rider confirms every value |
| Battery level corrections | The rider, from the bike's display ("Bike shows a different %?") |
| Ride distance | The phone's GPS while a ride runs (running total only, never the route) |
| Temperature | [Open-Meteo](https://open-meteo.com), at the phone's position rounded to about 10 km, else the rider's borough |
| Map | Mapbox (or OpenFreeMap without a token), centred on the phone's position, which is not stored |
| Recalls | U.S. CPSC recalls database, by maker and model from the label |
| Answers and tips | IBM Granite on watsonx.ai, from the rider's own battery facts |
| Replacement forecast | IBM Granite TTM on the pack's own range log, once it has 90+ days |

Everything the rider enters stays on the phone (`localStorage`, key `ciclo:v2`). There is no database and no account.

## Simulated (demo only)
| What | Details |
|---|---|
| Demo rider "Ana" | Welcome → "Explore with demo data", Me → "Load demo data", or `/demo`. Fictional: batteries A, B, C (health 91 / 74 / 96%), four weeks of rides and charges (`src/state/seed.ts`) |
| Range logs | Daily miles per full charge since each pack was first used (B 243 days, A 117, C 54), generated from the pack's health trend with ±4% noise (`demoRangeLog` in `src/state/seed.ts`). Real riders build theirs from GPS rides with a confirmed % |
| 31°F morning | `/demo` can pin the temperature to the deck's scenario so scenes 2–3 read the same on any day; off by default elsewhere |
| Sample labels | `public/demo/labels/` and `/demo/labels`: fictional brands (VOLTRIDE, CITYVOLT, RAPIDO POWER) generated for testing, not real products |
| Lock screens | `/demo/lock`, `/demo/lock-charging`: the Figma lock-screen designs as screens (web apps can't show live lock-screen cards) |

## Not measured yet
Accuracy on real riders: the energy model is tuned to the demo data, and Granite TTM runs zero-shot on simulated
range logs. A field test with delivery workers is the next step.
