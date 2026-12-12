import { notFound } from "next/navigation";
import type { Locale } from "./locale";

export async function routeLocale(params: Promise<{ lang: string }>): Promise<Locale> {
  const { lang } = await params;
  if (lang === "es" || lang === "en-US") return lang;
  notFound();
}
