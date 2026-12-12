import { ImageResponse } from "next/og";

export const alt = "Correo de Medianoche · Midnight Mail";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ lang: string }> }) {
  const english = (await params).lang === "en-US";
  const copos = Array.from({ length: 40 }, (_, i) => ({
    left: (i * 137) % 1200,
    top: (i * 89) % 630,
    lado: 4 + (i % 3) * 3,
  }));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", position: "relative",
          alignItems: "center", justifyContent: "center",
          background: "linear-gradient(180deg, #102f2c 0%, #253751 55%, #2b1d12 100%)",
          fontFamily: "Georgia, serif",
        }}
      >
        {copos.map((c, i) => (
          <div key={i} style={{ position: "absolute", left: c.left, top: c.top, width: c.lado, height: c.lado, background: "#f4f9ff", opacity: .7 }} />
        ))}
        <div
          style={{
            display: "flex", flexDirection: "column", alignItems: "center", width: 900, padding: "48px 56px",
            background: "#f7f0dc", border: "14px solid #8b1e24", outline: "6px solid #c59b27",
            boxShadow: "0 30px 60px rgba(0,0,0,.45)",
          }}
        >
          <div style={{ display: "flex", fontSize: 26, letterSpacing: 8, color: "#8b1e24", fontWeight: 700 }}>{english ? "AIR MAIL · NORTH POLE" : "CORREO AÉREO · POLO NORTE"}</div>
          <div style={{ display: "flex", fontSize: 76, color: "#2b1d12", marginTop: 18, fontWeight: 700, whiteSpace: "nowrap" }}>{english ? "Midnight Mail" : "Correo de Medianoche"}</div>
          <div style={{ display: "flex", fontSize: 34, color: "#5c4b43", marginTop: 18, textAlign: "center" }}>
            {english ? "Write to Santa and get a postcard from the North Pole" : "Escríbele a Santa y recibe tu postal firmada desde el Polo Norte"}
          </div>
          <div
            style={{
              display: "flex", marginTop: 34, padding: "14px 34px", fontSize: 30, color: "#fff2cb",
              background: "#8b1e24", border: "4px solid #e5c17b",
            }}
          >
            {english ? "✉ Seal and send my letter" : "✉ Sellar y enviar mi carta"}
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
