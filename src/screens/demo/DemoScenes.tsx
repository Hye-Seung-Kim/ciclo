/**
 * /demo: one place to set up each presentation scene with the right data, then open the right screen.
 *   Scene 1  Register a battery with one photo   → empty phone, Welcome; sample labels in the scan step (demo mode)
 *   Scene 2  Today's plan                        → demo rider (simulated four weeks of rides), Today
 *   Scene 3  B is fading: plan its replacement   → demo rider + real Granite TTM forecasts, Battery B
 * Everything the AI does in these scenes is live (watsonx, Granite TTM); only the rider's history is simulated.
 */
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Screen, Toggle } from "../../ui";
import { useCiclo } from "../../state/hooks";
import { createSeed } from "../../state/seed";
import type { Battery } from "../../state/types";
import { milesPerFullCharge } from "../../lib/energy";
import { demoTempF, isDemoMode, setDemoMode, setDemoTemp } from "../../lib/demo";
import s from "./demo.module.css";

const base = () => (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

type Health = { backend?: string; vision?: string | null; forecast?: string | null };

async function ttm(b: Battery) {
  const newRange = milesPerFullCharge({ ...b, health: 100, drainingFaster: false }, 70);
  const res = await fetch(`${base()}/api/forecast`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ series: b.rangeLog, newRange }),
    signal: AbortSignal.timeout(120_000), // a sleeping free server can take about a minute to wake
  });
  return (await res.json()) as { ok: boolean; replaceAround?: string | null; model?: string; contextDays?: number; horizonDays?: number; healthNow?: number; nextRange?: number };
}

