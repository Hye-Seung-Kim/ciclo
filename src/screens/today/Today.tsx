/** /today: H0 first days, H1 plan, H2 riding (card), H3 charging — picked from state. */
import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { BatteryBadge, Button, Icon, LevelBar, Orb, Screen, TextButton } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo, useNow } from "../../state/hooks";
import { fmtHours, milesPerFullCharge, minutesToFull, usable } from "../../lib/energy";
import { fmtDay, fmtDuration, fmtHourShort, fmtTime, ordinal } from "../../lib/format";
import {
  LEARNING_DAYS,
  busiestHour,
  fullPrompt,
  gaugeSegments,
  hourHistogram,
  learningDay,
  liveBatteries,
  livePlan,
  pickView,
  rangeDropPct,
  weekStats,
} from "./todayLib";
import { useRide } from "./useRide";
import s from "./today.module.css";

/** The Today screen for the current state (also the backdrop behind Today sheets). */
export function TodayView() {
  const { state } = useCiclo();
  const [params] = useSearchParams();
  const view = pickView(state, params.get("view"));
  if (view === "riding") return <Riding />;
  if (view === "charging") return <Charging />;
  if (view === "first-days") return <FirstDays />;
  return <Plan />;
}

/** The orb is Ask's symbol: tapping it opens Ask. */
function AskOrb({ solid = false }: { solid?: boolean }) {
  return (
    <Link to="/ask" className={s.orbLink} aria-label="Ask Ciclo about your batteries">
      <Orb solid={solid} className={s.orb} />
    </Link>
  );
}

function DateHeader({ orb = "ciclo-orb" }: { orb?: string }) {
  const now = useNow(60_000);
  return (
    <header className={s.header}>
      <div className={s.headerStack}>
        <p className="t-sub">{fmtDay(now)}</p>
        <h1 className="t-large">Today</h1>
      </div>
      <span className={s.spacer} />
      <AskOrb solid={orb === "today-orb-learning"} />
    </header>
  );
}

// ---------- H0 · first days ----------

function FirstDays() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const now = useNow(60_000);
  const day = learningDay(state, now) || LEARNING_DAYS;
  const packs = state.batteries.filter(usable);
  const ids = packs.map((b) => b.id);
  const names = ids.length > 1 ? `${ids.slice(0, -1).join(", ")} and ${ids[ids.length - 1]}` : (ids[0] ?? "your batteries");
  const charged = state.log.some((e) => e.type === "charge");
  const since = Date.parse(state.startedAt);
  const checked = state.log.some((e) => e.type === "safety" && Date.parse(e.at) >= since);
  const checkTarget = packs.find((b) => b.status === "watch") ?? packs[0];

  const items = [
    { label: packs.length ? `Scan ${names}` : "Scan your first battery", done: packs.length > 0, to: "/batteries/add" },
    { label: `Set your shift · now ${fmtHourShort(state.shift.start)} to ${fmtHourShort(state.shift.end)}`, done: !!state.shiftSet, to: "/today/shift" },
    { label: "Tap once each time you charge", done: charged, to: "/today/charge" },
    { label: "Take the first safety check", done: checked, to: checkTarget ? `/batteries/${checkTarget.id}/safety-check` : "/batteries" },
  ];

  return (
    <Screen className={s.root}>
      <DateHeader orb="today-orb-learning" />
      <Link to="/today?view=plan" className={s.learnCard} aria-label={`Learning your batteries. Day ${day} of about ${LEARNING_DAYS}. See today's plan`}>
        <span className={s.heroTitle}>
          <Icon name="spark-brand" size={16} />
          <span className="t-sub-m c-brand">Learning your batteries</span>
        </span>
        <span className="t-large">
          Day {day} of about {LEARNING_DAYS}
        </span>
        <span className={s.learnBody}>Ride and charge like usual. Your daily plan starts after a few charges.</span>
        <span className={s.progress} aria-hidden="true">
          {Array.from({ length: LEARNING_DAYS }, (_, i) => (
            <span key={i} className={cx(i < day && s.on)} />
          ))}
        </span>
      </Link>
      <ul className={s.checklist} style={{ listStyle: "none", margin: 0 }}>
        {items.map((it, i) => (
          <li key={it.label}>
            {i > 0 && <div className={s.line} />}
            {it.done ? (
              <div className={s.check}>
                <span className={s.checkDone}>
                  <img src="/icons/today-check.svg" width={14} height={14} alt="" />
                </span>
                <span className="t-body c-secondary">
                  {it.label}
                  <span className={s.srOnly}> (done)</span>
                </span>
              </div>
            ) : (
              <Link to={it.to} className={s.check}>
                <span className={s.checkTodo} />
                <span className="t-body-m">{it.label}</span>
              </Link>
            )}
          </li>
        ))}
      </ul>
      {/* Riders work from day one: rides and charges during the learning week are what Ciclo learns from. */}
      <div className={s.btnRow}>
        <Button
          disabled={!packs.length}
          onClick={() => {
            const first = [...packs].sort((a, b) => actions.level(b.id) - actions.level(a.id))[0];
            if (first) actions.startRide(first.id);
          }}
        >
          Start ride
        </Button>
        <Button variant="secondary" disabled={!packs.length} onClick={() => navigate("/today/charge")}>
          Charge
        </Button>
      </div>
      <div className={s.cards}>
        {packs.map((b) => (
          <Link key={b.id} to={`/batteries/${b.id}`} className={cx(s.mini, s.miniLearning)}>
            <BatteryBadge letter={b.id} />
            <span className="t-sub-m c-secondary">Learning</span>
          </Link>
        ))}
      </div>
    </Screen>
  );
}

