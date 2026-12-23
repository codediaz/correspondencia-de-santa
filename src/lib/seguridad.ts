import { paises } from "./origen";
import { z } from "zod";
import { sellosNavidenos } from "@/lib/santa";

/* Utilidades de seguridad del servidor para el envío de cartas: sanitización, esquema,
   moderación de cartas y límite de envíos por IP. */

/** Quita etiquetas HTML y caracteres de control, y compacta espacios (conserva saltos de línea, máx. 2 seguidos). */
export function sanitizar(texto: string): string {
  return texto
    .normalize("NFC")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "")
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (c) => (c === "\n" ? c : ""))
    .replace(/[\t\p{Zs}]+/gu, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const texto = (min: number, max: number, campo: string, minimo: string) =>
  z.string({ error: `* Ingresa ${campo}` })
    .transform(sanitizar)
    .pipe(z.string().min(1, `* Ingresa ${campo}`).min(min, minimo).max(max, `* Máximo ${max} caracteres`));

export const esquemaCarta = z.object({
  nombre: texto(2, 40, "tu nombre", "* Tu nombre necesita al menos 2 letras"),
  ciudad: texto(2, 30, "tu ciudad", "* Tu ciudad necesita al menos 2 letras"),
  pais: z.string().length(2).refine(c=>Object.hasOwn(paises,c)),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  mensaje: texto(5, 500, "tu mensaje para Santa", "* Escribe un poquito más para Santa"),
  mensajero: z.enum(sellosNavidenos, { error: "Elige uno de los mensajeros del Polo Norte." }),
  // Honeypot: un humano nunca lo ve ni lo rellena.
  sitio_web: z.string().max(200).optional(),
});

/* ---- Moderación del muro "Cartas recientes" ---- */

const ENLACE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|info|ru|cn|top|link|ly|me|co|bot|app|dev|ec|mx|ar|cl|pe|uk|us|tv|gg|shop|site|online|store|club|live)\b)/i;

// Lista corta de groserías comunes en español e inglés (forma base, sin acentos).
const OFENSIVAS = [
  "puta", "puto", "putos", "putas", "mierda", "pendejo", "pendeja", "cabron", "cabrona", "verga", "chingar", "chinga",
  "chingada", "joder", "gilipollas", "culero", "culera", "marica", "maricon", "zorra", "imbecil", "idiota",
  "estupido", "estupida", "malparido", "hijueputa", "pinche", "mamon", "boludo", "pelotudo",
  "fuck", "shit", "bitch", "asshole", "cunt", "nigger", "faggot",
];
const CIFRAS: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "@": "a", "$": "s" };
const normalizar = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "").replace(/[01345@$]/g, c => CIFRAS[c]);
const PALABRAS_OFENSIVAS = new RegExp(`\\b(${OFENSIVAS.map(normalizar).join("|")})\\b`, "i");

/** Reconoce también las disimuladas: "m1erda", "p u t a", "pvta" o "puuuta". */
function ofensivo(texto: string) {
  const base = normalizar(texto);
  const junto = base.replace(/\b(?:[a-z][\s.*_-]+){2,}[a-z]\b/g, m => m.replace(/[^a-z]/g, ""));
  return [base, junto, junto.replace(/v/g, "u"), junto.replace(/([a-z])\1+/g, "$1")].some(t => PALABRAS_OFENSIVAS.test(t));
}

// Contenido sexual. No se publica, pero Santa conserva su respuesta: puede ser alguien pidiendo ayuda.
const SEXUAL = /\b(sexo|sexual|sexuales|pene|vagina|porno|pornografia|follar|sex|porn|penis)\b/i;

const CORREO = /[\p{L}\d._%+-]+\s*(?:@|\barroba\b|[([]\s*at\s*[)\]])\s*[\p{L}\d-]+\s*(?:\.|\bpunto\b|\bdot\b)\s*\p{L}{2,}/iu;
// Siete cifras o más, una vez quitadas las fechas y las cantidades redondas ("1.000.000").
const NO_TELEFONO = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{1,3}(?:[.,\s]?000)+\b/g;
const TELEFONO = /(?:\d[\s().-]{0,2}){7,}/;
const DIRECCION = new RegExp([
  String.raw`(?<!\p{L})(?:avenida|av\.?|calle|pasaje|jiron)\s+(?:(?!hay\s|con\s|tiene|viven\s|somos\s|juegan\s)[\p{L}.]+\s+){0,3}(?:#|n[o°º]\.?|numero)?\s*\d{1,5}(?!\d)`,
  String.raw`(?<!\p{L})(?:carrera|cra\.?|cl\.)\s*\d+\s*[a-z]?\s*(?:#|n[o°º]|con\s+calle|-)`,
  String.raw`(?<!\d)\d{1,5}\s+(?:\p{L}+\s+){1,2}(?:street|avenue|road|lane|boulevard)(?!\p{L})`,
].join("|"), "iu");

/** Correos, teléfonos y direcciones: el buzón es público y puede haber menores. */
export function datosPersonales(...textos: string[]) {
  return textos.some(texto => {
    const plano = texto.normalize("NFD").replace(/\p{Mn}/gu, "");
    return CORREO.test(plano) || TELEFONO.test(plano.replace(NO_TELEFONO, " ")) || DIRECCION.test(plano);
  });
}

export const contenidoSexual = (...textos: string[]) => SEXUAL.test(normalizar(textos.join(" ")));

const PETICIONES_INAPROPIADAS = /\b(robar|robo|asaltar|matar|asesinar|arma|armas|pistola|bomba|droga|drogas|hackear|estafar|secuestrar|violencia|suicidio|steal|rob|kill|murder|weapon|gun|bomb|drugs|hack|scam)\b/i;

