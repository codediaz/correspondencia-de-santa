// La cortina de luz queda al fondo, independiente del giro de la Tierra.
function pintar() {
  const fondo = document.createElement("canvas");
  fondo.width = 2048; fondo.height = 1024;
  const ctx = fondo.getContext("2d")!;
  const noche = ctx.createLinearGradient(0, 0, 0, 850);
  noche.addColorStop(0, "#02091e"); noche.addColorStop(.44, "#0a2548"); noche.addColorStop(1, "#22587b");
  ctx.fillStyle = noche; ctx.fillRect(0, 0, 2048, 1024);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 3; i++) {
    for (let x = 0; x < 2048; x += 2) {
      const u = x / 2048;
      const y = 340 + i * 47 + Math.sin(u * 8 + i * .5) * 96 + Math.sin(u * 18 + i) * 38;
      const color = ["28,255,146", "19,162,146", "96,78,182"][i];
      const brillo = .24 + .09 * Math.sin(u * 47) + .05 * Math.cos(u * 127) + .04 * Math.sin(x * 2);
      const luz = ctx.createLinearGradient(0, y - 315, 0, y + 74);
      luz.addColorStop(0, `rgba(${color},0)`);
      luz.addColorStop(.77, `rgba(${color},${brillo})`);
      luz.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = luz; ctx.fillRect(x, y - 315, 2, 390);
    }
  }
  for (let i = 0; i < 1750; i++) {
    const x = Math.random() * 2048, y = Math.random() * 830;
    const s = 1 + Math.random() ** 6 * 3;
    ctx.fillStyle = i % 5 ? "#c5efffa6" : "#ffdf9a";
    ctx.fillRect(x, y, s, s);
    if (i % 39 === 0) {
      ctx.fillRect(x - 4, y, 10, 1); ctx.fillRect(x, y - 5, 1, 12);
    }
  }
  return fondo;
}

let lienzo: HTMLCanvasElement | undefined;
/** El telón de medianoche y el globo comparten este lienzo: al abrirse el círculo, el cielo es el mismo. */
export const cieloNavidad = () => lienzo ??= pintar();
