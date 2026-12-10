/** Languages offered in M3 (Figma order). `native` is shown first; `english` underneath. */
export const LANGUAGES = [
  { code: "en", native: "English", english: "English" },
  { code: "ko", native: "한국어", english: "Korean" },
  { code: "es", native: "Español", english: "Spanish" },
  { code: "zh", native: "中文", english: "Chinese" },
  { code: "bn", native: "বাংলা", english: "Bengali" },
  { code: "fr", native: "Français", english: "French" },
  { code: "ar", native: "العربية", english: "Arabic" },
] as const;

export function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.native ?? code;
}
