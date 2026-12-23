// Copia de flag-icons a public/banderas solo las banderas de los países del catálogo.
import { copyFile, mkdir, readFile } from "node:fs/promises";

const raiz = new URL("../", import.meta.url);
const origen = new URL("node_modules/flag-icons/", raiz);
const destino = new URL("public/banderas/", raiz);
const paises = Object.keys(JSON.parse(await readFile(new URL("src/lib/paises.json", raiz), "utf8")));

await mkdir(destino, { recursive: true });
await Promise.all([
  copyFile(new URL("LICENSE", origen), new URL("LICENSE", destino)),
  ...paises.map(codigo => {
    const archivo = `${codigo.toLowerCase()}.svg`;
    return copyFile(new URL(`flags/4x3/${archivo}`, origen), new URL(archivo, destino));
  }),
]);
console.log(`Banderas copiadas: ${paises.length}`);
