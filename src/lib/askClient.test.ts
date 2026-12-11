/**
 * Tests that prove what the AI model can and cannot see from the client side.
 *
 * buildContext() is the single gate between the full app state and the network.
 * These tests use the full demo seed (createSeed) which contains every PII field:
 * name "Ana R.", borough "Brooklyn", charge-place values ("home"/"work"),
 * model numbers, charger specs, GPS permission state, retired battery IDs/names,
 * log notes, and notification bodies.
 *
 * None of that may appear in the value returned by buildContext().
 *
 * NOTE ON IMPORTS
 * askClient.ts was written for Vite (extensionless imports, import.meta.env).
 * It cannot be imported directly by the Node test runner without the custom
 * test-loader.mjs that adds .ts extensions to bare-extension relative imports.
 * Run via:  node --loader ./test-loader.mjs --test src/lib/askClient.test.ts
 * The package.json "test" script already includes this loader.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { buildContext } from "./askClient.ts";
import { createSeed } from "../state/seed.ts";

// ── Shared fixture ────────────────────────────────────────────────────────────

const SEED = createSeed();
const CTX = buildContext(SEED);
const CTX_JSON = JSON.stringify(CTX);

// ── 1. Exact top-level key set ────────────────────────────────────────────────
//
// This is the most important test: if a new field is added to buildContext(),
// this test fails immediately, forcing a deliberate privacy review before merging.

describe("buildContext — exact top-level keys", () => {
  it("contains exactly the expected set of top-level keys, nothing more", () => {
    const keys = Object.keys(CTX).sort();
    assert.deepEqual(keys, [
      "batteries",
      "language",
      "plan",
      "recentOvernightCharges",
      "session",
      "shift",
      "tempF",
      "units",
    ]);
  });
});

// ── 2. Exact battery-level key set ───────────────────────────────────────────

describe("buildContext — exact battery-level keys", () => {
  it("each battery entry contains exactly the expected keys, nothing more", () => {
    // The seed has 3 non-retired batteries (A, B, C); OA and OB are retired → excluded.
    assert.ok(CTX.batteries.length > 0, "expected at least one battery");
    for (const b of CTX.batteries) {
      const keys = Object.keys(b).sort();
      assert.deepEqual(
        keys,
        [
          "chargeCount",
          "drainingFaster",
          "health",
          "hoursLeft",
          "id",
          "level",
          "made",
          "milesPerFullCharge",
          "recalled",
          "replaceAround",
          "safetyMark",
          "status",
        ],
        `battery ${b.id} has unexpected keys: ${keys.join(", ")}`,
      );
    }
  });
});

// ── 3. Rider name never reaches the model ────────────────────────────────────

describe("buildContext — name", () => {
  it("does not include the rider's name (settings.name = 'Ana R.')", () => {
    assert.ok(!CTX_JSON.includes("Ana"), "name 'Ana' found in context");
    assert.ok(!CTX_JSON.includes("R."), "surname initial found in context");
  });
});

// ── 4. Borough / location never reach the model ──────────────────────────────

describe("buildContext — location data", () => {
  it("does not include the borough (settings.borough = 'Brooklyn')", () => {
    assert.ok(!CTX_JSON.includes("Brooklyn"), "borough found in context");
  });

  it("does not include GPS coordinates or lat/lon fields", () => {
    // createSeed sets permissions.location: false, so no GPS data exists in state,
    // but we also confirm it structurally: no latitude, longitude, coords, or coordinate pairs.
    assert.ok(!/"lat"/.test(CTX_JSON), "'lat' field found in context");
    assert.ok(!/"lon"/.test(CTX_JSON), "'lon' field found in context");
    assert.ok(!CTX_JSON.includes("latitude"), "'latitude' found in context");
    assert.ok(!CTX_JSON.includes("longitude"), "'longitude' found in context");
    assert.ok(!CTX_JSON.includes("coords"), "'coords' found in context");
  });

  it("does not include weather.place (the city/borough used for the temperature lookup)", () => {
    // weather.place is "near you" or "Brooklyn" or "New York City" — all excluded.
    assert.ok(!("place" in (CTX as unknown as Record<string, unknown>)), "weather.place found at top level");
    assert.ok(!CTX_JSON.includes("near you"), "'near you' found in context");
    assert.ok(!CTX_JSON.includes("New York"), "city name found in context");
  });
});

// ── 5. Charge-place values ("home" / "work") never reach the model ───────────
//
// The log contains charge entries with place: "home" and place: "work".
// recentOvernightCharges is a plain count; no place values may flow through.

describe("buildContext — charge place values", () => {
  it("recentOvernightCharges is a number, not log entries", () => {
    assert.equal(typeof CTX.recentOvernightCharges, "number");
  });

  it("does not include raw log entries", () => {
    assert.ok(!CTX_JSON.includes('"at"'), "log 'at' timestamps found in context");
    assert.ok(!CTX_JSON.includes('"type"'), "log 'type' field found in context");
    assert.ok(!CTX_JSON.includes('"fromLevel"'), "log 'fromLevel' found in context");
  });

  it("does not include the word 'home' or 'work' as place values", () => {
    // These appear in the seed log as charge place values.
    // They must not appear as JSON string values in the context.
    assert.ok(!/"home"/.test(CTX_JSON), "place value 'home' found in context");
    assert.ok(!/"work"/.test(CTX_JSON), "place value 'work' found in context");
  });
});

// ── 6. Ride route / GPS data never reaches the model ─────────────────────────

describe("buildContext — route and ride data", () => {
  it("does not include ride miles from individual log entries", () => {
    assert.ok(!CTX_JSON.includes('"miles"'), "'miles' field from log found in context");
    assert.ok(!CTX_JSON.includes("milesFrom"), "'milesFrom' found in context");
  });

  it("does not include GPS waypoints or route data", () => {
    assert.ok(!CTX_JSON.includes("route"), "'route' found in context");
    assert.ok(!CTX_JSON.includes("waypoint"), "'waypoint' found in context");
    assert.ok(!CTX_JSON.includes("gps"), "'gps' found in context");
    assert.ok(!CTX_JSON.includes("GPS"), "'GPS' found in context");
  });
});

// ── 7. Free-text fields never reach the model ────────────────────────────────

describe("buildContext — free-text fields", () => {
  it("does not include log entry notes (e.g. 'Left plugged in after full')", () => {
    assert.ok(!CTX_JSON.includes("Left plugged"), "log note found in context");
  });

  it("does not include battery model numbers (e.g. 'EB-4813')", () => {
    assert.ok(!CTX_JSON.includes("EB-4813"), "battery model number found in context");
  });

  it("does not include notification titles or bodies", () => {
    assert.ok(!CTX_JSON.includes("n2"), "notification id found in context");
    assert.ok(!CTX_JSON.includes("drains faster"), "notification body found in context");
  });

  it("does not include ask message history (question text typed by the rider)", () => {
    // ask history is sent separately in the POST body, not in context.
    // The context object itself must not contain it.
    assert.ok(!("ask" in (CTX as unknown as Record<string, unknown>)), "'ask' field found in context");
    assert.ok(!("askQueue" in (CTX as unknown as Record<string, unknown>)), "'askQueue' field found in context");
  });
});

// ── 8. Sensitive battery fields never reach the model ────────────────────────

describe("buildContext — sensitive battery fields", () => {
  it("does not include charger spec (outputV, outputA)", () => {
    assert.ok(!CTX_JSON.includes("outputV"), "'outputV' found in context");
    assert.ok(!CTX_JSON.includes("outputA"), "'outputA' found in context");
  });

  it("does not include inUseSince date", () => {
    assert.ok(!CTX_JSON.includes("inUseSince"), "'inUseSince' found in context");
  });

  it("does not include retired batteries (OA, OB)", () => {
    for (const b of CTX.batteries) {
      assert.ok(b.status !== "retired", `retired battery ${b.id} included in context`);
    }
    assert.ok(!CTX_JSON.includes('"OA"'), "retired battery 'OA' found in context");
    assert.ok(!CTX_JSON.includes('"OB"'), "retired battery 'OB' found in context");
  });

  it("does not include battery nickname/name field", () => {
    assert.ok(!CTX_JSON.includes('"name"'), "'name' field found in context");
    assert.ok(!CTX_JSON.includes("Old A"), "retired name 'Old A' found in context");
    assert.ok(!CTX_JSON.includes("Old B"), "retired name 'Old B' found in context");
  });

  it("does not include lastSafetyCheck timestamps", () => {
    assert.ok(!CTX_JSON.includes("lastSafetyCheck"), "'lastSafetyCheck' found in context");
  });

  it("does not include recall details (notice text, maker, announcedAt)", () => {
    assert.ok(!CTX_JSON.includes("notice"), "recall notice text found in context");
    assert.ok(!CTX_JSON.includes("announcedAt"), "recall announcedAt found in context");
  });
});

// ── 9. Session shape ──────────────────────────────────────────────────────────

describe("buildContext — session", () => {
  it("session is a plain string kind ('idle'/'riding'/'charging'), not the full session object", () => {
    // The full session object has batteryId, startedAt, startLevel — all excluded.
    assert.equal(typeof CTX.session, "string");
    assert.ok(["idle", "riding", "charging"].includes(CTX.session as string));
  });
});

// ── 10. Structural integrity ──────────────────────────────────────────────────

describe("buildContext — structural integrity", () => {
  it("plan has exactly {covered, short, advice}", () => {
    const planKeys = Object.keys(CTX.plan).sort();
    assert.deepEqual(planKeys, ["advice", "covered", "short"]);
  });

  it("shift has exactly {start, end}", () => {
    const shiftKeys = Object.keys(CTX.shift).sort();
    assert.deepEqual(shiftKeys, ["end", "start"]);
  });

  it("tempF is a finite number", () => {
    assert.equal(typeof CTX.tempF, "number");
    assert.ok(isFinite(CTX.tempF));
  });

  it("units is 'mi' or 'km'", () => {
    assert.ok(CTX.units === "mi" || CTX.units === "km");
  });

  it("language is a BCP-47 code string", () => {
    assert.equal(typeof CTX.language, "string");
    assert.ok(CTX.language.length > 0 && CTX.language.length <= 5);
  });
});
