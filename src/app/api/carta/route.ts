import { preferredLocale, translate } from "@/lib/locale";
import { NextResponse } from "next/server";
import { generarRespuesta, type CartaRecord } from "@/lib/santa";
import { esquemaCarta, ipCliente, limitar, moderar } from "@/lib/seguridad";

const MAX_CARTAS_EN_MEMORIA = 30;
const MAX_BYTES_CUERPO = 8 * 1024;

// Almacenamiento en memoria del servidor para las cartas recientes.
const cartasRecientes: CartaRecord[] = [];

const errorResponse = (mensaje: string, status: number, extra: Record<string, unknown> = {}, headers?: HeadersInit) =>
  NextResponse.json({ error: mensaje, ...extra }, { status, headers });

export async function GET() {
  return NextResponse.json({ cartas: cartasRecientes });
}

export async function POST(request: Request) {
  const locale = preferredLocale(request.headers.get("accept-language"));
  const error = (message: string, status: number, extra?: Record<string, unknown>, headers?: HeadersInit) =>
    errorResponse(translate(locale, message), status, extra, headers);
  // 1. Tamaño y formato del cuerpo
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return error("Formato de carta no válido.", 415);
  }
  const crudo = await request.text().catch(() => "");
  if (crudo.length > MAX_BYTES_CUERPO) return error("Tu carta es demasiado grande para el buzón.", 413);
  let body: unknown;
  try {
    body = JSON.parse(crudo);
  } catch {
    return error("No pudimos leer tu carta. Inténtalo de nuevo.", 400);
  }

  // 2. Validación estricta + sanitización (Zod)
  const resultado = esquemaCarta.safeParse(body);
  if (!resultado.success) {
    const problema = resultado.error.issues[0];
    const campo = problema?.path[0];
    return error(problema?.message ?? "Revisa los datos de tu carta.", 400, typeof campo === "string" ? { campo } : {});
  }
  const { nombre, ciudad, carta, sello, sitio_web } = resultado.data;

  // 3. Límite por IP: 3 cartas cada 5 minutos. Se informa la espera para que el formulario se bloquee.
  const limite = limitar(ipCliente(request));
  if (!limite.permitido) {
    const minutos = Math.max(1, Math.ceil(limite.espera / 60));
    return error(
      locale === "en-US" ? `The reindeer need a break! You can send another letter in ${minutos} minute${minutos === 1 ? "" : "s"}.` : `¡Jo, jo, jo! Los renos necesitan descansar. Podrás enviar otra carta en ${minutos} minuto${minutos === 1 ? "" : "s"}.`,
      429, { espera: limite.espera }, { "Retry-After": String(limite.espera) },
    );
  }
  const cupo = { restantes: limite.restantes, espera: limite.espera };

  const registro: CartaRecord = {
    sello,
    id: crypto.randomUUID(),
    nombre,
    ciudad,
    carta,
    respuesta: generarRespuesta({ nombre, ciudad, carta }, locale),
    fecha: new Date().toISOString(),
  };

  // 4. Honeypot: si un bot rellenó el campo oculto, simulamos éxito sin guardar nada
  if (sitio_web) return NextResponse.json({ carta: registro, respuesta: registro.respuesta, ...cupo }, { status: 201 });

  // 5. Moderación del muro público
  const motivo = moderar(nombre, ciudad, carta);
  if (motivo) return error(motivo, 422, { campo: "carta" });

  cartasRecientes.unshift(registro);
  if (cartasRecientes.length > MAX_CARTAS_EN_MEMORIA) cartasRecientes.length = MAX_CARTAS_EN_MEMORIA;

  return NextResponse.json({ carta: registro, respuesta: registro.respuesta, ...cupo }, { status: 201 });
}
