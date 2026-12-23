import lista from "./ciudades.json";

interface Ciudad { nombre: string; pais: string; lat: number; lon: number; poblacion: number }
let ciudades: Ciudad[] | undefined;
const RADIANES = Math.PI / 180;
const MAX_KM = 100;

function distancia(lat: number, lon: number, c: Ciudad) {
  const dLat = (c.lat - lat) * RADIANES, dLon = (c.lon - lon) * RADIANES;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat * RADIANES) * Math.cos(c.lat * RADIANES) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Ciudad y país (ISO) más probables para unas coordenadas, sin consultar servicios externos (datos de GeoNames, CC BY 4.0). */
export function ciudadCercana(lat: number, lon: number): { ciudad: string; pais: string } | null {
  ciudades ??= lista.datos.split("\n").map(linea => {
    const [nombre, la, lo, poblacion, pais] = linea.split("|");
    return { nombre, pais, lat: Number(la), lon: Number(lo), poblacion: Number(poblacion) };
  });
  let mejor: Ciudad | null = null, menor = Infinity;
  for (const c of ciudades) {
    const km = distancia(lat, lon, c);
    if (km > MAX_KM) continue;
    // Una ciudad grande abarca más terreno: su centro puede quedar más lejos que el de un pueblo vecino.
    const puntaje = km / Math.max(c.poblacion, 1000) ** 0.25;
    if (puntaje < menor) { menor = puntaje; mejor = c; }
  }
  return mejor && { ciudad: mejor.nombre, pais: mejor.pais };
}
