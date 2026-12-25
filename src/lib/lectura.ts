/** Tiempo de cada carta en pantalla según su longitud: de 10 a 20 segundos. */
export const LECTURA_MIN_MS = 10000, LECTURA_MAX_MS = 20000, MS_POR_LETRA = 65;
export const tiempoDeLectura = (mensaje: string) =>
  Math.min(LECTURA_MAX_MS, Math.max(LECTURA_MIN_MS, [...mensaje].length * MS_POR_LETRA));

/** Desplazamiento automático de las cartas que no caben: quietas al principio y al final, y lentas en medio. */
export const REPOSO_MS = 2500, PIXELES_POR_SEGUNDO = 20;
export const tiempoDeDesplazamiento = (exceso: number) =>
  exceso > 1 ? 2 * REPOSO_MS + exceso / PIXELES_POR_SEGUNDO * 1000 : 0;

/** Cada marca indica cuándo aparece un grafema, sin separar tildes ni emojis. */
export function ritmoRespuesta(texto: string, idioma: string) {
  const marcas: { ms: number; corte: number }[] = [];
  let escritura = 0, enSalto = false;
  const letras = new Intl.Segmenter(idioma, { granularity: "grapheme" }).segment(texto);
  for (const { segment, index } of letras) {
    escritura += 45;
    marcas.push({ ms: escritura, corte: index + segment.length });
    const salto = /[\r\n]/.test(segment);
    if (salto && !enSalto) escritura += 350;
    else if (segment === ",") escritura += 140;
    else if (/[.!?]/.test(segment)) escritura += 280;
    enSalto = salto;
  }
  const margen = Math.min(6500, 3500 + marcas.length * 5);
  return { marcas, escritura, margen };
}

/** Tamaño de letra de partida; si aun así no cabe, la tarjeta lo reduce lo justo. */
export type Largo = "corta" | "media" | "larga";
export const largoDe = (mensaje: string): Largo => {
  const n = [...mensaje].length;
  return n <= 140 ? "corta" : n <= 300 ? "media" : "larga";
};
