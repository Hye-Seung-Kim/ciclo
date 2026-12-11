import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Screen } from "../../ui";
import { cx } from "../../ui/cx";
import { useCiclo } from "../../state/hooks";
import { P, useEnsureDraft, useFlow } from "./flow";
import { scanLabel, setScanFailure, toDraft } from "../../lib/scanClient";
import { isDemoMode, SAMPLE_LABELS } from "../../lib/demo";
import s from "./Scan.module.css";

type Cam = "starting" | "live" | "unavailable";
type Quality = { ok: boolean; reason?: "dark" | "glare" | "flat" };

/** Last captured label photo, kept for the sheets that sit over the camera (O4–O6, O8) across remounts. */
let lastPhoto: string | null = null;

/**
 * Rough capture-quality check on a 64 × 48 thumbnail: too dark, blown-out glare, or almost no contrast
 * (out of focus / lens covered) sends the rider to O3c instead of pretending we read something.
 * A white label photographed up close (or on a bright screen) is legitimately mostly near-white, so "glare" means
 * the photo is almost entirely blown out; anything less goes to the vision model, which says when it can't read it.
 */
function grab(source: CanvasImageSource, w: number, h: number): { url: string; quality: Quality } {
  const scale = Math.min(1, 1024 / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  c.getContext("2d")!.drawImage(source, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.82);

  const t = document.createElement("canvas");
  t.width = 64;
  t.height = 48;
  const tx = t.getContext("2d", { willReadFrequently: true })!;
  tx.drawImage(c, 0, 0, 64, 48);
  const px = tx.getImageData(0, 0, 64, 48).data;
  let sum = 0;
  let sq = 0;
  let blown = 0;
  const n = px.length / 4;
  for (let i = 0; i < px.length; i += 4) {
    const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    sum += y;
    sq += y * y;
    if (y > 248) blown++;
  }
  const mean = sum / n;
  const sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
  const quality: Quality =
    mean < 28 ? { ok: false, reason: "dark" } : blown / n > 0.75 ? { ok: false, reason: "glare" } : sd < 9 ? { ok: false, reason: "flat" } : { ok: true };
  return { url, quality };
}

/**
 * O3 Scan battery label — the camera screen. It is also the layout behind the scan sheets
 * (O3c scan failed, O4 check, O5 history, O6 charger, O8 no mark), which render in the <Outlet />.
 * The camera only runs on /onboarding/scan; behind a sheet the last photo (or the placeholder) stays.
 */
export default function ScanLayout() {
  const { pathname } = useLocation();
  const live = pathname === P.scan;
  const failed = pathname === P.failed;
  const draft = useEnsureDraft(live || failed);
  const { actions } = useCiclo();
  const { go, back } = useFlow();

  const videoRef = useRef<HTMLVideoElement>(null);
  const [demo] = useState(isDemoMode);
  const fileRef = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const canStream = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
  const [camState, setCam] = useState<Cam>("starting");
  const cam: Cam = canStream ? camState : "unavailable";
  const [flash, setFlash] = useState(false);
  const [torch, setTorch] = useState(false);
  const [flashFx, setFlashFx] = useState(false);
  const [phase, setPhase] = useState<"aim" | "reading">("aim");
  const [photo, setPhoto] = useState<string | null>(lastPhoto);

  // Latest actions / go for the delayed "reading" result.
  const latest = useRef({ actions, go });
  useEffect(() => {
    latest.current = { actions, go };
  });

  // Camera: rear camera while the scan screen is showing; stopped behind sheets and on leave.
  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    let st: MediaStream | null = null;
    if (!canStream) return;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((m) => {
        if (cancelled) return m.getTracks().forEach((t) => t.stop());
        st = m;
        setStream(m);
        setCam("live");
        const track = m.getVideoTracks()[0];
        const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorch(!!caps.torch);
      })
      .catch(() => !cancelled && setCam("unavailable"));
    return () => {
      cancelled = true;
      st?.getTracks().forEach((t) => t.stop());
      setStream(null);
      setCam("starting");
      setTorch(false);
      setFlash(false);
    };
  }, [live, canStream]);

  useEffect(() => {
    const v = videoRef.current;
    if (v && stream) {
      v.srcObject = stream;
      v.play().catch(() => {});
    }
  }, [stream]);

  // Pending "reading" timer.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const toggleFlash = () => {
    const next = !flash;
    setFlash(next);
    const track = stream?.getVideoTracks()[0];
    if (track && torch) track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] }).catch(() => {});
  };

  /**
   * Read the label: a quick on-device quality check first (dark / glare / flat → O3c), then the photo goes to
   * IBM watsonx.ai (POST /api/scan), which returns the printed values. They land in the draft for O4 to confirm.
   */
  const read = async (url: string, quality: Quality) => {
    if (!quality.ok) {
      setScanFailure({ reason: quality.reason ?? "flat", message: "" });
      latest.current.go(P.failed);
      return;
    }
    setPhase("reading");
    const result = await scanLabel(url);
    setPhase("aim");
    const { actions: a, go: g } = latest.current;
    if (!result.ok) {
      setScanFailure({ reason: result.reason, message: result.message });
      g(P.failed);
      return;
    }
    setScanFailure(null);
    a.updateDraft(toDraft(result.fields));
    g(P.check);
  };

  const keep = (url: string | null) => {
    lastPhoto = url;
    setPhoto(url);
  };

  const shutter = () => {
    if (phase !== "aim") return;
    const v = videoRef.current;
    if (cam === "live" && v && v.videoWidth > 0) {
      if (flash && !torch) {
        setFlashFx(true);
        setTimeout(() => setFlashFx(false), 220);
      }
      const { url, quality } = grab(v, v.videoWidth, v.videoHeight);
      keep(url);
      void read(url, quality);
    } else {
      // No camera (denied / desktop without webcam): nothing to read. Offer a photo from the library instead.
      fileRef.current?.click();
    }
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    fromImage(URL.createObjectURL(f), true);
  };
  /** A picked photo (blob URL) or a demo sample (static URL): same capture and read path. */
  const fromImage = (src: string, revoke: boolean) => {
    const img = new Image();
    img.onload = () => {
      const { url, quality } = grab(img, img.naturalWidth, img.naturalHeight);
      if (revoke) URL.revokeObjectURL(src);
      keep(url);
      void read(url, quality);
    };
    img.onerror = () => {
      if (revoke) URL.revokeObjectURL(src);
      setScanFailure({ reason: "unreadable", message: "That file couldn't be opened as a photo." });
      go(P.failed);
    };
    img.src = src;
  };

  const letter = draft?.id ?? "";
  const showVideo = live && cam === "live";
  // Behind O4–O6 / O8 the captured photo is shown large (Figma's frozen-photo backdrop); behind O3c it sits in the frame.
  const still = !live && !failed && !!photo;
  const showPhoto = failed && !!photo;
  const placeholder = !showVideo && !showPhoto;


  return (
    <>
      <Screen tabBar={false} dark className={s.screen} contentClassName={s.content}>
        {still && <img className={s.still} src={photo!} alt="Your label photo" />}
        {showVideo && <video ref={videoRef} className={s.video} autoPlay playsInline muted aria-hidden="true" />}

        <div className={cx(s.top, !live && s.hidden)} inert={!live}>
          <button type="button" className={s.glass} onClick={() => back()} aria-label="Close">
            <img src="/icons/onboarding-close-white.svg" width={20} height={20} alt="" />
          </button>
          <div className={s.title}>
            <h1 className={s.titleText}>{letter ? `Battery ${letter}` : "New battery"}</h1>
            <div className={s.dashes} aria-hidden="true">
              <span className={s.dashOn} />
              <span />
              <span />
              <span />
            </div>
          </div>
          <button
            type="button"
            className={cx(s.glass, flash && s.glassOn)}
            onClick={toggleFlash}
            aria-label="Flash"
            aria-pressed={flash}
            disabled={!live}
          >
            <img src="/icons/onboarding-flash.svg" width={20} height={20} alt="" />
          </button>
        </div>

        <div className={s.grow} />

        <div className={cx(s.mid, !live && s.midRaised, still && s.hidden)}>
          <p className={cx(s.fit, !live && s.hidden)}>Fit the label inside the frame</p>
          <div className={s.vf}>
            <div className={cx(s.area, showVideo && s.areaCut)}>
              {showPhoto && <img className={s.photo} src={photo!} alt="Your label photo" />}
            </div>
            {placeholder && !failed && <img className={s.hint} src="/img/onboarding-label-hint.svg" width={120} height={76} alt="" />}
            {placeholder && failed && (
              <div className={s.glare} aria-hidden="true">
                <span style={{ top: 16.5, width: 90, height: 8 }} />
                <span style={{ top: 34.5, width: 140, height: 6 }} />
                <span style={{ top: 48.5, width: 120, height: 6 }} />
                <span style={{ top: 62.5, width: 130, height: 6 }} />
                <span style={{ top: 90.5, width: 60, height: 10 }} />
                <i />
              </div>
            )}
            {phase === "reading" && <div className={s.scanLine} />}
            <img
              className={s.corners}
              src={failed ? "/img/onboarding-viewfinder-caution.svg" : "/img/onboarding-viewfinder.svg"}
              width={269}
              height={198}
              alt=""
            />
          </div>
          <div className={cx(s.pill, (phase !== "reading" || !live) && s.hidden)} role="status" aria-live="polite">
            <img src="/icons/onboarding-spark.svg" width={16} height={16} alt="" />
            {phase === "reading" ? "Reading the label…" : ""}
          </div>
          <p className={cx(s.tip, !live && s.hidden)}>
            {cam === "unavailable"
              ? "Camera is off. Tap the shutter to choose a photo of the label, or type it in."
              : letter
                ? `Put sticker ${letter} on first. Hold steady, avoid glare.`
                : "Hold steady, avoid glare."}
          </p>
        </div>

        <div className={s.grow} />

        {demo && live && (
          <div className={s.samples} aria-label="Sample labels (demo)">
            {SAMPLE_LABELS.map((l) => (
              <button key={l.src} type="button" className={s.sample} onClick={() => fromImage(l.src, false)} disabled={phase !== "aim"}>
                <img src={l.src} alt="" />
                <span>{l.label}</span>
              </button>
            ))}
          </div>
        )}

        <div className={cx(s.controls, !live && s.hidden)} inert={!live}>
          <div className={s.side}>
            <button type="button" className={s.glass} onClick={() => go(P.type)} aria-label="Type it in">
              <img src="/icons/onboarding-keyboard.svg" width={20} height={20} alt="" />
            </button>
          </div>
          <button type="button" className={s.shutter} onClick={shutter} disabled={phase !== "aim" || !live} aria-label={cam === "live" ? "Take photo of the label" : "Choose a photo of the label"}>
            <img src="/icons/onboarding-shutter.svg" width={76} height={76} alt="" />
          </button>
          <div className={s.side}>
            <button type="button" className={s.glass} onClick={() => fileRef.current?.click()} disabled={phase !== "aim"} aria-label="Choose a photo">
              <img src="/icons/onboarding-gallery.svg" width={20} height={20} alt="" />
            </button>
            <input ref={fileRef} type="file" accept="image/*" className={s.file} onChange={onFile} tabIndex={-1} aria-hidden="true" />
          </div>
        </div>
        {flashFx && <div className={s.flashFx} aria-hidden="true" />}
      </Screen>
      <Outlet />
    </>
  );
}
