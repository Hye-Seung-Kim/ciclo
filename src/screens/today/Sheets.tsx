/** Today sheets, each rendered over the real Today screen: H4 charge, H7 shift, H8 swap, H9 bump, H11 location off, H13 cold. */
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { BatteryBadge, Button, Icon, Segmented, Sheet, TextButton } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo, useNow } from "../../state/hooks";
import { fmtHours, hoursLeft, minutesToFull, planShift, shiftHours, usable } from "../../lib/energy";
import { fmtTime } from "../../lib/format";
import type { Place } from "../../state/types";
import { TodayView } from "./Today";
import { MapView } from "./MapScreen";
import { liveBatteries, livePlan, nextPack, rangeDropPct } from "./todayLib";
import s from "./today.module.css";

function useClose(to = "/today") {
  const navigate = useNavigate();
  return () => navigate(to, { replace: true });
}

function Over({ children, behind = <TodayView /> }: { children: ReactNode; behind?: ReactNode }) {
  return (
    <>
      {behind}
      {children}
    </>
  );
}

// ---------- H4 · Start charging ----------

export function ChargeSheet() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const close = useClose();
  const [params] = useSearchParams();
  const now = useNow(5_000);
  const packs = liveBatteries(state, now).filter(usable);
  const plan = livePlan(state, now);
  const session = state.session;
  const charging = session.kind === "charging" ? session.batteryId : undefined;
  const fallback = params.get("battery") ?? plan.focusId ?? [...packs].sort((a, b) => a.level - b.level)[0]?.id;
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const id = picked ?? fallback;
  const [place, setPlace] = useState<Place>(session.kind === "charging" ? session.place : "home");
  const b = packs.find((x) => x.id === id);
  const fullBy = b ? now + (minutesToFull(b.level) * 60_000) / Math.max(1, state.settings.demoSpeed) : now;

  const start = () => {
    if (!b) return;
    actions.startCharging(b.id, place);
    navigate("/today", { replace: true });
  };

  return (
    <Over>
      <Sheet label="Start charging" onClose={close} className={s.root}>
        <h2 className="t-large">Start charging</h2>
        <p className="t-sub">Which battery?</p>
        <div className={s.choiceRow} role="radiogroup" aria-label="Which battery?">
          {packs.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={x.id === id} className={cx(s.choice, x.id === id && s.choiceOn)} onClick={() => setPicked(x.id)}>
              <BatteryBadge letter={x.id} />
              {Math.round(x.level)}%
            </button>
          ))}
        </div>
        <p className="t-sub">Where?</p>
        <Segmented
          label="Where?"
          value={place}
          onChange={setPlace}
          options={[
            { value: "home", label: "Home" },
            { value: "work", label: "Work" },
            { value: "other", label: "Other" },
          ]}
        />
        <div className={s.soft}>
          <Icon name="spark-brand" size={16} />
          <span>{b && b.level >= 100 ? `${b.id} is already full` : `Full by about ${fmtTime(fullBy)}`}</span>
        </div>
        <Button onClick={start} disabled={!b || b.level >= 100}>
          {charging === id ? `Keep charging ${id}` : `Start charging ${id ?? ""}`}
        </Button>
        <TextButton onClick={() => navigate("/today/swap", { replace: true })}>Swap a battery instead</TextButton>
      </Sheet>
    </Over>
  );
}

// ---------- H7 · Edit shift ----------

