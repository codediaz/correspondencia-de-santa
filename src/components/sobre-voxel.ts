import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// El eje X sigue el vuelo. Las dos caras tienen solapa y lacre para los giros.
export function modeloSobre() {
  const piezas: T.BoxGeometry[] = [];
  function bloque(x: number, y: number, z: number, w: number, h: number, d: number, tono: number) {
    const caja = new T.BoxGeometry(w, h, d).translate(x, y, z);
    const color = new T.Color(tono);
    const datos = new T.BufferAttribute(new Float32Array(caja.attributes.position.count * 3), 3);
    // Mantener legible el papel incluso en el lado nocturno de la Tierra.
    const normales = caja.attributes.normal;
    for (let i = 0; i < datos.count; i++) {
      const luz = Math.abs(normales.getZ(i)) || (normales.getY(i) > 0 ? .8 : .46);
      datos.setXYZ(i, color.r * luz, color.g * luz, color.b * luz);
    }
    caja.setAttribute("color", datos);
    piezas.push(caja);
  }
  bloque(0, 0, 0, 1, .69, .19, 0xb1332b);
  bloque(0, 0, 0, .89, .58, .21, 0xffedc7);
  for (const lado of [-1, 1]) {
    for (let fila = 0; fila < 4; fila++) {
      bloque(0, .248 - fila * .072, lado * (.12 + fila * .002), .87 - fila * .19, .075, .041, 0xfff6db);
      for (const signo of [-1, 1]) {
        bloque(signo * (.403 - fila * .095), .19 - fila * .072, lado * .117, .094, .05, .021, 0xbc8053);
      }
    }
    bloque(0, -.035, lado * .151, .23, .15, .058, 0xe49917);
    bloque(0, -.035, lado * .155, .15, .23, .058, 0xffbe2d);
    bloque(-.024, .006, lado * .19, .085, .06, .018, 0xffed94);
  }
  const geometria = mergeGeometries(piezas);
  piezas.forEach(p => p.dispose());
  return new T.Mesh(geometria, new T.MeshBasicMaterial({ vertexColors: true }));
}
