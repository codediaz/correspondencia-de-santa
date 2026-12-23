import type { Metadata, Viewport } from "next";
import "../globals.css";
import { routeLocale } from "@/lib/request-locale";
import { LanguageProvider } from "@/components/language";
import { AvisoCookies } from "@/components/aviso-cookies";

const titulo = "Cartas a Santa";
const descripcion =
  "Escribe tu carta en la máquina del Polo Norte, elige a tu mensajero mágico y recibe una postal firmada por Santa Claus. 🎄✉️";

export function generateStaticParams() {
  return [{ lang: "es" }, { lang: "en-US" }];
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const english = await routeLocale(params) === "en-US";
  const title = english ? "Letters to Santa" : titulo;
  const description = english ? "Write to Santa at the North Pole, pick a mail carrier, and get a postcard signed by Santa!" : descripcion;
  const shareTitle = english ? "✉️ Write to Santa this Christmas" : "✉️ Escríbele a Santa esta Navidad";
  return {
    // URL pública (Cloud Run) para que las tarjetas de WhatsApp y redes usen enlaces absolutos.
    // NEXT_PUBLIC_SITE_URL permite cambiarla si algún día se usa un dominio propio.
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://correspondencia-de-santa-713691122111.us-central1.run.app"),
    title,
    description,
    applicationName: english ? "Midnight Mail" : "La Correspondencia de Santa",
    keywords: english ? ["Christmas", "letter to Santa", "North Pole", "postcard"] : ["Navidad", "carta a Santa", "Papá Noel", "Polo Norte", "postal navideña"],
    openGraph: {
      type: "website",
      locale: english ? "en_US" : "es_ES",
      siteName: english ? "Midnight Mail" : "La Correspondencia de Santa",
      title: shareTitle,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#2b1d12",
};

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const locale = await routeLocale(params);
  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className="h-full antialiased"
    >
      {/* Algunas extensiones (p. ej. ColorZilla) añaden atributos al <body> antes de hidratar. */}
      <body suppressHydrationWarning className="min-h-full flex flex-col"><LanguageProvider initial={locale}>{children}<AvisoCookies /></LanguageProvider></body>
    </html>
  );
}
