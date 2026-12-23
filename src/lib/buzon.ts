import { Firestore, Timestamp } from "@google-cloud/firestore";
import { Storage } from "@google-cloud/storage";
import type { CartaRecord } from "./santa";

const VIDA = 30 * 86400;
let cuotaLocal = { dia: "", usadas: 0 };
const memoria = new Map<string, CartaRecord>();
const LIMITE = 40;
// El buzón se comparte unos segundos entre todas las visitas. Al caducar solo se lee la carta más nueva;
// la lista completa se relee si cambió o cada cinco minutos, para notar también los borrados.
const VIGENCIA_MS = 4000;
const RELECTURA_MS = 5 * 60_000;
interface Lectura { revisar: number; releer: number; cartas: Promise<CartaRecord[]> }
let lectura: Lectura | undefined;
let firestore: Firestore | undefined;
let storage: Storage | undefined;

/** Lectura en voz alta (nube y dispositivo). Apagada salvo SANTA_VOICE=on. */
export const vozActiva = () => process.env.SANTA_VOICE === "on";

export function nube() {
  if (process.env.SANTA_STORAGE !== "firestore") return null;
  const projectId = process.env.GOOGLE_CLOUD_PROJECT;
  if (!projectId || (vozActiva() && !process.env.SANTA_BUCKET)) throw new Error("Configuración de nube incompleta");
  return firestore ??= new Firestore({ projectId, preferRest: true });
}

export function archivo(id: string) {
  storage ??= new Storage({ projectId: process.env.GOOGLE_CLOUD_PROJECT });
  return storage.bucket(process.env.SANTA_BUCKET!).file(`postales/${id}.mp3`);
}

/** Un solo buzón para todos. Los antiguos `buzonesSanta/{hash}` eran privados y no se leen. */
const buzon = (db: Firestore) => db.collection("cartasSanta");

async function leer(db: Firestore, previa?: Lectura) {
  const vigentes = buzon(db).where("vence", ">", Timestamp.now()).orderBy("vence", "desc");
  const conocidas = previa && await previa.cartas.catch(() => undefined);
  if (conocidas) {
    const ultima = (await vigentes.limit(1).get()).docs[0];
    if (ultima?.id === conocidas[0]?.id) return conocidas;
  }
  return (await vigentes.limit(LIMITE).get()).docs.map(doc => doc.get("postal") as CartaRecord);
}

/** Las últimas cartas de todos, de la más nueva a la más antigua. */
export async function recientes() {
  const db = nube();
  const ahora = Date.now();
  if (!db) {
    for (const [id, postal] of memoria) if (Date.parse(postal.fecha) + VIDA * 1000 <= ahora) memoria.delete(id);
    return [...memoria.values()].reverse().slice(0, LIMITE);
  }
  if (!lectura || lectura.revisar <= ahora) {
    const previa = lectura && lectura.releer > ahora ? lectura : undefined;
    const actual: Lectura = {
      revisar: ahora + VIGENCIA_MS, releer: previa?.releer ?? ahora + RELECTURA_MS, cartas: leer(db, previa),
    };
    lectura = actual;
    actual.cartas.catch(() => { if (lectura === actual) lectura = undefined; });
  }
  return lectura.cartas;
}

export function limiteDiario() {
  const n = Number(process.env.SANTA_DAILY_LIMIT ?? 100);
  return Number.isInteger(n) && n >= 0 && n <= 125 ? n : 0;
}

// La reserva se consume aunque falle el proveedor. Nunca reintentar con otro contador.
export async function reservar() {
  const dia = new Date().toISOString().slice(0, 10);
  const db = nube();
  if (!db) {
    if (cuotaLocal.dia !== dia) cuotaLocal = { dia, usadas: 0 };
    if (cuotaLocal.usadas >= limiteDiario()) return false;
    cuotaLocal.usadas++;
    return true;
  }
  const contador = db.doc("cuotasSanta/diaria");
  return db.runTransaction(async tx => {
    const actual = (await tx.get(contador)).data();
    if (actual && actual.dia > dia) return false;
    const usadas = actual?.dia === dia ? actual.usadas : 0;
    if (usadas >= limiteDiario()) return false;
    tx.set(contador, { dia, usadas: usadas + 1 });
    return true;
  });
}

export async function guardar(postal: CartaRecord) {
  const db = nube();
  if (!db) {
    memoria.set(postal.id, postal);
    if (memoria.size > 300) memoria.delete(memoria.keys().next().value!);
    return;
  }
  // Se cuenta desde el guardado para que la última en llegar sea siempre la más nueva del buzón.
  await buzon(db).doc(postal.id).create({ postal, vence: Timestamp.fromMillis(Date.now() + VIDA * 1000) });
  lectura = undefined;
}

export async function reclamarVoz(id: string) {
  const db = nube();
  if (!db) return null;
  const ref = buzon(db).doc(id);
  return db.runTransaction(async tx => {
    const datos = (await tx.get(ref)).data();
    if (!datos || datos.vence.toMillis() <= Date.now()) return null;
    if (datos.solicitada) return { generar: false } as const;
    // Solo se genera el día del envío. Una reapertura posterior solo lee el MP3.
    const postal = datos.postal as CartaRecord;
    if (postal.fecha.slice(0, 10) !== new Date().toISOString().slice(0, 10)) return null;
    tx.update(ref, { solicitada: true });
    return { generar: true, texto: postal.respuesta, locale: postal.locale ?? "es" } as const;
  });
}
