/**
 * Tests that prove what the AI model can and cannot see from the server side.
 *
 * systemPrompt() / facts() receive only the sanitised context object produced
 * by buildContext() on the client. These tests verify:
 *
 *   a) The text assembled for the model contains none of the PII fields that
 *      buildContext() already excluded.
 *   b) The mandatory safety rules are present in every system prompt, regardless
 *      of the rider's language or battery configuration.
 *   c) The grounding facts include exactly the battery details the model needs
 *      and nothing else.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { systemPrompt, facts, type Ctx } from "./prompts.ts";

// ── Minimal helpers ───────────────────────────────────────────────────────────

function makeCtx(overrides: Partial<Ctx> = {}): Ctx {
  return {
    tempF: 72,
    units: "mi",
    language: "en",
    shift: { start: "09:00", end: "19:00" },
    session: "idle",
    plan: { covered: 10, short: 0, advice: "Your batteries cover the whole shift" },
    batteries: [
      {
        id: "A", level: 92, health: 91, status: "ok", safetyMark: "UL 2849",
        chargeCount: 96, made: "2025-08", drainingFaster: false,
        hoursLeft: 4.1, milesPerFullCharge: 34, replaceAround: "2029-11", recalled: false,
      },
      {
        id: "B", level: 41, health: 74, status: "watch", safetyMark: "UL 2849",
        chargeCount: 248, made: "2024-03", drainingFaster: true,
        hoursLeft: 0.8, milesPerFullCharge: 23, replaceAround: "2027-04", recalled: false,
      },
    ],
    recentOvernightCharges: 3,
    ...overrides,
  };
}

// ── 1. Mandatory safety rules in every system prompt ─────────────────────────

describe("systemPrompt — safety rules always present", () => {
  it("instructs the model to tell the rider to call 911", () => {
    const p = systemPrompt(makeCtx());
    assert.ok(p.includes("911"), "911 not found in system prompt");
  });

  it("instructs the model never to say a damaged battery is safe", () => {
    const p = systemPrompt(makeCtx());
    assert.ok(/damaged battery/i.test(p), "'damaged battery' rule not found in system prompt");
  });

  it("lists the thermal-runaway warning signs (smoke, fire, heat, swelling, hissing, burning smell)", () => {
    const p = systemPrompt(makeCtx());
    assert.ok(/smoke/i.test(p), "'smoke' not in system prompt");
    assert.ok(/fire/i.test(p), "'fire' not in system prompt");
    assert.ok(/heat/i.test(p), "'heat' not in system prompt");
    assert.ok(/swelling/i.test(p), "'swelling' not in system prompt");
    assert.ok(/hissing/i.test(p), "'hissing' not in system prompt");
    assert.ok(/burning smell/i.test(p), "'burning smell' not in system prompt");
  });

  it("instructs the model to recommend UL 2849 or UL 2271 certified packs", () => {
    const p = systemPrompt(makeCtx());
    assert.ok(p.includes("UL 2849"), "UL 2849 not found in system prompt");
    assert.ok(p.includes("UL 2271"), "UL 2271 not found in system prompt");
  });

  it("instructs the model never to suggest throwing lithium batteries in the trash", () => {
    const p = systemPrompt(makeCtx());
    assert.ok(/trash/i.test(p), "trash disposal warning not found");
  });

  it("instructs the model to get outside and move away from the battery", () => {
    const p = systemPrompt(makeCtx());
    assert.ok(/outside/i.test(p), "'outside' not found in system prompt");
    assert.ok(/move away/i.test(p), "'move away' not found in system prompt");
  });

  it("safety rules are present for a Korean-language rider too", () => {
    const p = systemPrompt(makeCtx({ language: "ko" }));
    assert.ok(p.includes("911"), "911 missing for ko language context");
    assert.ok(p.includes("UL 2849"), "UL 2849 missing for ko language context");
  });

  it("safety rules are present even when packs cover the whole shift", () => {
    const p = systemPrompt(makeCtx({ plan: { covered: 10, short: 0, advice: "All good" } }));
    assert.ok(p.includes("911"));
  });

  it("safety rules are present even with no batteries configured", () => {
    const p = systemPrompt(makeCtx({ batteries: [] }));
    assert.ok(p.includes("911"));
    assert.ok(p.includes("UL 2849"));
  });
});

// ── 2. PII absent from system prompt ─────────────────────────────────────────

describe("systemPrompt — no PII in model text", () => {
  it("does not include a rider name", () => {
    // Ctx has no name field — verify it's also not constructible by injecting one.
    const p = systemPrompt(makeCtx());
    assert.ok(!/Ana/i.test(p), "rider name 'Ana' found in prompt");
  });

  it("does not include a borough or neighbourhood name", () => {
    const p = systemPrompt(makeCtx());
    assert.ok(!p.includes("Brooklyn"), "borough 'Brooklyn' found in prompt");
    assert.ok(!p.includes("Manhattan"), "'Manhattan' found in prompt");
    assert.ok(!p.includes("Queens"), "'Queens' found in prompt");
  });

  it("does not include GPS coordinates or location strings", () => {
    const p = systemPrompt(makeCtx());
    // Check for lat/lon as JSON keys (not as substrings of normal words)
    assert.ok(!/"lat"/.test(p), "'lat' JSON key found in prompt");
    assert.ok(!/"lon"/.test(p), "'lon' JSON key found in prompt");
    assert.ok(!/\b40\.\d{4}/.test(p), "latitude coordinate found in prompt");
    assert.ok(!/\b-7[34]\.\d{4}/.test(p), "longitude coordinate found in prompt");
    assert.ok(!p.includes("near you"), "'near you' found in prompt");
  });

  it("does not include charge place values ('home' or 'work' as location identifiers)", () => {
    // 'work' appears in "work units" in the instructions — test only as a bare JSON value.
    const p = systemPrompt(makeCtx());
    assert.ok(!/"home"/.test(p), "charge place 'home' as a JSON value found in prompt");
    // 'work' appears as the word in "work units" — test it's not followed by charge semantics.
    // The prompt may say "work units" but must not say "charged at work" or "place: work".
    assert.ok(!/charged at work/i.test(p), "'charged at work' found in prompt");
    assert.ok(!/place.*work/i.test(p), "place:work reference found in prompt");
  });

  it("does not include raw log entry data (fromLevel, milesFrom, timestamps from log)", () => {
    const p = systemPrompt(makeCtx());
    assert.ok(!p.includes("fromLevel"), "'fromLevel' from log found in prompt");
    assert.ok(!p.includes("milesFrom"), "'milesFrom' found in prompt");
    assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(p), "ISO timestamp from log found in prompt");
  });

  it("does not include battery model numbers (e.g. EB-4813)", () => {
    const p = systemPrompt(makeCtx());
    assert.ok(!p.includes("EB-4813"), "battery model number found in prompt");
  });

  it("does not include charger specifications (outputV, outputA)", () => {
    const p = systemPrompt(makeCtx());
    assert.ok(!p.includes("outputV"), "'outputV' found in prompt");
    assert.ok(!p.includes("54.6"), "charger outputV value found in prompt");
  });
});

// ── 3. Grounding facts are correct and complete ───────────────────────────────

describe("facts — grounding content", () => {
  it("includes each battery's id, level, health, charge count, safety mark, replace-around date", () => {
    const lines = facts(makeCtx());
    const all = lines.join("\n");
    assert.ok(all.includes("Battery A"), "Battery A not in facts");
    assert.ok(all.includes("Battery B"), "Battery B not in facts");
    assert.ok(all.includes("91%"), "Battery A health not in facts");
    assert.ok(all.includes("74%"), "Battery B health not in facts");
    assert.ok(all.includes("96 charges"), "Battery A chargeCount not in facts");
    assert.ok(all.includes("UL 2849"), "safety mark not in facts");
    assert.ok(all.includes("2029-11"), "Battery A replaceAround not in facts");
  });

  it("flags a pack losing health faster than usual", () => {
    const lines = facts(makeCtx());
    const bLine = lines.find((l) => l.includes("Battery B"))!;
    assert.ok(bLine.includes("faster"), "'faster' not in Battery B fact line");
  });

  it("includes shift times", () => {
    const lines = facts(makeCtx());
    const all = lines.join("\n");
    assert.ok(all.includes("09:00"), "shift start not in facts");
    assert.ok(all.includes("19:00"), "shift end not in facts");
  });

  it("includes temperature", () => {
    const lines = facts(makeCtx());
    assert.ok(lines[0].includes("72°F"), "temperature not in first facts line");
  });

  it("adds a cold warning when tempF <= 32", () => {
    const lines = facts(makeCtx({ tempF: 31 }));
    assert.ok(lines[0].includes("20% less range"), "cold warning not added at 31°F");
  });

  it("includes overnight-charge count", () => {
    const lines = facts(makeCtx());
    const last = lines[lines.length - 1];
    assert.ok(last.includes("3"), "overnight count '3' not in last fact line");
    assert.ok(/overnight/i.test(last), "'overnight' not in last fact line");
  });

  it("flags a recalled battery as 'RECALLED: do not use it'", () => {
    const ctx = makeCtx();
    ctx.batteries[0] = { ...ctx.batteries[0], recalled: true };
    const lines = facts(ctx);
    const aLine = lines.find((l) => l.includes("Battery A"))!;
    assert.ok(/RECALLED/i.test(aLine), "RECALLED flag missing for a recalled battery");
  });

  it("flags a stopped battery", () => {
    const ctx = makeCtx();
    ctx.batteries[0] = { ...ctx.batteries[0], status: "stopped" };
    const lines = facts(ctx);
    const aLine = lines.find((l) => l.includes("Battery A"))!;
    assert.ok(/stopped/i.test(aLine), "'stopped' flag missing for a stopped battery");
  });

  it("does not include retired batteries in facts", () => {
    // The Ctx type only carries non-retired batteries (filtered by buildContext).
    // A belt-and-braces check: facts() must not emit anything for a battery named "OA" or "OB".
    const lines = facts(makeCtx());
    const all = lines.join("\n");
    assert.ok(!all.includes("OA"), "retired battery OA in facts");
    assert.ok(!all.includes("OB"), "retired battery OB in facts");
  });
});

// ── 4. Session rendering ──────────────────────────────────────────────────────

describe("facts — session rendering", () => {
  it("says 'riding' when session is 'riding'", () => {
    const lines = facts(makeCtx({ session: "riding" }));
    const all = lines.join("\n");
    assert.ok(/riding/i.test(all), "'riding' not in facts for riding session");
  });

  it("says 'charging a battery' when session is 'charging'", () => {
    const lines = facts(makeCtx({ session: "charging" }));
    const all = lines.join("\n");
    assert.ok(/charging/i.test(all), "'charging' not in facts for charging session");
  });

  it("says 'not riding' when session is 'idle'", () => {
    const lines = facts(makeCtx({ session: "idle" }));
    const all = lines.join("\n");
    assert.ok(/not riding/i.test(all), "'not riding' not in facts for idle session");
  });
});

// ── 5. Units conversion ───────────────────────────────────────────────────────

describe("facts — units", () => {
  it("shows miles when units = 'mi'", () => {
    const lines = facts(makeCtx({ units: "mi" }));
    const all = lines.join("\n");
    assert.ok(/\d+ mi/.test(all), "miles unit not found in facts");
    assert.ok(!/km/.test(all), "km found in facts when units = 'mi'");
  });

  it("shows km when units = 'km'", () => {
    const lines = facts(makeCtx({ units: "km" }));
    const all = lines.join("\n");
    assert.ok(/\d+ km/.test(all), "km not found in facts when units = 'km'");
    assert.ok(!/\d+ mi/.test(all), "'mi' found in facts when units = 'km'");
  });
});

// ── 6. Language instruction ───────────────────────────────────────────────────

describe("systemPrompt — language instruction", () => {
  const LANGS: [string, string][] = [
    ["en", "English"], ["ko", "Korean"], ["es", "Spanish"],
    ["zh", "Chinese"], ["bn", "Bengali"], ["fr", "French"], ["ar", "Arabic"],
  ];
  for (const [code, name] of LANGS) {
    it(`instructs the model to reply in ${name} when language = '${code}'`, () => {
      const p = systemPrompt(makeCtx({ language: code }));
      assert.ok(p.includes(name), `language name '${name}' not found in system prompt for code '${code}'`);
    });
  }

  it("falls back to English for an unknown language code", () => {
    const p = systemPrompt(makeCtx({ language: "xx" }));
    assert.ok(p.includes("English"), "fallback to English not found for unknown language code");
  });
});

// ── End to end: the real client context, as the server would render it ───────
//
// The tests above use a hand-built Ctx, which never holds personal data in the first place. This one starts from the
// full demo rider (name, borough, weather place, log notes, charge places, retired packs), goes through the client's
// buildContext() exactly as the app sends it, and checks the text the model would actually receive.

import { buildContext } from "../../src/lib/askClient.ts";
import { createSeed } from "../../src/state/seed.ts";

describe("systemPrompt(buildContext(full demo rider)) — end to end", () => {
  const seed = createSeed();
  const state = {
    ...seed,
    settings: { ...seed.settings, name: "Ana R.", borough: "Brooklyn" },
    weather: { ...seed.weather, place: "Bushwick", live: true },
  };
  const prompt = systemPrompt(buildContext(state) as Ctx);

  for (const [what, text] of [
    ["rider name", "Ana R."],
    ["borough", "Brooklyn"],
    ["weather place", "Bushwick"],
    ["log note", "Left plugged in after full"],
    ["retired pack name", "Old A"],
    ["drop-off place", "SAFE Disposal"],
  ] as const) {
    it(`does not contain the ${what} ("${text}")`, () => {
      assert.ok(!prompt.includes(text), `${what} reached the model prompt`);
    });
  }

  it("still contains the battery facts and the safety rules", () => {
    assert.match(prompt, /Battery A: \d+% charged now/);
    assert.match(prompt, /911/);
  });
});
