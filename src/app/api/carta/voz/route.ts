import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { archivo, reclamarVoz, vozActiva } from "@/lib/buzon";
import { esPeticionPropia, leerCuerpo } from "@/lib/seguridad";
import { sintetizar } from "@/lib/voz-cloud";

const esquema = z.object({ id: z.uuid() }).strict();
const headers = { "Cache-Control": "private, no-store" };
const error = (status: number) => NextResponse.json({ error: "Audio no disponible." }, { status, headers });

export async function POST(request: NextRequest) {
  if (!vozActiva()) return error(404);
  if (!esPeticionPropia(request)) return error(415);
  const cuerpo = await leerCuerpo(request, 1024).catch(() => "");
  if (cuerpo === null) return error(413);
  let datos: unknown;
  try { datos = JSON.parse(cuerpo); } catch {}
  const resultado = esquema.safeParse(datos);
  if (!resultado.success) return error(400);
  const { id } = resultado.data;
  try {
    const voz = await reclamarVoz(id);
    if (!voz) return error(404);
    const objeto = archivo(id);
    let audio: Buffer;
    if (voz.generar) {
      audio = await sintetizar(voz.texto, voz.locale);
      try {
        await objeto.save(audio, {
          resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
          metadata: { contentType: "audio/mpeg", cacheControl: "private, no-store" },
        });
      } catch {
        console.warn("[Santa] No se pudo guardar el MP3. Se entrega una sola vez.");
      }
    } else {
      [audio] = await objeto.download();
    }
    return new Response(new Uint8Array(audio), { headers: { ...headers, "Content-Type": "audio/mpeg" } });
  } catch (err) {
    const e = err as { code?: number; response?: { status?: number } };
    const estado = e.response?.status ?? e.code;
    console.warn("[Santa] Voz no disponible", estado ?? "sin estado");
    return error(estado === 429 || estado === 404 ? estado : 503);
  }
}
