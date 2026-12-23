import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@google-cloud/firestore", "@google-cloud/storage", "google-auth-library"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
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
