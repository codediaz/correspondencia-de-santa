import * as T from "three";
import { escalaMaxima, topesNitidos } from "@/lib/calidad-render";

export function crearRenderVoxel(alpha = false, logarithmicDepthBuffer = false) {
  const renderer = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer, alpha, powerPreference: "high-performance" });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  return renderer;
}

const esTactil = () => window.matchMedia("(pointer: coarse)").matches;

/** Mayor escala que admiten la pantalla y los topes para el tamaño actual del lienzo. */
export function escalaMaximaDe(host: HTMLElement, topes = topesNitidos) {
  return Math.min(Math.max(1, window.devicePixelRatio || 1),
    escalaMaxima(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight), topes(esTactil())));
}

export function ajustarRenderVoxel(renderer: T.WebGLRenderer, host: HTMLElement, escala?: number, topes = topesNitidos) {
  const ancho = Math.max(1, host.clientWidth), alto = Math.max(1, host.clientHeight);
  const ratio = Math.min(escala ?? (window.devicePixelRatio || 1), escalaMaxima(ancho, alto, topes(esTactil())));
  if (renderer.domElement.width === Math.floor(ancho * ratio) &&
      renderer.domElement.height === Math.floor(alto * ratio)) return;
  renderer.setDrawingBufferSize(ancho, alto, ratio);
}

/** Las copias del correo y los puntos del globo comparten geometrías y materiales. */
export function liberarMallas(raices: T.Object3D[]) {
  const geometrias = new Set<T.BufferGeometry>(), materiales = new Set<T.Material>();
  for (const raiz of raices) raiz.traverse(objeto => {
    if (objeto instanceof T.Sprite) materiales.add(objeto.material);
    else if (objeto instanceof T.Mesh || objeto instanceof T.Points) {
      geometrias.add(objeto.geometry);
      if (Array.isArray(objeto.material)) objeto.material.forEach(m => materiales.add(m));
      else materiales.add(objeto.material);
    }
  });
  geometrias.forEach(g => g.dispose());
  materiales.forEach(m => m.dispose());
}

/** De cerca conserva el píxel; de lejos se promedia para no centellear con el vaivén de la cámara (`promediar`). */
export function texturaPixel(canvas: HTMLCanvasElement, promediar = true) {
  const textura = new T.CanvasTexture(canvas);
  textura.colorSpace = T.SRGBColorSpace;
  textura.magFilter = T.NearestFilter;
  textura.minFilter = promediar ? T.LinearMipmapLinearFilter : T.NearestFilter;
  textura.generateMipmaps = promediar;
  return textura;
}

function lienzo(ancho: number, alto: number) {
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  return canvas.getContext("2d")!;
}

export function superficiesVoxel() {
  function superficie(pintar: (ctx: CanvasRenderingContext2D) => void) {
    const ctx = lienzo(16, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = "#ededed";
    pintar(ctx);
    return texturaPixel(ctx.canvas);
  }
  const madera = superficie(ctx => {
    for (let i = 0; i < 9; i++) ctx.fillRect(i * 7 % 16, i * 11 % 16, 1, 3 + i % 5);
  });
  madera.wrapT = T.RepeatWrapping;
  madera.repeat.y = 12;
  const ladrillo = superficie(ctx => {
    for (let i = 0; i < 13; i++) ctx.fillRect(i * 7 % 16, (i * i + 3) % 16, 1 + i % 2, 1);
  });
  const reloj = superficie(ctx => {
    ctx.strokeStyle = "#e3dccb";
    ctx.strokeRect(1.5, 1.5, 13, 13);
    for (const x of [3, 12]) for (const y of [3, 12]) ctx.fillRect(x, y, 1, 1);
  });
  const alfombra = superficie(ctx => {
    for (let y = 0; y < 16; y += 2)
      for (let x = y % 4; x < 16; x += 4) ctx.fillRect(x, y, 2, 1);
  });
  alfombra.wrapS = alfombra.wrapT = T.RepeatWrapping;
  alfombra.repeat.set(5, 2);
  return { madera, ladrillo, reloj, alfombra };
}

// Ocho siluetas dibujadas una vez. Ambos planos leen el mismo fotograma del atlas.
export function crearFlama() {
  const cuadros = 8;
  const ctx = lienzo(16 * cuadros, 16);
  for (let i = 0; i < cuadros; i++) {
    const fase = i * 2 * Math.PI / cuadros;
    for (let x = 1; x < 15; x++) {
      const base = Math.sin(Math.PI * x / 15);
      const alto = Math.round(base * (9 + 3 * Math.sin(x * 1.2 + fase) + 2 * Math.cos(x * .7 - fase)));
      for (const [fraccion, color] of [[1, "#B91C1C"], [.75, "#F97316"], [.47, "#FACC15"], [.22, "#FEF9C3"]] as const) {
        const h = Math.round(alto * fraccion);
        ctx.fillStyle = color;
        ctx.fillRect(16 * i + x, 16 - h, 1, h);
      }
    }
  }
  // Los cuadros del atlas están pegados: al promediarlos se mezclarían.
  const mapa = texturaPixel(ctx.canvas, false);
  mapa.repeat.x = 1 / cuadros;
  const material = new T.MeshBasicMaterial({ map: mapa, side: T.DoubleSide, transparent: true,
    depthWrite: false, alphaTest: .5, toneMapped: false, forceSinglePass: true });
  const plano = new T.PlaneGeometry(1.48, 1.4);
  const grupo = new T.Group();
  for (const angulo of [-Math.PI / 4, Math.PI / 4]) {
    const cara = new T.Mesh(plano, material);
    cara.rotation.y = angulo;
    grupo.add(cara);
  }
  return { grupo, recursos: [mapa, material, plano], animar(segundos: number) {
    const fase = segundos * 8;
    mapa.offset.x = Math.floor(fase) % cuadros / cuadros;
    return 20 + 2 * Math.sin(fase * 2 * Math.PI / cuadros);
  } };
}
