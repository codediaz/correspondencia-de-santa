import { createHash, randomUUID } from "node:crypto";
import { Firestore, Timestamp } from "@google-cloud/firestore";
import { Storage } from "@google-cloud/storage";
import type { NextRequest } from "next/server";
import type { CartaRecord } from "./santa";

const VIDA = 30 * 86400;
let cuotaLocal = { dia: "", usadas: 0 };
const cookie = "santa-buzon";
const memoria = new Map<string, { propietario: string; postal: CartaRecord }>();
let firestore: Firestore | undefined;
let storage: Storage | undefined;

export function sesion(request: NextRequest, crear = false) {
  const valor = request.cookies.get(cookie)?.value;
  const token = valor && /^[a-f0-9-]{36}$/.test(valor) ? valor : crear ? randomUUID() : null;
  if (!token) return null;
  const seguro = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return {
    propietario: createHash("sha256").update(token).digest("hex"),
    headers: {
      "Set-Cookie": `${cookie}=${token}; Max-Age=${VIDA}; HttpOnly; Path=/api/carta; SameSite=Strict${seguro}`,
      "Cache-Control": "private, no-store",
    },
  };
}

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

function cartas(db: Firestore, propietario: string) {
  return db.collection("buzonesSanta").doc(propietario).collection("cartasSanta");
}

export async function recientes(propietario: string) {
  const db = nube();
  if (!db) {
    const propias: CartaRecord[] = [];
    for (const [id, item] of memoria) {
      if (Date.parse(item.postal.fecha) + VIDA * 1000 <= Date.now()) memoria.delete(id);
      else if (item.propietario === propietario) propias.push(item.postal);
    }
    return propias.reverse().slice(0, 30);
  }
  const lista = await cartas(db, propietario).where("vence", ">", Timestamp.now())
    .orderBy("vence", "desc").limit(30).get();
  return lista.docs.map(doc => doc.get("postal") as CartaRecord);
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

export async function guardar(propietario: string, postal: CartaRecord) {
  const db = nube();
  if (!db) {
    memoria.set(postal.id, { propietario, postal });
    if (memoria.size > 300) memoria.delete(memoria.keys().next().value!);
    return;
  }
  const vence = Timestamp.fromMillis(Date.parse(postal.fecha) + VIDA * 1000);
  await cartas(db, propietario).doc(postal.id).create({ postal, vence });
}

export async function reclamarVoz(propietario: string, id: string) {
  const db = nube();
  if (!db) return null;
  const ref = cartas(db, propietario).doc(id);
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
