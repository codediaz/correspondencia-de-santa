import { Storage } from "@google-cloud/storage";
import { z } from "zod";
import { esquemaCarta } from "./seguridad";
import type { Luz } from "./origen";

const limite = 40;
const local = new Map<string, Luz>();
// Cada carta publicada es inmutable: se descarga una vez por instancia. El listado se comparte unos segundos
// entre todas las visitas, así el coste no depende de cuánta gente mire la escena.
const leidas = new Map<string, Luz>();
const VIGENCIA_MS = 4000;
let listado: { vence: number; cartas: Promise<Luz[]> } | undefined;
const storage = new Storage();
export function bucketMapa() {
  if (process.env.SANTA_STORAGE === "memory") return null;
  const nombre = process.env.FIREBASE_STORAGE_BUCKET || process.env.SANTA_BUCKET;
  return nombre ? storage.bucket(nombre) : null;
}

// Storage lista por nombre ascendente. UUIDv8 con milisegundos invertidos en los primeros 48 bits.
export function idMapa(ms: number) {
  const prefijo = (0xffffffffffff - ms).toString(16).padStart(12, "0");
  return prefijo.slice(0, 8) + "-" + prefijo.slice(8) + "-8" + crypto.randomUUID().slice(15);
}
const esquema = esquemaCarta.omit({ sitio_web: true }).extend({
  id: z.uuid(), createdAt: z.iso.datetime(), locale: z.enum(["es", "en-US"])
});
export async function publicar(luz: Luz) {
  const bucket = bucketMapa();
  if (bucket) {
    await bucket.file(`cartas/${luz.id}.json`).save(JSON.stringify(esquema.parse(luz)), {
      contentType: "application/json", resumable: false, preconditionOpts: { ifGenerationMatch: 0 }
    });
    listado = undefined;
  } else if (process.env.SANTA_STORAGE === "memory") {
    local.set(luz.id, luz);
    if (local.size > limite) local.delete(local.keys().next().value!);
  } else throw Error("Falta bucket");
}
async function buscarLuz(id: string) {
  const bucket = bucketMapa();
  if (!bucket) return local.get(id);
  const leida = leidas.get(id);
  if (leida) return leida;
  const [bytes] = await bucket.file(`cartas/${id}.json`).download();
  const luz = esquema.parse(JSON.parse(bytes.toString()));
  if (luz.id !== id) return;
  leidas.set(id, luz);
  return luz;
}
export async function mapa(cantidad = limite) {
  const bucket = bucketMapa();
  if (!bucket) return [...local.values()].reverse().slice(0, cantidad);
  if (!listado || listado.vence < Date.now()) {
    const actual = { vence: Date.now() + VIGENCIA_MS, cartas: listar(bucket) };
    listado = actual;
    actual.cartas.catch(() => { if (listado === actual) listado = undefined; });
  }
  return (await listado.cartas).slice(0, cantidad);
}
async function listar(bucket: NonNullable<ReturnType<typeof bucketMapa>>) {
  const [archivos] = await bucket.getFiles({ prefix: "cartas/", autoPaginate: false, maxResults: limite });
  const lote = await Promise.allSettled(archivos.map(f => buscarLuz(f.name.slice(7, -5))));
  const cartas = lote.flatMap(r => r.status === "fulfilled" && r.value ? [r.value] : []);
  const vigentes = new Set(cartas.map(c => c.id));
  for (const id of leidas.keys()) if (!vigentes.has(id)) leidas.delete(id);
  if (archivos.length && !cartas.length) throw Error("Lote inaccesible");
  return cartas.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