export default function DemoScenes() {
  const { actions } = useCiclo();
  const navigate = useNavigate();
  const [health, setHealth] = useState<Health | "down" | null>(null);
  // The forecast service sleeps on the free plan; wake it as soon as this page opens (about a minute).
  const [ttmReady, setTtmReady] = useState<"waking" | "ready" | "down">("waking");
  const requestTtm = () => {
    fetch(`${base()}/api/forecast/health`, { signal: AbortSignal.timeout(120_000) })
      .then((r) => r.json() as Promise<{ ok: boolean }>)
      .then((r) => setTtmReady(r.ok ? "ready" : "down"))
      .catch(() => setTtmReady("down"));
  };
  const wakeTtm = () => {
    setTtmReady("waking");
    requestTtm();
  };
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // The deck's scenario is a 31°F morning; pinned by default so scenes 2–3 tell the same story on a mild day.
  const [cold, setCold] = useState(() => demoTempF() != null || !isDemoMode());
  const loadRider = () => {
    setDemoMode(true);
    setDemoTemp(cold ? 31 : null);
    actions.resetDemo();
    if (cold) actions.setWeather(31, "demo");
    // Keep location on if this browser already allows it, so the riding map shows the real position.
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((p) => p.state === "granted" && actions.setPermissions({ location: true }))
      .catch(() => {});
  };

  useEffect(() => {
    // Also wakes the API if it is asleep.
    fetch(`${base()}/api/health`, { signal: AbortSignal.timeout(120_000) })
      .then((r) => r.json() as Promise<Health>)
      .then(setHealth)
      .catch(() => setHealth("down"));
    requestTtm();
  }, []);

  const scene1 = () => {
    setDemoMode(true);
    actions.startOver();
    navigate("/welcome");
  };
  const scene2 = () => {
    loadRider();
    navigate("/today");
  };
  const scene3 = async () => {
    loadRider();
    setBusy("Getting the Granite TTM forecasts…");
    setNote(null);
    // Same packs and range logs resetDemo() just loaded (the seed is deterministic for the day).
    const packs = createSeed().batteries.filter((b) => (b.rangeLog?.length ?? 0) > 0 && b.status !== "retired");
    const results = await Promise.allSettled(packs.map((b) => ttm(b)));
    let got = 0;
    results.forEach((r, i) => {
      if (r.status === "fulfilled" && r.value.ok && r.value.model) {
        got++;
        const v = r.value;
        actions.setForecast(packs[i].id, {
          replaceAround: v.replaceAround ?? null, at: new Date().toISOString(), model: v.model!, days: v.contextDays ?? 0,
          horizonDays: v.horizonDays, healthNow: v.healthNow, nextRange: v.nextRange,
        });
      }
    });
    setBusy(null);
    if (!got) {
      setNote("The forecast service didn't answer, so Battery B shows the rule-based month. Try again in a minute.");
      return;
    }
    navigate("/batteries/B");
  };

  const ok = health && health !== "down";
  return (
    <Screen tabBar={false} contentClassName={s.content}>
      <header className={s.head}>
        <p className={s.eyebrow}>DEMO</p>
        <h1 className="t-large">Demo scenes</h1>
        <p className="t-sub">Each button loads the right data and opens the screen. The AI is live; the rider's history in scenes 2–3 is simulated.</p>
        <p className={s.status} role="status">
          {health === null
            ? "Checking the server…"
            : health === "down"
              ? "Server not reachable: AI steps will use the built-in fallbacks."
              : `Server ready · ${health.backend?.split(" → ")[0] ?? "rules"}${health.vision ? " · vision" : ""}`}
          <br />
          {ttmReady === "ready" ? "Granite TTM ready ✓" : ttmReady === "waking" ? "Granite TTM waking up (up to about a minute)…" : "Granite TTM not answering. "}
          {ttmReady === "down" && (
            <button type="button" className={s.inlineLink} onClick={wakeTtm}>
              Try again
            </button>
          )}
        </p>
      </header>

      <section className={s.scene}>
        <p className={s.num}>SCENE 1 <span className={s.tag}>watsonx vision</span></p>
        <h2 className={s.title}>Register a battery with one photo</h2>
        <p className="t-sub">Empty phone → Welcome → scan. In the scan and charger steps, tap a sample label (48 V UL 2849 → A, 36 V UL 2271 → B, 52 V no mark → C shows the safety warning).</p>
        <Button onClick={scene1}>Start scene 1</Button>
      </section>

      <section className={s.scene}>
        <p className={s.num}>SCENE 2 <span className={s.tag}>Energy model · weather</span></p>
        <h2 className={s.title}>Today's plan: charge B at lunch</h2>
        <p className="t-sub">Demo rider with batteries A, B, C and four weeks of simulated rides → Today. Then Start ride → Map.</p>
        <label className={s.toggleRow}>
          <span>
            Cold morning, 31°F (as in the deck)
            <span className={s.toggleSub}>{cold ? "Pinned for scenes 2–3: range down about 20%, B charged at lunch" : "Live weather where you are"}</span>
          </span>
          <Toggle on={cold} onChange={setCold} label="Pin a 31°F morning" />
        </label>
        <Button onClick={scene2}>Start scene 2</Button>
      </section>

      <section className={s.scene}>
        <p className={s.num}>SCENE 3 <span className={s.tag}>Granite TTM · Granite</span></p>
        <h2 className={s.title}>B is fading: plan its replacement</h2>
        <p className="t-sub">Demo rider + real Granite TTM forecasts → Battery B. Then tap the orb (or Ask) → "Why is B dying faster?"</p>
        <Button onClick={scene3} disabled={!!busy || !ok || ttmReady !== "ready"}>
          {busy ?? (ttmReady === "waking" ? "Waiting for Granite TTM…" : "Start scene 3")}
        </Button>
        {note && <p className={s.note} role="status">{note}</p>}
      </section>

      <section className={s.extras}>
        <p className={s.num}>EXTRAS</p>
        <Link to="/demo/labels" className={s.link}>Labels to scan with a real camera (open on a laptop, full screen)</Link>
        <Link to="/demo/card?t=4%20weeks%20later&s=Simulated%20ride%20history" className={s.link}>Transition card: "4 weeks later"</Link>
        <Link to="/demo/lock" className={s.link}>Lock screen: alerts (design)</Link>
        <Link to="/demo/lock-charging" className={s.link}>Lock screen: charging (design)</Link>
        <button type="button" className={s.link} onClick={() => { setDemoMode(false); setDemoTemp(null); setNote("Demo mode off: sample labels hidden, live weather back."); }}>Turn demo mode off</button>
      </section>
    </Screen>
  );
}

/** Full-screen title card for the video: /demo/card?t=Title&s=Subtitle (tap to go back). */
export function DemoCard() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  return (
    <button type="button" className={s.card} onClick={() => navigate(-1)} aria-label="Back">
      <img src="/icons/ciclo-orb.svg" width={56} height={56} alt="" />
      <span className={s.cardTitle}>{params.get("t") ?? "Ciclo"}</span>
      {params.get("s") && <span className={s.cardSub}>{params.get("s")}</span>}
    </button>
  );
}
