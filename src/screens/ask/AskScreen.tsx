/**
 * Ask Ciclo — one screen, five states (Figma A0–A4):
 * A0 start (no messages) · A1 conversation · A2 safety (on-device emergency card) · A3 thinking · A4 offline.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo } from "../../state/hooks";
import type { AskMessage, CicloState } from "../../state/types";
import { ask, isEmergency } from "../../lib/askClient";
import { fmtTime, relativeDay } from "../../lib/format";
import { BASICS_QUESTION, CHARGING_BASICS, EMERGENCY_TEXT, SMOKE_QUESTION, SPEECH_LANG } from "./builtins";
import s from "./Ask.module.css";

const uid = () => Math.random().toString(36).slice(2, 10);
const msg = (role: AskMessage["role"], text: string, extra: Partial<AskMessage> = {}): AskMessage => ({
  id: uid(),
  role,
  text,
  at: new Date().toISOString(),
  ...extra,
});

/** "A, B and C" */
function joinLetters(ids: string[]): string {
  if (ids.length <= 1) return ids.join("");
  return `${ids.slice(0, -1).join(", ")} and ${ids[ids.length - 1]}`;
}

const OFFLINE_ICONS = [
  "ask-orb-off", "ask-dot-off", "ask-wifioff", "ask-alert-red", "ask-bolt", "ask-chev-16", "ask-send",
  "ask-alert-white", "ask-door", "ask-phone-white", "ask-x-white", "ask-phone-red", "ask-orb-28", "ask-spark-14",
];

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// ---- Web Speech API (not in the TS DOM lib) ----
interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface SpeechRecognizer {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechCtor = new () => SpeechRecognizer;
function speechCtor(): SpeechCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export default function AskScreen() {
  const { state, actions } = useCiclo();
  const navigate = useNavigate();

  // Latest state for async callbacks; updated synchronously on every write below.
  const latest = useRef<CicloState>(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);
  const { setAsk, setAskQueue } = actions;
  const commit = useCallback(
    (next: AskMessage[]) => {
      latest.current = { ...latest.current, ask: next };
      setAsk(next);
    },
    [setAsk],
  );
  const setQueue = useCallback(
    (q: string[]) => {
      latest.current = { ...latest.current, askQueue: q };
      setAskQueue(q);
    },
    [setAskQueue],
  );

  const [input, setInput] = useState("");
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const abortRef = useRef<AbortController | null>(null);
  const flushing = useRef(false);

  /** Ask the server for one question whose pending bubble is already in the list. Returns false if it failed. */
  const answer = useCallback(
    async (question: string, pendingId: string, prior: AskMessage[]): Promise<boolean> => {
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await ask(question, { ...latest.current, ask: prior }, ctrl.signal);
        commit(
          latest.current.ask.map((m) =>
            m.id === pendingId
              ? { ...m, pending: false, text: res.text, emergency: res.emergency || undefined, stats: res.stats, links: res.links }
              : m,
          ),
        );
        return true;
      } catch {
        commit(latest.current.ask.filter((m) => m.id !== pendingId));
        if (ctrl.signal.aborted) return true; // stopped by the rider, not a failure
        setQueue([...latest.current.askQueue, question]);
        return false;
      } finally {
        if (abortRef.current === ctrl) abortRef.current = null;
      }
    },
    [commit, setQueue],
  );

  const busy = state.ask.some((m) => m.pending);

  const send = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || latest.current.ask.some((m) => m.pending)) return;
      setInput("");
      const cur = latest.current.ask;
      const user = msg("user", q);
      // A2: emergencies are answered on the device, before (and without) any network call.
      if (isEmergency(q)) {
        commit([...cur, user, msg("assistant", EMERGENCY_TEXT, { emergency: true })]);
        return;
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        commit([...cur, user]);
        setQueue([...latest.current.askQueue, q]);
        return;
      }
      const pending = msg("assistant", "", { pending: true });
      commit([...cur, user, pending]);
      await answer(q, pending.id, cur.filter((m) => !m.pending));
    },
    [answer, commit, setQueue],
  );

  /** Send questions saved while offline (A4 → A3 → A1). */
  const flush = useCallback(async () => {
    if (flushing.current) return;
    const queue = latest.current.askQueue;
    if (!queue.length || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    flushing.current = true;
    setQueue([]);
    for (let i = 0; i < queue.length; i++) {
      const question = queue[i];
      const msgs = latest.current.ask;
      let idx = -1;
      for (let j = msgs.length - 1; j >= 0; j--) {
        if (msgs[j].role === "user" && msgs[j].text === question && msgs[j + 1]?.role !== "assistant") {
          idx = j;
          break;
        }
      }
      const pending = msg("assistant", "", { pending: true });
      const prior = (idx >= 0 ? msgs.slice(0, idx) : msgs).filter((m) => !m.pending);
      commit(idx >= 0 ? [...msgs.slice(0, idx + 1), pending, ...msgs.slice(idx + 1)] : [...msgs, msg("user", question), pending]);
      const ok = await answer(question, pending.id, prior);
      if (!ok) {
        setQueue([...latest.current.askQueue, ...queue.slice(i + 1)]);
        break;
      }
    }
    flushing.current = false;
  }, [answer, commit, setQueue]);

  // Online / offline: send the queue when the connection comes back, and retry now and then.
  useEffect(() => {
    const on = () => {
      setOnline(true);
      void flush();
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [flush]);
  const queued = state.askQueue.length > 0;
  useEffect(() => {
    if (!queued) return;
    const first = setTimeout(() => void flush(), 500);
    const t = setInterval(() => void flush(), 20000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [queued, flush]);

  // Warm the cache for the offline / emergency icons so A2 and A4 render without a connection.
  useEffect(() => {
    for (const n of OFFLINE_ICONS) new Image().src = `/icons/${n}.svg`;
  }, []);

  // Stop an in-flight request when leaving the screen.
  useEffect(() => () => abortRef.current?.abort(), []);

  // ---- Mic (Web Speech API) ----
  const Speech = useMemo(() => speechCtor(), []);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognizer | null>(null);
  const toggleMic = () => {
    if (!Speech) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    try {
      const rec = new Speech();
      rec.lang = SPEECH_LANG[state.settings.language] ?? state.settings.language;
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (e) => {
        let text = "";
        for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
        setInput(text);
      };
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };
  useEffect(() => () => recRef.current?.stop(), []);

  // ---- Derived view state ----
  const messages = state.ask;
  const active = state.batteries.filter((b) => b.status !== "retired");
  const ids = active.map((b) => b.id);
  const focus = [...active].sort((a, b) => Number(!!b.drainingFaster) - Number(!!a.drainingFaster) || a.health - b.health)[0]?.id ?? "B";
  const firstName = state.settings.name.split(" ")[0] || "there";
  const totalCharges = active.reduce((n, b) => n + b.chargeCount, 0);
  const queuedSet = new Set(state.askQueue);
  const offline = !online || queued;
  const last = messages[messages.length - 1];
  const lastIsEmergency = !!last?.emergency;
  const showChips = messages.length > 0 && !busy && !lastIsEmergency && !offline;

  const suggestions = [`Why is ${focus} dying faster?`, "Is it OK to charge overnight?", `Should I replace ${focus} now?`];
  const chips = [
    { label: "Charge overnight?", q: "Is it OK to charge overnight?" },
    { label: `Replace ${focus} now?`, q: `Should I replace ${focus} now?` },
    { label: `Is ${focus} still safe to charge?`, q: `Is ${focus} still safe to charge?` },
  ];

  // Keep the newest message in view.
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: reducedMotion() ? "auto" : "smooth" });
  }, [messages.length, busy]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };
  const builtIn = (which: "smoke" | "basics") => {
    const cur = latest.current.ask;
    if (which === "smoke") commit([...cur, msg("user", SMOKE_QUESTION), msg("assistant", EMERGENCY_TEXT, { emergency: true })]);
    else commit([...cur, msg("user", BASICS_QUESTION), msg("assistant", CHARGING_BASICS, { offline: true })]);
  };

  const inputBar = !lastIsEmergency && (
    <form className={s.input} onSubmit={onSubmit}>
      <input
        className={s.field}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={offline ? "Saved. Sends when you're online" : listening ? "Listening…" : "Ask about your batteries"}
        aria-label="Ask about your batteries"
        enterKeyHint="send"
        autoComplete="off"
      />
      {Speech && !busy && !offline && (
        <button type="button" className={cx(s.mic, listening && s.micOn)} onClick={toggleMic} aria-label={listening ? "Stop listening" : "Speak your question"} aria-pressed={listening}>
          <img src="/icons/ask-mic.svg" width={20} height={20} alt="" />
        </button>
      )}
      {busy ? (
        <button type="button" className={cx(s.sendBtn, s.stopBtn)} onClick={() => abortRef.current?.abort()} aria-label="Stop">
          <span className={s.stopSquare} />
        </button>
      ) : offline ? (
        <button type="submit" className={cx(s.sendBtn, s.sendOffline)} aria-label="Save question">
          <img src="/icons/ask-send.svg" width={18} height={18} alt="" />
        </button>
      ) : (
        <button type="submit" className={s.sendBtn} aria-label="Send" disabled={!input.trim()}>
          <img src="/icons/ask-up.svg" width={20} height={20} alt="" />
        </button>
      )}
    </form>
  );

  const dock = (
    <div className={s.dock}>
      {showChips && (
        <div className={s.chips} role="list" aria-label="Suggested questions">
          {chips.map((c) => (
            <button key={c.label} type="button" role="listitem" className={s.chip} onClick={() => void send(c.q)}>
              <img src="/icons/ask-spark-14.svg" width={14} height={14} alt="" />
              {c.label}
            </button>
          ))}
        </div>
      )}
      {inputBar}
    </div>
  );

  // ---- A0 start ----
  if (messages.length === 0) {
    return (
      <Screen overlay={dock} contentClassName={s.content}>
        <div className={s.hero} aria-hidden="true">
          <img className={s.glow} src="/icons/ask-orb-glow.svg" width={316} height={316} alt="" />
          <img className={s.heroOrb} src="/icons/ask-orb-lg.svg" width={120} height={120} alt="" />
        </div>
        <p className={s.hi}>Hi {firstName}</p>
        <h1 className={s.startTitle}>
          Ask me anything
          <br />
          about your batteries
        </h1>
        <p className={s.startSub}>I know {joinLetters(ids)} and every charge.</p>
        <div className={s.gap8} />
        <div className={s.list}>
          {suggestions.map((q, i) => (
            <div key={q}>
              {i > 0 && <div className={s.divider} />}
              <button type="button" className={s.suggestion} onClick={() => void send(q)}>
                <img src="/icons/ask-spark-18.svg" width={18} height={18} alt="" />
                <span>{q}</span>
                <img src="/icons/ask-chev.svg" width={18} height={18} alt="" />
              </button>
            </div>
          ))}
        </div>
      </Screen>
    );
  }

  // ---- A1–A4 conversation ----
  const lastQueuedIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role === "user" && queuedSet.has(m.text) && messages[i + 1]?.role !== "assistant") return i;
    }
    return -1;
  })();

  return (
    <Screen overlay={dock} contentClassName={cx(s.content, s.chat, (lastIsEmergency || offline) && s.chatTight, lastIsEmergency && s.noDock)}>
      <header className={s.header}>
        {offline ? (
          <img src="/icons/ask-orb-off.svg" width={40} height={40} alt="" />
        ) : (
          <img src="/icons/ask-orb-40.svg" width={40} height={40} alt="" />
        )}
        <div className={s.headText}>
          <h1 className={s.headTitle}>Ask Ciclo</h1>
          {offline ? (
            <p className={s.headSub}>
              <img src="/icons/ask-dot-off.svg" width={8} height={8} alt="" />
              Offline
            </p>
          ) : (
            <p className={s.headSub}>
              Knows your {active.length} {active.length === 1 ? "battery" : "batteries"}
            </p>
          )}
        </div>
        {!busy && (
          <button type="button" className={s.plus} onClick={() => commit([])} aria-label="New conversation">
            <img src="/icons/ask-plus.svg" width={20} height={20} alt="" />
          </button>
        )}
      </header>

      <p className={s.time}>
        {relativeDay(messages[0].at)} · {fmtTime(messages[0].at)}
      </p>

      <div className={s.thread} aria-live="polite">
        {messages.map((m, i) => {
          if (m.role === "user") {
            const isQueued = queuedSet.has(m.text) && messages[i + 1]?.role !== "assistant";
            return (
              <div key={m.id} className={s.threadGroup}>
                <div className={s.userRow}>
                  <p className={s.userBubble}>{m.text}</p>
                </div>
                {isQueued && <OfflineCard />}
                {isQueued && i === lastQueuedIdx && i === messages.length - 1 && <WorksOffline onPick={builtIn} />}
              </div>
            );
          }
          if (m.pending) return <Thinking key={m.id} />;
          if (m.emergency) return <Emergency key={m.id} />;
          return (
            <div key={m.id} className={s.botRow}>
              <img className={s.botOrb} src="/icons/ask-orb-28.svg" width={28} height={28} alt="" />
              <div className={s.botStack}>
                <div className={s.answer}>
                  <p className={s.answerText}>{m.text}</p>
                  {m.stats && m.stats.length > 0 && (
                    <div className={s.stats}>
                      {m.stats.map((st, k) => (
                        <div key={k} className={s.statWrap}>
                          {k > 0 && <span className={s.statDivider} />}
                          <div className={s.stat}>
                            <span className={s.statValue}>{st.value}</span>
                            <span className={s.statLabel}>
                              {st.label}
                              {st.note && <span className={s.statNote}>{st.note}</span>}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className={s.basis}>
                    <img src="/icons/ask-spark-14.svg" width={14} height={14} alt="" />
                    {m.offline ? "Saved on your phone · works offline" : `Based on ${totalCharges} charges`}
                  </p>
                </div>
                {m.links && m.links.length > 0 && (
                  <div className={s.links}>
                    {m.links.map((l) => (
                      <button key={l.to + l.label} type="button" className={s.linkChip} onClick={() => navigate(l.to)}>
                        {l.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div ref={endRef} />
    </Screen>
  );
}

function Thinking() {
  return (
    <div className={s.thinkRow} role="status">
      <div className={s.breath}>
        <img src="/icons/ask-orb-28.svg" width={28} height={28} alt="" />
      </div>
      <div className={s.thinking}>
        <p className={s.thinkLine}>
          <img src="/icons/ask-spark-16.svg" width={16} height={16} alt="" />
          Checking your charge history…
        </p>
        <span className={s.skel} style={{ width: "100%" }} />
        <span className={s.skel} style={{ width: "82%" }} />
        <span className={s.skel} style={{ width: "60%" }} />
      </div>
    </div>
  );
}

function Emergency() {
  return (
    <>
      <section className={s.emergency} role="alert" aria-label="Get out now">
        <div className={s.emTitleRow}>
          <img src="/icons/ask-alert-white.svg" width={24} height={24} alt="" />
          <h2 className={s.emTitle}>Get out now</h2>
        </div>
        <div className={s.emRow}>
          <img src="/icons/ask-door.svg" width={20} height={20} alt="" />
          <p>Leave the room and close the door behind you.</p>
        </div>
        <div className={s.emRow}>
          <img src="/icons/ask-phone-white.svg" width={20} height={20} alt="" />
          <p>Call 911 once you are outside.</p>
        </div>
        <div className={s.emRow}>
          <img src="/icons/ask-x-white.svg" width={20} height={20} alt="" />
          <p>Don't try to move it or put it out.</p>
        </div>
        <a className={s.call} href="tel:911">
          <img src="/icons/ask-phone-red.svg" width={20} height={20} alt="" />
          Call 911
        </a>
      </section>
      <p className={s.emNote}>Ciclo shows this right away when you mention smoke, fire, or a strong smell.</p>
    </>
  );
}

function OfflineCard() {
  return (
    <section className={s.offlineCard} aria-label="No signal right now">
      <div className={s.offlineHead}>
        <span className={s.offlineIcon}>
          <img src="/icons/ask-wifioff.svg" width={20} height={20} alt="" />
        </span>
        <div className={s.offlineText}>
          <h2 className={s.offlineTitle}>No signal right now</h2>
          <p className={s.offlineSub}>I'll answer as soon as you're back online.</p>
        </div>
      </div>
      <div className={s.divider} />
      <div className={s.offlineNote}>
        <span className={s.check} />
        <p>Charges and rides are still saved on this phone. Nothing is lost.</p>
      </div>
    </section>
  );
}

function WorksOffline({ onPick }: { onPick: (w: "smoke" | "basics") => void }) {
  return (
    <>
      <h2 className={s.worksTitle}>Works offline</h2>
      <div className={s.list}>
        <button type="button" className={s.savedRow} onClick={() => onPick("smoke")}>
          <span className={cx(s.savedIcon, s.savedIconDanger)}>
            <img src="/icons/ask-alert-red.svg" width={18} height={18} alt="" />
          </span>
          <span className={s.savedText}>
            <span className={s.savedTitle}>Smoke, heat or swelling</span>
            <span className={s.savedSub}>What to do right now</span>
          </span>
          <img src="/icons/ask-chev-16.svg" width={16} height={16} alt="" />
        </button>
        <div className={s.divider} />
        <button type="button" className={s.savedRow} onClick={() => onPick("basics")}>
          <span className={cx(s.savedIcon, s.savedIconBrand)}>
            <img src="/icons/ask-bolt.svg" width={18} height={18} alt="" />
          </span>
          <span className={s.savedText}>
            <span className={s.savedTitle}>Safe charging basics</span>
            <span className={s.savedSub}>5 rules, saved on your phone</span>
          </span>
          <img src="/icons/ask-chev-16.svg" width={16} height={16} alt="" />
        </button>
      </div>
    </>
  );
}
