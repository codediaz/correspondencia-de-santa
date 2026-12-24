import type { Locale } from "./locale";

/**
 * Expresiones coloquiales de cada país, amables y aptas para niños. La primera abre las plantillas de Santa;
 * todas sirven de ejemplo a Gemini. Solo se listan países donde se habla el idioma de la carta.
 */
const JERGA: Record<Locale, Record<string, string[]>> = {
  es: {
    AR: ["¡Qué copado!", "buena onda", "che"], BO: ["¡Qué macanudo!", "pues"], CL: ["¡Qué bacán!", "al tiro"],
    CO: ["¡Qué chévere!", "¡Qué bacano!", "parce"], CR: ["¡Pura vida!", "¡Qué tuanis!"], CU: ["¡Qué chévere!", "asere"],
    DO: ["¡Qué chulo!", "¡Qué chévere!"], EC: ["¡Qué bacán!", "¡Qué chévere!", "de ley"], ES: ["¡Qué guay!", "¡Cómo mola!"],
    GT: ["¡Qué chilero!", "vaya pues"], HN: ["¡Qué macizo!", "cheque"], MX: ["¡Qué padre!", "¡Órale!", "chido"],
    NI: ["¡Qué tuani!", "dale pues"], PA: ["¡Qué chévere!", "¡Qué xopá!"], PE: ["¡Qué bacán!", "¡Qué chévere!", "al toque"],
    PR: ["¡Wepa!", "¡Qué chévere!"], PY: ["¡Qué purete!"], SV: ["¡Qué chivo!", "¡Qué chévere!"],
    UY: ["¡Qué bueno, che!", "¡Vamo arriba!"], VE: ["¡Qué chévere!", "¡Qué fino!", "chamo"],
  },
  "en-US": {
    AU: ["G'day!", "mate", "ripper"], CA: ["That's awesome, eh!", "toque"], GB: ["That's brilliant!", "lovely", "Happy Christmas"],
    IE: ["That's grand!", "Happy Christmas"], JM: ["Irie!", "Everything criss"], NZ: ["Sweet as!", "Kia ora"],
    US: ["How awesome!", "y'all (South)", "cool"], ZA: ["That's lekker!", "Howzit"],
  },
};

export const jergaDe = (pais: string | undefined, locale: Locale): string[] =>
  (pais && Object.hasOwn(JERGA[locale], pais) && JERGA[locale][pais]) || [];

/** Frase con la que las plantillas celebran la carta; sin jerga conocida, una neutra. */
export const expresionDe = (pais: string | undefined, locale: Locale) =>
  jergaDe(pais, locale)[0] ?? (locale === "en-US" ? "How wonderful!" : "¡Qué alegría!");
