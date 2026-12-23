import * as T from "three";
import tierra from "@/lib/tierra.json";

const rad = Math.PI / 180;
export function punto(lat: number, lng: number, r: number) {
  return new T.Vector3().setFromSphericalCoords(r, (90 - lat) * rad, lng * rad);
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
  tierra.forEach((fila, i) => [...fila].forEach((bit, j) => {
    const lat = i * 4 - 88, land = bit === "1", polar = lat > 73 || lat < -65;
    temp.position.copy(punto(lat, j * 4 - 180, land ? 1.99 : 1.94));
    temp.lookAt(0, 0, 0);
    temp.scale.set(.151 * Math.cos(lat * rad) + .006, .152, .15);
    temp.updateMatrix();
    voxels.setMatrixAt(n, temp.matrix);
    const color = new T.Color(polar ? 0xc5e6ee : land ? 0x279975 : 0x155295);
    voxels.setColorAt(n++, color.multiplyScalar(.74 + ((i * 17 + j * 31) % 11) * .046));
  }));
  return voxels;
}