export function ShiftSheet() {
  const { state, actions } = useCiclo();
  const close = useClose();
  const [start, setStart] = useState(state.shift.start);
  const [end, setEnd] = useState(state.shift.end);
  const now = useNow(60_000);
  const valid = shiftHours({ start, end }) > 0;
  const preview = planShift({ ...state, shift: { start, end } });
  const weekday = new Date(now).toLocaleDateString("en-US", { weekday: "long" });
  const usual = start === state.shift.start && end === state.shift.end;

  const save = () => {
    if (!valid) return;
    actions.setShift({ start, end });
    close();
  };

  return (
    <Over>
      <Sheet label="Today's shift" onClose={close} className={cx(s.root, s.sheetCenter)}>
        <div className={s.iconTile}>
          <img src="/icons/today-clock-lg.svg" width={31.68} height={31.68} alt="" />
        </div>
        <h2 className={cx("t-large", s.sheetTitle)}>Today's shift</h2>
        <div className={s.times}>
          <label className={s.time}>
            <span className="t-sub">Start</span>
            <input type="time" className={s.timeInput} value={start} onChange={(e) => setStart(e.target.value)} required />
          </label>
          <label className={s.time}>
            <span className="t-sub">End</span>
            <input type="time" className={s.timeInput} value={end} onChange={(e) => setEnd(e.target.value)} required />
          </label>
        </div>
        {valid ? (
          <p className={s.hint} aria-live="polite">
            <Icon name="spark-brand" size={16} />
            {usual ? `Your usual ${weekday}` : `${fmtHours(preview.covered)} of ${preview.shiftHours}h covered`}
          </p>
        ) : (
          <p className={s.error} role="alert">
            End needs to be after start.
          </p>
        )}
        <Button onClick={save} disabled={!valid}>
          Update plan
        </Button>
      </Sheet>
    </Over>
  );
}

// ---------- H8 · Swap battery ----------

export function SwapSheet() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const close = useClose();
  const now = useNow(5_000);
  const temp = state.weather.tempF;
  const live = liveBatteries(state, now);
  const plan = livePlan(state, now);
  const session = state.session;
  const outId = session.kind === "riding" ? session.batteryId : (plan.items[plan.items.length - 1]?.battery.id ?? "");
  const out = live.find((b) => b.id === outId);
  const candidates = live.filter((b) => usable(b) && b.id !== outId).sort((a, b) => hoursLeft(b, temp) - hoursLeft(a, temp));
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const inPack = candidates.find((b) => b.id === picked) ?? nextPack(state, outId, now) ?? candidates[0];

  const cycle = () => {
    if (candidates.length < 2 || !inPack) return;
    const i = candidates.findIndex((b) => b.id === inPack.id);
    setPicked(candidates[(i + 1) % candidates.length].id);
  };

  const swap = () => {
    if (!inPack) return;
    if (session.kind === "riding") actions.swapTo(inPack.id);
    else actions.startRide(inPack.id);
    navigate("/today", { replace: true });
  };

  return (
    <Over>
      <Sheet label="Swap battery" onClose={close} className={cx(s.root, s.sheetCenter)}>
        <h2 className={cx("t-large", s.sheetTitle)}>Swap battery</h2>
        <div className={s.swapRow}>
          {out && (
            <div className={s.swapCard}>
              <BatteryBadge letter={out.id} />
              <span className="t-large">{fmtHours(hoursLeft(out, temp))}</span>
              <span className="t-sub">Out · {Math.round(out.level)}%</span>
            </div>
          )}
          <img src="/icons/today-arrow.svg" width={24} height={24} alt="" />
          {inPack ? (
            <button
              type="button"
              className={cx(s.swapCard, s.swapIn)}
              onClick={cycle}
              disabled={candidates.length < 2}
              aria-label={`Swap in battery ${inPack.id}, ${Math.round(inPack.level)}%.${candidates.length > 1 ? " Tap to choose another battery." : ""}`}
            >
              <BatteryBadge letter={inPack.id} />
              <span className="t-large">{fmtHours(hoursLeft(inPack, temp))}</span>
              <span className="t-sub">In · {Math.round(inPack.level)}%</span>
            </button>
          ) : (
            <div className={s.swapCard}>
              <span className="t-sub">No other battery</span>
            </div>
          )}
        </div>
        <Button onClick={swap} disabled={!inPack}>
          Swap to {inPack?.id ?? ""}
        </Button>
        {out && <TextButton onClick={() => navigate(`/today/charge?battery=${out.id}`, { replace: true })}>Charge {out.id} instead</TextButton>}
      </Sheet>
    </Over>
  );
}

