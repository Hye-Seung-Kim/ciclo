/**
 * Label scan handlers — battery label and charger label (both use watsonx vision).
 */
import { type WatsonxConfig, visionJson } from "./watsonx.ts";

type LabelFields = {
  capacityAh?: number;
  voltage?: number;
  wattHours?: number;
  made?: string; // YYYY-MM
  safetyMark?: "UL 2849" | "UL 2271" | "none" | "unknown";
  model?: string;
  maker?: string;
};

type ScanResult =
  | { ok: true; fields: LabelFields; missing: string[]; source: "watsonx" }
  | { ok: false; reason: "not-a-label" | "unreadable" | "no-model"; message: string };

const SCAN_PROMPT = `You read the specification label of an e-bike / e-scooter lithium battery pack from a photo.
Return ONLY a JSON object, no prose, with these keys:
{"isBatteryLabel": boolean, "capacityAh": number|null, "voltage": number|null, "wattHours": number|null,
 "made": "YYYY-MM"|null, "safetyMark": "UL 2849"|"UL 2271"|"none"|"unknown", "model": string|null, "maker": string|null}
Rules:
- isBatteryLabel is false if the photo is not a battery or battery label (for example a person, an ID card, a document, a screen).
- capacityAh: nominal capacity in Ah (convert mAh to Ah). voltage: nominal voltage in V (e.g. 36, 48, 52). wattHours: Wh if printed, else null.
- made: manufacture date as YYYY-MM if printed (look for MFG, Date, production date, or a date code), else null.
- safetyMark: "UL 2849" or "UL 2271" only if that standard number is printed on the label; "none" if the label is readable and shows neither; "unknown" if unclear.
- Do not guess values that are not visible. Use null instead.`;

const CHARGER_PROMPT = `You read the label of a lithium battery charger (e-bike / scooter charger brick) from a photo.
Return ONLY JSON: {"isChargerLabel": boolean, "outputV": number|null, "outputA": number|null, "inputV": string|null, "safetyMark": string|null}
- outputV / outputA: the OUTPUT (DC) rating, e.g. "Output: 54.6V ⎓ 2A" → 54.6 and 2. Not the input (100-240V AC).
- isChargerLabel is false if this is not a charger label (for example a battery label, a person, a document).
- Do not guess. Use null when not visible.`;

const num = (v: unknown) =>
  typeof v === "number" && isFinite(v) && v > 0
    ? v
    : typeof v === "string" && parseFloat(v) > 0
      ? parseFloat(v)
      : undefined;

export async function handleScan(cfg: WatsonxConfig | null, body: { image?: string }): Promise<ScanResult> {
  const image = String(body.image ?? "");
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(image))
    throw Object.assign(new Error("image (data URL) required"), { status: 400 });
  if (!cfg) return { ok: false, reason: "no-model", message: "Label reading needs IBM watsonx.ai. Type the values in instead." };

  const raw = await visionJson(cfg, SCAN_PROMPT, image);
  if (!raw) return { ok: false, reason: "unreadable", message: "Couldn't read the label. Try again with less glare." };
  if (raw.isBatteryLabel === false) return { ok: false, reason: "not-a-label", message: "That doesn't look like a battery label." };

  const marks = ["UL 2849", "UL 2271", "none", "unknown"] as const;
  const mark = String(raw.safetyMark ?? "unknown").toUpperCase().replace(/\s+/g, " ");
  const fields: LabelFields = {
    capacityAh: num(raw.capacityAh),
    voltage: num(raw.voltage),
    wattHours: num(raw.wattHours),
    made: typeof raw.made === "string" && /^\d{4}-\d{2}$/.test(raw.made) ? raw.made : undefined,
    safetyMark: marks.find((m) => m.toUpperCase() === mark) ?? "unknown",
    model: typeof raw.model === "string" && raw.model.trim() ? raw.model.trim().slice(0, 40) : undefined,
    maker: typeof raw.maker === "string" && raw.maker.trim() ? raw.maker.trim().slice(0, 40) : undefined,
  };
  // Derive what the label implies: Wh = V × Ah.
  if (!fields.capacityAh && fields.wattHours && fields.voltage)
    fields.capacityAh = Math.round((fields.wattHours / fields.voltage) * 10) / 10;
  if (!fields.capacityAh && !fields.voltage)
    return { ok: false, reason: "unreadable", message: "Couldn't find the capacity or voltage on the label." };
  const missing = (["capacityAh", "voltage", "made"] as const).filter((k) => fields[k] == null);
  return { ok: true, fields, missing, source: "watsonx" };
}

export async function handleChargerScan(cfg: WatsonxConfig | null, body: { image?: string }) {
  const image = String(body.image ?? "");
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(image))
    throw Object.assign(new Error("image (data URL) required"), { status: 400 });
  if (!cfg) return { ok: false, reason: "no-model", message: "Label reading needs IBM watsonx.ai. Type the output in instead." };
  const raw = await visionJson(cfg, CHARGER_PROMPT, image);
  if (!raw) return { ok: false, reason: "unreadable", message: "Couldn't read the charger label. Try again or type it in." };
  if (raw.isChargerLabel === false) return { ok: false, reason: "not-a-label", message: "That doesn't look like a charger label." };
  const outputV = num(raw.outputV);
  const outputA = num(raw.outputA);
  if (!outputV) return { ok: false, reason: "unreadable", message: "Couldn't find the output voltage on the label." };
  return { ok: true, fields: { outputV, outputA: outputA ?? null }, source: "watsonx" };
}
