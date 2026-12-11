/**
 * Unit tests for src/lib/energy.ts
 * Run with: node --test src/lib/*.test.ts
 *
 * Written with IBM Bob. Bob's review flagged three issues; status:
 *   BUG-1  planShift ordered packs by letter, not by hours as documented → fixed in energy.ts
 *   BUG-2  planShift said "covers the whole shift" with no usable packs → fixed in energy.ts
 *   BUG-3  "demo comment is wrong" → not a bug: the comment uses the seeded health values (91/96/74%);
 *          the test below now uses the real demo seed and matches it
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  BASE_HOURS,
  BASE_WH,
  CHARGE_PCT_PER_HOUR,
  MPH,
  RESERVE,
  chargesByWeek,
  coldFactor,
  fullHours,
  hoursLeft,
  milesLeft,
  minutesToFull,
  planShift,
  replaceAround,
} from "./energy.ts";

import type { Battery, LogEntry } from "../state/types.ts";
import { createSeed } from "../state/seed.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** A healthy, full 624 Wh (48 V × 13 Ah) pack at mild temperature. */
function makePack(overrides: Partial<Battery> = {}): Battery {
  return {
    id: "A",
    level: 100,
    health: 100,
    capacityAh: 13,
    voltage: 48,
    status: "ok",
    made: "2024-01",
    safetyMark: "UL 2849",
    chargeCount: 0,
    inUseSince: "2024-01-01",
    drainingFaster: false,
    ...overrides,
  };
}

const MILD_F = 70; // °F — coldFactor returns 1

// ---------------------------------------------------------------------------
// coldFactor
// ---------------------------------------------------------------------------

describe("coldFactor", () => {
  it("returns 0.8 at exactly 32°F", () => {
    assert.equal(coldFactor(32), 0.8);
  });

  it("returns 0.8 below 32°F (e.g. 0°F)", () => {
    assert.equal(coldFactor(0), 0.8);
  });

  it("returns 0.9 between 33°F and 45°F (inclusive at 45)", () => {
    assert.equal(coldFactor(33), 0.9);
    assert.equal(coldFactor(44), 0.9);
    assert.equal(coldFactor(45), 0.9);
  });

  it("returns 1 in the mild range (46°F – 94°F)", () => {
    assert.equal(coldFactor(46), 1);
    assert.equal(coldFactor(MILD_F), 1);
    assert.equal(coldFactor(94), 1);
  });

  it("returns 0.92 at exactly 95°F and above", () => {
    assert.equal(coldFactor(95), 0.92);
    assert.equal(coldFactor(110), 0.92);
  });
});

// ---------------------------------------------------------------------------
// fullHours
// ---------------------------------------------------------------------------

describe("fullHours", () => {
  it("returns BASE_HOURS for a standard 624 Wh pack at 100% health, mild weather", () => {
    assert.equal(fullHours(makePack(), MILD_F), BASE_HOURS);
  });

  it("scales linearly with pack size (1.5× energy → 1.5× hours)", () => {
    const bigPack = makePack({ capacityAh: 13, voltage: 72 }); // 936 Wh = 1.5 × 624
    assert.equal(fullHours(bigPack, MILD_F), BASE_HOURS * 1.5);
  });

  it("scales linearly with pack size (0.5× energy → 0.5× hours)", () => {
    const smallPack = makePack({ capacityAh: 13, voltage: 24 }); // 312 Wh = 0.5 × 624
    assert.equal(fullHours(smallPack, MILD_F), BASE_HOURS * 0.5);
  });

  it("falls back to size=1 when capacityAh is 0", () => {
    assert.equal(fullHours(makePack({ capacityAh: 0 }), MILD_F), BASE_HOURS);
  });

  it("falls back to size=1 when voltage is 0", () => {
    assert.equal(fullHours(makePack({ voltage: 0 }), MILD_F), BASE_HOURS);
  });

  it("scales with health: 80% health → 80% of BASE_HOURS", () => {
    assert.equal(fullHours(makePack({ health: 80 }), MILD_F), BASE_HOURS * 0.8);
  });

  it("applies 0.8 cold factor at 32°F", () => {
    assert.equal(fullHours(makePack(), 32), BASE_HOURS * 0.8);
  });

  it("applies 0.9 cold factor at 45°F", () => {
    assert.equal(fullHours(makePack(), 45), BASE_HOURS * 0.9);
  });

  it("applies 0.92 cold factor at 95°F", () => {
    assert.equal(fullHours(makePack(), 95), BASE_HOURS * 0.92);
  });

  it("applies 0.85 drain factor when drainingFaster=true", () => {
    assert.equal(fullHours(makePack({ drainingFaster: true }), MILD_F), BASE_HOURS * 0.85);
  });

  it("stacks health, cold, and drain factors multiplicatively", () => {
    // 80% health × 0.9 cold (45°F) × 0.85 draining
    const expected = BASE_HOURS * 0.8 * 0.9 * 0.85;
    assert.equal(fullHours(makePack({ health: 80, drainingFaster: true }), 45), expected);
  });

  it("confirms BASE_WH constant is 624", () => {
    // size = (13 × 48) / BASE_WH = 624 / BASE_WH, so fullHours should equal BASE_HOURS
    assert.equal(BASE_WH, 624);
  });
});

