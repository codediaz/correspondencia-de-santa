import { z } from "zod";
import { coordenadas, paises, type Luz } from "./origen";
import { sellos, type CartaRecord } from "./santa";

const texto = z.string().trim().min(1);
const base = z.object({
  id: texto, nombre: texto, ciudad: texto,
  pais: z.string().refine(p => Object.hasOwn(paises, p)),
  locale: z.enum(["es", "en-US"]).default("es"),
  respuesta: z.string().default(""), audio: z.boolean().optional(),
});
const sello = z.enum(Object.keys(sellos) as [keyof typeof sellos, ...(keyof typeof sellos)[]]);
const postal = base.extend({
  carta: texto, fecha: z.iso.datetime({ offset: true }), sello: sello.default("Luna"),
  rechazada: z.literal(false).optional(),
});
const luz = base.extend({
  mensaje: texto, createdAt: z.iso.datetime({ offset: true }), mensajero: sello,
  lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
});

export function normalizarCartas(datos: unknown): CartaRecord[] {
  const cartas: CartaRecord[] = [];
  for (const valor of Array.isArray(datos) ? datos : []) {
    const p = postal.safeParse(valor);
    if (p.success) cartas.push({ ...p.data, fecha: new Date(p.data.fecha).toISOString() });
    else {
      const l = luz.safeParse(valor);
      if (!l.success) continue;
      const { mensaje, createdAt, mensajero, nombre, ciudad, pais, id, locale, respuesta, audio } = l.data;
      cartas.push({ id, nombre, ciudad, pais, locale, respuesta, audio, carta: mensaje, sello: mensajero, fecha: new Date(createdAt).toISOString() });
    }
  }
  cartas.sort((a,b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id));
  const ids = new Set<string>();
  return cartas.filter(c => !ids.has(c.id) && ids.add(c.id));
}

export function paraGlobo(c: CartaRecord): Luz {
  const pais = c.pais!;
  return { id: c.id, nombre: c.nombre, ciudad: c.ciudad, pais, ...coordenadas(pais, c.ciudad),
    createdAt: c.fecha, mensaje: c.carta, respuesta: c.respuesta, mensajero: c.sello ?? "Luna", locale: c.locale ?? "es" };
}