// ---------- H1 · plan ----------

function ShiftGauge({ total, covered }: { total: number; covered: number }) {
  const count = Math.max(1, Math.min(24, Math.round(total)));
  const paths = gaugeSegments(count);
  const good = Math.round(covered);
  return (
    <div className={s.gauge} role="img" aria-label={`${fmtHours(covered)} of ${total} hour shift covered`}>
      <svg width="184" height="184" viewBox="0 0 184 184" aria-hidden="true">
        {paths.map((d, i) => (
          <path key={i} d={d} className={s.gaugeSeg} fill={i < good ? "var(--color-brand)" : "var(--color-caution)"} />
        ))}
      </svg>
      <p className={cx("t-display", s.gaugeValue)} aria-hidden="true">
        {fmtHours(covered)}
      </p>
      <p className={s.gaugeSub} aria-hidden="true">
        of {Math.round(total * 10) / 10}h covered
      </p>
    </div>
  );
}

function WeatherLine() {
  const { state } = useCiclo();
  const navigate = useNavigate();
  const t = state.weather.tempF;
  const drop = rangeDropPct(t);
  return (
    <div className={s.infoRow}>
      <button type="button" className={s.infoBtn} disabled={drop <= 0} onClick={() => navigate("/today/cold")} aria-label={drop > 0 ? `${t}°F, range down about ${drop}%. Cold weather tips` : undefined}>
        <Icon name="snow" size={16} />
        <span className="t-sub">{!state.weather.live ? "Checking the weather…" : drop > 0 ? `${t}°F · range down about ${drop}%` : `${t}°F · range as usual`}</span>
      </button>
    </div>
  );
}

