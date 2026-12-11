# Ciclo build notes (for everyone implementing screens)

Figma file: `x4RgvSLLWO4fJE1G5VwDku` (IBM Challenge · section "Ciclo · UI", node 3066:214).
Every screen is a 393 × 852 frame. Implement each one from `get_design_context` on its node id.

## Stack and conventions
- React 19 + TypeScript + Vite, react-router-dom v7. **No Tailwind.** Styles are CSS Modules next to each screen (`Foo.module.css`) using the tokens in `src/index.css` (`var(--color-ink)`, `--color-brand`, `--color-card`, `--color-line`, `--color-fill-soft`, `--color-surface`, `--color-text-secondary`, `--color-text-muted`, `--color-caution`, `--color-caution-text`, `--color-brand-tint`, `--color-brand-3`, `--color-brand-4`, `--color-dim`). Global text classes: `t-display`, `t-large`, `t-title`, `t-headline`, `t-body`, `t-body-m`, `t-sub`, `t-sub-m`, `t-caption`, `t-micro`, plus `c-secondary`, `c-muted`, `c-brand`, `c-caution`.
- Shared components in `src/ui/index.tsx` (do not edit; ask the lead if something is missing):
  `Screen` (scroll container, Figma padding, status bar, tab bar; `tabBar={false}` for screens without it; `dark` for dark screens),
  `TopBar` (Back button + 20px title), `Card`, `Button` (primary / secondary / soft / danger / ink), `TextButton` (blue link),
  `BatteryBadge`, `LevelBar`, `Segmented`, `Toggle`, `Row` (icon, title, sub, chevron), `Divider`,
  `Sheet` (dim + bottom sheet + close button), `Dialog`, `Icon`, `cx`.
- Icons: Figma SVG exports in `public/icons/` (use `<Icon name="clock" />` or `<img src="/icons/x.svg">`). Already there: back, x, chev, chev-row, clock, info, pulse, snow, spark-brand, ciclo-orb, shift-hours, tab-*. Download any other asset from `get_design_context` into `public/icons/<flow>-<name>.svg` (or `public/img/`) with curl. Asset URLs only work under the prefix they were returned with. Never reference figma.com URLs at runtime.
- Do **not** render the Figma status bar or tab bar yourself: `Screen` does it. Do not hardcode 393px widths; use full width with the 20px side padding from `Screen`.
- Sheets (frames that show a grey wireframe behind a dim + sheet) render **over the real parent screen**: `<><ParentScreen /><Sheet …/></>`. The grey rectangles in Figma are placeholders for "the screen behind".
- State: `const { state, actions } = useCiclo()` from `src/state/store.tsx`; types in `src/state/types.ts`; energy maths in `src/lib/energy.ts` (`planShift`, `hoursLeft`, `liveLevel`, `minutesToFull`, `milesPerFullCharge`, `replaceAround`, `chargesByWeek`…); formatting in `src/lib/format.ts`. Use `useNow()` for live timers. Show real values from state, not the Figma sample numbers (the seed reproduces the Figma numbers).
- Copy: use the Figma text. Values that come from data are computed.
- Accessibility: real `<button>`s and links, labels on icon-only buttons, headings in order.

## Routes (paths are fixed: other flows link to them)

