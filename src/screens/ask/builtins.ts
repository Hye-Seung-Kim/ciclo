/** On-device answers for Ask (A2 / A4). These never touch the network. */

export const EMERGENCY_TEXT =
  "Get out now. Leave the room and close the door behind you. Call 911 once you are outside. Don't try to move it or put it out.";

export const SMOKE_QUESTION = "Smoke, heat or swelling";
export const BASICS_QUESTION = "Safe charging basics";

export const CHARGING_BASICS = [
  "1. Use the charger that came with your battery, or one that matches its label.",
  "2. Charge where you can see it. Don't charge while you sleep or while you're out.",
  "3. Unplug as soon as it's full.",
  "4. Keep it away from your door and exits, and from anything that burns.",
  "5. Let it cool down after a ride. Never charge a battery that is hot, swollen or damaged.",
].join("\n");

/** Speech recognition locale for the rider's language setting. */
export const SPEECH_LANG: Record<string, string> = {
  en: "en-US",
  ko: "ko-KR",
  es: "es-US",
  zh: "zh-CN",
  bn: "bn-BD",
  fr: "fr-FR",
  ar: "ar-SA",
};
