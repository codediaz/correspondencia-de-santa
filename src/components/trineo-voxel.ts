import { crearBlacky } from "./blacky";
import * as T from "three";
import { crearRenderVoxel } from "./materiales-voxel";

const ANCHO = 9.9, ALTO = 5.4;
const crema = "#ffe5b6", oro = "#ffbd59", rojo = "#b8323d", verde = "#31885d", nieve = "#fff8ea";
const pelo = "#9a6642", claro = "#c9996a", asta = "#d9b27c";

export type TrineoPintado = {
  /** Posturas de un ciclo completo, que dura `ciclo` ms. */
  atlas: HTMLCanvasElement;
  columnas: number;
  filas: number;
  ciclo: number;
  /** Posición de la nariz de Rodolfo, en % del lienzo. */
  nariz: { x: number; y: number };
};

/**
 * Trineo de la aldea en vuelo, dibujado una sola vez en lienzos. El telón solo los mueve con CSS,
 * así el vuelo sigue fluido aunque el hilo principal esté montando la escena de Navidad.
 */
function pintar(vivo: boolean): TrineoPintado {
  const cubo = new T.BoxGeometry();
  const materiales = new Map<string, T.Material>();
  function bloque(padre: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, color: string, brillante = false) {
    const clave = color + brillante;
    let material = materiales.get(clave);
    if (!material) materiales.set(clave, material = brillante ? new T.MeshBasicMaterial({ color }) : new T.MeshLambertMaterial({ color }));
    const pieza = new T.Mesh(cubo, material);
    pieza.position.set(x, y, z);
    pieza.scale.set(w, h, d);
    padre.add(pieza);
    return pieza;
  }
  function grupo(padre: T.Object3D, x: number, y: number, z: number) {
    const g = new T.Group();
    g.position.set(x, y, z);
    padre.add(g);
    return g;
  }
  function regalo(x: number, y: number, z: number, lado: number, color: string, cinta: string, giro = 0, padre: T.Object3D = trineo) {
    const g = grupo(padre, x, y + lado / 2, z);
    g.rotation.y = giro;
    bloque(g, 0, 0, 0, lado, lado, lado, color);
    bloque(g, 0, 0, 0, lado * 1.04, lado * 1.04, lado * .18, cinta);
    bloque(g, 0, 0, 0, lado * .18, lado * 1.04, lado * 1.04, cinta);
    bloque(g, 0, lado * .58, 0, lado * .36, lado * .16, lado * .2, cinta);
  }

  // La caravana avanza hacia +z, como en la aldea; al final se gira de perfil.
  const caravana = new T.Group();
  const trineo = grupo(caravana, 0, 0, 0);
  for (const lado of [-1, 1]) {
    bloque(trineo, lado * .6, .1, 0, .12, .13, 3.2, oro);
    bloque(trineo, lado * .6, .26, 1.68, .12, .2, .3, oro);
    bloque(trineo, lado * .6, .48, 1.86, .12, .3, .16, oro);
    bloque(trineo, lado * .6, .66, 1.72, .12, .12, .3, oro);
    for (const z of [-.85, .85]) bloque(trineo, lado * .6, .3, z, .1, .35, .12, oro);
    bloque(trineo, lado * .66, .86, 0, .14, .62, 2.5, rojo);
    bloque(trineo, lado * .67, 1.2, 0, .2, .1, 2.56, oro);
    for (const z of [-.75, 0, .75]) bloque(trineo, lado * .74, .85, z, .03, .2, .2, oro);
  }
  bloque(trineo, 0, .5, 0, 1.3, .14, 2.5, rojo);
  bloque(trineo, 0, .95, 1.3, 1.3, .76, .14, rojo);
  bloque(trineo, 0, 1.4, 1.38, 1.34, .18, .18, oro);
  bloque(trineo, 0, 1.25, -1.32, 1.4, 1.55, .16, rojo);
  bloque(trineo, 0, 2.06, -1.32, 1.44, .12, .24, oro);
  // Saco y regalos a rebosar tras Santa
  bloque(trineo, 0, 1.2, -.72, 1.12, 1.3, .95, "#8b5a3a");
  bloque(trineo, 0, 1.95, -.72, .86, .24, .74, "#9c6844");
  const extras: (T.Material | T.BufferGeometry | T.Texture)[] = [];
  const perro = grupo(trineo, -.48, 1.57, -.87);
  perro.scale.setScalar(.91);
  perro.rotation.y = -1.57;
  const blacky = crearBlacky(perro, extras);
  // Facetas mates bajo la misma luz que los renos, conservando el brillo de los ojos.
  for (const material of extras) {
    if (material instanceof T.MeshPhongMaterial && material.vertexColors) {
      material.flatShading = true;
      material.specular.setHex(0x202436);
      material.emissive.setHex(0x111522);
    }
  }
  blacky.cabeza.rotation.x = -.12;
  blacky.cola.rotation.x = .82;
  // Dos cartas asoman del saco junto a Blacky.
  for (const z of [-1.12, -.68]) {
    const carta = grupo(trineo, -.58, 1.87, z);
    carta.rotation.x = z + .94;
    bloque(carta, 0, 0, 0, .055, .3, .42, crema);
    bloque(carta, -.032, 0, 0, .025, .085, .085, rojo);
  }
  const farol = grupo(trineo, -.78, 1.51, 1.19);
  bloque(farol, 0, -.31, 0, .065, .4, .065, oro);
  for (const y of [-.19, .19]) bloque(farol, 0, y, 0, .32, .07, .32, oro);
  bloque(farol, 0, .26, 0, .15, .09, .15, "#713b26");
  bloque(farol, 0, 0, 0, .23, .33, .23, "#fff2ad", true);
  const llama = new T.PointLight(0xffac48, 1.4, 2.4);
  llama.position.set(-.16, .03, 0);
  farol.add(llama);
  regalo(.32, 1.1, .98, .42, verde, crema, .2);
  regalo(-.28, 1.1, 1, .38, "#345874", oro, -.2);

  // Santa al mando, inclinado hacia delante con las riendas
  const santa = grupo(trineo, 0, 1.12, .3);
  santa.rotation.x = .1;
  bloque(santa, 0, .42, 0, .92, .9, .66, rojo);
  bloque(santa, 0, .2, .01, .96, .14, .7, "#2b2128");
  bloque(santa, 0, .2, .36, .2, .18, .05, oro);
  const cabeza = grupo(santa, 0, 1.16, .06);
  bloque(cabeza, 0, 0, 0, .68, .6, .6, "#ffbd92");
  bloque(cabeza, 0, -.2, .16, .74, .42, .46, nieve);
  bloque(cabeza, 0, -.44, .24, .5, .2, .28, nieve);
  bloque(cabeza, 0, -.02, .36, .16, .14, .14, "#f29a78");
  for (const lado of [-1, 1]) {
    bloque(cabeza, lado * .16, .1, .31, .09, .11, .04, "#251e2a");
    bloque(cabeza, lado * .35, .1, .12, .03, .11, .12, "#251e2a");
    const brazo = grupo(santa, lado * .52, .68, .1);
    brazo.rotation.x = -1.2;
    bloque(brazo, 0, -.3, 0, .26, .66, .28, rojo);
    bloque(brazo, 0, -.6, 0, .3, .12, .32, nieve);
    bloque(brazo, 0, -.74, 0, .24, .2, .26, "#2b2128");
  }
  bloque(cabeza, 0, .32, 0, .78, .18, .72, nieve);
  bloque(cabeza, 0, .5, -.04, .62, .22, .56, rojo);
  bloque(cabeza, 0, .64, -.2, .44, .2, .5, rojo);
  bloque(cabeza, 0, .6, -.5, .28, .2, .3, rojo);
  bloque(cabeza, 0, .54, -.72, .24, .24, .24, nieve);

  const renos: { cuerpo: T.Group; patas: T.Group[]; fase: number; altura: number }[] = [];
  function reno(x: number, z: number, fase: number, altura: number) {
    const r = grupo(caravana, x, altura, z);
    bloque(r, 0, 1, 0, .68, .66, 1.3, pelo);
    bloque(r, 0, .74, .02, .56, .16, 1, claro);
    bloque(r, 0, 1.24, -.7, .2, .3, .16, nieve);
    bloque(r, 0, 1.02, .3, .74, .72, .16, rojo);
    for (const dx of [-.38, .38]) bloque(r, dx, .92, .3, .05, .16, .16, oro, true);
    bloque(r, 0, 1.36, .02, .74, .08, .5, rojo);
    const cuello = grupo(r, 0, 1.25, .55);
    cuello.rotation.x = .12;
    bloque(cuello, 0, .22, .1, .36, .6, .36, pelo);
    const testa = grupo(cuello, 0, .56, .26);
    bloque(testa, 0, 0, .1, .48, .44, .56, claro);
    bloque(testa, 0, -.09, .46, .32, .27, .26, "#e8cfae");
    const nariz = bloque(testa, 0, -.02, .64, .2, .2, .16, "#ff3324", true);
    for (const lado of [-1, 1]) {
      bloque(testa, lado * .32, .2, -.06, .2, .12, .12, pelo);
      bloque(testa, lado * .24, .05, .2, .04, .1, .1, "#251e2a");
      bloque(testa, lado * .17, .46, -.04, .09, .56, .1, asta);
      bloque(testa, lado * .19, .5, .12, .08, .09, .28, asta);
      bloque(testa, lado * .28, .7, -.1, .22, .08, .1, asta);
      bloque(testa, lado * .37, .84, -.1, .08, .28, .09, asta);
      bloque(testa, lado * .17, .78, -.22, .08, .09, .3, asta);
    }
    const patas = [-1, 1].flatMap(dx => [-1, 1].map(dz => {
      const pata = grupo(r, dx * .22, .76, dz * .5);
      bloque(pata, 0, -.34, 0, .18, .68, .2, pelo);
      bloque(pata, 0, -.7, .03, .21, .12, .26, "#2f2428");
      return pata;
    }));
    renos.push({ cuerpo: r, patas, fase, altura });
    return nariz;
  }
  reno(-.52, 3.35, 0, .23);
  reno(.52, 3.35, 1.1, .37);
  const narizGuia = reno(0, 5.55, 2.2, .43);
  // Riendas doradas
  for (const lado of [-1, 1]) {
    bloque(caravana, lado * .38, 1.62, 2.35, .05, .05, 2.4, oro);
    bloque(caravana, lado * .3, 1.45, 4.5, .05, .05, 1.7, oro);
  }

  const escena = new T.Scene();
  caravana.rotation.y = Math.PI / 2;
  caravana.position.set(-2.45, -1.75, 0);
  escena.add(caravana, new T.HemisphereLight("#dfeaff", "#8a6a86", 1.9));
  const principal = new T.DirectionalLight("#ffe0ad", 2.6);
  principal.position.set(3, 7, 8);
  const boreal = new T.DirectionalLight("#dbe7ff", 1.75);
  boreal.position.set(-4, 5, -8);
  escena.add(principal, boreal);
  const camara = new T.OrthographicCamera(-ANCHO / 2, ANCHO / 2, ALTO / 2, -ALTO / 2, .1, 60);
  camara.position.set(7, 6.5, 20);
  camara.lookAt(0, 0, 0);
  camara.updateMatrixWorld();

  const render = crearRenderVoxel(true);
  const ancho = Math.round(Math.min(1024, Math.max(576, Math.min(innerWidth * .62, innerHeight * 1.05) * Math.min(devicePixelRatio, 1.5))));
  const alto = Math.round(ancho * ALTO / ANCHO);
  render.setSize(ancho, alto, false);
  // Recortar una franja de luz en el borde superior de cada silueta durante la precarga.
  const borde = document.createElement("canvas");
  borde.width = ancho; borde.height = alto;
  const lunar = borde.getContext("2d")!;
  const plata = lunar.createLinearGradient(0, 0, ancho, 0);
  plata.addColorStop(0, "#dceaff");
  plata.addColorStop(.68, "#fff1c9");
  plata.addColorStop(1, "#dceaff");
  const grosor = Math.max(1, ancho / 580);
  // Un ciclo de doce poses evita duplicar la memoria y las copias de la GPU.
  const total = vivo ? 12 : 4;
  const columnas = 4, filas = total / columnas;
  const atlas = document.createElement("canvas");
  atlas.width = columnas * ancho;
  atlas.height = filas * alto;
  const hoja = atlas.getContext("2d")!;
  const lienzo = document.createElement("canvas");
  lienzo.width = ancho; lienzo.height = alto;
  const ctx = lienzo.getContext("2d")!;
  for (let k = 0; k < total; k++) {
    const vuelta = k / total * Math.PI * 2, t = vuelta;
    if (vivo) {
      blacky.cabeza.rotation.z = .14 * Math.sin(vuelta);
      blacky.cola.rotation.y = .7 * Math.sin(2 * vuelta);
      blacky.punta.rotation.y = .4 * Math.sin(2 * vuelta - .6);
      llama.intensity = 1.6 + .23 * Math.sin(2 * vuelta);
      santa.rotation.z = Math.sin(vuelta) * .06;
      santa.rotation.x = .1 + Math.cos(vuelta) * .035;
      cabeza.rotation.z = -Math.sin(vuelta - .5) * .07;
    }
    for (const { cuerpo, patas, fase, altura } of renos) {
      cuerpo.position.y = altura + Math.sin(t + fase) * .09;
      cuerpo.rotation.x = .045 * Math.cos(t + fase);
      patas.forEach((pata, i) => { pata.rotation.x = (i % 2 ? -1 : 1) * (.39 + .51 * Math.sin(t + fase + (i < 2 ? .58 : 0) + (i % 2) * .27)); });
    }
    render.render(escena, camara);
    ctx.clearRect(0, 0, ancho, alto);
    ctx.drawImage(render.domElement, 0, 0);
    lunar.globalCompositeOperation = "copy";
    lunar.drawImage(lienzo, 0, 0);
    lunar.globalCompositeOperation = "source-in";
    lunar.fillStyle = plata;
    lunar.fillRect(0, 0, ancho, alto);
    lunar.globalCompositeOperation = "destination-out";
    lunar.drawImage(lienzo, -grosor * .45, grosor);
    ctx.globalAlpha = .68;
    ctx.drawImage(borde, 0, 0);
    ctx.globalAlpha = 1;
    const foco = farol.getWorldPosition(new T.Vector3()).project(camara);
    const x = (1 + foco.x) * ancho / 2, y = (1 - foco.y) * alto / 2, radio = ancho * .074;
    const luz = ctx.createRadialGradient(x, y, 0, x, y, radio);
    luz.addColorStop(0, "#fff6bddd");
    luz.addColorStop(.3, "#ffae4266");
    luz.addColorStop(1, "#ff9e3300");
    ctx.fillStyle = luz;
    ctx.fillRect(x - radio, y - radio, radio * 2, radio * 2);
    hoja.drawImage(lienzo, k % columnas * ancho, Math.floor(k / columnas) * alto);
  }
  const punto = narizGuia.getWorldPosition(new T.Vector3()).project(camara);
  extras.forEach(recurso => recurso.dispose());
  cubo.dispose();
  materiales.forEach(m => m.dispose());
  render.dispose();
  render.forceContextLoss();
  return { atlas, columnas, filas, ciclo: vivo ? 780 : 480, nariz: { x: 50 + punto.x * 50, y: 50 - punto.y * 50 } };
}

let pintado: TrineoPintado | undefined;
export const trineoPintado = (vivo: boolean) => pintado ??= pintar(vivo);