| Code | Frame | Node | Path |
|---|---|---|---|
| O1 | Welcome | 3066:345 | `/welcome` |
| O2 | Permissions (sheet over a placeholder) | 3066:381 | `/onboarding/permissions` |
| O3 | Scan battery label (camera) | 3066:425 | `/onboarding/scan` |
| O3b | Type it in | 3124:878 | `/onboarding/type` |
| O3c | Scan failed (sheet) | 3139:824 | `/onboarding/scan-failed` |
| O4 | Check what we read (sheet) | 3066:470 | `/onboarding/check` |
| O5 | Battery history (sheet) | 3068:30 | `/onboarding/history` |
| O6 | Charger check (sheet) | 3068:78 | `/onboarding/charger` |
| O7 | Battery ready (sheet) | 3068:121 | `/onboarding/ready` |
| O8 | No safety mark (sheet) | 3068:171 | `/onboarding/no-mark` |
| H0 | Today · first days | 3135:700 | `/today` when in the learning week (`?view=first-days` forces it) |
| H1 | Today | 3068:212 | `/today` (idle) |
| H2 | Today · riding (Card view) | 3068:312 | `/today` while `session.kind === "riding"` |
| H3 | Today · charging | 3068:397 | `/today` while `session.kind === "charging"` |
| H4 | Start charging (sheet) | 3068:459 | `/today/charge` |
| H5 | Today · riding map | 3081:400 | `/today/map` |
| H6 | Your riding pattern | 3081:479 | `/today/pattern` |
| H7 | Edit shift (sheet) | 3088:458 | `/today/shift` |
| H8 | Swap battery (sheet) | 3088:493 | `/today/swap` |
| H9 | Log a bump (sheet) | 3088:528 | `/today/bump` |
| H10 | Full · unplug now | 3124:549 | `/today/full` |
| H11 | Location off (sheet) | 3124:579 | `/today/location-off` |
| H12 | Shift done | 3124:613 | `/today/done` |
| H13 | Cold weather tips (sheet) | 3135:786 | `/today/cold` |
| B1 | Batteries | 3070:161 | `/batteries` |
| B2 | Battery detail | 3070:242 | `/batteries/:id` |
| B3 | Safety check | 3070:342 | `/batteries/:id/safety-check` |
| B4 | Stop using B | 3088:567 | `/batteries/:id/stop` |
| B5 | Battery report | 3118:690 | `/batteries/:id/report` |
| B6 | Charge log | 3124:684 | `/batteries/:id/charges` |
| B7 | Label and charger | 3124:769 | `/batteries/:id/label` |
| B8 | Recall · Battery C | 3136:781 | `/batteries/:id/recall` |
| B9 | Replace B (sheet) | 3136:842 | `/batteries/:id/replace` |
| B10 | Battery settings | 3136:884 | `/batteries/:id/settings` |
| B11 | Add battery | 3143:885 | `/batteries/add` |
| B12 | Return old battery | 3148:974 | `/batteries/:id/return` |
| B13 | Compare batteries | 3152:1088 | `/batteries/compare` |
| B14 | How we estimate (sheet) | 3189:1131 | `/batteries/:id/how` |
| C0 | Calendar · Summary | 3118:498 | `/calendar` |
| C1 | Calendar · month | 3070:402 | `/calendar/month` |
| C1b | Calendar · History | 3118:604 | `/calendar/history` |
| C2 | Get ready for B | 3070:635 | `/calendar/get-ready/:id` |
| C3 | How to replace B | 3070:692 | `/calendar/replace/:id` |
| C4 | Past batteries | 3070:750 | `/calendar/past` |
| C5 | Day · Dec 8 | 3143:1048 | `/calendar/day/:date` (YYYY-MM-DD) |
| A0–A4 | Ask (start, conversation, safety, thinking, offline) | 3133:755, 3073:338, 3135:825, 3139:871, 3143:968 | `/ask` (states of one screen) |
| M1 | Me | 3073:398 | `/me` |
| M2 | Delete history (dialog) | 3124:851 | `/me/delete` |
| M3 | Language | 3139:937 | `/me/language` |
| N3 | Notifications | 3135:891 | `/me/notifications` |
| N1 | Lock screen · alerts | 3073:494 | `/demo/lock` (simulated, for the presentation) |
| N2 | Lock screen · charging | 3143:1151 | `/demo/lock-charging` |
| — | Demo scenes (for recording the presentation) | — | `/demo`: scene 1 (empty phone, sample labels), 2 (demo rider, 31°F), 3 (demo rider + Granite TTM) |
| — | Labels to scan with a real camera | — | `/demo/labels` (fictional battery and charger labels) |
| — | Title card for the video | — | `/demo/card?t=Title&s=Subtitle` |

Prototype links worth keeping (from Figma): O1 Let's start → O2 → O3 (shutter) → O4 → O5 → O6 → O7 → H0.
H1 Start ride → riding; Charge → H4; "Your riding pattern" → H6. H2 card → H5 map, map toggle → H2. H4 Start charging → H3.
B1 Compare → B13; add row → B11; battery row → B2. B2: time cost → B13, "How we estimate" → B14, rows → B6 / B3 / B5.
B8 button → B1. B9 → B12. B11 scan row → O3 (scan flow, then back to batteries). B12 "Damaged" → B4, button → B1.
C1 day → C5; "Get ready" row → C2. A0 suggested rows → A3 thinking → A1 answer; offline row → A4; "Should I replace B" → B2.
N1 live activity → H10. N2 live activity → H10.
