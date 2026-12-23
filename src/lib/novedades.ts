type Carta = { id: string; fecha: string };
export type Novedades = {
  conocidas: ReadonlySet<string>;
  /** Fecha de la carta más antigua de la primera carga. */
  desde: string;
  sinVer: number;
};

/**
 * Cartas llegadas en esta sesión con el buzón cerrado. La primera carga solo fija el punto de partida.
 * Se acumulan aparte porque el servidor entrega únicamente las más recientes: las que salen de la lista siguen contando.
 */
export function recibirCartas(previo: Novedades | undefined, cartas: Carta[], abierto: boolean): Novedades {
  if (!previo) {
    const desde = cartas.reduce((min, c) => !min || c.fecha < min ? c.fecha : min, "");
    return { conocidas: new Set(cartas.map(c => c.id)), desde, sinVer: 0 };
  }
  const llegadas = cartas.filter(c => !previo.conocidas.has(c.id));
  if (!llegadas.length && !(abierto && previo.sinVer)) return previo;
  // Al borrarse una carta puede entrar en la lista otra anterior a todas: es antigua, no una novedad.
  const nuevas = llegadas.filter(c => c.fecha >= previo.desde).length;
  return {
    ...previo,
    conocidas: new Set([...previo.conocidas, ...llegadas.map(c => c.id)]),
    sinVer: abierto ? 0 : previo.sinVer + nuevas,
  };
}

export const textoNovedades = (cantidad: number) => cantidad > 99 ? "99+" : String(cantidad);
