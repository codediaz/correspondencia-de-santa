import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CartaPerdida } from "@/components/carta-perdida";

export const metadata: Metadata = {
  title: "Dirección no encontrada · Cartas a Santa",
  description: "Esta página no existe.",
};

export const viewport: Viewport = { themeColor: "#102f2c" };

/** 404 de toda la app. No pasa por el layout de [lang], así que trae su propio <html>. */
export default function GlobalNotFound() {
  return (
    <html lang="es" suppressHydrationWarning className="h-full antialiased">
      <body suppressHydrationWarning className="min-h-full"><CartaPerdida /></body>
    </html>
  );
}
