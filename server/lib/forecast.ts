/**
 * POST /api/forecast → the Python Granite TTM service (forecast/service.py) at FORECAST_URL.
 * The app sends one battery's range log (dates and miles per full charge only, no locations).
 * Without the service, or with too little history, it answers { ok: false } and the app keeps its rule-based estimate.
 */

type Point = { d: string; mi: number };

/** A sleeping free-plan forecast service (Docker + PyTorch) takes about a minute to wake. */
const FORECAST_TIMEOUT_MS = 90_000;

/** GET /api/forecast/health: wakes the forecast service and says whether it answers. */
export async function forecastHealth(url: string | null) {
  if (!url) return { ok: false, reason: "no-service" };
  try {
    const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(FORECAST_TIMEOUT_MS) });
    return res.ok ? { ok: true } : { ok: false, reason: `status ${res.status}` };
  } catch (e) {
    return { ok: false, reason: (e as Error).name === "TimeoutError" ? "timeout" : "unavailable" };
  }
}

export async function handleForecast(url: string | null, body: { series?: unknown; newRange?: unknown }) {
  if (!Array.isArray(body.series)) throw Object.assign(new Error("series required"), { status: 400 });
  if (!url) return { ok: false, reason: "no-service" };
  const series = (body.series as Point[])
    .filter((p) => p && typeof p.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.d) && Number.isFinite(p.mi))
    .slice(-2000)
    .map((p) => ({ d: p.d, mi: p.mi }));
  try {
    const res = await fetch(`${url}/forecast`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ series, newRange: Number(body.newRange) || 0 }),
      signal: AbortSignal.timeout(FORECAST_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`forecast service ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn("[forecast]", (e as Error).message);
    return { ok: false, reason: "unavailable" };
  }
}
