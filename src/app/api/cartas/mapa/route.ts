import { mapa } from "@/lib/mapa";

export async function GET(request: Request) {
  const cantidad = Number(new URL(request.url).searchParams.get("limit") || 40);
  const limite = Number.isInteger(cantidad) && cantidad > 0 ? Math.min(cantidad, 40) : 40;
  try {
    return Response.json({ cartas: await mapa(limite) }, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch {
    return Response.json({ cartas: [] }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
