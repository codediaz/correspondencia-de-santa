import * as T from "three";
import tierra from "@/lib/tierra.json";

const rad = Math.PI / 180;
export function punto(lat: number, lng: number, r: number, destino = new T.Vector3()) {
  return destino.setFromSphericalCoords(r, (90 - lat) * rad, lng * rad);
}

export function texturaHalo() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(.12, "#fff3ac");
  g.addColorStop(.35, "#ffb13199");
  g.addColorStop(1, "#ff950000");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const mapa = new T.CanvasTexture(canvas);
  mapa.colorSpace = T.SRGBColorSpace;
  return mapa;
}

export function tierraVoxel(unidad: T.BoxGeometry) {
  const voxels = new T.InstancedMesh(unidad, new T.MeshLambertMaterial(), 4050);
  const temp = new T.Object3D();
  let n = 0;
  const color = new T.Color();
  tierra.forEach((fila, i) => {
    const lat = i * 4 - 88, polar = lat > 73 || lat < -65;
    for (let j = 0; j < fila.length; j++) {
      const land = fila[j] === "1";
      punto(lat, j * 4 - 180, land ? 1.99 : 1.94, temp.position);
      temp.lookAt(0, 0, 0);
      temp.scale.set(.151 * Math.cos(lat * rad) + .006, .152, .15);
      temp.updateMatrix();
      voxels.setMatrixAt(n, temp.matrix);
      color.setHex(polar ? 0xc5e6ee : land ? 0x279975 : 0x155295);
      voxels.setColorAt(n++, color.multiplyScalar(.74 + ((i * 17 + j * 31) % 11) * .046));
    }
  });
  return voxels;
}