// ---------------------------------------------------------------------------
// hoursLeft — 20% reserve
// ---------------------------------------------------------------------------

describe("hoursLeft", () => {
  it("returns 0 when level equals RESERVE (20%)", () => {
    assert.equal(hoursLeft(makePack({ level: RESERVE }), MILD_F), 0);
  });

  it("returns 0 when level is below RESERVE", () => {
    assert.equal(hoursLeft(makePack({ level: 0 }), MILD_F), 0);
    assert.equal(hoursLeft(makePack({ level: 19 }), MILD_F), 0);
  });

  it("returns fullHours × 0.8 at 100% charge (80% usable)", () => {
    assert.equal(hoursLeft(makePack({ level: 100 }), MILD_F), BASE_HOURS * 0.8);
  });

  it("returns correct hours for a mid-level pack (level=50 → 30% usable)", () => {
    // (50 - 20) / 100 × BASE_HOURS = 0.3 × 6.25 = 1.875
    assert.equal(hoursLeft(makePack({ level: 50 }), MILD_F), 1.875);
  });

  it("accepts an explicit level override instead of b.level", () => {
    const pack = makePack({ level: 100 });
    assert.equal(hoursLeft(pack, MILD_F, 50), 1.875);
  });

  it("honours cold factor via fullHours (32°F, level=100 → 80% × BASE_HOURS × 0.8)", () => {
    assert.equal(hoursLeft(makePack({ level: 100 }), 32), BASE_HOURS * 0.8 * 0.8);
  });
});

// ---------------------------------------------------------------------------
// milesLeft
// ---------------------------------------------------------------------------

describe("milesLeft", () => {
  it("returns hoursLeft × MPH", () => {
    const pack = makePack({ level: 100 });
    assert.equal(milesLeft(pack, MILD_F), BASE_HOURS * 0.8 * MPH);
  });

  it("returns 0 when level is at the reserve", () => {
    assert.equal(milesLeft(makePack({ level: RESERVE }), MILD_F), 0);
  });

  it("confirms MPH constant is 7.4", () => {
    assert.equal(MPH, 7.4);
  });
});

// ---------------------------------------------------------------------------
// minutesToFull
// ---------------------------------------------------------------------------

describe("minutesToFull", () => {
  it("returns 0 for a full pack (level=100)", () => {
    assert.equal(minutesToFull(100), 0);
  });

  it("returns 0 when level exceeds 100 (clamps at 0)", () => {
    assert.equal(minutesToFull(110), 0);
  });

  it("returns the full charge time for an empty pack (level=0)", () => {
    // (100 / CHARGE_PCT_PER_HOUR) × 60
    assert.equal(minutesToFull(0), (100 / CHARGE_PCT_PER_HOUR) * 60);
  });

  it("returns half the full charge time for a half-full pack (level=50)", () => {
    assert.equal(minutesToFull(50), (50 / CHARGE_PCT_PER_HOUR) * 60);
  });

  it("confirms CHARGE_PCT_PER_HOUR constant is 22", () => {
    assert.equal(CHARGE_PCT_PER_HOUR, 22);
  });
});

