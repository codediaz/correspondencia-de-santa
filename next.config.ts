import type { NextConfig } from "next";

const desarrollo = process.env.NODE_ENV === "development";
// Las páginas son estáticas, así que no pueden llevar un nonce por visita: los scripts en línea de Next
// necesitan 'unsafe-inline'. Aun así se bloquean scripts, conexiones, marcos y formularios de otros sitios.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${desarrollo ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@google-cloud/firestore", "@google-cloud/storage", "google-auth-library"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=(), bluetooth=(), serial=(), hid=(), magnetometer=(), gyroscope=(), accelerometer=(), browsing-topics=()",
          },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      // Las fotos casi nunca cambian: un día sin volver a preguntar por ellas.
      { source: "/images/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [],
      // "/loquesea" encajaría en /[lang], cuyo layout raíz no puede mostrar la 404. Tras comprobar
      // archivos y rutas reales, se envía a una ruta de dos segmentos que no existe.
      afterFiles: [{ source: "/:ruta((?!es$|en-US$)[^/]+)", destination: "/no/existe" }],
      fallback: [],
    };
  },
  cacheComponents: true,
  partialPrefetching: true,
  // [lang] es el layout raíz: las rutas inexistentes usan src/app/global-not-found.tsx.
  experimental: { globalNotFound: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
