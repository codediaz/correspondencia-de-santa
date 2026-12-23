import * as T from "three";
import { crearRenderVoxel } from "./materiales-voxel";

const ANCHO = 9.9, ALTO = 5.4;
const crema = "#ffe5b6", oro = "#ffbd59", rojo = "#b8323d", verde = "#31885d", nieve = "#fff8ea";
const pelo = "#9a6642", claro = "#c9996a", asta = "#d9b27c";

export type TrineoPintado = {
  /** Posturas de un ciclo completo, que dura `ciclo` ms. */
  cuadros: HTMLCanvasElement[];
  ciclo: number;
  /** Paquetes sueltos para las ráfagas del modo foto (PNG en data URL). */
  regalos: string[];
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
  regalo(-.24, 2.02, -.86, .46, "#345874", crema, .3);
  regalo(.27, 2.02, -.66, .42, verde, oro, -.25);
  regalo(.02, 2.42, -.78, .34, rojo, oro, .5);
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

  const renos: { cuerpo: T.Group; patas: T.Group[]; fase: number }[] = [];
  function reno(x: number, z: number, fase: number) {
    const r = grupo(caravana, x, .3, z);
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
    renos.push({ cuerpo: r, patas, fase });
    return nariz;
  }
  reno(-.52, 3.35, 0);
  reno(.52, 3.35, 1.1);
  const narizGuia = reno(0, 5.55, 2.2);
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
  const boreal = new T.DirectionalLight("#6fe8d2", 1.1);
  boreal.position.set(-6, 4, -5);
  escena.add(principal, boreal);
  const camara = new T.OrthographicCamera(-ANCHO / 2, ANCHO / 2, ALTO / 2, -ALTO / 2, .1, 60);
  camara.position.set(7, 6.5, 20);
  camara.lookAt(0, 0, 0);
  camara.updateMatrixWorld();

  const render = crearRenderVoxel(true);
  const ancho = Math.round(Math.min(1300, Math.max(640, innerWidth * .62 * Math.min(devicePixelRatio, 2))));
  const alto = Math.round(ancho * ALTO / ANCHO);
  render.setSize(ancho, alto, false);
  // En modo foto, cuatro galopes de seis posturas por cada balanceo de Santa; si no, un galope de cuatro.
  const galopes = vivo ? 4 : 1, total = vivo ? 24 : 4;
  const cuadros = Array.from({ length: total }, (_, k) => {
    const vuelta = k / total * Math.PI * 2, t = vuelta * galopes;
    if (vivo) {
      santa.rotation.z = Math.sin(vuelta) * .06;
      santa.rotation.x = .1 + Math.cos(vuelta) * .035;
      cabeza.rotation.z = -Math.sin(vuelta - .5) * .07;
    }
    for (const { cuerpo, patas, fase } of renos) {
      cuerpo.position.y = .3 + Math.sin(t + fase) * .09;
      // Galope: las patas delanteras y traseras se abren y se recogen a la vez.
      patas.forEach((pata, i) => { pata.rotation.x = (i % 2 ? -1 : 1) * (.45 + .5 * Math.sin(t + fase)); });
    }
    render.render(escena, camara);
    const lienzo = document.createElement("canvas");
    lienzo.width = ancho; lienzo.height = alto;
    lienzo.getContext("2d")!.drawImage(render.domElement, 0, 0);
    return lienzo;
  });
  const punto = narizGuia.getWorldPosition(new T.Vector3()).project(camara);
  const regalos: string[] = [];
  if (vivo) {
    caravana.visible = false;
    render.setSize(160, 160, false);
    const lente = new T.OrthographicCamera(-.85, .85, .85, -.85, .1, 60);
    lente.position.set(7, 9, 12);
    lente.lookAt(0, 0, 0);
    for (const [caja, cinta] of [[rojo, oro], [verde, crema], ["#3f73a8", crema], [oro, rojo]]) {
      const suelto = grupo(escena, 0, 0, 0);
      regalo(0, -.5, 0, 1, caja, cinta, .2, suelto);
      render.render(escena, lente);
      regalos.push(render.domElement.toDataURL());
      escena.remove(suelto);
    }
  }
  cubo.dispose();
  materiales.forEach(m => m.dispose());
  render.dispose();
  render.forceContextLoss();
  return { cuadros, ciclo: vivo ? 2400 : 480, regalos, nariz: { x: 50 + punto.x * 50, y: 50 - punto.y * 50 } };
}

let pintado: TrineoPintado | undefined;
export const trineoPintado = (vivo: boolean) => pintado ??= pintar(vivo);
