import { preferredLocale, translate } from "@/lib/locale";
import { type NextRequest, NextResponse } from "next/server";
import { generarRespuestaConGemini } from "@/lib/gemini";
import { generarRespuesta, type CartaRecord } from "@/lib/santa";
import { guardar, nube, recientes, reservar, sesion } from "@/lib/buzon";
import { esquemaCarta, ipCliente, limitar, moderar } from "@/lib/seguridad";

const MAX_BYTES_CUERPO = 8 * 1024;

const errorResponse = (mensaje: string, status: number, extra: Record<string, unknown> = {}, headers?: HeadersInit) =>
  NextResponse.json({ error: mensaje, ...extra }, { status, headers });

export async function GET(request: NextRequest) {
  const usuario = sesion(request);
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const cartas = usuario ? await recientes(usuario.propietario) : [];
    return NextResponse.json({ cartas }, { headers });
  } catch {
    return NextResponse.json({ error: "Buzón no disponible" }, { status: 503, headers });
  }
}

export async function POST(request: NextRequest) {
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

  // 4. Honeypot: si un bot rellenó el campo oculto, simulamos éxito sin llamar a Gemini ni guardar nada
  if (sitio_web) {
    const respuestaSimulada = generarRespuesta({ nombre, ciudad, carta }, locale);
    const registroSimulado: CartaRecord = {
      sello,
      id: crypto.randomUUID(),
      nombre,
      ciudad,
      carta,
      respuesta: respuestaSimulada,
      fecha: new Date().toISOString(),
    };
    return NextResponse.json({ carta: registroSimulado, respuesta: respuestaSimulada, ...cupo }, { status: 201 });
  }

  const usuario = sesion(request, true)!;
  const registro: CartaRecord = {
    sello, nombre, ciudad, carta, id: crypto.randomUUID(), locale,
    respuesta: "", fecha: new Date().toISOString(),
  };

  async function* eventos() {
    yield { inicio: registro, ...cupo };
    let disponible = !moderar(nombre, ciudad, carta);
    if (disponible) {
      try {
        disponible = await reservar();
      } catch {
        console.warn("[Santa] Sin acceso al contador. Se usará la postal local.");
        disponible = false;
      }
    }
    if (request.signal.aborted) return;
    if (disponible && process.env.SANTA_TEXT === "gemini") {
      for await (const parte of generarRespuestaConGemini({ nombre, ciudad, carta }, locale, request.signal)) {
        registro.respuesta = parte.local ?? registro.respuesta + parte.delta;
        yield parte;
      }
    } else {
      registro.respuesta = generarRespuesta(registro, locale);
      yield { local: registro.respuesta };
    }
    if (request.signal.aborted || !registro.respuesta) return;
    if (disponible) {
      try {
        registro.audio = Boolean(nube());
        await guardar(usuario.propietario, { ...registro, guardada: true });
        registro.guardada = true;
      } catch {
        console.warn("[Santa] No se pudo guardar la carta.");
        registro.audio = false;
      }
    }
    yield { fin: true, audio: registro.audio, guardada: registro.guardada };
  }

  const flujo = eventos();
  if (!request.headers.get("accept")?.includes("application/x-ndjson")) {
    for await (const evento of flujo) {
      if ("fin" in evento) break;
    }
    return NextResponse.json({ carta: registro, respuesta: registro.respuesta, ...cupo }, { status: 201, headers: usuario.headers });
  }

  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    async pull(controller) {
      const { done, value } = await flujo.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(JSON.stringify(value) + "\n"));
    },
    async cancel() { await flujo.return(undefined); },
  }), {
    status: 201,
    headers: {
      ...usuario.headers,
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
