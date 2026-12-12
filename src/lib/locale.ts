import english from "./english.json";

export type Locale = "es" | "en-US";
const translations: Readonly<Record<string, string>> = english;

export function translate(locale: Locale, text: string) {
  return locale === "en-US" ? translations[text] ?? text : text;
}

export function preferredLocale(header: string | null): Locale {
  const choices = (header ?? "").split(",").map(entry => {
    const [tag, weight] = entry.trim().toLowerCase().split(/;\s*q=/);
    return { language: tag.split("-")[0], weight: Number(weight ?? 1) };
  }).filter(choice => choice.weight > 0 && ["en", "es"].includes(choice.language));
  choices.sort((a, b) => b.weight - a.weight);
  return choices[0]?.language === "en" ? "en-US" : "es";
}
