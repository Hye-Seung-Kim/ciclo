/**
 * Shared Ciclo UI. Screens compose these; flow-specific pieces live next to each screen.
 * Icons are the Figma SVG exports in /public/icons (use <Icon name="…" />).
 */
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useNow } from "../state/hooks";
import s from "./ui.module.css";
import { overlayOnScreen, prefersReducedMotion, SHEET_EXIT_MS, useOverlayMark } from "./motion";
import { cx } from "./cx";


/**
 * The Ciclo orb (Figma "Ciclo orb": four blurred colour blobs on a white disc), drawn inline so the blobs can drift
 * slowly on their own paths: the gradient moves like liquid. `solid` is the fully opaque variant (first days).
 */
export function Orb({ size = 44, solid = false, className }: { size?: number; solid?: boolean; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const o = solid ? 1 : 0.9;
  return (
    <svg className={cx(s.orb, className)} width={size} height={size} viewBox="0 0 44 44" aria-hidden="true">
      <defs>
        <clipPath id={`oc${id}`}>
          <circle cx="22" cy="22" r="22" />
        </clipPath>
        <filter id={`ob${id}`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3.52" />
        </filter>
        <filter id={`ow${id}`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="2.64" />
        </filter>
      </defs>
      <g clipPath={`url(#oc${id})`}>
        <rect width="44" height="44" fill="#fff" />
        <g className={s.orbSwirl}>
          <g filter={`url(#ob${id})`}>
            <circle className={s.orbB1} cx="24.2" cy="4.4" r="17.6" fill="#8CA2FF" fillOpacity={o} />
            <circle className={s.orbB2} cx="39.6" cy="22" r="17.6" fill="#2E5BFF" fillOpacity={o} />
            <circle className={s.orbB3} cx="7.7" cy="34.1" r="18.7" fill="#BCC8FF" fillOpacity={solid ? 1 : 0.95} />
          </g>
          <circle className={s.orbB4} cx="19.58" cy="20.9" r="9.9" fill="#fff" fillOpacity="0.8" filter={`url(#ow${id})`} />
        </g>
      </g>
    </svg>
  );
}

export function Icon({ name, size = 20, className, alt = "" }: { name: string; size?: number; className?: string; alt?: string }) {
  return <img src={`/icons/${name}.svg`} width={size} height={size} className={className} alt={alt} aria-hidden={alt ? undefined : true} />;
}

/** Desktop-frame status bar. Shows the real local time (on a phone the OS status bar is used instead). */
export function StatusBar({ dark = false }: { dark?: boolean }) {
  const now = useNow(15_000);
  const time = new Date(now).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?[AP]M$/i, "");
  const bars = [
    { l: 300, t: 26, h: 4 },
    { l: 305, t: 24, h: 6 },
    { l: 310, t: 22, h: 8 },
    { l: 315, t: 20, h: 10 },
  ];
  return (
    <div className={cx("status-bar", s.statusBar, dark && s.statusBarDark)} aria-hidden="true">
      <span className={s.statusTime}>{time}</span>
      <span className={s.statusBars}>
        {bars.map((b) => (
          <span key={b.l} style={{ left: b.l, top: b.t, height: b.h, borderRadius: b.h / 2 }} />
        ))}
      </span>
      <span className={s.statusBattery} />
    </div>
  );
}

const TABS = [
  { to: "/today", label: "Today", icon: "tab-home" },
  { to: "/calendar", label: "Calendar", icon: "tab-cal" },
  { to: "/batteries", label: "Batteries", icon: "tab-battery" },
  { to: "/ask", label: "Ask", icon: "tab-spark" },
  { to: "/me", label: "Me", icon: "tab-user" },
] as const;

export function TabBar() {
  const { pathname } = useLocation();
  return (
    <nav className={s.tabBar} aria-label="Main">
      {TABS.map((t) => {
        const on = pathname === t.to || pathname.startsWith(t.to + "/");
        return (
          <Link key={t.to} to={t.to} className={cx(s.tab, on && s.tabActive)} aria-current={on ? "page" : undefined}>
            <img src={`/icons/${t.icon}${on ? "-on" : ""}.svg`} alt="" width={24} height={24} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * A full screen: scrollable content with the Figma padding (62 top / 20 sides / 120 bottom),
 * optional tab bar, and the desktop-frame status bar.
 */
export function Screen({
  children,
  tabBar = true,
  dark = false,
  statusDark,
  className,
  contentClassName,
  overlay,
}: {
  children: ReactNode;
  tabBar?: boolean;
  dark?: boolean;
  statusDark?: boolean;
  className?: string;
  contentClassName?: string;
  /** Sheets/dialogs rendered above the screen. */
  overlay?: ReactNode;
}) {
  // A page entrance plays when the page replaces another page, not when a sheet over it opens or closes.
  const [enter] = useState(() => !overlayOnScreen());
  return (
    <>
      <main className={cx(s.screen, dark && s.dark, className)}>
        <div className={cx(s.content, !tabBar && s.contentNoTab, enter && s.enter, contentClassName)}>{children}</div>
      </main>
      <StatusBar dark={statusDark ?? dark} />
      {tabBar && <TabBar />}
      {overlay}
    </>
  );
}

export function TopBar({ title, right, onBack }: { title?: ReactNode; right?: ReactNode; onBack?: () => void }) {
  const navigate = useNavigate();
  return (
    <div className={s.topBar}>
      <button className={s.back} onClick={onBack ?? (() => navigate(-1))} aria-label="Back">
        <img src="/icons/back.svg" alt="" width={20} height={20} />
      </button>
      {title != null && <h1 className={s.topTitle}>{title}</h1>}
      {right && <div className={s.topRight}>{right}</div>}
    </div>
  );
}

export function Card({ children, className, as: As = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "button" } & Record<string, unknown>) {
  return (
    <As className={cx(s.card, className)} {...rest}>
      {children}
    </As>
  );
}

type BtnVariant = "primary" | "secondary" | "soft" | "danger" | "ink";
export function Button({ variant = "primary", className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  const v = { primary: s.primary, secondary: s.secondary, soft: s.soft, danger: s.dangerBtn, ink: s.inkBtn }[variant];
  return <button type="button" className={cx(s.btn, v, className)} {...rest} />;
}

export function TextButton({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={cx(s.link, className)} {...rest} />;
}

export function BatteryBadge({ letter, light = false, className }: { letter: string; light?: boolean; className?: string }) {
  return (
    <span className={cx(s.badge, light && s.badgeLight, className)} aria-label={`Battery ${letter}`}>
      {letter.replace(/-.*/, "").slice(0, 2)}
    </span>
  );
}

export function LevelBar({ value, caution = false, className }: { value: number; caution?: boolean; className?: string }) {
  return (
    <div className={cx(s.level, className)} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
      <div className={cx(s.levelFill, caution && s.levelCaution)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div className={s.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={o.value === value} className={cx(s.segment, o.value === value && s.segmentOn)} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} className={cx(s.toggle, on && s.toggleOn)} onClick={() => onChange(!on)} />;
}

export function Row({
  icon,
  leading,
  title,
  sub,
  trailing,
  chevron = false,
  onClick,
  className,
}: {
  icon?: string;
  leading?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  trailing?: ReactNode;
  chevron?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const body = (
    <>
      {icon && <img src={`/icons/${icon}.svg`} className={s.rowIcon} alt="" />}
      {leading}
      <span className={s.rowText}>
        <span className={s.rowTitle}>{title}</span>
        {sub && <span className={s.rowSub}>{sub}</span>}
      </span>
      {trailing}
      {chevron && <img src="/icons/chev-row.svg" className={s.rowChev} alt="" />}
    </>
  );
  return onClick ? (
    <button type="button" className={cx(s.row, className)} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className={cx(s.row, className)}>{body}</div>
  );
}

export function Divider() {
  return <div className={s.divider} />;
}

/** Bottom sheet over the current screen (Figma "Sheet": white, 20px top radius, close button top-right). */
export function Sheet({ children, onClose, dark = false, label, className }: { children: ReactNode; onClose: () => void; dark?: boolean; label: string; className?: string }) {
  useOverlayMark();
  // Replacing another sheet (onboarding steps): crossfade in place instead of sliding up again.
  const [swap] = useState(overlayOnScreen);
  const [closing, setClosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Close (X or tap outside) slides back down the way it came, then leaves the route.
  const close = () => {
    if (closing) return;
    if (prefersReducedMotion()) return onClose();
    setClosing(true);
    timer.current = setTimeout(onClose, SHEET_EXIT_MS);
  };
  return (
    <>
      <div className={cx(s.dim, swap && s.dimStay, closing && s.dimOut)} onClick={close} />
      <div className={cx(s.sheet, dark && s.sheetDark, swap && s.sheetSwap, closing && s.sheetOut, className)} role="dialog" aria-modal="true" aria-label={label}>
        <button className={s.close} onClick={close} aria-label="Close">
          <img src="/icons/x.svg" alt="" width={16} height={16} />
        </button>
        {children}
      </div>
    </>
  );
}

/** Centered dialog (M2 Delete history). */
export function Dialog({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  useOverlayMark();
  return (
    <>
      <div className={s.dim} onClick={onClose} />
      <div className={s.dialog} role="alertdialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </>
  );
}
