/**
 * Prompt construction: system prompt, grounding facts, stat/link extras, and built-in rule answers.
 * All functions are pure — no I/O, no side effects.
 */

export type Ctx = {
  tempF: number;
  units: "mi" | "km";
  language: string;
  shift: { start: string; end: string };
  session: string;
  plan: { covered: number; short: number; advice: string };
  batteries: {
    id: string; level: number; health: number; status: string; safetyMark: string; chargeCount: number; made: string;
    drainingFaster: boolean; hoursLeft: number; milesPerFullCharge: number; replaceAround: string; recalled: boolean;
  }[];
  recentOvernightCharges: number;
};

export type Answer = {
  text: string;
  emergency?: boolean;
  stats?: { label: string; value: string; note?: string }[];
  links?: { label: string; to: string }[];
  source: "watsonx" | "claude" | "rules";
};

export const LANG: Record<string, string> = {
  en: "English", ko: "Korean", es: "Spanish", zh: "Chinese", bn: "Bengali", fr: "French", ar: "Arabic",
};

export function systemPrompt(ctx: Ctx): string {
  return [
    "You are Ciclo, a battery assistant for e-bike delivery riders in New York City.",
    "Answer in 2–4 short sentences, plain words, no markdown. Speak in work units (hours, deliveries, miles), not just percentages.",
    `Reply in ${LANG[ctx.language] ?? "English"} unless the rider writes in another language; then match the rider.`,
    "Only use the rider data below. If the data does not answer the question, say what you don't know.",
    "You give practical guidance, not a safety guarantee. For any sign of smoke, fire, heat, swelling, hissing or a burning smell:",
    "tell them to stop, move away from the battery, get outside and call 911. Never tell anyone a damaged battery is safe.",
    "Recommend certified packs (UL 2849 or UL 2271) and never suggest throwing lithium batteries in the trash.",
    "Facts about this rider (computed by the app; trust them over your own arithmetic):",
    ...facts(ctx),
  ].join("\n");
}

/** Plain-language facts so the model doesn't have to interpret raw fields (it confused hours with deliveries). */
export function facts(ctx: Ctx): string[] {
  const u = ctx.units === "km" ? "km" : "mi";
  const k = ctx.units === "km" ? 1.609 : 1;
  const lines = [
    `- Weather: ${ctx.tempF}°F${ctx.tempF <= 32 ? " (cold: about 20% less range today)" : ""}.`,
    `- Shift today: ${ctx.shift.start} to ${ctx.shift.end} (${ctx.plan.covered + ctx.plan.short} hours long).`,
    ctx.plan.short > 0
      ? `- Today's plan: the batteries cover ${ctx.plan.covered} hours of riding, which is ${ctx.plan.short} hours SHORT of the shift. App advice: ${ctx.plan.advice}.`
      : `- Today's plan: the batteries cover the whole shift (${ctx.plan.covered} hours).`,
    `- Right now the rider is ${ctx.session === "riding" ? "riding" : ctx.session === "charging" ? "charging a battery" : "not riding"}.`,
  ];
  for (const b of ctx.batteries) {
    lines.push(
      `- Battery ${b.id}: ${b.level}% charged now, about ${b.hoursLeft} hours of riding left before the 20% reserve. ` +
        `A full charge goes about ${Math.round(b.milesPerFullCharge * k)} ${u}. Health ${b.health}% after ${b.chargeCount} charges` +
        `${b.drainingFaster ? ", losing health faster than usual" : ""}. Safety mark: ${b.safetyMark}. ` +
        `Replace around ${b.replaceAround}.${b.status === "stopped" ? " The rider stopped using it." : ""}${b.recalled ? " It is RECALLED: do not use it." : ""}`,
    );
  }
  lines.push(`- Charged overnight ${ctx.recentOvernightCharges} times recently (leaving it on after full adds wear).`);
  return lines;
}

function mentioned(q: string, ctx: Ctx) {
  const m = q.match(/\b([A-H])\b/);
  return ctx.batteries.find((b) => b.id === m?.[1]) ?? ctx.batteries.find((b) => b.drainingFaster) ?? ctx.batteries[0];
}

const dist = (mi: number, ctx: Ctx) => (ctx.units === "km" ? `${Math.round(mi * 1.609)} km` : `${Math.round(mi)} mi`);
const monthName = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

export function extras(q: string, ctx: Ctx): Pick<Answer, "stats" | "links"> {
  const b = mentioned(q, ctx);
  if (!b) return {};
  if (/dying|drain|faster|range|health|replace|old|new/i.test(q)) {
    // Same factors as the app's energy model (src/lib/energy.ts: health × 0.85 when draining faster), so "when new"
    // here matches the battery screen.
    const nominal = Math.round(b.milesPerFullCharge / (b.health / 100) / (b.drainingFaster ? 0.85 : 1));
    return {
      stats: [
        { label: "when new", value: dist(nominal, ctx) },
        { label: "now", value: dist(b.milesPerFullCharge, ctx), note: `-${Math.max(0, 100 - Math.round((b.milesPerFullCharge / nominal) * 100))}%` },
      ],
      links: [
        { label: `Open Battery ${b.id}`, to: `/batteries/${b.id}` },
        { label: "Plan replacement", to: `/calendar/get-ready/${b.id}` },
      ],
    };
  }
  if (/overnight|charg/i.test(q)) return { links: [{ label: "Charge log", to: `/batteries/${b.id}/charges` }] };
  return {};
}

export function rulesAnswer(q: string, ctx: Ctx): string {
  const b = mentioned(q, ctx);
  if (/overnight/i.test(q))
    return `It works, but leaving a pack on the charger after it's full adds wear and heat. Charge where you can hear a smoke alarm, never by your bed or door, and unplug at full. You left a battery on overnight ${ctx.recentOvernightCharges} times recently.`;
  if (b && /dying|drain|faster/i.test(q))
    return `${b.id} now goes about ${dist(b.milesPerFullCharge, ctx)} on a full charge at ${ctx.tempF}°F. Its health is about ${b.health}% after ${b.chargeCount} charges${b.drainingFaster ? ", and it dropped faster this week" : ""}. It's fine for short shifts; plan to replace it around ${monthName(b.replaceAround)}.`;
  if (b && /replace|new battery|buy/i.test(q))
    return `${b.id} is at about ${b.health}% health. Most riders replace around 70%, which for ${b.id} is about ${monthName(b.replaceAround)}. When you do, pick a UL 2849 or UL 2271 pack with the same voltage, and drop the old one at a battery drop-off, never the trash.`;
  if (/cold|winter|snow|freez/i.test(q))
    return `At ${ctx.tempF}°F expect roughly 20% less range. Keep the spare pack warm in your bag, charge indoors at room temperature, and let a cold pack warm up before charging.`;
  if (/shift|today|enough|cover|last/i.test(q))
    return `Your packs cover about ${ctx.plan.covered} h of your ${ctx.shift.start}–${ctx.shift.end} shift${ctx.plan.short ? `, ${ctx.plan.short} h short` : ""}. ${ctx.plan.advice}.`;
  return `I can help with range, charging, swapping and when to replace a battery. Your packs: ${ctx.batteries.map((x) => `${x.id} ${x.level}%`).join(", ")}.`;
}
