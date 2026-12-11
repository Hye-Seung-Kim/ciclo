/**
 * U.S. CPSC recall database lookup.
 */

export async function handleRecall(q: { maker?: string; model?: string }) {
  const terms = [q.maker, q.model].filter((t): t is string => !!t && t.trim().length > 1).map((t) => t.trim());
  if (!terms.length) return { status: "unknown", message: "No maker or model on the label to look up.", recalls: [] };
  try {
    const found: { title: string; date: string; url: string }[] = [];
    for (const term of terms) {
      const url = `https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallTitle=${encodeURIComponent(term)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      const data = (await res.json()) as unknown;
      if (!Array.isArray(data) || (data.length === 1 && typeof data[0] === "string")) throw new Error("cpsc unavailable");
      for (const r of data as { Title?: string; RecallDate?: string; URL?: string; Products?: { Name?: string }[] }[]) {
        const text = `${r.Title ?? ""} ${(r.Products ?? []).map((p) => p.Name).join(" ")}`;
        if (/batter|e-?bike|scooter|lithium/i.test(text))
          found.push({ title: r.Title ?? "Recall", date: (r.RecallDate ?? "").slice(0, 10), url: r.URL ?? "https://www.cpsc.gov/Recalls" });
      }
    }
    return found.length
      ? { status: "found", message: `${found.length} recall${found.length > 1 ? "s" : ""} match this label.`, recalls: found.slice(0, 5) }
      : { status: "none", message: `No CPSC recalls match ${terms.join(" ")}.`, recalls: [] };
  } catch (e) {
    console.warn("[recall]", (e as Error).message);
    return { status: "unavailable", message: "The recall database didn't answer. Ciclo will check again later.", recalls: [] };
  }
}
