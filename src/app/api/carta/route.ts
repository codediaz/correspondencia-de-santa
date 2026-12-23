import { coordenadas, type Luz } from "@/lib/origen";
import { idMapa, publicar, mapa, bucketMapa } from "@/lib/mapa";
import { preferredLocale, translate } from "@/lib/locale";
import { type NextRequest, NextResponse } from "next/server";
import { atenderCarta } from "@/lib/gemini";
import { pulirCarta, pulirNombre } from "@/lib/redaccion";
import { generarRespuesta, respuestaModeradaSanta, type CartaRecord } from "@/lib/santa";
import { guardar, nube, recientes, reservar, sesion, vozActiva } from "@/lib/buzon";
import { esquemaCarta, ipCliente, esAjena, limitar, moderar } from "@/lib/seguridad";

const MAX_BYTES_CUERPO = 8 * 1024;

const errorResponse = (mensaje: string, status: number, extra: Record<string, unknown> = {}, headers?: HeadersInit) =>
  NextResponse.json({ error: mensaje, ...extra }, { status, headers });

export async function GET(request: NextRequest) {
  const usuario = sesion(request);
  const headers = { "Cache-Control": "private, no-store" };
  try {
    if (request.nextUrl.searchParams.has("coleccion")) {
      const firebase = Boolean(bucketMapa());
      const privadas = usuario ? await recientes(usuario.propietario) : [];
      const cartas = firebase ? (await mapa()).map(luz => {
        const propia = privadas.find(postal => postal?.id === luz.id);
        return { ...luz, respuesta: propia?.respuesta, audio: propia?.audio };
      }) : privadas;
      return NextResponse.json({ origen: firebase ? "firebase" : "local", cartas, voz: vozActiva() }, { headers });
    }
    const cartas = usuario ? await recientes(usuario.propietario) : [];
    return NextResponse.json({ cartas, voz: vozActiva() }, { headers });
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
  const { nombre, ciudad, pais, mensaje: carta, mensajero: sello, sitio_web } = resultado.data;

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
    sello, nombre, pais, ciudad, carta, id: idMapa(Date.now()), locale,
    respuesta: "", fecha: new Date().toISOString(),
  };

  let luz: Luz | undefined;
  async function* eventos() {
    yield { inicio: registro, ...cupo };
    const conGemini = process.env.SANTA_TEXT === "gemini";
    // Sin IA decide el filtro de palabras. Con IA decide el contexto ("Rob" es un nombre, no un robo).
    const sospecha = moderar(nombre, ciudad, carta) ? "cruel" : esAjena(carta) ? "ajena" : undefined;
    let disponible = conGemini || !sospecha;
    if (disponible) {
      try {
        disponible = await reservar();
      } catch {
        console.warn("[Santa] Sin acceso al contador. Se usará la postal local.");
        disponible = false;
      }
    }
    if (request.signal.aborted) return;
    const atendida = disponible && conGemini ? await atenderCarta({ nombre, ciudad, carta }, locale, request.signal) : null;
    if (request.signal.aborted) return;
    if (atendida) {
      Object.assign(registro, atendida);
      yield { respuesta: registro.respuesta };
    } else {
      Object.assign(registro, { nombre: pulirNombre(nombre), ciudad: pulirNombre(ciudad), carta: pulirCarta(carta) });
      registro.motivo = sospecha;
      registro.respuesta = sospecha ? respuestaModeradaSanta(locale, sospecha) : generarRespuesta(registro, locale);
      yield { local: registro.respuesta };
    }
    registro.rechazada = Boolean(registro.motivo);
    if (disponible && !registro.rechazada) {
      const demo = process.env.SANTA_STORAGE === "memory" && (!conGemini || atendida);
      if (demo || (atendida && bucketMapa())) {
        const publica = {id:registro.id, nombre:registro.nombre, ciudad:registro.ciudad, pais,
          ...coordenadas(pais,ciudad), mensaje:registro.carta, mensajero:sello, createdAt:registro.fecha, locale};
        try {
          await publicar(publica);
          luz = publica;
        } catch { console.warn("[Santa] Mapa no disponible."); }
      }
      try {
        registro.audio = vozActiva() && Boolean(nube());
        const postal: CartaRecord = { ...registro, guardada: true };
        delete postal.rechazada;
        delete postal.motivo;
        await guardar(usuario.propietario, postal);
        registro.guardada = true;
      } catch {
        console.warn("[Santa] No se pudo guardar la carta.");
        registro.audio = false;
      }
    }
    yield {
      fin: true, almacenamientoLocal: !bucketMapa(), luz, audio: registro.audio, guardada: registro.guardada, rechazada: registro.rechazada, motivo: registro.motivo,
      textos: { nombre: registro.nombre, ciudad: registro.ciudad, carta: registro.carta },
    };
  }

  const flujo = eventos();
  if (!request.headers.get("accept")?.includes("application/x-ndjson")) {
    for await (const evento of flujo) {
      if ("fin" in evento) break;
    }
    return NextResponse.json({ carta: registro, luz, respuesta: registro.respuesta, ...cupo }, { status: 201, headers: usuario.headers });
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
