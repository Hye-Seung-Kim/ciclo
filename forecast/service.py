"""
Ciclo forecast service: IBM Granite TTM (TinyTimeMixer, r2.1 daily models) on each battery's range log.

Input, per battery: one value a day of "miles per full charge at mild temperature", measured from GPS rides on the
phone (no locations, only dates and numbers). Output:
  - forecast / nextRange: Granite TTM's forecast of the next 60 days (30 with a shorter history);
  - replaceAround: the month the trend of the measured history reaches 70% of the pack's range when new.
TTM is a short-horizon forecaster: on a slow decline its 60-day forecast is nearly flat, so it is not used to
extrapolate months ahead. The replacement month comes from the measured trend only.

    POST /forecast  {"series": [{"d": "2026-06-01", "mi": 24.1}, ...], "newRange": 31.5}
    GET  /health

Run:  forecast/.venv/bin/python forecast/service.py      (port 8790, or $PORT / $FORECAST_PORT)
Container: forecast/Dockerfile (CPU-only PyTorch, model weights baked into the image).
The Node API calls it when FORECAST_URL is set; without it the app keeps its rule-based estimate.
"""

from __future__ import annotations

import json
import logging
import os
import threading
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import pandas as pd
import torch
from tsfm_public.toolkit.get_model import get_model
from tsfm_public.toolkit.time_series_preprocessor import DEFAULT_FREQUENCY_MAPPING

MODEL_PATH = "ibm-granite/granite-timeseries-ttm-r2"
# Daily TTM r2.1 variants: (days of history in, days forecast out). The longest one the history allows is used.
VARIANTS = [(180, 60), (90, 30)]
MIN_DAYS = VARIANTS[-1][0]
REPLACE_AT = 0.70  # replace when range falls to 70% of new
TREND_DAYS = 180  # measured history used for the replacement trend
MAX_BODY = 200_000

logging.basicConfig(level=logging.WARNING)
log = logging.getLogger("forecast")
torch.set_num_threads(max(1, min(4, os.cpu_count() or 1)))

_models: dict[int, torch.nn.Module] = {}
_names: dict[int, str] = {}
_lock = threading.Lock()


def model_for(context: int, horizon: int):
    """Load a TTM variant once (thread-safe) and keep it in memory."""
    with _lock:
        if context not in _models:
            name = get_model(MODEL_PATH, context_length=context, prediction_length=horizon, freq="D", return_model_key=True)
            m = get_model(MODEL_PATH, context_length=context, prediction_length=horizon, freq="D")
            m.eval()
            _models[context], _names[context] = m, f"{MODEL_PATH}@{name}"
        return _models[context], _names[context]


def daily_series(points: list[dict]) -> pd.Series:
    """One value per calendar day: same-day values averaged, days without rides filled by time interpolation."""
    df = pd.DataFrame(points)
    if df.empty or not {"d", "mi"} <= set(df.columns):
        raise ValueError("series must be a list of {d, mi}")
    df["d"] = pd.to_datetime(df["d"], errors="coerce")
    df["mi"] = pd.to_numeric(df["mi"], errors="coerce")
    df = df.dropna()
    df = df[(df["mi"] > 0) & (df["mi"] < 500)]
    s = df.groupby("d")["mi"].mean().sort_index()
    if s.empty:
        raise ValueError("no valid values")
    s = s.asfreq("D").interpolate(method="time").ffill().bfill()
    return s


def forecast(points: list[dict], new_range: float) -> dict:
    s = daily_series(points)
    days = len(s)
    variant = next(((c, h) for c, h in VARIANTS if days >= c), None)
    if variant is None:
        return {"ok": False, "reason": "short-history", "days": days, "needDays": MIN_DAYS}
    context, horizon = variant
    model, name = model_for(context, horizon)

    hist = s.to_numpy(dtype=np.float64)
    window = hist[-context:]
    # TTM expects each channel standard-scaled by the caller.
    mu, sd = float(window.mean()), float(window.std()) or 1.0
    x = torch.tensor(((window - mu) / sd)[None, :, None], dtype=torch.float32)
    with torch.no_grad():
        out = model(past_values=x, freq_token=torch.tensor([DEFAULT_FREQUENCY_MAPPING["D"]]))
    pred = out.prediction_outputs[0, :, 0].numpy().astype(np.float64) * sd + mu

    last_day = s.index[-1].date()
    # Replacement month: linear trend of the measured history, extended to the 70% line.
    trend = hist[-TREND_DAYS:]
    t = np.arange(len(trend), dtype=np.float64)
    slope, intercept = np.polyfit(t, trend, 1)
    now_value = float(np.median(hist[-14:]))
    target = REPLACE_AT * new_range if new_range > 0 else None
    replace_around = None
    if target is not None:
        if now_value <= target:
            replace_around = last_day.strftime("%Y-%m")
        elif slope < -1e-6:
            # Day index (on the trend line) where it reaches the target, counted from the last measured day.
            t_hit = (target - intercept) / slope
            days_ahead = max(0, int(round(t_hit - (len(trend) - 1))))
            if days_ahead <= 3650:
                replace_around = (last_day + timedelta(days=days_ahead)).strftime("%Y-%m")

    return {
        "ok": True,
        "model": name,
        "contextDays": context,
        "horizonDays": horizon,
        "lastDay": last_day.isoformat(),
        "forecast": [round(float(v), 2) for v in pred],
        "nextRange": round(float(pred.mean()), 1),
        "rangeNow": round(now_value, 2),
        "healthNow": round(100 * now_value / new_range) if new_range > 0 else None,
        "trendPerMonth": round(float(slope) * 30.44, 3),
        "replaceAround": replace_around,
        "method": f"Granite TTM forecasts range for the next {horizon} days from the last {context} days. The replacement "
        f"month extends the trend of the last {min(TREND_DAYS, days)} measured days to {int(REPLACE_AT * 100)}% of the range when new.",
    }


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, data: dict) -> None:
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/health":
            return self._send(200, {"ok": True, "model": MODEL_PATH, "variants": [f"{c}-{h}" for c, h in VARIANTS], "loaded": list(_names.values())})
        self._send(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        if self.path != "/forecast":
            return self._send(404, {"error": "not found"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if n > MAX_BODY:
                return self._send(413, {"error": "too large"})
            body = json.loads(self.rfile.read(n) or b"{}")
            series = body.get("series")
            if not isinstance(series, list):
                return self._send(400, {"error": "series must be a list"})
            new_range = float(body.get("newRange") or 0)
            return self._send(200, forecast(series[-2000:], new_range))
        except (ValueError, json.JSONDecodeError) as e:
            return self._send(400, {"error": str(e)})
        except Exception as e:  # model or runtime failure: the app falls back to its own estimate
            log.exception("forecast failed")
            return self._send(500, {"error": type(e).__name__})

    def log_message(self, fmt: str, *args) -> None:  # quieter access log
        log.info(fmt, *args)


def main() -> None:
    port = int(os.environ.get("PORT") or os.environ.get("FORECAST_PORT") or "8790")
    host = os.environ.get("FORECAST_HOST", "127.0.0.1")  # 0.0.0.0 in the container (Dockerfile)
    for c, h in VARIANTS:  # load both variants up front so the first request is fast
        model_for(c, h)
    print(f"Ciclo forecast service (Granite TTM) on http://{host}:{port}  models: {', '.join(_names.values())}", flush=True)
    ThreadingHTTPServer((host, port), Handler).serve_forever()


if __name__ == "__main__":
    main()
