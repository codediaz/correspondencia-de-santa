import { NextResponse } from "next/server";
import { z } from "zod";
import { ciudadCercana } from "@/lib/ciudades";
import { esPeticionPropia, leerCuerpo } from "@/lib/seguridad";

const esquema = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).strict();
const headers = { "Cache-Control": "private, no-store" };

// Convierte coordenadas en una ciudad y su país. No las guarda, registra ni envía a terceros.
export async function POST(request: Request) {
  if (!esPeticionPropia(request)) return NextResponse.json({ error: "Ubicación no válida." }, { status: 415, headers });
  const cuerpo = await leerCuerpo(request, 1024).catch(() => "");
  if (cuerpo === null) return NextResponse.json({ error: "Ubicación no válida." }, { status: 413, headers });
  let datos: unknown;
  try { datos = JSON.parse(cuerpo); } catch {}
  const resultado = esquema.safeParse(datos);
  if (!resultado.success) return NextResponse.json({ error: "Ubicación no válida." }, { status: 400, headers });
  const lugar = ciudadCercana(resultado.data.lat, resultado.data.lon);
  return NextResponse.json(lugar ?? { error: "Ciudad no encontrada." }, { status: lugar ? 200 : 404, headers });
}
