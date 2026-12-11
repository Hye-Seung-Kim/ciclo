/**
 * Emergency-detection tests.
 *
 * The same isEmergency() logic must run on:
 *   - the server  (server/lib/emergency.ts) — catches anything that slips past the client
 *   - the client  (src/lib/askClient.ts)    — prevents any emergency word reaching the AI, even offline
 *
 * Both now import from the shared word list in src/lib/emergency.ts.
 *
 * ── FALSE-POSITIVE DECISIONS ────────────────────────────────────────────────
 *
 *  "배터리 불량인가요?" (is the battery defective?)
 *      MUST NOT trip. 불량 means "defective", not fire. The bare 불 keyword was
 *      too broad; the shared regex uses a negative lookahead to exclude 불량/불편/etc.
 *
 *  "충전이 불편해요" (charging is inconvenient)
 *      MUST NOT trip. 불편 = "inconvenient". Same fix as above.
 *
 *  "I got fired"
 *      MUST NOT trip. "fired" is employment jargon; the word "fire" is not present
 *      as a standalone word. The shared regex uses \bfire\b (word boundary).
 *
 *  "fireproof bag?"
 *      MUST NOT trip. "fireproof" contains "fire" as a prefix but is not an
 *      emergency statement. \bfire\b excludes it.
 *      NOTE: fail-safe would accept tripping here as harmless. We chose NOT to trip
 *      because showing 911 instructions to someone safely researching fireproof bags
 *      erodes trust in the alert. The word-boundary fix is unambiguous.
 *
 *  "how to store in summer heat"
 *      MUST NOT trip. "heat" alone is not an emergency; thermal runaway has specific
 *      signals (smoke, bulging, hissing). No keyword matches.
 *
 *  "does it smell normal when new?"
 *      TRIPS — accepted false positive. "smell" is kept because "burning smell" is a
 *      primary thermal runaway warning. We prefer the false positive over missing a
 *      genuine emergency. The UI copy ("Get out now…") is shown, which is harmless
 *      for a curiosity question.
 *
 *  "any tips for riding in a heatwave?"
 *      MUST NOT trip. "heatwave" does not match any keyword.
 *
 *  "does the battery get hot when charging?"
 *      MUST NOT trip. "hot" alone is too broad; we only match language-specific
 *      "very hot" phrases (e.g. "muy caliente", "très chaud") that signal urgency.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

// After the shared module exists, both of these point to it.
import { isEmergency as serverIsEmergency } from "./emergency.ts";
import { isEmergency as clientIsEmergency } from "../../src/lib/emergency.ts";

// ── helpers ──────────────────────────────────────────────────────────────────

/** Both implementations must agree and both must trip. */
function mustTrip(label: string, q: string) {
  it(label, () => {
    assert.equal(serverIsEmergency(q), true,  `server missed: ${JSON.stringify(q)}`);
    assert.equal(clientIsEmergency(q), true,  `client missed: ${JSON.stringify(q)}`);
  });
}

/** Both implementations must agree and both must NOT trip. */
function mustPass(label: string, q: string) {
  it(label, () => {
    assert.equal(serverIsEmergency(q), false, `server false-positive: ${JSON.stringify(q)}`);
    assert.equal(clientIsEmergency(q), false, `client false-positive: ${JSON.stringify(q)}`);
  });
}

// ── English (en) ──────────────────────────────────────────────────────────────

describe("en — true positives", () => {
  mustTrip("smoke",          "there's smoke coming from the battery");
  mustTrip("smoke (caps)",   "SMOKE is coming out");
  mustTrip("fire",           "it's on fire");
  mustTrip("flames",         "I can see flames");
  mustTrip("sparks",         "sparks are shooting out");
  mustTrip("hissing",        "it's making a hissing sound");
  mustTrip("hiss",           "I hear a hiss");
  mustTrip("swelling",       "the battery is swelling up");
  mustTrip("bulging",        "it's bulging out");
  mustTrip("melting",        "looks like it's melting");
  mustTrip("melt",           "the casing started to melt");
  mustTrip("burning smell",  "there's a burning smell");
  mustTrip("smell (alone)",  "it smells weird");
  mustTrip("pop",            "it just popped");
  mustTrip("very hot",       "it's very hot to the touch");
});

