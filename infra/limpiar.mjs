import { Firestore, Timestamp } from "@google-cloud/firestore";
import { pathToFileURL } from "node:url";

// Ejecutar con Cloud Run Jobs y la identidad del proyecto. Un fallo deja
// las cartas vencidas fuera del buzón y permite repetir la limpieza.
export async function limpiar(db, ahora = Timestamp.now()) {
  const vencidas = db.collectionGroup("cartasSanta").where("vence", "<=", ahora).limit(250);
  let total = 0;
  for (;;) {
    const pagina = await vencidas.get();
    if (pagina.empty) return total;
    const lote = db.batch();
    for (const doc of pagina.docs) {
      if (!/^(buzonesSanta\/[a-f0-9]{64}\/)?cartasSanta\/[a-f0-9-]{36}$/.test(doc.ref.path)) {
        throw new Error("Ruta inesperada en la colección de cartas");
      }
      lote.delete(doc.ref, { lastUpdateTime: doc.updateTime });
    }
    await lote.commit();
    total += pagina.size;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const projectId = process.env.GOOGLE_CLOUD_PROJECT;
  if (!projectId) throw new Error("Falta GOOGLE_CLOUD_PROJECT");
  const db = new Firestore({ projectId });
  try {
    console.log("Cartas vencidas eliminadas", await limpiar(db));
  } finally {
    await db.terminate();
  }
}
