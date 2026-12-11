/**
 * IBM watsonx.ai client.
 * Provides IAM token caching, text chat, and vision JSON extraction.
 */

export type WatsonxConfig = {
  apiKey: string;
  projectId: string;
  url: string;
  model: string;
  version: string;
  visionModels: string[];
};

export type Msg = { role: "user" | "assistant"; content: string };

let token: { value: string; exp: number } | null = null;

async function iamToken(apiKey: string): Promise<string> {
  if (token && token.exp - 60_000 > Date.now()) return token.value;
  const res = await fetch("https://iam.cloud.ibm.com/identity/token", {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "urn:ibm:params:oauth:grant-type:apikey", apikey: apiKey }),
  });
  if (!res.ok) throw new Error(`IAM ${res.status}`);
  const j = (await res.json()) as { access_token: string; expiration: number };
  token = { value: j.access_token, exp: j.expiration * 1000 };
  return token.value;
}

export async function watsonxChat(cfg: WatsonxConfig, system: string, messages: Msg[], maxTokens: number): Promise<string> {
  const access = await iamToken(cfg.apiKey);
  const res = await fetch(`${cfg.url}/ml/v1/text/chat?version=${cfg.version}`, {
    method: "POST",
    // A hung request must not hold the rider: the caller falls back to the next backend or the rules.
    signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      model_id: cfg.model,
      project_id: cfg.projectId,
      messages: [{ role: "system", content: system }, ...messages],
      max_tokens: maxTokens,
      temperature: 0.2,
    }),
  });
  if (!res.ok) throw new Error(`watsonx ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = j.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("watsonx: empty answer");
  return text;
}

function parseJsonLoose(text: string): Record<string, unknown> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function visionJson(cfg: WatsonxConfig, prompt: string, image: string, maxTokens = 300): Promise<Record<string, unknown> | null> {
  const access = await iamToken(cfg.apiKey);
  for (const model of cfg.visionModels) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let res: Response;
      try {
        res = await fetch(`${cfg.url}/ml/v1/text/chat?version=${cfg.version}`, {
        method: "POST",
        signal: AbortSignal.timeout(45_000),
        headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          model_id: model,
          project_id: cfg.projectId,
          max_tokens: maxTokens,
          temperature: 0,
          messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: image } }] }],
        }),
        });
      } catch (e) {
        // Timed out or network error: try the next vision model.
        console.warn(`[vision] ${model} ${(e as Error).name}`);
        break;
      }
      if (res.ok) {
        const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        return parseJsonLoose(j.choices?.[0]?.message?.content ?? "");
      }
      const body = (await res.text()).slice(0, 200);
      console.warn(`[vision] ${model} ${res.status} ${body}`);
      if (res.status !== 429 && res.status < 500) return null;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
    }
  }
  return null;
}
