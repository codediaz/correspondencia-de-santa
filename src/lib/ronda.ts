/* Recorrido de la Noche de Navidad: cada ronda muestra todas las cartas una vez, aunque se recargue la página o lleguen otras. */

type Carta = { id: string };
export type Ronda<C extends Carta> = {
  lista: C[];
  /** Carta en pantalla. Se fija por id: así una llegada no la desplaza a media lectura. */
  id?: string;
  /** Llegadas con la escena abierta: se leen justo después de la actual. */
  cola: string[];
  /** Cartas ya leídas en esta ronda. */
  vistas: string[];
  cargado: boolean;
};

const CLAVE = "noche-vistas-v1";
export function leerVistas(): string[] {
  try {
    const datos: unknown = JSON.parse(localStorage.getItem(CLAVE) ?? "[]");
    return Array.isArray(datos) ? datos.filter(id => typeof id === "string") : [];
  } catch { return []; }
}
export function guardarVistas(vistas: string[]) {
  try { localStorage.setItem(CLAVE, JSON.stringify(vistas)); } catch {}
}

/** Primera carta sin leer, buscando desde `inicio` y dando la vuelta. */
function pendiente(lista: Carta[], vistas: string[], inicio = 0) {
  const leidas = new Set(vistas);
  return [...lista.slice(inicio), ...lista.slice(0, inicio)].find(c => !leidas.has(c.id))?.id;
}

/** Empieza por la carta recién enviada o retoma la ronda donde se quedó. */
export function empezar<C extends Carta>(lista: C[], vistas: string[], cargado: boolean, preferida?: string): Ronda<C> {
  const id = lista.find(c => c.id === preferida)?.id ?? pendiente(lista, vistas);
  return id || !lista.length ? { lista, id, cola: [], vistas, cargado } : { lista, id: lista[0].id, cola: [], vistas: [], cargado };
}

export function recibir<C extends Carta>(ronda: Ronda<C>, lista: C[]): Ronda<C> {
  if (!ronda.cargado) return empezar(lista, ronda.vistas, true);
  const conocidas = new Set(ronda.lista.map(c => c.id)), vigentes = new Set(lista.map(c => c.id));
  const llegadas = lista.filter(c => !conocidas.has(c.id)).map(c => c.id).reverse();
  const vistas = ronda.vistas.filter(id => vigentes.has(id));
  const id = ronda.id && vigentes.has(ronda.id) ? ronda.id : empezar(lista, vistas, true).id;
  return { lista, id, vistas, cargado: true, cola: [...ronda.cola.filter(c => vigentes.has(c)), ...llegadas].filter(c => c !== id) };
}

/** Da por leída la carta actual y pasa a la siguiente sin leer. Cuando no queda ninguna, empieza otra ronda. */
export function avanzar<C extends Carta>(ronda: Ronda<C>): Ronda<C> {
  const { lista, id } = ronda;
  if (!lista.length) return ronda;
  const vistas = id && !ronda.vistas.includes(id) ? [...ronda.vistas, id] : ronda.vistas;
  const proxima = ronda.cola[0] ?? pendiente(lista, vistas, lista.findIndex(c => c.id === id) + 1);
  if (proxima) return { ...ronda, id: proxima, vistas, cola: ronda.cola.filter(c => c !== proxima) };
  return { ...ronda, id: (lista.find(c => c.id !== id) ?? lista[0]).id, vistas: [], cola: [] };
}

/** El globo dibuja una ruta por ciudad: se limita a las más nuevas, siempre con la que se está leyendo. */
export const MAX_RUTAS = 40;
export function paraDibujar<C extends Carta>(lista: C[], actual?: C) {
  const nuevas = lista.slice(0, MAX_RUTAS);
  return !actual || nuevas.some(c => c.id === actual.id) ? nuevas : [...nuevas.slice(0, -1), actual];
}
