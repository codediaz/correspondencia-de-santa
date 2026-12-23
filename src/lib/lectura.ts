/** Tiempo de cada carta en pantalla según su longitud: de 10 a 20 segundos. */
export const LECTURA_MIN_MS = 10000, LECTURA_MAX_MS = 20000, MS_POR_LETRA = 65;
export const tiempoDeLectura = (mensaje: string) =>
  Math.min(LECTURA_MAX_MS, Math.max(LECTURA_MIN_MS, [...mensaje].length * MS_POR_LETRA));

/** Desplazamiento automático de las cartas que no caben: quietas al principio y al final, y lentas en medio. */
export const REPOSO_MS = 2500, PIXELES_POR_SEGUNDO = 20;
export const tiempoDeDesplazamiento = (exceso: number) =>
  exceso > 1 ? 2 * REPOSO_MS + exceso / PIXELES_POR_SEGUNDO * 1000 : 0;

/** Tamaño de letra de partida; si aun así no cabe, la tarjeta lo reduce lo justo. */
export type Largo = "corta" | "media" | "larga";
export const largoDe = (mensaje: string): Largo => {
  const n = [...mensaje].length;
  return n <= 140 ? "corta" : n <= 300 ? "media" : "larga";
};
