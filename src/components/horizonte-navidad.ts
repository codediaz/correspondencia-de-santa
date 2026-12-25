import tierra from "@/lib/tierra.json";

// Coordenadas compartidas por las luces y el final del vuelo de los sobres.
const curva = (x: number) => .11 + .36 * (2 * x - 1) ** 2;
export const hogares = [.07, .16, .24, .32, .69, .77, .85, .94].map((x, i) => ({
  x, horizonte: curva(x), y: curva(x) + .09 + (i * 7 % 5) * .045,
}));

let pintado: HTMLCanvasElement | undefined;

/** Relieve y luces fijos. Se pinta una vez, sin otro contexto WebGL. */
export function horizonteNavidad() {
  if (pintado) return pintado;
  const lienzo = document.createElement("canvas");
  const vertical = innerWidth < innerHeight;
  const w = lienzo.width = vertical ? 900 : 1920;
  const h = lienzo.height = vertical ? 840 : 576;
  const ctx = lienzo.getContext("2d")!;
  let semilla = 25;
  const azar = () => (semilla = semilla * 16807 % 2147483647) / 2147483647;
  const borde = new Path2D();
  borde.moveTo(0, h * curva(0));
  borde.quadraticCurveTo(w / 2, -.25 * h, w, h * curva(1));
  borde.lineTo(w, h); borde.lineTo(0, h); borde.closePath();
  ctx.fillStyle = "#082548";
  ctx.shadowColor = "#76dce5a6";
  ctx.shadowBlur = 38;
  ctx.fill(borde);
  ctx.shadowBlur = 0;
  ctx.clip(borde);
  const paso = vertical ? 21 : 24;
  const luces = hogares.map(({ x, y }) => ({ x, y }));
  for (let x = 0; x < w; x += paso) {
    const u = x / w;
    const col = Math.floor(45 + (u - .5) * 67);
    for (let fila = 0, y = curva(u) * h; y < h; fila++) {
      const alto = Math.round(paso * Math.min(1, .27 + fila * .057));
      const continente = tierra[Math.max(0, 39 - fila)]?.[col] === "1";
      const relieve = continente ? 6 : 0;
      const tono = Math.floor(azar() * 7 + 17 - Math.min(fila, 12));
      ctx.fillStyle = continente ? "#062d35" : "#071c39";
      ctx.fillRect(x, y - relieve, paso + 1, alto + 2);
      ctx.fillStyle = 'hsl(' + (continente ? '167 66% ' : '212 72% ') + tono + '%)';
      ctx.fillRect(x, y - relieve, paso - 1, alto - 1);
      if (continente && fila > 1 && azar() < .19) luces.push({ x: u, y: y / h });
      y += alto;
    }
  }
  ctx.strokeStyle = "#9be3e991";
  ctx.lineWidth = 3;
  ctx.shadowBlur = 14;
  ctx.stroke(borde);
  ctx.shadowBlur = 0;
  for (const { x, y } of luces) {
    const cx = x * w, cy = y * h;
    ctx.globalAlpha = 1 - .46 * Math.exp(-(((x - .5) / .23) ** 2 + ((y - .51) / .36) ** 2));
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, 25);
    halo.addColorStop(0, "#ffbc5688"); halo.addColorStop(1, "#ff993300");
    ctx.fillStyle = halo;
    ctx.fillRect(cx - 25, cy - 25, 50, 50);
    for (let k = 0; k < 14; k++) {
      const r = k ? azar() ** 2 * 33 : 0, a = azar() * Math.PI * 2;
      const lado = k ? 1 + azar() * 2 : 5;
      ctx.fillStyle = k % 3 ? "#ffbb54" : "#fff0af";
      ctx.fillRect(cx + r * Math.cos(a), cy + .6 * r * Math.sin(a), lado, lado);
    }
  }
  pintado = lienzo;
  return lienzo;
}
