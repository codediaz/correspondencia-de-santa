import { NextResponse } from "next/server";
import { z } from "zod";
import { ciudadCercana } from "@/lib/ciudades";

const esquema = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).strict();
const headers = { "Cache-Control": "private, no-store" };

// Convierte coordenadas en una ciudad. No las guarda, registra ni envía a terceros.
export async function POST(request: Request) {
  const resultado = esquema.safeParse(await request.json().catch(() => null));
  if (!resultado.success) return NextResponse.json({ error: "Ubicación no válida." }, { status: 400, headers });
  const ciudad = ciudadCercana(resultado.data.lat, resultado.data.lon);
  return NextResponse.json({ ciudad }, { status: ciudad ? 200 : 404, headers });
}