// ---------- H9 · Log a bump ----------

type Severity = "small" | "hard" | "fall";

export function BumpSheet() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const close = useClose();
  const [params] = useSearchParams();
  const session = state.session;
  const plan = planShift(state);
  const id = params.get("battery") ?? (session.kind !== "idle" ? session.batteryId : plan.items[0]?.battery.id) ?? "";
  const [severity, setSeverity] = useState<Severity>("small");
  const serious = severity !== "small";

  const save = () => {
    if (!id) return;
    actions.logBump(id, severity);
    navigate(serious ? `/batteries/${id}/safety-check` : "/today", { replace: true });
  };

  return (
    <Over>
      <Sheet label="Log a bump" onClose={close} className={cx(s.root, s.sheetCenter)}>
        <div className={s.iconTile}>
          <img src="/icons/today-pulse-lg.svg" width={31.68} height={31.68} alt="" />
        </div>
        <h2 className={cx("t-large", s.sheetTitle)}>Log a bump</h2>
        <p className={s.infoRow} style={{ width: "auto" }}>
          <BatteryBadge letter={id} />
          <span className="t-sub-m c-secondary">Battery {id}</span>
        </p>
        <Segmented
          label="How bad?"
          value={severity}
          onChange={setSeverity}
          options={[
            { value: "small", label: "Small bump" },
            { value: "hard", label: "Hard hit" },
            { value: "fall", label: "It fell" },
          ]}
        />
        {serious && (
          <Link to={`/batteries/${id}/safety-check`} replace className={cx(s.hint, s.hintLink)} aria-live="polite">
            <Icon name="spark-brand" size={16} />
            We'll ask a 20 second safety check
          </Link>
        )}
        <Button onClick={save} disabled={!id}>
          Save
        </Button>
      </Sheet>
    </Over>
  );
}

// ---------- H13 · Cold weather tips ----------

export function ColdSheet() {
  const { state } = useCiclo();
  const close = useClose();
  const t = state.weather.tempF;
  const drop = rangeDropPct(t);
  const tips = [
    { icon: "today-home-20", text: "Charge indoors at room temperature" },
    { icon: "today-clock-20", text: "Warm a cold battery before charging" },
    { icon: "today-bag", text: "Keep the spare warm in your bag" },
  ];
  return (
    <Over>
      <Sheet label="Cold weather tips" onClose={close} className={cx(s.root, s.sheetNoClose)}>
        <div className={s.coldHead}>
          <div className={cx(s.iconTile, s.iconTile48)}>
            <img src="/icons/today-snow-lg.svg" width={22.08} height={22.08} alt="" />
          </div>
          <div>
            <h2 className="t-large" style={{ fontSize: 24, letterSpacing: "-0.48px" }}>
              {t}°F today
            </h2>
            <p className="t-sub">{drop > 0 ? `Expect about ${drop}% less range` : "Range as usual"}</p>
          </div>
        </div>
        <ul className={s.tips} style={{ listStyle: "none", margin: 0 }}>
          {tips.map((tip, i) => (
            <li key={tip.icon}>
              {i > 0 && <div className={s.tipLine} />}
              <div className={s.tip}>
                <img src={`/icons/${tip.icon}.svg`} width={20} height={20} alt="" />
                {tip.text}
              </div>
            </li>
          ))}
        </ul>
        <Button onClick={close}>Got it</Button>
      </Sheet>
    </Over>
  );
}

// ---------- H11 · Location off ----------

