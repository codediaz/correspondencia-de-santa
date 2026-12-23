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

const ENLACE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|info|ru|cn|top|link|ly|me|co)\b)/i;

// Lista corta de groserías comunes en español e inglés (forma base, sin acentos).
const OFENSIVAS = [
  "puta", "puto", "putos", "putas", "mierda", "pendejo", "pendeja", "cabron", "cabrona", "verga", "chingar", "chinga",
  "chingada", "joder", "gilipollas", "culero", "culera", "marica", "maricon", "zorra", "imbecil", "idiota",
  "estupido", "estupida", "malparido", "hijueputa", "pinche", "mamon", "boludo", "pelotudo",
  "fuck", "shit", "bitch", "asshole", "cunt", "nigger", "faggot",
];
const normalizar = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "").replace(/[0@4]/g, (c) => ({ "0": "o", "@": "a", "4": "a" })[c]!);
const PALABRAS_OFENSIVAS = new RegExp(`\\b(${OFENSIVAS.map(normalizar).join("|")})\\b`, "i");

const PETICIONES_INAPROPIADAS = /\b(robar|robo|asaltar|matar|asesinar|arma|armas|pistola|bomba|droga|drogas|hackear|estafar|secuestrar|violencia|suicidio|steal|rob|kill|murder|weapon|gun|bomb|drugs|hack|scam)\b/i;

/** Enlaces y groserías: nunca se publican, aunque la IA apruebe la carta. */
export function vetar(...textos: string[]): string | null {
  const todo = textos.join(" ");
  if (ENLACE.test(todo)) return "Las cartas a Santa no pueden incluir enlaces ni direcciones web.";
  if (PALABRAS_OFENSIVAS.test(normalizar(todo))) return "Tu carta tiene palabras que no son amables. ¡Santa prefiere los mensajes bonitos!";
  return null;
}

/** Filtro completo sin IA: motivo de rechazo o null si el texto es apto para guardar. */
export function moderar(...textos: string[]): string | null {
  const veto = vetar(...textos);
  if (veto) return veto;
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
