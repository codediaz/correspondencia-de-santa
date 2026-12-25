import datos from "./paises.json";

export const paises = datos as unknown as Record<string, [number, number, Record<string, [number, number]>]>;
export const normalizar = (s: string) => s.trim().normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase();
/** Hasta tres opciones para lo escrito: primero las que empiezan igual, luego por palabra y al final las que lo contienen. */
export function sugerir<T extends { nombre: string }>(opciones: T[], consulta: string, maximo = 3): T[] {
  const buscado = normalizar(consulta);
  if (!buscado) return [];
  const rango = (nombre: string) => {
    const n = normalizar(nombre);
    return n.startsWith(buscado) ? 0 : n.split(/[\s-]+/).some(p => p.startsWith(buscado)) ? 1 : n.includes(buscado) ? 2 : 3;
  };
  return opciones.map(o => ({ o, r: rango(o.nombre) })).filter(x => x.r < 3)
    .sort((a, b) => a.r - b.r).slice(0, maximo).map(x => x.o);
}
export function coordenadas(pais: string, ciudad: string) {
  const [a, b, lista] = paises[pais];
  const clave = Object.keys(lista).find(c => normalizar(c) === normalizar(ciudad));
  const [lat, lng] = clave ? lista[clave] : [a, b];
  return { lat, lng };
}

export interface Luz {
  id: string; nombre: string; pais: string; ciudad: string; lat: number; lng: number;
  mensaje: string; respuesta?: string; mensajero: string; createdAt: string; locale: "es" | "en-US";
}