export function LocationOffSheet() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const close = useClose("/today");
  const now = useNow(60_000);
  const weekday = new Date(now).toLocaleDateString("en-US", { weekday: "long" });
  const dow = new Date(now).getDay();
  // Usual distance on this weekday, from the ride log.
  const byDay = new Map<string, number>();
  for (const e of state.log) {
    if (e.type !== "ride" || new Date(e.at).getDay() !== dow) continue;
    const k = new Date(e.at).toDateString();
    byDay.set(k, (byDay.get(k) ?? 0) + (e.miles ?? 0));
  }
  const usual = byDay.size ? Math.round([...byDay.values()].reduce((a, b) => a + b, 0) / byDay.size) : 0;
  const today = new Date(now).toDateString();
  const todayRides = state.log.filter((e) => e.type === "ride" && new Date(e.at).toDateString() === today);
  const sofar = Math.round(todayRides.reduce((a, e) => a + (e.miles ?? 0), 0) * 10) / 10;
  const [unit, setUnit] = useState<"mi" | "km">(state.settings.units);
  const [value, setValue] = useState(() => String(unit === "km" ? Math.round(sofar * 16.09) / 10 : sofar || ""));
  const [error, setError] = useState("");

  const asMiles = () => {
    const n = parseFloat(value);
    if (!isFinite(n) || n < 0) return undefined;
    return unit === "km" ? n / 1.609 : n;
  };

  const save = () => {
    const mi = asMiles();
    if (mi == null) return setError("Enter a distance.");
    const extra = Math.round((mi - sofar) * 10) / 10;
    if (extra > 0) {
      const minutes = Math.round((extra / 7.4) * 60);
      actions.patchState({ log: [...state.log, { id: `manual-${Date.now().toString(36)}`, at: new Date().toISOString(), type: "ride", miles: extra, minutes, note: "Entered by hand" }] });
    }
    navigate("/today", { replace: true });
  };

  const turnOn = () => {
    setError("");
    if (!("geolocation" in navigator)) return setError("Location isn't available on this device.");
    navigator.geolocation.getCurrentPosition(
      () => {
        // Only the permission is kept. Coordinates are never stored.
        actions.setPermissions({ location: true });
        navigate("/today/map", { replace: true });
      },
      () => setError("Location is still off. You can turn it on in Settings."),
      { maximumAge: 60_000, timeout: 10_000 },
    );
  };

  const switchUnit = (u: "mi" | "km") => {
    if (u === unit) return;
    const n = parseFloat(value);
    if (isFinite(n)) setValue(String(Math.round((u === "km" ? n * 1.609 : n / 1.609) * 10) / 10));
    setUnit(u);
  };

  return (
    <Over behind={<MapView />}>
      <Sheet label="Location is off" onClose={close} className={cx(s.root, s.sheetCenter)}>
        <div className={cx(s.iconTile, s.iconTile56)}>
          <img src="/icons/today-location-off.svg" width={26} height={26} alt="" />
        </div>
        <h2 className={cx("t-large", s.sheetTitle)}>Location is off</h2>
        <p className="t-body c-secondary" style={{ lineHeight: 1.45 }}>
          Add today's miles to keep estimates right.
        </p>
        <div className={s.milesRow}>
          <input
            className={s.milesInput}
            inputMode="decimal"
            aria-label={`Distance today in ${unit}`}
            value={value}
            placeholder="0"
            onChange={(e) => {
              setError("");
              setValue(e.target.value.replace(/[^\d.]/g, ""));
            }}
          />
          <div className={s.unit} role="radiogroup" aria-label="Unit">
            {(["mi", "km"] as const).map((u) => (
              <button key={u} type="button" role="radio" aria-checked={u === unit} className={cx(u === unit && s.unitOn)} onClick={() => switchUnit(u)}>
                {u}
              </button>
            ))}
          </div>
        </div>
        {error ? (
          <p className={s.error} role="alert">
            {error}
          </p>
        ) : (
          usual > 0 && (
            <p className={s.hint}>
              <Icon name="spark-brand" size={16} />
              Your usual {weekday} is about {unit === "km" ? Math.round(usual * 1.609) : usual} {unit}
            </p>
          )
        )}
        <Button onClick={save}>Save distance</Button>
        <TextButton onClick={turnOn}>Turn on location</TextButton>
      </Sheet>
    </Over>
  );
}
