/* Pulido de textos del remitente: mayúsculas y puntuación básicas, y control de las correcciones de la IA. */

const PARTICULAS = new Set(["de", "del", "la", "las", "los", "y", "of", "the"]);
const enMayusculas = (texto: string) => /\p{Lu}{2}/u.test(texto) && !/\p{Ll}/u.test(texto);
/** Un texto TODO EN MAYÚSCULAS pasa a minúsculas; el resto queda igual. */
export const sinGritos = (texto: string) => enMayusculas(texto) ? texto.toLowerCase() : texto;
const capital = (palabra: string) => palabra.replace(/\p{L}/u, letra => letra.toUpperCase());

/** Nombres y ciudades: "ana de la cruz" → "Ana de la Cruz". Respeta formas mixtas como "McKay". */
export function pulirNombre(texto: string) {
  const base = sinGritos(texto);
  return base.trim().split(/\s+/).map((palabra, i) => i > 0 && PARTICULAS.has(palabra) ? palabra : capital(palabra)).join(" ");
}

/** Carta sin IA: arregla mayúsculas y punto final, sin intentar corregir la ortografía. */
export function pulirCarta(texto: string, max = 500) {
  const base = sinGritos(texto).trim();
  const pulida = base
    .replace(/(^|[.!?…]\s+|\n\s*)([¿¡"“]*)(\p{Ll})/gu, (_, antes, signos, letra) => antes + signos + letra.toUpperCase())
    .replace(/(?<!\p{L})(santa|navidad|christmas)(?!\p{L})/gu, capital)
    .replace(/(?<![\p{L}'’])i(?=['’\s]|$)/gu, (letra, pos: number, todo: string) => /\b(the|my|and|you|would|want)\b/i.test(todo) ? "I" : letra);
  return /[\p{L}\p{N}]$/u.test(pulida) && pulida.length < max ? pulida + "." : pulida;
}

function distancia(a: string, b: string) {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) {
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    fila = nueva;
  }
  return fila[b.length];
}

const soloLetras = (texto: string) => texto.normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

/** true si `corregida` arregla el original sin reescribirlo: la carta debe seguir siendo de quien la escribió. */
export function esCorreccionFiel(original: string, corregida: string, max: number) {
  if (!corregida || corregida.length > max) return false;
  const a = soloLetras(original), b = soloLetras(corregida);
  return b.length > 0 && distancia(a, b) <= Math.max(3, a.length * .35);
}
