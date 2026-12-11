/**
 * Demo mode for recording the presentation (turned on from /demo, kept for this browser tab only).
 * It adds sample label photos to the scan and charger steps so a scene can be recorded without a camera.
 * The photos still go through the real pipeline (watsonx vision reads them); only the source of the photo changes.
 */
const KEY = "ciclo:demo";

export function isDemoMode(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoMode(on: boolean) {
  try {
    if (on) sessionStorage.setItem(KEY, "1");
    else sessionStorage.removeItem(KEY);
  } catch {
    // Private mode / storage blocked: demo extras just don't show.
  }
}

/**
 * Demo mode can pin the temperature (the deck's 31°F morning) so the plan tells the same story on any day.
 * While pinned, the live weather is not fetched. Off by default outside /demo.
 */
const TEMP_KEY = "ciclo:demo-temp";
export function demoTempF(): number | null {
  try {
    const v = sessionStorage.getItem(TEMP_KEY);
    return v == null ? null : Number(v);
  } catch {
    return null;
  }
}
export function setDemoTemp(tempF: number | null) {
  try {
    if (tempF == null) sessionStorage.removeItem(TEMP_KEY);
    else sessionStorage.setItem(TEMP_KEY, String(tempF));
  } catch {
    // ignore
  }
}

/** Fictional sample labels (generated for testing; not real products). */
export const SAMPLE_LABELS = [
  { src: "/demo/labels/battery-48v-ul2849.jpg", label: "48 V · UL 2849" },
  { src: "/demo/labels/battery-36v-ul2271.jpg", label: "36 V · UL 2271" },
  { src: "/demo/labels/battery-52v-no-mark.jpg", label: "52 V · no mark" },
];
export const SAMPLE_CHARGERS = [
  { src: "/demo/labels/charger-54v.jpg", label: "54.6 V charger" },
  { src: "/demo/labels/charger-42v.jpg", label: "42 V charger" },
];

/** A sample photo as a File, for the same code path as a picked photo. */
export async function sampleFile(src: string): Promise<File> {
  const blob = await (await fetch(src)).blob();
  return new File([blob], src.split("/").pop() ?? "sample.jpg", { type: blob.type || "image/jpeg" });
}