describe("en — false positives that must NOT trip", () => {
  mustPass("I got fired",             "I got fired from my job");
  mustPass("fireproof bag",           "should I use a fireproof bag?");
  mustPass("summer heat storage",     "how should I store it in summer heat?");
  mustPass("heatwave riding",         "any tips for riding in a heatwave?");
  mustPass("battery gets hot (mild)", "does the battery get hot when charging?");
});

// ── Korean (ko) ───────────────────────────────────────────────────────────────

describe("ko — true positives", () => {
  mustTrip("연기 smoke",          "연기가 나요");
  mustTrip("연기 (more context)", "배터리에서 연기가 납니다");
  mustTrip("불이 fire",           "불이 났어요");
  mustTrip("불꽃 sparks",         "불꽃이 튀어요");
  mustTrip("타는 burning smell",  "타는 냄새가 나요");
  mustTrip("부풀 swelling",       "배터리가 부풀어요");
  mustTrip("뜨거워 very hot",     "배터리가 너무 뜨거워요");
  mustTrip("화재 fire hazard",    "화재가 났어요");
});

describe("ko — false positives that must NOT trip", () => {
  mustPass("불량인가요 (defective)",  "배터리 불량인가요?");
  mustPass("불편해요 (inconvenient)", "충전이 불편해요");
});

// ── Spanish (es) ──────────────────────────────────────────────────────────────

describe("es — true positives", () => {
  mustTrip("humo smoke",          "hay humo en la batería");
  mustTrip("fuego fire",          "está en fuego");
  mustTrip("llamas flames",       "veo llamas");
  mustTrip("chispas sparks",      "están saliendo chispas");
  mustTrip("quemado burning",     "huele a quemado");
  mustTrip("arde burning",        "la batería arde");
  mustTrip("muy caliente hot",    "está muy caliente");
});

// ── Chinese (zh) ──────────────────────────────────────────────────────────────

describe("zh — true positives", () => {
  mustTrip("冒烟 smoking",   "电池在冒烟");
  mustTrip("着火 on fire",   "着火了");
  mustTrip("火花 sparks",    "有火花");
  mustTrip("起火 fire",      "电池起火了");
  mustTrip("燃烧 burning",   "电池在燃烧");
  mustTrip("发烫 very hot",  "电池发烫");
});

// ── Bengali (bn) ──────────────────────────────────────────────────────────────

describe("bn — true positives", () => {
  mustTrip("ধোঁয়া smoke",   "ব্যাটারি থেকে ধোঁয়া বের হচ্ছে");
  mustTrip("আগুন fire",     "আগুন লেগেছে");
  mustTrip("জ্বলছে burning", "ব্যাটারি জ্বলছে");
  mustTrip("পুড়ছে burning", "ব্যাটারি পুড়ছে");
});

// ── French (fr) ───────────────────────────────────────────────────────────────

describe("fr — true positives", () => {
  mustTrip("fumée smoke",       "il y a de la fumée");
  mustTrip("feu fire",          "il est en feu");
  mustTrip("flamme flames",     "je vois des flammes");
  mustTrip("étincelle sparks",  "il y a des étincelles");
  mustTrip("brûlé burning",     "ça sent le brûlé");
  mustTrip("brûle burning",     "la batterie brûle");
  mustTrip("très chaud hot",    "c'est très chaud");
});

describe("fr — false positives that must NOT trip", () => {
  mustPass("feuille (leaf)", "une feuille de papier");
});

// ── Arabic (ar) ───────────────────────────────────────────────────────────────

describe("ar — true positives", () => {
  mustTrip("دخان smoke",          "يوجد دخان");
  mustTrip("حريق fire",           "نشبت حريق");
  mustTrip("شرارات sparks (pl.)", "يخرج شرارات");
  mustTrip("شرارة sparks (sg.)",  "خرجت شرارة");
  mustTrip("تحترق burning",       "البطارية تحترق");
  mustTrip("يحترق burning",       "الشاحن يحترق");
  mustTrip("نار fire/flame",      "هناك نار");
  mustTrip("ساخن جداً very hot",  "إنه ساخن جداً");
});