function Plan() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const now = useNow(5_000);
  const plan = livePlan(state, now);
  const bins = hourHistogram(state.log, now);
  const week = weekStats(state.log, now);
  const busiest = busiestHour(bins);
  const focus = plan.focusId ?? plan.items[0]?.battery.id;

  const startRide = () => {
    const first = plan.items.find((x) => x.hours > 0) ?? plan.items[0];
    if (!first) return;
    actions.startRide(first.battery.id);
    navigate("/today", { replace: true }); // drop ?view=plan so the riding card shows
  };

  return (
    <Screen className={s.root}>
      <DateHeader />
      <WeatherLine />
      <section className={s.hero} aria-label="Today's plan">
        <h2 className={cx("t-headline", s.heroTitle)}>
          <Icon name="spark-brand" size={16} />
          {plan.advice}
        </h2>
        <ShiftGauge total={plan.shiftHours} covered={plan.covered} />
        <div className={s.shiftRow}>
          <button type="button" className={s.infoBtn} onClick={() => navigate("/today/shift")} aria-label={`Shift ${fmtHourShort(state.shift.start)} to ${fmtHourShort(state.shift.end)}. Edit shift`}>
            <Icon name="clock" size={16} />
            <span className="t-sub">
              Shift {fmtHourShort(state.shift.start)} to {fmtHourShort(state.shift.end)}
            </span>
          </button>
          <span className={s.spacer} />
          {plan.short > 0 && (
            <span className={s.short}>
              <span className={s.shortSwatch} />
              {fmtHours(plan.short)} short
            </span>
          )}
        </div>
        <div className={s.btnRow}>
          <Button onClick={startRide} disabled={!plan.items.length}>
            Start ride
          </Button>
          <Button variant="secondary" onClick={() => navigate("/today/charge")} disabled={!plan.items.length}>
            Charge
          </Button>
        </div>
        <div className={s.line} />
        <Link to={focus ? `/batteries/${focus}/how` : "/batteries"} className={s.how}>
          <Icon name="info" size={14} />
          <span className="t-caption">How we plan your day</span>
          <Icon name="chev" size={14} />
        </Link>
      </section>
      <div className={s.cards}>
        {plan.items.map((it) => {
          const low = it.battery.level < 50;
          return (
            <Link key={it.battery.id} to={`/batteries/${it.battery.id}`} className={s.mini}>
              <span className={s.miniTop}>
                <BatteryBadge letter={it.battery.id} />
                <span className={s.spacer} />
                <span className="t-micro">{ordinal(it.order)}</span>
              </span>
              <span className={s.miniValue}>
                <span className="t-title">{fmtHours(it.hours)}</span>
                <span className={cx("t-micro", low && "c-caution")}>{Math.round(it.battery.level)}%</span>
              </span>
              <LevelBar value={it.battery.level} caution={low} />
            </Link>
          );
        })}
      </div>
      <Link to="/today/pattern" className={s.entry}>
        <Icon name="pulse" size={20} />
        <span className={s.entryText}>
          <span className="t-body-m">Your riding pattern</span>
          <span className="t-sub">
            {week.miles} mi this week{busiest ? ` · busiest at ${busiest}` : ""}
          </span>
        </span>
        <Icon name="chev-row" size={18} />
      </Link>
    </Screen>
  );
}

// ---------- H2 · riding ----------

function Cells({ level }: { level: number }) {
  return (
    <span className={s.cells} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level)} aria-label={`${Math.round(level)}%`}>
      {Array.from({ length: 5 }, (_, i) => {
        const f = Math.max(0, Math.min(1, (level - i * 20) / 20));
        return (
          <span key={i} className={s.cell}>
            {f > 0 && <span className={cx(s.cellFill, level < 30 && s.cellFillCaution)} style={{ width: `${f * 100}%` }} />}
          </span>
        );
      })}
    </span>
  );
}

function Riding() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const { pack, mins, miles, next, swapAt, live } = useRide();
  if (!pack) return <Plan />;
  const others = live.filter((b) => usable(b) && b.id !== pack.id);

  const endShift = () => {
    const sess = state.session;
    if (sess.kind === "riding") {
      const today = new Date().toDateString();
      const rides = state.log.filter((e) => e.type === "ride" && new Date(e.at).toDateString() === today);
      const prior = rides.reduce((sum, e) => sum + (e.minutes ?? 0), 0);
      const current = ((Date.now() - Date.parse(sess.startedAt)) / 60000) * state.settings.demoSpeed;
      const at = rides[0]?.at ?? sess.startedAt;
      actions.patchState({ log: [...state.log, { id: `shift-${Date.now().toString(36)}`, at, type: "shift", minutes: Math.round(prior + current) }] });
    }
    actions.endRide();
    navigate("/today/done");
  };

  return (
    <Screen className={s.root}>
      <header className={s.header}>
        <div className={s.headerStack}>
          <p className={s.riding}>
            <img src="/icons/today-dot.svg" width={8} height={8} className={s.liveDot} alt="" />
            <span className="t-sub">Riding now</span>
          </p>
          <h1 className="t-large">Today</h1>
        </div>
        <span className={s.spacer} />
        <AskOrb />
      </header>
      <nav className={s.viewToggle} aria-label="View">
        <span className={s.viewOn} aria-current="page">
          Card
        </span>
        <Link to="/today/map">Map</Link>
      </nav>
      <section className={s.live} aria-label={`Battery ${pack.id} in use`}>
        <div className={s.liveRow}>
          <BatteryBadge letter={pack.id} className={s.liveBadge} />
          <span className="t-body-m">Battery {pack.id}</span>
          <span className={s.spacer} />
          <span className={cx("t-sub", s.muted)}>In use</span>
        </div>
        <div>
          <p className={s.big} aria-live="off">
            {fmtDuration(mins)}
          </p>
          <p className={cx("t-sub", s.muted)}>about {Math.round(miles * 10) / 10} mi left</p>
        </div>
        <div className={cx(s.glow, s.glow30)}>
          <div className={s.glowFill} style={{ width: `calc((100% - 10px) * ${pack.level / 100})` }} />
        </div>
        {next && (
          <div className={s.swapLine}>
            <img src="/icons/today-swap.svg" width={20} height={20} alt="" />
            <span className="t-body-m">
              Swap to {next.id} around {fmtTime(swapAt)}
            </span>
          </div>
        )}
      </section>
      <div className={cx(s.btnRow, s.btnRow10)}>
        <Button onClick={() => navigate("/today/swap")} disabled={!others.length}>
          Swap now
        </Button>
        <Button variant="secondary" onClick={() => navigate("/today/bump")}>
          Log a bump
        </Button>
      </div>
      {others.length > 0 && (
        <section className={s.nextCard} aria-label="Next up">
          <h2 className="t-sub">Next up</h2>
          {others.map((b) => (
            <Link key={b.id} to={`/batteries/${b.id}`} className={s.nextRow}>
              <BatteryBadge letter={b.id} />
              <span className={s.nextStack}>
                <span className="t-body-m">{b.level >= 50 ? "Ready in your bag" : `Low · ${Math.round(b.level)}%, charge at a break`}</span>
                <Cells level={b.level} />
              </span>
            </Link>
          ))}
        </section>
      )}
      <button type="button" className={s.fixLevel} onClick={() => navigate(`/today/level?battery=${pack.id}`)}>
        Bike shows a different %?
      </button>
      <TextButton className={s.endLink} onClick={endShift}>
        End shift
      </TextButton>
    </Screen>
  );
}

