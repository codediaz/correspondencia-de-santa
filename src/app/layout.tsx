import type { Metadata, Viewport } from "next";
import "./globals.css";

const titulo = "Correo de Medianoche · La Correspondencia de Santa";
const descripcion =
  "Escribe tu carta en la máquina del Polo Norte, elige a tu mensajero mágico y recibe una postal firmada por Santa Claus. 🎄✉️";

export const metadata: Metadata = {
  // URL pública (Cloud Run) para que las tarjetas de WhatsApp y redes usen enlaces absolutos.
  // NEXT_PUBLIC_SITE_URL permite cambiarla si algún día se usa un dominio propio.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://correspondencia-santa-867055384751.us-central1.run.app"),
  title: titulo,
  description: descripcion,
  applicationName: "La Correspondencia de Santa",
  keywords: ["Navidad", "carta a Santa", "Papá Noel", "Polo Norte", "postal navideña"],
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: "La Correspondencia de Santa",
    title: "✉️ Escríbele a Santa esta Navidad",
    description: descripcion,
  },
  twitter: {
    card: "summary_large_image",
    title: "✉️ Escríbele a Santa esta Navidad",
    description: descripcion,
  },
};

export const viewport: Viewport = {
  themeColor: "#2b1d12",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      {/* Algunas extensiones (p. ej. ColorZilla) añaden atributos al <body> antes de hidratar. */}
      <body suppressHydrationWarning className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