// ---------------------------------------------------------------------------
// planShift
// ---------------------------------------------------------------------------

/** Minimal state wrapper for planShift. */
function makeShiftState(
  batteries: Battery[],
  shiftHours = 10,
  tempF = MILD_F,
) {
  const start = "08:00";
  // Encode shiftHours as HH:MM for the end time
  const endH = 8 + Math.floor(shiftHours);
  const endM = Math.round((shiftHours % 1) * 60);
  const end = `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
  return {
    batteries,
    shift: { start, end },
    weather: { tempF, updatedAt: "" },
  };
}

describe("planShift", () => {
  it("returns covered=0 and short=shiftHours when there are no usable packs", () => {
    const state = makeShiftState([
      makePack({ id: "A", status: "stopped" }),
      makePack({ id: "B", status: "recalled" }),
    ]);
    const plan = planShift(state);
    assert.equal(plan.items.length, 0);
    assert.equal(plan.covered, 0);
    assert.equal(plan.short, 10);
    assert.equal(plan.shiftHours, 10);
  });

  // BUG-2 (fixed): with no usable packs the advice must not say the shift is covered.
  it("says no battery is ready when no packs are usable", () => {
    const state = makeShiftState([makePack({ id: "A", status: "stopped" })]);
    const plan = planShift(state);
    assert.equal(plan.short, 10);
    assert.equal(plan.adviceKind, "short");
    assert.equal(plan.advice, "No battery ready to ride. Add one or check your packs");
    assert.equal(plan.focusId, undefined);
  });

  it("includes all 'watch' status packs in the plan", () => {
    const state = makeShiftState([
      makePack({ id: "A", status: "watch", level: 80 }),
      makePack({ id: "B", status: "watch", level: 60 }),
    ]);
    const plan = planShift(state);
    assert.equal(plan.items.length, 2);
  });

  it("excludes stopped, recalled, and retired packs", () => {
    const state = makeShiftState([
      makePack({ id: "A", status: "ok", level: 80 }),
      makePack({ id: "B", status: "stopped" }),
      makePack({ id: "C", status: "recalled" }),
      makePack({ id: "D", status: "retired" }),
    ]);
    const plan = planShift(state);
    assert.equal(plan.items.length, 1);
    assert.equal(plan.items[0].battery.id, "A");
  });

  it("returns short=0 and adviceKind='ok' for a 0-hour shift", () => {
    const state = makeShiftState([makePack({ id: "A", level: 80 })], 0);
    const plan = planShift(state);
    assert.equal(plan.shiftHours, 0);
    assert.equal(plan.short, 0);
    assert.equal(plan.adviceKind, "ok");
  });

  it("caps covered at shiftHours when packs together exceed the shift", () => {
    // Two full packs → 10 h of range, 4-hour shift
    const state = makeShiftState(
      [makePack({ id: "A", level: 100 }), makePack({ id: "B", level: 100 })],
      4,
    );
    const plan = planShift(state);
    assert.equal(plan.covered, 4);
    assert.equal(plan.short, 0);
  });

  it("returns short > 0 and adviceKind='short' when packs are well short of the shift", () => {
    // A at 60% → 2.5 h, B at 40% → 1.25 h → 1 h (rounded down to the half hour), combined 3.5 h vs 10 h shift
    const state = makeShiftState([
      makePack({ id: "A", level: 60 }),
      makePack({ id: "B", level: 40 }),
    ]);
    const plan = planShift(state);
    assert.equal(plan.short, 6.5); // 10 - 3.5
    assert.equal(plan.adviceKind, "short");
    assert.ok(plan.advice.includes("short"));
  });

  it("returns adviceKind='charge' when shift is covered with ≤3 h to spare after charging", () => {
    // A at 92%, B at 60% at 32°F
    // A: (72/100)×(6.25×0.8) = 3.6 → 3.5 (down to the half hour)
    // B: (40/100)×(6.25×0.8) = 2.0 → 2.0, total 5.5 vs 7h shift → short 1.5
    const state = {
      batteries: [makePack({ id: "A", level: 92 }), makePack({ id: "B", level: 60 })],
      shift: { start: "08:00", end: "15:00" },
      weather: { tempF: 32, updatedAt: "" },
    };
    const plan = planShift(state);
    assert.ok(plan.short > 0 && plan.short <= 3);
    assert.equal(plan.adviceKind, "charge");
  });

  it("demo seed at 31°F matches the energy.ts header (A 3 h, C 3.5 h, B 0.5 h; 7 of 10 h)", () => {
    const seed = createSeed();
    const plan = planShift({ ...seed, weather: { ...seed.weather, tempF: 31 } });
    const byId = Object.fromEntries(plan.items.map((x) => [x.battery.id, x.hours]));
    assert.equal(byId["A"], 3);
    assert.equal(byId["C"], 3.5);
    assert.equal(byId["B"], 0.5);
    assert.equal(plan.covered, 7);
    assert.equal(plan.short, 3);
    assert.equal(plan.advice, "Charge B at lunch to cover your shift");
  });

  // BUG-1 (fixed): most hours first, as documented.
  it("rides the pack with the most hours first", () => {
    const state = makeShiftState([
      makePack({ id: "A", level: 10 }), // fewer hours
      makePack({ id: "B", level: 90 }), // more hours
    ]);
    const plan = planShift(state);
    assert.equal(plan.items[0].battery.id, "B");
    assert.equal(plan.items[1].battery.id, "A");
  });

  it("keeps sticker order (A, B…) when hours are equal", () => {
    const state = makeShiftState([makePack({ id: "B", level: 80 }), makePack({ id: "A", level: 80 })]);
    const plan = planShift(state);
    assert.deepEqual(plan.items.map((x) => x.battery.id), ["A", "B"]);
  });

  it("places watch packs after ok packs regardless of hours", () => {
    const state = makeShiftState([
      makePack({ id: "A", status: "watch", level: 100 }), // watch, full
      makePack({ id: "B", status: "ok", level: 50 }),     // ok, half
    ]);
    const plan = planShift(state);
    assert.equal(plan.items[0].battery.id, "B"); // ok before watch
    assert.equal(plan.items[1].battery.id, "A");
  });

  it("focusId points to the emptiest usable pack when short > 0", () => {
    const state = makeShiftState([
      makePack({ id: "A", level: 60 }),
      makePack({ id: "B", level: 30 }), // emptiest
    ]);
    const plan = planShift(state);
    if (plan.short > 0) {
      assert.equal(plan.focusId, "B");
    }
  });

  it("shift longer than all packs: items include all usable packs", () => {
    const state = makeShiftState(
      [makePack({ id: "A", level: 60 }), makePack({ id: "B", level: 40 })],
      10,
    );
    const plan = planShift(state);
    assert.equal(plan.items.length, 2);
    assert.equal(plan.shiftHours, 10);
  });
});

// ---------------------------------------------------------------------------
// replaceAround
// ---------------------------------------------------------------------------

describe("replaceAround", () => {
  // Use noon UTC on the 15th to avoid timezone roll-overs that shift the local date
  // into the previous month/year (e.g. 2025-01-01T00:00:00Z = Dec 31 in UTC-5).
  const FROM = new Date("2025-01-15T12:00:00Z"); // local month=0 (Jan), year=2025 everywhere

  it("returns a date in the same month when health is exactly 70 (replacement threshold)", () => {
    const d = replaceAround(makePack({ health: 70 }), FROM);
    assert.equal(d.getFullYear(), 2025);
    assert.equal(d.getMonth(), 0); // January = 0
  });

  it("returns FROM when health is below 70 (already past threshold, clamped to 0 months)", () => {
    const d = replaceAround(makePack({ health: 65 }), FROM);
    assert.deepEqual(d, FROM);
  });

  it("normal decay: health=85 → 25 months ahead (at 0.6 pts/month)", () => {
    // (85 - 70) / 0.6 = 25 → setMonth(0 + 25) → February 2027
    const d = replaceAround(makePack({ health: 85 }), FROM);
    assert.equal(d.getFullYear(), 2027);
    assert.equal(d.getMonth(), 1); // February = 1 (Jan + 25 months)
  });

  it("draining faster: health=85 → 15 months ahead (at 1.0 pt/month)", () => {
    // (85 - 70) / 1.0 = 15 → setMonth(0 + 15) → April 2026
    const d = replaceAround(makePack({ health: 85, drainingFaster: true }), FROM);
    assert.equal(d.getFullYear(), 2026);
    assert.equal(d.getMonth(), 3); // April = 3 (Jan + 15 months)
  });

  it("draining faster shortens the replacement window vs normal decay", () => {
    const normal = replaceAround(makePack({ health: 85 }), FROM);
    const faster = replaceAround(makePack({ health: 85, drainingFaster: true }), FROM);
    assert.ok(faster < normal);
  });

  it("rounds to the nearest month (health=86.3 at normal rate)", () => {
    // (86.3 - 70) / 0.6 = 27.166… → rounds to 27 months
    const d = replaceAround(makePack({ health: 86.3 }), FROM);
    const expectedDate = new Date(FROM);
    expectedDate.setMonth(expectedDate.getMonth() + 27);
    assert.deepEqual(d, expectedDate);
  });
});

// ---------------------------------------------------------------------------
// chargesByWeek
// ---------------------------------------------------------------------------

describe("chargesByWeek", () => {
  // Reference point: a fixed "now" so windows are deterministic
  const NOW = new Date("2025-02-21T12:00:00Z");

  /**
   * Window layout relative to NOW:
   *   W1: 2025-01-24 < at ≤ 2025-01-31
   *   W2: 2025-01-31 < at ≤ 2025-02-07
   *   W3: 2025-02-07 < at ≤ 2025-02-14
   *   W4: 2025-02-14 < at ≤ 2025-02-21
   */

  it("always returns exactly 4 entries", () => {
    const result = chargesByWeek([], NOW);
    assert.equal(result.length, 4);
  });

  it("labels are W1 (oldest) through W4 (most recent)", () => {
    const result = chargesByWeek([], NOW);
    assert.deepEqual(
      result.map((w) => w.label),
      ["W1", "W2", "W3", "W4"],
    );
  });

  it("returns all-zero counts for an empty log", () => {
    const result = chargesByWeek([], NOW);
    result.forEach((w) => {
      assert.equal(w.count, 0);
      assert.equal(w.overnight, 0);
    });
  });

  it("counts only 'charge' log entries, ignores other types", () => {
    const log: LogEntry[] = [
      { id: "1", at: "2025-02-20T10:00:00Z", type: "charge" },
      { id: "2", at: "2025-02-20T10:00:00Z", type: "ride" },   // excluded
      { id: "3", at: "2025-02-20T10:00:00Z", type: "swap" },   // excluded
    ];
    const result = chargesByWeek(log, NOW);
    const w4 = result.find((w) => w.label === "W4")!;
    assert.equal(w4.count, 1);
  });

  it("places charges in the correct weekly bucket", () => {
    const log: LogEntry[] = [
      { id: "1", at: "2025-01-25T00:00:00Z", type: "charge" }, // W1
      { id: "2", at: "2025-02-05T00:00:00Z", type: "charge" }, // W2
      { id: "3", at: "2025-02-10T00:00:00Z", type: "charge" }, // W3
      { id: "4", at: "2025-02-20T00:00:00Z", type: "charge" }, // W4
      { id: "5", at: "2025-02-15T00:00:00Z", type: "charge" }, // W4
    ];
    const result = chargesByWeek(log, NOW);
    assert.equal(result[0].count, 1); // W1
    assert.equal(result[1].count, 1); // W2
    assert.equal(result[2].count, 1); // W3
    assert.equal(result[3].count, 2); // W4
  });

  it("counts overnight charges separately within the overnight field", () => {
    const log: LogEntry[] = [
      { id: "1", at: "2025-02-20T10:00:00Z", type: "charge", overnight: true },
      { id: "2", at: "2025-02-16T10:00:00Z", type: "charge", overnight: false },
      { id: "3", at: "2025-02-14T12:00:01Z", type: "charge", overnight: true }, // just inside W4 boundary
    ];
    const result = chargesByWeek(log, NOW);
    const w4 = result.find((w) => w.label === "W4")!;
    assert.equal(w4.count, 3);
    assert.equal(w4.overnight, 2);
  });

  it("excludes a charge exactly at the start boundary (uses > not >=)", () => {
    // 2025-01-24T12:00:00Z is exactly the start of W1 → should be excluded
    const log: LogEntry[] = [
      { id: "1", at: "2025-01-24T12:00:00Z", type: "charge" }, // at boundary: excluded
    ];
    const result = chargesByWeek(log, NOW);
    assert.equal(result[0].count, 0); // W1 should be 0
  });

  it("includes a charge exactly at the end boundary (uses <= not <)", () => {
    // 2025-02-21T12:00:00Z is exactly NOW (the end of W4)
    const log: LogEntry[] = [
      { id: "1", at: "2025-02-21T12:00:00Z", type: "charge" }, // at NOW: included
    ];
    const result = chargesByWeek(log, NOW);
    const w4 = result.find((w) => w.label === "W4")!;
    assert.equal(w4.count, 1);
  });
});

// ---------------------------------------------------------------------------
// Granite TTM forecast on the pack (replaceAround prefers a fresh one) and range-log points
// ---------------------------------------------------------------------------
import { rangePoint, ttmForecast, FORECAST_FRESH_MS } from "./energy.ts";

describe("replaceAround with a Granite TTM forecast", () => {
  const now = new Date(2026, 11, 10);
  const at = (msAgo: number) => new Date(now.getTime() - msAgo).toISOString();

  it("uses a fresh forecast's month", () => {
    const b = makePack({ health: 90, forecast: { replaceAround: "2027-03", at: at(86_400_000), model: "ttm", days: 180 } });
    const d = replaceAround(b, now);
    assert.equal(d.getFullYear(), 2027);
    assert.equal(d.getMonth(), 2);
  });

  it("ignores a forecast older than two weeks and falls back to the rule", () => {
    const stale = makePack({ health: 90, forecast: { replaceAround: "2027-03", at: at(FORECAST_FRESH_MS + 1), model: "ttm", days: 180 } });
    const rule = makePack({ health: 90 });
    assert.equal(ttmForecast(stale, now.getTime()), undefined);
    assert.equal(replaceAround(stale, now).getTime(), replaceAround(rule, now).getTime());
  });

  it("ignores a forecast without a month (no decline found)", () => {
    const b = makePack({ health: 90, forecast: { replaceAround: null, at: at(0), model: "ttm", days: 180 } });
    assert.equal(ttmForecast(b, now.getTime()), undefined);
  });

  it("never returns a month in the past", () => {
    const b = makePack({ forecast: { replaceAround: "2026-01", at: at(0), model: "ttm", days: 90 } });
    assert.ok(replaceAround(b, now).getTime() >= now.getTime());
  });
});

describe("rangePoint", () => {
  it("is GPS miles over the share of the pack used", () => {
    assert.equal(rangePoint(10, 40, MILD_F), 25);
  });
  it("scales a freezing-day reading back up to mild weather", () => {
    assert.equal(rangePoint(8, 40, 30), 25); // 20 mi per full charge at 0.8 cold factor → 25 mild
  });
});

describe("plan hours never exceed the ride countdown", () => {
  it("rounds each pack down to the half hour", () => {
    const seed = createSeed();
    for (const tempF of [20, 31, 42, 50, 70]) {
      const plan = planShift({ ...seed, weather: { ...seed.weather, tempF } });
      for (const it of plan.items) assert.ok(it.hours <= hoursLeft(it.battery, tempF) + 1e-9, `${it.battery.id} at ${tempF}°F`);
    }
  });
});
