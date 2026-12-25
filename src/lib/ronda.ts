/* Recorrido de la Noche de Navidad: cada ronda muestra todas las cartas una vez, aunque se recargue la página o lleguen otras. */

type Carta = { id: string };
export type Ronda<C extends Carta> = {
  lista: C[];
  fuente: C[];
  seenIds: Set<string>;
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

const CLAVE_SESION = "noche-ids-v1";
export function leerIds(): string[] {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(CLAVE_SESION) ?? "[]");
    return Array.isArray(ids) ? ids.filter(id => typeof id === "string") : [];
  } catch { return []; }
}
export function guardarIds(ids: Set<string>) {
  try { sessionStorage.setItem(CLAVE_SESION, JSON.stringify([...ids])); } catch {}
}

/** Las vistas cambian cada ronda. Los ids conocidos duran toda la sesión. */
export function empezar<C extends Carta>(fuente: C[], vistas: string[], cargado: boolean, preferida?: string, conocidos: Iterable<string> = []): Ronda<C> {
  const lista = [...new Map(fuente.map(c => [c.id, c])).values()];
  const id = lista.find(c => c.id === preferida)?.id ?? pendiente(lista, vistas);
  const seenIds = new Set([...conocidos, ...lista.map(c => c.id)]);
  return { lista, fuente, seenIds, id: id ?? lista[0]?.id, cola: [], vistas: id || !lista.length ? vistas : [], cargado };
}

export function recibir<C extends Carta>(ronda: Ronda<C>, fuente: C[]): Ronda<C> {
  if (!ronda.cargado) return empezar(fuente, ronda.vistas, true, ronda.id, ronda.seenIds);
  const vigentes = new Map(fuente.map(c => [c.id, c]));
  const seenIds = new Set(ronda.seenIds);
  const llegadas = [...vigentes.keys()].filter(id => !seenIds.has(id)).reverse();
  for (const id of llegadas) seenIds.add(id);
  // Mantener el folio y el contenido en lectura aunque el servidor ordene por fecha.
  const lista: C[] = [];
  const pendientes = new Map(vigentes);
  for (const c of ronda.lista) {
    const vigente = pendientes.get(c.id);
    if (vigente) lista.push(c.id === ronda.id ? c : vigente);
    pendientes.delete(c.id);
  }
  lista.push(...pendientes.values());
  // Una tanda nueva puede desplazar la carta activa fuera del límite del buzón.
  // Conservarla hasta terminar la lectura, sin incluirla en la siguiente ronda.
  const folio = ronda.lista.findIndex(c => c.id === ronda.id);
  const posicion = lista.findIndex(c => c.id === ronda.id);
  if (folio >= 0 && (llegadas.length || !ronda.fuente.some(c => c.id === ronda.id)) && posicion !== folio) {
    if (posicion >= 0) lista.splice(posicion, 1);
    lista.splice(folio, 0, ronda.lista[folio]);
  }
  const vistas = ronda.vistas.filter(id => vigentes.has(id));
  const cola = [...ronda.cola.filter(id => vigentes.has(id)), ...llegadas];
  const id = ronda.id && lista.some(c => c.id === ronda.id) ? ronda.id : cola.shift() ?? pendiente(lista, vistas) ?? lista[0]?.id;
  return { lista, fuente, seenIds, id, vistas, cargado: true, cola };
}

/** Da por leída la carta actual y pasa a la siguiente sin leer. Cuando no queda ninguna, empieza otra ronda. */
export function avanzar<C extends Carta>(ronda: Ronda<C>): Ronda<C> {
  const { id } = ronda;
  const lista = id && !ronda.fuente.some(c => c.id === id) ? ronda.lista.filter(c => c.id !== id) : ronda.lista;
  if (!lista.length) return id ? { ...ronda, lista, id: undefined, cola: [] } : ronda;
  const vistas = id && !ronda.vistas.includes(id) ? [...ronda.vistas, id] : ronda.vistas;
  const proxima = ronda.cola[0] ?? pendiente(lista, vistas, lista.findIndex(c => c.id === id) + 1);
  if (proxima) return { ...ronda, lista, id: proxima, vistas, cola: ronda.cola.filter(c => c !== proxima) };
  return { ...ronda, lista, id: (lista.find(c => c.id !== id) ?? lista[0]).id, vistas: [], cola: [] };
}

/** El globo dibuja una ruta por ciudad: se limita a las más nuevas, siempre con la que se está leyendo. */
export const MAX_RUTAS = 40;
export function paraDibujar<C extends Carta>(lista: C[], actual?: C) {
  const nuevas = lista.slice(0, MAX_RUTAS);
  return !actual || nuevas.some(c => c.id === actual.id) ? nuevas : [...nuevas.slice(0, -1), actual];
}
