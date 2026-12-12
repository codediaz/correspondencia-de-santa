"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { translate, type Locale } from "@/lib/locale";

const Language = createContext<{ locale: Locale; switchLanguage: () => void } | null>(null);

export function LanguageProvider({ initial, children }: { initial: Locale; children: ReactNode }) {
  const [locale, setLocale] = useState(initial);
  function switchLanguage() {
    const next = locale === "es" ? "en-US" : "es";
    document.cookie = `santa-language=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
    setLocale(next);
    const url = new URL(window.location.href);
    url.pathname = "/" + next;
    window.history.replaceState(null, "", url);
    document.title = next === "en-US" ? "Midnight Mail · Letters to Santa" : "Correo de Medianoche · La Correspondencia de Santa";
  }
  return <Language.Provider value={{ locale, switchLanguage }}>{children}</Language.Provider>;
}

export function useLanguage() {
  const value = useContext(Language);
  if (!value) throw new Error("Missing LanguageProvider");
  return { ...value, t: (text: string) => translate(value.locale, text) };
}
