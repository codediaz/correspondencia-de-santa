import { recientes } from "@/lib/buzon";
import { paraGlobo } from "@/lib/coleccion-cartas";

export async function GET(request: Request) {
  const cantidad = Number(new URL(request.url).searchParams.get("limit") || 40);
  const limite = Number.isInteger(cantidad) && cantidad > 0 ? Math.min(cantidad, 40) : 40;
  try {
    return Response.json({ cartas: (await recientes()).slice(0, limite).map(paraGlobo) }, {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=4" },
    });
  } catch {
    return Response.json({ cartas: [] }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