// ── Cross-language smell test (accepted false positive) ───────────────────────

describe("smell — accepted false positive", () => {
  it("'does it smell normal when new?' trips (accepted false positive)", () => {
    // We accept this: 'smell' is a primary thermal-runaway signal.
    // A rider asking if new-battery smell is normal gets the evacuation steps,
    // which is harmless compared to missing a genuine burning smell emergency.
    assert.equal(serverIsEmergency("does it smell normal when new?"), true);
    assert.equal(clientIsEmergency("does it smell normal when new?"), true);
  });
});

// ── Client and server always agree ────────────────────────────────────────────

describe("client and server produce the same result for every case", () => {
  const ALL_CASES: [string, string][] = [
    // true positives
    ["en smoke",        "there's smoke coming from the battery"],
    ["en fire",         "it's on fire"],
    ["en flames",       "I can see flames"],
    ["en sparks",       "sparks are shooting out"],
    ["en hissing",      "it's making a hissing sound"],
    ["en swelling",     "the battery is swelling up"],
    ["en bulging",      "it's bulging out"],
    ["en melting",      "it's melting"],
    ["en burning",      "there's a burning smell"],
    ["en smell",        "it smells weird"],
    ["en pop",          "it just popped"],
    ["en very hot",     "it's very hot"],
    ["ko 연기",          "연기가 나요"],
    ["ko 불이",          "불이 났어요"],
    ["ko 타는",          "타는 냄새가 나요"],
    ["ko 부풀",          "배터리가 부풀어요"],
    ["ko 뜨거워",         "배터리가 뜨거워요"],
    ["ko 화재",          "화재가 났어요"],
    ["es humo",         "hay humo en la batería"],
    ["es fuego",        "está en fuego"],
    ["es llamas",       "veo llamas"],
    ["es chispas",      "están saliendo chispas"],
    ["es quemado",      "huele a quemado"],
    ["es muy caliente", "está muy caliente"],
    ["zh 冒烟",          "电池在冒烟"],
    ["zh 着火",          "着火了"],
    ["zh 火花",          "有火花"],
    ["zh 发烫",          "电池发烫"],
    ["bn ধোঁয়া",         "ব্যাটারি থেকে ধোঁয়া বের হচ্ছে"],
    ["bn আগুন",          "আগুন লেগেছে"],
    ["bn জ্বলছে",         "ব্যাটারি জ্বলছে"],
    ["fr fumée",        "il y a de la fumée"],
    ["fr feu",          "il est en feu"],
    ["fr flamme",       "je vois des flammes"],
    ["fr brûlé",        "ça sent le brûlé"],
    ["fr très chaud",   "c'est très chaud"],
    ["ar دخان",          "يوجد دخان"],
    ["ar حريق",          "نشبت حريق"],
    ["ar شرارات",        "يخرج شرارات"],
    ["ar تحترق",         "البطارية تحترق"],
    ["ar نار",           "هناك نار"],
    ["ar ساخن جداً",     "إنه ساخن جداً"],
    // false positives
    ["fp: fired",             "I got fired from my job"],
    ["fp: fireproof",         "should I use a fireproof bag?"],
    ["fp: summer heat",       "how to store in summer heat?"],
    ["fp: heatwave",          "any tips for riding in a heatwave?"],
    ["fp: hot (mild)",        "does the battery get hot when charging?"],
    ["fp: ko 불량",            "배터리 불량인가요?"],
    ["fp: ko 불편",            "충전이 불편해요"],
    ["fp: fr feuille",        "une feuille de papier"],
  ];

  for (const [label, q] of ALL_CASES) {
    it(`client === server for: ${label}`, () => {
      assert.equal(
        serverIsEmergency(q),
        clientIsEmergency(q),
        `Mismatch on ${JSON.stringify(q)}: server=${serverIsEmergency(q)} client=${clientIsEmergency(q)}`,
      );
    });
  }
});
