import type { Object3D } from "three";

type Bloque = (padre: Object3D, x: number, y: number, z: number,
  ancho: number, alto: number, fondo: number, color: string) => void;

export function rostroTaller(cabeza: Object3D, bloque: Bloque, papaNoel = true, color = "#b8323d", gorroLiso = false) {
  const piel = "#ffbd92", crema = "#fff8ec", rojo = "#b8323d", oro = "#ffbd59";
  bloque(cabeza, 0, .34, 0, .69, .68, .62, piel);
  for (const lado of [-1, 1]) {
    bloque(cabeza, lado * .16, .43, .321, .082, .097, .042, "#30283a");
    bloque(cabeza, lado * .23, .28, .32, .112, .072, .035, "#e78c77");
    if (!papaNoel) {
      bloque(cabeza, lado * .39, .38, 0, .17, .18, .29, piel);
      bloque(cabeza, lado * .48, .438, 0, .085, .095, .19, piel);
    }
  }
  bloque(cabeza, 0, .33, .357, .13, .112, .11, "#f1a17e");
  if (papaNoel) {
    bloque(cabeza, 0, .12, .25, .71, .31, .29, crema);
    bloque(cabeza, 0, -.05, .27, .49, .15, .26, crema);
    bloque(cabeza, 0, .256, .415, .20, .052, .028, "#7f453e");
  } else {
    bloque(cabeza, 0, .2, .32, .15, .045, .035, "#8b5144");
  }
  bloque(cabeza, 0, .68, 0, .82, .16, .73, papaNoel ? crema : gorroLiso ? "#192439" : rojo);
  bloque(cabeza, .045, .82, 0, .63, .22, .59, color);
  if (gorroLiso) return;
  bloque(cabeza, .16, .99, 0, .42, .19, .45, color);
  bloque(cabeza, .36, 1.04, 0, .18, .18, .22, papaNoel ? crema : oro);
}