/** Enlaces y groserías: nunca se publican, aunque la IA apruebe la carta. */
export function vetar(...textos: string[]): string | null {
  const todo = textos.join(" ");
  if (ENLACE.test(todo)) return "Las cartas a Santa no pueden incluir enlaces ni direcciones web.";
  if (ofensivo(todo)) return "Tu carta tiene palabras que no son amables. ¡Santa prefiere los mensajes bonitos!";
  return null;
}

/** Lo que nunca se publica, lo apruebe quien lo apruebe. */
export const impublicable = (...textos: string[]) => Boolean(vetar(...textos)) || datosPersonales(...textos) || contenidoSexual(...textos);

/** Filtro completo sin IA: motivo de rechazo o null si el texto es apto para guardar. */
export function moderar(...textos: string[]): string | null {
  const veto = vetar(...textos);
  if (veto) return veto;
  if (datosPersonales(...textos)) return "Tu carta incluye datos personales y el buzón es público.";
  if (contenidoSexual(...textos)) return "Santa no puede publicar esta carta.";
  if (PETICIONES_INAPROPIADAS.test(normalizar(textos.join(" ")))) return "Santa solo puede responder deseos amables y positivos.";
  return null;
}

// Respaldo sin IA: cuentas y consultas evidentes que no son una carta.
const NUMERO = "(?:\\d+|un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|one|two|three|four|five|six|seven|eight|nine|ten)";
const CUENTA = new RegExp(`(?<!\\p{L})${NUMERO}\\s*(?:[+*/x×÷=-]|mas|menos|por|entre|plus|minus|times|divided by)\\s*${NUMERO}(?!\\p{L})`, "iu");
const CONSULTA = /^[\s¿¡]*(cuanto (es|son)|cual es la capital|resuelve|traduce|calcula|how much is|what is \d|what is the capital|solve|translate|calculate)(?!\p{L})/iu;

/** Detecta sin IA los mensajes breves que solo piden resolver algo. */
export function esAjena(carta: string) {
  const texto = carta.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
  return texto.length < 120 && (CONSULTA.test(texto) || (CUENTA.test(texto) && texto.length < 50));
}

/* ---- Límite de envíos por IP: 3 cartas cada 5 minutos (ventana deslizante en memoria, por instancia) ---- */

export const VENTANA_MS = 5 * 60 * 1000;
export const MAX_ENVIOS = 3;
const envios = new Map<string, number[]>();

const segundosHasta = (t: number, ahora: number) => Math.max(1, Math.ceil((t + VENTANA_MS - ahora) / 1000));

/**
 * Registra un envío de la IP. Si ya agotó el cupo devuelve { permitido: false, espera };
 * si no, lo cuenta y devuelve cuántos quedan y, si era el último, cuánto falta para el siguiente.
 */
export function limitar(ip: string, ahora = Date.now()): { permitido: boolean; restantes: number; espera: number } {
  const recientes = (envios.get(ip) ?? []).filter((t) => ahora - t < VENTANA_MS);
  if (recientes.length >= MAX_ENVIOS) {
    envios.set(ip, recientes);
    return { permitido: false, restantes: 0, espera: segundosHasta(recientes[0], ahora) };
  }
  recientes.push(ahora);
  envios.set(ip, recientes);
  // Limpieza ocasional para que el mapa no crezca sin fin.
  if (envios.size > 5000) for (const [k, v] of envios) if (v.every((t) => ahora - t >= VENTANA_MS)) envios.delete(k);
  const restantes = MAX_ENVIOS - recientes.length;
  return { permitido: true, restantes, espera: restantes === 0 ? segundosHasta(recientes[0], ahora) : 0 };
}

/** IP del cliente. En Cloud Run el balanceador añade la IP real al final de X-Forwarded-For. */
export function ipCliente(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  const ultima = xff?.split(",").map((s) => s.trim()).filter(Boolean).at(-1);
  return ultima || request.headers.get("x-real-ip") || "desconocida";
}

/** Red del cliente: la IPv4 completa o el /64 de IPv6, porque una sola conexión dispone de todo ese bloque. */
export function redCliente(request: Request) {
  const ip = ipCliente(request).toLowerCase();
  const v4 = ip.match(/^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/)?.[1];
  if (v4) return v4;
  if (!/^[0-9a-f:]+$/.test(ip) || !ip.includes(":")) return ip;
  const [antes, despues] = ip.split("::");
  const inicio = antes ? antes.split(":") : [];
  const fin = despues ? despues.split(":") : [];
  const grupos = despues === undefined ? inicio : [...inicio, ...Array<string>(Math.max(0, 8 - inicio.length - fin.length)).fill("0"), ...fin];
  return grupos.slice(0, 4).map(g => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

/* ---- Entrada de las rutas POST ---- */

/** JSON estricto y enviado desde esta web. Un formulario de otra página no puede cumplirlo. */
export function esPeticionPropia(request: Request) {
  const tipo = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  const sitio = request.headers.get("sec-fetch-site");
  return tipo === "application/json" && (!sitio || sitio === "same-origin");
}

/** Lee el cuerpo sin guardar nunca más de `max` bytes. Devuelve null si los supera. */
export async function leerCuerpo(request: Request, max: number): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > max) return null;
  if (!request.body) return "";
  const lector = request.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) return Buffer.concat(partes).toString("utf8");
    total += value.byteLength;
    if (total > max) {
      void lector.cancel().catch(() => {});
      return null;
    }
    partes.push(value);
  }
}