// ---------- H3 · charging ----------

function Charging() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const now = useNow(1_000);
  const session = state.session;
  const b = session.kind === "charging" ? liveBatteries(state, now).find((x) => x.id === session.batteryId) : undefined;
  const level = b?.level ?? 0;
  const startedAt = session.kind === "charging" ? session.startedAt : "";

  useEffect(() => {
    if (!b || level < 100) return;
    if (fullPrompt.shownFor === startedAt && Date.now() < fullPrompt.snoozeUntil) return;
    if (fullPrompt.shownFor === startedAt && fullPrompt.snoozeUntil === 0) return;
    fullPrompt.shownFor = startedAt;
    fullPrompt.snoozeUntil = 0;
    navigate("/today/full");
  }, [b, level, startedAt, navigate]);

  if (!b || session.kind !== "charging") return <Plan />;
  const place = { home: "Home", work: "Work", other: "Other" }[session.place];
  const fullAt = now + (minutesToFull(level) * 60_000) / Math.max(1, state.settings.demoSpeed);
  const range = Math.round(milesPerFullCharge(b, state.weather.tempF));

  return (
    <Screen className={s.root}>
      <DateHeader />
      <section className={s.live} aria-label={`Battery ${b.id} charging`}>
        <div className={s.liveRow} style={{ gap: 6 }}>
          <img src="/icons/today-bolt.svg" width={18} height={18} alt="" />
          <span className="t-body-m">{level >= 100 ? "Full" : "Charging…"}</span>
          <span className={s.spacer} />
          <BatteryBadge letter={b.id} className={s.liveBadge} />
          <span className={cx("t-sub", s.muted)}>{place}</span>
        </div>
        <div>
          <p className={s.big}>{Math.floor(level)}%</p>
          <p className={cx("t-sub", s.muted)}>
            {level >= 100 ? "Full now" : `Full at ${fmtTime(fullAt)}`} · then about {range} mi
          </p>
        </div>
        <div className={cx(s.glow, s.glow72)} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(level)} aria-label="Charge level">
          <div className={s.glowFill} style={{ width: `calc((100% - 10px) * ${level / 100})` }} />
        </div>
      </section>
      <div className={s.tint}>
        <img src="/icons/today-bell.svg" width={20} height={20} alt="" />
        <span>We'll remind you to unplug. Never overnight.</span>
      </div>
      <button type="button" className={s.fixLevel} onClick={() => navigate(`/today/level?battery=${b.id}`)}>
        Charger shows a different %?
      </button>
      {level >= 100 ? (
        <Button onClick={() => navigate("/today/full")}>Unplug now</Button>
      ) : (
        <Button variant="secondary" onClick={() => actions.stopCharging()}>
          Stop charging
        </Button>
      )}
    </Screen>
  );
}

export default function TodayIndex() {
  return <TodayView />;
}
