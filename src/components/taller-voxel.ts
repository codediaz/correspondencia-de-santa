import { CalidadRender } from "@/lib/calidad-render";
import { NavegacionAldea } from "@/lib/navegacion-aldea";
import mapaTierra from "@/lib/tierra.json";
import { crearBlacky } from "./blacky";
import { ALTO_BANDEJA, bandejaJuguete, catalogoJuguetes, type Acabado } from "./juguetes-voxel";
import { rostroTaller } from "./rostro-taller";
import { pantallaMovil, tabletVertical } from "@/lib/pantalla";
import * as T from "three";
import { ambientes, bovedaPolar } from "./cielo-polar";
import { ahoraLocal, duermeBlacky, franjaDeHora, horaAldea, inicioTorre, segundosTorre, lucesDeAdviento, LUCES_POR_NIVEL, type Franja } from "@/lib/hora-polar";
import { ajustarRenderVoxel, escalaMaximaDe, crearFlama, crearRenderVoxel, superficiesVoxel, texturaPixel } from "./materiales-voxel";

const crema = "#ffe5b6";
const oro = "#ffbd59";
const rojo = "#b8323d";
const verde = "#31885d";
const madera = "#76452f";
const piel = "#ffbd92";
const nogalFino = "#4b2d21", laton = "#e0a850", luzCalida = "#ffdca3", borgona = "#7b2233", marfil = "#f3e6cb";
// Santa lleva el rojo más vivo y el blanco más limpio de la aldea: nadie más los usa.
const rojoSanta = "#d02733", armino = "#fff8ec";
/** Colores brillantes de faroles, ventanas y guirnaldas: se apagan con la luz del día. */
const tonosFarol = new Set(["#ffd27a", "#ffd77a", "#ffb347", "#fff2b0", "#ffd36b", "#ff8a5c", "#fff1c2", "#ffcf6a", "#fff1c8", "#ff7a4a"]);

import { translate, type Locale } from "@/lib/locale";
import type { Repique } from "@/lib/audio-polar";

export function crearRecursosTaller() {
  const cubo = new T.BoxGeometry();
  const materiales = new Map<string, T.MeshLambertMaterial | T.MeshBasicMaterial>();

  const superficies = superficiesVoxel();
  function materialDe(color: string, brillante = false, superficie?: keyof typeof superficies) {
    const clave = (brillante ? color + "*" : color) + (superficie ?? "");
    let material = materiales.get(clave);
    if (!material) {
      material = brillante ? new T.MeshBasicMaterial({ color }) : new T.MeshLambertMaterial({ color });
      if (superficie) material.map = superficies[superficie];
      materiales.set(clave, material);
    }
    return material;
  }
  return { cubo, materialDe, liberar() {
    cubo.dispose();
    materiales.forEach(material => material.dispose());
    Object.values(superficies).forEach(textura => textura.dispose());
  } };
}

/** `alListo` se llama una sola vez, tras dibujar el primer fotograma (equivalente al onCreated de un Canvas 3D). */
export function montarTaller(host: HTMLElement, recursos: ReturnType<typeof crearRecursosTaller>, alListo?: () => void, locale: Locale = "es", recordarBlacky?: () => void) {
  // Letreros con texto: cada uno sabe redibujarse al cambiar de idioma.
  const rotulos: ((idioma: Locale) => void)[] = [];
  function rotular(textura: T.Texture, dibujar: (idioma: Locale) => void) {
    dibujar(locale);
    rotulos.push(idioma => { dibujar(idioma); textura.needsUpdate = true; });
  }
  const renderer = crearRenderVoxel(false, true);
  const escena = new T.Scene();
  const fondo = new T.Color(), niebla = new T.Fog(0, 38, 115);
  escena.background = fondo;
  escena.fog = niebla;
  const camara = new T.PerspectiveCamera(43, 1, .2, 130);
  const { cubo, materialDe } = recursos;
  const extras: (T.Material | T.BufferGeometry | T.Texture)[] = [];
  const mallasInstanciadas: T.InstancedMesh[] = [];
  // Luces que siguen la hora del visitante. Sus materiales son propios de este montaje, no de la paleta compartida.
  const vidrios = new Map<string, { material: T.MeshBasicMaterial; encendido: T.Color }>();
  const lucesExteriores: { luz: T.PointLight; base: number }[] = [];
  let nivelFaroles = 1;
  function vidrio(color: string) {
    let v = vidrios.get(color);
    if (!v) {
      v = { material: new T.MeshBasicMaterial({ color }), encendido: new T.Color(color) };
      vidrios.set(color, v);
      extras.push(v.material);
    }
    return v.material;
  }
  function luzExterior(color: string, base: number, alcance: number) {
    const luz = new T.PointLight(color, base, alcance, 2);
    lucesExteriores.push({ luz, base });
    return luz;
  }
  const matrizParticula = new T.Matrix4();

  function particulas(padre: T.Object3D, cantidad: number, color: string) {
    const lote = new T.InstancedMesh(cubo, materialDe(color, true), cantidad);
    lote.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // El lote cambia de posición cada fotograma, incluidos los destellos de entrega.
    lote.frustumCulled = false;
    padre.add(lote);
    mallasInstanciadas.push(lote);
    return lote;
  }

  function situarParticula(lote: T.InstancedMesh, indice: number, x: number, y: number, z: number, lado: number) {
    matrizParticula.makeScale(lado, lado, lado).setPosition(x, y, z);
    lote.setMatrixAt(indice, matrizParticula);
  }

  // Solo se agrupan piezas rígidas dentro de su propio padre. Así las ruedas,
  // brazos y demás articulaciones conservan sus transformaciones y zonas de clic.
  const fijas = new Set<T.Mesh<T.BoxGeometry, T.MeshLambertMaterial | T.MeshBasicMaterial>>();
  function bloque(
    padre: T.Object3D, x: number, y: number, z: number,
    ancho: number, alto: number, fondo: number, color: string, brillante = false, superficie?: keyof ReturnType<typeof superficiesVoxel>,
  ) {
    const material = brillante && tonosFarol.has(color) ? vidrio(color) : materialDe(color, brillante, superficie);
    const pieza = new T.Mesh(cubo, material);
    pieza.position.set(x, y, z);
    pieza.scale.set(ancho, alto, fondo);
    fijas.add(pieza);
    padre.add(pieza);
    return pieza;
  }

  const materialesCapas = new Map<T.Material, ReturnType<typeof bloque>["material"]>();
  function bloqueCapa(...args: Parameters<typeof bloque>) {
    const pieza = bloque(...args);
    let material = materialesCapas.get(pieza.material);
    if (!material) {
      material = pieza.material.clone();
      material.polygonOffset = true;
      material.polygonOffsetFactor = -1;
      material.polygonOffsetUnits = -1;
      materialesCapas.set(pieza.material, material);
      extras.push(material);
    }
    pieza.material = material;
    pieza.receiveShadow = false;
    return pieza;
  }

  // Acento frío con emisión limitada: conserva el tono en vez de quemarse hacia el blanco.
  const matNeon = new T.MeshLambertMaterial({
    color: "#0d5560", emissive: "#17c3d2", emissiveIntensity: .8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  extras.push(matNeon);
  function bloqueNeon(padre: T.Object3D, x: number, y: number, z: number, ancho: number, alto: number, fondo: number) {
    const pieza = bloque(padre, x, y, z, ancho, alto, fondo, "#0d5560");
    pieza.material = matNeon;
    return pieza;
  }

  function bloqueMovil(...args: Parameters<typeof bloque>) {
    const pieza = bloque(...args);
    fijas.delete(pieza);
    return pieza;
  }

  // Dos caras en el mismo plano se disputan cada píxel y titilan al moverse la cámara. Un grosor
  // extra invisible, distinto entre piezas vecinas, decide siempre cuál queda delante.
  function separarCaras() {
    let orden = 0;
    for (const pieza of fijas) pieza.scale.addScalar((orden++ * 7 % 19) * .0006);
  }

  function agruparBloques() {
    type Pieza = ReturnType<typeof bloque>;
    const grupos = new Map<T.Object3D, Map<string, Pieza[]>>();
    const brillantes = new Set<T.Material>([...vidrios.values()].map(v => v.material));
    for (const pieza of fijas) {
      const padre = pieza.parent;
      if (!padre || pieza.children.length) continue;
      const material = pieza.material;
      const farol = brillantes.has(material);
      const clave = [pieza.geometry.id, material.type, material.map?.id, pieza.castShadow, farol, material.polygonOffset, material instanceof T.MeshLambertMaterial && material.emissive.getHex()].join("/");
      let lotes = grupos.get(padre);
      if (!lotes) grupos.set(padre, lotes = new Map());
      const piezas = lotes.get(clave);
      if (piezas) piezas.push(pieza);
      else lotes.set(clave, [pieza]);
    }
    fijas.clear();
    const materialesLote = new Map<string, Pieza["material"]>();
    for (const [padre, lotes] of grupos) {
      for (const [clave, piezas] of lotes) {
        if (piezas.length < 3) continue;
        const modelo = piezas[0];
        let material = materialesLote.get(clave);
        if (!material) {
          material = modelo.material.clone();
          material.color.set(0xffffff);
          extras.push(material);
          materialesLote.set(clave, material);
          // En los lotes el color va en cada pieza; el del material solo atenúa el conjunto.
          if (brillantes.has(modelo.material)) vidrios.set("lote/" + clave, { material: material as T.MeshBasicMaterial, encendido: new T.Color(0xffffff) });
        }
        const lote = new T.InstancedMesh(modelo.geometry, material, piezas.length);
        lote.matrixAutoUpdate = false;
        lote.castShadow = modelo.castShadow;
        piezas.forEach((pieza, i) => {
          pieza.updateMatrix();
          lote.setMatrixAt(i, pieza.matrix);
          lote.setColorAt(i, pieza.material.color);
          padre.remove(pieza);
        });
        lote.computeBoundingSphere();
        padre.add(lote);
        mallasInstanciadas.push(lote);
      }
    }
  }

  function grupo(padre: T.Object3D, x: number, y: number, z: number) {
    const pieza = new T.Group();
    pieza.position.set(x, y, z);
    padre.add(pieza);
    return pieza;
  }

  const navegacion = new NavegacionAldea();
  const limites = new T.Box3();
  const puntoHuella = new T.Vector3();
  function huella(obj: T.Object3D, x: number, z: number, ancho: number, fondo: number, zona?: string) {
    obj.updateWorldMatrix(true, false);
    limites.makeEmpty();
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      limites.expandByPoint(puntoHuella.set(x + dx * ancho / 2, 0, z + dz * fondo / 2).applyMatrix4(obj.matrixWorld));
    }
    navegacion.caja({ minX: limites.min.x, maxX: limites.max.x, minZ: limites.min.z, maxZ: limites.max.z }, zona);
  }
  function barrera(obj: T.Object3D, x: number, z: number, ancho: number, largo: number) {
    const n = Math.ceil(largo / .55);
    for (let i = 0; i < n; i++) huella(obj, x, z + (i + .5) * largo / n, ancho, largo / n);
  }
  function volumen(obj: T.Object3D) {
    obj.updateWorldMatrix(true, true);
    limites.setFromObject(obj);
    if (!limites.isEmpty()) navegacion.caja({
      minX: limites.min.x, maxX: limites.max.x, minZ: limites.min.z, maxZ: limites.max.z,
    });
  }

  const sala = grupo(escena, 0, 0, 0);
  bloque(sala, 0, -.17, 2.75, 16, .28, 15.5, "#49302c");
  bloque(sala, 0, 6.13, 2.75, 16, .26, 15.5, "#674031");
  for (const z of [-4.35, -1.15, 2.05, 5.25, 8.45]) {
    bloque(sala, 0, 5.94, z, 16, .24, .28, madera);
  }
  // Dos guirnaldas suspendidas bajo las vigas, con una pequeña caída entre anclajes.
  for (const z of [-1.15, 5.25]) {
    const altura = (x: number) => 5.79 - .36 * Math.sin(Math.PI * (x + 7.5) / 5) ** 2;
    for (let i = 0; i < 24; i++) {
      const x = -7.5 + i * .625;
      const inicio = altura(x), fin = altura(x + .625);
      bloque(sala, x + .3125, (inicio + fin) / 2, z, Math.hypot(.625, fin - inicio), .07, .09, "#28573c").rotation.z = Math.atan2(fin - inicio, .625);
      if (i % 2) {
        bloque(sala, x, inicio - .082, z, .07, .11, .075, madera);
        bloque(sala, x, inicio - .17, z, .12, .13, .12, i % 4 === 1 ? "#ffdb92" : "#ffb968", true);
      }
    }
  }
  for (let i = 0; i < 20; i++) {
    const x = -7.6 + i * .8;
    bloque(sala, x, -.055, 2.75, .78, .1, 15.52, ["#955b43", "#844b36", "#a16849"][i % 3], false, "madera");
    for (let j = 0; j < 4; j++) {
      bloqueCapa(sala, x, .001, -4 + j * 3.4 + i % 3 * .6, .77, .013, .025, "#644034");
    }
  }

  // La pared deja un vano real para la nieve y el paisaje exterior.
  bloque(sala, 0, 1.02, -4.8, 16, 2.04, .35, "#375e51");
  bloque(sala, 0, 5.35, -4.8, 16, 1.3, .35, "#375e51");
  bloque(sala, -5.05, 3.37, -4.8, 5.9, 2.66, .35, "#375e51");
  bloque(sala, 5.05, 3.37, -4.8, 5.9, 2.66, .35, "#375e51");
  for (const x of [-7.9, 7.9]) {
    if (x > 0) bloque(sala, x, 3, 2.75, .25, 6, 15.5, "#315047");
    else {
      // Vano por el que entra la galería de juguetes.
      bloque(sala, x, 3, 1.375, .25, 6, 12.75, "#315047");
      bloque(sala, x, 3, 9.775, .25, 6, 1.45, "#315047");
      bloque(sala, x, .84, 8.4, .25, 1.68, 1.3, "#315047");
      bloque(sala, x, 4.48, 8.4, .25, 3.04, 1.3, "#315047");
    }
    for (let i = 0; i < 48; i++) {
      const z = -4.2 + i * .3;
      if (x < 0 && ((z > -.85 && z < 3.25) || (z > 7.5 && z < 9.3))) continue;
      bloque(sala, x - Math.sign(x) * .15, 3.5, z, .07, 4.5, .13, nogalFino);
    }
    // Zócalo y moldura asoman un poco por el frente: a ras de la pared, las esquinas titilaban.
    bloque(sala, x, .58, 2.75, .36, 1.16, 15.54, madera);
    bloque(sala, x, 1.19, 2.75, .43, .1, 15.58, "#c18450");
    for (const z of [-4.5, -.8, 3.2, 7]) bloque(sala, x, 2.99, z, .45, 6, .2, madera);
  }
  for (let i = 0; i < 26; i++) {
    bloque(sala, -7.7 + i * .6, .56, -4.54, .57, 1.12, .22, i % 2 ? madera : "#885138");
  }
  for (const y of [1.15, 5.77]) bloque(sala, 0, y, -4.43, 16, .15, .27, "#be8254");

  for (let i = 0; i < 49; i++) {
    const x = -7.2 + i * .3;
    if (Math.abs(x) > 2.75) bloque(sala, x, 3.5, -4.59, .13, 4.5, .08, nogalFino);
  }
  huella(sala, 0, -4.67, 16, .65);
  for (const x of [-7.9, 7.9]) huella(sala, x, 2.75, .45, 15.5);
  // El frente del diorama queda abierto a la vista. El tránsito usa el hueco del porche.
  huella(sala, -4.525, 10.45, 6.95, .15);
  huella(sala, 5.725, 10.45, 4.55, .15);
  const ventana = grupo(sala, 0, 3.36, -4.55);
  for (const x of [-2.15, 0, 2.15]) bloque(ventana, x, 0, 0, .13, 2.87, .22, "#d0965d");
  for (const y of [-1.36, .12, 1.36]) bloque(ventana, 0, y, 0, 4.44, .15, .24, "#d0965d");
  bloque(ventana, 0, -1.4, .1, 4.65, .16, .48, "#f0be79");
  for (const x of [-2.34, 2.34]) {
    for (let i = 0; i < 4; i++) {
      bloque(ventana, x + (i - 1.5) * .13, .15, .22 + i % 2 * .065, .16, 2.49 - i * .15, .22, i % 2 ? "#8e263a" : "#b23747");
    }
  }

  const exterior = grupo(escena, 0, 0, -8);
  bloque(exterior, 0, 1.28, .2, 18, 1.3, 5, "#a6c5dc", true);
  bloque(exterior, 1.25, 5.14, -2.8, .79, .74, .1, "#fff0c9", true);
  for (let i = 0; i < 9; i++) {
    const x = -6 + i * 1.48;
    for (let j = 0; j < 4; j++) {
      bloque(exterior, x, 1.95 + j * .35, -1 + i % 3 * .5, (1.5 - j * .35) * (i % 2 ? .65 : 1), .38, .5, j % 2 ? "#42657b" : "#34556d", true);
    }
  }
  const nieve = Array.from({ length: 58 }, (_, i) => {
    const x = (i * 31 % 113) / 113 * 7 - 3.5;
    const y = (i * 53 % 109) / 109 * 5;
    const lado = i % 4 === 0 ? .071 : .045;
    return { x, y, z: (i % 7) * .38, lado };
  });

  const coposVentana = particulas(exterior, nieve.length, "#daeaf4");

  const chimenea = grupo(sala, -4.85, 0, -3.04);
  bloque(chimenea, 0, .13, .39, 3.1, .26, 1.66, "#2f3239");
  bloque(chimenea, 0, .92, -.17, 1.86, 1.55, .57, "#241e25");
  for (let fila = 0; fila < 12; fila++) {
    for (let col = -2; col <= 2; col++) {
      if (fila < 5 && Math.abs(col) < 2) continue;
      bloque(chimenea, col * .52 + fila % 2 * .075, .38 + fila * .31, 0,
        .5, .295, .89, ["#42464f", "#50555f", "#383b44"][(fila + col + 3) % 3], false, "ladrillo");
    }
  }
  bloque(chimenea, 0, 2.03, .17, 3.02, .23, 1.16, nogalFino);
  bloque(chimenea, 0, 1.93, .17, 3.06, .04, 1.2, laton);
  for (const x of [-.99, .99]) bloque(chimenea, x, .92, .47, .05, 1.36, .05, laton);
  bloque(chimenea, 0, 1.6, .47, 2.03, .05, .05, laton);
  for (const [i, x] of [-.94, 0, .94].entries()) {
    const lana = [rojo, verde, "#aa4251"][i];
    bloque(chimenea, x, 1.94, .76, .06, .15, .07, oro);
    bloque(chimenea, x, 1.83, .81, .25, .12, .17, crema);
    bloque(chimenea, x, 1.63, .81, .21, .29, .15, lana);
    bloque(chimenea, x - .07, 1.46, .815, .35, .14, .16, lana);
  }
  bloque(chimenea, 0, .34, .63, 1.62, .13, .64, "#432a26");
  const fuego = crearFlama();
  fuego.grupo.position.set(0, 1.105, .65);
  chimenea.add(fuego.grupo);
  extras.push(...fuego.recursos);
  const luzFuego = new T.PointLight("#ff803c", 20, 8);
  luzFuego.position.set(-4.68, 1.02, -2.03);
  escena.add(luzFuego);

  const arbol = grupo(sala, 5.35, 0, -2.43);
  bloque(arbol, 0, .41, 0, .46, .82, .47, madera);
  for (let i = 0; i < 15; i++) {
    const capa = Math.floor(i / 5);
    const lado = 2.78 - capa * .72 - i % 5 * .14;
    const y = .8 + i * .22;
    bloque(arbol, 0, y, 0, lado, .24, lado, ["#246752", "#2b7956", "#38835b"][i % 3]);
    if (i % 2 === 0) {
      for (const x of [-.29, .34]) {
        bloque(arbol, x * lado, y + .035, lado / 2, .15, .17, .14, [oro, rojo, "#b6eed0"][(i + Number(x > 0)) % 3], i % 4 === 0);
      }
      bloque(arbol, -lado / 2, y, lado * .13, .14, .16, .16, oro, true);
    }
  }
  bloque(arbol, 0, 4.11, 0, .17, .51, .19, oro, true);
  bloque(arbol, 0, 4.11, 0, .49, .16, .19, oro, true);

  function regalo(x: number, z: number, lado: number, color: string, cinta: string) {
    const caja = grupo(sala, x, 0, z);
    caja.userData.point = 5;
    caja.rotation.y = x * .13;
    huella(caja, 0, 0, lado * 1.08, lado * 1.08);
    bloque(caja, 0, lado * .39, 0, lado, lado * .78, lado, color);
    bloque(caja, 0, lado * .73, 0, lado * 1.06, lado * .17, lado * 1.06, color);
    bloque(caja, 0, lado * .81, 0, lado * .18, .035, lado * 1.07, cinta);
    bloque(caja, 0, lado * .39, lado * .52, lado * .18, lado * .8, .045, cinta);
    for (const ladoLazo of [-1, 1]) {
      bloque(caja, ladoLazo * lado * .15, lado * .94, 0, lado * .26, lado * .095, lado * .15, cinta).rotation.z = ladoLazo * .45;
    }
    bloque(caja, 0, lado * .88, .008, lado * .13, lado * .12, lado * .19, cinta);
  }
  regalo(4.35, .78, .72, rojo, oro);
  regalo(5.35, .72, .83, "#345874", crema);
  regalo(5.75, 1.6, .8, "#a74e42", oro);
  regalo(5.04, -1.51, .51, "#376d60", crema);
  regalo(5.68, -1.56, .41, "#bf813f", rojo);
  regalo(6.18, -2.16, .52, "#814459", oro);
  regalo(7.0, -.35, .6, verde, crema);

  // Alfombra de salón: base con canto y un único plano dibujado encima, separados en altura.
  {
    const ANCHO = 8, FONDO = 5.6, W = 960, H = 672;
    const alfombra = grupo(sala, -.4, 0, 3.4);
    bloque(alfombra, 0, .02, 0, ANCHO + .1, .03, FONDO + .1, laton);
    const lienzo = document.createElement("canvas");
    lienzo.width = W;
    lienzo.height = H;
    const p = lienzo.getContext("2d");
    if (p) {
      const marco = (m: number, color: string) => { p.fillStyle = color; p.fillRect(m, m, W - 2 * m, H - 2 * m); };
      marco(0, borgona); marco(14, laton); marco(20, borgona); marco(78, laton); marco(86, marfil);
      // Rombos dorados sobre la franja borgoña.
      const rombo = (x: number, y: number, r: number, color: string) => {
        p.fillStyle = color;
        p.beginPath();
        p.moveTo(x, y - r); p.lineTo(x + r, y); p.lineTo(x, y + r); p.lineTo(x - r, y);
        p.fill();
      };
      const orla = (x: number, y: number) => { rombo(x, y, 21, laton); rombo(x, y, 13, borgona); rombo(x, y, 6, marfil); };
      for (let i = 0; i <= 18; i++) for (const y of [49, H - 49]) orla(49 + i * (W - 98) / 18, y);
      for (let i = 1; i < 12; i++) for (const x of [49, W - 49]) orla(x, 49 + i * (H - 98) / 12);
      p.strokeStyle = "#dcc79c";
      p.lineWidth = 3;
      for (let k = 0; k < 2; k++) p.strokeRect(108 + k * 12, 108 + k * 12, W - 216 - k * 24, H - 216 - k * 24);
      for (const x of [152, W - 152]) for (const y of [152, H - 152]) { rombo(x, y, 24, borgona); rombo(x, y, 12, laton); }
      // Estrella polar: anillo, puntas intermedias y cuatro puntas largas a dos tonos.
      p.translate(W / 2, H / 2);
      for (const [radio, color] of [[186, laton], [178, borgona], [164, laton], [159, marfil]] as const) {
        p.fillStyle = color;
        p.beginPath(); p.arc(0, 0, radio, 0, Math.PI * 2); p.fill();
      }
      const punta = (giro: number, largo: number, ancho: number, claro: string, oscuro: string) => {
        p.save();
        p.rotate(giro);
        for (const lado of [-1, 1]) {
          p.fillStyle = lado < 0 ? claro : oscuro;
          p.beginPath(); p.moveTo(0, 0); p.lineTo(lado * ancho, -ancho); p.lineTo(0, -largo); p.fill();
        }
        p.restore();
      };
      for (let i = 0; i < 4; i++) punta(Math.PI / 4 + i * Math.PI / 2, 112, 25, laton, "#b87c35");
      for (let i = 0; i < 4; i++) punta(i * Math.PI / 2, 212, 34, "#a23a4c", borgona);
      rombo(0, 0, 18, laton);
    }
    const textura = new T.CanvasTexture(lienzo);
    textura.colorSpace = T.SRGBColorSpace;
    // La alfombra se ve muy rasante: con mipmaps los rombos no parpadean al orbitar.
    textura.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const material = new T.MeshLambertMaterial({ map: textura });
    const geometria = new T.PlaneGeometry(ANCHO, FONDO);
    extras.push(textura, material, geometria);
    const tejido = new T.Mesh(geometria, material);
    tejido.rotation.x = -Math.PI / 2;
    tejido.position.y = .046;
    alfombra.add(tejido);
  }

  function escritorio(x: number, z: number, ancho: number, alto: number, fondo: number, suelo = 0, giro = 0, zona?: string) {
    const mesa = grupo(sala, x, 0, z);
    mesa.rotation.y = giro;
    huella(mesa, 0, 0, ancho, fondo, zona);
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        bloque(mesa, dx * (ancho / 2 - .15), (alto + suelo) / 2, dz * (fondo / 2 - .14), .2, alto - suelo, .2, madera);
      }
    }
    bloque(mesa, 0, alto - .18, fondo / 2 - .105, ancho - .15, .22, .16, "#93583c");
    bloque(mesa, 0, alto, 0, ancho, .16, fondo, "#bc8053");
    bloque(mesa, 0, alto - .18, fondo / 2, .17, .08, .08, oro);
    return mesa;
  }

  escritorio(-3.65, 23.78, 2.18, 1.13, .91, -.18).userData.point = 0;
  // Puesto del streamer, a tres cuartos de la cámara: entre el banco de empaque y la vía del árbol, sin pisar la alfombra.
  // La caja alineada de la mesa girada cubre también la silla: solo el streamer puede ocuparla.
  const mesaSanta = escritorio(1.95, -.25, 2.1, .98, .85, 0, -20 * Math.PI / 180, "silla-streamer");
  // Cuaderno y taza bajos, para no tapar a quien transmite.
  bloque(mesaSanta, .2, 1.085, .2, .46, .05, .3, "#7a2f3b").rotation.y = .12;
  bloque(mesaSanta, .2, 1.12, .2, .4, .025, .25, crema).rotation.y = .12;
  const tazaStream = grupo(mesaSanta, .83, 1.13, -.35);
  bloque(tazaStream, 0, 0, 0, .14, .14, .14, "#57d5df");
  bloque(tazaStream, 0, .075, 0, .11, .014, .11, "#573525");
  bloque(tazaStream, .094, 0, 0, .05, .07, .035, "#57d5df");

  for (const x of [-3.2, 3.15]) {
    for (let i = 0; i < 8; i++) {
      const y = 5.45 - Math.sin(i / 7 * Math.PI) * .25;
      bloque(sala, x + (i - 3.5) * .38, y, -4.39, .42, .12, .17, "#527d52");
      bloque(sala, x + (i - 3.5) * .38, y - .09, -4.27, .09, .12, .08, [oro, rojo, "#acdcc1"][i % 3], true);
    }
  }

  // Medidas de la pierna de Santa, de la cadera a la rodilla y de ahí a la suela.
  const CADERA = .76, MUSLO = .36, PANTORRILLA = CADERA - MUSLO;
  function personaje(x: number, z: number, papaNoel = false, traje = verde, puesto?: "stream" | "control") {
    const raiz = grupo(escena, x, .05, z);
    const cuerpo = grupo(raiz, 0, 0, 0);
    const color = papaNoel ? rojoSanta : traje;
    bloque(cuerpo, 0, 1.15, 0, .89, .79, .55, color);
    bloque(cuerpo, 0, .96, 0, .91, .15, .57, "#40303b");
    bloque(cuerpo, 0, .96, .306, .22, .16, .05, oro);
    bloque(cuerpo, 0, .96, .334, .11, .075, .018, "#40303b");
    if (papaNoel) {
      bloque(cuerpo, 0, .78, 0, .92, .14, .59, armino);
      bloque(cuerpo, 0, 1.29, .284, .14, .42, .04, armino);
    }
    const cabeza = grupo(cuerpo, 0, 1.51, 0);
    rostroTaller(cabeza, bloque, papaNoel, color, puesto === "stream");

    const brazos = [-1, 1].map((lado) => {
      const brazo = grupo(cuerpo, lado * .54, 1.46, 0);
      bloque(brazo, 0, -.25, 0, .22, .52, .24, puesto === "control" ? crema : color);
      bloque(brazo, 0, -.49, 0, .23, .12, .25, papaNoel ? armino : puesto === "stream" ? "#58dce5" : puesto ? traje : rojo);
      bloque(brazo, 0, -.592, 0, .21, .14, .24, papaNoel ? "#51313b" : piel);
      return brazo;
    });
    const rodillas: T.Group[] = [];
    const piernas = [-1, 1].map((lado) => {
      const pierna = grupo(raiz, lado * .235, .76, 0);
      if (papaNoel) {
        // Muslo y pantorrilla separados: Santa se sienta, así que necesita doblar la rodilla.
        bloque(pierna, 0, -.18, 0, .28, .38, .32, rojoSanta);
        const rodilla = grupo(pierna, 0, -MUSLO, 0);
        bloque(rodilla, 0, -.1, 0, .27, .27, .31, rojoSanta);
        bloque(rodilla, 0, -.305, .055, .33, .19, .48, "#372a32");
        rodillas.push(rodilla);
        return pierna;
      }
      bloque(pierna, 0, -.29, 0, .28, .58, .32, "#355b45");
      bloque(pierna, 0, -.665, .055, .33, .19, .48, "#372a32");
      return pierna;
    });
    const mano = grupo(brazos[papaNoel ? 0 : 1], 0, -.6, .14);
    return { raiz, cuerpo, cabeza, brazos, piernas, rodillas, mano };
  }

  // Las tres siluetas comparten articulaciones. Las coordenadas del retrato
  // se miden en una cuadrícula de 32 × 36, con el origen aquí en los pies.
  const inicioMensajeroX = -1.85;
  const raizMensajero = grupo(escena, inicioMensajeroX, .05, 22.7);
  const cuerpoMensajero = grupo(raizMensajero, 0, 0, 0);
  const cabezaMensajero = grupo(cuerpoMensajero, 0, 1.16, 0);
  const brazosMensajero = [-1, 1].map(lado => grupo(cuerpoMensajero, lado * .64, 1.04, 0));
  const piernasMensajero = [-1, 1].map(lado => {
    const pierna = grupo(raizMensajero, lado * .28, .43, 0);
    bloque(pierna, 0, -.14, 0, .31, .3, .34, "#533040");
    bloque(pierna, lado * .03, -.32, .06, .42, .22, .49, "#36232f");
    return pierna;
  });
  const mensajero = {
    raiz: raizMensajero, cuerpo: cuerpoMensajero, cabeza: cabezaMensajero,
    brazos: brazosMensajero, piernas: piernasMensajero,
    mano: grupo(brazosMensajero[1], 0, -.52, .16),
  };

  function trajeMensajero(tipo: "nieve" | "reno" | "elfo") {
    const nieve = tipo === "nieve", reno = tipo === "reno";
    const cara = nieve ? "#fff9ea" : reno ? "#c7854e" : "#ffcca0";
    const traje = nieve ? "#eefaff" : reno ? "#995534" : "#267859";
    const cabeza = grupo(mensajero.cabeza, 0, 0, 0);
    const pecho = grupo(mensajero.cuerpo, 0, 0, 0);
    const mangas = mensajero.brazos.map(brazo => {
      const manga = grupo(brazo, 0, 0, 0);
      bloque(manga, 0, -.2, 0, .27, .54, .34, traje);
      bloque(manga, 0, -.51, .02, .28, .18, .35, nieve ? cara : reno ? "#653825" : piel);
      return manga;
    });
    bloque(pecho, 0, .75, 0, 1, .78, .71, traje);
    bloque(pecho, 0, 1.12, 0, 1.18, .21, .86, "#b61d32");
    bloque(pecho, .24, .91, .4, .23, .39, .09, "#cf2534");
    for (const y of [.55, .83]) bloque(pecho, -.06, y, .37, .13, .13, .06, "#ffcf64");
    bloque(cabeza, 0, .43, 0, 1.28, .8, .94, cara);
    for (const lado of [-1, 1]) {
      bloque(cabeza, lado * .285, .46, .48, .17, .19, .06, "#292330");
      if (!nieve) bloque(cabeza, lado * .72, .48, 0, .2, .27, .32, cara);
      if (reno) {
        bloque(cabeza, lado * .39, 1.01, 0, .17, .52, .18, "#653825");
        bloque(cabeza, lado * .55, 1.06, 0, .4, .16, .18, "#653825");
        bloque(cabeza, lado * .68, 1.24, 0, .15, .35, .18, "#653825");
      }
    }
    if (nieve) {
      bloque(cabeza, 0, .3, .57, .2, .15, .26, "#ff8525");
      bloque(cabeza, .055, .3, .76, .13, .1, .15, "#ff992d");
      bloque(cabeza, 0, .83, 0, 1.49, .16, 1.12, "#292734");
      bloque(cabeza, 0, 1.11, 0, .94, .46, .83, "#292734");
      bloque(cabeza, 0, .97, 0, .97, .14, .86, "#cf2534");
    } else if (reno) {
      bloque(cabeza, 0, .21, .52, .77, .33, .2, "#ffe2ad");
      bloque(cabeza, 0, .29, .69, .39, .26, .22, "#e21d31", true);
    } else {
      bloque(cabeza, 0, .2, .48, .25, .066, .04, "#b71c32");
      bloque(cabeza, 0, .77, 0, 1.42, .19, 1.04, "#ce2337");
      bloque(cabeza, 0, .95, 0, 1.08, .23, .85, traje);
      bloque(cabeza, .1, 1.13, 0, .86, .2, .62, traje);
      bloque(cabeza, .32, 1.29, 0, .64, .18, .4, traje);
      bloque(cabeza, .6, 1.16, 0, .21, .26, .3, traje);
      bloque(cabeza, .73, 1, 0, .29, .29, .31, "#ffcf64");
    }
    return [pecho, cabeza, ...mangas];
  }
  const trajes = [trajeMensajero("nieve"), trajeMensajero("elfo"), trajeMensajero("reno")];
  const game = host.closest<HTMLElement>(".polar-game");
  // Suelo de nieve blanco-azulada luminosa; se extiende hasta perderse en la niebla.
  const suelo = bloqueMovil(escena,0,-.48,-5,180,.6,130,"#eef6ff");
  const matSuelo = new T.MeshLambertMaterial({ color: "#d9e5f5", emissive: "#2b3a52" });
  suelo.material = matSuelo;
  const matMonticulo = new T.MeshLambertMaterial({ color: "#e4edf9", emissive: "#2b3a52" });
  const extrasSuelo: T.Material[] = [matSuelo, matMonticulo];
  const coposAldea = particulas(escena, 95, crema);
  const origenCopos = Array.from({ length: coposAldea.count }, (_, i) => ({
    x: Math.sin(i * 38) * 15, y: i * 3.71, z: 8 + i * 19 % 22,
  }));
  // 1 fuera de la portada; baja detrás del título para que las letras queden limpias.
  let calmaTitulo = 0;
  const puntoCopo = new T.Vector3();
  const centroEntrega = new T.Vector3();
  const chispasEntrega = particulas(escena, 28, oro);
  function cuboHumo() {
    const pieza = new T.Mesh(cubo, traslucido("#b4b1ba", .52));
    escena.add(pieza);
    return pieza;
  }
  const smoke = Array.from({ length: 9 }, () => {
    const nube = cuboHumo();
    nube.material.color.set("#f4f3eb");
    return nube;
  });
  // Chimenea de ladrillo que atraviesa la pendiente derecha del techo
  for (let f = 0; f < 13; f++) {
    for (const dx of [-.27, .27]) {
      bloque(escena, 4.2 + dx + (f % 2) * .06 - .03, 6.4 + f * .3, 0, .52, .28, 1, ["#935e50", "#a4664f", "#86524a"][(f + (dx > 0 ? 1 : 0)) % 3], false, "ladrillo");
    }
  }
  bloque(escena, 4.2, 10.3, 0, 1.3, .22, 1.2, "#6e4038");
  for (const [dx, dz, w, d] of [[-.55, 0, .22, 1.22], [.55, 0, .22, 1.22], [0, -.5, 1.32, .22], [0, .5, 1.32, .22]]) {
    bloque(escena, 4.2 + dx, 10.46, dz, w, .12, d, "#f4f9ff");
  }

  // ---- Escenografía exterior y animada --------------------------------------

  function traslucido(color: string, opacidad: number) {
    const m = new T.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, depthWrite: false });
    extras.push(m);
    return m;
  }
  const nevado = "#f7f7ef", bronce = "#2b2a2e";
  const fuera = grupo(escena, 0, -.18, 0);

  function cajaRegalo(padre: T.Object3D, x: number, y: number, z: number, lado: number, color: string, cinta: string, fijo = false) {
    const c = grupo(padre, x, y, z);
    if (fijo) huella(c, 0, 0, lado * 1.04, lado * 1.06);
    bloque(c, 0, lado / 2, 0, lado, lado, lado, color);
    bloque(c, 0, lado / 2, 0, lado * 1.04, lado * .16, lado * 1.04, cinta);
    bloque(c, 0, lado / 2, 0, lado * .16, lado * 1.04, lado * 1.06, cinta);
    return c;
  }

  // Cielo estrellado lejano (sin niebla)
  const matEstrella = new T.MeshBasicMaterial({ color: crema, fog: false });
  extras.push(matEstrella);
  const cieloNocturno = grupo(escena, 0, 0, 0);
  const estrellasFijas = grupo(cieloNocturno, 0, 0, 0);
  for (let i = 0; i < 110; i++) {
    const e = new T.Mesh(cubo, matEstrella);
    const lado = i % 6 === 0 ? .2 : .12;
    e.scale.setScalar(lado);
    e.position.set(Math.sin(i * 63) * 55, 7 + (i * 19 % 23), -34 - (i % 5));
    estrellasFijas.add(e);
  }

  // Tres siluetas de montañas bajas e irregulares, muy al fondo, fundidas con la niebla
  function silueta(cx: number, z: number, largo: number, alto: number, semilla: number) {
    const columnas = Math.round(largo / 1.6);
    for (let k = 0; k < columnas; k++) {
      const u = k / (columnas - 1);
      const forma = Math.sin(u * Math.PI);
      const h = Math.max(.8, alto * forma * (.75 + .25 * Math.sin(k * 1.9 + semilla)) + Math.sin(k * .7 + semilla * 2) * .6);
      const x = cx - largo / 2 + k * 1.6;
      bloque(escena, x, -.18 + h / 2, z, 1.7, h, 6, k % 2 ? "#3a4d61" : "#33465a");
      if (forma > .55) bloque(escena, x, -.18 + h - .3, z + .05, 1.72, .65, 6.05, "#dfe9f3");
    }
  }
  silueta(-46, -62, 34, 8, 1);
  silueta(6, -70, 40, 10, 4);
  silueta(52, -60, 30, 7, 7);

  // Camino de losas nevadas: entrada del taller → escritorio del mensajero, y ramal al trineo
  function losa(x: number, z: number, i: number) {
    const g = grupo(fuera, x, .031 + (i % 4) * .011, z);
    g.rotation.y = Math.sin(i * 2.3) * .5;
    const ancho = .8 + (i * 7 % 3) * .12, fondo = .6 + (i * 5 % 3) * .1;
    bloqueCapa(g, 0, 0, 0, ancho, .1, fondo, i % 3 ? "#8d8a91" : "#a09ba3");
    bloqueCapa(g, (i % 2 ? .12 : -.1), .068, (i % 3 - 1) * .08, ancho * .55, .05, fondo * .5, "#f4f7fb");
  }
  let nLosa = 0;

  // Poste del Polo Norte rayado con esfera dorada
  const poste = grupo(fuera, -11.35, 0, 13.2);
  for (let i = 0; i < 12; i++) bloque(poste, 0, .15 + i * .3, 0, .32, .3, .32, i % 2 ? "#f8f4e8" : "#c9323b");
  bloque(poste, 0, .05, 0, .6, .1, .6, "#f4f7fb");
  const geoEsfera = new T.SphereGeometry(.3, 16, 12);
  const matEsfera = new T.MeshBasicMaterial({ color: "#ffd36b" });
  const halo = traslucido("#ffcf6a", .22);
  halo.blending = T.AdditiveBlending;
  extras.push(geoEsfera, matEsfera);
  const esfera = new T.Mesh(geoEsfera, matEsfera);
  esfera.position.y = 3.95;
  poste.add(esfera);
  const haloEsfera = new T.Mesh(geoEsfera, halo);
  haloEsfera.position.y = 3.95;
  haloEsfera.scale.setScalar(1.7);
  poste.add(haloEsfera);

  // Trineo y renos: en fila hacia el frente, a la derecha del camino y cerca de Santa.
  // En el claro de la derecha, frente a su establo, en diagonal hacia el frente para que luzcan completos
  // y dejen despejada la entrada de la casa de Santa.
  const caravana = grupo(fuera, -9.14, 0, 9.13);
  caravana.rotation.y = Math.PI / 3;
  caravana.userData.toque = "trineo";
  caravana.userData.ancla = new T.Vector3(8, 0, 21);

  // Renos de Santa
  const haloNariz = traslucido("#ff4a3a", .35);
  function renoMundo(x: number, z: number, ry: number, rodolfo: boolean, fase: number) {
    const r = grupo(caravana, x, 0, z);
    r.rotation.y = ry;
    const pelo = "#9a6642", claro = "#c9996a";
    bloque(r, 0, 1, 0, .75, .66, 1.2, pelo);
    bloque(r, 0, .75, .02, .6, .16, .95, claro);
    bloque(r, 0, 1.2, -.66, .2, .3, .14, nevado);
    huella(r, 0, .16, .93, 1.9);
    const cuello = grupo(r, 0, 1.25, .5);
    bloque(cuello, 0, .2, .1, .38, .55, .38, pelo);
    const cabeza = grupo(cuello, 0, .5, .25);
    bloque(cabeza, 0, 0, .12, .5, .44, .56, claro);
    bloque(cabeza, 0, -.1, .46, .32, .26, .22, "#e8cfae");
    const nariz = bloqueMovil(cabeza, 0, -.04, .6, .17, .17, .12, rodolfo ? "#ff2a2a" : "#2b2128", rodolfo);
    let halo: T.Mesh | undefined;
    if (rodolfo) {
      halo = new T.Mesh(cubo, haloNariz);
      halo.scale.setScalar(.5);
      halo.position.set(0, -.04, .64);
      cabeza.add(halo);
    }
    const orejas = [-1, 1].map((lado) => {
      const o = grupo(cabeza, lado * .3, .2, -.05);
      bloque(o, lado * .1, .05, 0, .22, .12, .12, pelo);
      bloque(cabeza, lado * .15, -.02, .24, .08, .08, .05, "#302737");
      bloque(cabeza, lado * .17, .42, -.02, .08, .5, .09, madera);
      bloque(cabeza, lado * .27, .6, -.02, .2, .07, .09, madera);
      bloque(cabeza, lado * .2, .74, -.02, .07, .26, .08, madera);
      return o;
    });
    const patas = [-1, 1].flatMap((dx) => [-1, 1].map((dz) => {
      const pata = grupo(r, dx * .26, .7, dz * .45);
      bloque(pata, 0, -.35, 0, .2, .7, .2, pelo);
      bloque(pata, 0, -.68, .03, .23, .1, .26, "#2f2428");
      return pata;
    }));
    return { cuello, cabeza, orejas, patas, nariz, halo, fase };
  }
  const renos = [
    renoMundo(6.6, 20.2, -Math.PI / 2 + .05, false, 0),
    renoMundo(6.6, 21.9, -Math.PI / 2 - .04, false, 1.7),
    renoMundo(4.7, 21, -Math.PI / 2, true, 3.1),
  ];
  for (const z of [20.2, 21.9]) bloque(caravana, 7.5, 1.05, z, 2.2, .06, .06, bronce);
  bloque(caravana, 5.65, 1.05, 21, 2, .05, .05, bronce);
  for (const dz of [-.8, .8]) bloque(caravana, 5.6, 1.05, 21 + dz, 1.9, .05, .05, bronce);

  // Trineo
  huella(caravana, 7.65, 21.03, 2.55, 1.78);
  const trineo = grupo(caravana, 9.5, 0, 21);
  trineo.rotation.y = -Math.PI / 2 + .06;
  for (const lado of [-1, 1]) {
    bloque(trineo, lado * .6, .12, 0, .1, .12, 3, oro);
    bloque(trineo, lado * .6, .27, 1.58, .1, .16, .3, oro);
    bloque(trineo, lado * .6, .46, 1.76, .1, .16, .22, oro);
    for (const z of [-.8, .8]) bloque(trineo, lado * .6, .3, z, .09, .35, .1, oro);
    bloque(trineo, lado * .66, .86, 0, .14, .56, 2.4, rojo);
    bloque(trineo, lado * .67, 1.18, 0, .18, .08, 2.46, oro);
  }
  bloque(trineo, 0, .5, 0, 1.3, .14, 2.5, rojo);
  bloque(trineo, 0, .95, 1.3, 1.3, .7, .14, rojo);
  bloque(trineo, 0, 1.38, 1.36, 1.3, .22, .16, oro);
  bloque(trineo, 0, 1.25, -1.3, 1.4, 1.5, .16, rojo);
  bloque(trineo, 0, 2.05, -1.3, 1.4, .1, .22, oro);
  bloque(trineo, 0, .66, -.75, 1.1, .2, .6, "#7a2f3b");
  bloque(trineo, 0, 1.05, .15, 1, .9, .95, "#8b5a3a");
  bloque(trineo, 0, 1.62, .15, .7, .3, .7, "#8b5a3a");
  bloque(trineo, 0, 1.8, .15, .22, .12, .22, oro);
  cajaRegalo(trineo, .3, .57, .95, .42, "#345874", crema);
  cajaRegalo(trineo, -.3, .57, 1.0, .36, verde, oro);
  cajaRegalo(trineo, 0, .57, -.35, .4, "#a74e42", crema);
  cajaRegalo(trineo, .22, 1.5, -.05, .34, rojo, oro);
  cajaRegalo(caravana, 11.6, 0, 22.2, .5, "#477765", oro, true);
  cajaRegalo(caravana, 8.7, 0, 22.9, .6, "#345874", crema, true);
  // Por tramos: una sola caja alineada con el mundo cerraría el paso entre el trineo y la caseta.
  barrera(trineo, 0, -1.45, 1.6, 3.35);
  // Pilas de regalos a la derecha del trineo: allí los dejan los duendes que vienen del establo y de la casita.
  for (const [x, z, giro] of [[15, 8.4, .3], [15.9, 8.9, -.4]]) {
    const pila = grupo(fuera, x, 0, z);
    pila.rotation.y = giro;
    cajaRegalo(pila, 0, 0, 0, .62, rojo, oro);
    cajaRegalo(pila, .55, 0, .15, .48, verde, crema);
    cajaRegalo(pila, .15, .62, .05, .4, "#345874", oro);
    cajaRegalo(pila, .2, 1.02, .05, .26, "#a74e42", crema);
  }
  const matDestello = traslucido("#ffd98a", .85);
  matDestello.blending = T.AdditiveBlending;
  const destellosTrineo = Array.from({ length: 14 }, (_, i) => {
    const m = new T.Mesh(cubo, matDestello);
    m.position.set(8 + (i * 7 % 9) * .5, .5 + (i * 5 % 7) * .32, 18.8 + (i * 11 % 9) * .55);
    caravana.add(m);
    return m;
  });

  // Porche de entrada: dos escalones de madera nevados hacia el camino de piedras
  for (const [z, y, h] of [[10.74, -.07, .14], [11.18, -.14, .1]]) {
    bloque(fuera, 1.2, y + .18, z, 4.4, h, .43, "#8a5638");
    bloque(fuera, 1.2, y + .18 + h / 2 + .01, z + .2, 4.4, .02, .05, "#6b3f2a");
    for (const x of [-.85, 3.25]) bloque(fuera, x, y + .18 + h / 2 + .03, z, .5, .06, .4, "#f4f9ff");
  }
  for (const x of [-1.05, 3.45]) {
    bloque(fuera, x, .45, 10.75, .16, .9, .16, "#6b3f2a");
    bloque(fuera, x, .93, 10.75, .22, .08, .22, "#f4f9ff");
  }
  // Buzón rojo del Polo Norte
  const buzon = grupo(fuera, -3.45, 0, 11.4);
  buzon.rotation.y = .35;
  bloque(buzon, 0, .45, 0, .14, .9, .14, "#2b2a2e");
  bloque(buzon, 0, 1.1, 0, .6, .45, .8, "#b8202c");
  bloque(buzon, 0, 1.36, 0, .48, .1, .8, "#b8202c");
  bloque(buzon, 0, 1.43, 0, .52, .06, .84, "#f4f9ff");
  bloque(buzon, 0, 1.18, .41, .36, .05, .02, "#2b2a2e");
  bloque(buzon, 0, 1, .41, .5, .1, .02, oro);
  bloque(buzon, .33, 1.2, -.1, .04, .38, .06, "#2b2a2e");
  bloque(buzon, .34, 1.35, .02, .03, .14, .22, "#e2343f");
  // Sacos de cartas junto al buzón
  for (const [x, z, giro] of [[-4.35, 10.95, .3], [-4.55, 11.8, -.5]]) {
    const saco = grupo(fuera, x, 0, z);
    saco.rotation.y = giro;
    bloque(saco, 0, .3, 0, .62, .6, .5, "#b48a5a");
    bloque(saco, 0, .64, 0, .5, .1, .4, "#a17a4c");
    bloque(saco, 0, .7, 0, .22, .1, .22, "#7a5a36");
    bloque(saco, 0, .3, .26, .3, .3, .02, "#d9c29a");
    bloque(saco, .1, .78, .05, .26, .18, .03, "#fff3d6").rotation.z = .3;
    bloque(saco, -.08, .76, -.06, .24, .16, .03, "#f6e6c4").rotation.z = -.25;
    volumen(saco);
  }

  // Dos faroles delgados a los lados exteriores de la entrada, con luz puntual cálida
  const lucesFarol: T.PointLight[] = [];
  function farol(x: number, z: number) {
    navegacion.circulo(x, z, .19);
    const g = grupo(fuera, x, 0, z);
    bloque(g, 0, .08, 0, .26, .16, .26, bronce);
    bloque(g, 0, 1.4, 0, .07, 2.8, .07, bronce);
    bloque(g, 0, 2.82, 0, .3, .05, .3, bronce);
    bloque(g, 0, 3.04, 0, .2, .36, .2, "#ffd27a", true);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) bloque(g, dx * .11, 3.04, dz * .11, .035, .4, .035, bronce);
    bloque(g, 0, 3.27, 0, .32, .07, .32, bronce);
    bloque(g, 0, 3.34, 0, .24, .06, .24, nevado);
    const luzF = new T.PointLight("#ffc979", 9, 9, 2);
    luzF.position.set(0, 3.04, 0);
    g.add(luzF);
    lucesFarol.push(luzF);
  }
  const farolesEntrada = [[-8.6, 10.6], [9.35, 13.2]] as const;
  for (const [x, z] of farolesEntrada) farol(x, z);

  extras.push(...extrasSuelo);

  // ---- Charcos de luz cálida en la nieve (degradado suave, sin bordes) ----
  const lienzoLuz = document.createElement("canvas");
  lienzoLuz.width = lienzoLuz.height = 128;
  const pLuz = lienzoLuz.getContext("2d");
  if (pLuz) {
    const g = pLuz.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,210,140,.55)");
    g.addColorStop(.45, "rgba(255,190,110,.22)");
    g.addColorStop(1, "rgba(255,180,100,0)");
    pLuz.fillStyle = g; pLuz.fillRect(0, 0, 128, 128);
  }
  const texLuz = texturaPixel(lienzoLuz);
  const geoLuz = new T.PlaneGeometry(1, 1);
  const matLuz = new T.MeshBasicMaterial({ map: texLuz, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  extras.push(texLuz, geoLuz, matLuz);
  function charcoLuz(x: number, z: number, radio: number) {
    const m = new T.Mesh(geoLuz, matLuz);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, -.15, z);
    m.scale.setScalar(radio * 2);
    escena.add(m);
  }
  for (const [x, z] of farolesEntrada) charcoLuz(x, z, 3.2);

  // ---- Estanque congelado con pingüinos (izquierda, junto al bosque) ----
  const LAGO = { x: -9.7, z: 16.5, a: 3.3, b: 2.7 };
  const estanque = grupo(fuera, LAGO.x, 0, LAGO.z);
  for (let i = -7; i <= 7; i++) {
    const z = i * .36, w = 2 * Math.round((LAGO.a - .05) * Math.sqrt(1 - (z / LAGO.b) ** 2) / .15) * .15;
    huella(estanque, 0, z, w, .36, "hielo");
    bloqueCapa(estanque, 0, .023, z, w, .05, .36, i % 2 ? "#b9dcf2" : "#c6e5f7");
  }
  for (let i = 0; i < 11; i++) bloqueCapa(estanque, -2.1 + (i * 1.9 % 4.3), .059 + (i % 2) * .011, -1.7 + (i * 1.3 % 3.4), .35 + (i % 3) * .14, .01, .04, "#e9f6ff").rotation.y = .4 + i * .3;
  // Reflejos del cielo: franjas claras que se deslizan despacio sobre el hielo.
  const matReflejo = traslucido("#ffffff", .16);
  const reflejos = [-1.3, 0, 1.2].map((x, i) => {
    const m = new T.Mesh(cubo, matReflejo);
    m.scale.set(.2 + i * .09, .004, 2.3 - i * .35);
    m.position.set(x, .075, 0);
    m.rotation.y = .62;
    estanque.add(m);
    return m;
  });
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * Math.PI * 2, x = Math.cos(a) * LAGO.a, z = Math.sin(a) * LAGO.b;
    navegacion.circulo(LAGO.x + x, LAGO.z + z, .36);
    bloque(estanque, x, .08, z, .62, .16 + (i % 3) * .05, .5, "#f4f9ff").rotation.y = -a;
    if (i % 4 === 0) bloque(estanque, x * 1.02, .22, z * 1.02, .34, .2, .3, "#eaf3fb").rotation.y = -a + .5;
  }
  // Dos agujeros con borde de nieve: uno para pescar y otro para asomarse.
  const agujero = new T.Vector3(2.45, .06, .05), mirador = new T.Vector3(-1.9, .06, 0);
  for (const { x, z } of [agujero, mirador]) {
    navegacion.circulo(LAGO.x + x, LAGO.z + z, .2);
    for (const [dx, dz, w, d] of [[0, .22, .54, .1], [0, -.22, .54, .1], [.22, 0, .1, .36], [-.22, 0, .1, .36]]) bloque(estanque, x + dx, .08, z + dz, w, .07, d, "#f4f9ff");
    bloque(estanque, x, .055, z, .36, .02, .36, "#173a5c");
  }
  const pez = grupo(estanque, agujero.x, 0, agujero.z);
  bloque(pez, 0, 0, 0, .1, .13, .26, "#ff8a3c");
  bloque(pez, 0, 0, -.17, .04, .17, .1, "#ffb066");
  pez.visible = false;
  /**
   * Un paseo por el hielo: [segundo en que termina, qué hace, x, z]. La pareja de la derecha tiene dos papeles y al acabar
   * se los cambia: uno pesca mientras el otro patina y lo anima; luego bailan juntos. Los otros dos van por libre a la
   * izquierda, uno por delante y otro por detrás, y se turnan el mirador.
   */
  type Tramo = [fin: number, accion: "anda" | "desliza" | "pesca" | "aletea" | "baila" | "asoma" | "gira", x: number, z: number];
  const PICA = 8.4;
  const papelesPinguino: Tramo[][] = [
    [[2.6, "anda", 1.7, -.8], [4, "anda", 1.92, .05], [11, "pesca", 1.92, .05], [13, "anda", 1.85, .8], [15.3, "desliza", .3, .75],
      [17, "aletea", .3, .75], [20, "anda", .65, .55], [25, "baila", .65, .55], [27, "anda", .3, .75], [30, "aletea", .3, .75]],
    [[2.3, "desliza", 1.85, .8], [4.2, "aletea", 1.85, .8], [6.5, "desliza", .3, .75], [8, "anda", 1.1, .22], [17, "aletea", 1.1, .22],
      [20, "anda", 1.45, .55], [25, "baila", 1.45, .55], [26, "anda", 1.7, .3], [27.3, "anda", 1.7, -.8], [29.6, "desliza", -.15, -.88], [30, "aletea", -.15, -.88]],
  ];
  const solistas: Tramo[][] = [
    [[2, "anda", -1.1, 1.5], [4.2, "desliza", 1.3, 1.6], [7.5, "aletea", 1.3, 1.6], [9.7, "desliza", -1.1, 1.5], [12, "gira", -1.1, 1.5],
      [14.5, "anda", -1.9, .62], [19, "asoma", -1.9, .62], [21, "aletea", -1.9, .62], [24, "anda", -1.2, 1.3]],
    [[3, "aletea", -1.2, -1.3], [5, "anda", -1.9, -.62], [9.5, "asoma", -1.9, -.62], [11, "aletea", -1.9, -.62], [13, "anda", -1, -1.55],
      [15.2, "desliza", 1.2, -1.62], [17.5, "gira", 1.2, -1.62], [19.7, "desliza", -1, -1.55], [21, "anda", -1.2, -1.3], [24, "aletea", -1.2, -1.3]],
  ];
  /** Guion que sigue el pingüino `i` en el instante `a` y punto del que parte. */
  function guionPinguino(i: number, a: number) {
    if (i > 1) return { guion: solistas[i - 2], origen: solistas[i - 2].at(-1)!, t: a % 24, papel: i % 2 };
    const papel = (i + Math.floor(a / 30)) % 2;
    return { guion: papelesPinguino[papel], origen: papelesPinguino[1 - papel].at(-1)!, t: a % 30, papel };
  }
  const pinguinos = ["#d52d3f", "#239c99", "#e0a526", "#6d58b8"].map((bufanda, k) => {
    const [, , x0, z0] = guionPinguino(k, 0).origen;
    const g = grupo(estanque, x0, .05, z0);
    g.scale.setScalar([1.15, 1.15, 1.05, .9][k]);
    const cuerpo = grupo(g, 0, 0, 0);
    bloque(cuerpo, 0, .32, 0, .36, .5, .3, "#24262e");
    bloque(cuerpo, 0, .3, .13, .26, .38, .08, "#f6f6f2");
    bloque(cuerpo, 0, .66, 0, .28, .22, .26, "#24262e");
    bloque(cuerpo, 0, .64, .16, .14, .08, .12, "#f39a2a");
    bloque(cuerpo, 0, .54, 0, .4, .1, .34, bufanda);
    bloque(cuerpo, .1, .44, .17, .1, .2, .06, bufanda);
    for (const lado of [-1, 1]) {
      bloque(cuerpo, lado * .08, .7, .13, .045, .045, .02, "#ffffff");
      bloque(cuerpo, lado * .09, .04, .06, .1, .05, .16, "#f39a2a");
    }
    const alas = [-1, 1].map((lado) => {
      const ala = grupo(cuerpo, lado * .17, .48, 0);
      bloque(ala, lado * .03, -.14, 0, .06, .3, .18, "#1c1d24");
      return ala;
    });
    return { g, cuerpo, alas, mira: undefined as number | undefined };
  });

  // ---- Conejos blancos saltando junto a los pinos ----
  const conejos = [[-15.8, 16, 0], [-7.8, 22.5, 2.7]].map(([x, z, fase]) => {
    const g = grupo(fuera, x, 0, z);
    const c = grupo(g, 0, 0, 0);
    bloque(c, 0, .22, 0, .3, .26, .42, "#fbfbf8");
    bloque(c, 0, .38, .2, .24, .22, .22, "#fbfbf8");
    for (const lado of [-1, 1]) {
      bloque(c, lado * .06, .6, .17, .06, .26, .05, "#fbfbf8");
      bloque(c, lado * .06, .6, .19, .03, .18, .02, "#f4c7cf");
      bloque(c, lado * .07, .42, .31, .035, .035, .02, "#2c2730");
    }
    bloque(c, 0, .3, -.24, .12, .12, .1, "#ffffff");
    return { g, c, x, z, fase };
  });

  // ---- Casita del duende con ventanas iluminadas (derecha) ----
  const casita = grupo(fuera, 16.2, 0, 3.2);
  casita.rotation.y = -.55;
  bloque(casita, 0, 1.05, 0, 3, 2.1, 2.4, "#5d4a48");
  for (let i = 0; i < 5; i++) bloque(casita, 0, .2 + i * .42, 1.21, 3.02, .04, .02, "#443536");
  for (let k = 0; k < 4; k++) {
    bloque(casita, 0, 2.25 + k * .3, 0, 3.4 - k * .82, .3, 2.7, k % 2 ? "#9b2f35" : "#b8323d");
    bloque(casita, 0, 2.42 + k * .3, 0, 3.3 - k * .82, .08, 2.75, "#f4f9ff");
  }
  bloque(casita, 0, .6, 1.224, .7, 1.2, .06, "#4a2a1c");
  bloque(casita, .2, .62, 1.26, .07, .07, .04, oro);
  for (const x of [-.95, .95]) {
    bloque(casita, x, 1.25, 1.22, .55, .5, .05, "#ffd77a", true);
    bloque(casita, x, 1.25, 1.25, .6, .05, .03, "#5f3826");
    bloque(casita, x, 1.25, 1.254, .05, .55, .03, "#5f3826");
  }
  bloque(casita, .9, 3.2, -.4, .4, .9, .4, "#6b4a3a");
  const luzCasita = luzExterior("#ffc56e", 7, 7);
  luzCasita.position.set(0, 1.3, 2);
  casita.add(luzCasita);
  charcoLuz(15.6, 4.9, 2.6);

  // ---- Caseta de chocolate caliente con vapor ----
  const caseta = grupo(fuera, 10.6, 0, 9.2);
  caseta.userData.toque = "chocolate";
  caseta.rotation.y = -.25;
  bloque(caseta, 0, .55, 0, 1.9, 1.1, .9, "#8a5638");
  bloque(caseta, 0, 1.13, .05, 2.05, .1, 1.05, "#c98b57");
  for (const x of [-.88, .88]) bloque(caseta, x, 1.6, -.3, .1, 1.05, .1, "#6b3f2a");
  for (let i = 0; i < 6; i++) bloque(caseta, -.85 + i * .34, 2.18, .05, .34, .18, 1.25, i % 2 ? "#f8f4e8" : "#c9323b");
  bloque(caseta, 0, 2.32, -.05, 2.1, .1, 1.1, "#f4f9ff");
  bloque(caseta, -.45, 1.32, 0, .5, .38, .4, "#9aa0a8");
  bloque(caseta, -.45, 1.53, 0, .4, .06, .3, "#5a3220");
  for (const [x, c] of [[.25, rojo], [.55, verde], [.8, "#345874"]] as const) {
    bloque(caseta, x, 1.27, .15, .16, .2, .16, c);
    bloque(caseta, x, 1.375, .15, .12, .02, .12, "#5a3220");
  }
  bloque(caseta, 0, .75, .47, 1.2, .3, .03, "#fff0c9", true);
  const luzCaseta = luzExterior("#ffbf70", 4, 5);
  luzCaseta.position.set(0, 1.6, .8);
  caseta.add(luzCaseta);
  charcoLuz(10.6, 10, 1.8);
  const matVapor = traslucido("#ffffff", .32);
  const vaporOlla = Array.from({ length: 7 }, () => {
    const m = new T.Mesh(cubo, matVapor);
    caseta.add(m);
    return m;
  });

  // ---- Duendes que van y vienen cargando cajas ----
  const andantes: { d: ReturnType<typeof personaje>; caja: T.Object3D; ruta: T.CurvePath<T.Vector3>; vuelta?: T.CurvePath<T.Vector3>; periodo: number; fase: number; tiempo: number; objetivo: T.Vector3; guion?: boolean }[] = [];
  // La ruta espera a quien se retrasa, para que no tenga que recuperar el camino por atajos.
  const ritmoRuta = (actual: T.Vector3, objetivo: T.Vector3) => 1 - T.MathUtils.smoothstep(Math.hypot(actual.x - objetivo.x, actual.z - objetivo.z), .7, 1.4);
  let anteriorAndantes = 0;
  function duendeAndante(desde: T.Vector3, hasta: T.Vector3, traje: string, periodo: number, fase: number, paradas: T.Vector3[] = [], paradasVuelta?: T.Vector3[]) {
    const d = personaje(desde.x, desde.z, false, traje);
    d.raiz.scale.setScalar(.72);
    const caja = cajaRegalo(d.cuerpo, 0, 1.12, .42, .5, [rojo, "#345874", verde][andantes.length % 3], oro);
    function trazar(puntos: T.Vector3[]) {
      const ruta = new T.CurvePath<T.Vector3>();
      for (let i = 1; i < puntos.length; i++) ruta.add(new T.LineCurve3(puntos[i - 1], puntos[i]));
      return ruta;
    }
    const ruta = trazar([desde, ...paradas, hasta]);
    const vuelta = paradasVuelta && trazar([hasta, ...paradasVuelta, desde]);
    andantes.push({ d, caja, ruta, vuelta, periodo, fase, tiempo: fase, objetivo: d.raiz.position.clone() });
    return d;
  }
  // Desde la puerta de la casita hasta las pilas de regalos junto al trineo (sin atravesar nada).
  duendeAndante(new T.Vector3(15.1, .05, 5.25), new T.Vector3(15.8, .05, 7.6), "#2f7a5a", 10, 0);

  // Vaho de los renos
  const matVaho = traslucido("#f2f6ff", .3);
  const vahos: T.Mesh[] = [];
  const puntoVaho = new T.Vector3();
  for (let i = 0; i < renos.length * 4; i++) {
    const m = new T.Mesh(cubo, matVaho);
    m.visible = false;
    escena.add(m);
    vahos.push(m);
  }

  // ==== Aldea de Santa: cabañas, establo, torre del reloj, cercas, senderos y pinos ====
  const claros: [number, number, number][] = [];
  // Los cuatro faroles del camino quedan detrás del título: su halo es más tenue.
  const matBrilloCamino = traslucido("#ffc979", .12);
  matBrilloCamino.blending = T.AdditiveBlending;
  const matBrilloFarol = traslucido("#ffc979", .28);
  matBrilloFarol.blending = T.AdditiveBlending;
  const geoCartel = new T.PlaneGeometry(1.8, .36);
  extras.push(geoCartel);
  const humos: { x: number; y: number; z: number; puffs: ReturnType<typeof cuboHumo>[] }[] = [];
  function aMundo(g: T.Object3D, x: number, y: number, z: number) {
    g.updateWorldMatrix(true, false);
    return g.localToWorld(new T.Vector3(x, y, z));
  }
  function chimeneaConHumo(padre: T.Object3D, x: number, y: number, z: number) {
    bloque(padre, x, y, z, .45, 1, .45, "#86524a");
    bloque(padre, x, y + .55, z, .55, .12, .55, "#f4f9ff");
    const p = aMundo(padre, x, y + .6, z);
    humos.push({ x: p.x, y: p.y, z: p.z, puffs: Array.from({ length: 6 }, cuboHumo) });
  }
  function techoDosAguas(padre: T.Object3D, ancho: number, fondo: number, base: number, alto: number, pasos: number, teja: string) {
    const px = ancho / 2 / pasos, py = alto / pasos;
    for (let k = 0; k < pasos; k++) {
      for (const lado of [-1, 1]) {
        const x = lado * (ancho / 2 - (k + .5) * px), y = base + (k + .5) * py;
        bloque(padre, x, y, 0, px, py, fondo, k % 2 ? teja : "#3f2716");
        bloqueCapa(padre, x, y + py / 2 + .07, 0, px - .012, .14 + (k % 3) * .04, fondo + .1, k % 2 ? "#f4f9ff" : "#eaf2fb");
      }
      for (const z of [fondo / 2 - .12, -fondo / 2 + .12]) {
        bloque(padre, 0, base + (k + .5) * py, z, 2 * (ancho / 2 - (k + 1) * px) + .02, py, .12, "#6b4530");
      }
    }
    bloque(padre, 0, base + alto + .1, 0, .45, .22, fondo + .15, "#f4f9ff");
  }
  function sendero(x0: number, z0: number, x1: number, z1: number) {
    const pasos = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.05));
    for (let k = 0; k <= pasos; k++) {
      const t = k / pasos, x = x0 + (x1 - x0) * t + Math.sin(k * 1.7) * .12, z = z0 + (z1 - z0) * t;
      if (claros.some(([cx, cz, radio]) => radio === 1.4 && Math.hypot(x - cx, z - cz) < .65)) continue;
      losa(x, z, nLosa++);
      claros.push([x, z, 1.4]);
    }
  }
  const cercas = grupo(fuera, 0, 0, 0);
  function cerca(x0: number, z0: number, x1: number, z1: number) {
    const largo = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(largo / 1.1)), ang = Math.atan2(x1 - x0, z1 - z0);
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      bloque(cercas, x, .35, z, .14, .7, .14, "#6b4530");
      bloque(cercas, x, .74, z, .19, .08, .19, "#f4f9ff");
    }
    for (let k = 0; k <= Math.ceil(largo / .25); k++) {
      const t = k / Math.ceil(largo / .25);
      navegacion.circulo(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, .14);
    }
    for (const y of [.3, .58]) bloque(cercas, (x0 + x1) / 2, y, (z0 + z1) / 2, .07, .09, largo, "#7a5035").rotation.y = ang;
    bloque(cercas, (x0 + x1) / 2, .65, (z0 + z1) / 2, .1, .04, largo, "#f4f9ff").rotation.y = ang;
    claros.push([(x0 + x1) / 2, (z0 + z1) / 2, largo / 2 + .8]);
  }

  // Cabañas de duendes: orientadas hacia la cámara principal, con ventanas encendidas
  const edificiosFijos: T.Object3D[] = [];
  function cabana(x: number, z: number, pared: string, escala: number) {
    const g = grupo(fuera, x, 0, z);
    edificiosFijos.push(g);
    g.rotation.y = Math.atan2(7 - x, 36 - z);
    g.scale.setScalar(escala);
    huella(g, 0, .03, 3.28, 2.75);
    bloque(g, 0, 1.1, 0, 3.2, 2.2, 2.6, pared);
    for (let i = 0; i < 5; i++) bloque(g, 0, .22 + i * .44, 1.31, 3.22, .04, .02, "#4a2e1b");
    techoDosAguas(g, 3.8, 3.2, 2.2, 1.6, 6, "#4a2e1b");
    bloque(g, -.7, .6, 1.32, .7, 1.2, .06, "#3a2216");
    bloque(g, -.45, .62, 1.36, .06, .06, .04, oro);
    bloque(g, .75, 1.25, 1.32, .7, .6, .05, "#ffd77a", true);
    bloque(g, .75, 1.25, 1.35, .75, .05, .03, "#4a2e1b");
    bloque(g, .75, 1.25, 1.354, .05, .65, .03, "#4a2e1b");
    bloque(g, 1.62, 1.25, 0, .05, .6, .7, "#ffd77a", true);
    bloque(g, .75, .9, 1.42, .8, .1, .18, "#f4f9ff");
    chimeneaConHumo(g, -.9, 3.3, -.5);
    const luz = aMundo(g, .4, 0, 2.4);
    charcoLuz(luz.x, luz.z, 2.4 * escala);
    claros.push([x, z, 3.4 * escala]);
    return aMundo(g, -.7, 0, 2);
  }
  const puertaA = cabana(-15, -4, "#8a5a3c", 1);
  // B y D se retiran hacia el fondo para dejar sitio a la estación del Expreso Polar.
  const puertaB = cabana(-16.5, -12.5, "#7a4b33", .95);
  const puertaD = cabana(-12.5, -20, "#93603f", 1.1);
  cabana(21.2, -8.1, "#7a4b33", 1);

  // ==== Estación del Expreso Polar (izquierda, entre la torre del reloj y la cabaña A) ====
  // La vía cruza en diagonal desde el lateral izquierdo hasta el bosque del fondo.
  const dirVia = new T.Vector3(.258, 0, -.966).normalize();
  const normalVia = new T.Vector3(-dirVia.z, 0, dirVia.x); // hacia la cámara
  const centroVia = new T.Vector3(-23.5, 0, -7.5);
  const anguloVia = Math.atan2(dirVia.x, dirVia.z);
  const VIA_DESDE = -50, VIA_HASTA = 92;
  const via = grupo(fuera, centroVia.x, 0, centroVia.z);
  via.rotation.y = anguloVia;
  barrera(via, 0, VIA_DESDE, 2.85, VIA_HASTA - VIA_DESDE);
  {
    const largo = VIA_HASTA - VIA_DESDE, medio = (VIA_HASTA + VIA_DESDE) / 2;
    bloque(via, 0, .01, medio, 2, .06, largo, "#9a97a0");
    for (let u = VIA_DESDE; u < VIA_HASTA; u += .9) bloque(via, 0, .07, u, 1.7, .1, .34, "#5a3a26");
    for (const lado of [-1, 1]) {
      bloque(via, lado * .55, .17, medio, .1, .12, largo, "#8d939c");
      bloque(via, lado * .55, .235, medio, .12, .02, largo, "#c3c9d1");
      for (let u = VIA_DESDE; u < VIA_HASTA; u += 2.6) {
        bloque(via, lado * (1.15 + Math.sin(u) * .08), .06, u + .6, .45, .14 + Math.abs(Math.sin(u * 1.7)) * .08, 2.4, "#f4f9ff");
      }
    }
    for (let u = VIA_DESDE; u < VIA_HASTA; u += 3) {
      const p = centroVia.clone().addScaledVector(dirVia, u);
      claros.push([p.x, p.z, 2.6]);
    }
  }

  // Andén al otro lado de la vía: así el tren pasa por delante y no queda tapado.
  const estacion = grupo(fuera, 0, 0, 0);
  estacion.position.copy(centroVia).addScaledVector(normalVia, -2.4);
  estacion.rotation.y = anguloVia + Math.PI;
  estacion.userData.toque = "tren";
  via.userData.toque = "tren";
  // En coordenadas locales la vía queda en x = +2.4 (frente del andén) y z = -u: el extremo con z positiva es el visible junto a la torre.
  const aceroPostal = "#293c4a", cantoPostal = "#647785", latonPostal = "#deb470";
  const vidrioPostal = traslucido("#9fdef5", .23);
  function panelVidrio(padre: T.Object3D, x: number, y: number, z: number, ancho: number, alto: number, largo: number) {
    const panel = new T.Mesh(cubo, vidrioPostal);
    panel.scale.set(ancho, alto, largo);
    panel.position.set(x, y, z);
    padre.add(panel);
    return panel;
  }
  const pisoPostal = 3.94, nogalPostal = "#70412e";
  const centroNave = -4.8, broncePostal = "#47332c";
  const ANDEN_Z0 = -6, ANDEN_Z1 = 7.5;
  {
    const inicioNave = -17.25, largo = ANDEN_Z1 - inicioNave, medio = (inicioNave + ANDEN_Z1) / 2;
    for (let z = ANDEN_Z0 - .6; z < ANDEN_Z1 + .6; z += .5) huella(estacion, 0, z + .25, 3.05, .5, "anden");
    for (const x of [-1.2, 1.2]) for (const z of [6.6, 2, -2.6]) huella(estacion, x, z, .3, .3);
    bloque(estacion, 0, .28, medio, 3, .5, largo, "#8a5638");
    for (let z = inicioNave + .4; z < ANDEN_Z1; z += .8) bloqueCapa(estacion, 0, .535, z, 3.02, .02, .05, "#6b3f2a");
    bloque(estacion, 1.46, .545, medio, .08, .03, largo, oro);
    bloque(estacion, -1.42, .57, medio, .16, .07, largo, "#f4f9ff");
    for (const z of [inicioNave - .3, ANDEN_Z1 + .3]) bloque(estacion, 0, .12, z, 2.6, .24, .6, "#7a4b33");
    // Tres cuerpos sobre la misma plataforma: cuatro vanos centrales y tres por ala.
    const modulo = 2.4, largoNave = 10 * modulo, semiArco = 2 * modulo;
    const marfil = "#e2cba4", piedra = "#bc9f79", filete = "#efcd88";
    // Las molduras siguen el plano YZ de la fachada y se agrupan con la fábrica fija.
    function moldura(x: number, y: number, z: number, radio: number, alto: number,
      fondo: number, espesor: number, color: string, pasos = 10) {
      for (let i = 0; i < pasos; i++) {
        const a = i * Math.PI / pasos, b = (i + 1) * Math.PI / pasos;
        const y0 = alto * Math.sin(a), y1 = alto * Math.sin(b);
        const z0 = radio * Math.cos(a), z1 = radio * Math.cos(b);
        bloque(estacion, x, y + (y0 + y1) / 2, z + (z0 + z1) / 2,
          fondo, espesor, Math.hypot(y1 - y0, z1 - z0) + espesor * .14, color)
          .rotation.x = Math.atan2(y1 - y0, z0 - z1);
      }
    }
    bloque(estacion, 0, 3.74, centroNave, 3.26, .24, largoNave + .3, broncePostal);
    bloque(estacion, 0, pisoPostal - .04, centroNave, 3.04, .08, largoNave, nogalPostal);
    bloque(estacion, -5.41, 3.57, centroNave, .16, 6.08, largoNave, nogalPostal);
    for (const [y, ancho, alto, color] of [[3.65, .25, .14, piedra], [3.79, .34, .13, marfil],
      [3.9, .38, .055, latonPostal], [6.48, .29, .15, marfil], [6.6, .34, .078, filete]] as const) {
      if (y < 6) bloque(estacion, 1.56, y, centroNave, ancho, alto, largoNave + .08, color);
      else for (const lado of [-1, 1]) {
        bloque(estacion, 1.56, y, centroNave + lado * 8.4, ancho, alto, 7.2, color);
      }
    }
    // Galería postal retranqueada, con una línea de visión abierta desde el andén.
    bloque(estacion, -3.4, 4.24, centroNave, 4, .24, largoNave, nogalPostal);
    bloque(estacion, -1.47, 4.83, centroNave, .07, .07, largoNave, latonPostal);
    for (let i = 0; i <= 10; i++) {
      const z = centroNave + (5 - i) * modulo;
      bloque(estacion, -1.47, 4.58, z, .055, .44, .055, broncePostal);
      bloque(estacion, -2.17, 3.46, z, .22, 6.15, .22, marfil);
      if (i < 10) moldura(-2.17, 5.67, z - modulo / 2, modulo / 2, .94, .23, .14, piedra);
    }
    for (const lado of [-1, 1]) {
      const z = centroNave + lado * 8.4;
      bloque(estacion, -3.62, 6.56, z, 3.68, .16, 7.2, nogalPostal);
      bloque(estacion, -3.62, 6.69, z, 3.72, .1, 7.2, nevado);
      panelVidrio(estacion, -3.45, 5.41, centroNave + lado * 12, 3.88, 2.09, .035);
    }
    // Dos cuerpos sucesivamente más bajos prolongan la nave paralelos al tren.
    for (let i = 0; i < 2; i++) {
      const z = centroNave - 14 - 4 * i, techo = 6.36 - i * .55, x = -.9 - i * .55;
      bloque(estacion, x, .34, z, 4.5, .6, 4, piedra);
      bloque(estacion, x, 3.72, z, 4.48, .19, 4, nogalPostal);
      bloque(estacion, x, techo, z, 4.65, .2, 4, broncePostal);
      bloque(estacion, x, techo + .16, z, 4.72, .11, 4, nevado);
      panelVidrio(estacion, x + 2.12, (techo + .65) / 2, z, .04, techo - .65, 3.94);
      panelVidrio(estacion, x, (techo + .65) / 2, z - 1.96, 4.2, techo - .65, .04);
      for (const dz of [-1.87, 0, 1.87]) for (const dx of [-2.05, 2.05]) {
        bloque(estacion, x + dx, techo / 2, z + dz, .18, techo, .18, marfil);
      }
    }
    // Globos opalinos compartidos, sin luces puntuales por vano.
    const globos = new T.InstancedMesh(geoEsfera, materialDe("#ffe4a4", true), 25);
    estacion.add(globos);
    mallasInstanciadas.push(globos);
    const formaGlobo = new T.Matrix4();
    for (let i = 0; i <= 10; i++) {
      const z = centroNave + (5 - i) * modulo;
      const principal = i === 3 || i === 7;
      const ancho = principal ? .31 : .21;
      // Fustes con basa, capitel y estría iluminada; el borde no invade la vía.
      bloque(estacion, 1.18, 1.95, z, .29, 2.8, ancho, marfil);
      bloque(estacion, 1.19, .8, z, .4, .52, ancho + .15, piedra);
      bloque(estacion, 1.19, 2.65, z, .42, .19, ancho + .16, marfil);
      for (const y of [1.08, 2.51, 2.78]) bloque(estacion, 1.21, y, z, .39, .062, ancho + .12, broncePostal);
      bloque(estacion, 1.34, 1.78, z, .036, 1.31, .058, "#ffd77a", true);
      bloque(estacion, 1.43, 5.19, z, principal ? .5 : .23, 2.61, ancho, marfil);
      bloque(estacion, principal ? 1.7 : 1.57, 5.21, z, .038, 2.23, .07, latonPostal);
      for (const y of [4.08, 5.65, 6.35]) bloque(estacion, 1.45, y, z, principal ? .6 : .32, .115, ancho + .12, piedra);
      bloque(estacion, -1.2, 2.05, z, .22, 3.04, .22, broncePostal);
      if (i === 10) continue;
      const eje = z - modulo / 2;
      moldura(1.18, 2.74, eje, 1.19, .79, .28, .2, marfil);
      moldura(1.357, 2.74, eje, 1.12, .67, .06, .055, broncePostal);
      bloque(estacion, 1.35, 3.48, eje, .14, .28, .21, latonPostal);
      bloque(estacion, -.06, 3.586, eje, 2.53, .055, 2.34, nogalPostal);
      bloque(estacion, -5.292, 5.36, eje, .056, 2.16, 2.24, i % 2 ? "#f6ab60" : "#ffbf75", true);
      bloque(estacion, -5.292, 1.95, eje, .057, 2.6, 2.18, "#83533e");
      // El primer vano queda libre para la entrada diagonal del puente.
      if (i !== 0) {
        moldura(1.49, 5.62, eje, 1.12, .79, .11, .105, broncePostal);
        moldura(1.56, 5.62, eje, 1.05, .71, .046, .043, filete);
        bloque(estacion, 1.54, 6.32, eje, .14, .19, .15, latonPostal);
      }
      if (i % 2 === 0) {
        const x = -3.3 - (i % 4) * .38;
        bloque(estacion, x, 6.19, eje, .045, .63, .045, broncePostal);
        globos.setMatrixAt(20 + i / 2, formaGlobo.makeScale(.57, .57, .57).setPosition(x, 5.81, eje));
      }
      for (let planta = 0; planta < 2; planta++) {
        const y = planta ? 5.94 : 2.81;
        const colgar = planta ? eje + .48 : eje;
        bloque(estacion, .33, y + .48, colgar, .04, .63, .04, broncePostal);
        bloque(estacion, .33, y + .19, colgar, .23, .1, .23, broncePostal);
        globos.setMatrixAt(i * 2 + planta, formaGlobo.makeScale(.64, .64, .64).setPosition(.33, y, colgar));
      }
    }
    panelVidrio(estacion, 1.96, 6.725, centroNave, .031, .39, 9.55);
    panelVidrio(estacion, 1.386, 5.32, -6, .032, 2.42, 21.55);
    bloque(estacion, 1.43, 4.05, -6, .18, .28, 21.6, nogalPostal);
    bloque(estacion, 1.46, 4.23, -6, .21, .054, 21.61, latonPostal);
    // Marquesina suspendida sobre el andén. Termina antes de la boca del puente.
    panelVidrio(estacion, 2.06, 3.51, -6, 1.37, .047, 21.55);
    bloque(estacion, 2.76, 3.51, -6, .092, .13, 21.6, broncePostal);
    bloque(estacion, 2.77, 3.428, -6, .067, .046, 21.57, "#ffd77a", true);
    for (let i = 0; i < 10; i++) {
      const z = 4.8 - i * modulo;
      bloque(estacion, 2.06, 3.5, z, 1.44, .09, .071, broncePostal);
      bloque(estacion, 2.12, 3.98, z, 1.54, .045, .045, latonPostal).rotation.z = -.65;
    }

    // Alas de dos aguas. Las dos crujías interiores suben respecto al pabellón extremo.
    for (const lado of [-1, 1]) {
      const borde = centroNave + lado * 12;
      panelVidrio(estacion, 0, 5.25, borde, 2.83, 2.56, .036);
      bloque(estacion, 0, 4.05, borde, 2.94, .3, .12, nogalPostal);
      bloque(estacion, 0, 5.29, borde, .1, 2.71, .13, broncePostal);
      for (let nivel = 0; nivel < 2; nivel++) {
        const largo = nivel ? 2.67 : 4.8;
        const eje = centroNave + lado * (nivel ? 10.94 : 7.2);
        const alero = nivel ? 6.71 : 7.02;
        const subida = nivel ? .96 : 1.46;
        const inclinacion = Math.atan2(subida, 1.94);
        bloque(estacion, 0, (6.46 + alero) / 2, eje, 3.33, alero - 6.45, largo, piedra);
        bloque(estacion, 0, alero - .06, eje, 3.85, .16, largo + .035, broncePostal);
        bloque(estacion, 0, alero + .045, eje, 3.92, .075, largo + .055, latonPostal);
        for (const vertiente of [-1, 1]) {
          const giro = -vertiente * inclinacion, ancho = Math.hypot(1.94, subida);
          bloque(estacion, vertiente * .97, alero + subida / 2, eje, ancho, .17, largo, broncePostal).rotation.z = giro;
          bloque(estacion, vertiente * .99, alero + subida / 2 + .146, eje, ancho + .054, .134, largo + .044, nevado).rotation.z = giro;
        }
        // Hastial retranqueado bajo la nieve, cerrado en ambos extremos.
        for (let k = 0; k < 7; k++) {
          bloque(estacion, 0, alero + subida * (k + .5) / 7, eje, 3.72 * (1 - (k + .5) / 7),
            subida / 7 + .015, largo - .13, nogalPostal);
        }
        bloque(estacion, 0, alero + subida + .14, eje, .18, .13, largo + .065, nevado);
      }
    }
    // Gran luneta orientada hacia la aldea. La bóveda corre perpendicular a las vías.
    const arranque = 6.92, flecha = 3.35, facetas = 18;
    const luneta = new T.CircleGeometry(1, facetas, 0, Math.PI);
    extras.push(luneta);
    const cristalArco = new T.Mesh(luneta, vidrioPostal);
    cristalArco.rotation.y = Math.PI / 2;
    cristalArco.scale.set(semiArco, flecha, 1);
    cristalArco.position.set(1.96, arranque, centroNave);
    estacion.add(cristalArco);
    // El contraluz ámbar se enfría hacia la parte alta de la bóveda.
    const paño = document.createElement("canvas");
    paño.width = 512;
    paño.height = 256;
    const cristal = paño.getContext("2d");
    if (cristal) {
      const reflejo = cristal.createLinearGradient(0, 0, 0, paño.height / 2);
      reflejo.addColorStop(0, "#17364b");
      reflejo.addColorStop(.48, "#34616b");
      reflejo.addColorStop(.78, "#be8759");
      reflejo.addColorStop(1, "#ffdc91");
      cristal.fillStyle = reflejo;
      cristal.fillRect(0, 0, 512, 256);
    }
    const tinteArco = texturaPixel(paño);
    const fondoTintado = new T.MeshBasicMaterial({ map: tinteArco });
    extras.push(tinteArco, fondoTintado);
    const fondoArco = new T.Mesh(luneta, fondoTintado);
    fondoArco.rotation.y = Math.PI / 2;
    fondoArco.scale.set(semiArco, flecha, 1);
    fondoArco.position.set(-5.42, arranque, centroNave);
    estacion.add(fondoArco);
    moldura(2.073, arranque, centroNave, 2.74, 1.96, .06, .058, latonPostal, facetas);
    for (let i = 0; i < facetas; i++) {
      const a = Math.PI * i / facetas, b = Math.PI * (i + 1) / facetas;
      const dy = flecha * (Math.sin(b) - Math.sin(a)), dz = semiArco * (Math.cos(a) - Math.cos(b));
      const y = arranque + flecha * Math.sin(a) + dy / 2, z = centroNave + semiArco * Math.cos(a) - dz / 2;
      panelVidrio(estacion, -1.64, y, z, 7.56, .056, Math.hypot(dy, dz) - .012).rotation.x = Math.atan2(dy, dz);
      if (i % 2 === 1) {
        const alto = flecha * Math.sin(a), fondo = semiArco * Math.cos(a);
        bloque(estacion, 2.005, arranque + alto / 2, centroNave + fondo / 2, .073, .069, Math.hypot(alto, fondo), latonPostal)
          .rotation.x = -Math.atan2(alto, fondo);
      }
    }
    for (const x of [-5.34, -3.54, -1.66, -.42, .82, 2.12]) moldura(x, arranque, centroNave, semiArco, flecha, .14, .18, broncePostal, facetas);
    moldura(2.22, arranque, centroNave, semiArco, flecha, .097, .126, latonPostal, facetas);
    moldura(2.16, arranque, centroNave, 4.56, 3.1, .085, .075, filete, facetas);
    for (const lado of [-1, 1]) {
      const z = centroNave + lado * semiArco;
      bloque(estacion, 1.66, 5.38, z, .56, 2.88, .36, marfil);
      bloque(estacion, 1.97, 5.34, z, .06, 2.45, .1, latonPostal);
      bloque(estacion, 1.81, 6.78, z, .82, .28, .64, piedra);
    }
    // Banco de espera y casilleros de correspondencia.
    bloque(estacion, -.36, 4.31, -2.5, .66, .16, 1.44, "#27625c");
    bloque(estacion, -.67, 4.58, -2.5, .11, .75, 1.44, "#27625c");
    for (const z of [-3, -2]) bloque(estacion, -.37, 4.04, z, .5, .35, .09, aceroPostal);
    for (const z of [-.57, 1.81, -4.09, -8.58]) {
      const fondo = z < -4;
      const x = fondo ? -2.48 : .8, dy = fondo ? .42 : 0;
      bloque(estacion, x, 4.63 + dy, z, .64, .11, 1.75, nogalPostal);
      bloque(estacion, x + .33, 4.62 + dy, z, .036, .046, 1.68, "#ffd77a", true);
      for (const lado of [-1, 1]) bloque(estacion, x, 4.22 + dy, z + lado * .72, .49, .7, .09, aceroPostal);
    }
    for (let i = 0; i < 5; i++) {
      bloque(estacion, .82, 4.71 + i * .036, -1.12, .32, .033, .38, i % 2 ? crema : "#cba273");
      bloque(estacion, -1.12, 4.39 + i * .32, -.6, .27, .06, 1.7, nogalPostal);
    }
    bloque(estacion, 1.04, 4.97, 1.22, .09, .62, .68, aceroPostal);
    for (let i = 0; i < 4; i++) {
      bloque(estacion, 1.096, 5.16 - i * .12, 1.22, .032, .055, .48 - i * .061, i === 2 ? "#ffd77a" : "#88ddd1", true);
    }
    const perfilFronton = new T.Shape();
    perfilFronton.moveTo(-2.67, 0);
    perfilFronton.lineTo(0, 1.91);
    perfilFronton.lineTo(2.67, 0);
    perfilFronton.closePath();
    const talla = new T.ExtrudeGeometry(perfilFronton, { depth: .32, bevelEnabled: false });
    extras.push(talla);
    const fronton = new T.Mesh(talla, materialDe(nogalPostal));
    fronton.position.set(2.41, 9.76, centroNave);
    fronton.rotation.y = Math.PI / 2;
    estacion.add(fronton);
    bloque(estacion, 2.5, 9.75, centroNave, .59, .18, 5.53, marfil);
    bloque(estacion, 2.55, 9.61, centroNave, .49, .093, 5.31, latonPostal);
    for (const lado of [-1, 1]) {
      const z = centroNave + lado * 1.36;
      bloque(estacion, 2.62, 10.73, z, .53, .21, 3.46, latonPostal).rotation.x = lado * .62;
      bloque(estacion, 2.6, 10.92, z, .58, .15, 3.48, nevado).rotation.x = lado * .62;
    }
    bloque(estacion, 2.58, 11.94, centroNave, .17, .54, .17, broncePostal);
    bloque(estacion, 2.58, 12.21, centroNave, .26, .26, .26, filete).rotation.x = Math.PI / 4;
  }
  // Estrella Polar facetada, tallada sobre el tímpano oscuro.
  const emblema = grupo(estacion, 2.77, 10.43, centroNave);
  emblema.rotation.y = Math.PI / 2;
  const puntas: T.Vector3[] = [];
  for (let i = 0; i < 16; i++) {
    const angulo = i * Math.PI / 8;
    const radio = i % 2 ? .24 : i % 4 ? .48 : .83;
    puntas.push(new T.Vector3(-Math.sin(angulo) * radio, Math.cos(angulo) * radio, .035));
  }
  const facetas: number[] = [];
  for (let i = 0; i < puntas.length; i++) {
    facetas.push(0, 0, .28, ...puntas[i].toArray(), ...puntas[(i + 1) % puntas.length].toArray());
  }
  const relieve = new T.BufferGeometry();
  relieve.setAttribute("position", new T.Float32BufferAttribute(facetas, 3));
  relieve.computeVertexNormals();
  extras.push(relieve);
  emblema.add(new T.Mesh(relieve, materialDe("#efc373")));
  // Puestos interiores independientes de los agentes que circulan por la nieve.
  function duendePostal(padre: T.Object3D, x: number, y: number, z: number, color: string) {
    const d = personaje(0, 0, false, color);
    padre.add(d.raiz);
    d.raiz.position.set(x, y, z);
    d.raiz.scale.setScalar(.77);
    bloque(d.cuerpo, -.24, 1.29, .3, .2, .15, .04, crema);
    bloque(d.cuerpo, -.24, 1.29, .33, .07, .07, .03, rojo).rotation.z = Math.PI / 4;
    return d;
  }
  const clasificadorPostal = duendePostal(estacion, .09, pisoPostal, -.53, "#136259");
  const supervisor = duendePostal(estacion, .13, pisoPostal, 1.94, "#773249");
  clasificadorPostal.raiz.rotation.y = supervisor.raiz.rotation.y = Math.PI / 2;
  const sobrePostal = grupo(clasificadorPostal.mano, 0, -.09, .02);
  bloque(sobrePostal, 0, 0, 0, .42, .28, .036, crema);
  bloque(sobrePostal, 0, 0, 0, .091, .091, .063, rojo).rotation.z = Math.PI / 4;
  const listaPostal = grupo(supervisor.brazos[0], 0, -.67, .13);
  bloque(listaPostal, 0, 0, 0, .35, .44, .05, nogalPostal);
  bloque(listaPostal, 0, 0, .033, .28, .36, .026, crema);

  const sellador = duendePostal(estacion, -3.14, 4.36, -4.09, "#98502c");
  const coordinadora = duendePostal(estacion, .47, pisoPostal, -6.18, "#365698");
  const expedidor = duendePostal(estacion, -3.17, 4.36, -8.58, "#38643b");
  sellador.raiz.rotation.y = expedidor.raiz.rotation.y = Math.PI / 2;
  coordinadora.raiz.rotation.y = 1.23;
  const selloEnvio = grupo(sellador.mano, 0, -.07, .03);
  bloque(selloEnvio, 0, 0, 0, .12, .15, .15, nogalPostal);
  bloque(selloEnvio, 0, 0, -.105, .21, .19, .08, latonPostal);
  bloque(estacion, -2.49, 5.29, -4.44, .46, .37, .42, "#cc9352");
  bloque(estacion, -2.49, 5.5, -4.44, .28, .08, .25, rojo);
  bloque(estacion, -2.49, 5.59, -4.44, .37, .1, .32, "#eac891");
  const banderaSalida = grupo(coordinadora.mano, 0, -.22, 0);
  bloque(banderaSalida, 0, 0, 0, .06, .59, .06, nogalPostal);
  bloque(banderaSalida, 0, -.27, 0, .36, .32, .09, "#89d6a0", true);
  const paqueteEnvio = cajaRegalo(expedidor.cuerpo, 0, 1.3, .72, .46, "#b04739", latonPostal);
  // Estantes de expedición en el extremo nuevo.
  for (const z of [-12, -14.4]) {
    bloque(estacion, -.67, 5.05, z, .21, 2.18, 2.1, nogalPostal);
    for (let fila = 0; fila < 3; fila++) {
      bloque(estacion, -.39, 4.18 + fila * .63, z, .62, .085, 2.12, latonPostal);
      for (let col = 0; col < 3; col++) {
        bloque(estacion, -.32, 4.43 + fila * .63, z + (col - 1) * .63, .45, .4, .54, (col + fila) % 2 ? "#38625a" : "#b95746");
        bloque(estacion, -.083, 4.47 + fila * .63, z + (col - 1) * .63, .036, .12, .26, crema);
      }
    }
  }
  // Cada empleado alterna su tarea con comprobaciones y gestos hacia el andén.
  const equipoPostal = [clasificadorPostal, supervisor, sellador, coordinadora, expedidor].map((d, i) => ({
    d, turno: rutina([["trabajo", 7, 2.5, 5.3], ["mirar", 2, 1.4, 3], ["avisar", 2, 1.5, 2.6], ["pausa", 1, 1.3, 2.2]]),
    ritmo: 2.15 + i * .31, fase: i * 1.73,
  }));
  const cargadores = [-1.76, -9.03].map((z, i) => {
    const d = duendePostal(estacion, .43, .55, z, i ? "#985139" : "#275970");
    d.raiz.rotation.y = Math.PI / 2;
    const bulto = cajaRegalo(d.cuerpo, 0, 1.16, .71, .58, i ? "#a73839" : "#35796a", crema);
    return { d, bulto, turno: rutina([["cargar", 6, 2.4, 4.4], ["buscar", 3, 1.7, 3], ["saludar", 1, 1.6, 2.1]]) };
  });
  let cargaAnden = 0;
  function trabajoPostal(a: number, dt: number) {
    for (const { d, turno, ritmo, fase } of equipoPostal) {
      turno.avanzar(dt);
      const tarea = turno.gesto("trabajo"), mirar = turno.gesto("mirar"), avisar = turno.gesto("avisar");
      const mover = Math.sin(a * ritmo + fase), pulso = Math.sin(a * ritmo * 2 + fase);
      d.cuerpo.rotation.y = .26 * mover * tarea + .53 * mirar;
      d.cabeza.rotation.set(.23 * tarea - .1 * avisar, -.39 * mirar + .15 * mover, .08 * pulso * avisar);
      d.brazos[0].rotation.set(-.91 - .42 * tarea, 0, .22);
      d.brazos[1].rotation.set(-1.1 - 1.56 * avisar, 0, -.18 + avisar * (.58 + .19 * pulso));
      if (d === clasificadorPostal) {
        d.brazos[1].rotation.x -= (.41 + .44 * pulso) * tarea;
        d.brazos[1].rotation.z += .44 * mover * tarea;
        sobrePostal.rotation.x = 1.3 + .36 * pulso;
      } else if (d === supervisor) {
        d.cabeza.rotation.y += .4 * tarea;
        d.brazos[0].rotation.x -= .36 * mirar;
        d.brazos[1].rotation.x -= (.62 + .12 * pulso) * tarea;
      } else if (d === sellador) {
        d.brazos[1].rotation.x -= (.87 + .29 * pulso) * tarea;
      } else if (d === coordinadora) {
        d.brazos[1].rotation.x -= (1.25 + .32 * mover) * tarea;
        d.brazos[1].rotation.z += .54 * tarea * mover;
      } else {
        paqueteEnvio.position.y = 1.21 + .19 * tarea * (1 + mover);
        d.brazos[1].rotation.x = d.brazos[0].rotation.x = -1.27 - .26 * tarea * mover;
      }
    }
    for (const { d, bulto, turno } of cargadores) {
      turno.avanzar(dt);
      const dar = cargaAnden * turno.gesto("cargar");
      const recoger = turno.gesto("buscar"), saludo = turno.gesto("saludar");
      // Con la caja extendida, el borde permanece dentro del ancho del andén.
      d.raiz.position.x = .43 + .22 * dar;
      d.cuerpo.rotation.y = -1.38 * recoger;
      d.cabeza.rotation.x = .33 * recoger - .14 * saludo;
      d.brazos[0].rotation.x = -1.18 - .47 * dar;
      d.brazos[1].rotation.x = -1.18 - .47 * dar - 1.39 * saludo;
      bulto.position.set(0, 1.15 + .33 * dar, .68 + .09 * dar);
    }
  }
  // Panel del lado de la aldea, visible incluso con el expreso detenido.
  const salidas = document.createElement("canvas");
  salidas.width = 512;
  salidas.height = 160;
  const texSalidas = texturaPixel(salidas);
  texSalidas.colorSpace = T.SRGBColorSpace;
  const matSalidas = new T.MeshBasicMaterial({ map: texSalidas });
  const panelSalidas = new T.Mesh(new T.PlaneGeometry(2.52, .79), matSalidas);
  extras.push(texSalidas, matSalidas, panelSalidas.geometry);
  panelSalidas.position.set(4.44, 3.23, 3.47);
  panelSalidas.rotation.y = Math.PI / 2;
  estacion.add(panelSalidas);
  bloque(estacion, 4.36, 3.23, 3.47, .13, .87, 3.21, aceroPostal);
  for (const z of [1.94, 5]) {
    bloque(estacion, 4.36, 1.42, z, .12, 2.84, .12, aceroPostal);
    bloque(estacion, 4.36, 2.62, z, .16, .07, .16, latonPostal);
  }
  // La guía desemboca en el vestíbulo del jefe de estación, a este lado de la vía.
  bloque(estacion, 4.68, .052, 4.44, 1.56, .1, 6.12, aceroPostal);
  for (let fila = 0; fila < 12; fila++) {
    const z = 1.64 + fila * .51;
    bloque(estacion, 4.68, .121, z, 1.52, .05, .49, fila % 2 ? "#84909a" : "#959ca3");
    if (fila % 2) bloque(estacion, 3.99, .16, z, .065, .03, .33, "#fff1c2", true);
  }
  let idiomaPanel = locale, trenPanel = -1, fasePanel = "";
  function pintarSalidas() {
    const ctx = salidas.getContext("2d");
    if (!ctx) return;
    const en = idiomaPanel === "en-US";
    const servicios = en ? ["Polar Express", "Gifts", "Candy"] : ["Expreso Polar", "Regalos", "Caramelo"];
    const estado = fasePanel === "entra" ? (en ? "Arriving" : "Llegando")
      : fasePanel === "espera" ? (en ? "Boarding" : "Embarque")
      : fasePanel === "sale" ? (en ? "Departing" : "Salida") : (en ? "Next" : "Próximo");
    ctx.fillStyle = "#101e2b"; ctx.fillRect(0, 0, 512, 160);
    ctx.fillStyle = "#ffd58a"; ctx.font = "bold 35px sans-serif"; ctx.textAlign = "left";
    ctx.fillText(en ? "DEPARTURES" : "SALIDAS", 18, 48);
    ctx.textAlign = "right"; ctx.fillText(en ? "TRACK 1" : "VÍA 1", 494, 48);
    ctx.fillRect(18, 69, 476, 3);
    ctx.fillStyle = "#fff6db"; ctx.textAlign = "left"; ctx.font = "bold 38px sans-serif";
    ctx.fillText(servicios[Math.max(0, trenPanel)], 18, 129, 265);
    ctx.fillStyle = "#93e3cc"; ctx.textAlign = "right"; ctx.font = "32px sans-serif";
    ctx.fillText(estado, 494, 128, 188);
    texSalidas.needsUpdate = true;
  }
  rotular(texSalidas, idioma => { idiomaPanel = idioma; pintarSalidas(); });
  const luzEstacion = luzExterior("#ffc979", 7, 10);
  // Los dos faroles comparten el foco del andén, desplazado hacia el personal.
  luzEstacion.position.set(1.12, 2.85, 2.65);
  for (const z of [-.65, 5.54]) {
    bloque(estacion, 1.16, 1.43, z, .13, 1.8, .13, aceroPostal);
    bloque(estacion, 1.16, 2.62, z, .21, .59, .21, "#ffd77a", true);
    for (const y of [2.31, 2.94]) bloque(estacion, 1.16, y, z, .28, .075, .28, latonPostal);
    bloque(estacion, 1.16, 3.03, z, .31, .1, .31, aceroPostal);
  }
  // Señal de salida en el extremo descubierto, dentro del borde del andén.
  bloque(estacion, 1.08, 1.69, -4.45, .12, 2.3, .12, bronce);
  bloque(estacion, 1.08, 2.78, -4.45, .32, .85, .46, "#202835");
  for (const y of [2.6, 2.96]) {
    bloque(estacion, 1.25, y, -4.45, .05, .24, .24, "#475153");
    bloque(estacion, 1.32, y + .14, -4.45, .21, .04, .32, bronce);
  }
  const ambar = materialDe("#ffbc53", true), verdeVia = materialDe("#63e5a1", true);
  const senalSalida = bloqueMovil(estacion, 1.29, 2.96, -4.45, .04, .19, .19, "#ffbc53", true);

  // Carros situados enteramente dentro del borde dorado del andén.
  for (const zCarro of [3.6, 1.2, -6, -10.8, -15.6]) {
    const carro = grupo(estacion, 0, 0, zCarro);
    bloque(carro, .79, .89, 0, .79, .13, 1.65, nogalPostal);
    for (const lado of [-1, 1]) {
      bloque(carro, .79 + lado * .375, 1.05, 0, .044, .048, 1.59, latonPostal);
      bloque(carro, .79 + lado * .375, .99, -.77, .046, .2, .05, latonPostal);
    }
    bloque(carro, 1.19, .89, 0, .03, .05, 1.65, oro);
    for (const x of [.49, 1.09]) {
      bloque(carro, x, 1.2, .76, .065, .64, .065, latonPostal);
      for (const z of [-.55, .55]) {
        bloque(carro, x, .7, z, .1, .3, .3, bronce);
        bloque(carro, x, .7, z, .13, .12, .12, oro);
      }
    }
    bloque(carro, .79, 1.51, .76, .68, .08, .08, nogalPostal);
    for (const x of [.46, 1.12]) bloque(carro, x, 1.51, .76, .093, .112, .112, latonPostal);
    for (const [z, tela] of [[-.39, "#dfba83"], [.34, "#efd6a5"]] as const) {
      bloque(carro, .79, 1.23, z, .61, .56, .62, tela);
      bloque(carro, .79, 1.56, z, .43, .14, .44, tela);
      bloque(carro, .79, 1.67, z, .28, .09, .29, rojo);
      bloque(carro, .79, 1.77, z, .37, .12, .35, tela);
      bloque(carro, 1.11, 1.32, z, .04, .21, .33, crema);
      bloque(carro, 1.14, 1.31, z, .04, .11, .11, "#ab2432").rotation.x = .785;
    }
  }
  estacion.add(luzEstacion);
  // Bancos, maletas y regalos apilados en el extremo visible del andén
  for (const z of [6.2, -1.2]) {
    const banco = grupo(estacion, -.8, .55, z);
    bloque(banco, 0, .32, 0, .45, .08, 1.5, "#93583c");
    bloque(banco, -.22, .6, 0, .07, .5, 1.5, "#93583c");
    for (const dz of [-.6, .6]) bloque(banco, 0, .14, dz, .4, .28, .08, "#2b2a2e");
    bloque(banco, -.05, .37, 0, .5, .03, 1.55, "#f4f9ff");
    volumen(banco);
  }
  {
    const pila = grupo(estacion, -.4, .55, 4.4);
    bloque(pila, 0, .22, 0, .9, .44, .6, "#7a4b33");
    bloque(pila, 0, .22, 0, .92, .46, .08, oro);
    bloque(pila, .02, .62, .02, .75, .36, .5, "#345874");
    bloque(pila, .02, .82, .02, .2, .05, .08, "#2b2a2e");
    cajaRegalo(pila, .05, .8, 0, .42, rojo, oro);
    cajaRegalo(pila, .1, 0, .7, .5, verde, "#f4f9ff");
    cajaRegalo(pila, -.25, 0, -.65, .38, "#e2343f", oro);
    volumen(pila);
  }
  // Duende jefe de estación con un farol encendido
  const jefeEstacion = personaje(0, 0, false, "#2c4a7a");
  jefeEstacion.raiz.position.copy(aMundo(estacion, 4.45, 0, 4.2));
  jefeEstacion.raiz.rotation.y = Math.atan2(normalVia.x, normalVia.z);
  jefeEstacion.raiz.scale.setScalar(.78);
  jefeEstacion.raiz.userData.toque = "tren";
  bloque(jefeEstacion.cabeza, 0, .8, 0, .78, .14, .72, "#1c2f4f");
  bloque(jefeEstacion.cabeza, 0, .9, 0, .62, .12, .6, "#2c4a7a");
  bloque(jefeEstacion.cabeza, 0, .82, .37, .3, .07, .03, oro);
  const horario = jefeEstacion.brazos[0];
  bloque(horario, 0, -.76, .08, .36, .39, .045, "#76432e");
  bloque(horario, 0, -.76, .11, .3, .33, .022, crema);
  for (const y of [-.85, -.76, -.67]) bloque(horario, 0, y, .128, .22, .024, .012, "#405475");
  jefeEstacion.brazos[1].rotation.x = -.85;
  const farolJefe = grupo(jefeEstacion.mano, 0, -.22, .12);
  bloque(farolJefe, 0, .2, 0, .04, .16, .04, "#2b2a2e");
  bloque(farolJefe, 0, 0, 0, .26, .3, .26, "#2b2a2e");
  const llamaJefe = bloqueMovil(farolJefe, 0, 0, 0, .2, .24, .2, "#ffd36b", true);
  const luzJefe = new T.PointLight("#ffb347", 3, 5, 2);
  farolJefe.add(luzJefe);

  // ==== Trenes del Polo Norte: tres composiciones largas que se turnan en cada pasada ====
  const negroTren = "#1d1b1f", ventanaTren = "#ffd77a";
  type Coche = { obj: T.Object3D; mitad: number };
  type Tren = { grupo: T.Group; coches: Coche[]; halo: T.Mesh; chimenea: T.Object3D };
  function rueda(padre: T.Object3D, x: number, z: number, lado: number, color: string, buje: string) {
    bloque(padre, x, .42, z, .12, lado, lado, color);
    bloque(padre, x + Math.sign(x) * .05, .42, z, .06, lado * .4, lado * .4, buje);
  }
  function locomotoraVapor(padre: T.Object3D, cuerpo: string, detalle: string) {
    const l = grupo(padre, 0, 0, 0);
    bloque(l, 0, .5, 0, 1.4, .26, 3.7, negroTren);
    for (const x of [-.76, .76]) for (const z of [-1.2, -.25, .7]) rueda(l, x, z, .78, cuerpo, detalle);
    for (const x of [-.84, .84]) bloque(l, x, .42, -.25, .04, .08, 2, detalle);
    bloque(l, 0, 1.2, .55, 1.15, 1.05, 2.35, cuerpo);
    for (const z of [-.3, .5, 1.3]) bloque(l, 0, 1.2, z, 1.19, 1.09, .08, detalle);
    bloque(l, 0, 1.2, 1.78, 1.2, 1.12, .22, negroTren);
    bloque(l, 0, 1.2, 1.9, .5, .5, .04, detalle);
    bloque(l, 0, 1.92, 1.6, .49, .45, .22, negroTren);
    bloque(l, 0, 1.92, 1.75, .42, .38, .12, detalle);
    bloque(l, 0, 1.92, 1.84, .33, .3, .075, "#fff2b0", true);
    bloque(l, 0, 1.92, 1.89, .22, .2, .04, "#fffdf1", true);
    const halo = new T.Mesh(cubo, traslucido("#fff1b8", .19));
    (halo.material as T.MeshBasicMaterial).blending = T.AdditiveBlending;
    halo.scale.setScalar(.75);
    halo.position.set(0, 1.92, 1.9);
    l.add(halo);
    const charco = new T.Mesh(geoLuz, matLuz);
    charco.rotation.x = -Math.PI / 2;
    charco.position.set(0, .03, 3.4);
    charco.scale.setScalar(3.2);
    l.add(charco);
    bloque(l, 0, 2.05, 1.2, .38, .75, .38, negroTren);
    bloque(l, 0, 2.47, 1.2, .52, .14, .52, detalle);
    const chimenea = grupo(l, 0, 2.6, 1.2);
    bloque(l, 0, 1.82, .2, .42, .26, .46, detalle);
    bloque(l, 0, .38, 2.0, 1.3, .36, .3, cuerpo);
    bloque(l, 0, .45, 2.12, 1.1, .2, .1, detalle);
    bloque(l, 0, 1.5, -1.1, 1.45, 1.65, 1.35, cuerpo);
    bloque(l, 0, 2.38, -1.1, 1.65, .14, 1.6, negroTren);
    bloque(l, 0, 2.48, -1.1, 1.5, .08, 1.45, "#f4f9ff");
    for (const x of [-.735, .735]) {
      bloque(l, x, 1.75, -1.1, .04, .45, .62, ventanaTren, true);
      bloque(l, x, 1.0, -1.1, .04, .07, 1.3, detalle);
    }
    bloque(l, 0, 1.75, -1.79, .7, .45, .04, ventanaTren, true);
    return { obj: l, halo, chimenea };
  }
  function tender(padre: T.Object3D, cuerpo: string, detalle: string): Coche {
    const t = grupo(padre, 0, 0, 0);
    bloque(t, 0, .5, 0, 1.4, .24, 2.2, negroTren);
    for (const x of [-.76, .76]) for (const z of [-.6, .6]) rueda(t, x, z, .56, cuerpo, detalle);
    bloque(t, 0, 1.05, 0, 1.4, .9, 2.2, cuerpo);
    bloque(t, 0, 1.52, 0, 1.2, .1, 2, "#232026");
    for (let k = 0; k < 6; k++) bloque(t, (k % 3 - 1) * .35, 1.6 + (k % 2) * .06, -.7 + Math.floor(k / 3) * 1.2, .35, .18, .4, "#141215");
    bloque(t, 0, 1.68, 0, 1.1, .05, 1.8, "#f4f9ff");
    for (const x of [-.705, .705]) bloque(t, x, 1.0, 0, .03, .07, 2.1, detalle);
    return { obj: t, mitad: 1.1 };
  }
  function cochePasajeros(padre: T.Object3D, cuerpo: string, franja: string, rayas = false, postal = false): Coche {
    const v = grupo(padre, 0, 0, 0);
    bloque(v, 0, .5, 0, 1.4, .24, 3.2, negroTren);
    for (const x of [-.76, .76]) for (const z of [-1.05, -.45, .45, 1.05]) rueda(v, x, z, .56, negroTren, franja);
    bloque(v, 0, 1.3, 0, 1.45, 1.38, 3.2, cuerpo);
    if (rayas) for (let z = -1.45; z <= 1.45; z += .58) bloque(v, 0, 1.3, z, 1.47, 1.4, .16, "#d42f3b");
    bloque(v, 0, 2.05, 0, 1.6, .16, 3.4, negroTren);
    bloque(v, 0, 2.17, 0, 1.45, .1, 3.2, "#f4f9ff");
    for (const x of [-.74, .74]) {
      if (postal) {
        // Sobre lacrado y ventanilla de clasificación en ambos costados.
        const lado = Math.sign(x);
        bloque(v, x, 1.39, -.72, .055, .64, 1.02, crema);
        for (const signo of [-1, 1]) {
          bloque(v, lado * .78, 1.53, -.72 + signo * .235, .024, .05, .53, latonPostal).rotation.x = -signo * .5;
        }
        bloque(v, lado * .8, 1.39, -.72, .03, .16, .16, rojo).rotation.x = Math.PI / 4;
        bloque(v, x, 1.42, .66, .06, .75, 1.05, latonPostal);
        bloque(v, lado * .78, 1.42, .66, .04, .61, .9, ventanaTren, true);
        bloque(v, lado * .81, 1.42, .66, .03, .65, .05, negroTren);
      } else {
        for (const z of [-1.16, -.39, .39, 1.16]) bloque(v, x, 1.45, z, .04, .5, .5, ventanaTren, true);
      }
      bloque(v, x, .82, 0, .03, .08, 3.1, franja);
      bloque(v, x, 1.92, 0, .03, .06, 3.1, franja);
    }
    return { obj: v, mitad: 1.6 };
  }
  function plataformaRegalos(padre: T.Object3D, semilla: number): Coche {
    const f = grupo(padre, 0, 0, 0);
    bloque(f, 0, .55, 0, 1.45, .2, 3, "#6b3f2a");
    for (const x of [-.76, .76]) for (const z of [-.95, .95]) rueda(f, x, z, .56, negroTren, oro);
    for (const x of [-.7, .7]) for (const z of [-1.4, 0, 1.4]) bloque(f, x, .85, z, .08, .45, .08, "#4a2e1b");
    const colores = [rojo, verde, "#345874", "#e2343f", oro, "#8b5cc4"];
    for (let k = 0; k < 5; k++) {
      const lado = .55 + ((k + semilla) % 3) * .12;
      cajaRegalo(f, (k % 2 ? .25 : -.25), .65 + (k > 2 ? .72 : 0), -1 + (k % 3) * 1, lado, colores[(k + semilla) % 6], k % 2 ? "#f4f9ff" : oro);
    }
    return { obj: f, mitad: 1.5 };
  }
  function cisternaChocolate(padre: T.Object3D): Coche {
    const c = grupo(padre, 0, 0, 0);
    bloque(c, 0, .5, 0, 1.4, .24, 3, negroTren);
    for (const x of [-.76, .76]) for (const z of [-.95, .95]) rueda(c, x, z, .56, negroTren, oro);
    bloque(c, 0, 1.25, 0, 1.3, 1.1, 2.9, "#6b3f2a");
    bloque(c, 0, 1.25, 0, 1.1, 1.3, 2.9, "#6b3f2a");
    for (const z of [-1, 0, 1]) bloque(c, 0, 1.25, z, 1.34, 1.34, .08, oro);
    bloque(c, 0, 1.95, 0, .45, .2, .45, oro);
    bloque(c, 0, 1.92, 0, 1, .06, 2.6, "#f4f9ff");
    for (const x of [-.67, .67]) bloque(c, x, 1.25, -.5, .02, .3, .8, crema);
    return { obj: c, mitad: 1.45 };
  }
  function cabus(padre: T.Object3D, cuerpo: string, detalle: string): Coche {
    const c = grupo(padre, 0, 0, 0);
    bloque(c, 0, .5, 0, 1.4, .24, 2.6, negroTren);
    for (const x of [-.76, .76]) for (const z of [-.8, .8]) rueda(c, x, z, .56, negroTren, detalle);
    bloque(c, 0, 1.3, 0, 1.45, 1.38, 2.2, cuerpo);
    bloque(c, 0, 2.05, 0, 1.6, .14, 2.6, negroTren);
    bloque(c, 0, 2.4, 0, .9, .6, 1, cuerpo);
    bloque(c, 0, 2.75, 0, 1.05, .1, 1.15, negroTren);
    bloque(c, 0, 2.82, 0, .95, .06, 1.05, "#f4f9ff");
    for (const x of [-.74, .74]) for (const z of [-.5, .5]) bloque(c, x, 1.45, z, .04, .45, .45, ventanaTren, true);
    bloque(c, 0, 1.45, -1.12, .5, .5, .04, "#ff5a4f", true);
    return { obj: c, mitad: 1.3 };
  }
  function armarTren(cuerpo: string, detalle: string, coches: ((g: T.Group) => Coche)[]): Tren {
    const g = grupo(fuera, 0, 0, 0);
    g.userData.toque = "tren";
    g.visible = false;
    const loco = locomotoraVapor(g, cuerpo, detalle);
    return { grupo: g, halo: loco.halo, chimenea: loco.chimenea, coches: [{ obj: loco.obj, mitad: 1.85 }, ...coches.map((c) => c(g))] };
  }
  const trenes: Tren[] = [
    // Expreso Polar: carmesí y dorado, con coches de pasajeros iluminados
    armarTren("#9b1b24", oro, [
      (g) => tender(g, "#9b1b24", oro),
      (g) => cochePasajeros(g, "#195453", oro, false, true),
      ...Array.from({ length: 4 }, () => (g: T.Group) => cochePasajeros(g, "#7d1820", oro)),
      (g) => cabus(g, "#9b1b24", oro),
    ]),
    // Tren de regalos: verde abeto, plataformas cargadas y cisterna de chocolate caliente
    armarTren("#1f5a43", oro, [
      (g) => tender(g, "#1f5a43", oro),
      (g) => plataformaRegalos(g, 0), (g) => plataformaRegalos(g, 2), (g) => cisternaChocolate(g),
      (g) => plataformaRegalos(g, 4), (g) => plataformaRegalos(g, 1), (g) => cisternaChocolate(g),
      (g) => cabus(g, "#b8323d", oro),
    ]),
    // Tren de caramelo: azul hielo con coches blancos a rayas de bastón de caramelo
    armarTren("#2f5d9a", "#e8eef7", [
      (g) => tender(g, "#2f5d9a", "#e8eef7"),
      ...Array.from({ length: 5 }, () => (g: T.Group) => cochePasajeros(g, "#f4f0ea", "#d42f3b", true)),
      (g) => cabus(g, "#d42f3b", "#e8eef7"),
    ]),
  ];
  const vaporExpreso = particulas(escena, 9, "#f4f6fb");
  vaporExpreso.material = traslucido("#f4f6fb", .42);
  let avanceVapor = 0;
  const chimeneaTren = new T.Vector3();
  // Ciclo de cada pasada: entra (14 s), espera en el andén (30 s), sale (16 s) y tarda un minuto en volver.
  const U_PARADA = 7.6, T_ENTRA = 14, T_ESPERA = 30, T_SALE = 16, T_AUSENTE = 60;
  const CICLO_TREN = T_ENTRA + T_ESPERA + T_SALE + T_AUSENTE;
  let faseTrenAnterior = "";
  function colocarVagon(obj: T.Object3D, u: number) {
    obj.position.copy(centroVia).addScaledVector(dirVia, u);
    obj.rotation.y = anguloVia;
  }

  // ==== Personajes, fauna y señalización nuevos ====
  // Sra. Claus al costado izquierdo del puesto de chocolate, de cuerpo entero, ofreciendo una bandeja
  const sraClaus = grupo(fuera, 0, 0, 0);
  sraClaus.position.copy(aMundo(caseta, -1.4, 0, 1.75));
  sraClaus.position.y = 0;
  sraClaus.rotation.y = -.5;
  sraClaus.userData.toque = "chocolate";
  const faldaClaus = grupo(sraClaus, 0, .66, 0);
  {
    const vestido = "#b8202c";
    bloque(faldaClaus, 0, -.235, 0, .78, .79, .56, vestido);
    bloque(faldaClaus, 0, -.59, 0, .84, .14, .6, crema);
    bloqueCapa(faldaClaus, 0, -.19, .297, .49, .69, .03, "#f8efdc");
    bloque(sraClaus, 0, 1.15, 0, .66, .6, .46, vestido);
    bloqueCapa(sraClaus, 0, 1.025, .247, .48, .46, .035, "#f8efdc");
    bloque(sraClaus, 0, 1.28, .24, .5, .1, .03, "#f8efdc");
    // Chal verde pino: separa el vestido rojo del pelo blanco, y a ella de la nieve.
    bloque(sraClaus, 0, 1.4, 0, .74, .16, .54, "#1f5a4a");
    bloque(sraClaus, 0, 1.25, -.02, .72, .16, .5, "#1f5a4a");
    bloque(sraClaus, 0, 1.49, 0, .5, .06, .42, crema);

  }
  const piernasClaus = [-1, 1].map(lado => {
    const pierna = grupo(sraClaus, lado * .17, .62, 0);
    bloque(pierna, 0, -.145, 0, .235, .29, .23, "#873844");
    const rodilla = grupo(pierna, 0, -.29, 0);
    bloque(rodilla, 0, -.12, 0, .21, .25, .21, "#792f3a");
    bloque(rodilla, 0, -.27, .07, .23, .13, .37, "#2b2a2e");
    return { pierna, rodilla };
  });
  const cabezaClaus = grupo(sraClaus, 0, 1.52, 0);
  bloque(cabezaClaus, 0, .3, 0, .56, .56, .5, piel);
  bloque(cabezaClaus, 0, .58, -.02, .62, .14, .56, "#d3d0d6");
  bloque(cabezaClaus, 0, .42, -.22, .6, .4, .14, "#d3d0d6");
  bloque(cabezaClaus, 0, .72, -.12, .3, .22, .3, "#d3d0d6");
  for (const lado of [-1, 1]) {
    bloque(cabezaClaus, lado * .3, .4, -.02, .06, .28, .4, "#d3d0d6");
    bloque(cabezaClaus, lado * .13, .36, .26, .09, .1, .02, "#1b1b1f");
    bloque(cabezaClaus, lado * .2, .22, .26, .08, .05, .02, "#e78c77");
  }
  bloque(cabezaClaus, 0, .14, .26, .14, .04, .02, "#8b5144");
  const brazosClaus = [-1, 1].map((lado) => {
    const b = grupo(sraClaus, lado * .42, 1.38, 0);
    b.rotation.x = -1.25;
    bloque(b, 0, -.22, 0, .18, .46, .2, "#b8202c");
    bloque(b, 0, -.48, 0, .17, .1, .19, piel);
    return b;
  });
  // Bandeja con galletas de jengibre y dos tazas humeantes
  const bandeja = grupo(sraClaus, 0, 1.2, .72);
  bloque(bandeja, 0, 0, 0, .95, .05, .55, "#c9a24a");
  bloque(bandeja, 0, .04, 0, .85, .03, .45, "#f8f4e8");
  for (const [x, z] of [[0, .12], [0, -.12]]) {
    bloque(bandeja, x, .07, z, .2, .04, .14, "#b5713c");
    bloque(bandeja, x, .1, z, .08, .02, .06, "#fffaf0");
  }
  function tazaChocolate(padre: T.Object3D, x: number, y: number, z: number, color = rojo) {
    const g = grupo(padre, x, y, z);
    bloque(g, 0, .1, 0, .16, .2, .16, color);
    bloque(g, 0, .205, 0, .12, .02, .12, "#5a3220");
    bloque(g, .11, .1, 0, .05, .1, .04, color);
    const humo = [0, 1].map((k) => {
      const m = new T.Mesh(cubo, matVapor);
      m.userData.fase = k / 2;
      g.add(m);
      return m;
    });
    g.visible = false;
    return { g, humo };
  }
  const tazaClaus = tazaChocolate(brazosClaus[1], 0, -.56, .1, verde);
  // Las dos tazas viajan en la bandeja: la roja es para Santa y la verde para ella.
  const lugarRoja = new T.Vector3(-.26, .055, .05), lugarVerde = new T.Vector3(.26, .055, -.05);
  const tazaRoja = tazaChocolate(bandeja, lugarRoja.x, lugarRoja.y, lugarRoja.z);
  const tazaVerde = tazaChocolate(bandeja, lugarVerde.x, lugarVerde.y, lugarVerde.z, verde);
  tazaRoja.g.visible = tazaVerde.g.visible = true;
  // Galletas de jengibre en el mostrador y tazas humeantes
  for (const [x, giro] of [[-.05, .2], [.62, -.25]] as const) {
    const galleta = grupo(caseta, x, 1.18, .4);
    galleta.rotation.y = giro;
    bloque(galleta, 0, .08, 0, .12, .16, .04, "#b5713c");
    bloque(galleta, 0, .2, 0, .1, .1, .04, "#b5713c");
    for (const l of [-1, 1]) bloque(galleta, l * .09, .1, 0, .07, .05, .04, "#b5713c");
    bloque(galleta, 0, .2, .025, .06, .015, .01, "#fffaf0");
    bloque(galleta, 0, .09, .025, .02, .02, .01, "#e2343f");
  }
  bloque(caseta, .2, 1.19, .42, .3, .02, .14, "#f8f4e8");
  const vaporTazas = [.25, .55, .8].flatMap((x) => [0, 1].map((k) => {
    const m = new T.Mesh(cubo, matVapor);
    m.userData.x = x; m.userData.fase = k / 2;
    caseta.add(m);
    return m;
  }));

  // Guardias cascanueces flanqueando los escalones de entrada
  function cascanueces(x: number, z: number, giro = Math.atan2(7 - x, 36 - z) * .5) {
    const g = grupo(fuera, x, 0, z);
    g.userData.toque = "cascanueces";
    g.rotation.y = giro;
    const cuerpo = grupo(g, 0, 0, 0);
    for (const l of [-1, 1]) {
      bloque(cuerpo, l * .17, .22, .03, .26, .44, .34, "#1d1b1f");
      bloque(cuerpo, l * .17, .72, 0, .22, .56, .24, "#f4f0ea");
    }
    bloque(cuerpo, 0, 1.35, 0, .78, .78, .48, "#c0262f");
    bloque(cuerpo, 0, 1.02, 0, .8, .12, .5, "#1d1b1f");
    bloque(cuerpo, 0, 1.02, .26, .16, .1, .02, oro);
    for (let k = 0; k < 3; k++) bloque(cuerpo, 0, 1.2 + k * .17, .25, .07, .07, .02, oro);
    bloque(cuerpo, 0, 1.35, .245, .3, .7, .01, "#f4f0ea");
    for (const l of [-1, 1]) bloque(cuerpo, l * .46, 1.72, 0, .26, .1, .44, oro);
    const cabeza = grupo(cuerpo, 0, 1.75, 0);
    bloque(cabeza, 0, .28, 0, .56, .52, .46, piel);
    bloque(cabeza, 0, .06, .1, .58, .22, .32, "#f4f0ea");
    bloque(cabeza, 0, .19, .24, .32, .07, .04, "#e9e4dc");
    bloque(cabeza, 0, .27, .25, .1, .1, .06, "#e9a07f");
    for (const l of [-1, 1]) {
      bloque(cabeza, l * .13, .38, .235, .07, .08, .02, "#1d1b1f");
      bloque(cabeza, l * .2, .22, .235, .08, .06, .02, "#e78c77");
    }
    bloque(cabeza, 0, .86, 0, .6, .72, .52, "#1d1b1f");
    bloque(cabeza, 0, .58, 0, .62, .08, .54, oro);
    bloque(cabeza, 0, .82, .27, .16, .22, .02, oro);
    bloque(cabeza, 0, 1.3, 0, .12, .22, .12, "#e2343f");
    const brazos = [-1, 1].map((l) => {
      const b = grupo(cuerpo, l * .5, 1.68, 0);
      bloque(b, 0, -.28, 0, .2, .52, .22, "#c0262f");
      bloque(b, 0, -.58, 0, .19, .14, .21, "#f4f0ea");
      return b;
    });
    // Lanza dorada en la mano exterior y tambor colgado al frente
    const lanza = grupo(brazos[0], 0, -.6, .08);
    bloque(lanza, 0, .35, 0, .06, 1.9, .06, "#6b4530");
    bloque(lanza, 0, 1.35, 0, .12, .18, .12, oro);
    const tambor = grupo(cuerpo, 0, .98, .38);
    bloque(tambor, 0, 0, 0, .46, .32, .3, "#f4f0ea");
    for (const y of [-.15, .15]) bloque(tambor, 0, y, 0, .5, .05, .34, "#c0262f");
    bloque(tambor, 0, 0, .155, .4, .04, .01, oro).rotation.z = .6;
    bloque(tambor, 0, 0, .155, .4, .04, .01, oro).rotation.z = -.6;
    bloque(g, 0, .02, 0, .9, .05, .7, "#f4f9ff");
    return { g, cuerpo, brazos };
  }
  const enAnden = aMundo(estacion, 4.25, 0, 2.75);
  const guardias = [cascanueces(-2.15, 11.75), cascanueces(enAnden.x, enAnden.z, Math.atan2(normalVia.x, normalVia.z))];
  guardias[1].g.scale.setScalar(.85);
  let inicioSaludo = -1;

  // Oso polar navideño sentado a la derecha del camino, junto a los faroles de la entrada:
  // gorro de Santa, bufanda tejida, saluda de vez en cuando y suelta vaho. Al tocarlo da un saltito.
  const oso = grupo(fuera, 5.6, 0, 16.3);
  oso.rotation.y = Math.atan2(7 - 5.6, 36 - 16.3) * .6;
  oso.userData.toque = "oso";
  oso.scale.setScalar(.78);
  const pelaje = "#f2efe4", sombraPelaje = "#dcd8cc";
  bloque(oso, 0, .02, 0, 2.1, .06, 2, "#f4f9ff");
  const cuerpoOso = grupo(oso, 0, 0, 0);
  bloque(cuerpoOso, 0, .4, -.1, 1.4, .8, 1.3, pelaje);
  bloque(cuerpoOso, 0, 1.15, 0, 1.15, .9, 1, pelaje);
  bloque(cuerpoOso, 0, 1, .49, .72, .7, .04, "#fbf9f2");
  bloque(cuerpoOso, 0, .35, -.78, .32, .26, .2, sombraPelaje);
  for (const l of [-1, 1]) {
    bloque(cuerpoOso, l * .42, .16, .66, .38, .32, .55, pelaje);
    bloque(cuerpoOso, l * .42, .16, .945, .26, .2, .02, "#6b6560");
  }
  // Bufanda tejida a rayas rojas y verdes, con dos puntas que ondulan con la brisa
  bloque(cuerpoOso, 0, 1.64, 0, 1.02, .22, .92, rojo);
  for (const x of [-.36, 0, .36]) bloque(cuerpoOso, x, 1.64, .465, .12, .23, .02, verde);
  const puntasBufanda = [[.3, 0], [.5, .4]].map(([x, fase]) => {
    const g = grupo(cuerpoOso, x, 1.56, .47);
    const segmentos: T.Object3D[] = [];
    let padre: T.Object3D = g;
    for (let k = 0; k < 3; k++) {
      const seg = grupo(padre, 0, k ? -.24 : 0, 0);
      bloque(seg, 0, -.12, 0, .22, .24, .07, k % 2 ? verde : rojo);
      if (k === 2) for (const dx of [-.07, 0, .07]) bloque(seg, dx, -.28, 0, .04, .1, .04, "#f4f9ff");
      segmentos.push(seg);
      padre = seg;
    }
    return { segmentos, fase };
  });
  const cabezaOsoNav = grupo(cuerpoOso, 0, 1.74, .05);
  bloque(cabezaOsoNav, 0, .3, 0, .82, .66, .72, pelaje);
  bloque(cabezaOsoNav, 0, .17, .44, .42, .32, .26, pelaje);
  bloque(cabezaOsoNav, 0, .25, .58, .16, .11, .04, "#1d1b1f");
  bloque(cabezaOsoNav, 0, .08, .575, .12, .03, .02, "#3a3336");
  for (const l of [-1, 1]) {
    bloque(cabezaOsoNav, l * .2, .42, .365, .09, .1, .02, "#1d1b1f");
    bloque(cabezaOsoNav, l * .3, .2, .37, .1, .06, .02, "#f2b8b0");
    bloque(cabezaOsoNav, l * .33, .66, -.08, .18, .16, .12, sombraPelaje);
  }
  // Gorro de Santa con pompón
  bloque(cabezaOsoNav, 0, .68, 0, .88, .14, .78, "#f8f8f4");
  bloque(cabezaOsoNav, .02, .87, -.03, .68, .26, .6, rojo);
  bloque(cabezaOsoNav, .1, 1.06, -.08, .44, .2, .4, rojo);
  bloque(cabezaOsoNav, .24, 1.19, -.13, .26, .15, .24, rojo);
  bloque(cabezaOsoNav, .42, 1.17, -.16, .22, .22, .22, "#ffffff");
  const brazosOso = [-1, 1].map((l) => {
    const b = grupo(cuerpoOso, l * .66, 1.45, .12);
    bloque(b, 0, -.3, 0, .3, .66, .36, pelaje);
    bloque(b, 0, -.66, .02, .29, .12, .33, "#e6e2d6");
    b.rotation.x = -.35;
    return b;
  });
  const vahoOso = [0, 1, 2].map((k) => {
    const m = new T.Mesh(cubo, traslucido("#f2f6ff", .35));
    m.userData.fase = k / 3;
    cabezaOsoNav.add(m);
    return m;
  });
  const matCopo = traslucido("#ffffff", .9);
  const coposOso = Array.from({ length: 16 }, (_, i) => {
    const m = new T.Mesh(cubo, matCopo);
    m.visible = false;
    m.userData.ang = i * 2.399;
    m.userData.vel = 1.2 + (i % 4) * .35;
    oso.add(m);
    return m;
  });
  extras.push(matCopo, ...vahoOso.map((m) => m.material as T.Material));
  let inicioSaltoOso = -1;
  claros.push([5.6, 16.3, 1.6]);

  // Iglú de bloques de hielo con luz cálida, detrás del establo
  const iglu = grupo(fuera, 15.6, 0, -9.6);
  iglu.rotation.y = Math.atan2(7 - 15.6, 36 + 9.6);
  for (let k = 0; k < 6; k++) {
    const radio = 1.7 * Math.cos(k * Math.PI / 12.5), n = Math.max(4, 14 - k * 2), y = .22 + k * .42;
    for (let i = 0; i < n; i++) {
      const ang = (i + (k % 2) * .5) / n * Math.PI * 2;
      if (k < 2 && Math.abs(Math.sin(ang / 2)) < .2) continue;
      const pieza = bloque(iglu, Math.sin(ang) * radio, y, Math.cos(ang) * radio, radio * 2 * Math.PI / n * .96, .4, .42, (i + k) % 2 ? "#e4f3fb" : "#cfe6f2");
      pieza.rotation.y = ang;
    }
  }
  bloque(iglu, 0, 2.62, 0, .7, .2, .7, "#e4f3fb");
  bloque(iglu, 0, .45, 1.9, 1, .9, .9, "#d6ecf6");
  bloque(iglu, 0, .4, 2.34, .62, .72, .04, "#ffb347", true);
  const luzIglu = luzExterior("#ffb347", 4, 6);
  luzIglu.position.set(0, .7, 2.9);
  iglu.add(luzIglu);
  const frenteIglu = aMundo(iglu, 0, 0, 3);
  charcoLuz(frenteIglu.x, frenteIglu.z, 1.8);
  claros.push([15.6, -9.6, 3.2]);

  // Juegos en la explanada, delante del lago: guerra de bolas de nieve y una bola rodante que crece
  const puestosNieve = [
    [[-10.9, 20.4], [-10.3, 21.3], [-11.1, 21], [-10.2, 20.5]],
    [[-6.2, 20.4], [-6.8, 21], [-6.1, 20.9], [-7, 20.3]],
  ];
  /** Tramo por el que cada uno empuja la bola grande. */
  const rodadas = [[[-11.1, 20.6], [-9.3, 21.4]], [[-6.1, 20.4], [-7.7, 21.1]]];
  const RONDAS_NIEVE = ["acierta", "esquiva", "rueda", "agacha", "acierta", "esquiva", "rueda"] as const;
  const CICLO_NIEVE = 4.2;
  const [traviesoRojo, traviesoVerde] = puestosNieve.map(([[x, z]]) => ({ x, z }));
  const traviesos = [personaje(traviesoRojo.x, traviesoRojo.z, false, "#c9323b"), personaje(traviesoVerde.x, traviesoVerde.z, false, "#2f7a5a")];
  traviesos.forEach((d, i) => { d.raiz.scale.setScalar(.66); d.raiz.rotation.y = i ? -Math.PI / 2 : Math.PI / 2; });
  // Parapetos bajos detrás de cada bando.
  for (const [x, z] of [[-12.3, 20.3], [-12.5, 21.1], [-12.2, 21.9]]) {
    huella(fuera, x, z, .5, .5);
    bloque(fuera, x, .12, z, .5, .24, .5, "#f4f9ff");
  }
  const salpicadura = Array.from({ length: 6 }, () => bloqueMovil(escena, 0, -10, 0, .1, .1, .1, "#ffffff"));
  let turnoBola = -1;
  const bolaRodante = bloqueMovil(escena, 0, -10, 0, 1, 1, 1, "#ffffff");
  /** Quién empuja la bola grande y cuánto ha crecido (0 a 1). */
  const rodando = { quien: -1, avance: 0 };
  const bolaNieve = bloqueMovil(escena, 0, -10, 0, .2, .2, .2, "#ffffff");
  const desdeBola = new T.Vector3(), hastaBola = new T.Vector3();
  claros.push([-13.4, 15, 2.6]);

  // Galería de juguetes: nace en el Taller, rodea la sala apoyada en las paredes y termina junto al árbol.
  const ALTO_CINTA = 1.92, X_PARED = 7.28, Z_FONDO = -4, Z_VANO = 8.77, Z_EMPAQUE = .62;
  const galeria = grupo(sala, 0, 0, 0);
  const matCristal = traslucido("#e9eef2", .055);
  function cristal(padre: T.Object3D, x: number, y: number, z: number, ancho: number, alto: number, fondo: number) {
    const m = new T.Mesh(cubo, matCristal);
    m.position.set(x, y, z);
    m.scale.set(ancho, alto, fondo);
    padre.add(m);
  }
  // El eje X local sigue la marcha y el Z mira al interior. El frente se interrumpe en las esquinas.
  function vitrina(x: number, z: number, giro: number, largo: number, frente0: number, frente1: number) {
    const v = grupo(galeria, x, 0, z);
    v.rotation.y = giro;
    const medio = (frente0 + frente1) / 2, tramo = frente1 - frente0;
    bloque(v, 0, 1.8, 0, largo, .16, .8, nogalFino);
    bloque(v, 0, 1.885, 0, largo, .03, .66, borgona);
    bloque(v, medio, 1.93, .38, tramo, .12, .06, nogalFino);
    bloque(v, medio, 2, .38, tramo, .03, .08, laton);
    bloque(v, medio, 1.715, .37, tramo, .03, .07, laton);
    bloqueCapa(v, medio, 1.8, .403, tramo, .035, .012, luzCalida, true);
    bloque(v, medio, 2.62, .38, tramo, .04, .05, laton);
    const n = Math.max(1, Math.round(tramo / 1.5));
    for (let i = 0; i <= n; i++) {
      const px = frente0 + i * tramo / n;
      bloque(v, px, 2.31, .38, .045, .62, .05, laton);
      bloque(v, px, 2.62, 0, .045, .04, .8, laton);
      bloque(v, px, 1.52, -.22, .07, .07, .62, laton).rotation.x = -.7;
    }
    cristal(v, medio, 2.31, .39, tramo, .58, .015);
    cristal(v, 0, 2.63, 0, largo, .015, .74);
    return v;
  }
  vitrina(-X_PARED, 2.385, Math.PI / 2, 13.57, -6.78, 5.985);
  const vitrinaFondo = vitrina(0, Z_FONDO, 0, 13.76, -6.88, 6.88);
  vitrina(X_PARED, -2.1, -Math.PI / 2, 4.6, -1.5, 2.3);

  // Arco de control: un aro fino de latón y una lámina de luz.
  const escaner = grupo(vitrinaFondo, 3.1, 0, 0);
  bloque(escaner, 0, 2.25, .44, .13, 1.12, .07, laton);
  bloque(escaner, 0, 2.8, 0, .13, .07, .95, laton);
  bloqueCapa(escaner, 0, 2.25, .48, .035, 1, .012, "#d9b98a", true);
  const luzBarrido = traslucido("#ffd27a", .25);
  const barrido = new T.Mesh(cubo, luzBarrido);
  barrido.scale.set(.02, .66, .7);
  escaner.add(barrido);

  // Marco interior del vano, con las esquinas escalonadas en arco.
  const portal = grupo(sala, -7.72, 0, 8.4);
  for (const lado of [-1, 1]) {
    bloque(portal, 0, 2.3, lado * .72, .22, 1.5, .16, nogalFino);
    bloque(portal, .02, 2.86, lado * .53, .2, .2, .24, nogalFino);
    bloque(portal, .06, 2.3, lado * .63, .2, 1.3, .035, laton);
  }
  bloque(portal, 0, 3.06, 0, .24, .2, 1.6, nogalFino);
  bloque(portal, .02, 3.21, 0, .24, .12, 1.1, nogalFino);
  bloque(portal, .06, 3.28, 0, .22, .05, 1.14, laton);
  bloque(portal, .14, 3.09, 0, .04, .2, .2, luzCalida, true).rotation.x = Math.PI / 4;

  // Pasadizo exterior entre el lateral del Taller y la Oficina.
  const vanoX = -7.95, vanoZ = 8.4, tallerX = -10.6, tallerZ = 6.95;
  // El tramo oblicuo acaba antes del muro; un cuello recto cierra el encuentro sin invadir la sala.
  const largoPaso = Math.hypot(tallerX - vanoX, tallerZ - vanoZ) - .27;
  const pasadizo = grupo(escena, (vanoX + tallerX) / 2 - .25, 0, (vanoZ + tallerZ) / 2 - .137);
  pasadizo.rotation.y = Math.atan2(tallerX - vanoX, tallerZ - vanoZ);
  edificiosFijos.push(pasadizo);
  barrera(pasadizo, 0, -largoPaso / 2, 1.42, largoPaso);
  claros.push([(vanoX + tallerX) / 2, (vanoZ + tallerZ) / 2, 2.2]);
  bloque(pasadizo, 0, .25, 0, 1.44, .9, largoPaso, "#4d5059");
  bloque(pasadizo, 0, .73, 0, 1.52, .08, largoPaso, nevado);
  for (const x of [-.63, .63]) {
    bloque(pasadizo, x, 1.24, 0, .12, .98, largoPaso, nogalFino);
    bloque(pasadizo, x, 2.97, 0, .16, .18, largoPaso, "#38211a");
  }
  bloque(pasadizo, 0, 1.8, 0, 1.2, .16, largoPaso, nogalFino);
  bloque(pasadizo, -.63, 2.3, 0, .1, 1.2, largoPaso, nogalFino);
  bloqueCapa(pasadizo, -.56, 2.32, 0, .02, 1, largoPaso - .1, "#a8733f", true);
  bloque(pasadizo, .67, 1.72, 0, .13, .08, largoPaso, laton);
  for (let i = 0; i <= 4; i++) {
    const z = (i / 4 - .5) * (largoPaso - .2);
    bloque(pasadizo, .64, 1.9, z, .16, 2.1, .12, "#38211a");
    bloque(pasadizo, .7, 2.84, z, .07, .1, .1, luzCalida, true);
  }
  bloque(pasadizo, .64, 2.42, 0, .07, .05, largoPaso, "#38211a");
  cristal(pasadizo, .62, 2.3, 0, .02, 1.12, largoPaso);
  for (let k = 0; k < 4; k++) {
    const ancho = 1.76 - k * .44, y = 3.13 + k * .18;
    bloque(pasadizo, 0, y, 0, ancho, .18, largoPaso + .1, k % 2 ? "#5b3826" : "#38211a");
    for (const lado of [-1, 1]) bloque(pasadizo, lado * (ancho / 2 - .1), y + .12, 0, .26, .11, largoPaso + .14, k % 2 ? nevado : "#eaf2fb");
  }
  bloque(pasadizo, 0, 3.81, 0, .3, .12, largoPaso + .14, nevado);

  const cuello = grupo(escena, -8.38, 0, 8.44);
  edificiosFijos.push(cuello);
  bloque(cuello, 0, .25, 0, .7, .9, 1.72, "#4d5059");
  bloque(cuello, 0, .73, 0, .7, .08, 1.8, nevado);
  bloque(cuello, 0, 1.24, 0, .7, .96, 1.6, nogalFino);
  bloque(cuello, 0, 3, 0, .7, .14, 1.7, "#38211a");
  for (const lado of [-1, 1]) {
    bloque(cuello, 0, 2.3, lado * .78, .7, 1.3, .1, nogalFino);
    bloqueCapa(cuello, 0, 2.32, lado * .835, .4, .86, .02, "#c08a52", true);
    bloque(cuello, 0, 2.32, lado * .85, .05, .9, .03, laton);
  }
  for (let k = 0; k < 4; k++) {
    const ancho = 1.92 - k * .46, y = 3.13 + k * .18;
    bloque(cuello, 0, y, 0, .7, .18, ancho, k % 2 ? "#5b3826" : "#38211a");
    for (const lado of [-1, 1]) bloque(cuello, 0, y + .12, lado * (ancho / 2 - .1), .7, .11, .28, k % 2 ? nevado : "#eaf2fb");
  }
  bloque(cuello, 0, 3.82, 0, .7, .13, .34, nevado);
  huella(cuello, 0, 0, .7, 1.75);

  // Recorrido muestreado una sola vez: animar cada juguete no crea objetos ni recalcula curvas.
  const rumboPasoX = (vanoX - tallerX) / Math.hypot(vanoX - tallerX, vanoZ - tallerZ);
  const rumboPasoZ = (vanoZ - tallerZ) / Math.hypot(vanoX - tallerX, vanoZ - tallerZ);
  const vertices = [
    [tallerX - rumboPasoX * .8, tallerZ - rumboPasoZ * .8], [-X_PARED, Z_VANO],
    [-X_PARED, Z_FONDO], [X_PARED, Z_FONDO], [X_PARED, Z_EMPAQUE],
  ].map(([x, z]) => new T.Vector3(x, ALTO_CINTA, z));
  const eje = new T.CurvePath<T.Vector3>();
  let ultimo = vertices[0];
  for (let i = 1; i < vertices.length; i++) {
    const v = vertices[i], sig = vertices[i + 1];
    const entra = sig ? v.clone().lerp(ultimo, .36 / v.distanceTo(ultimo)) : v;
    eje.add(new T.LineCurve3(ultimo, entra));
    if (!sig) break;
    ultimo = v.clone().lerp(sig, .36 / v.distanceTo(sig));
    eje.add(new T.QuadraticBezierCurve3(entra, v, ultimo));
  }
  const MUESTRAS = 720, largoGaleria = eje.getLength();
  const puntosGaleria = eje.getSpacedPoints(MUESTRAS);
  const giros = new Float32Array(MUESTRAS + 1);
  for (let i = 0; i < MUESTRAS; i++) {
    const p = puntosGaleria[i], q = puntosGaleria[i + 1];
    const giro = Math.atan2(p.z - q.z, q.x - p.x), previo = i ? giros[i - 1] : giro;
    giros[i] = previo + Math.atan2(Math.sin(giro - previo), Math.cos(giro - previo));
  }
  giros[MUESTRAS] = giros[MUESTRAS - 1];
  const marcoGaleria = new T.Matrix4(), matrizPieza = new T.Matrix4(), matrizGiro = new T.Matrix4();
  function situarEnGaleria(distancia: number) {
    const u = distancia / largoGaleria * MUESTRAS, i = Math.min(MUESTRAS - 1, Math.floor(u)), f = u - i;
    const p = puntosGaleria[i], q = puntosGaleria[i + 1];
    return marcoGaleria.makeRotationY(T.MathUtils.lerp(giros[i], giros[i + 1], f))
      .setPosition(T.MathUtils.lerp(p.x, q.x, f), ALTO_CINTA, T.MathUtils.lerp(p.z, q.z, f));
  }

  // Empaque de nogal: los juguetes entran por detrás y salen como regalos por el frente.
  const empaque = grupo(sala, 7.2, 0, Z_EMPAQUE);
  bloque(empaque, 0, 1.4, 0, .92, 2.8, .94, nogalFino);
  bloque(empaque, 0, .08, 0, .98, .16, 1, "#2f1d17");
  bloque(empaque, 0, 2.82, 0, 1, .08, 1.02, laton);
  bloqueCapa(empaque, 0, .68, .48, .7, .82, .025, borgona);
  bloqueCapa(empaque, 0, 2.38, .48, .7, .56, .025, borgona);
  bloqueCapa(empaque, 0, 1.6, .48, .66, .72, .03, laton);
  bloqueCapa(empaque, 0, 1.6, .5, .56, .62, .03, "#24130f");
  for (const giro of [0, Math.PI / 4]) bloqueCapa(empaque, 0, 2.38, .505, giro ? .2 : .3, giro ? .2 : .3, .03, giro ? laton : luzCalida, true).rotation.z = giro + Math.PI / 4;
  for (const lado of [-1, 1]) bloque(empaque, lado * .19, 2.96, 0, .34, .15, .24, borgona).rotation.z = lado * .4;
  bloque(empaque, 0, 2.94, 0, .15, .17, .26, laton);
  huella(empaque, 0, 0, .98, 1);

  const LARGO_RAMPA = 1.18, INICIO_RAMPA = .47, CAIDA_RAMPA = .42, ALTO_SALIDA = 1.33;
  const rampa = grupo(empaque, 0, 0, INICIO_RAMPA);
  rampa.rotation.y = Math.atan2(-.22, 1.6);
  const caidaTolva = Math.atan2(CAIDA_RAMPA, LARGO_RAMPA), largoTabla = Math.hypot(CAIDA_RAMPA, LARGO_RAMPA);
  bloque(rampa, 0, ALTO_SALIDA - .04 - CAIDA_RAMPA / 2, LARGO_RAMPA / 2, .56, .06, largoTabla, nogalFino).rotation.x = caidaTolva;
  for (const x of [-.3, .3]) {
    bloque(rampa, x, ALTO_SALIDA + .03 - CAIDA_RAMPA / 2, LARGO_RAMPA / 2, .05, .16, largoTabla, laton).rotation.x = caidaTolva;
    bloque(rampa, x * .85, .5, LARGO_RAMPA * .7, .07, 1, .07, nogalFino);
  }
  huella(rampa, 0, LARGO_RAMPA / 2, .66, LARGO_RAMPA);

  const carro = grupo(sala, 7.08, 0, Z_EMPAQUE + 2.12);
  bloque(carro, 0, .29, 0, 1.12, .1, .94, nogalFino);
  for (const x of [-.4, .4]) for (const z of [-.45, .45]) {
    bloque(carro, x, .16, z, .32, .32, .08, "#2f1d17");
    bloque(carro, x, .16, z + Math.sign(z) * .045, .13, .13, .03, laton);
  }
  for (const z of [-.44, .44]) {
    bloque(carro, 0, .41, z, 1.12, .16, .06, nogalFino);
    bloque(carro, 0, .5, z, 1.12, .03, .08, laton);
  }
  // Boca abierta: el fondo oscuro oculta la caja cuando termina de caer.
  bloque(carro, -.1, .53, 0, .76, .4, .74, rojo);
  bloqueCapa(carro, -.1, .738, 0, .62, .02, .6, "#3d1720");
  for (const z of [-.35, .35]) bloque(carro, -.1, .77, z, .84, .13, .12, crema);
  for (const x of [-.47, .27]) bloque(carro, x, .77, 0, .12, .13, .6, crema);
  bloqueCapa(carro, -.1, .56, .38, .2, .07, .02, oro);
  bloqueCapa(carro, -.1, .56, .38, .07, .2, .02, oro);
  cajaRegalo(carro, .43, .34, .2, .25, "#345874", crema);
  cajaRegalo(carro, .43, .34, -.16, .28, verde, oro);
  huella(carro, 0, 0, 1.14, 1.06);
  const cajasEmpaque = [verde, "#345874", "#a74e42"].map((color, i) => cajaRegalo(rampa, 0, 0, 0, .4, color, i % 2 ? crema : oro));

  // Todos los juguetes comparten dos geometrías y tres acabados: se dibujan en unos pocos lotes instanciados.
  const JUGUETES = 20, separacion = largoGaleria / JUGUETES, VELOCIDAD_CINTA = .42;
  const catalogo = catalogoJuguetes(), bandejaFina = bandejaJuguete();
  const prisma = new T.CylinderGeometry(.5, .5, 1, 14).toNonIndexed();
  prisma.computeVertexNormals();
  const acabados = {
    mate: new T.MeshLambertMaterial({ color: "#e2e0dc" }),
    // Latón, cobre y lentes satinados: brillo ancho y contenido, sin reflejos quemados.
    metal: new T.MeshPhongMaterial({ color: "#e6e2da", specular: "#5a4c38", shininess: 26 }),
    luz: new T.MeshBasicMaterial({ color: "#c9c9c9" }),
  };
  extras.push(prisma, ...Object.values(acabados));
  const lotesJuguetes = (Object.keys(acabados) as Acabado[]).flatMap(acabado => [false, true].flatMap(cilindro => {
    const piezas = Array.from({ length: JUGUETES }, (_, k) => {
      const { piezas, gesto } = catalogo[k % catalogo.length];
      return [...bandejaFina.map(p => ({ ...p, gesto: undefined })), ...piezas.map(p => ({ ...p, gesto }))]
        .filter(p => p.acabado === acabado && p.cilindro === cilindro)
        // Las piezas sin giro propio llevan la escala ya aplicada: un producto menos por fotograma.
        .map(p => ({ juguete: k, gesto: p.gesto, giro: p.giro, escala: p.escala, color: p.color, base: p.giro ? p.base : p.base.clone().scale(p.escala) }));
    }).flat();
    if (!piezas.length) return [];
    const lote = new T.InstancedMesh(cilindro ? prisma : cubo, acabados[acabado], piezas.length);
    lote.instanceMatrix.setUsage(T.DynamicDrawUsage);
    lote.frustumCulled = false;
    piezas.forEach((p, i) => lote.setColorAt(i, p.color));
    galeria.add(lote);
    mallasInstanciadas.push(lote);
    return [{ lote, piezas }];
  }));
  // Sombra de contacto: una mancha suave bajo la bandeja y otra, más corta, bajo el juguete.
  const lienzoSombra = document.createElement("canvas");
  lienzoSombra.width = lienzoSombra.height = 64;
  const pinceladaSombra = lienzoSombra.getContext("2d");
  if (pinceladaSombra) {
    const difuminado = pinceladaSombra.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [punto, opacidad] of [[0, .62], [.55, .46], [1, 0]]) difuminado.addColorStop(punto, `rgba(20,9,6,${opacidad})`);
    pinceladaSombra.fillStyle = difuminado;
    pinceladaSombra.fillRect(0, 0, 64, 64);
  }
  const texSombra = new T.CanvasTexture(lienzoSombra);
  const matSombra = new T.MeshBasicMaterial({ map: texSombra, transparent: true, depthWrite: false });
  const planoSombra = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  extras.push(texSombra, matSombra, planoSombra);
  const sombrasJuguetes = new T.InstancedMesh(planoSombra, matSombra, JUGUETES * 2);
  sombrasJuguetes.instanceMatrix.setUsage(T.DynamicDrawUsage);
  sombrasJuguetes.frustumCulled = false;
  galeria.add(sombrasJuguetes);
  mallasInstanciadas.push(sombrasJuguetes);
  const formasSombra = [[1.02, .004, .7], [.62, ALTO_BANDEJA + .004, .42]].map(([ancho, y, fondo]) =>
    new T.Matrix4().makeScale(ancho, 1, fondo).setPosition(0, y, 0));
  const tablillas = new T.InstancedMesh(cubo, materialDe(laton), 90);
  tablillas.instanceMatrix.setUsage(T.DynamicDrawUsage);
  tablillas.frustumCulled = false;
  galeria.add(tablillas);
  mallasInstanciadas.push(tablillas);
  const [marcosJuguetes, gestosJuguetes] = [0, 1].map(() => Array.from({ length: JUGUETES }, () => new T.Matrix4()));
  const formaTablilla = new T.Matrix4().makeScale(.045, .02, .62).setPosition(0, -.01, 0);

  // Establo de los renos (derecha, detrás del trineo)
  const establo = grupo(fuera, 12.2, 0, -2.5);
  establo.rotation.y = -.13;
  bloque(establo, 0, 1.4, 0, 5.2, 2.8, 3.6, "#56302f");
  for (let i = 0; i < 9; i++) bloque(establo, -2.3 + i * .575, 1.4, 1.81, .04, 2.7, .02, "#3b2021");
  bloque(establo, 0, 1, 1.83, 1.8, 2, .06, "#3f2725");
  for (const lado of [-1, 1]) bloque(establo, 0, 1, 1.88, 2.62, .14, .04, "#fbf3e2").rotation.z = lado * Math.atan2(2, 1.8);
  bloque(establo, 0, 2.05, 1.88, 1.96, .14, .04, "#fbf3e2");
  for (const lado of [-1, 1]) bloque(establo, lado * .95, 1, 1.88, .14, 2.1, .04, "#fbf3e2");
  techoDosAguas(establo, 6, 4.2, 2.8, 2.2, 7, "#4a2e1b");
  bloque(establo, 0, 3.4, 2.1, .7, .55, .05, "#ffd77a", true);
  for (const lado of [-1, 1]) {
    bloque(establo, lado * 1.4, 2.1, 1.98, .18, .26, .18, "#ffd27a", true);
    bloque(establo, lado * 1.4, 2.27, 1.98, .24, .06, .24, "#2b2a2e");
  }
  for (const [x, z] of [[2.1, 2.3], [2.5, 2.9], [-2.2, 2.4]]) {
    bloque(establo, x, .3, z, .8, .6, .55, "#d9b45a");
    bloque(establo, x, .62, z, .82, .06, .57, "#f4f9ff");
  }
  { const luz = aMundo(establo, 0, 0, 3); charcoLuz(luz.x, luz.z, 3); }
  claros.push([12.2, -2.5, 4.6]);
  cerca(9.8, 0, 9.8, 2.4); cerca(9.8, 2.4, 11.2, 2.4); cerca(12.8, 2.4, 14.2, 2.4); cerca(14.2, 2.4, 14.2, 0);

  // Torre del Reloj del Polo Norte (izquierda, detrás del cartel) con la hora local del visitante
  const torre = grupo(fuera, -13.5, 0, 12.5);
  torre.userData.toque = "reloj";
  torre.rotation.y = Math.atan2(7 + 13.5, 36 - 12.5);
  for (let f = 0; f < 10; f++) {
    const extra = f === 0 ? .3 : 0;
    bloque(torre, 0, .35 + f * .7, 0, 2 + extra, .7, 2 + extra, f % 2 ? "#8a4a3a" : "#9b5442");
  }
  bloque(torre, 0, 3.6, 0, 2.3, .18, 2.3, "#f4f9ff");
  bloque(torre, 0, 7.05, 0, 2.4, .2, 2.4, "#5b3826");
  bloque(torre, 0, 2, 1.02, .5, .8, .05, "#ffd77a", true);
  const reloj = grupo(torre, 0, 5.4, 1.02);
  bloque(reloj, 0, 0, 0, 1.5, 1.5, .06, "#5b3826");
  bloque(reloj, 0, 0, .04, 1.3, 1.3, .04, "#fff6dc", true, "reloj");
  for (let h = 0; h < 12; h++) {
    const ang = h / 12 * Math.PI * 2;
    bloque(reloj, Math.sin(ang) * .52, Math.cos(ang) * .52, .08, h % 3 ? .05 : .08, h % 3 ? .1 : .16, .02, "#2b2a2e").rotation.z = -ang;
  }
  // Pivotes en el centro de la esfera. Las agujas apuntan a +Y a las doce.
  const manecillaHora = grupo(reloj, 0, 0, .11);
  bloque(manecillaHora, 0, .19, 0, .07, .38, .02, "#2b2a2e");
  const manecillaMinuto = grupo(reloj, 0, 0, .16);
  bloque(manecillaMinuto, 0, .27, 0, .045, .54, .02, "#2b2a2e");
  const segundero = grupo(reloj, 0, 0, .21);
  bloque(segundero, 0, .2, 0, .022, .66, .015, "#c9323b");
  const inicioReloj = inicioTorre(window.location.search);
  const fechaTorre = new Date();
  const leerHoraTorre = () => ahoraLocal(fechaTorre);
  function ponerEnHora() {
    // El reloj sigue avanzando aunque se suspenda el dibujo en una pestaña oculta.
    const segundos = segundosTorre(inicioReloj, performance.now(), leerHoraTorre);
    const vuelta = -2 * Math.PI;
    segundero.rotation.z = vuelta * (segundos % 60) / 60;
    manecillaMinuto.rotation.z = vuelta * (segundos % 3600) / 3600;
    manecillaHora.rotation.z = vuelta * (segundos % 43200) / 43200;
  }
  // Destello dorado de las agujas al tocar la torre
  const matDestelloReloj = traslucido("#ffd36b", 0);
  matDestelloReloj.blending = T.AdditiveBlending;
  for (const [g, largo, ancho] of [[manecillaHora, .38, .07], [manecillaMinuto, .54, .045]] as const) {
    const brillo = new T.Mesh(cubo, matDestelloReloj);
    brillo.scale.set(ancho * 2.4, largo * 1.15, .03);
    brillo.position.set(0, largo / 2, .02);
    g.add(brillo);
  }
  const chispasReloj = Array.from({ length: 10 }, (_, i) => {
    const m = new T.Mesh(cubo, matDestelloReloj);
    m.userData.angulo = i / 10 * Math.PI * 2;
    m.scale.setScalar(.001);
    reloj.add(m);
    return m;
  });
  let inicioCampanada = -1, golpesFiesta = 0;
  function repicar(fiesta?: Repique) {
    inicioCampanada = performance.now() + (fiesta?.espera ?? 0) * 1000;
    golpesFiesta = fiesta?.golpes ?? 0;
  }
  bloque(reloj, 0, 0, .16, .1, .1, .03, oro);
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) bloque(torre, dx * .95, 7.65, dz * .95, .25, 1.1, .25, "#5b3826");
  // Campana dorada colgada del tejado: gira sobre su yugo al repicar
  const campana = grupo(torre, 0, 8.1, 0);
  for (const [y, lado, alto] of [[-.08, .16, .16], [-.23, .36, .16], [-.42, .5, .24], [-.6, .72, .12]]) bloque(campana, 0, y, 0, lado, alto, lado, oro, true);
  bloque(campana, 0, -.72, 0, .16, .14, .16, "#8a5a1e");
  const brilloCampana = new T.Mesh(cubo, matDestelloReloj);
  brilloCampana.position.y = -.4;
  brilloCampana.scale.setScalar(.95);
  campana.add(brilloCampana);
  const luzTorre = new T.PointLight("#ffbe5c", 0, 12, 2);
  luzTorre.position.set(0, 7.4, 2.4);
  torre.add(luzTorre);

  // Luces de adviento: tres cornisas de ocho, repetidas en el frente y los costados. Se enciende una por día.
  const nivelesTorre = [2.74, 4.3, 6.62], carasTorre = 3;
  const totalLuces = nivelesTorre.length * LUCES_POR_NIVEL * carasTorre;
  const matAdviento = new T.MeshBasicMaterial(), matHaloAdviento = traslucido("#ffb84d", .3);
  matHaloAdviento.blending = T.AdditiveBlending;
  extras.push(matAdviento);
  const bombillasTorre = new T.InstancedMesh(cubo, matAdviento, totalLuces);
  const halosTorre = new T.InstancedMesh(cubo, matHaloAdviento, totalLuces);
  mallasInstanciadas.push(bombillasTorre, halosTorre);
  torre.add(bombillasTorre, halosTorre);
  nivelesTorre.forEach((y) => bloque(torre, 0, y + .13, 0, 2.12, .06, 2.12, "#5b3826"));
  let encendidasTorre = -1;
  function encenderTorre() {
    const encendidas = lucesDeAdviento(ahoraLocal());
    if (encendidas === encendidasTorre) return;
    encendidasTorre = encendidas;
    const tono = new T.Color(), pos = new T.Vector3(), giro = new T.Quaternion(), escala = new T.Vector3();
    for (let i = 0; i < totalLuces; i++) {
      const cara = i % carasTorre - 1, orden = Math.floor(i / carasTorre), prendida = orden < encendidas;
      const x = -.84 + orden % LUCES_POR_NIVEL * .24;
      pos.set(cara ? cara * 1.05 : x, nivelesTorre[Math.floor(orden / LUCES_POR_NIVEL)], cara ? -cara * x : 1.05);
      bombillasTorre.setMatrixAt(i, matrizParticula.compose(pos, giro, escala.setScalar(.12)));
      bombillasTorre.setColorAt(i, tono.set(prendida ? "#ffdc82" : "#33292a"));
      halosTorre.setMatrixAt(i, matrizParticula.compose(pos, giro, escala.setScalar(prendida ? .23 : 0)));
    }
    bombillasTorre.instanceMatrix.needsUpdate = halosTorre.instanceMatrix.needsUpdate = true;
    if (bombillasTorre.instanceColor) bombillasTorre.instanceColor.needsUpdate = true;
  }
  for (let k = 0; k < 5; k++) {
    const w = 2.6 - k * .5;
    bloque(torre, 0, 8.35 + k * .3, 0, w, .3, w, k % 2 ? "#9b2f35" : "#b8323d");
    bloque(torre, 0, 8.52 + k * .3, 0, w + .04, .06, w + .04, "#f4f9ff");
  }
  bloque(torre, 0, 10.1, 0, .12, .6, .12, oro);
  bloque(torre, 0, 10.45, 0, .22, .22, .22, "#ffe9a0", true);
  { const luz = aMundo(torre, 0, 0, 2.2); charcoLuz(luz.x, luz.z, 2.2); }
  claros.push([-13.5, 12.5, 2.8]);

  // Chocolatería del Polo, en el claro al este del establo.
  const fabrica = grupo(fuera, 18.75, 0, -3.6);
  fabrica.rotation.y = -.25;
  claros.push([18.75, -3.6, 3.7]);
  const cacao = "#4a241f", jengibre = "#cf8a55", glaseado = "#fffaf0", caramelo = "#b62f46";
  bloque(fabrica, 0, .15, 0, 5.4, .3, 4.05, cacao);
  bloque(fabrica, 0, 1.76, 0, 5, 2.94, 3.7, jengibre);
  for (let i = 0; i < 8; i++) {
    const ancho = 5.6 - i * .65;
    const y = 3.23 + i * .24;
    bloque(fabrica, 0, y + .105, 0, ancho, .21, 4.18, i % 2 ? cacao : "#693932");
    bloqueCapa(fabrica, 0, y + .226, 0, ancho + .08, .07, 4.28, nevado);
  }
  for (const x of [-2.35, 2.35]) {
    for (let i = 0; i < 10; i++) {
      bloque(fabrica, x, .145 + i * .315, 1.97, .27, .29, .3, i % 2 ? glaseado : caramelo);
    }
  }
  bloque(fabrica, 0, 1.13, 1.876, 1.06, 2.26, .12, glaseado);
  bloque(fabrica, 0, 1.025, 1.945, .85, 2.05, .08, cacao);
  bloque(fabrica, .29, 1, 2.003, .085, .085, .04, oro);
  const colorVentanasCacao = new T.Color("#ffc478");
  const luzVentanasCacao = new T.MeshBasicMaterial({ color: colorVentanasCacao });
  extras.push(luzVentanasCacao);
  const cristalesCacao = new T.InstancedMesh(cubo, luzVentanasCacao, 8);
  const matrizCristal = new T.Matrix4().makeScale(.43, .47, .035);
  let indiceCristal = 0;
  for (const x of [-1.45, 1.45]) {
    bloque(fabrica, x, 1.82, 1.87, 1.23, 1.31, .1, cacao);
    bloque(fabrica, x, 1.15, 1.98, 1.34, .13, .31, glaseado);
    for (const dx of [-.251, .251]) for (const dy of [-.269, .269]) {
      cristalesCacao.setMatrixAt(indiceCristal++, matrizCristal.setPosition(x + dx, 1.82 + dy, 1.933));
    }
  }
  fabrica.add(cristalesCacao);
  mallasInstanciadas.push(cristalesCacao);
  bloque(fabrica, 0, 2.57, 1.91, 4.67, .12, .16, glaseado);
  for (let i = 0; i < 13; i++) {
    bloque(fabrica, (i - 6) * .35, 2.83 + (i % 2) * .08, 1.91, .16, .16, .16,
      [glaseado, caramelo, "#739568"][i % 3]).rotation.z = Math.PI / 4;
  }

  // Taza de paredes escalonadas, con chocolate visible y asa hueca.
  bloque(fabrica, 0, 5.2, 0, 1.95, .12, 1.62, glaseado);
  bloque(fabrica, 0, 5.37, 0, 1.32, .25, 1.05, caramelo);
  bloque(fabrica, 0, 5.83, 0, 1.66, .74, 1.32, caramelo);
  bloque(fabrica, 0, 6.201, 0, 1.42, .04, 1.08, cacao);
  for (const z of [-.61, .61]) bloque(fabrica, 0, 6.25, z, 1.74, .14, .16, glaseado);
  for (const x of [-.785, .785]) bloque(fabrica, x, 6.25, 0, .16, .14, 1.05, glaseado);
  for (const y of [5.6, 6.02]) bloque(fabrica, 1.04, y, 0, .45, .14, .23, caramelo);
  bloque(fabrica, 1.285, 5.81, 0, .14, .56, .24, caramelo);
  for (const [x, y] of [[0, 5.84], [-.14, 5.98], [.14, 5.98], [0, 5.7]]) {
    bloque(fabrica, x, y, .674, .14, .14, .046, glaseado);
  }
  for (let i = 0; i < 5; i++) {
    bloque(fabrica, -1.68, 4.14 + i * .24, -.82, .63, .228, .64, i % 2 ? "#834539" : cacao);
  }
  bloque(fabrica, -1.68, 5.25, -.82, .8, .15, .81, glaseado);
  bloque(fabrica, -1.68, 5.332, -.82, .47, .045, .47, cacao);

  const vaporCacao = [[0, 6.25, 0], [-1.68, 5.36, -.82]].flatMap(([x, y, z], fuente) =>
    Array.from({ length: 4 }, (_, i) => {
      const cuboVapor = new T.Mesh(cubo, traslucido("#ffe6ca", .28));
      fabrica.add(cuboVapor);
      return { cuboVapor, x, y, z, fase: i / 4 + fuente * .13 };
    }));

  // El chocolatero sale por el costado libre con su bandeja y vuelve al caldero.
  const caldero = grupo(fabrica, 1.27, 0, 4.31);
  bloque(caldero, 0, .32, 0, .65, .56, .61, "#3c2b31");
  bloque(caldero, 0, .63, 0, .81, .13, .73, "#503442");
  bloque(caldero, 0, .703, 0, .66, .035, .58, "#713c29");
  const cucharon = grupo(caldero, 0, .68, 0);
  const mango = bloque(cucharon, .105, .26, 0, .075, .59, .075, "#bd8654");
  mango.rotation.z = -.36;
  bloque(cucharon, 0, .02, 0, .18, .09, .14, cacao);

  const origenCacao = aMundo(fabrica, 1.27, .23, 3.13);
  const chocolatero = personaje(origenCacao.x, origenCacao.z, false, "#975051");
  chocolatero.raiz.scale.setScalar(.76);
  chocolatero.raiz.rotation.y = fabrica.rotation.y;
  bloque(chocolatero.cuerpo, 0, 1.16, .294, .47, .43, .044, glaseado);
  bloque(chocolatero.cuerpo, 0, 1.13, .327, .14, .12, .028, caramelo);
  const bandejaCacao = grupo(chocolatero.cuerpo, 0, 1.04, .57);
  bloque(bandejaCacao, 0, 0, 0, .84, .075, .46, "#a76742");
  for (const x of [-.27, 0, .27]) {
    bloque(bandejaCacao, x, .077, 0, .17, .08, .22, jengibre);
    bloque(bandejaCacao, x, .125, .02, .09, .03, .09, glaseado);
  }
  let rutaCacao = new T.CurvePath<T.Vector3>();
  const paradasCacao = [origenCacao, aMundo(fabrica, 2.39, .23, 3.04), aMundo(fabrica, 2.39, .23, 4.24),
    new T.Vector3(18.65, .05, 6.9), new T.Vector3(18.18, .05, 9.97), new T.Vector3(12.42, .05, 9.01)];
  for (let i = 1; i < paradasCacao.length; i++) {
    const p = paradasCacao[i - 1], q = paradasCacao[i];
    rutaCacao.add(new T.LineCurve3(p, q));
    if (i > 1) sendero(p.x, p.z, q.x, q.z);
  }
  let largoRutaCacao = rutaCacao.getLength();
  const puntoCacao = new T.Vector3();

  function animarChocolateria(a: number) {
    for (const { cuboVapor, x, y, z, fase } of vaporCacao) {
      const k = (a * .44 + fase) % 1;
      cuboVapor.position.set(x + k * .39, y + .06 + k * 1.45, z + Math.sin(k * 5 + fase) * .1);
      cuboVapor.scale.setScalar(.1 + k * .24);
      cuboVapor.material.opacity = .32 * Math.sin(k * Math.PI);
    }
    const brillo = (.89 + .065 * Math.sin(a * 2.3) + .025 * Math.sin(a * 4.9)) * (.75 + nivelFaroles * .25);
    luzVentanasCacao.color.copy(colorVentanasCacao).multiplyScalar(brillo);

    const ida = largoRutaCacao / 1.45;
    const preparacion = 7, pausa = 1.4;
    const t = a % (preparacion + 2 * ida + pausa);
    const sirviendo = t >= preparacion && t < preparacion + ida + pausa;
    const removiendo = t < preparacion;
    const vuelta = t >= preparacion + ida + pausa;
    const u = T.MathUtils.clamp(vuelta ? 1 - (t - preparacion - ida - pausa) / ida : (t - preparacion) / ida, 0, 1);
    rutaCacao.getPoint(u, puntoCacao);
    chocolatero.raiz.position.copy(puntoCacao);

    const paso = u > 0 && u < 1 ? Math.sin(a * 10) : 0;
    chocolatero.piernas[0].rotation.x = paso * .45;
    chocolatero.piernas[1].rotation.x = -paso * .45;
    chocolatero.cuerpo.position.y = Math.abs(paso) * .045;
    chocolatero.brazos[0].rotation.x = sirviendo ? -.95 : paso * .28;
    chocolatero.brazos[1].rotation.x = removiendo ? -1.4 + Math.sin(a * 4) * .14 : sirviendo ? -.95 : -paso * .28;
    chocolatero.brazos[1].rotation.z = removiendo ? -.48 + Math.cos(a * 4) * .18 : 0;
    cucharon.rotation.y = removiendo ? a * 4 : 0;
    bandejaCacao.visible = sirviendo;
  }

  // Taller de juguetes, entre el andén y el lateral izquierdo de la Oficina.
  const juguetesSanta = grupo(fuera, -12.93, 0, 6.53);
  juguetesSanta.rotation.y = .32;
  juguetesSanta.scale.x = .92;
  claros.push([-12.93, 6.53, 3.75]);
  edificiosFijos.push(juguetesSanta);
  huella(juguetesSanta, 0, .03, 5.57, 3.98, "taller-juguetes");
  const pinoTaller = "#245749", rojoTaller = "#96373d", nogal = "#654033";
  bloque(juguetesSanta, 0, .14, 0, 5.57, .28, 3.98, nogal);
  bloque(juguetesSanta, 0, 1.72, -1.8, 5.36, 2.88, .23, "#85543b", false, "madera");
  for (const x of [-2.55, 2.55]) {
    bloque(juguetesSanta, x, 1.72, -.1, .24, 2.88, 3.63, "#a06b47", false, "madera");
    bloque(juguetesSanta, x, 1.64, 1.86, .22, 3.18, .23, rojoTaller);
  }
  for (const x of [-1.6, 1.6]) bloque(juguetesSanta, x, .58, 1.77, 1.92, .62, .24, "#935e42", false, "madera");
  bloque(juguetesSanta, 0, 2.88, 1.77, 5.12, .56, .24, "#a8724d", false, "madera");
  for (const x of [-2.33, -.65, .65, 2.33]) {
    bloque(juguetesSanta, x, 1.77, 1.76, .17, 1.87, .28, nogal);
  }
  // Vano real con su puerta: abre hacia dentro sobre las bisagras de la izquierda.
  bloque(juguetesSanta, 0, 2.47, 1.81, 1.13, .3, .24, pinoTaller);
  for (const x of [-.548, .548]) bloque(juguetesSanta, x, 1.3, 1.82, .034, 2.04, .22, pinoTaller);
  const puertaTaller = grupo(juguetesSanta, -.525, 0, 1.88);
  bloque(puertaTaller, .525, 1.3, 0, 1.04, 2.02, .08, "#37725a");
  for (const y of [.85, 1.75]) for (const z of [-.045, .045]) bloqueCapa(puertaTaller, .525, y, z, .72, .66, .014, pinoTaller);
  for (const z of [-.07, .07]) bloque(puertaTaller, .93, 1.2, z, .09, .09, .06, oro);
  // Lo que asoma al abrirla: fondo cálido y una repisa con juguetes.
  bloque(juguetesSanta, 0, 1.55, -1.64, 2.6, 1.9, .06, "#ffcf8c", true);
  for (const y of [1.05, 1.75]) {
    bloque(juguetesSanta, 0, y, -1.42, 2.4, .08, .4, nogal);
    [rojo, "#345874", crema, "#37725a", oro].forEach((color, i) => bloque(juguetesSanta, -.88 + i * .44, y + .17, -1.42, .24, .26, .24, color));
  }
  for (const x of [-1.49, 1.49]) {
    // Ventanales hundidos. La luz está detrás de los montantes y de los juguetes.
    bloque(juguetesSanta, x, 1.77, 1.48, 1.55, 1.65, .08, "#ffcf8c", true);
    bloque(juguetesSanta, x, 1.76, 1.91, .09, 1.82, .12, rojoTaller);
    bloque(juguetesSanta, x, 2.12, 1.9, 1.52, .08, .12, rojoTaller);
    bloque(juguetesSanta, x, .89, 1.91, 1.62, .14, .37, pinoTaller);
    cajaRegalo(juguetesSanta, x - .34, .96, 1.69, .29, rojo, oro);
    cajaRegalo(juguetesSanta, x + .35, .96, 1.68, .24, "#37725a", crema);
    bloque(juguetesSanta, x + .25, 1.09, 1.79, .11, .13, .14, "#854c36");
    const reflejo = aMundo(juguetesSanta, x, 0, 2.68);
    charcoLuz(reflejo.x, reflejo.z, 1.3);
  }
  bloque(juguetesSanta, 0, 3.1, 1.91, 5.48, .14, .27, pinoTaller);
  for (let i = 0; i < 8; i++) {
    const ancho = 5.93 - i * .69, y = 3.15 + i * .235;
    bloque(juguetesSanta, 0, y + .105, -.07, ancho, .21, 4.2, i % 2 ? nogal : rojoTaller);
    bloqueCapa(juguetesSanta, 0, y + .234, -.07, ancho + .075, .081, 4.28, nevado);
  }
  // Tragaluces elevados sobre el faldón frontal.
  bloque(juguetesSanta, 0, 4.38, 1.98, 1.43, .81, .36, pinoTaller);
  bloque(juguetesSanta, 0, 4.39, 2.178, 1.14, .58, .055, "#ffd27a", true);
  bloque(juguetesSanta, 0, 4.39, 2.224, .073, .66, .034, nogal);
  bloque(juguetesSanta, 0, 4.81, 2.03, 1.58, .14, .58, nevado);

  const placaJuguetes = document.createElement("canvas");
  placaJuguetes.width = 768;
  placaJuguetes.height = 128;
  const texturaJuguetes = texturaPixel(placaJuguetes);
  texturaJuguetes.colorSpace = T.SRGBColorSpace;
  rotular(texturaJuguetes, idioma => {
    const ctx = placaJuguetes.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#743a36";
    ctx.fillRect(0, 0, 768, 128);
    ctx.fillStyle = "#f9db9b";
    ctx.font = "bold 50px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(translate(idioma, "Taller de Juguetes de Santa"), 384, 66, 724);
  });
  const materialPlaca = new T.MeshBasicMaterial({ map: texturaJuguetes, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  extras.push(texturaJuguetes, materialPlaca);
  bloque(juguetesSanta, 0, 2.65, 1.92, 3.82, .53, .2, nogal);
  const placa = new T.Mesh(geoCartel, materialPlaca);
  placa.scale.set(2, 1.23, 1);
  placa.position.set(0, 2.65, 2.034);
  juguetesSanta.add(placa);

  // El canal nace en la fachada y desemboca en la caja de la carretilla.
  const salidaRampaX = -.92, salidaRampaZ = 2.44;
  const largoRampa = Math.hypot(salidaRampaX, salidaRampaZ);
  const rampaJuguetes = grupo(juguetesSanta, -2.22, 0, 1.91);
  rampaJuguetes.rotation.y = Math.atan2(salidaRampaX, salidaRampaZ);
  const inclinacionRampa = Math.atan2(1.41, largoRampa);
  const canal = grupo(rampaJuguetes, 0, 2.04, 0);
  canal.rotation.x = inclinacionRampa;
  const largoCanal = Math.hypot(largoRampa, 1.41);
  bloque(canal, 0, -.08, largoCanal / 2, .95, .16, largoCanal, nogal);
  for (const x of [-.45, .45]) {
    bloque(canal, x, .159, largoCanal / 2, .1, .324, largoCanal - .016, rojoTaller);
  }
  bloque(juguetesSanta, -2.22, 2.24, 1.92, .79, .61, .16, nogal);
  for (const z of [.87, 1.9]) {
    const h = 2.04 - z / largoRampa * 1.41;
    for (const x of [-.34, .34]) bloque(rampaJuguetes, x, h / 2, z, .15, h, .15, nogal);
  }
  barrera(rampaJuguetes, 0, 0, 1, largoRampa);
  const carroRegalos = grupo(rampaJuguetes, 0, 0, largoRampa + .57);
  bloque(carroRegalos, 0, .32, 0, 1.09, .14, 1.3, nogal);
  for (const x of [-.49, .49]) {
    bloque(carroRegalos, x, .52, 0, .11, .33, 1.3, pinoTaller);
    bloque(carroRegalos, x * .78, .47, .82, .115, .11, .63, nogal).rotation.x = -.15;
  }
  bloque(carroRegalos, 0, .46, .61, .88, .26, .1, pinoTaller);
  for (const x of [-.61, .61]) {
    bloque(carroRegalos, x, .265, -.24, .16, .48, .53, "#362b31");
    bloque(carroRegalos, x, .26, -.24, .18, .57, .34, "#362b31");
    bloque(carroRegalos, x * 1.16, .265, -.24, .06, .17, .17, oro);
  }
  cajaRegalo(carroRegalos, -.25, .4, .2, .35, "#345874", crema);
  cajaRegalo(carroRegalos, .23, .4, .3, .3, rojo, oro);
  volumen(carroRegalos);
  const regalosRampa = [rojo, "#345874", "#37725a"].map(color =>
    cajaRegalo(rampaJuguetes, 0, 0, 0, .34, color, oro));
  function deslizarRegalos(a: number) {
    regalosRampa.forEach((regalo, i) => {
      const t = (a + i * 1.4) % 4.2;
      const u = Math.min(1, (t / 1.22) ** 1.45);
      const caida = T.MathUtils.clamp((t - 1.22) / .34, 0, 1);
      regalo.visible = t < 1.56;
      regalo.position.set(0, 2.06 - u * 1.41 - caida * caida * .26, u * largoRampa + caida * .53);
      regalo.rotation.x = inclinacionRampa * (1 - caida);
    });
  }

  for (const [x, z, escala] of [[-16.65, 5.12, .86], [-9.5, 3.7, .71]]) {
    const pino = grupo(fuera, x, 0, z);
    pino.scale.setScalar(escala);
    claros.push([x, z, 1.25]);
    navegacion.circulo(x, z, 1.24 * escala);
    edificiosFijos.push(pino);
    bloque(pino, 0, .47, 0, .31, .94, .31, nogal);
    for (let i = 0; i < 4; i++) {
      const ancho = 1.72 - i * .37, y = .94 + i * .43;
      bloque(pino, 0, y, 0, ancho, .49, ancho, i % 2 ? "#31604b" : pinoTaller);
      bloque(pino, 0, y + .232, 0, ancho + .055, .09, ancho + .055, nevado);
      for (const lado of [-1, 1]) {
        bloque(pino, lado * ancho * .31, y - .06, lado * (ancho / 2 + .036), .11, .12, .09, "#ffd27a", true);
        bloque(pino, lado * (ancho / 2 + .033), y + .07, -lado * ancho * .26, .09, .12, .11, "#ffd27a", true);
      }
    }
  }
  const puertaJuguetes = aMundo(juguetesSanta, 0, .23, 2.72);
  // Todo el recorrido postal usa el eje Z de este grupo. La cota de la plaza
  // y cada peldaño son compartidos por la arquitectura y por el mensajero.
  const plazoletaPostal = new T.Vector3(-18.3, 0, 6.8);
  const salidaPostal = aMundo(estacion, 1.41, 0, 5.81);
  const dxPostal = plazoletaPostal.x - salidaPostal.x, dzPostal = plazoletaPostal.z - salidaPostal.z;
  const puente = grupo(fuera, salidaPostal.x, 0, salidaPostal.z);
  puente.rotation.y = Math.atan2(dxPostal, dzPostal);
  puente.userData.toque = "tren";
  const finPostal = Math.hypot(dxPostal, dzPostal);
  const peldaños = 14, huellaPostal = .39, cotaPlaza = .135;
  const desnivel = pisoPostal - cotaPlaza, alzada = desnivel / peldaños;
  const largoEscalera = peldaños * huellaPostal;
  const pieEscalera = finPostal - .82, rellano = pieEscalera - largoEscalera;
  const largoInclinado = Math.hypot(desnivel, largoEscalera);
  const pendientePostal = Math.atan2(desnivel, largoEscalera);
  // El tablero salva la vía en un solo vano: cara inferior a 3.62, cabús a 2.85.
  // Prolongar el umbral por debajo del suelo de la sala para cubrir el encuentro en diagonal.
  bloque(puente, 0, pisoPostal - .165, (rellano - .72) / 2, 1.85, .31, rellano + .72, broncePostal);
  bloque(puente, 0, pisoPostal + 2.36, rellano / 2, 1.94, .13, rellano, broncePostal);
  bloque(puente, 0, pisoPostal + 2.465, rellano / 2, 1.97, .09, rellano, nevado);
  const centroEscalera = rellano + largoEscalera / 2;
  const medioNivel = (pisoPostal + cotaPlaza) / 2;
  bloque(puente, 0, medioNivel + 2.36, centroEscalera, 1.94, .13, largoInclinado + .055, broncePostal).rotation.x = pendientePostal;
  bloque(puente, 0, medioNivel + 2.455, centroEscalera, 1.975, .08, largoInclinado, nevado).rotation.x = pendientePostal;
  bloque(puente, 0, cotaPlaza / 2, pieEscalera + .41, 1.8, cotaPlaza, .82, cantoPostal);
  for (let i = 0; i < peldaños; i++) {
    const z = rellano + (i + .5) * huellaPostal, y = pisoPostal - (i + 1) * alzada;
    bloque(puente, 0, y - .16, z, 1.68, .32, huellaPostal, nogalPostal);
    bloque(puente, 0, y - .025, z + .172, 1.71, .053, .051, latonPostal);
  }
  for (const lado of [-1, 1]) {
    const x = lado * .86;
    // Remate oblicuo en la puerta: cada lateral comienza en el plano de la fachada.
    const arranque = -x / Math.tan(puente.rotation.y - estacion.rotation.y);
    const centro = (arranque + rellano) / 2, largo = rellano - arranque;
    panelVidrio(puente, x, pisoPostal + 1.15, centro, .032, 2.29, largo);
    for (const [alto, color] of [[.13, latonPostal], [.93, latonPostal], [2.21, "#fff1c2"]] as const) {
      bloque(puente, x, pisoPostal + alto, centro, .1, .06, largo, color, alto > 2);
      bloque(puente, x, medioNivel + alto, centroEscalera, .1, .06, largoInclinado, color, alto > 2).rotation.x = pendientePostal;
    }
    for (let i = 0; i < 4; i++) {
      bloque(puente, x, pisoPostal + 1.15, arranque + largo * i / 4, .092, 2.32, .086, broncePostal);
    }
    // Cristal en paralelogramo: los extremos siguen verticales en los descansillos.
    const lateral = new T.Mesh(cubo, vidrioPostal);
    lateral.matrixAutoUpdate = false;
    lateral.matrix.set(.032, 0, 0, x, 0, 2.3, -desnivel, medioNivel + 1.15,
      0, 0, largoEscalera, centroEscalera, 0, 0, 0, 1);
    puente.add(lateral);
    for (let i = 0; i <= peldaños; i += 2) {
      const z = rellano + i * huellaPostal, y = pisoPostal - i * alzada;
      bloque(puente, x, y + 1.06, z, .11, 2.52, .085, broncePostal);
      if (i % 6 === 0) bloque(puente, x, y / 2, z, .145, y, .15, broncePostal);
    }
    bloque(puente, x, medioNivel - .21, centroEscalera, .15, .39, largoInclinado, broncePostal).rotation.x = pendientePostal;
  }

  // Pórtico de la torre de escaleras: vidrio entre los montantes del tramo alto.
  for (const lado of [-1, 1]) {
    const x = lado * .86;
    panelVidrio(puente, x, 1.07, rellano + huellaPostal * 3, .028, 1.84, huellaPostal * 6 - .16);
    bloque(puente, x, 1.99, rellano + huellaPostal * 3, .16, .08, huellaPostal * 6, latonPostal);
    bloque(puente, x, .13, rellano + huellaPostal * 3, .19, .26, huellaPostal * 6, broncePostal);
  }
  const correoPuente = duendePostal(puente, 0, pisoPostal, 0, "#265386");
  correoPuente.raiz.name = "mensajero-expreso";
  const sacoPuente = grupo(correoPuente.cuerpo, 0, 1.2, -.48);
  bloque(sacoPuente, 0, 0, 0, .74, .76, .46, "#c48b4c");
  bloque(sacoPuente, 0, .43, 0, .44, .14, .32, rojo);
  bloque(sacoPuente, 0, .56, 0, .53, .15, .41, "#e6b878");
  bloque(sacoPuente, 0, .05, -.24, .4, .24, .04, crema);
  bloque(sacoPuente, 0, .05, -.27, .1, .1, .035, rojo).rotation.z = Math.PI / 4;
  for (const lado of [-1, 1]) bloque(correoPuente.cuerpo, .3 * lado, 1.35, 0, .076, .45, .62, nogalPostal);

  // Puntos de paso privados: salida, rellano, escalones y plaza. No existe un agente
  // de navegación sobre las vías ni se consulta la red de caminos de la aldea.
  const rutaPostal = [{ z: -.83, y: pisoPostal, t: 0 }, { z: rellano, y: pisoPostal, t: (rellano + .83) / 2.15 }];
  for (let i = 1; i <= peldaños; i++) {
    rutaPostal.push({ z: rellano + i * huellaPostal, y: pisoPostal - i * alzada, t: rutaPostal[1].t + i * .29 });
  }
  const viajePostal = rutaPostal[peldaños + 1].t + .65;
  function alturaPeldaño(indice: number) {
    return pisoPostal - alzada * T.MathUtils.clamp(indice + 1, 0, peldaños);
  }
  rutaPostal.push({ z: finPostal, y: cotaPlaza, t: viajePostal });
  function animarTerminal(a: number) {
    const tramo = viajePostal + .68, reloj = (a + 2.3) % (2 * tramo);
    const vuelve = reloj >= tramo, fase = reloj % tramo;
    const tiempo = T.MathUtils.clamp(vuelve ? viajePostal - fase : fase, 0, viajePostal);
    let indice = 1;
    while (rutaPostal[indice].t < tiempo && indice < rutaPostal.length - 1) indice++;
    const p = rutaPostal[indice - 1], q = rutaPostal[indice];
    const avance = (tiempo - p.t) / (q.t - p.t);
    const z = T.MathUtils.lerp(p.z, q.z, avance);
    const escalon = p.y !== q.y;
    const y = T.MathUtils.lerp(p.y, q.y, escalon ? suavizar(avance, .06, .84) : avance);
    const gira = suavizar(fase, viajePostal + .05, viajePostal + .61);
    const huellas = (z - rellano) / huellaPostal;
    const paso = huellas * Math.PI;
    const enEscalera = suavizar(huellas, -1, .5) * (1 - suavizar(huellas, peldaños - .5, peldaños + 1));
    const marcha = suavizar(Math.min(tiempo, viajePostal - tiempo), 0, .34);
    correoPuente.raiz.position.set(0, y + .025 * Math.abs(Math.sin(paso)) * marcha, z);
    correoPuente.raiz.rotation.y = Math.PI * (vuelve ? 1 + gira : gira);
    correoPuente.cuerpo.rotation.x = .045 + .095 * enEscalera + .13 * Math.sin(Math.PI * gira);
    correoPuente.cabeza.rotation.x = vuelve ? .025 : .025 + .155 * enEscalera;
    for (let i = 0; i < 2; i++) {
      const signo = i ? 1 : -1;
      // Apoyo alterno: un pie se planta en el centro del peldaño mientras el otro pasa al siguiente.
      const base = Math.floor((huellas - i) / 2) * 2 + i;
      const vuelo = suavizar(huellas - base, 1, 2);
      const apoyo = base + .5 + 2 * vuelo;
      const alturaPie = T.MathUtils.lerp(alturaPeldaño(base), alturaPeldaño(base + 2), vuelo)
        + (enEscalera * .24 + .055) * Math.sin(Math.PI * vuelo) * marcha;
      const pierna = correoPuente.piernas[i], escala = correoPuente.raiz.scale.x;
      const alcance = (apoyo - huellas) * huellaPostal * marcha * (vuelve ? -1 : 1);
      const angulo = -Math.asin(T.MathUtils.clamp(alcance / (.665 * escala), -.8, .8));
      pierna.rotation.x = angulo;
      pierna.position.y = .76 + (alturaPie - y) / escala - .665 * (1 - Math.cos(angulo));
      correoPuente.brazos[i].rotation.x = -.32 - angulo;
      correoPuente.brazos[i].rotation.z = signo * .12;
    }
  }

  // Portón de recepción sobre la pared existente, separado de la salida de los juguetes.
  const puertaPostal = aMundo(juguetesSanta, -2.7, 0, 1.04);
  bloque(juguetesSanta, -2.706, 1.34, 1.04, .09, 2.28, 1.4, aceroPostal);
  for (const z of [.73, 1.35]) {
    bloque(juguetesSanta, -2.77, 1.32, z, .06, 2.06, .59, pinoTaller);
    bloque(juguetesSanta, -2.814, 1.85, z, .04, .52, .43, "#ffd77a", true);
  }
  bloque(juguetesSanta, -2.8, 2.43, 1.04, .19, .07, 1.49, latonPostal);
  bloque(juguetesSanta, -2.824, 1.15, 1.04, .055, .075, .35, latonPostal);
  function paseoPostal(desde: T.Vector3, hasta: T.Vector3, nivel: number) {
    const dx = hasta.x - desde.x, dz = hasta.z - desde.z, largo = Math.hypot(dx, dz);
    const tramo = grupo(fuera, desde.x, 0, desde.z);
    tramo.rotation.y = Math.atan2(dx, dz);
    const filas = Math.ceil(largo / .45), paso = largo / filas;
    const piedras = ["#7f828e", "#9898a1", "#aba7a8", "#9294a1"];
    bloque(tramo, 0, .023 + nivel, largo / 2, 1.6, .055, largo, "#515365");
    for (let i = 0; i < filas; i++) {
      const z = (i + .5) * paso;
      for (let j = 0; j < 3; j++) {
        bloque(tramo, (j - 1) * .47, .064 + nivel, z, .45, .048, paso - .022, piedras[(i * 3 + j * 2 + Math.floor(i / 3)) % 4]);
      }
      if (i % 3 === 1) for (const lado of [-1, 1]) {
        bloque(tramo, lado * .75, .083 + nivel, z, .055, .035, .26, "#ffd77a", true);
      }
    }
  }
  paseoPostal(plazoletaPostal, puertaPostal, .012);
  const RADIO_PLAZA = 2.2;
  const salidaPlaza = torre.position.clone().lerp(plazoletaPostal, RADIO_PLAZA / torre.position.distanceTo(plazoletaPostal));
  paseoPostal(salidaPlaza, plazoletaPostal, .024);

  // Carriles separados al menos .9 entre la farola y el estanque: la ida pega a la Oficina y la vuelta, al hielo.
  // Después cruzan ante el porche y pasan entre la caseta de chocolate y el trineo, hasta los regalos.
  const [repartoJuguetes, vueltaJuguetes] = [
    [[-10.35, 10.55], [-9.5, 11.4], [-7.7, 11.58], [-6.3, 11.5], [-5.2, 12.82], [-3.8, 12.82], [-2.3, 13.2], [-.93, 12.45], [.9, 12.2], [3.5, 12.4], [7.4, 12.4], [9.8, 11.9], [11.1, 10.8], [12, 10.76], [12.4, 10.4], [12.52, 9.95], [12.62, 9.6], [13.2, 9.02], [13.95, 8.9]],
    [[13.2, 9.02], [12.62, 9.6], [12.52, 9.95], [12.4, 10.4], [12, 10.76], [11.1, 10.8], [9.8, 11.9], [7.4, 12.4], [3.5, 12.4], [.9, 12.2], [-.93, 12.45], [-2.3, 13.5], [-3.8, 13.78], [-5.6, 13.78], [-6.9, 12.62], [-8.1, 12.5], [-9.75, 12.44], [-10.8, 11.6], [-11, 10.75]],
  ].map(carril => carril.map(([x, z]) => new T.Vector3(x, .05, z)));
  // Las losas del ramal conectan con el camino existente en el porche.
  sendero(puertaJuguetes.x, puertaJuguetes.z, -10.48, 10.31);
  sendero(-10.48, 10.31, -8.63, 11.96);
  const carpinteroExterior = duendeAndante(puertaJuguetes, repartoJuguetes.at(-1)!, "#a66a43", 44, 0, repartoJuguetes.slice(0, -1), vueltaJuguetes);
  bloque(carpinteroExterior.cuerpo, 0, 1.23, .3, .46, .5, .055, "#e5c59e");
  bloque(carpinteroExterior.cuerpo, 0, 1.17, .336, .27, .17, .03, nogal);
  /** Cajón abierto con un oso, una pelota y un robot asomando. */
  function cajonJuguetes(cajon: T.Object3D) {
    bloque(cajon, 0, .03, 0, .62, .06, .46, nogal);
    for (const z of [-.215, .215]) bloque(cajon, 0, .16, z, .62, .24, .04, "#b9824f");
    for (const x of [-.29, .29]) bloque(cajon, x, .16, 0, .04, .24, .4, "#a26a3e");
    bloque(cajon, -.15, .2, 0, .2, .28, .18, "#9a6642");
    bloque(cajon, -.15, .42, 0, .22, .19, .19, "#b57d50");
    bloque(cajon, -.15, .39, .1, .1, .07, .03, crema);
    for (const x of [-.23, -.07]) bloque(cajon, x, .53, 0, .07, .07, .06, "#9a6642");
    bloque(cajon, .08, .27, .08, .19, .19, .19, rojo);
    bloque(cajon, .08, .27, .08, .195, .05, .195, crema);
    bloque(cajon, .19, .25, -.09, .15, .24, .15, "#345874");
    bloque(cajon, .19, .43, -.09, .17, .12, .15, "#6fa8a2");
    bloque(cajon, .19, .52, -.09, .03, .07, .03, oro);
  }
  // Reparto por etapas: abre, entra, sale con juguetes, los deja junto a los regalos del trineo y vuelve.
  const turnoReparto = andantes.at(-1)!;
  turnoReparto.guion = true;
  turnoReparto.caja.clear();
  turnoReparto.caja.position.set(0, .98, .5);
  turnoReparto.caja.visible = false;
  cajonJuguetes(turnoReparto.caja);
  const cajonesEntregados = [[14.3, 8.36, .15], [13.74, 8.3, -.2]].map(([x, z, giro], i) => {
    const g = grupo(fuera, x, 0, z);
    g.rotation.y = giro;
    g.scale.setScalar(.72);
    g.visible = i > 0;
    cajonJuguetes(g);
    return { g, x, z };
  });
  const reparto = {
    fase: "abrir" as "abrir" | "entrar" | "dentro" | "salir" | "llevar" | "dejar" | "volver",
    reloj: 0, avance: 0, puerta: 0, entrega: 0,
    entrada: new T.CurvePath<T.Vector3>(),
  };
  const puntoReparto = new T.Vector3(), manosReparto = new T.Vector3();
  function animarReparto(a: number, paso: number) {
    const { d, caja, ruta, vuelta, objetivo } = turnoReparto;
    if (a <= 0) Object.assign(reparto, { fase: "abrir", reloj: 0, avance: 0, puerta: 0 });
    const { fase } = reparto, reloj = reparto.reloj += paso;
    const tramo = fase === "entrar" || fase === "salir" ? reparto.entrada : fase === "llevar" ? ruta : fase === "volver" ? vuelta! : undefined;
    const umbral = juguetesSanta.worldToLocal(puntoReparto.copy(d.raiz.position)).z;
    const pasar = (siguiente: typeof fase) => { reparto.fase = siguiente; reparto.reloj = reparto.avance = 0; };
    if (tramo) {
      const largo = tramo.getLength();
      const lejos = Math.hypot(d.raiz.position.x - objetivo.x, d.raiz.position.z - objetivo.z);
      reparto.avance = Math.min(largo, reparto.avance + paso * 1.5 * ritmoRuta(d.raiz.position, objetivo));
      const u = reparto.avance / largo;
      tramo.getPoint(fase === "salir" ? 1 - u : u, objetivo);
      if (u >= 1 && lejos < .18) pasar(fase === "entrar" ? "dentro" : fase === "salir" ? "llevar" : fase === "llevar" ? "dejar" : "abrir");
    } else if (fase === "abrir") {
      ruta.getPoint(0, objetivo);
      if (reloj > 1.1) pasar("entrar");
    } else if (fase === "dentro") {
      if (reloj > 3.4) pasar("salir");
    } else if (reloj > 2.1) {
      reparto.entrega++;
      pasar("volver");
    }
    const abierta = fase === "abrir" ? reloj > .4 : fase === "entrar" || fase === "salir" || (fase === "dentro" ? reloj > 2.7 : fase === "llevar" && reparto.avance < .5);
    reparto.puerta += (Number(abierta) - reparto.puerta) * (1 - Math.exp(-paso * 6));
    puertaTaller.rotation.y = 1.66 * reparto.puerta;

    // Al dejarlo, el cajón baja de las manos al suelo en arco; mientras recoge otro, el más antiguo ya se cargó en el trineo.
    const destino = cajonesEntregados[reparto.entrega % 2];
    const soltar = fase === "dejar" ? T.MathUtils.smoothstep(reloj, .35, 1.15) : 0;
    const inclinar = fase === "dejar" ? T.MathUtils.smoothstep(reloj, .1, .9) * (1 - T.MathUtils.smoothstep(reloj, 1.25, 1.9)) : 0;
    if (fase === "dejar") {
      if (caja.visible) caja.getWorldPosition(manosReparto);
      destino.g.visible = true;
      destino.g.scale.setScalar(.72);
      destino.g.position.set(T.MathUtils.lerp(manosReparto.x, destino.x, soltar), T.MathUtils.lerp(manosReparto.y, 0, soltar * soltar), T.MathUtils.lerp(manosReparto.z, destino.z, soltar));
    } else if (fase === "dentro" && reparto.entrega > 0) {
      const queda = 1 - T.MathUtils.smoothstep(reloj, .3, 1.2);
      destino.g.visible = queda > 0;
      destino.g.scale.setScalar(.72 * Math.max(.001, queda));
    }
    caja.visible = fase === "dentro" || fase === "salir" || fase === "llevar";

    const zancada = tramo && a > 0 ? Math.sin(reparto.avance * 6) : 0;
    d.piernas.forEach((pierna, i) => { pierna.rotation.x = (i ? 1 : -1) * zancada * .5; });
    const cargando = caja.visible ? 1 : fase === "dejar" ? 1 - T.MathUtils.smoothstep(reloj, 1.15, 1.8) : 0;
    const manija = fase === "abrir" ? Math.sin(Math.PI * T.MathUtils.clamp(reloj / 1.1, 0, 1)) : 0;
    d.brazos.forEach((brazo, i) => { brazo.rotation.x = -1.2 * cargando + (i ? -1 : 1) * zancada * .45 * (1 - cargando) - (i ? 0 : 1.45 * manija); });
    // El torso se dobla por la cadera para no separarse de las piernas.
    d.cuerpo.rotation.x = .5 * inclinar;
    d.cuerpo.position.set(0, CADERA * (1 - Math.cos(d.cuerpo.rotation.x)), -CADERA * Math.sin(d.cuerpo.rotation.x));
    d.raiz.position.copy(objetivo);
    const enTaller = fase === "entrar" || fase === "dentro" || fase === "salir";
    d.raiz.position.y = .05 + Math.abs(zancada) * .05 + (enTaller ? .23 * (1 - T.MathUtils.smoothstep(umbral, 1.95, 2.4)) : 0);
  }

  // Senderos hacia las cabañas y el establo
  sendero(-9.4, 9.4, puertaA.x, puertaA.z);
  sendero(puertaA.x, puertaA.z, puertaB.x, puertaB.z);
  sendero(puertaA.x - .5, puertaA.z - .5, puertaD.x, puertaD.z);
  sendero(8.6, 9.6, 12, 1);
  sendero(12.6, 3.4, 15.3, 4.6);

  // Camino principal de adoquines nevados: sale recto de los escalones del porche y sigue hasta el escritorio,
  // con cercas bajas simétricas a ambos lados y faroles cálidos (sin luces puntuales extra, solo brillo y charcos de luz).
  {
    const tramosCamino: [number, number, number, number][] = [[1.2, 11.45, 1.2, 13.4], [1.2, 13.4, inicioMensajeroX, 22.7]];
    const ANCHO = 2;
    const piedras = ["#8f8b93", "#9c97a0", "#85818a", "#a5a0a8"];
    tramosCamino.forEach(([x0, z0, x1, z1], n) => {
      const largo = Math.hypot(x1 - x0, z1 - z0);
      const tramo = grupo(fuera, x0, n * .012, z0);
      tramo.rotation.y = Math.atan2(x1 - x0, z1 - z0);
      bloque(tramo, 0, .02, largo / 2, ANCHO + .1, .06, largo + .2, "#5e5a62");
      const filas = Math.round(largo / .44);
      for (let f = 0; f < filas; f++) {
        const z = (f + .5) * largo / filas, desfase = f % 2 ? .25 : 0;
        for (let c = -2; c <= 2; c++) {
          const x = (c + desfase) * .46;
          if (Math.abs(x) > ANCHO / 2 - .12) continue;
          const k = f * 5 + c + n * 7;
          bloqueCapa(tramo, x, .089, z, .4, .08, .36, piedras[T.MathUtils.euclideanModulo(k * 7 + 3, 4)]);
          if ((k * 3) % 7 === 0) bloqueCapa(tramo, x + .05, .14, z, .2, .03, .16, "#f4f7fb");
        }
      }
      for (const lado of [-1, 1]) {
        for (let z = .3; z < largo; z += .9) {
          // El remate bajo del porche se pisa igual que el escalón. Las barandillas
          // del tramo diagonal sí limitan la circulación.
          if (n > 0) huella(tramo, lado * (ANCHO / 2 + .14), z, .3, .95);
          bloque(tramo, lado * (ANCHO / 2 + .14), .08, z, .3, .12 + Math.abs(Math.sin(z * 2.1)) * .07, .95, "#f4f9ff");
        }
      }
      claros.push([(x0 + x1) / 2, (z0 + z1) / 2, largo / 2 + 1.2]);
    });
    // Cercas y faroles a lo largo del tramo diagonal, iguales a izquierda y derecha
    const [x0, z0, x1, z1] = tramosCamino[1];
    const largo = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / largo, nz = -(x1 - x0) / largo;
    const punto = (t: number, lado: number, d: number) => [x0 + (x1 - x0) * t + lado * nx * d, z0 + (z1 - z0) * t + lado * nz * d] as const;
    for (const lado of [-1, 1]) {
      const [ax, az] = punto(.08, lado, 1.4), [bx, bz] = punto(.85, lado, 1.4);
      cerca(ax, az, bx, bz);
      for (const t of [.3, .85]) {
        const [fx, fz] = punto(t, lado, 1.85);
        const farolito = grupo(fuera, fx, 0, fz);
        navegacion.circulo(fx, fz, .155);
        bloque(farolito, 0, .06, 0, .3, .12, .3, "#f4f9ff");
        bloque(farolito, 0, .85, 0, .1, 1.7, .1, bronce);
        bloque(farolito, 0, 1.72, 0, .3, .05, .3, bronce);
        bloque(farolito, 0, 1.92, 0, .2, .32, .2, "#ffd27a", true);
        for (const dx of [-1, 1]) for (const dz of [-1, 1]) bloque(farolito, dx * .1, 1.92, dz * .1, .03, .36, .03, bronce);
        bloque(farolito, 0, 2.12, 0, .3, .06, .3, bronce);
        bloque(farolito, 0, 2.18, 0, .22, .05, .22, nevado);
        const brillo = new T.Mesh(cubo, matBrilloCamino);
        brillo.position.set(0, 1.92, 0);
        brillo.scale.setScalar(.62);
        farolito.add(brillo);
        charcoLuz(fx, fz, 1.7);
      }
    }
  }



  // Todos los postes y travesaños comparten el sistema de coordenadas de la cerca.
  const matricesCerca = new Map<T.Material, T.Matrix4[]>();
  for (const pieza of cercas.children) {
    if (!(pieza instanceof T.Mesh)) continue;
    pieza.updateMatrix();
    const matrices = matricesCerca.get(pieza.material);
    if (matrices) matrices.push(pieza.matrix);
    else matricesCerca.set(pieza.material, [pieza.matrix]);
  }
  cercas.clear();
  for (const [material, matrices] of matricesCerca) {
    const lote = new T.InstancedMesh(cubo, material, matrices.length);
    matrices.forEach((matriz, i) => lote.setMatrixAt(i, matriz));
    lote.computeBoundingSphere();
    cercas.add(lote);
    mallasInstanciadas.push(lote);
  }
  // Más duendes yendo y viniendo
  // Desde el corral del establo, saliendo por la puerta de la cerca, hasta las pilas de regalos.
  duendeAndante(new T.Vector3(12, .05, 1.2), new T.Vector3(14.1, .05, 7.6), "#8e5751", 14, 5);
  duendeAndante(new T.Vector3(puertaA.x, .05, puertaA.z), new T.Vector3(puertaB.x, .05, puertaB.z), "#397d76", 13, 2);

  // Zorros árticos cerca de los pinos de la izquierda
  const zorros = [[-17.5, 20, 0], [-18.5, 10, 3]].map(([x, z, fase]) => {
    const g = grupo(fuera, x, 0, z);
    const cuerpo = grupo(g, 0, 0, 0);
    bloque(cuerpo, 0, .38, 0, .34, .3, .7, "#f2f4f7");
    bloque(cuerpo, 0, .55, .42, .3, .28, .3, "#f2f4f7");
    bloque(cuerpo, 0, .5, .62, .14, .12, .16, "#f2f4f7");
    bloque(cuerpo, 0, .52, .71, .06, .06, .04, "#2c2730");
    for (const lado of [-1, 1]) {
      bloque(cuerpo, lado * .1, .74, .42, .08, .16, .06, "#f2f4f7");
      bloque(cuerpo, lado * .07, .6, .58, .03, .03, .02, "#2c2730");
      for (const dz of [-.25, .25]) bloque(cuerpo, lado * .11, .12, dz, .08, .26, .08, "#e8ebef");
    }
    const cola = grupo(cuerpo, 0, .45, -.35);
    bloque(cola, 0, .05, -.25, .2, .18, .5, "#ffffff");
    claros.push([x, z, 2]);
    return { g, cuerpo, cola, x, z, fase };
  });

  // Circuito por los claros de la aldea. Solo reserva sitio al plantar pinos: Blacky no cabe por todo él.
  const circuitoClaros = [
    [4.07,14.65], [3.65,16.5], [5.2,18.25], [7.9,17.6], // oso
    [7.55,13.6], [7.65,11.55], [8.83,10.25], [8.85,7.2], [11.7,5.8], // chocolate
    [13.9,4.1], [15.15,1.8], [15.5,-2.5], [14,-6.45], // establo e iglú
    [9,-7.8], [0,-7.4], [-9,-7.5], [-12,-6], // detrás del taller
    [-12,-2], [-15,-.9], [-18.2,3], [-18.1,7.65], // cabañas y estación
    [-15.2,9.4], [-11.6,10.81], [-10.6,11.9], [-9,12.27], [-7.12,11.55], // torre y estanque
    [-6,14.2], [-4.5,16.8], [-2.9,15.4], [-2.3,13], // buzón
    [0,12.3], [2.8,12.25], [4.1,13],
  ].map(([x,z]) => new T.Vector3(x, 0, z));
  // Patrulla de Blacky: ida y vuelta por el porche entre la plaza del buzón y la del oso.
  // Evita el pasillo de la farola, donde no cabe a la vez que un duende.
  const paradasBlacky = [
    [4.07,14.65], [3.65,16.5], [5.2,18.25], [7.9,17.6], [7.55,13.6], [7.65,11.55], [5.2,11.9], // oso y chocolate
    [2.8,12.1], [.3,11.95], [-.9,12.4], [-1.3,13], [-2.3,13.5], [-2.75,15.1], [-3.6,16.6], // porche y buzón
    [-5.2,15.9], [-5.2,19.4], [-4.3,21], [-3.6,17.6], // estanque y letrero
    [-2.75,15.1], [-2.3,13.5], [-1.3,13], [-.9,12.4], [.3,11.95], [2.8,12.1], [4.1,13],
  ].map(([x,z]) => new T.Vector3(x, 0, z));
  // En escritorio sale junto al estanque, fuera del texto de portada.
  // El encuadre estrecho muestra mejor el tramo junto al oso.
  if (!matchMedia(pantallaMovil).matches && host.clientWidth > host.clientHeight) {
    const inicioEstanque = paradasBlacky.findIndex(p => p.x === -5.2 && p.z === 15.9);
    paradasBlacky.push(...paradasBlacky.splice(0, inicioEstanque));
  }
  const bosqueBlacky = new T.CatmullRomCurve3(circuitoClaros, true);
  for (const punto of bosqueBlacky.getSpacedPoints(Math.ceil(bosqueBlacky.getLength()))) {
    claros.push([punto.x, punto.z, .65]);
  }

  // Pinos nevados agrupados en el borde, con alturas variadas
  claros.push([-15, -4, 3.4], [-9.8, 13.6, 3], [-9.7, 16.5, 3.8], [-11.6, 9.4, 1.8], [-14, 18, 1.8],
    // Explanada de juegos: sin pinos que corten la vista desde la portada.
    [-12.5, 20.6, 2.4],
    [16.2, 3.2, 3], [10.6, 9.2, 2.2], [11.2, 24.6, 1.6]);
  // Pinos con silueta natural: tronco visible, copa cónica dentada con ramas irregulares
  // y nieve en las puntas. Dos plantillas instanciadas para que cientos de bloques cuesten pocas llamadas.
  type PiezaPino = { matriz: T.Matrix4; material: T.MeshLambertMaterial | T.MeshBasicMaterial };
  const ejeY = new T.Vector3(0, 1, 0);
  function plantillaPino(semilla: number, niveles: number): PiezaPino[] {
    const piezas: PiezaPino[] = [];
    const pieza = (x: number, y: number, z: number, w: number, h: number, d: number, material: PiezaPino["material"], ry = 0) =>
      piezas.push({ matriz: new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(ejeY, ry), new T.Vector3(w, h, d)), material });
    pieza(0, .06, 0, 3.2, .3, 3, matMonticulo);
    pieza(0, .55, 0, .42, 1.1, .42, materialDe("#6b4630"));
    pieza(0, .2, 0, .58, .25, .58, materialDe("#5a3a26"), .4);
    for (let k = 0; k < niveles; k++) {
      const f = k / niveles, y = 1.15 + k * .62, radio = 2.9 * (1 - f) + .4;
      const tono = materialDe(k % 2 ? "#2f5d4c" : "#24493d"), tono2 = materialDe(k % 2 ? "#24493d" : "#2f5d4c");
      pieza(0, y, 0, radio, .7, radio, tono, semilla * .3);
      pieza(0, y - .05, 0, radio * .86, .62, radio * .86, tono2, semilla * .3 + Math.PI / 4);
      pieza(0, y + .33, 0, radio * .58, .08, radio * .58, materialDe("#e9f1f7"), semilla + k);
      for (let b = 0; b < 3; b++) {
        const ang = b * 2.1 + k * 1.3 + semilla, largo = radio * .5 * (.85 + .3 * Math.sin(k * 3.1 + b + semilla));
        pieza(Math.cos(ang) * largo, y - .22, Math.sin(ang) * largo, .5, .3, .5, tono, -ang);
        pieza(Math.cos(ang) * largo, y - .04, Math.sin(ang) * largo, .44, .08, .44, materialDe("#f2f7fb"), -ang);
      }
    }
    const cima = 1.15 + niveles * .62;
    pieza(0, cima, 0, .32, .6, .32, materialDe("#2f5d4c"));
    pieza(0, cima + .34, 0, .34, .1, .34, materialDe("#f4f9ff"));
    return piezas;
  }
  const plantillasPino = [plantillaPino(0, 6), plantillaPino(2.3, 7)];
  // Un lote por zona permite descartar bosques enteros fuera de cámara.
  // Los montículos conservan su material emisivo y el follaje su color por cubo.
  const corteza = materialDe("#ffffff");
  function plantarBosque(arboles: { matriz: T.Matrix4; piezas: PiezaPino[] }[]) {
    if (!arboles.length) return;
    const cantidad = arboles.reduce((n, arbol) => n + arbol.piezas.length - 1, 0);
    const ramas = new T.InstancedMesh(cubo, corteza, cantidad);
    const nieve = new T.InstancedMesh(cubo, matMonticulo, arboles.length);
    const total = new T.Matrix4();
    let indice = 0;
    arboles.forEach(({ matriz, piezas }, i) => {
      for (const pieza of piezas) {
        total.multiplyMatrices(matriz, pieza.matriz);
        if (pieza.material === matMonticulo) nieve.setMatrixAt(i, total);
        else {
          ramas.setColorAt(indice, pieza.material.color);
          ramas.setMatrixAt(indice++, total);
        }
      }
    });
    for (const lote of [ramas, nieve]) {
      lote.castShadow = true;
      lote.computeBoundingSphere();
      escena.add(lote);
      mallasInstanciadas.push(lote);
    }
  }
  const bosques: [number, number, number][] = [
    [-17, 23, 7], [-24, 15, 6], [-28, 2, 6], [-27, -10, 5], [-14, -17, 6], [-4, -17, 5], [6, -17, 5], [16, -15, 6],
    [24, -1, 5], [26, 10, 5], [20, 20, 6], [17, 31, 4], [-19, 32, 4], [30, 24, 4], [-34, 22, 5], [-33, -4, 4],
  ];
  const matrizRama = new T.Matrix4();
  const localPino = new T.Vector3();
  bosques.forEach(([cx, cz, n], ci) => {
    const arboles: { matriz: T.Matrix4; piezas: PiezaPino[] }[] = [];
    for (let j = 0; j < n; j++) {
      const ang = j * 2.4 + ci, rad = (.8 + (j * 1.7 % 3.2)) * 1.4;
      const x = cx + Math.cos(ang) * rad, z = cz + Math.sin(ang) * rad;
      if (x > -10.5 && x < 11 && z > -7) continue;            // centro de la aldea, camino y trineo
      if (z > 27 && Math.abs(x) < 15) continue;               // no tapar el primer plano de la cámara
      if (claros.some(([qx, qz, qr]) => Math.hypot(x - qx, z - qz) < qr + 1.2)) continue;
      const semilla = Math.abs(Math.sin(x * 12.9898 + z * 78.233));
      const escala = (.65 + ((j * 7 + ci * 3) % 6) * .13) * (.92 + semilla * .16);
      const matriz = new T.Matrix4().compose(
        new T.Vector3(x, -.18, z), new T.Quaternion().setFromAxisAngle(ejeY, semilla * Math.PI * 2),
        new T.Vector3(escala * (.95 + semilla * .1), escala, escala * (1.05 - semilla * .1)));
      const piezas = plantillasPino[semilla > .5 ? 1 : 0];
      // Despejar únicamente el volumen visual de la nave. Conservar las cajas del
      // bosque tras la barrera de la vía para no modificar la navegación existente.
      estacion.worldToLocal(localPino.set(x, -.18, z));
      if (localPino.x < -3.5 || localPino.x > 2 || localPino.z < -18.6 || localPino.z > 8.8) {
        arboles.push({ matriz, piezas });
      }
      for (const pieza of piezas) {
        // Las ramas bajas también ocupan espacio. Las copas altas dejan paso debajo.
        limites.min.set(-.5, -.5, -.5);
        limites.max.set(.5, .5, .5);
        limites.applyMatrix4(matrizRama.multiplyMatrices(matriz, pieza.matriz));
        if (limites.min.y > 1.9) continue;
        navegacion.caja({ minX: limites.min.x, minZ: limites.min.z, maxX: limites.max.x, maxZ: limites.max.z });
      }
    }
    plantarBosque(arboles);
  });

  // Bastones de caramelo, letrero y muñecos de nieve
  function baston(x: number, z: number, alto: number) {
    navegacion.circulo(x, z, .215);
    if (alto < 2.7) huella(fuera, x + .3, z, .9, .3);
    const g = grupo(fuera, x, 0, z);
    const n = Math.round(alto / .3);
    for (let i = 0; i < n; i++) bloque(g, 0, i * .3, 0, .3, .3, .3, i % 2 ? "#f8f4e8" : "#c9323b");
    [[0, 0, 0], [.3, 0, 1], [.6, 0, 0], [.6, -.3, 1]].forEach(([dx, dy, k]) => {
      bloque(g, dx, n * .3 + dy, 0, .3, .3, .3, k ? "#f8f4e8" : "#c9323b");
    });
  }
  baston(-14.4, 17.1, 1.8); baston(-13.7, 18.4, 1.8);

  // Plazoleta de la Torre del Reloj: adoquines nevados y un banco que mira al lago, orientados como la torre.
  {
    const plaza = grupo(fuera, torre.position.x, 0, torre.position.z);
    plaza.rotation.y = torre.rotation.y;
    for (let i = -6; i <= 6; i++) {
      const z = i * .33, w = 2 * Math.sqrt(RADIO_PLAZA ** 2 - (Math.abs(z) + .1) ** 2);
      bloqueCapa(plaza, 0, .02, z, w, .06, .33, "#5e5a62");
    }
    const piedras = ["#8f8b93", "#9c97a0", "#85818a", "#a5a0a8"];
    [[1.3, 15], [1.66, 19], [2.02, 23]].forEach(([radio, n], anillo) => {
      for (let i = 0; i < n; i++) {
        const ang = (i + anillo * .5) / n * Math.PI * 2, x = Math.sin(ang) * radio, z = Math.cos(ang) * radio;
        if (Math.max(Math.abs(x), Math.abs(z)) < 1.22) continue;
        const k = i * 7 + anillo * 3;
        bloqueCapa(plaza, x, .07, z, .46, .08, .3, piedras[k % 4]).rotation.y = ang;
        if (k % 5 < 2) bloqueCapa(plaza, x, .125, z, .28, .035, .17, "#f4f7fb").rotation.y = ang + .2;
      }
    });

    // Banco de nogal y latón, de espaldas a la torre
    const banco = grupo(plaza, .05, .1, 1.5);
    for (const [y, z] of [[.4, -.12], [.4, .03], [.4, .18]]) bloque(banco, 0, y, z, 1.4, .06, .13, nogal);
    for (const y of [.58, .76]) bloque(banco, 0, y, -.225 - (y - .58) * .2, 1.4, .13, .05, nogal);
    bloque(banco, 0, .865, -.265, 1.44, .04, .08, laton);
    bloque(banco, 0, .9, -.265, 1.2, .035, .1, nevado);
    for (const lado of [-1, 1]) {
      bloque(banco, lado * .62, .185, .18, .06, .37, .06, laton);
      bloque(banco, lado * .62, .43, -.225, .06, .86, .06, laton);
      bloque(banco, lado * .72, .6, -.02, .07, .05, .44, nogal);
      bloque(banco, lado * .72, .49, .17, .05, .2, .05, laton);
    }
    huella(banco, 0, 0, 1.5, .6);

    // Farol bajo: solo material luminoso y halo, sin otra luz puntual
    const farol = grupo(plaza, -1.12, .1, 1.5);
    bloque(farol, 0, .04, 0, .26, .08, .26, bronce);
    bloque(farol, 0, .24, 0, .08, .34, .08, bronce);
    bloque(farol, 0, .43, 0, .24, .04, .24, laton);
    bloque(farol, 0, .58, 0, .17, .26, .17, "#ffcf7a", true);
    for (const x of [-1, 1]) for (const z of [-1, 1]) bloque(farol, x * .1, .58, z * .1, .03, .26, .03, bronce);
    bloque(farol, 0, .73, 0, .28, .05, .28, bronce);
    bloque(farol, 0, .78, 0, .18, .05, .18, nevado);
    const brillo = new T.Mesh(cubo, matBrilloFarol);
    brillo.position.y = .58;
    brillo.scale.setScalar(.31);
    farol.add(brillo);
    const suelo = aMundo(farol, 0, 0, .3);
    charcoLuz(suelo.x, suelo.z, 1.5);

    for (const [x, z, e] of [[1.72, .1, 1], [-1.55, .62, .88]]) {
      const arbusto = grupo(plaza, x, .08, z);
      arbusto.scale.setScalar(e);
      arbusto.rotation.y = x;
      bloque(arbusto, 0, .15, 0, .56, .3, .5, "#24493d");
      bloque(arbusto, .06, .36, -.02, .42, .2, .38, "#2f5d4c");
      bloque(arbusto, -.17, .29, .13, .2, .16, .2, "#2f5d4c");
      bloque(arbusto, .06, .48, -.02, .36, .06, .32, nevado);
      bloque(arbusto, -.17, .385, .13, .18, .04, .18, nevado);
      for (const [bx, by, bz] of [[.2, .22, .26], [-.1, .14, .26], [.29, .2, -.05]]) bloque(arbusto, bx, by, bz, .06, .06, .06, "#c9323b");
    }
  }

  // Compacto y pegado a la base de la torre: no tapa el lago ni a quien juega en él.
  const rotulo = grupo(fuera, -14.2, 0, 14.75);
  rotulo.rotation.y = .42;
  rotulo.scale.setScalar(.6);
  // Mástil oscuro con anillas y remate de latón; flechas de nogal fileteadas (sin el cartel de POLO NORTE)
  const NOGAL_FLECHA = "#5a3524";
  bloque(rotulo, 0, .1, 0, .7, .2, .6, "#f4f9ff");
  bloque(rotulo, 0, .27, 0, .36, .16, .36, bronce);
  bloque(rotulo, 0, 2.1, 0, .16, 3.9, .16, bronce);
  for (const y of [.39, 1.36, 2.65, 3.94]) bloque(rotulo, 0, y, 0, .22, .07, .22, laton);
  bloque(rotulo, 0, 4.09, 0, .1, .1, .1, bronce);
  const remate = bloque(rotulo, 0, 4.26, 0, .22, .22, .22, laton);
  remate.rotation.set(Math.PI / 4, 0, Math.PI / 4);
  const flechasRotulo: [string, number, number][] = [["Taller de Santa", 3.6, -1], ["Expreso Polar", 2.98, -1], ["Establo", 2.32, 1], ["Chocolatería", 1.7, 1]];
  for (const [etiqueta, y, sentido] of flechasRotulo) {
    const flecha = grupo(rotulo, 0, y, .14);
    flecha.scale.x = sentido;
    bloque(flecha, 1.02, 0, 0, 1.9, .4, .08, NOGAL_FLECHA);
    const punta = bloque(flecha, 1.97, 0, 0, .29, .29, .075, laton);
    punta.rotation.z = Math.PI / 4;
    for (const y of [-.2, .2]) bloque(flecha, 1.02, y, .005, 1.92, .035, .1, laton);
    bloque(flecha, 1.02, .235, 0, 1.7, .035, .1, nevado);
    const lienzoFlecha = document.createElement("canvas");
    lienzoFlecha.width = 512; lienzoFlecha.height = 104;
    const tex = texturaPixel(lienzoFlecha);
    rotular(tex, idioma => {
      const c2 = lienzoFlecha.getContext("2d");
      if (!c2) return;
      const texto = translate(idioma, etiqueta);
      c2.fillStyle = NOGAL_FLECHA; c2.fillRect(0, 0, 512, 104);
      c2.fillStyle = "#ffe9b8"; c2.textAlign = "center"; c2.textBaseline = "middle";
      let tam = 58;
      do c2.font = `700 ${tam}px Georgia, serif`;
      while (c2.measureText(texto).width > 470 && (tam -= 2) > 24);
      c2.fillText(texto, 256, 55);
    });
    tex.colorSpace = T.SRGBColorSpace;
    const mat = new T.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    extras.push(tex, mat);
    const cartel = new T.Mesh(geoCartel, mat);
    // La flecha se refleja con scale.x; el cartel se compensa para que el texto siempre se lea al derecho.
    cartel.scale.x = sentido;
    cartel.position.set(1.02, 0, .052);
    flecha.add(cartel);
  }

  function muneco(x: number, z: number, e: number, ry: number) {
    navegacion.circulo(x, z, .72 * e);
    const g = grupo(fuera, x, 0, z);
    g.scale.setScalar(e); g.rotation.y = ry;
    bloque(g, 0, .45, 0, 1, .9, 1, nevado);
    bloque(g, 0, 1.2, 0, .72, .65, .72, nevado);
    bloque(g, 0, .95, 0, .8, .14, .8, rojo);
    bloque(g, 0, 1.2, .4, .12, .12, .26, "#f99a47");
    for (const lado of [-1, 1]) {
      bloque(g, lado * .16, 1.3, .37, .08, .08, .04, "#33333b");
      bloque(g, lado * .62, 1.0, 0, .5, .06, .06, madera).rotation.z = lado * .5;
    }
    bloque(g, 0, 1.55, 0, .9, .1, .9, "#30343a");
    bloque(g, 0, 1.8, 0, .55, .4, .55, "#30343a");
  }
  muneco(11.2, 24.6, .55, -.9);

  // ---- Techo a dos aguas escalonado (voxel), con el frente abierto tipo diorama ----
  const ALERO = 8.6, CUMBRE = 4.2, PASOS = 12, BASE_TECHO = 6.26;
  const pasoX = ALERO / PASOS, pasoY = CUMBRE / PASOS;
  const fondoTecho = 16.6, zTecho = 2.7, frenteTecho = zTecho + fondoTecho / 2;
  for (let k = 0; k < PASOS; k++) {
    for (const lado of [-1, 1]) {
      const x = lado * (ALERO - (k + .5) * pasoX);
      const y = BASE_TECHO + (k + .5) * pasoY;
      bloque(sala, x, y, zTecho, pasoX, pasoY, fondoTecho, k % 2 ? "#4a2e1b" : "#3f2716");
      // Nieve gruesa e irregular sobre cada escalón
      const grosor = .17 + (k * 7 % 3) * .05;
      bloqueCapa(sala, x, y + pasoY / 2 + grosor / 2 - .02, zTecho, pasoX, grosor, fondoTecho + .12, k % 2 ? "#f4f9ff" : "#eaf2fb");
      for (let m = 0; m < 4; m++) {
        const z = -5 + ((k * 5 + m * 7 + (lado > 0 ? 3 : 0)) % 15) + .5;
        bloque(sala, x + lado * (m % 2) * .08, y + pasoY / 2 + grosor + .04, z, pasoX * .8, .1 + (m % 3) * .05, .7 + (m % 2) * .5, "#f4f9ff");
      }
    }
  }
  bloque(sala, 0, BASE_TECHO + CUMBRE + .1, zTecho, .6, .3, fondoTecho + .1, "#4a2e1b");
  bloque(sala, 0, BASE_TECHO + CUMBRE + .34, zTecho, .8, .22, fondoTecho + .2, "#f4f9ff");

  // Hastiales (frente y fondo): tablas de madera escalonadas bajo las pendientes
  for (const [z, grosor] of [[frenteTecho - .45, .2], [zTecho - fondoTecho / 2 + .45, .2]]) {
    for (let k = 0; k < PASOS; k++) {
      bloque(sala, 0, BASE_TECHO + (k + .5) * pasoY, z, 2 * (ALERO - (k + 1) * pasoX) + .02, pasoY, grosor, k % 2 ? "#5b3826" : "#53321f");
    }
  }
  for (let x = -7; x <= 7.01; x += .7) {
    const h = (ALERO - Math.abs(x)) / ALERO * CUMBRE - .5;
    if (h > .3) bloque(sala, x, BASE_TECHO + h / 2 + .1, frenteTecho - .33, .05, h, .03, "#3a2216");
  }

  // Vigas gruesas que enmarcan el pico
  const largoViga = Math.hypot(ALERO, CUMBRE) + .5, anguloTecho = Math.atan2(CUMBRE, ALERO);
  for (const lado of [-1, 1]) {
    bloque(sala, lado * ALERO / 2, BASE_TECHO + CUMBRE / 2 + .12, frenteTecho + .05, largoViga, .34, .32, "#2e1c10").rotation.z = -lado * anguloTecho;
  }
  bloque(sala, 0, BASE_TECHO + .12, frenteTecho - .1, 17.4, .34, .32, "#2e1c10");
  bloque(sala, 0, BASE_TECHO + 3.1, frenteTecho - .1, .3, 2.1, .3, "#2e1c10");

  // Corona navideña en el centro del hastial: ramas en dos capas, esferas, luces cálidas y un gran lazo arriba.
  const lucesCorona: T.Mesh[] = [];
  const corona = grupo(sala, 0, BASE_TECHO + 1.3, frenteTecho - .03);
  corona.scale.setScalar(1.15);
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a);
    bloque(corona, cos * .6, sin * .6, 0, .3, .24, .2, i % 2 ? "#245a3f" : "#1d4632").rotation.z = a;
    // Puntas que asoman por fuera, por dentro y al frente: rompen el contorno liso.
    bloque(corona, cos * .74, sin * .74, .03, .16, .11, .13, "#2f6d4b").rotation.z = a + (i % 2 ? .5 : -.5);
    bloque(corona, cos * .47, sin * .47, .02, .12, .1, .12, "#2a6345").rotation.z = a + (i % 2 ? -.6 : .6);
    bloque(corona, cos * (i % 2 ? .66 : .55), sin * (i % 2 ? .66 : .55), .11, .15, .09, .07, i % 3 ? "#2f6d4b" : "#3b7d58").rotation.z = a + .7;
  }
  // El hueco de arriba (entre 60° y 120°) queda para el lazo. Esferas y luces se alternan en el resto.
  const ADORNOS = 11, esferasCorona = new T.InstancedMesh(geoEsfera, acabados.metal, ADORNOS);
  const formaEsfera = new T.Matrix4(), tonoEsfera = new T.Color();
  for (let i = 0; i < ADORNOS; i++) {
    const a = Math.PI * (2 / 3 + (i + .5) / ADORNOS * 5 / 3), radio = i % 2 ? .53 : .66, diametro = i % 3 ? .125 : .16;
    esferasCorona.setMatrixAt(i, formaEsfera.makeScale(diametro / .6, diametro / .6, diametro / .6).setPosition(Math.cos(a) * radio, Math.sin(a) * radio, .175));
    esferasCorona.setColorAt(i, tonoEsfera.set(["#b8323d", "#d6a04e", "#efe3cd"][i % 3]));
    if (i === ADORNOS - 1) break;
    const b = a + Math.PI * 5 / 6 / ADORNOS, radioLuz = i % 2 ? .67 : .54;
    const luzCorona = bloqueMovil(corona, Math.cos(b) * radioLuz, Math.sin(b) * radioLuz, .175, .07, .07, .06, i % 2 ? "#ffb347" : "#ffcf6a", true);
    luzCorona.rotation.z = Math.PI / 4;
    lucesCorona.push(luzCorona);
  }
  corona.add(esferasCorona);
  mallasInstanciadas.push(esferasCorona);
  // Resplandor tenue sobre la madera: se apaga de día con los faroles.
  const resplandorCorona = new T.Mesh(geoLuz, matLuz);
  resplandorCorona.position.z = -.2;
  resplandorCorona.scale.setScalar(2.5);
  corona.add(resplandorCorona);

  const lazo = grupo(corona, 0, .66, .24);
  for (const lado of [-1, 1]) {
    const cola = grupo(lazo, lado * .06, -.06, -.02);
    cola.rotation.z = lado * .36;
    bloque(cola, 0, -.24, 0, .16, .48, .06, "#a02a35");
    for (const x of [-.047, .047]) bloque(cola, x, -.51, 0, .062, .1, .055, "#a02a35");
    bloqueCapa(cola, 0, -.24, .038, .03, .46, .016, oro);
    const oreja = grupo(lazo, lado * .05, .02, .02);
    oreja.rotation.z = lado * .24;
    bloque(oreja, lado * .13, 0, 0, .22, .2, .13, "#c22f3b");
    bloque(oreja, lado * .29, 0, 0, .2, .32, .14, "#c22f3b");
    bloque(oreja, lado * .41, 0, 0, .08, .25, .12, "#a92935");
    // Interior oscuro del doblez y vivo dorado en los bordes.
    bloqueCapa(oreja, lado * .28, 0, .077, .15, .15, .016, "#74202a");
    for (const y of [-.166, .166]) bloque(oreja, lado * .29, y, 0, .2, .022, .15, oro);
  }
  bloque(lazo, 0, .015, .06, .17, .22, .15, "#d23a46");
  for (const x of [-.055, .055]) bloqueCapa(lazo, x, .015, .142, .02, .222, .016, oro);

  // Guirnalda de luces cálidas recorriendo el borde inclinado del techo
  const bombillas: T.Mesh[] = [];
  const PIEZAS = 52;
  for (const lado of [-1, 1]) {
    for (let i = 0; i <= PIEZAS; i++) {
      const t = i / PIEZAS;
      const x = lado * ALERO * (1 - t);
      const y = BASE_TECHO + t * CUMBRE - .18 - Math.abs(Math.sin(t * Math.PI * 5)) * .1;
      bloque(sala, x, y, frenteTecho + .26, .2, .14, .14, i % 3 ? "#1d4632" : "#26583f").rotation.z = -lado * anguloTecho;
      if (i % 3 === 1) bombillas.push(bloqueMovil(sala, x, y - .11, frenteTecho + .3, .11, .13, .11, ["#ffcf6a", "#fff1c8", "#ff7a4a"][(i + (lado > 0 ? 1 : 0)) % 3], true));
    }
  }

  // Carámbanos colgando de los aleros laterales
  for (const lado of [-1, 1]) {
    for (let i = 0; i < 30; i++) {
      const z = -5.4 + i * .56;
      const largo = .16 + (i * 7 % 5) * .07;
      bloque(sala, lado * (ALERO + .02), BASE_TECHO - largo / 2, z, .07, largo, .07, "#d5ecff", true);
      bloque(sala, lado * (ALERO + .02), BASE_TECHO - largo - .02, z, .035, .05, .035, "#f2fbff", true);
    }
  }

  // Aurora boreal: cortinas de luz ondulantes con degradado y mezcla aditiva
  const geoAurora = new T.PlaneGeometry(80, 10, 160, 1);
  extras.push(geoAurora);
  const auroras = grupo(cieloNocturno, 0, 0, 0);
  const cortinas = ([["#2dffa0", 0, 0, 13], ["#2fd9e0", 2.1, -2, 14.2], ["#a68bff", 4.3, -4, 15.6]] as const).map(([color, fase, dz, y]) => {
    const m = new T.ShaderMaterial({
      uniforms: { uTiempo: { value: 0 }, uFase: { value: fase }, uColor: { value: new T.Color(color) }, uVisibilidad: { value: 1 } },
      vertexShader: `
        uniform float uTiempo; uniform float uFase; varying vec2 vUv;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * .11 + uTiempo * .35 + uFase) * 1.6 + sin(p.x * .047 - uTiempo * .18 + uFase * 1.7) * 2.2;
          p.y += sin(p.x * .08 + uTiempo * .25 + uFase) * .9;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `
        uniform float uTiempo; uniform float uFase; uniform vec3 uColor; uniform float uVisibilidad; varying vec2 vUv;
        #include <logdepthbuf_pars_fragment>
        void main() {
          #include <logdepthbuf_fragment>
          float vertical = smoothstep(0., .3, vUv.y) * (1. - smoothstep(.45, 1., vUv.y));
          float rayos = .55 + .45 * sin(vUv.x * 90. + sin(vUv.x * 13. + uTiempo * .6 + uFase) * 3.);
          float bordes = smoothstep(0., .12, vUv.x) * (1. - smoothstep(.88, 1., vUv.x));
          float pulso = .75 + .25 * sin(uTiempo * .5 + uFase + vUv.x * 6.);
          vec3 c = mix(uColor, vec3(.85, 1., .95), (1. - vUv.y) * .25);
          gl_FragColor = vec4(c, vertical * rayos * bordes * pulso * .55 * uVisibilidad);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    });
    extras.push(m);
    const cortina = new T.Mesh(geoAurora, m);
    cortina.position.set(-4, y, -28 + dz);
    auroras.add(cortina);
    return m;
  });

  // Estrellas fugaces: núcleo blanco-dorado con estela de partículas que se desvanece
  const matNucleo = new T.MeshBasicMaterial({ color: "#fff6d8", fog: false });
  const matEstela = new T.MeshBasicMaterial({ color: "#ffe3a0", transparent: true, opacity: .75, depthWrite: false, blending: T.AdditiveBlending, fog: false });
  extras.push(matNucleo, matEstela);
  const fugaz = new T.Group();
  const nucleo = new T.Mesh(cubo, matNucleo);
  nucleo.scale.setScalar(.16);
  fugaz.add(nucleo);
  const brilloNucleo = new T.Mesh(cubo, matEstela);
  brilloNucleo.scale.setScalar(.38);
  fugaz.add(brilloNucleo);
  const estela = Array.from({ length: 16 }, () => { const m = new T.Mesh(cubo, matEstela); fugaz.add(m); return m; });
  fugaz.visible = false;
  cieloNocturno.add(fugaz);
  const direccionFugaz = new T.Vector3(1, -.36, 0).normalize();

  // Trenecito de juguete alrededor del árbol
  const centroArbol = { x: 5.35, z: -2.43 }, radioVia = 1.75;
  navegacion.circulo(centroArbol.x, centroArbol.z, radioVia + .27);
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2;
    bloque(sala, centroArbol.x + Math.cos(a) * radioVia, .05, centroArbol.z + Math.sin(a) * radioVia, .55, .05, .12, "#5a3a2a").rotation.y = -a;
  }
  for (let i = 0; i < 56; i++) {
    const a = i / 56 * Math.PI * 2;
    for (const d of [-.17, .17]) {
      bloque(sala, centroArbol.x + Math.cos(a) * (radioVia + d), .09, centroArbol.z + Math.sin(a) * (radioVia + d), .1, .05, .16, "#9aa0a8").rotation.y = -a;
    }
  }
  function vagon(color: string, locomotora: boolean) {
    const v = grupo(sala, 0, .12, 0);
    bloque(v, 0, .17, 0, .38, .1, .64, "#2b2a2e");
    bloque(v, 0, .38, locomotora ? -.1 : 0, .36, .3, locomotora ? .4 : .5, color);
    if (locomotora) {
      bloque(v, 0, .34, .24, .3, .24, .26, "#2b2a2e");
      bloque(v, 0, .62, .26, .1, .16, .1, "#2b2a2e");
      bloque(v, 0, .7, .26, .16, .05, .16, oro);
      bloque(v, 0, .6, -.18, .4, .12, .26, rojo);
    } else {
      bloque(v, 0, .58, 0, .28, .14, .4, [oro, "#6fd6a2"][color === verde ? 0 : 1]);
    }
    return v;
  }
  const tren = [vagon(rojo, true), vagon(verde, false), vagon("#345874", false), vagon(oro, false)];
  const vaporTren = Array.from({ length: 4 }, () => bloqueMovil(sala, 0, -5, 0, .12, .12, .12, "#f4f4f4"));
  const puntoTren = new T.Vector3();

  // Estanterías de madera con juguetes voxel en las paredes laterales
  // Los adornos de fondo se acercan al tono de la madera para no competir con los personajes.
  const bloqueBase = bloque;
  const tonoApagado = new T.Color(), tonoMadera = new T.Color("#8d6b4c");
  function apagado(color: string) {
    return "#" + tonoApagado.set(color).lerp(tonoMadera, .38).getHexString();
  }
  function juguete(padre: T.Object3D, x: number, y: number, z: number, tipo: number) {
    const bloque = (...args: Parameters<typeof bloqueCapa>) => {
      args[7] = apagado(args[7]);
      return bloqueBase(...args);
    };
    const g = grupo(padre, x, y, z);
    g.rotation.y = (tipo * 1.3) % .8 - .4;
    switch (tipo % 6) {
      case 0: // cubo de letras
        bloque(g, 0, .14, 0, .28, .28, .28, ["#e2343f", "#3a78c2", "#f0b429"][tipo % 3]);
        bloque(g, 0, .14, .145, .12, .14, .01, crema);
        break;
      case 1: // soldadito
        bloque(g, 0, .14, 0, .16, .28, .14, "#c9323b");
        bloque(g, 0, .34, 0, .14, .12, .12, piel);
        bloque(g, 0, .47, 0, .15, .16, .13, "#2b2a2e");
        bloque(g, 0, .02, 0, .18, .04, .16, "#2b2a2e");
        break;
      case 2: // osito
        bloque(g, 0, .14, 0, .26, .26, .2, "#a0683f");
        bloque(g, 0, .36, 0, .22, .2, .18, "#a0683f");
        for (const l of [-1, 1]) bloque(g, l * .09, .48, 0, .07, .07, .05, "#7d4f2f");
        bloque(g, 0, .34, .1, .08, .06, .02, "#e8c9a0");
        break;
      case 3: // pelota
        bloque(g, 0, .13, 0, .26, .26, .26, "#3a9a6a");
        bloque(g, 0, .13, 0, .27, .07, .27, crema);
        break;
      case 4: // cochecito
        bloque(g, 0, .1, 0, .36, .1, .2, "#3a78c2");
        bloque(g, -.03, .2, 0, .18, .1, .18, "#9fd0ff");
        for (const l of [-1, 1]) bloque(g, l * .12, .04, 0, .08, .08, .22, "#2b2a2e");
        break;
      default: // caballito
        bloque(g, 0, .2, 0, .3, .14, .1, "#e9dcc0");
        bloque(g, .14, .33, 0, .1, .2, .08, "#e9dcc0");
        bloque(g, 0, .04, 0, .38, .04, .12, "#9b2430");
        break;
    }
  }
  for (const lado of [-1, 1]) {
    // La derecha es menos profunda para no tapar el empaque desde el porche.
    const fondo = lado < 0 ? .5 : .34, x = lado * (7.7 - fondo / 2), niveles = lado < 0 ? [2.88, 3.55] : [1.7, 2.55, 3.4];
    for (const y of niveles) {
      bloque(sala, x, y, 5.1, fondo, .07, 3.4, "#6d4230");
      bloque(sala, x - lado * (fondo / 2), y, 5.1, .02, .075, 3.4, laton);
      bloqueCapa(sala, x + lado * .1, y - .05, 5.1, .05, .03, 3.2, luzCalida, true);
    }
    // Trasera cálida: la tira LED baña el fondo sin otra luz puntual.
    const base = niveles[0], alto = lado < 0 ? 1.25 : 2.35;
    bloque(sala, lado * 7.69, base + alto / 2, 5.1, .03, alto, 3.36, "#a8683f");
    for (const z of [3.42, 6.78]) bloque(sala, x, base + alto / 2 - .04, z, fondo, alto, .08, nogalFino);
    let t = lado > 0 ? 3 : 0;
    for (const y of niveles) for (let k = 0; k < 4; k++) juguete(sala, x, y + .035, 3.9 + k * .78, t++);
  }

  // Lámparas colgantes sobre la alfombra. Solo brillo propio, sin luces nuevas.
  for (const [x, y] of [[-2.3, 4.45], [.4, 4.15], [3.1, 4.45]]) {
    const colgante = grupo(sala, x, y, 3.5);
    bloque(colgante, 0, (5.95 - y) / 2, 0, .035, 5.95 - y, .035, laton);
    bloque(colgante, 0, .12, 0, .2, .1, .2, laton);
    bloque(colgante, 0, 0, 0, .46, .16, .46, "#b8733a");
    bloque(colgante, 0, -.09, 0, .52, .04, .52, laton);
    bloque(colgante, 0, -.15, 0, .3, .1, .3, luzCalida, true);
  }

  // Casilleros sobre la estantería izquierda. Su frente mira al interior.
  const clasificador = grupo(sala, -7.68, 4.83, 5.1);
  clasificador.rotation.y = Math.PI / 2;
  bloque(clasificador, 0, 0, 0, 3.32, 1.25, .12, "#53382e");
  for (const y of [-.61, 0, .61]) bloque(clasificador, 0, y, .14, 3.4, .07, .32, "#b28052");
  for (let col = 0; col <= 4; col++) {
    const x = -1.64 + col * .82;
    for (const y of [-.305, .305]) {
      bloque(clasificador, x, y, .135, .065, .54, .29, madera);
      if (col === 4 || (col === 2 && y > 0)) continue;
      const sobre = bloque(clasificador, x + .4, y - .09, .19, .53, .27, .07,
        [crema, "#b86960", "#85a8a0", "#d5ad79"].map(apagado)[col]);
      sobre.rotation.z = (col % 2 ? 1 : -1) * .09;
      bloque(clasificador, x + .4, y - .08, .238, .08, .08, .025, apagado(rojo)).rotation.z = Math.PI / 4;
    }
  }

  // Chispas de la chimenea y luces del árbol
  const chispas = Array.from({ length: 5 }, (_, i) => bloqueMovil(chimenea, 0, 0, .5, .07, .07, .07, i % 2 ? oro : "#ff7a3a", true));
  const lucesArbol = ["#ff6370", "#86f1a3", "#ffd267"].map((color, fase) => {
    // Un lote y un material por color permiten atenuar cinco bombillas a la vez.
    const lote = particulas(arbol, 5, color);
    const material = new T.MeshBasicMaterial({ color });
    lote.material = material;
    extras.push(material);
    for (let k = 0; k < 5; k++) {
      const i = 3 * k + fase, angulo = i * 2.4;
      const lado = 2.78 - Math.floor(i / 5) * .72 - i % 5 * .14;
      const x = Math.cos(angulo), z = Math.sin(angulo);
      const radio = (lado / 2 + .071) / Math.max(Math.abs(x), Math.abs(z));
      situarParticula(lote, k, x * radio, .8 + i * .22, z * radio, .14);
    }
    lote.instanceMatrix.needsUpdate = true;
    return { material, color: new T.Color(color) };
  });

  function animarMundo(a: number, dt: number) {
    // Parpadeo lento del piloto de emisión; con movimiento reducido (a = 0) queda encendido.
    matPiloto.color.lerpColors(PILOTO_APAGADO, PILOTO_ENCENDIDO, T.MathUtils.smoothstep(Math.cos(a * 2.6), -.5, .2));
    animarChocolateria(a);
    animarTerminal(a);
    deslizarRegalos(a);
    renos.forEach(({ cuello, cabeza, orejas, patas, nariz, halo, fase }) => {
      const t = a + fase;
      cuello.rotation.x = Math.sin(t * .8) * .09;
      cabeza.rotation.x = Math.sin(t * 1.3) * .14 + .06;
      cabeza.rotation.y = Math.sin(t * .6) * .22;
      orejas.forEach((o, i) => { o.rotation.z = (i ? 1 : -1) * Math.max(0, Math.sin(t * 2.6 + i)) * .35; });
      patas.forEach((p, i) => { p.rotation.x = i >= 2 ? Math.max(0, Math.sin(t * 1.5 + i * 1.9)) * .55 : 0; });
      if (halo) {
        const pulso = .5 + .5 * Math.sin(a * 3.4);
        nariz.scale.setScalar(.15 + pulso * .05);
        nariz.scale.set(.17 + pulso * .04, .17 + pulso * .04, .12);
        halo.scale.setScalar(.34 + pulso * .3);
        haloNariz.opacity = .18 + pulso * .3;
      }
    });
    const parpadeo = 9 + .8 * Math.sin(a * 7) + .5 * Math.sin(a * 13);
    lucesFarol.forEach((l, i) => { l.intensity = (parpadeo + i * .3) * nivelFaroles; });
    // Respiran despacio y desacompasadas, sin apagarse.
    lucesCorona.forEach((b, i) => { b.scale.setScalar(.066 + .012 * Math.sin(a * 1.6 + i * 2.1)); });
    bombillas.forEach((b, i) => {
      const k = .75 + .4 * Math.max(0, Math.sin(a * 2.6 + i * 1.3));
      b.scale.set(.11 * k, .13 * k, .11 * k);
    });
    lucesArbol.forEach(({ material, color }, i) => {
      material.color.copy(color).multiplyScalar(.73 + .27 * Math.sin(a * 1.45 + i * 2 * Math.PI / 3));
    });
    cortinas.forEach((m) => { m.uniforms.uTiempo.value = a; });
    // Una estrella fugaz cada 5–8 s (intervalo base 6.5 s con desfase pseudoaleatorio de ±1.5 s)
    const vuelta = Math.floor(a / 6.5), desfase = (vuelta * 0.618 % 1) * 1.5;
    const vida = a - vuelta * 6.5 - desfase, duracionFugaz = 1.3;
    fugaz.visible = franja === "noche" && a > 0 && vida >= 0 && vida < duracionFugaz;
    if (fugaz.visible) {
      const f = vida / duracionFugaz, brillo = Math.sin(f * Math.PI);
      fugaz.position.set(-30 + (vuelta * 37 % 34), 17.5 + (vuelta * 13 % 3), -38).addScaledVector(direccionFugaz, f * 22);
      nucleo.scale.setScalar(.16 * (.4 + brillo * .6));
      brilloNucleo.scale.setScalar(.4 * brillo);
      estela.forEach((p, i) => {
        p.position.copy(direccionFugaz).multiplyScalar(-(i + 1) * .32 * (.4 + f * .6));
        p.position.y += Math.sin(i * 2.7 + vuelta) * .03;
        p.scale.setScalar(Math.max(.001, .13 * (1 - i / estela.length) * brillo));
      });
    }
    halo.opacity = (.16 + .08 * Math.sin(a * 2.2)) * (.25 + .75 * nivelFaroles);
    // Trenes: entran frenando, esperan frente al andén soltando vapor y arrancan hacia el horizonte.
    {
      const pasada = a > 0 ? Math.floor(a / CICLO_TREN) : 0;
      const t = a > 0 ? a % CICLO_TREN : T_ENTRA + 5;
      const tren = trenes[pasada % trenes.length];
      trenes.forEach((x) => { x.grupo.visible = x === tren && t < T_ENTRA + T_ESPERA + T_SALE; });
      let u = U_PARADA, detenido = false, fase = "fuera";
      if (t < T_ENTRA) { u = U_PARADA - 62 * (1 - t / T_ENTRA) ** 2; fase = "entra"; }
      else if (t < T_ENTRA + T_ESPERA) { detenido = true; fase = "espera"; }
      else if (t < T_ENTRA + T_ESPERA + T_SALE) { u = U_PARADA + 95 * ((t - T_ENTRA - T_ESPERA) / T_SALE) ** 2; fase = "sale"; }
      // Silbato al llegar al andén y al arrancar (solo en la vista principal y con animaciones activas).
      const clave = `${pasada}-${fase}`;
      if (clave !== faseTrenAnterior) {
        if (faseTrenAnterior && a > 0 && game?.dataset.view === "inicio") {
          if (fase === "espera") window.dispatchEvent(new CustomEvent("sonido-aldea", { detail: "tren-llega" }));
          if (fase === "sale") window.dispatchEvent(new CustomEvent("sonido-aldea", { detail: "tren-sale" }));
        }
        faseTrenAnterior = clave;
        fasePanel = fase;
        trenPanel = (pasada + (fase === "fuera" ? 1 : 0)) % trenes.length;
        pintarSalidas();
      }
      if (tren.grupo.visible) {
        let posicion = u;
        tren.coches.forEach((c, k) => {
          if (k > 0) posicion -= tren.coches[k - 1].mitad + .35 + c.mitad;
          colocarVagon(c.obj, posicion);
        });
        tren.coches[0].obj.position.y = detenido ? 0 : Math.abs(Math.sin(a * 14)) * .025;
        tren.chimenea.updateWorldMatrix(true, false);
        tren.chimenea.getWorldPosition(chimeneaTren);
        tren.halo.scale.setScalar(.5 + Math.sin(a * 3) * .018);
      }
      cargaAnden = detenido ? suavizar(Math.min(t - T_ENTRA, T_ENTRA + T_ESPERA - t), 0, .65) : 0;
      trabajoPostal(a, a > 0 ? dt : 0);
      const salida = t >= T_ENTRA + T_ESPERA - 4 && fase !== "fuera";
      senalSalida.material = salida ? verdeVia : ambar;
      senalSalida.position.y = salida ? 2.6 : 2.96;
      // Comprueba la hora al llegar el tren y antes de autorizar su salida.
      const consulta = Math.min(Math.abs(t - T_ENTRA - 3), Math.abs(t - T_ENTRA - T_ESPERA + 6));
      const revisar = 1 - suavizar(consulta, 1, 2.2);
      horario.rotation.set(-.32 - 1.52 * revisar, 0, .38 * revisar);
      jefeEstacion.cabeza.rotation.set(.34 * revisar, revisar * (-.32 + .06 * Math.sin(a * 4)), -.06 * revisar);

      vaporExpreso.visible = tren.grupo.visible;
      if (a === 0) avanceVapor = 0;
      else avanceVapor += dt * (detenido ? .41 : .76);
      if (vaporExpreso.visible) {
        for (let i = 0; i < vaporExpreso.count; i++) {
          const k = (avanceVapor + i / vaporExpreso.count) % 1;
          const cola = -k * (detenido ? .46 : 1.95);
          const deriva = Math.sin(i * 2.4 + a * .8) * k * .42;
          const lado = (.12 + .34 * k) * (1 - suavizar(k, .58, 1)) * suavizar(k, 0, .12);
          situarParticula(vaporExpreso, i,
            chimeneaTren.x + dirVia.x * cola + normalVia.x * deriva,
            chimeneaTren.y + k * (detenido ? 1.85 : 1.32),
            chimeneaTren.z + dirVia.z * cola + normalVia.z * deriva, lado);
        }
        vaporExpreso.instanceMatrix.needsUpdate = true;
      }
    }
    llamaJefe.scale.set(.2, .24 * (.9 + .15 * Math.sin(a * 11)), .2);
    luzJefe.intensity = (3 + Math.sin(a * 9) * .4) * nivelFaroles;
    ponerEnHora();
    const porSonar = performance.now() < inicioCampanada;
    const repique = inicioCampanada < 0 || porSonar ? Infinity : (performance.now() - inicioCampanada) / 1000;
    const durRepique = golpesFiesta ? golpesFiesta + 1.5 : 2.6;
    // En la fiesta cada segundo es una campanada nueva; un toque suelto brilla una sola vez.
    const campanada = repique >= (golpesFiesta || durRepique) ? 1 : golpesFiesta ? repique % 1 : Math.min(.999, repique / 1.6);
    const vaiven = repique < durRepique && !preferencia.matches ? Math.min(1, repique * 3) * (1 - suavizar(repique, golpesFiesta || durRepique * .45, durRepique)) : 0;
    campana.rotation.z = Math.sin(repique < durRepique ? repique * Math.PI : 0) * .6 * vaiven;
    luzTorre.intensity = 7 * encendidasTorre / 24 * Math.max(.15, nivelFaroles) + (1 - campanada) * (golpesFiesta ? 45 : 18);
    matHaloAdviento.opacity = .26 + .07 * Math.sin(a * 1.7);
    if (campanada < 1) {
      matDestelloReloj.opacity = (1 - campanada) * .9;
      chispasReloj.forEach((c) => {
        const ang = c.userData.angulo as number, radio = .3 + campanada * .7;
        c.position.set(Math.sin(ang) * radio, Math.cos(ang) * radio, .12);
        c.scale.setScalar(.07 * (1 - campanada));
      });
    } else if (matDestelloReloj.opacity !== 0) {
      matDestelloReloj.opacity = 0;
      if (!golpesFiesta) inicioCampanada = -1;
      chispasReloj.forEach((c) => c.scale.setScalar(.001));
    }
    destellosTrineo.forEach((d, i) => d.scale.setScalar(.12 * Math.max(0, Math.sin(a * 1.8 + i * 2.1))));

    // Pingüinos: pescan, patinan de panza, se animan y bailan
    reflejos.forEach((m, i) => { m.position.x = -1.3 + i * 1.25 + Math.sin(a * .16 + i * 2) * .4; });
    pez.visible = false;
    pinguinos.forEach((p, i) => {
      const { g, cuerpo, alas } = p, { guion, origen, t, papel } = guionPinguino(i, a);
      const n = guion.findIndex(([fin]) => t < fin), [fin, accion, x, z] = guion[n];
      const previo = n ? guion[n - 1] : origen, desde = n ? previo[0] : 0;
      const q = (t - desde) / (fin - desde), avance = suavizar(q, 0, 1), pleno = Math.sin(Math.PI * q);
      g.position.set(T.MathUtils.lerp(previo[2], x, avance), .05, T.MathUtils.lerp(previo[3], z, avance));
      p.mira = accion === "pesca" ? Math.PI / 2 : accion === "asoma" ? (z > mirador.z ? Math.PI : 0) : accion === "baila" ? (papel ? -.75 : .75)
        : accion === "aletea" ? (i === 1 - Math.floor(a / 30) % 2 && t > 8 && t < 11 ? 1.4 : .15) : undefined;
      let inclinar = 0, alto = 0, ladear = 0, giro = 0, ala = .35;
      if (accion === "anda") {
        ladear = Math.sin(a * 11) * .15 * Math.min(1, pleno * 3);
        alto = Math.abs(Math.sin(a * 11)) * .035;
      } else if (accion === "desliza") {
        const panza = suavizar(q, .06, .22) * (1 - suavizar(q, .8, .97));
        inclinar = 1.4 * panza;
        alto = .17 * panza + .16 * Math.sin(Math.PI * suavizar(q, 0, .24));
        ala = .35 + .9 * panza;
        giro = Math.PI * 2 * suavizar(q, .35, .75) * (papel ? 1 : 0);
      } else if (accion === "pesca") {
        // Espera asomado al agujero, da un respingo cuando pica y celebra la captura.
        const espera = 1 - suavizar(t, PICA - .25, PICA + .15), fiesta = suavizar(t, PICA + .9, PICA + 1.1) * (1 - suavizar(t, 10.5, 11));
        inclinar = .34 * espera * suavizar(q, 0, .12) + .05 * Math.sin(a * 2.2) * espera - .2 * Math.sin(Math.PI * suavizar(t, PICA, PICA + .9));
        alto = fiesta * Math.abs(Math.sin(a * 9)) * .17;
        ala = .35 + fiesta * (.9 + .5 * Math.sin(a * 18));
        const vuelo = (t - PICA) / .8;
        if (vuelo > 0 && vuelo < 1) {
          pez.visible = true;
          pez.position.set(T.MathUtils.lerp(agujero.x, x + .2, vuelo), .05 + .72 * vuelo + Math.sin(vuelo * Math.PI) * .75, T.MathUtils.lerp(agujero.z, z, vuelo));
          pez.rotation.set(vuelo * 7, -Math.PI / 2, 0);
          pez.scale.setScalar(1 - suavizar(vuelo, .85, 1) * .9);
        }
      } else if (accion === "asoma") {
        // Se inclina sobre el agua, mira a los lados y da un respingo antes de apartarse.
        const mirando = suavizar(q, .04, .22) * (1 - suavizar(q, .74, .8)), susto = Math.sin(Math.PI * suavizar(q, .74, .94));
        inclinar = .72 * mirando - .22 * susto;
        alto = .2 * susto;
        ladear = Math.sin(a * 2.6) * .13 * mirando;
        ala = .35 + .35 * mirando + .9 * susto;
      } else if (accion === "gira") {
        // Trompo sobre el hielo que se va frenando.
        giro = Math.PI * 6 * (1 - (1 - q) ** 2);
        ala = .35 + 1.05 * Math.sin(Math.PI * Math.min(1, q * 1.15));
        ladear = .1 * pleno;
      } else if (accion === "aletea") {
        const saltos = Math.max(0, Math.sin(a * 2.4 + i)) * Math.min(1, pleno * 4);
        alto = saltos * Math.abs(Math.sin(a * 9 + i)) * .13;
        ala = .35 + saltos * (.75 + .5 * Math.sin(a * 17));
        ladear = Math.sin(a * 1.7 + i) * .05;
      } else {
        // Baile a compás: vaivén opuesto, saltito y una vuelta completa cada uno.
        const compas = a * 5.2, ganas = Math.min(1, pleno * 4);
        ladear = Math.sin(compas + papel * Math.PI) * .22 * ganas;
        alto = Math.abs(Math.sin(compas)) * .1 * ganas;
        ala = .35 + (.7 + .4 * Math.sin(compas * 2)) * ganas;
        giro = Math.PI * 2 * suavizar(q, papel ? .55 : .25, papel ? .8 : .5);
      }
      cuerpo.rotation.set(inclinar, giro, ladear);
      cuerpo.position.y = alto;
      alas.forEach((parte, k) => { parte.rotation.z = (k ? 1 : -1) * ala; });
    });
    // Conejos saltando en pequeños círculos
    conejos.forEach(({ g, c, x, z, fase }) => {
      const t = a * 1.2 + fase, salto = Math.max(0, Math.sin(t * 3)), ang = t * .35;
      g.position.set(x + Math.cos(ang) * .9, 0, z + Math.sin(ang) * .6);
      c.position.y = salto * .35;
      c.rotation.x = -Math.cos(t * 3) * .25 * salto;
    });
    // Vapor de la olla de chocolate
    vaporOlla.forEach((m, i) => {
      const p = (a * .35 + i / vaporOlla.length) % 1;
      m.position.set(-.45 + Math.sin(p * 6 + i) * .12, 1.6 + p * 1.4, Math.cos(i) * .08);
      m.scale.setScalar(Math.max(.001, (.1 + p * .28) * Math.sin(p * Math.PI)));
    });
    // Las tazas de la bandeja de la Sra. Claus humean
    vaporTazas.forEach((m) => {
      const p = (a * .45 + (m.userData.fase as number)) % 1;
      m.position.set((m.userData.x as number) + Math.sin(p * 7) * .05, 1.42 + p * .7, .15);
      m.scale.setScalar(Math.max(.001, (.04 + p * .12) * Math.sin(p * Math.PI)));
    });
    // Cascanueces: firmes con un leve balanceo; al tocarlos saludan llevando la mano al sombrero
    const saludo = inicioSaludo < 0 ? 1 : (performance.now() - inicioSaludo) / 1800;
    const gesto = saludo < 1 ? Math.sin(Math.min(1, saludo * 1.25) * Math.PI) : 0;
    if (saludo >= 1) inicioSaludo = -1;
    guardias.forEach(({ cuerpo, brazos }, i) => {
      cuerpo.rotation.x = gesto * .12;
      cuerpo.position.y = Math.abs(Math.sin(a * 1.2 + i)) * .015;
      // Saludo militar: el brazo sube por el costado hasta la visera del sombrero.
      brazos[1].rotation.x = -gesto * .45;
      brazos[1].rotation.z = gesto * 2.55;
      brazos[0].rotation.x = -.15;
    });
    // Oso polar navideño: se balancea, mira con curiosidad hacia Santa y la gente, saluda,
    // la bufanda ondula con la brisa y suelta vaho al respirar. Al tocarlo da un saltito con destello de nieve.
    {
      cuerpoOso.rotation.z = Math.sin(a * .9) * .05;
      cuerpoOso.scale.y = 1 + Math.sin(a * 1.4) * .02;
      // Alterna entre mirar a Santa (a su izquierda-atrás) y mirar a quien visita la aldea
      const mirada = Math.sin(a * .3);
      cabezaOsoNav.rotation.y = mirada > .3 ? -.85 : mirada < -.5 ? .25 : Math.sin(a * .8) * .15;
      cabezaOsoNav.rotation.z = Math.sin(a * .7) * .08;
      cabezaOsoNav.rotation.x = Math.sin(a * 1.1) * .05;
      const ciclo = a % 11, saludoOso = ciclo > 8 ? Math.sin((ciclo - 8) / 3 * Math.PI) : 0;
      brazosOso[1].rotation.x = -.35 + saludoOso * .25;
      brazosOso[1].rotation.z = saludoOso * (2.4 + Math.sin(a * 10) * .25);
      brazosOso[0].rotation.x = -.35 + Math.sin(a * .9) * .05;
      puntasBufanda.forEach(({ segmentos, fase }) => segmentos.forEach((seg, k) => {
        seg.rotation.x = .12 + Math.sin(a * 2.2 + fase + k * .7) * (.12 + k * .08);
        seg.rotation.z = Math.sin(a * 1.7 + fase + k) * (.1 + k * .06);
      }));
      vahoOso.forEach((m) => {
        const q = (a * .45 + (m.userData.fase as number)) % 1;
        m.visible = a > 0 && q < .55;
        m.position.set(Math.sin(q * 5) * .05, .2 + q * .25, .7 + q * .7);
        m.scale.setScalar(Math.max(.001, (.06 + q * .22) * Math.sin(q / .55 * Math.PI)));
      });
      const salto = inicioSaltoOso < 0 ? 2 : (performance.now() - inicioSaltoOso) / 1000;
      cuerpoOso.position.y = salto < .6 ? Math.sin(salto / .6 * Math.PI) * .55 : 0;
      if (salto < .6) { brazosOso.forEach((b) => { b.rotation.z = (b === brazosOso[1] ? 1 : -1) * Math.sin(salto / .6 * Math.PI) * 1.6; }); }
      coposOso.forEach((m) => {
        m.visible = salto < 1.3;
        if (!m.visible) return;
        const ang = m.userData.ang as number, v = m.userData.vel as number;
        m.position.set(Math.cos(ang) * v * salto, 1.6 + v * 1.6 * salto - 2.6 * salto * salto, Math.sin(ang) * v * salto);
        m.scale.setScalar(Math.max(.001, .14 * (1 - salto / 1.3)));
        m.rotation.set(salto * 5, salto * 3, 0);
      });
    }
    // Bolas de nieve: corren a otro puesto, uno recoge nieve y lanza, y el otro la recibe, la esquiva o se agacha
    {
      const vuelta = Math.floor(a / CICLO_NIEVE), f = (a % CICLO_NIEVE) / CICLO_NIEVE;
      const tirador = vuelta % 2, desenlace = RONDAS_NIEVE[vuelta % RONDAS_NIEVE.length], rueda = desenlace === "rueda";
      const vuelo = T.MathUtils.clamp((f - .56) / .24, 0, 1), impacto = T.MathUtils.clamp((f - .8) / .18, 0, 1);
      rodando.quien = rueda && f > .22 && f < .8 ? tirador : -1;
      rodando.avance = suavizar(f, .26, .78);
      traviesos.forEach(({ raiz, cuerpo, cabeza, piernas, brazos }, i) => {
        const tira = i === tirador;
        // Quien esquiva sale corriendo hacia su siguiente puesto en cuanto ve venir la bola.
        const puesto = vuelta + (!tira && desenlace === "esquiva" && f > .6 ? 1 : 0);
        const [x, z] = puestosNieve[i][puesto % puestosNieve[i].length], [salida, meta] = rodadas[i];
        if (rueda && tira) raiz.position.set(T.MathUtils.lerp(salida[0], meta[0], rodando.avance), .05, T.MathUtils.lerp(salida[1], meta[1], rodando.avance));
        else raiz.position.set(x, .05, z);
        const paso = Math.sin(a * 12 + i) * .75;
        piernas.forEach((pierna, k) => { pierna.rotation.x = k ? -paso : paso; });
        cuerpo.rotation.x = 0;
        cabeza.rotation.x = 0;
        brazos.forEach((brazo) => { brazo.rotation.x = -.2; brazo.rotation.z = 0; });
        if (rueda) {
          // Uno empuja la bola con las dos manos; al deshacerse, ambos lo celebran saltando.
          const fiesta = Math.sin(Math.PI * impacto);
          if (tira) {
            const empuja = suavizar(f, .2, .27) * (1 - suavizar(f, .78, .82));
            cuerpo.rotation.x = .3 * empuja;
            brazos.forEach((brazo, k) => { brazo.rotation.x = -.2 - (1.15 + .15 * Math.sin(a * 9 + k * Math.PI)) * empuja - 2.3 * fiesta; });
          } else brazos.forEach((brazo) => { brazo.rotation.x = -.2 - 2.3 * fiesta; });
          raiz.position.y += Math.abs(Math.sin(impacto * Math.PI * 2)) * .18;
        } else if (tira) {
          const recoge = Math.sin(Math.PI * T.MathUtils.clamp((f - .34) / .14, 0, 1));
          const carga = suavizar(f, .45, .54), suelta = suavizar(f, .55, .62);
          cuerpo.rotation.x = .75 * recoge - .16 * carga * (1 - suelta) + .22 * Math.sin(Math.PI * suavizar(f, .55, .72));
          brazos[1].rotation.x = -.2 - .7 * recoge - 2.5 * carga + 2.2 * suelta;
          if (desenlace === "acierta" && impacto > 0) {
            // Celebra el blanco con los brazos en alto.
            const fiesta = Math.sin(Math.PI * impacto);
            brazos.forEach((brazo) => { brazo.rotation.x = -.5 - 2.2 * fiesta; });
            raiz.position.y += Math.abs(Math.sin(impacto * Math.PI * 2)) * .2;
          }
        } else if (desenlace === "acierta") {
          cuerpo.rotation.x = -.38 * Math.sin(Math.PI * impacto);
          brazos.forEach((brazo, k) => { brazo.rotation.z = (k ? .9 : -.9) * Math.sin(Math.PI * impacto); });
          cabeza.rotation.x = -.3 * Math.sin(Math.PI * impacto);
        } else if (desenlace === "agacha") {
          const abajo = suavizar(f, .64, .72) * (1 - suavizar(f, .84, .94));
          cuerpo.rotation.x = 1.05 * abajo;
          brazos.forEach((brazo) => { brazo.rotation.x = -.2 - 1.9 * abajo; });
        }
        // El torso se dobla por la cadera: las piernas no se separan del cuerpo.
        cuerpo.position.set(0, CADERA * (1 - Math.cos(cuerpo.rotation.x)), -CADERA * Math.sin(cuerpo.rotation.x));
      });
      if (!rueda && f >= .56 && turnoBola !== vuelta) {
        // Puntería fijada al soltarla: si el otro se aparta, la bola sigue y cae detrás.
        turnoBola = vuelta;
        traviesos[tirador].mano.getWorldPosition(desdeBola);
        traviesos[1 - tirador].cabeza.getWorldPosition(hastaBola);
        if (desenlace !== "acierta") {
          // Un poco más allá, sin llegar al sendero.
          hastaBola.x += Math.sign(hastaBola.x - desdeBola.x) * 1.1;
          hastaBola.y = .1;
        }
      }
      bolaNieve.visible = !rueda && turnoBola === vuelta && vuelo > 0 && vuelo < 1;
      bolaNieve.position.lerpVectors(desdeBola, hastaBola, vuelo);
      bolaNieve.position.y += Math.sin(vuelo * Math.PI) * 1.3;
      salpicadura.forEach((copo, k) => {
        copo.visible = turnoBola === vuelta && impacto > 0 && impacto < 1;
        const angulo = k / salpicadura.length * Math.PI * 2, tamano = rueda ? .24 : .13;
        copo.position.set(hastaBola.x + Math.cos(angulo) * .5 * impacto, Math.max(.05, hastaBola.y + .75 * impacto - 1.6 * impacto * impacto), hastaBola.z + Math.sin(angulo) * .5 * impacto);
        copo.scale.setScalar(tamano * (1 - impacto * .8));
      });
    }
    // Los juguetes viajan sin pausa del Taller al empaque. Todo sale de una única distancia recorrida.
    const recorrido = a * VELOCIDAD_CINTA;
    for (let i = 0; i < tablillas.count; i++) {
      const marco = situarEnGaleria((recorrido + i * largoGaleria / tablillas.count) % largoGaleria);
      tablillas.setMatrixAt(i, matrizPieza.multiplyMatrices(marco, formaTablilla));
    }
    tablillas.instanceMatrix.needsUpdate = true;
    for (let k = 0; k < JUGUETES; k++) {
      const marco = marcosJuguetes[k].copy(situarEnGaleria((recorrido + k * separacion) % largoGaleria));
      formasSombra.forEach((forma, i) => sombrasJuguetes.setMatrixAt(k * 2 + i, matrizPieza.multiplyMatrices(marco, forma)));
      // El juguete se mueve apenas sobre su bandeja: siempre cabe en el túnel y en la vitrina.
      const { gesto } = catalogo[k % catalogo.length], conjunto = gestosJuguetes[k].copy(marco);
      if (gesto === "flota") conjunto.multiply(matrizGiro.makeTranslation(0, .012 + .012 * Math.sin(a * 1.7 + k), 0));
      else if (gesto === "gira") conjunto.multiply(matrizGiro.makeRotationY(a * .35 + k));
      else if (gesto === "mira") conjunto.multiply(matrizGiro.makeRotationY(.26 * Math.sin(a * .6 + k)));
    }
    sombrasJuguetes.instanceMatrix.needsUpdate = true;
    for (const { lote, piezas } of lotesJuguetes) {
      piezas.forEach(({ juguete: k, gesto, base, giro, escala }, i) => {
        matrizPieza.multiplyMatrices((gesto ? gestosJuguetes : marcosJuguetes)[k], base);
        if (giro) {
          const [eje, velocidad] = giro, angulo = a * velocidad;
          matrizPieza.multiply(eje === "x" ? matrizGiro.makeRotationX(angulo) : eje === "y" ? matrizGiro.makeRotationY(angulo) : matrizGiro.makeRotationZ(angulo)).scale(escala);
        }
        lote.setMatrixAt(i, matrizPieza);
      });
      lote.instanceMatrix.needsUpdate = true;
    }
    const inspeccion = (a * .45) % 1;
    barrido.position.set(-.16 + inspeccion * .32, 2.29, 0);
    luzBarrido.opacity = .1 * Math.sin(Math.PI * inspeccion);
    // Cada juguete que llega al empaque produce exactamente un regalo.
    const llegada = recorrido / separacion, faseCaja = llegada % 1;
    cajasEmpaque.forEach((caja, i) => {
      caja.visible = i === Math.floor(llegada) % cajasEmpaque.length;
      const baja = T.MathUtils.smoothstep(faseCaja, .05, .7), cae = T.MathUtils.clamp((faseCaja - .7) / .18, 0, 1);
      caja.position.set(0, ALTO_SALIDA - baja * CAIDA_RAMPA - cae * cae * .62, -.3 + baja * (LARGO_RAMPA + .3) + cae * .42);
      caja.rotation.x = caidaTolva * (1 - cae);
    });
    // Vaho de los renos: bocanadas cortas desde la nariz
    renos.forEach(({ cabeza, fase }, r) => {
      for (let k = 0; k < 4; k++) {
        const vaho = vahos[r * 4 + k];
        const p = ((a + fase) * .42 + k * .1) % 1;
        vaho.visible = a > 0 && p < .5;
        if (!vaho.visible) continue;
        const q = p / .5;
        cabeza.localToWorld(puntoVaho.set(0, -.06 + q * .22, .7 + q * .75));
        vaho.position.copy(puntoVaho);
        vaho.scale.setScalar(Math.max(.001, (.07 + q * .22) * Math.sin(q * Math.PI)));
      }
    });
    // Duendes que llevan cajas de un punto a otro y vuelven por más
    const pasoAndantes = T.MathUtils.clamp(a - anteriorAndantes, 0, .05);
    anteriorAndantes = a;
    animarReparto(a, pasoAndantes);
    repartirCorreo(pasoAndantes, a);
    andantes.forEach(turno => {
      // El del Taller de Juguetes sigue su propio guion.
      if (turno.guion) return;
      const { d, caja, ruta, vuelta, periodo, fase, objetivo } = turno;
      turno.tiempo = a > 0 ? turno.tiempo + pasoAndantes * ritmoRuta(d.raiz.position, objetivo) : fase;
      const u = (turno.tiempo % periodo) / periodo;
      const ida = u < .5;
      const avance = ida ? T.MathUtils.smoothstep(u, .05, .45) : 1 - T.MathUtils.smoothstep(u, .55, .95);
      const caminando = a > 0 && (ida ? u > .05 && u < .45 : u > .55 && u < .95);
      if (ida || !vuelta) ruta.getPoint(avance, d.raiz.position);
      else vuelta.getPoint(1 - avance, d.raiz.position);
      objetivo.copy(d.raiz.position);
      caja.visible = ida;
      const zancada = caminando ? Math.sin(a * 9 + fase) : 0;
      d.piernas.forEach((pierna, i) => { pierna.rotation.x = (i ? 1 : -1) * zancada * .5; });
      d.brazos.forEach((brazo, i) => { brazo.rotation.x = ida ? -1.25 : (i ? -1 : 1) * zancada * .45; });
      d.raiz.position.y = .05 + Math.abs(zancada) * .05;
    });
    // Zorros árticos trotando cerca de los pinos
    zorros.forEach(({ g, cuerpo, cola, x, z, fase }) => {
      const t = a * .5 + fase, ang = t;
      g.position.set(x + Math.cos(ang) * 1.3, 0, z + Math.sin(ang) * .9);
      cuerpo.position.y = a > 0 ? Math.abs(Math.sin(t * 7)) * .08 : 0;
      cola.rotation.y = Math.sin(t * 5) * .35;
    });
    // Humo de las chimeneas de la aldea
    humos.forEach(({ x, y, z, puffs }, h) => puffs.forEach((p, i) => {
      const k = (a * .4 + i / puffs.length + h * .13) % 1;
      p.position.set(x + k * .9 + Math.sin(k * 5 + i) * .15, y + k * 2.4, z + Math.sin(i * 3 + k * 4) * .12);
      p.scale.setScalar(.34 - .26 * k);
      p.material.opacity = .52 * (1 - k);
    }));
    tren.forEach((v, k) => {
      const ang = a * 1.1 - k * .42;
      v.position.set(centroArbol.x + Math.cos(ang) * radioVia, .12, centroArbol.z + Math.sin(ang) * radioVia);
      v.rotation.y = -ang;
    });
    tren[0].updateMatrixWorld();
    vaporTren.forEach((p, i) => {
      const k = (a * 1.4 + i / vaporTren.length) % 1;
      tren[0].localToWorld(puntoTren.set(0, .75 + k * .5, .26 - k * .3));
      sala.worldToLocal(puntoTren);
      p.position.copy(puntoTren);
      p.scale.setScalar(Math.max(.001, (.08 + k * .14) * (1 - k)));
    });
    chispas.forEach((c, i) => {
      const p = (a * .35 + i / chispas.length) % 1;
      c.position.set((i * .37 % 1 - .5) * 1.1 + Math.sin(a * 3 + i) * .1, .68 + p * 1.05, .78);
      c.scale.setScalar(.08 * (1 - p) + .02);
    });
  }
  const puntoVista=new T.Vector3(), cameraTarget=new T.Vector3(), cameraPosition=new T.Vector3();
  const santa = personaje(2.55, 10.2, true);
  santa.raiz.scale.setScalar(1.14);
  const gafas = grupo(santa.cabeza,0,.42,.364);
  for(const lado of [-1,1]){
    for(const y of [-.085,.085]) bloque(gafas,lado*.17,y,0,.255,.026,.035,oro);
    for(const dx of [-.12,.12]) bloque(gafas,lado*.17+dx,0,0,.025,.17,.035,oro);
  }
  bloque(gafas,0,.018,0,.1,.025,.035,oro);
  const asiento = grupo(sala,-2.45,0,-1.55);
  asiento.rotation.y = -.84;
  bloque(asiento,0,.36,-.08,1.52,.52,1.02,"#365468");
  bloque(asiento,0,1.22,-.47,1.56,1.55,.28,"#466a80");
  for(const lado of [-1,1]) bloque(asiento,lado*.71,.79,-.04,.24,.42,1.08,madera);
  // Sala nórdica junto al fuego. El corredor interior queda al este de la mesa baja.
  const sofaNordico = grupo(sala, -6.18, 0, -.28);
  sofaNordico.rotation.y = 1.06;
  bloque(sofaNordico, 0, .35, 0, 2.64, .45, .99, "#526967");
  bloque(sofaNordico, 0, .79, -.4, 2.65, .69, .22, "#425957");
  for (const x of [-1.18, 1.18]) {
    bloque(sofaNordico, x, .67, .02, .25, .44, 1, "#425957");
    for (const z of [-.3, .31]) bloque(sofaNordico, x, .105, z, .15, .21, .15, madera);
  }
  for (const x of [-.53, .53]) bloque(sofaNordico, x, .61, .095, .98, .16, .78, "#718986");
  for (const [x, color] of [[-.72, "#cd9568"], [.64, "#e5d4b7"]] as const) {
    bloque(sofaNordico, x, .87, -.195, .47, .47, .16, color).rotation.z = x * .22;
  }
  huella(sofaNordico, 0, -.04, 2.66, 1.09, "sofa-cafe");

  const mesaCafe = grupo(sala, -4.13, 0, -.88);
  for (const x of [-.55, .55]) for (const z of [-.26, .26]) {
    bloque(mesaCafe, x, .19, z, .09, .38, .09, "#423236");
  }
  bloque(mesaCafe, 0, .43, 0, 1.44, .13, .8, "#ae7956", false, "madera");
  bloqueCapa(mesaCafe, 0, .508, .075, 1.09, .018, .44, "#e4d1ac");
  volumen(mesaCafe);
  // Dejar libres la bandeja de la Sra. Claus y la esquina de la taza de Santa.
  bloque(mesaCafe, .51, .535, -.065, .32, .034, .26, "#386357");
  bloque(mesaCafe, .51, .555, -.065, .29, .017, .23, crema);
  for (const [x, z, y] of [[.445, -.1, .58], [.57, -.05, .58], [.48, -.04, .612]]) {
    bloque(mesaCafe, x, y, z, .118, .031, .106, "#ce8844");
    for (const dx of [-.03, .03]) bloque(mesaCafe, x + dx, y + .017, z + dx * .6, .021, .01, .023, "#542f26");
  }
  bloque(mesaCafe, .53, .59, -.29, .137, .19, .137, "#fff5dc");
  bloque(mesaCafe, .53, .71, -.29, .15, .019, .15, "#c1e3e6");
  for (const x of [.464, .596]) bloque(mesaCafe, x, .611, -.218, .014, .212, .012, "#d6eff1");
  const motasHogar = particulas(sala, 12, "#ffd78b");
  // Sitio de la bandeja sobre la mesa y de la taza de Santa, en la esquina que le queda a mano.
  const bandejaMesa = new T.Vector3(-.14, .54, .06), tazaMesa = new T.Vector3(.56, .52, .2);
  // Ambas copias conservan su padre y el mismo tamaño en el mundo durante toda la visita.
  const tazaSantaCafe = tazaChocolate(santa.brazos[1], 0, -.61, .12);
  const escalaTaza = 1 / santa.raiz.scale.x;
  tazaSantaCafe.g.scale.setScalar(escalaTaza);
  tazaSantaCafe.g.name = "chocolate-mano";
  tazaRoja.g.name = "chocolate-bandeja";
  const tazasServicio = [tazaRoja, tazaVerde, tazaSantaCafe];
  const agarre = new T.Vector3(), orientacionTaza = new T.Quaternion();
  const CONTACTO = .36;
  const alcanceTaza = () => suavizar(tomarSanta, 0, CONTACTO) * (1 - suavizar(tomarSanta, CONTACTO, 1));

  const lamparaSala = grupo(sala, -6.45, 0, 1.45);
  bloque(lamparaSala, 0, .07, 0, .5, .14, .5, "#353336");
  bloque(lamparaSala, 0, 1.05, 0, .075, 2, .075, "#353336");
  bloque(lamparaSala, 0, 2.05, 0, .58, .3, .56, "#cbac7d");
  bloque(lamparaSala, 0, 1.887, 0, .46, .038, .45, "#ffc56e", true);
  navegacion.circulo(lamparaSala.position.x, lamparaSala.position.z, .37);
  const luzSala = new T.PointLight("#ffd2a5", 2.5, 3.6);
  luzSala.position.set(0, 1.8, .12);
  lamparaSala.add(luzSala);

  for (const [x, z, alto] of [[-6.9, -1.99, .76], [-1.9, -3.81, .54]]) {
    const planta = grupo(sala, x, 0, z);
    bloque(planta, 0, .18, 0, .43, .36, .42, "#b3765e");
    bloque(planta, 0, .34, 0, .49, .1, .47, "#c28971");
    bloque(planta, 0, .397, 0, .36, .045, .35, "#50382f");
    bloque(planta, 0, .41 + alto / 2, 0, .07, alto, .075, "#52674d");
    for (const lado of [-1, 1]) {
      bloque(planta, lado * .14, .48 + alto * .65, 0, .35, .15, .18, "#537c54").rotation.z = lado * .53;
      bloque(planta, lado * .13, .48 + alto * .35, .09, .29, .13, .19, "#3d6648").rotation.z = lado * .68;
    }
    navegacion.circulo(x, z, .35);
  }

  const muebleCafe = escritorio(-6.65, 4.54, 1.5, .91, .69);
  bloque(muebleCafe, 0, .54, 0, 1.43, .64, .64, "#694d43");
  for (const x of [-.37, .37]) bloque(muebleCafe, x, .6, .332, .12, .07, .05, "#c6aa74");
  bloque(muebleCafe, -.13, 1.28, -.02, .78, .59, .53, "#333b42");
  bloque(muebleCafe, -.13, 1.52, .265, .69, .16, .064, "#a8b4b6");
  bloque(muebleCafe, -.36, 1.518, .305, .13, .045, .025, "#93d9bd", true);
  bloque(muebleCafe, .08, 1.51, .31, .074, .073, .033, "#ca8759");
  bloque(muebleCafe, -.13, 1.24, .318, .31, .105, .15, "#9da8aa");
  bloque(muebleCafe, -.13, 1.028, .29, .55, .072, .27, "#778184");
  bloque(muebleCafe, -.13, 1.12, .36, .13, .13, .13, "#efe5d4");
  bloque(muebleCafe, .48, 1.13, .04, .2, .28, .23, "#c7a37a");

  const GRAFITO = "#434d5e", GRAFITO_CLARO = "#5d697c";
  // A un lado de la mesa y vuelto hacia el duende: su rostro queda libre desde la portada.
  const monitor = grupo(mesaSanta, -.5, 1.06, .02);
  monitor.rotation.y = 155 * Math.PI / 180;
  bloque(monitor, 0, .02, 0, .34, .04, .22, GRAFITO_CLARO);
  bloque(monitor, 0, .16, -.05, .07, .26, .05, GRAFITO_CLARO);
  bloque(monitor, 0, .52, 0, 1, .58, .06, GRAFITO);
  const lienzoRutas = document.createElement("canvas");
  lienzoRutas.width = 384;
  lienzoRutas.height = 144;
  const texRutas = texturaPixel(lienzoRutas);
  texRutas.colorSpace = T.SRGBColorSpace;
  rotular(texRutas, idioma => {
    const ctx = lienzoRutas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#172f3a";
    ctx.fillRect(0, 0, 384, 144);
    ctx.fillStyle = "#dbf2df";
    ctx.font = "bold 20px monospace";
    ctx.fillText(translate(idioma, "Rutas de entrega"), 14, 30, 210);
    // Mapa a la izquierda, chat a la derecha.
    ctx.fillStyle = "#28505a";
    for (const [x, y, w, h] of [[20, 58, 52, 34], [60, 80, 36, 40], [116, 50, 66, 28], [140, 74, 60, 44]]) ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#69cfaa";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(30, 112);
    ctx.lineTo(74, 73);
    ctx.lineTo(120, 98);
    ctx.lineTo(182, 58);
    ctx.stroke();
    ctx.fillStyle = "#e0a850";
    for (const [x, y] of [[30, 112], [74, 73], [120, 98], [182, 58]]) ctx.fillRect(x - 5, y - 5, 10, 10);
    ctx.fillStyle = "#122430";
    ctx.fillRect(238, 0, 146, 144);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = ["#e0a850", "#69cfaa", "#c98a94"][i % 3];
      ctx.fillRect(250, 16 + 20 * i, 10, 10);
      ctx.fillStyle = "#7fa3ab";
      ctx.fillRect(268, 18 + 20 * i, 56 + i * 29 % 44, 6);
    }
  });
  const geoRutas = new T.PlaneGeometry(.94, .52);
  const matRutas = new T.MeshBasicMaterial({ map: texRutas, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  extras.push(geoRutas, matRutas, texRutas);
  const pantalla = new T.Mesh(geoRutas, matRutas);
  pantalla.position.set(0, .52, .033);
  monitor.add(pantalla);
  // Trasera oscura con una estrella polar discreta y el piloto de emisión.
  bloqueCapa(monitor, 0, .52, -.036, .5, .3, .014, "#1d222b");
  for (const [ancho, alto] of [[.035, .2], [.2, .035], [.085, .085]]) bloqueCapa(monitor, 0, .52, -.046 - ancho * .02, ancho, alto, .012, "#b98d49");
  const matPiloto = new T.MeshBasicMaterial();
  extras.push(matPiloto);
  const piloto = new T.Mesh(cubo, matPiloto);
  piloto.position.set(-.44, .28, -.034);
  piloto.scale.set(.035, .035, .014);
  monitor.add(piloto);
  const PILOTO_ENCENDIDO = new T.Color("#ff5a4f"), PILOTO_APAGADO = new T.Color("#5a1f25");
  // Barra LED fina, sujeta con una pinza al borde del monitor.
  bloque(monitor, 0, .825, .01, .07, .05, .1, laton);
  bloque(monitor, 0, .862, .05, .74, .03, .06, GRAFITO_CLARO);
  bloqueCapa(monitor, 0, .842, .055, .68, .014, .04, "#ffe3b0", true);

  // Teclado y ratón frente al duende.
  bloque(mesaSanta, .35, 1.078, -.24, .56, .035, .17, GRAFITO);
  bloqueCapa(mesaSanta, .35, 1.098, -.24, .5, .012, .12, "#56616f");
  bloque(mesaSanta, .76, 1.08, -.24, .08, .04, .12, GRAFITO);

  // Torre en el suelo, al costado: grafito con una sola franja cian.
  const torrePc = grupo(mesaSanta, -1.27, 0, .03);
  for (const dx of [-.11, .11]) bloque(torrePc, dx, .02, 0, .05, .04, .5, "#1d222b");
  bloque(torrePc, 0, .4, 0, .31, .72, .58, GRAFITO);
  bloqueCapa(torrePc, 0, .4, .294, .25, .64, .012, "#1d222b");
  bloqueNeon(torrePc, -.07, .4, .303, .022, .54, .012);
  bloqueCapa(torrePc, .06, .67, .303, .07, .02, .012, laton);
  bloqueCapa(torrePc, 0, .764, 0, .22, .012, .44, "#1d222b");
  huella(torrePc, 0, 0, .33, .6);

  // Brazo de micrófono delgado: sale del borde de la mesa y se queda por debajo y a un lado del rostro.
  const micro = grupo(mesaSanta, -.02, 1.06, -.1);
  bloque(micro, 0, .03, 0, .09, .06, .09, GRAFITO);
  const tramoBajo = bloque(micro, -.045, .21, 0, .028, .34, .028, GRAFITO_CLARO);
  tramoBajo.rotation.z = .26;
  bloque(micro, -.09, .375, 0, .05, .05, .05, laton);
  const tramoAlto = bloque(micro, .015, .345, 0, .22, .026, .026, GRAFITO_CLARO);
  tramoAlto.rotation.z = -.29;
  bloque(micro, .125, .27, 0, .085, .15, .085, GRAFITO);
  bloque(micro, .125, .325, 0, .092, .02, .092, laton);

  // Adornos suspendidos. Los remates y luces comparten los lotes del interior.
  for (const z of [2.71, 8.06]) {
    const alto = (x: number) => 5.84 - .61 * (1 - (x / 7.2) ** 2);
    for (let i = 0; i < 24; i++) {
      const x = -7.2 + .6 * i;
      const y0 = alto(x), y1 = alto(x + .6);
      bloque(sala, x + .3, (y0 + y1) / 2, z, Math.hypot(.6, y1 - y0), .135, .19, i % 2 ? "#356648" : "#234d3b").rotation.z = Math.atan2(y1 - y0, .6);
      if (i % 2 === 0) {
        bloque(sala, x + .3, alto(x + .3) - .132, z + .042, .088, .1, .084, "#ffcf8c", true);
      } else {
        bloque(sala, x + .3, alto(x + .3) - .142, z + .063, .052, .13, .055, oro);
        bloque(sala, x + .3, alto(x + .3) - .247, z + .065, .163, .153, .166, i % 4 === 1 ? rojo : "#d9a05b");
      }
    }
  }

  function cuadroVoxel(
    x: number, y: number, z: number, giro: number, ancho: number, alto: number,
    pixelesX: number, pixelesY: number, dibujar: (ctx: CanvasRenderingContext2D) => void,
  ) {
    const marco = grupo(sala, x, y, z);
    marco.rotation.y = giro;
    bloque(marco, 0, 0, 0, ancho + .21, alto + .19, .102, "#8d6549");
    bloqueCapa(marco, 0, 0, .067, ancho + .096, alto + .074, .031, "#caa16a");
    const lienzo = document.createElement("canvas");
    lienzo.width = pixelesX;
    lienzo.height = pixelesY;
    const ctx = lienzo.getContext("2d");
    if (ctx) dibujar(ctx);
    const textura = texturaPixel(lienzo);
    textura.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicMaterial({ map: textura, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    extras.push(textura, material);
    const lienzoVoxel = new T.Mesh(geoLuz, material);
    lienzoVoxel.scale.set(ancho, alto, 1);
    lienzoVoxel.position.z = .097;
    marco.add(lienzoVoxel);
  }
  cuadroVoxel(-7.62, 3.86, 1.21, Math.PI / 2, 3.46, 1.77, mapaTierra[0].length, mapaTierra.length, ctx => {
    ctx.fillStyle = "#203d46";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    // La cuadrícula va de oeste a este y de sur a norte. El lienzo empieza arriba.
    mapaTierra.forEach((fila, surANorte) => {
      const y = mapaTierra.length - 1 - surANorte;
      for (let x = 0; x < fila.length; x++) {
        if (fila[x] !== "1") continue;
        ctx.fillStyle = (x + 2 * y) % 8 < 3 ? "#6b9f85" : "#517c6e";
        ctx.fillRect(x, y, 1, 1);
      }
    });
    const poloX = ctx.canvas.width / 2, poloY = 1;
    ctx.strokeStyle = "#e6b870";
    ctx.fillStyle = "#ffdb8a";
    // Centros de celda de tierra.json, a intervalos de cuatro grados.
    for (const [lat, lon] of [[40, -100], [-16, -60], [8, 0], [24, 80], [-24, 132]]) {
      const x = (lon + 180) / 4, y = (88 - lat) / 4;
      ctx.beginPath();
      ctx.moveTo(poloX, poloY);
      ctx.quadraticCurveTo((poloX + x) / 2, y * .23, x, y);
      ctx.stroke();
      ctx.fillRect(x - 1, y - 1, 3, 3);
    }
    ctx.fillRect(poloX - 1, poloY - 1, 3, 3);
  });
  cuadroVoxel(-2.76, 3.61, -4.48, 0, 1.11, 1.34, 27, 32, ctx => {
    ctx.fillStyle = "#826c57";
    ctx.fillRect(0, 0, 27, 32);
    ctx.fillStyle = "#bba98a";
    ctx.fillRect(4, 3, 19, 26);
    ctx.fillStyle = "#282b33";
    ctx.fillRect(8, 9, 12, 12);
    ctx.fillRect(5, 9, 4, 12);
    ctx.fillRect(19, 9, 4, 12);
    ctx.fillRect(9, 20, 10, 6);
    ctx.fillStyle = "#9e4740";
    ctx.fillRect(9, 22, 10, 2);
    ctx.fillStyle = "#655049";
    ctx.fillRect(10, 16, 8, 4);
    ctx.fillStyle = "#eac687";
    ctx.fillRect(10, 13, 2, 2);
    ctx.fillRect(16, 13, 2, 2);
    ctx.fillStyle = "#171b22";
    ctx.fillRect(13, 17, 4, 2);
  });
  cuadroVoxel(3.56, 3.65, -4.47, 0, 1.55, 1.04, 36, 24, ctx => {
    ctx.fillStyle = "#2c4a58";
    ctx.fillRect(0, 0, 36, 24);
    ctx.fillStyle = "#c5d5d0";
    ctx.fillRect(0, 18, 36, 6);
    ctx.fillStyle = "#983c43";
    ctx.fillRect(8, 9, 4, 8);
    ctx.fillRect(11, 13, 16, 5);
    ctx.fillRect(25, 11, 5, 6);
    ctx.fillStyle = "#e2b964";
    ctx.fillRect(9, 20, 21, 2);
    ctx.fillRect(14, 17, 2, 4);
    ctx.fillRect(25, 17, 2, 4);
    ctx.fillRect(30, 18, 3, 2);
    ctx.fillStyle = "#f5dfae";
    for (const [x, y] of [[5, 5], [14, 4], [31, 7], [25, 3]]) ctx.fillRect(x, y, 2, 2);
  });

  for (const [x, z] of [[-7.39, 7.04], [7.37, 7.17]]) {
    const farolSala = grupo(sala, x, 0, z);
    bloque(farolSala, 0, .12, 0, .53, .24, .51, "#503d35");
    bloque(farolSala, 0, .31, 0, .39, .145, .37, "#323238");
    bloque(farolSala, 0, .51, 0, .264, .298, .254, "#ffc98b", true);
    for (const dx of [-.155, .155]) for (const dz of [-.15, .15]) {
      bloque(farolSala, dx, .505, dz, .037, .32, .039, "#40383b");
    }
    bloque(farolSala, 0, .704, 0, .404, .09, .392, "#38363a");
    navegacion.circulo(x, z, .38);
  }
  const cestoLena = grupo(sala, -7.07, 0, -3.12);
  bloque(cestoLena, 0, .222, 0, .59, .436, .53, "#966348", false, "madera");
  for (const x of [-.21, 0, .21]) {
    const tronco = bloque(cestoLena, x, .455, .055, .135, .16, .47, "#654432");
    tronco.rotation.y = x * .8;
    bloqueCapa(cestoLena, x, .455, .309, .1, .104, .028, "#b68155");
  }
  volumen(cestoLena);
  for (const [x, z, color] of [[-7.13, 9.22, "#47796b"], [7.29, 9.14, "#ab514d"]] as const) {
    const rincon = grupo(sala, x, 0, z);
    cajaRegalo(rincon, 0, 0, 0, .59, color, oro);
    cajaRegalo(rincon, .23, .621, -.035, .33, "#4d7790", crema);
    cajaRegalo(rincon, .52, 0, .18, .37, "#b67d52", crema);
    volumen(rincon);
  }
  const camaBlacky = grupo(sala, -5.57, 0, 2.48);
  bloque(camaBlacky, 0, .11, 0, 2.17, .22, 1.39, "#66584e");
  bloque(camaBlacky, 0, .25, 0, 1.98, .15, 1.22, "#e1c9a8");
  bloque(camaBlacky, 0, .32, -.59, 2.12, .29, .18, "#af8971");
  // El costado de delante baja casi hasta el suelo.
  bloque(camaBlacky, 0, .265, .605, 2.17, .4, .21, "#af8971");
  bloque(camaBlacky, -.99, .32, 0, .19, .29, 1.03, "#af8971");
  bloqueCapa(camaBlacky, -.26, .347, .04, 1.27, .044, .96, "#a5303a");
  bloque(camaBlacky, -.28, .382, .035, .37, .03, .115, oro);
  for (const x of [-.48, -.08]) bloque(camaBlacky, x, .385, .035, .126, .033, .246, oro);
  huella(camaBlacky, 0, 0, 2.17, 1.39, "cama-blacky");
  const lienzoSiesta = document.createElement("canvas");
  lienzoSiesta.width = lienzoSiesta.height = 64;
  const letrasSiesta = lienzoSiesta.getContext("2d");
  if (letrasSiesta) {
    letrasSiesta.font = "bold 53px monospace";
    letrasSiesta.fillStyle = "#ffe8a5";
    letrasSiesta.fillText("Z", 15, 50);
  }
  const texSiesta = texturaPixel(lienzoSiesta);
  texSiesta.colorSpace = T.SRGBColorSpace;
  extras.push(texSiesta);
  const suenoBlacky = Array.from({ length: 3 }, () => {
    const material = new T.SpriteMaterial({ map: texSiesta, transparent: true, depthWrite: false });
    extras.push(material);
    const sprite = new T.Sprite(material);
    sprite.visible = false;
    camaBlacky.add(sprite);
    return sprite;
  });
  const cartaAbierta = grupo(santa.cuerpo,0,1.3,.61);
  cartaAbierta.rotation.x=-.14;
  bloque(cartaAbierta,0,0,0,1.04,.70,.035,"#ffebc5");
  for(let i=0;i<4;i++) bloque(cartaAbierta,-.11,.17-i*.087,.024,i===3?.36:.60,.018,.014,"#ab886a");
  bloque(cartaAbierta,.34,.19,.025,.13,.15,.025,rojo);
  const brillo = grupo(cartaAbierta,.39,.24,.05);
  bloque(brillo,0,0,0,.18,.035,.035,oro,true);
  bloque(brillo,0,0,0,.035,.18,.035,oro,true);
  const sillaStreamer = grupo(mesaSanta, .35, 0, -.87);
  bloque(sillaStreamer, 0, .05, 0, .6, .06, .1, GRAFITO);
  bloque(sillaStreamer, 0, .05, 0, .1, .058, .6, GRAFITO);
  bloque(sillaStreamer, 0, .22, 0, .09, .3, .09, "#78848d");
  bloque(sillaStreamer, 0, .44, 0, .66, .14, .6, GRAFITO_CLARO);
  bloque(sillaStreamer, 0, 1, -.29, .54, 1.02, .1, GRAFITO);
  for (const lado of [-1, 1]) {
    bloque(sillaStreamer, lado * .3, .96, -.26, .1, .74, .16, GRAFITO_CLARO);
    bloqueCapa(sillaStreamer, lado * .2, 1, -.236, .03, .84, .014, laton);
  }
  bloque(sillaStreamer, 0, 1.42, -.225, .34, .14, .05, "#2f7f7a");
  huella(sillaStreamer, 0, 0, .71, .69, "silla-streamer");
  const asientoStreamer = aMundo(sillaStreamer, 0, 0, .07);
  const ayudante = personaje(asientoStreamer.x, asientoStreamer.z, false, "#253e66", "stream");
  ayudante.raiz.rotation.y = mesaSanta.rotation.y;
  ayudante.raiz.scale.setScalar(.75);
  ayudante.raiz.position.y = .25;
  ayudante.piernas.forEach(pierna => { pierna.rotation.x = -1.2; });
  ayudante.brazos[0].rotation.x = -1.2;
  const sudadera = ayudante.cuerpo;
  bloque(sudadera, 0, 1.42, -.22, .96, .25, .38, "#324f79");
  bloque(sudadera, 0, .97, 0, .94, .29, .7, "#192e50");
  for (const lado of [-1, 1]) {
    bloqueNeon(sudadera, lado * .105, 1.33, .29, .03, .27, .035);
    bloque(sudadera, lado * .29, .98, .36, .04, .18, .024, "#4993ac").rotation.z = lado * .48;
  }
  const avisoChat = grupo(monitor, 0, .97, 0);
  bloque(avisoChat, 0, 0, 0, .42, .19, .06, GRAFITO);
  for (const x of [-.11, 0, .11]) bloqueNeon(avisoChat, x, 0, 0, .055, .055, .08);
  // Audífonos de copa cerrada: diadema fina sobre el gorro, aro cian y centro dorado.
  const audifonos = grupo(ayudante.cabeza, 0, 0, 0);
  bloque(audifonos, 0, .965, 0, .84, .05, .12, GRAFITO);
  bloqueCapa(audifonos, 0, .992, 0, .5, .012, .08, laton);
  for (const lado of [-1, 1]) {
    bloque(audifonos, lado * .447, .75, 0, .05, .48, .1, GRAFITO);
    bloque(audifonos, lado * .5, .4, 0, .17, .34, .32, GRAFITO);
    bloqueNeon(audifonos, lado * .588, .4, 0, .014, .24, .22);
    bloqueCapa(audifonos, lado * .598, .4, 0, .014, .17, .15, GRAFITO);
    bloqueCapa(audifonos, lado * .608, .4, 0, .014, .07, .07, laton);
  }

  // Control de calidad: chaleco, gafas levantadas y lector de mano.
  const empaquetador = personaje(-.6, -2.95, false, "#852f49", "control");
  bloque(empaquetador.cuerpo, 0, 1.3, .29, .13, .44, .04, crema);
  bloque(empaquetador.cuerpo, -.25, 1.27, .3, .2, .13, .05, oro);
  for (const lado of [-1, 1]) {
    bloque(empaquetador.cabeza, lado * .17, .69, .38, .31, .18, .08, GRAFITO);
    bloque(empaquetador.cabeza, lado * .17, .69, .43, .23, .11, .03, "#92c6ce");
  }
  const banco = escritorio(-.6,-2.08,1.55,.95,.75);
  const paquete = grupo(banco, .32, 1.2, -.09);
  bloque(paquete, 0, 0, 0, .6, .34, .46, "#c08a55");
  bloqueCapa(paquete, 0, 0, .235, .1, .34, .012, "#f6e7c4");
  bloque(paquete, 0, .177, 0, .6, .014, .11, "#fff3d6");
  cajaRegalo(banco, -.48, 1.03, 0, .32, "#477765", oro);
  const lector = grupo(empaquetador.mano, 0, -.05, 0);
  bloque(lector, 0, 0, .02, .1, .2, .12, GRAFITO);
  bloque(lector, 0, -.04, .13, .16, .25, .12, "#e9ac43");
  const lecturaCaja = grupo(paquete, 0, .19, 0);
  bloqueNeon(lecturaCaja, 0, 0, 0, .025, .012, .32);

  // Ayuda a llenar el carro. El regalo cuelga de su cuerpo y siempre queda entre sus manos.
  const envolvedor = personaje(5.45,2.85,false,"#aa4650");
  envolvedor.raiz.rotation.y = 1.15;
  cajaRegalo(envolvedor.cuerpo, 0, .98, .62, .44, "#477765", oro);

  // Archivista: clasifica la correspondencia sobre un pergamino que baja hasta el suelo.
  const mesaArchivo = escritorio(-5.55, 7.35, 1.9, .95, .8);
  const pergamino = grupo(mesaArchivo, .05, 0, 0);
  bloque(pergamino, 0, 1.045, .03, .64, .025, .86, crema);
  bloque(pergamino, 0, .54, .46, .64, 1.03, .025, crema);
  bloque(pergamino, 0, .025, .73, .64, .025, .56, crema);
  for (const [y, z] of [[1.11, -.36], [.1, 1.02]]) {
    bloque(pergamino, 0, y, z, .68, .15, .15, "#f1d49c");
    for (const lado of [-1, 1]) bloque(pergamino, lado * .38, y, z, .08, .09, .09, madera);
  }
  for (let i = 0; i < 6; i++) {
    bloqueCapa(pergamino, .06, .9 - i * .12, .476, i % 3 === 2 ? .3 : .4, .035, .012, "#8d6243");
    bloqueCapa(pergamino, -.23, .9 - i * .12, .476, .07, .07, .012, i < 4 ? verde : rojo);
  }
  for (let i = 0; i < 4; i++) bloqueCapa(pergamino, 0, 1.06, .32 - i * .13, .42, .012, .035, "#8d6243");
  huella(mesaArchivo, .05, .75, .86, .72);
  // Bandeja con separadores: cartas crema, rojas y verdes.
  const bandejaCartas = grupo(mesaArchivo, -.64, 1.03, 0);
  bloque(bandejaCartas, 0, .03, 0, .46, .06, .62, "#6b3f2a");
  for (const x of [-.22, .22]) bloque(bandejaCartas, x, .13, 0, .04, .2, .62, "#6b3f2a");
  [crema, rojo, verde].forEach((color, i) => {
    const z = .2 - i * .2;
    bloque(bandejaCartas, 0, .1, z - .1, .42, .14, .03, "#93583c");
    for (let k = 0; k < 2; k++) bloque(bandejaCartas, k * .03 - .015, .21 + k * .035, z - k * .06, .36, .28, .025, color);
    bloqueCapa(bandejaCartas, -.015, .25, z + .015, .08, .08, .02, oro);
  });
  bloque(mesaArchivo, .62, 1.09, .18, .17, .13, .17, "#1f2a3a");
  bloque(mesaArchivo, .62, 1.17, .18, .1, .04, .1, "#2b2a2e");
  for (let k = 0; k < 4; k++) bloque(mesaArchivo, .68 + (k % 2) * .025, 1.05 + k * .04, -.17, .38, .036, .26, k % 2 ? "#f3e6c8" : "#fff8e6");
  bloque(mesaArchivo, .69, 1.195, -.17, .09, .02, .09, rojo);

  const archivista = personaje(-5.5,6.44,false,"#8e5751");
  archivista.raiz.rotation.y = .2;
  const lentes = grupo(archivista.cabeza, 0, .42, .364);
  for (const lado of [-1, 1]) {
    for (const y of [-.085, .085]) bloque(lentes, lado * .17, y, 0, .24, .03, .035, oro);
    for (const dx of [-.11, .11]) bloque(lentes, lado * .17 + dx, 0, 0, .03, .17, .035, oro);
  }
  bloque(lentes, 0, .02, 0, .1, .03, .035, oro);
  const plumaArchivo = grupo(archivista.mano, 0, -.04, .02);
  plumaArchivo.rotation.set(.8, 0, -.42);
  bloque(plumaArchivo, 0, .2, 0, .03, .66, .03, "#8d6243");
  bloque(plumaArchivo, 0, -.15, 0, .035, .07, .035, "#30283a");
  bloque(plumaArchivo, .03, .38, 0, .17, .36, .03, "#fffaf0");
  bloque(plumaArchivo, .02, .6, 0, .11, .12, .03, "#7fc6d8");

  const sobre = grupo(escena, -3.51, 1.33, 23.6);
  bloque(sobre, 0, 0, 0, .55, .058, .36, "#fff0bd", true);
  bloque(sobre, 0, .035, .048, .09, .025, .09, rojo, true).rotation.y = Math.PI / 4;
  for (const lado of [-1, 1]) {
    bloque(sobre, lado * .091, .033, -.023, .25, .014, .019, "#d6a66c").rotation.y = lado * -.65;
  }

  // Atril inclinado bajo la carta y destello dorado sutil
  const atril = grupo(escena, -3.51, 1.22, 23.6);
  atril.rotation.x = .32;
  bloque(atril, 0, .03, 0, .98, .04, .66, "#8a5638");
  bloque(atril, 0, .06, .32, .98, .04, .04, "#6b3f2a");
  const matHaloSobre = traslucido("#ffd98a", .2);
  matHaloSobre.blending = T.AdditiveBlending;
  const haloSobre = new T.Mesh(cubo, matHaloSobre);
  haloSobre.scale.set(.66, .012, .46);
  haloSobre.position.y = -.035;
  sobre.add(haloSobre);
  const chispaSobre = grupo(sobre, .2, .05, -.1);
  bloque(chispaSobre, 0, 0, 0, .14, .02, .02, oro, true);
  bloque(chispaSobre, 0, 0, 0, .02, .02, .14, oro, true);

  // Decoración del escritorio: tintero con pluma, farolito y cartas atadas
  const deco = grupo(escena, -3.65, 1.21, 23.78);
  bloque(deco, .82, .09, -.18, .2, .18, .2, "#1f2a3a");
  bloque(deco, .82, .2, -.18, .12, .05, .12, "#2b2a2e");
  const pluma = grupo(deco, .86, .22, -.2);
  pluma.rotation.set(.35, 0, -.35);
  bloque(pluma, 0, .25, 0, .025, .5, .025, "#e9dcc0");
  bloque(pluma, .045, .32, 0, .08, .34, .02, "#fffaf0");
  const farolito = grupo(deco, .82, 0, .24);
  bloque(farolito, 0, .025, 0, .22, .05, .22, "#2b2a2e");
  bloque(farolito, 0, .17, 0, .13, .22, .13, "#ffd27a", true);
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) bloque(farolito, dx * .075, .17, dz * .075, .025, .24, .025, "#2b2a2e");
  bloque(farolito, 0, .31, 0, .2, .05, .2, "#2b2a2e");
  bloque(farolito, 0, .37, 0, .05, .08, .05, "#2b2a2e");
  const luzFarolito = luzExterior("#ffc979", 3.5, 3.2);
  luzFarolito.position.set(0, .22, 0);
  farolito.add(luzFarolito);
  const atado = grupo(deco, -.8, 0, .04);
  atado.rotation.y = .25;
  for (let k = 0; k < 4; k++) bloque(atado, (k % 2) * .03, .03 + k * .045, 0, .42, .04, .28, k % 2 ? "#f3e6c8" : "#fff3d6");
  bloque(atado, 0, .1, 0, .05, .2, .29, rojo);
  bloque(atado, 0, .1, 0, .43, .2, .05, rojo);
  bloque(atado, 0, .21, 0, .16, .05, .08, rojo);

  const luzCielo = new T.HemisphereLight();
  escena.add(luzCielo);
  const luz = new T.DirectionalLight();
  // Solo los edificios fijos y pinos proyectan sobre la nieve. Un mapa compartido
  // evita volver a dibujar la aldea para cada farol o fotograma de animación.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  luz.castShadow = true;
  luz.shadow.mapSize.set(1024, 1024);
  // Medir en el espacio de la luz una vez por franja, después del instanciado.
  function encuadrarSombra() {
    escena.updateMatrixWorld(true);
    luz.shadow.updateMatrices(luz);
    const cam = luz.shadow.camera, limites = new T.Box3(), caja = new T.Box3();
    const transformacion = new T.Matrix4();
    escena.traverse(obj => {
      if (!(obj instanceof T.Mesh) || !obj.castShadow) return;
      const forma = obj instanceof T.InstancedMesh ? obj : obj.geometry;
      if (!forma.boundingBox) forma.computeBoundingBox();
      transformacion.multiplyMatrices(cam.matrixWorldInverse, obj.matrixWorld);
      limites.union(caja.copy(forma.boundingBox!).applyMatrix4(transformacion));
    });
    cam.left = limites.min.x - 1;
    cam.right = limites.max.x + 1;
    cam.bottom = limites.min.y - 1;
    cam.top = limites.max.y + 1;
    cam.near = Math.max(.1, -limites.max.z - 1);
    // Incluir la recepción en la nieve incluso con el sol rasante.
    cam.far = -limites.min.z + 1 + 18 * luz.position.length() / luz.position.y;
    cam.updateProjectionMatrix();
    luz.shadow.needsUpdate = true;
  }
  luz.shadow.bias = -.0005;
  luz.shadow.normalBias = .02;
  luz.shadow.autoUpdate = false;
  for (const edificio of [...edificiosFijos, torre, establo, estacion, fabrica]) edificio.traverse(obj => {
    if (obj instanceof T.Mesh && obj.material instanceof T.MeshLambertMaterial && !obj.material.polygonOffset) obj.castShadow = true;
  });
  // Dibujar la nieve al final de los opacos evita calcular luces y sombras
  // en los píxeles que ya cubren los edificios.
  suelo.renderOrder = 1;
  suelo.receiveShadow = true;
  escena.add(luz);
  const luzVentana = new T.DirectionalLight("#a0c8ff", .62);
  luzVentana.position.set(1, 5, -8);
  escena.add(luzVentana);
  // Contorno frío y rasante, opuesto a la luz principal: recorta el costado derecho de edificios y personajes.
  // Sin sombras ni pasadas extra, y tan bajo que apenas toca la nieve.
  const luzContorno = new T.DirectionalLight("#86b4ff", 0);
  luzContorno.position.set(24, 6, -13);
  escena.add(luzContorno);

  // ---- Amanecer, día, atardecer o noche según el reloj del visitante ----
  const boveda = bovedaPolar();
  escena.add(boveda.malla);
  extras.push(boveda.malla.geometry, boveda.malla.material);
  const vidrioApagado = new T.Color("#5c7196"), blanco = new T.Color(0xffffff), tinte = new T.Color();
  let franja: Franja | undefined;
  let minutoSolar = -1;
  let nocheBlacky = false;
  /** Lo que cambia con la hora: solo cielo y luces, nunca los personajes. El orden es el de `pintarCielo`. */
  type Cielo = { colores: T.Color[]; numeros: number[]; ambiente: (typeof ambientes)[Franja] };
  const FUNDIDO_MS = 8000;
  let fundido: { desde: Cielo; hasta: Cielo; inicio: number; relevo: boolean } | undefined;
  let cielo: Cielo | undefined;
  function cieloDe(actual: Franja, minuto: number): Cielo {
    const ambiente = ambientes[actual], tarde = actual === "atardecer", h = ambiente.horizonte;
    // La noche no tiene bóveda: en el fundido se pinta lisa, del color del horizonte.
    const boveda = ambiente.boveda ?? { medio: h, alto: h, halo: h, fuerza: 0 };
    return {
      ambiente,
      colores: [
        h, boveda.medio, boveda.alto, boveda.halo, ambiente.cielo, ambiente.suelo, ambiente.brilloNieve,
        tarde ? "#ffb697" : "#ffffff", tarde ? "#f4dfdf" : "#d9e5f5", tarde ? "#503647" : "#2b3a52",
      ].map(color => new T.Color(color)),
      numeros: [
        // El fondo montañoso queda entre 60 y 70 unidades detrás de la aldea.
        tarde ? 29 : 38, tarde ? 122 : 115, tarde ? .32 : .16,
        // Solo las primeras estrellas al empezar la tarde. Las cortinas llegan después.
        tarde ? 8 + Math.round(42 * suavizar(minuto, 8, 118)) : actual === "noche" ? 110 : 0,
        tarde ? .18 * suavizar(minuto, 55, 120) : actual === "noche" ? 1 : 0,
        ambiente.difusa, ambiente.contraluz, ambiente.contorno,
        tarde ? T.MathUtils.lerp(ambiente.faroles, 1, suavizar(minuto, 0, 110)) : ambiente.faroles,
        boveda.fuerza, boveda.altura ?? .3,
      ],
    };
  }
  function pintarCielo({ colores, numeros }: Cielo, conBoveda: boolean) {
    const [horizonte, medio, alto, halo, difusa, suelo, brilloNieve, reflejo, nieve, monticulo] = colores;
    const [cerca, lejos, opacidadReflejo, estrellas, aurora, intensidad, contraluz, contorno, faroles, fuerza, altura] = numeros;
    fondo.copy(horizonte);
    niebla.color.copy(horizonte);
    niebla.near = cerca;
    niebla.far = lejos;
    boveda.pintar(conBoveda, { horizonte, medio, alto, halo, fuerza, altura });
    matReflejo.color.copy(reflejo);
    matReflejo.opacity = opacidadReflejo;
    matSuelo.color.copy(nieve);
    matSuelo.emissive.copy(brilloNieve);
    matMonticulo.emissive.copy(monticulo);
    cieloNocturno.visible = estrellas > 0;
    estrellasFijas.children.forEach((e, i) => { e.visible = i < estrellas; });
    auroras.visible = aurora > 0;
    cortinas.forEach(m => { m.uniforms.uVisibilidad.value = aurora; });
    luzCielo.color.copy(difusa);
    luzCielo.groundColor.copy(suelo);
    luzCielo.intensity = intensidad;
    luzVentana.intensity = contraluz;
    luzContorno.intensity = contorno;
    nivelFaroles = faroles;
    lucesExteriores.forEach(({ luz: l, base }) => { l.intensity = base * nivelFaroles; });
    tinte.copy(vidrioApagado).lerp(blanco, nivelFaroles);
    vidrios.forEach(({ material, encendido }) => material.color.copy(encendido).multiply(tinte));
    matLuz.opacity = nivelFaroles;
    matBrilloFarol.opacity = .28 * nivelFaroles;
    matBrilloCamino.opacity = .12 * nivelFaroles;
  }
  function ponerSol(ambiente: Cielo["ambiente"]) {
    luz.color.set(ambiente.sol);
    luz.position.set(...ambiente.posicion);
    encuadrarSombra();
  }
  /** Un paso del fundido por cuadro. El sol se apaga, cambia de sitio sin que se vea saltar la sombra y vuelve. */
  function avanzarFundido() {
    if (!fundido) return;
    const { desde, hasta, inicio } = fundido;
    const k = Math.min(1, (performance.now() - inicio) / FUNDIDO_MS), s = suavizar(k, 0, 1);
    if (k >= .5 && !fundido.relevo) { fundido.relevo = true; ponerSol(hasta.ambiente); }
    luz.intensity = k < .5 ? desde.ambiente.intensidad * (1 - suavizar(k, 0, .5)) : hasta.ambiente.intensidad * suavizar(k, .5, 1);
    if (k < 1) {
      pintarCielo({
        ambiente: hasta.ambiente,
        colores: desde.colores.map((color, i) => color.clone().lerp(hasta.colores[i], s)),
        numeros: desde.numeros.map((n, i) => T.MathUtils.lerp(n, hasta.numeros[i], s)),
      }, true);
      return;
    }
    fundido = undefined;
    pintarCielo(hasta, !!hasta.ambiente.boveda);
    delete game?.dataset.fundido;
  }
  function ambientar() {
    encenderTorre();
    const ahora = ahoraLocal();
    const hora = horaAldea(window.location.search, ahora);
    nocheBlacky = duermeBlacky(hora);
    const actual = franjaDeHora(hora);
    const tarde = actual === "atardecer";
    const minuto = tarde ? (hora - 17) * 60 + (inicioReloj === undefined ? ahora.getMinutes() : Math.floor(inicioReloj / 60) % 60) : -1;
    if (actual === franja && minuto === minutoSolar) return;
    const cambio = actual !== franja, anterior = cielo;
    minutoSolar = minuto;
    franja = actual;
    cielo = cieloDe(actual, minuto);
    if (cambio && anterior) {
      fundido = { desde: anterior, hasta: cielo, inicio: performance.now(), relevo: false };
      if (game) game.dataset.fundido = "";
    } else if (fundido) {
      fundido.hasta = cielo;
    } else {
      pintarCielo(cielo, !!cielo.ambiente.boveda);
      if (cambio) { luz.intensity = cielo.ambiente.intensidad; ponerSol(cielo.ambiente); }
    }
    // La hoja de estilos refuerza el contraste de los rótulos cuando el cielo es claro.
    if (game) game.dataset.franja = franja;
    programar();
  }

  const paneles = game?.querySelector<HTMLElement>(".game-panels");
  const movil = matchMedia(pantallaMovil);
  const tablet = matchMedia(tabletVertical);
  const preferencia = matchMedia("(prefers-reduced-motion: reduce)");
  const mesaSobre = sobre.position.clone();
  const manoMensajero = new T.Vector3();
  const manoSanta = new T.Vector3();
  const objetivo = new T.Vector3();
  const suavizar = T.MathUtils.smoothstep;
  let enViaje = false;
  let mensajeroEnPorche = false;
  let inicioPliegue = 0;
  let inicioConsejo = 0;
  let alRecibir: (() => void) | undefined;
  function confirmarRecepcion() {
    alRecibir?.();
    alRecibir = undefined;
  }
  let entregada = false;
  let visible = false;
  let frame = 0;
  const markers = Array.from(game?.querySelectorAll<HTMLButtonElement>("[data-point]") ?? []);
  const anchors = [new T.Vector3(-3.65,1.8,23.8),new T.Vector3(),new T.Vector3(5.35,4.6,-2.43),
    new T.Vector3(2.55,3.1,10.2),new T.Vector3(-4.85,2.6,-3.04),new T.Vector3(5.35,1.3,.9),
    new T.Vector3(-13.5,4.4,12.5)];
  // Dirección hacia la que mira la esfera del reloj (la torre gira hacia la cámara inicial).
  const frenteTorre = new T.Vector3(Math.sin(Math.atan2(20.5,23.5)),0,Math.cos(Math.atan2(20.5,23.5)));
  mensajero.raiz.userData.point = 1;
  arbol.userData.point = 2;
  santa.raiz.userData.point = 3;
  chimenea.userData.point = 4;
  // Huellas en el suelo. Escaleras, alfombras y andadores se pueden pisar.
  for (const obj of [chimenea, buzon, caldero]) volumen(obj);
  // La caseta está girada: por tramos deja libre el paso hacia los regalos del trineo.
  for (const x of [-.79, -.26, .26, .79]) huella(caseta, x, 0, .53, 1.26);
  huella(casita, 0, 0, 3.02, 2.49);
  huella(establo, 0, .03, 5.21, 3.74);
  huella(fabrica, 0, .04, 5.4, 4.1);
  huella(torre, 0, 0, 2.3, 2.3);
  // La plazoleta entera es sólida para quien camina: nadie se mete entre el banco y la torre.
  navegacion.circulo(torre.position.x, torre.position.z, RADIO_PLAZA);
  huella(iglu, 0, 1.99, 1.06, .75);
  navegacion.circulo(iglu.position.x, iglu.position.z, 1.96);
  navegacion.circulo(oso.position.x, oso.position.z, .84);
  huella(arbol, 0, 0, 2.92, 2.92);
  navegacion.circulo(poste.position.x, poste.position.z, .39);
  huella(rotulo, 0, 0, .7, .6);
  for (const x of [-1.05, 3.45]) navegacion.circulo(x, 10.75, .16);
  huella(asiento, 0, -.02, 1.67, 1.28, "sillon");

  const blacky = grupo(fuera, 0, .02, 0);
  const perro = grupo(blacky, 0, 0, 0);
  perro.userData.toque = "blacky";
  const {patas, torso, cuelloBlacky, cabeza, ojos, brilloOjos, barbilla, lengua, orejas, cola, punta} = crearBlacky(perro, extras);
  const aro = new T.Mesh(new T.RingGeometry(.87, .91, 48),
    new T.MeshBasicMaterial({ color: "#ffdf93", transparent: true, opacity: .65, depthWrite: false }));
  extras.push(aro.geometry, aro.material);
  aro.rotation.x = -Math.PI / 2;
  aro.position.y = .035;
  aro.visible = false;
  blacky.add(aro);
  const direccionBlacky = new T.Vector3();
  // Cada patada lanza una pequeña tanda de nieve hacia atrás.
  const nievePatas = new T.InstancedMesh(cubo, materialDe("#eef7ff"), 12);
  mallasInstanciadas.push(nievePatas);
  nievePatas.boundingSphere = new T.Sphere(new T.Vector3(0, .25, .35), 1);
  nievePatas.raycast = () => {};
  perro.add(nievePatas);
  const copo = new T.Matrix4();
  function escarbarNieve(fase: number, fuerza: number) {
    nievePatas.visible = fuerza > .05;
    if (!nievePatas.visible) return;
    for (let i = 0; i < nievePatas.count; i++) {
      const lado = i % 2 ? 1 : -1;
      const vuelo = (fase + (lado > 0 ? .5 : 0) - .27 - i*.009 + 1) % 1;
      const radio = (.036 + i%3*.012)*fuerza*(1-vuelo);
      copo.makeScale(radio, radio, radio);
      copo.setPosition(lado*(.17 + vuelo*(.25 + i*.04)), .04 + (1+i%4*.23)*vuelo*(1-vuelo), .72 - vuelo*(.85 + i*.05));
      nievePatas.setMatrixAt(i, copo);
    }
    nievePatas.instanceMatrix.needsUpdate = true;
  }

  let tiempoBlacky = 0, distanciaBlacky = 0, cicloBlacky = 0;
  const puntoSiesta = new T.Vector3(), hocicoBlacky = new T.Vector3();
  let rutaSiesta: T.CurvePath<T.Vector3> | undefined;
  let faseSiesta: "paseo" | "entrada" | "cama" | "salida" = "paseo";
  let progresoSiesta = 0, relojSiesta = 0;

  function animarSiesta(dt: number) {
    if (faseSiesta === "paseo" && faseClaus === "puesto" && dt > 0 && nocheBlacky) {
      rutaSiesta = rutaComprobada([
        new T.Vector3(pasoBlacky.agente.x, 0, pasoBlacky.agente.z),
        new T.Vector3(1.15, 0, 13), new T.Vector3(1.14, 0, 9.7),
        new T.Vector3(-3.7, 0, 4.04), new T.Vector3(-4.15, 0, 2.48),
        new T.Vector3(camaBlacky.position.x, 0, camaBlacky.position.z),
      ], .67, "cama-blacky");
      faseSiesta = "entrada";
      progresoSiesta = relojSiesta = 0;
    }
    if (!rutaSiesta || faseSiesta === "paseo") return 0;
    rutaSiesta.getPoint(progresoSiesta, puntoSiesta);
    const cerca = Math.hypot(pasoBlacky.agente.x - puntoSiesta.x, pasoBlacky.agente.z - puntoSiesta.z);
    let dormir = 0;
    if (faseSiesta === "cama") {
      relojSiesta = T.MathUtils.clamp(relojSiesta + (nocheBlacky ? dt : -dt), 0, 1.05);
      dormir = suavizar(relojSiesta, 0, 1.05);
      if (!nocheBlacky && relojSiesta <= 0) faseSiesta = "salida";
    } else if (cerca < .34) {
      const sentido = faseSiesta === "entrada" ? 1 : -1;
      progresoSiesta = T.MathUtils.clamp(progresoSiesta + sentido * dt * 1.36 / Math.max(1, rutaSiesta.getLength()), 0, 1);
      if (cerca < .1 && progresoSiesta === (sentido > 0 ? 1 : 0)) {
        faseSiesta = sentido > 0 ? "cama" : "paseo";

      }
      rutaSiesta.getPoint(progresoSiesta, puntoSiesta);
    }
    return dormir;
  }
  let nocheAnterior = false;
  let motivoAlegria = "", alegria = 0;
  const objetivoBlacky = blacky.position.clone();
  function pasearBlacky(dt: number, quieto: boolean, ambiente: number) {
    if (quieto) {
      faseSiesta = "paseo";
      rutaSiesta = undefined;
    }
    const siesta = animarSiesta(dt);
    const enCasa = faseSiesta !== "paseo";
    if (quieto) tiempoBlacky = distanciaBlacky = cicloBlacky = 0;
    // Al entrar de noche ya está dormido. Si cambia la hora con la página
    // abierta, se tumba donde esté y se levanta al amanecer sin saltar de posición.
    if (nocheBlacky && (!nocheAnterior || quieto)) {
      const fase = tiempoBlacky % 46;
      tiempoBlacky = !tiempoBlacky ? 12 : fase >= 6 && fase <= 15 ? Math.min(fase, 12) : 6;
    } else if (!nocheBlacky && nocheAnterior && !quieto) {
      tiempoBlacky = 15;
    }
    nocheAnterior = nocheBlacky;
    tiempoBlacky += enCasa ? 0 : dt;
    const t = tiempoBlacky;
    const segundo = nocheBlacky ? Math.min(t, 12) : t % 46;
    const tramo = (a: number, b: number, c: number, d: number) =>
      T.MathUtils.smoothstep(segundo, a, b) - T.MathUtils.smoothstep(segundo, c, d);
    const pausa = enCasa ? Number(faseSiesta === "cama") : tramo(1, 2, 18, 19);
    const cavar = enCasa ? 0 : tramo(2, 2.65, 5.25, 6);
    const palada = t*2.25;
    escarbarNieve(palada, cavar);
    const reposo = enCasa ? siesta : tramo(6, 7, 17, 18);
    const dormir = siesta;
    const sentado = reposo - dormir;
    const correr = enCasa ? 0 : tramo(20, 21.2, 24, 25.2);
    const marcha = 1 - pausa;
    const recorrido = dt * marcha * (.83 + 1.65*correr);
    if (!enCasa) distanciaBlacky += recorrido * ritmoRuta(blacky.position, objetivoBlacky);
    const caminata = marcha * pasoBlacky.marcha;
    cicloBlacky += recorrido * pasoBlacky.marcha / (.55 + .44*correr);
    const avance = (distanciaBlacky % largoRutaBlacky) / largoRutaBlacky;
    if (enCasa) blacky.position.copy(puntoSiesta);
    else rutaBlacky.getPoint(avance, blacky.position);
    objetivoBlacky.copy(blacky.position);
    const { x, z } = blacky.position;
    const sobrePiedras = 1 - T.MathUtils.smoothstep(Math.abs(x - 1.2), .85, 1.25);
    const sobreCama = enCasa ? 1 - suavizar(Math.hypot(x - camaBlacky.position.x, z - camaBlacky.position.z), .27, .81) : 0;
    blacky.position.y = .015 + (z < 13.4 ? .12 * sobrePiedras : 0)
      + (enCasa ? .15 * suavizar(10.9 - z, 0, .8) + .31 * sobreCama : 0);
    const ritmo = cicloBlacky * 2*Math.PI;
    const impulso = correr * pasoBlacky.marcha * .067 * Math.max(0, Math.sin(2*ritmo));
    for (const { pata, rodilla, pie, extremo, desfase } of patas) {
      const delantera = extremo > 0;
      const p = (cicloBlacky + desfase + (delantera ? .26*correr : 0)) % 1;
      const apoyo = .62 - .18*correr;
      const vuelo = Math.max(0, (p - apoyo) / (1 - apoyo));
      const paso = (.17 + .05*correr) * (p < apoyo ? 1 - 2*p/apoyo : -Math.cos(Math.PI*vuelo));
      const barrido = (palada + desfase) * 2*Math.PI;
      const alcance = paso*caminata + (delantera
        ? .08*sentado + .55*dormir + cavar*(.17 + .245*Math.cos(barrido))
        : .19*reposo - .1*cavar);
      const descenso = delantera ? .39*dormir + .21*cavar : .4*reposo;
      pata.position.y = .665 - descenso + impulso;
      const elevacion = delantera ? .16*cavar*Math.max(0, -Math.sin(barrido)) : 0;
      const altura = .61 - descenso - elevacion - caminata*(.083 + .065*correr)*Math.sin(Math.PI*vuelo)**2;
      // Al tumbarse estira las patas delanteras y recoge las traseras.
      const flexion = extremo * Math.acos(Math.min(1, Math.hypot(altura, alcance) / .65));
      pata.rotation.x = -Math.atan2(alcance, altura) + flexion;
      rodilla.rotation.x = -2*flexion;
      pie.rotation.x = -pata.rotation.x - rodilla.rotation.x;
    }
    const respiracion = .012*Math.sin(ambiente*2.3);
    torso.position.y = .74 - .19*sentado - .393*dormir - .105*cavar + impulso
      + caminata*.014*Math.sin(2*ritmo) + reposo*respiracion;
    torso.rotation.x = -.52*sentado + .25*cavar;
    torso.rotation.z = caminata*.032*Math.sin(ritmo);
    cuelloBlacky.rotation.x = 1.02*dormir + .45*cavar;
    cabeza.position.set(0, .45 - .48*dormir - .22*cavar, .66 + .17*dormir + .1*cavar);
    cabeza.rotation.x = .52*sentado + .045*dormir + .48*cavar
      + (1-dormir)*(.04*marcha*Math.cos(2*ritmo) - .06 - .12*Math.sin(t*.7));
    cabeza.rotation.y = .16*Math.sin(t*.85) + .21*dormir;
    cabeza.rotation.z = .14*sentado*Math.sin(t*1.8) + .075*marcha*Math.cos(t*1.2);
    const parpadeo = T.MathUtils.smoothstep(Math.abs(t % 4.3 - 3.6), 0, .14);
    ojos.scale.y = .06 + .94*parpadeo*(1-dormir);
    brilloOjos.visible = ojos.scale.y > .35;
    barbilla.position.y = -.188 + .063*(dormir + cavar);
    lengua.scale.setScalar(1 - dormir - cavar);
    lengua.visible = dormir + cavar < .8;
    lengua.rotation.x = .07*Math.sin(t*5);
    orejas.forEach(oreja => { oreja.rotation.x = .13 + marcha*(.1 + .14*correr)*Math.sin(2*ritmo - .6); });
    cola.rotation.x = -.52 + .67*cavar + .52*sentado - .17*reposo + .09*marcha*Math.cos(t*2);
    cola.rotation.y = .31*(1-dormir)*Math.sin(t*3) + .72*reposo;
    punta.rotation.x = .12 + .53*reposo;
    punta.rotation.y = .26*(1-dormir)*Math.sin(t*3 - .65) + .48*reposo;

    // Las Z nacen en el hocico, esté como esté girado, y suben hacia la sala.
    if (siesta > .72) {
      cabeza.updateWorldMatrix(true, false);
      camaBlacky.worldToLocal(cabeza.localToWorld(hocicoBlacky.set(0, .06, .42)));
    }
    suenoBlacky.forEach((sprite, i) => {
      const fase = (ambiente * .48 + i / 3) % 1;
      sprite.visible = siesta > .72;
      sprite.position.set(hocicoBlacky.x + .22 * fase, hocicoBlacky.y + .12 + .71 * fase, hocicoBlacky.z);
      sprite.material.opacity = siesta * .75 * Math.sin(fase * Math.PI);
      sprite.scale.setScalar(.155 + .12 * fase);
    });
  }

  // El taller oculta parte del circuito. Un clic sobre su pared debe pasar de largo.
  const volumenTaller = new T.Box3(new T.Vector3(-8, -.18, -5), new T.Vector3(8, 6.2, 10.5));
  const cruceTaller = new T.Vector3();
  const posicionPunteroBlacky = new T.Vector3();
  function impactoBlacky() {
    perro.getWorldPosition(posicionPunteroBlacky);
    const impacto = ray.intersectObject(perro, true)[0];
    if (!impacto) return;
    const dentro = volumenTaller.containsPoint(posicionPunteroBlacky);
    if (dentro || !ray.ray.intersectBox(volumenTaller, cruceTaller) ||
      cruceTaller.distanceTo(ray.ray.origin) >= impacto.distance) return impacto;
  }
  const objetivos: T.Object3D[] = [];
  escena.traverse(obj => {
    if (obj.userData.toque || obj.userData.point !== undefined) objetivos.push(obj);
  });
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  let hovered: HTMLButtonElement | undefined;
  let sobreTorre = false;
  const avisarTorre = (detail: "entra" | "sale" | "toca" | "fuera") => window.dispatchEvent(new CustomEvent("torre-aldea", { detail }));
  function clearHover() {
    aro.visible = false;
    if (sobreTorre) avisarTorre("sale");
    sobreTorre = false;
    hovered?.removeAttribute("data-hover");
    hovered = undefined;
    host.style.cursor = "";
  }
  // Órbita limitada de la cámara en la vista inicial (arrastrar y rueda), con límites de ángulo y zoom.
  const orbita = { yaw: 0, pitch: 0, zoom: 1, yawObj: 0, pitchObj: 0, zoomObj: 1, ultimoToque: 0 };
  let arrastre: { x: number; y: number; yaw: number; pitch: number; movido: boolean } | null = null;
  let ignorarClic = false;
  const torreEnfocada = () => game?.dataset.torre === "foco" || game?.dataset.torre === "fiesta";
  const enInicio = () => game?.dataset.view === "inicio" && game.dataset.guide === "-1";
  function alPresionar(e: PointerEvent) {
    if (!enInicio() || torreEnfocada() || e.button !== 0) return;
    arrastre = { x: e.clientX, y: e.clientY, yaw: orbita.yawObj, pitch: orbita.pitchObj, movido: false };
  }
  function alArrastrar(e: PointerEvent) {
    if (!arrastre) return;
    const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
    if (!arrastre.movido && Math.hypot(dx, dy) > 6) {
      arrastre.movido = true;
      host.setPointerCapture?.(e.pointerId);
      clearHover();
    }
    if (!arrastre.movido) return;
    orbita.yawObj = T.MathUtils.clamp(arrastre.yaw - dx * .0035, -.42, .42);
    orbita.pitchObj = T.MathUtils.clamp(arrastre.pitch + dy * .0025, -.1, .16);
    orbita.ultimoToque = performance.now();
    host.style.cursor = "grabbing";
    programar();
  }
  function alSoltar(e: PointerEvent) {
    if (!arrastre) return;
    ignorarClic = arrastre.movido;
    if (host.hasPointerCapture?.(e.pointerId)) host.releasePointerCapture(e.pointerId);
    arrastre = null;
    host.style.cursor = "";
  }
  function alRueda(e: WheelEvent) {
    if (!enInicio() || torreEnfocada()) return;
    e.preventDefault();
    orbita.zoomObj = T.MathUtils.clamp(orbita.zoomObj * (1 + Math.sign(e.deltaY) * .06), .82, 1.12);
    orbita.ultimoToque = performance.now();
    programar();
  }
  host.style.touchAction = "none";
  host.addEventListener("pointerdown", alPresionar);
  host.addEventListener("pointermove", alArrastrar);
  host.addEventListener("pointerup", alSoltar);
  host.addEventListener("pointercancel", alSoltar);
  host.addEventListener("wheel", alRueda, { passive: false });
  const desfaseOrbita = new T.Vector3(), esferaOrbita = new T.Spherical(), puntoToque = new T.Vector3();

  // Reacción de un elemento de la aldea al tocarlo (animación + evento para el sonido y la burbuja de la página).
  function reaccionar(tipo: string, o: T.Object3D) {
    if (tipo === "reloj") {
      repicar();
      avisarTorre("toca");
    }
    if (tipo === "cascanueces") inicioSaludo = performance.now();
    if (tipo === "oso") inicioSaltoOso = performance.now();
    o.localToWorld(puntoToque.copy((o.userData.ancla as T.Vector3 | undefined) ?? new T.Vector3()));
    puntoToque.y += tipo === "reloj" ? 6.4 : 2.6;
    puntoToque.project(camara);
    window.dispatchEvent(new CustomEvent("toque-aldea", { detail: { tipo, x: 50 + puntoToque.x * 50, y: 50 - puntoToque.y * 50 } }));
  }
  function interact(event: PointerEvent | MouseEvent) {
    if (event.type === "click" && ignorarClic) { ignorarClic = false; return; }
    if (arrastre?.movido) return;
    if(game?.dataset.view !== "inicio" || game.dataset.guide !== "-1") return clearHover();
    const rect = host.getBoundingClientRect();
    pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(pointer,camara);
    // La nieve, el humo y el bosque de fondo no son zonas interactivas.
    const perroVisible = impactoBlacky();
    const impacto = perroVisible && volumenTaller.containsPoint(posicionPunteroBlacky)
      ? perroVisible : ray.intersectObjects(objetivos, true)[0];
    let object: T.Object3D | null = impacto?.object ?? null;
    // Elementos de la aldea que responden al clic: torre del reloj, trineo con renos y caseta de chocolate.
    for (let o: T.Object3D | null = object; o; o = o.parent) {
      const tipo = o.userData.toque as string | undefined;
      if (!tipo) continue;
      if (tipo === "blacky" && !perroVisible) return clearHover();
      if (torreEnfocada() && tipo !== "reloj") break;
      if (tipo !== "reloj" || !sobreTorre) clearHover();
      if (tipo === "reloj" && !sobreTorre && event.type !== "click") {
        sobreTorre = true;
        avisarTorre("entra");
      }
      aro.visible = tipo === "blacky";
      host.style.cursor = "pointer";
      if (event.type === "click") {
        if (tipo === "blacky") { clearHover(); recordarBlacky?.(); return; }
        reaccionar(tipo, o);
        programar();
      }
      return;
    }
    // Con la torre en primer plano, tocar cualquier otro punto devuelve la vista a la aldea.
    if (torreEnfocada()) {
      clearHover();
      if (event.type === "click") avisarTorre("fuera");
      return;
    }
    while(object && object.userData.point === undefined) object = object.parent;
    const marker = object && markers[object.userData.point];
    if(!marker || marker.hidden) return clearHover();
    if(event.type==="click") marker.click();
    else if(marker!==hovered){
      clearHover();
      hovered=marker;
      marker.dataset.hover="true";
      marker.dispatchEvent(new PointerEvent("pointerover",{bubbles:true}));
      host.style.cursor="pointer";
    }
  }
  // Muchos ratones emiten varios movimientos entre dos fotogramas.
  let pendiente: PointerEvent | undefined;
  function alMover(e: PointerEvent) {
    if (!enInicio() || arrastre || e.pointerType === "touch") return;
    pendiente = e;
    programar();
  }
  function alSalir() {
    pendiente = undefined;
    clearHover();
  }
  host.addEventListener("pointermove", alMover);
  host.addEventListener("pointerleave", alSalir);
  host.addEventListener("click",interact);
  const projected = new T.Vector3();
  // Transición mágica al cambiar de mensajero: copos y destellos dorados.
  const destellos = Array.from({ length: 28 }, (_, i) => {
    const p = bloqueMovil(escena, 0, 0, 0, 1, 1, 1, i % 3 ? "#f4fbff" : oro, true);
    p.visible = false;
    return p;
  });
  escena.updateMatrixWorld(true);
  // Preparar las rutas una vez, después de registrar el bosque, las barandillas y el mobiliario.
  function rutaComprobada(puntos: T.Vector3[], radio: number, zona?: string, holgura?: number) {
    const ruta = new T.CurvePath<T.Vector3>();
    const seguros = navegacion.rutaSegura(puntos, radio, zona, holgura);
    for (let i = 1; i < seguros.length; i++) {
      const p = seguros[i - 1], q = seguros[i];
      ruta.add(new T.LineCurve3(new T.Vector3(p.x, puntos[0].y, p.z), new T.Vector3(q.x, puntos[0].y, q.z)));
    }
    if (!ruta.curves.length) {
      const p = seguros[0];
      const origen = new T.Vector3(p.x, puntos[0].y, p.z);
      ruta.add(new T.LineCurve3(origen, origen.clone()));
    }
    return ruta;
  }
  function redondearRuta(ruta: T.CurvePath<T.Vector3>) {
    const lineas = ruta.curves as T.LineCurve3[], suave = new T.CurvePath<T.Vector3>();
    let desde = lineas[0].v1;
    lineas.forEach((linea, i) => {
      const sig = lineas[i + 1];
      if (!sig) { suave.add(new T.LineCurve3(desde, linea.v2)); return; }
      const radio = Math.min(1.1, linea.getLength() * .45, sig.getLength() * .45);
      const entra = linea.v2.clone().lerp(linea.v1, radio / linea.getLength());
      const sale = sig.v1.clone().lerp(sig.v2, radio / sig.getLength());
      suave.add(new T.LineCurve3(desde, entra));
      suave.add(new T.QuadraticBezierCurve3(entra, linea.v2, sale));
      desde = sale;
    });
    return suave;
  }
  // Relevo al pie de la escalera. El cartero de calle usa el mismo resolvedor
  // y la misma vigilancia de atascos que los demás duendes, sin permisos de vía o hielo.
  const radioCartero = .41;
  const recogida = new T.Vector3(-3.8, .05, 12.8);
  const intercambio = new T.Vector3(plazoletaPostal.x + .28, .05, plazoletaPostal.z + .73);
  const rutaCartero = (desde: T.Vector3, puntos: [number, number][], hasta: T.Vector3) =>
    rutaComprobada([desde, ...puntos.map(([x, z]) => new T.Vector3(x, .05, z)), hasta], radioCartero);
  // Los dos carriles rodean el hielo y pasan al oeste de la torre. En el
  // estrechamiento entre pinos el resolvedor valida de nuevo cada segmento.
  const haciaTerminal = rutaCartero(recogida, [
    [-4.12, 14.65], [-4.52, 17.7], [-6.51, 20.25], [-10.91, 22.44],
    [-12.38, 22.89], [-13.48, 22.1], [-13.92, 20.43], [-15.71, 18.47],
    [-15.96, 15.04], [-16.72, 13.4], [-16.94, 11.45], [-16.9, 9.32],
  ], intercambio);
  const haciaBuzon = rutaCartero(intercambio, [
    [-18.39, 10.88], [-18.4, 13], [-17.37, 14.56], [-17.24, 18.66],
    [-15.97, 20.48], [-14.2, 20.84], [-13.54, 22.24], [-12.67, 22.94],
    [-10.5, 21.45], [-8.46, 20.47], [-6.37, 18.85], [-5.39, 16.64],
    [-5.32, 14.44],
  ], recogida);
  const cartero = duendePostal(escena, recogida.x, recogida.y, recogida.z, "#21508a");
  cartero.raiz.name = "cartero-aldea";
  const sacoCartero = grupo(cartero.cuerpo, 0, 1.2, -.48);
  bloque(sacoCartero, 0, 0, 0, .71, .74, .44, "#bc8449");
  bloque(sacoCartero, 0, .44, 0, .42, .14, .3, rojo);
  bloque(sacoCartero, 0, .56, 0, .52, .12, .4, "#eac88e");
  bloque(sacoCartero, 0, .03, -.24, .43, .24, .045, crema);
  const cartasCartero = grupo(cartero.cuerpo, 0, 1.15, .54);
  for (let i = 0; i < 3; i++) bloque(cartasCartero, 0, i * .044, i * .052, .77, .43, .052, i === 1 ? latonPostal : crema);
  bloque(cartasCartero, 0, .09, .15, .13, .13, .04, rojo).rotation.z = Math.PI / 4;
  let trayectoCartero = haciaTerminal, metrosCartero = 0, esperaCartero = 0;
  const destinoCartero = recogida.clone();
  function repartirCorreo(dt: number, a: number) {
    const pos = cartero.raiz.position;
    const distancia = Math.hypot(pos.x - destinoCartero.x, pos.z - destinoCartero.z);
    const largo = trayectoCartero.getLength();
    if (metrosCartero === largo && distancia < .22) {
      esperaCartero += dt;
      if (esperaCartero >= .48) {
        trayectoCartero = trayectoCartero === haciaTerminal ? haciaBuzon : haciaTerminal;
        metrosCartero = esperaCartero = 0;
      }
    } else {
      metrosCartero = Math.min(largo, metrosCartero + dt * 2.55 * ritmoRuta(pos, destinoCartero));
    }
    trayectoCartero.getPoint(metrosCartero / trayectoCartero.getLength(), destinoCartero);
    pos.copy(destinoCartero);
    const paso = Math.sin(a * 10.6), entregar = Math.sin(Math.PI * esperaCartero / .48);
    cartero.piernas[0].rotation.x = .47 * paso;
    cartero.piernas[1].rotation.x = -.47 * paso;
    // De ida porta los sobres sellados; de vuelta trae la saca y deja libres las manos.
    const conCartas = trayectoCartero === haciaTerminal;
    const sostener = conCartas ? 1 : 0;
    cartasCartero.visible = conCartas;
    cartero.brazos[0].rotation.set(conCartas ? -1.32 - .29 * entregar : -.31 + .37 * paso, 0, .29 * sostener);
    cartero.brazos[1].rotation.set(conCartas ? -1.32 - .29 * entregar : -.31 - .37 * paso, 0, -.29 * sostener);
    cartasCartero.position.z = .54 + .22 * entregar;
    cartero.cabeza.rotation.x = .2 * entregar;
    sacoCartero.rotation.z = .05 * paso;
  }
  const rutaBlacky = rutaComprobada([...paradasBlacky, paradasBlacky[0]], .67);
  const largoRutaBlacky = rutaBlacky.getLength() || 1;
  rutaBlacky.getTangent(0, direccionBlacky);
  perro.rotation.y = Math.atan2(direccionBlacky.x, direccionBlacky.z);
  rutaCacao = rutaComprobada(paradasCacao, .45);
  largoRutaCacao = rutaCacao.getLength();
  function comprobarLineas(ruta: T.CurvePath<T.Vector3>) {
    const lineas = ruta.curves as T.LineCurve3[];
    return rutaComprobada([lineas[0].v1, ...lineas.map(linea => linea.v2)], .44);
  }
  for (const turno of andantes) {
    turno.ruta = comprobarLineas(turno.ruta);
    if (turno.vuelta) turno.vuelta = comprobarLineas(turno.vuelta);
  }
  // Tras la puerta se aparta detrás del escaparate, fuera de la vista.
  const interiorReparto = [turnoReparto.ruta.getPoint(0), aMundo(juguetesSanta, 0, 0, 2.3), aMundo(juguetesSanta, 0, 0, .95), aMundo(juguetesSanta, 1.35, 0, .5)];
  for (const p of interiorReparto) p.y = .05;
  for (let i = 1; i < interiorReparto.length; i++) reparto.entrada.add(new T.LineCurve3(interiorReparto[i - 1], interiorReparto[i]));
  const destinoPorche = new T.Vector3(1.32, .05, 10.7);
  const rutaMensajero = rutaComprobada([
    new T.Vector3(inicioMensajeroX, .05, 22.7), new T.Vector3(1.2, .05, 13.4), destinoPorche,
  ], .56);
  rutaMensajero.getPoint(1, destinoPorche);
  const puntoMensajero = new T.Vector3();
  const asientoClaus = aMundo(sofaNordico, -.75, 0, .25);
  const rutaClaus = rutaComprobada([
    aMundo(sraClaus, 0, 0, 0),
    new T.Vector3(7.5, -.18, 11.35),
    new T.Vector3(1.05, -.18, 12.1),
    new T.Vector3(1.06, -.18, 9.24),
    new T.Vector3(-1.12, -.18, 4.46),
    new T.Vector3(-3.65, -.18, 1.42), new T.Vector3(-4.13, -.18, .13),
  ], .49, "sofa-cafe");
  // Primero sirve en la mesa y desde ahí va al sofá.
  const rutaSofa = rutaComprobada([rutaClaus.getPoint(1), new T.Vector3(-5.18, -.18, .94), asientoClaus], .49, "sofa-cafe");
  const duracionSofa = Math.max(1, rutaSofa.getLength() / 1.2);
  const duracionRutaClaus = Math.max(1, rutaClaus.getLength() / 1.3);
  const puntoClaus = new T.Vector3();
  const asientoSanta = aMundo(asiento, 0, 0, .14), frenteSillon = aMundo(asiento, 0, 0, .72);
  const giroCafeClaus = Math.atan2(asientoSanta.x - asientoClaus.x, Math.max(.9, asientoSanta.z - asientoClaus.z));
  const giroCafeSanta = Math.atan2(asientoClaus.x - asientoSanta.x, Math.max(.9, asientoClaus.z - asientoSanta.z));
  let sentadoCafeClaus = 0, sentadoCafeSanta = 0, pasosCafeSanta = 0, pasosClaus = 0;
  // Un solo recorrido entre el porche y el sillón, con las esquinas redondeadas: sirve para la charla y para leer cartas.
  const rutaCafeSanta = redondearRuta(rutaComprobada([
    new T.Vector3(2.55, .05, 10.2), new T.Vector3(1.49, .05, 6.35),
    new T.Vector3(-.85, .05, 3.73), new T.Vector3(-2.32, .05, .5), frenteSillon.setY(.05),
  ], .64, "sillon"));
  rutaCafeSanta.getPoint(1, frenteSillon);
  const largoRutaSanta = Math.max(1, rutaCafeSanta.getLength());
  const puntoCafeSanta = new T.Vector3();
  const DURACION_CHARLA_CAFE = 68;
  let progresoCafeSanta = 0, tiempoCafeCompartido = 0;
  let progresoClaus = 0;
  /** Avance del servicio: posa la bandeja, acerca la taza a Santa y toma la suya. Al recoger se recorre al revés. */
  let servido = 0, progresoSofa = 0, tomarSanta = 0, relojCharla = 0;
  const FIN_SERVICIO = 2.8;
  const desdeTaza = new T.Vector3(), hastaTaza = new T.Vector3();
  // `sentadoCafeSanta` recorre el gesto completo: hasta GIRO se da la vuelta delante del sillón y después se sienta.
  // Al levantarse se recorre al revés, sin el giro.
  const GIRO = .28, DURACION_SENTARSE = 1.5;
  let velocidadSanta = 0, tiempoSentado = 0, sillonAvisado = false, giroSanta = 0;
  /** Rumbo del tramo que toca recorrer, o `undefined` si no camina. */
  let rumboRuta: number | undefined;
  const tangenteSanta = new T.Vector3();
  const frenteLocalSanta = asiento.worldToLocal(frenteSillon.clone()).z;
  const puntoSillon = new T.Vector3();
  const gestoBrazos = { x: [-.15, -.14], z: [-.11, .15] };
  let faseClaus: "puesto" | "ida" | "servir" | "alSofa" | "giro" | "visita" | "deSofa" | "recoger" | "vuelta" = "puesto";
  let cambioClaus = 0;
  let primeraVisitaClaus = true;
  function registrarMovil(
    obj: T.Object3D, radio: number, prioridad: number, velocidad: number, zona?: string,
    piernas?: T.Group[], cuerpo = obj,
  ) {
    const mundo = obj.getWorldPosition(new T.Vector3());
    const agente = navegacion.agente({ x: mundo.x, z: mundo.z }, radio, prioridad, velocidad, zona);
    if (velocidad > 0) {
      agente.orientacion = { rumbo: 0, reposo: 0 };
      // Los animales pequeños caben por huecos donde un duende no pasaría.
      if (obj !== santa.raiz) agente.holgura = radio < .3 ? .3 : .6;
    }
    return { obj, mundo, cuerpo, piernas, agente, anteriorXZ: new T.Vector2(), marcha: 0 };
  }
  // Prioridad única por personaje: al cruzarse, solo se aparta el número menor.
  const PRIORIDAD = { mensajeroActivo: 50, blacky: 40, santa: 31, claus: 30, mensajeroEnReposo: 29, quietos: 20, duendes: 15, traviesos: 8, zorros: 6, conejos: 4, pinguinos: 2 };
  const pasoMensajero = registrarMovil(mensajero.raiz, .56, PRIORIDAD.mensajeroEnReposo, 8, undefined, mensajero.piernas);
  const pasoBlacky = registrarMovil(blacky, .67, PRIORIDAD.blacky, 2.8, undefined, undefined, perro);
  const movilSanta = registrarMovil(santa.raiz, .64, PRIORIDAD.santa, 7);
  const pasoClaus = registrarMovil(sraClaus, .49, PRIORIDAD.claus, 1.7);
  const pasosTraviesos = traviesos.map((d, i) => registrarMovil(d.raiz, .36, PRIORIDAD.traviesos - i, 2.3, undefined, d.piernas));
  for (const { agente } of pasosTraviesos) agente.holgura = .42;
  const pasosPinguinos = pinguinos.map(({ g }, i) => registrarMovil(g, .245, PRIORIDAD.pinguinos - i, 2.2, "hielo"));
  // Juegan juntos: se acercan sin esquivarse.
  [1, 2, 0, 0].forEach((otro, i) => { pasosPinguinos[i].agente.interlocutor = pasosPinguinos[otro].agente; });
  const pasoCartero = registrarMovil(cartero.raiz, radioCartero, PRIORIDAD.duendes + 1, 2.75, undefined, cartero.piernas);
  const moviles = [
    pasoMensajero, pasoBlacky, movilSanta,
    pasoClaus, pasoCartero,
    ...andantes.map(({ d }, i) => registrarMovil(d.raiz, .44, PRIORIDAD.duendes - i, 1.65, undefined, d.piernas)),
    registrarMovil(chocolatero.raiz, .45, PRIORIDAD.duendes - andantes.length, 1.7, undefined, chocolatero.piernas),
    ...zorros.map(({ g }, i) => registrarMovil(g, .43, PRIORIDAD.zorros - i, 1.45)),
    ...conejos.map(({ g }, i) => registrarMovil(g, .24, PRIORIDAD.conejos - i, 1.1)),
    ...pasosPinguinos,
    ...pasosTraviesos,
    ...guardias.map(({ g }, i) => registrarMovil(g, .64 * g.scale.x, PRIORIDAD.quietos + i, 0, i ? "anden" : undefined)),
    registrarMovil(ayudante.raiz, .44, PRIORIDAD.quietos + 2, 0, "silla-streamer"),
    ...[jefeEstacion, empaquetador, envolvedor, archivista]
      .map(({ raiz }, i) => registrarMovil(raiz, .44, PRIORIDAD.quietos + 3 + i, 0)),
  ];
  const pasoReparto = moviles.find(({ obj }) => obj === carpinteroExterior.raiz)!;
  let navegacionIniciada = false;
  let colocacionReducida = "";
  function resolverMoviles(dt: number, poseReducida: string, volverAMesa: boolean) {
    const presentar = !navegacionIniciada || Boolean(poseReducida && poseReducida !== colocacionReducida);
    colocacionReducida = poseReducida;
    for (const { obj, agente, mundo, cuerpo, anteriorXZ } of moviles) {
      anteriorXZ.set(agente.x, agente.z);
      obj.getWorldPosition(mundo);
      agente.activo = obj.visible;
      agente.destino.x = mundo.x;
      agente.destino.z = mundo.z;
      if (agente.orientacion) {
        agente.orientacion.reposo = Math.PI / 2 - cuerpo.rotation.y;
        if (presentar || (volverAMesa && agente === pasoMensajero.agente)) agente.orientacion.rumbo = agente.orientacion.reposo;
      }
    }
    navegacion.resolver(dt, presentar || (volverAMesa && pasoMensajero.agente));
    navegacionIniciada = true;
    for (const movil of moviles) {
      const { obj, agente, mundo, cuerpo, anteriorXZ, piernas } = movil;
      if (!agente.activo) continue;
      if (agente.orientacion) cuerpo.rotation.y = Math.PI / 2 - agente.orientacion.rumbo;
      if (agente.orientacion && !presentar && dt > 0) {
        const recorrido = Math.hypot(agente.x - anteriorXZ.x, agente.z - anteriorXZ.y);
        const impulso = T.MathUtils.smoothstep(recorrido / dt, .04, .65);
        movil.marcha = T.MathUtils.lerp(movil.marcha, impulso, 1 - Math.exp(-dt * 18));
        piernas?.forEach(pierna => { pierna.rotation.x *= movil.marcha; });
      }
      if (obj.parent) obj.parent.worldToLocal(mundo.set(agente.x, mundo.y, agente.z));
      obj.position.x = mundo.x;
      obj.position.z = mundo.z;
    }
  }
  /** Vaivén casi lineal: el pie apoyado retrocede a velocidad constante, igual que avanza el cuerpo. */
  const ondaPaso = (f: number) => Math.asin(.96 * Math.sin(f)) / Math.asin(.96);
  /** Postura final de Santa a partir de dónde está: zancada, giro con pasitos y sentarse o levantarse. */
  /** Coloca la taza de Santa (bandeja, esquina de la mesa o mano) con la postura del fotograma ya resuelta. */
  // Charla con chocolate. Los gestos se suavizan: si alguien interrumpe un sorbo, la taza baja en vez de saltar.
  const crearGesto = () => ({ cerca: 0, inclinar: 0, cabeza: 0, ladeo: 0, brindis: 0, risa: 0 });
  const gestoClaus = crearGesto(), gestoSanta = crearGesto();
  const CICLO_CHARLA = 16;
  // Cada turno entra y sale en reposo. Solo sorteamos al cambiar de actividad.
  function rutina<G extends string>(opciones: readonly [G, number, number, number][]) {
    let actual = opciones[0], tiempo = 0;
    const duracion = () => actual[2] + Math.random() * (actual[3] - actual[2]);
    let limite = duracion();
    return {
      avanzar(dt: number) {
        tiempo += dt;
        if (tiempo < limite) return;
        tiempo -= limite;
        let peso = 0;
        for (const opcion of opciones) if (opcion !== actual) peso += opcion[1];
        let sorteo = Math.random() * peso;
        for (const opcion of opciones) {
          if (opcion === actual) continue;
          sorteo -= opcion[1];
          if (sorteo < 0) { actual = opcion; break; }
        }
        limite = duracion();
      },
      gesto(nombre: G) {
        return actual[0] === nombre ? suavizar(Math.min(tiempo, limite - tiempo), 0, .55) : 0;
      },
    };
  }
  const directo = rutina([
    ["teclear", 6, 3, 6], ["chat", 3, 2, 3.4], ["beber", 2, 2.5, 4],
    ["ajustar", 2, 1.6, 2.6], ["pausa", 2, 1.3, 2.3],
  ]);
  const control = rutina([
    ["revisar", 5, 3, 5], ["escanear", 4, 2, 3.6], ["mirar", 2, 2, 4],
    ["acomodar", 3, 2.4, 4], ["estirar", 1, 2, 3],
  ]);
  const intervaloChat = () => 25 + Math.random() * 15;
  let hastaAlerta = intervaloChat(), desdeAlerta = Infinity;

  function animarPuestos(dt: number, t: number) {
    directo.avanzar(dt);
    control.avanzar(dt);
    hastaAlerta -= dt;
    desdeAlerta += dt;
    if (hastaAlerta <= 0) {
      hastaAlerta = intervaloChat();
      desdeAlerta = 0;
    }
    const alerta = suavizar(desdeAlerta, 0, .35) * (1 - suavizar(desdeAlerta, 2, 2.55));
    const vistazo = suavizar(desdeAlerta, .35, .85) * (1 - suavizar(desdeAlerta, 1.8, 2.45));
    avisoChat.visible = alerta > 0;
    avisoChat.scale.setScalar(alerta * (1 + .1 * Math.sin(t * 9)));
    // Solo el brindis inicial, sin los gestos de conversación posteriores.
    const fase = relojCharla % CICLO_CHARLA;
    const saludo = Math.min(gestoSanta.brindis, gestoClaus.brindis) * (1 - suavizar(fase, 2, 2.4));
    const asentir = saludo * .15 * Math.sin((fase - .4) * 4);

    // La izquierda celebra aunque la derecha tenga la taza.
    const beber = directo.gesto("beber"), ajustar = directo.gesto("ajustar");
    const reaccion = Math.max(alerta, directo.gesto("chat"));
    const teclas = directo.gesto("teclear") * (1 - reaccion);
    const pulsar = .09 * Math.sin(t * 16) * teclas;
    const descanso = directo.gesto("pausa");
    ayudante.cuerpo.rotation.set(.07 * teclas - .1 * reaccion * (1 - beber), -.12 * teclas, 0);
    ayudante.cabeza.rotation.set(.12 * teclas - .14 * beber + asentir + .09 * reaccion * Math.sin(t * 6),
      -.46 * teclas + .32 * reaccion * (1 - beber), -.14 * ajustar + .07 * descanso);
    ayudante.brazos[0].rotation.set(-1.18 - 1.46 * reaccion + pulsar + .45 * descanso, 0,
      .42 * teclas - reaccion * (.53 + .22 * Math.sin(t * 9)));
    ayudante.brazos[1].rotation.set(-1.18 - pulsar - 1.04 * beber - 1.84 * ajustar + .45 * descanso,
      0, -.42 * teclas - .48 * beber + .09 * ajustar);
    tazaStream.position.set(.83 - .37 * beber, 1.13 + .34 * beber, -.35 - .1 * beber);
    tazaStream.rotation.x = -.46 * beber;

    const revisar = control.gesto("revisar"), scan = control.gesto("escanear");
    const mirar = control.gesto("mirar"), mover = control.gesto("acomodar");
    const estirar = control.gesto("estirar"), barrido = Math.sin(t * 3);
    const giro = -1.45 * mirar + revisar * (.22 + .22 * Math.sin(t * 2)) + .25 * scan;
    empaquetador.cuerpo.rotation.y = -.42 * mirar * (1 - vistazo);
    empaquetador.cabeza.rotation.set((.36 * revisar + .32 * scan + .22 * mover - .19 * estirar) * (1 - vistazo) + asentir,
      T.MathUtils.lerp(giro, 1.03, vistazo), .1 * revisar * barrido);
    empaquetador.brazos[0].rotation.set(-.86 - .46 * mover - .24 * revisar, 0, .58 * mover - 2.55 * estirar);
    empaquetador.brazos[1].rotation.set(-.96 - .84 * scan - .39 * mover, 0,
      .34 * (1 - scan - estirar) + scan * (-.39 + .31 * barrido) + 2.55 * estirar);
    lecturaCaja.visible = scan > .7;
    lecturaCaja.position.x = .19 * barrido;
    paquete.position.x = .32 - .13 * mover;
    paquete.position.z = -.09 + .08 * mover;
    paquete.rotation.y = -.16 * mover;
  }

  const bocaClaus = new T.Vector3(0, .17, .29), bocaSanta = new T.Vector3(.035, .26, .49);
  const reposoClaus = tazaClaus.g.position.clone(), reposoSanta = tazaSantaCafe.g.position.clone();
  const puntoBoca = new T.Vector3(), puntoAsa = new T.Vector3(), giroBrazo = new T.Quaternion();
  tazaClaus.g.rotation.order = tazaSantaCafe.g.rotation.order = "ZXY";
  /** Brindan, soplan, dan dos tragos y conversan. `desfase` evita que beban a la vez. */
  function actuarCharla(gesto: ReturnType<typeof crearGesto>, activo: boolean, desfase: number, habla: number, dt: number) {
    const c = relojCharla % CICLO_CHARLA, t = c - desfase;
    const tramo = (x: number, a: number, b: number, borde = .5) => suavizar(x, a, a + borde) * (1 - suavizar(x, b - borde, b));
    const soplar = tramo(t, 3.1, 4.5), tragos = tramo(t, 4.6, 5.7, .4) + tramo(t, 5.8, 7, .4), gusto = tramo(t, 7.6, 9);
    const hablar = tramo(c, habla, habla + 2.8), escuchar = tramo(c, habla > 11 ? 9.6 : 12.6, habla > 11 ? 12.4 : 15.4);
    const brindis = tramo(c, .3, 2.3, .6);
    const meta = activo ? {
      cerca: .8 * tramo(t, 2.4, 7.8, .8) + .2 * tramo(t, 4.3, 7.3, .4),
      inclinar: .2 * tramo(t, 4.3, 7.3, .4) + .55 * tragos,
      cabeza: .13 * soplar - .13 * tragos - .1 * gusto + .1 * brindis + .11 * Math.sin(c * 5) * escuchar - .07 * hablar,
      ladeo: .1 * gusto + .09 * Math.sin(c * 3.2) * hablar,
      brindis: brindis + .35 * hablar * (.6 + .4 * Math.sin(c * 4)),
      risa: hablar,
    } : crearGesto();
    const seguir = 1 - Math.exp(-dt * 11);
    for (const clave of Object.keys(meta) as (keyof typeof meta)[]) gesto[clave] += (meta[clave] - gesto[clave]) * seguir;
  }
  /** Deja en puntoBoca dónde va la base de la taza, medida desde el hombro, para que el borde toque los labios. */
  function medirBoca(brazo: T.Object3D, cabeza: T.Object3D, boca: T.Vector3, inclinar: number, escala = 1) {
    puntoBoca.copy(boca).applyQuaternion(cabeza.quaternion).add(cabeza.position).sub(brazo.position);
    puntoBoca.y -= escala * (.2 * Math.cos(inclinar) + .08 * Math.sin(inclinar));
    puntoBoca.z += escala * (.2 * Math.sin(inclinar) + .08 * Math.cos(inclinar));
    return puntoBoca;
  }
  function llevarMano(brazo: T.Object3D, hasta: T.Vector3, peso: number) {
    brazo.rotation.x = T.MathUtils.lerp(brazo.rotation.x, -Math.atan2(hasta.z, -hasta.y), peso);
    brazo.rotation.z = T.MathUtils.lerp(brazo.rotation.z, Math.asin(T.MathUtils.clamp(hasta.x / hasta.length(), -1, 1)), peso);
  }
  /** La taza sigue vertical en la mano y solo se inclina hacia quien bebe. */
  function situarTazaEnMano(taza: T.Object3D, brazo: T.Object3D, cabeza: T.Object3D, boca: T.Vector3, reposo: T.Vector3, gesto: ReturnType<typeof crearGesto>, torso = 0) {
    taza.rotation.set(-brazo.rotation.x - torso - gesto.inclinar, 0, -brazo.rotation.z);
    puntoAsa.copy(medirBoca(brazo, cabeza, boca, gesto.inclinar, taza.scale.x)).applyQuaternion(giroBrazo.copy(brazo.quaternion).invert());
    taza.position.lerpVectors(reposo, puntoAsa, gesto.cerca);
  }
  function situarTazaSanta(ambiente: number) {
    const mesa = tazaRoja.g, mano = tazaSantaCafe.g, brazo = santa.brazos[1];
    const acercar = suavizar(servido, 1.2, 1.95);
    mesa.position.copy(lugarRoja);
    mesa.rotation.y = (giroCafeSanta + Math.PI + .55) * acercar;
    if (acercar > 0) {
      bandeja.worldToLocal(mesaCafe.localToWorld(desdeTaza.copy(tazaMesa)));
      mesa.position.lerp(desdeTaza, acercar).y += .16 * Math.sin(Math.PI * acercar);
    }

    // Tras resolver la pose del cuerpo, partir de la posición y orientación exactas
    // de la taza servida. El mismo recorrido en sentido inverso la devuelve a la mesa.
    const enMano = tomarSanta >= CONTACTO;
    if (enMano) {
      situarTazaEnMano(mano, brazo, santa.cabeza, bocaSanta, reposoSanta, gestoSanta, santa.cuerpo.rotation.x);
      const elevar = suavizar(tomarSanta, CONTACTO, .63);
      if (elevar < 1) {
        brazo.worldToLocal(mesa.getWorldPosition(agarre));
        brazo.getWorldQuaternion(orientacionTaza).invert().multiply(mesa.getWorldQuaternion(giroBrazo));
        mano.position.lerp(agarre, 1 - elevar);
        mano.quaternion.slerp(orientacionTaza, 1 - elevar);
      }
    }
    // La misma fase de vapor en ambas copias, incluso en el primer fotograma visible.
    for (const { humo } of tazasServicio) {
      for (let i = 0; i < humo.length; i++) {
        const u = (ambiente * .52 + i / humo.length) % 1;
        humo[i].position.set(Math.sin(u * 6) * .028, .22 + u * .48, 0);
        humo[i].scale.setScalar(.014 + .065 * Math.sin(u * Math.PI));
      }
    }
    mesa.visible = !enMano;
    mano.visible = enMano;
  }
  function animarSanta(dt: number, yawPorche: number, reducido: boolean, leyendo: boolean, ocupado: boolean) {
    // Sentarse y levantarse mueven la cadera, no son pasos.
    if (sentadoCafeSanta > 0) movilSanta.marcha *= Math.exp(-dt * 12);
    const { agente, anteriorXZ, marcha } = movilSanta, { orientacion } = agente;
    const enRuta = progresoCafeSanta > 0, p = sentadoCafeSanta, bajar = p > GIRO ? (p - GIRO) / (1 - GIRO) : 0;
    // Rumbo: hacia el sillón al sentarse, hacia la Sra. Claus durante la charla y al frente en el porche.
    let girado = 0;
    const quieto = !enRuta && rumboRuta === undefined && marcha < .05;
    if (orientacion && (p > 0 || quieto || (rumboRuta !== undefined && marcha < .5))) {
      const yaw = rumboRuta !== undefined ? Math.PI / 2 - rumboRuta : quieto ? yawPorche : p >= 1 && (tomarSanta > 0 || (!leyendo && faseClaus === "visita")) ? giroCafeSanta : asiento.rotation.y;
      const falta = Math.PI / 2 - yaw - orientacion.rumbo, corta = Math.atan2(Math.sin(falta), Math.cos(falta));
      const tope = (p > GIRO ? 1.6 : 4.6) * dt;
      girado = reducido ? corta : T.MathUtils.clamp(corta * (1 - Math.exp(-dt * 9)), -tope, tope);
      orientacion.rumbo += girado;
      santa.raiz.rotation.y = Math.PI / 2 - orientacion.rumbo;
    }
    const escala = santa.raiz.scale.x;
    const metros = Math.hypot(agente.x - anteriorXZ.x, agente.z - anteriorXZ.y);
    const velocidad = dt > 0 ? metros / dt : 0;
    giroSanta = T.MathUtils.lerp(giroSanta, dt > 0 && bajar === 0 ? Math.min(1, Math.abs(girado) / dt / 3) : 0, 1 - Math.exp(-dt * 14));
    // La fase avanza según lo recorrido, con la misma longitud que abre la pierna: el pie apoyado no patina.
    const andar = (reducido ? 0 : marcha) * (1 - Math.min(1, bajar * 5)), abrir = Math.min(.6, .3 + .1 * velocidad);
    pasosCafeSanta += metros / (4 * CADERA * escala * Math.sin(abrir)) * Math.PI * 2 + Math.abs(girado) * 2.1;
    const amplitud = Math.max(abrir * andar, .13 * giroSanta), fase = ondaPaso(pasosCafeSanta);
    const zancada = Math.max(andar, giroSanta * .6);
    const pisada = Math.floor(pasosCafeSanta / Math.PI + .5);
    if (pisada !== pisadaSanta) {
      if (enRuta && zancada > .35 && leyendo) sonar("paso-madera");
      pisadaSanta = pisada;
    }

    // Altura de la cadera: baja al abrir el paso y, al sentarse, hasta apoyar en el cojín.
    const descenso = suavizar(bajar, .12, .92), hundir = Math.sin(Math.PI * suavizar(bajar, .8, 1)) * .025;
    santa.raiz.position.y = .05 - CADERA * escala * (1 - Math.cos(amplitud * fase)) * .8 - descenso * .14 - hundir;
    // Los pies siguen plantados delante del sillón mientras la cadera va hacia atrás.
    puntoSillon.set(agente.x, 0, agente.z);
    const atras = p > 0 ? Math.max(0, frenteLocalSanta - asiento.worldToLocal(puntoSillon).z) / escala : 0;
    const alto = CADERA - (.05 - santa.raiz.position.y) / escala;
    const largo = Math.min(CADERA - .001, Math.hypot(atras, alto));
    const rodillaPie = Math.acos(T.MathUtils.clamp((largo ** 2 - MUSLO ** 2 - PANTORRILLA ** 2) / (2 * MUSLO * PANTORRILLA), -1, 1));
    const musloPie = Math.atan2(atras, alto) + Math.acos(T.MathUtils.clamp((MUSLO ** 2 + largo ** 2 - PANTORRILLA ** 2) / (2 * MUSLO * largo), -1, 1));
    const colgar = suavizar(bajar, .6, 1);
    santa.piernas.forEach((pierna, i) => {
      const f = pasosCafeSanta + i * Math.PI;
      const doblar = Math.max(0, Math.cos(f)) * Math.min(1, amplitud * 1.9);
      const musloAndar = -amplitud * ondaPaso(f) - doblar * .42, rodillaAndar = doblar * .95 + .05 * zancada;
      const musloSilla = T.MathUtils.lerp(-musloPie, -1.44, colgar), rodillaSilla = T.MathUtils.lerp(rodillaPie, 1.2, colgar);
      const peso = Math.min(1, bajar * 6);
      pierna.rotation.x = T.MathUtils.lerp(musloAndar, musloSilla, peso);
      santa.rodillas[i].rotation.x = T.MathUtils.lerp(rodillaAndar, rodillaSilla, peso);
    });

    // El torso se inclina para bajar o tomar impulso y se endereza al final. Gira sobre la cadera, no sobre los pies.
    // Al alcanzar el asa adelanta el torso sin desplazar los pies ni el agente.
    const alcance = alcanceTaza();
    const inclinar = .5 * Math.sin(Math.PI * suavizar(bajar, 0, 1)) + .05 * andar + .91 * alcance;
    santa.cuerpo.rotation.set(inclinar, -.09 * fase * andar, .035 * Math.cos(pasosCafeSanta) * andar);
    santa.cuerpo.position.y += CADERA * (1 - Math.cos(inclinar));
    santa.cuerpo.position.z = -CADERA * Math.sin(inclinar) + .31 * alcance;
    santa.cabeza.rotation.x -= inclinar * .55;

    // Brazos: balanceo contrario a las piernas, manos hacia los apoyos al bajar y sobre las rodillas al sentarse.
    if (enRuta && !ocupado) {
      const apoyo = Math.sin(Math.PI * bajar), sentado = suavizar(bajar, .55, 1);
      santa.brazos.forEach((brazo, i) => {
        const lado = i ? 1 : -1;
        brazo.rotation.x = T.MathUtils.lerp(-.08 - lado * fase * amplitud * .85 * andar - apoyo * .5, -.95, sentado);
        brazo.rotation.z = lado * (.13 + .16 * apoyo);
      });
    }
    // Al soltar la carta o la taza los brazos viajan hasta la nueva postura en vez de saltar.
    const seguir = reducido ? 1 : 1 - Math.exp(-dt * (enRuta ? 13 : 24));
    santa.brazos.forEach((brazo, i) => {
      gestoBrazos.x[i] += (brazo.rotation.x - gestoBrazos.x[i]) * seguir;
      gestoBrazos.z[i] += (brazo.rotation.z - gestoBrazos.z[i]) * seguir;
      brazo.rotation.x = gestoBrazos.x[i];
      brazo.rotation.z = gestoBrazos.z[i];
    });
  }
  separarCaras();
  agruparBloques();
  const anclasGuia = [0, 1, 3, 6];
  const SALIDA = .22, CAMBIO = .68;
  let mensajeroMostrado: string | undefined;
  let inicioCambio = -1;
  const anclaSelector = new T.Vector3();
  let lecturaSaludada=0;
  let ultimaLectura=0, inicioLectura=0;
  const duracion = 7.9;
  const posa = { ry: 0, cy: 0, hx: 0, bx: [0, 0], bz: [0, 0] };
  let hayPose = false;
  let inicioRetorno = -1;
  // Sonidos sincronizados con la animación: la página decide si suenan (botón global de Sonido).
  const sonar = (tipo: "paso-nieve" | "paso-madera" | "cascabel-mensajero" | "fogata-on" | "fogata-off") =>
    window.dispatchEvent(new CustomEvent("sonido-aldea", { detail: tipo }));
  let zancadas = 0, pisadaMensajero = 0, pisadaSanta = 0, fogataEncendida = false;

  // Usar resolución CSS al arrancar. Ajustar solo el lienzo 3D tras medir
  // fotogramas continuos, sin cambiar el tamaño ni la nitidez del formulario.
  let tiempoSimulacion = 0, tiempoEntrega = 0;
  const calidad = new CalidadRender();
  let anterior = 0;
  function ajustarCalidad(ahora: number) {
    const delta = ahora - anterior;
    const primera = !anterior;
    anterior = ahora;
    if (preferencia.matches || !visible || document.hidden || primera) return;
    if (calidad.medir(delta, ahora, () => escalaMaximaDe(host))) ajustarRenderVoxel(renderer, host, calidad.escala);
  }

  // Acercamiento mientras Santa y la Sra. Claus toman chocolate: 0 es la portada y 1, la sala.
  const cafe = { peso: 0, clave: "", arriba: 0, abajo: 0, leyendo: false, marcoX: 0, marcoY: 0, foco: new T.Vector3(-4.3, 1.35, -.45), camara: new T.Vector3() };
  /** Franja libre entre la barra superior y el título, en píxeles del lienzo. */
  function medirFranjaCafe(ancho: number, alto: number) {
    cafe.clave = `${ancho}x${alto}`;
    const { top } = host.getBoundingClientRect();
    const barra = game?.querySelector(".game-hud")?.getBoundingClientRect().bottom ?? top;
    const titulo = game?.querySelector(".game-title small")?.getBoundingClientRect().top ?? top + alto * .6;
    cafe.arriba = Math.min(barra - top, alto * .12);
    cafe.abajo = Math.max(cafe.arriba + alto * .2, titulo - top - 8);
  }
  // En el teléfono, los pasos de la guía encuadran su tema en el hueco que deja el panel (debajo o al lado).
  const guiaMovil = { clave: "", x: 0, y: 0, ancho: 1, alto: 1 };
  // Semiancho, semialto y altura del centro de cada tema: escritorio, Santa y torre. El paso 2 encuadra el tejado, con el globo delante.
  const temasGuia: Record<number, [number, number, number]> = { 0: [1.9, 1.35, 1.2], 2: [1.15, 1.75, 1.65], 3: [2.5, 4.4, 5] };
  /** Centro y tamaño, en píxeles del lienzo, de la zona que el panel de la guía no tapa. */
  function medirHuecoGuia(clave: string, ancho: number, alto: number) {
    const panel = game?.querySelector(".polar-guide")?.getBoundingClientRect();
    if (!panel) return;
    guiaMovil.clave = clave;
    const { top, left } = host.getBoundingClientRect();
    const barra = Math.min((game?.querySelector(".game-hud")?.getBoundingClientRect().bottom ?? top) - top, alto * .16);
    const alLado = movil.matches && ancho > alto;
    const derecha = alLado ? Math.max(ancho * .3, panel.left - left) : ancho;
    const abajo = alLado ? alto : Math.max(barra + alto * .25, panel.top - top);
    Object.assign(guiaMovil, { x: derecha / 2, y: (barra + abajo) / 2, ancho: derecha, alto: abajo - barra });
    // El globo del paso 2 se coloca en ese mismo hueco.
    game?.style.setProperty("--guia-x", `${guiaMovil.x}px`);
    game?.style.setProperty("--guia-y", `${guiaMovil.y}px`);
    game?.style.setProperty("--guia-lado", `${Math.min(guiaMovil.ancho, guiaMovil.alto) * .94}px`);
  }
  function dibujar(ahora: number) {
    frame = 0;
    const view = game?.dataset.view;
    const messenger = game?.dataset.sello;
    // Paso 2: el globo terráqueo ocupa el lugar del mensajero.
    const enOrigen = game?.dataset.origen === "true";
    mensajero.raiz.visible = !enOrigen;
    // Mantener la misma suavidad de cámara independientemente de los FPS.
    const delta = anterior ? Math.max(0, (ahora - anterior) / 1000) : 1 / 60;
    const dt = Math.min(delta, 0.05);
    const pasos60 = dt * 60;
    ajustarCalidad(ahora);
    avanzarFundido();
    const alternar = preferencia.matches;
    if (!alternar) tiempoSimulacion += dt;
    const ambiente = alternar ? 0 : tiempoSimulacion;
    const animarBlacky = !alternar && (enInicio() || enViaje) && !torreEnfocada() && !aro.visible;
    pasearBlacky(animarBlacky ? dt : 0, alternar, ambiente);
    // El salto afecta al modelo hijo, nunca a la raíz que usa la navegación.
    const motivo = game?.dataset.blacky ?? "";
    if (motivo && motivo !== motivoAlegria) alegria = 1.6;
    motivoAlegria = motivo;
    if (alternar || !motivo) alegria = 0;
    perro.position.y = 0;
    if (alegria > 0) {
      const fase = 1.6 - alegria;
      const peso = Math.sin(Math.PI * fase / 1.6);
      const salto = Math.min(1, fase / .48);
      if (faseSiesta === "paseo") perro.position.y = .19 * 4 * salto * (1 - salto);
      cola.rotation.x += .85 * peso;
      cola.rotation.y += .75 * peso * Math.sin(fase * 17);
      punta.rotation.y += .35 * peso * Math.sin(fase * 17 - .6);
      alegria = Math.max(0, alegria - dt);
    }
    // El buzón móvil pausa la escena y puede dejar al mensajero en el porche.
    const volverAMesa = view === "mesa" && (entregada || (enViaje && !alRecibir));
    if (volverAMesa) enViaje = false;
    if(view==="mesa" || (view==="inicio" && !enViaje)) entregada=false;
    if(mensajeroMostrado===undefined || alternar){mensajeroMostrado=messenger;inicioCambio=-1;}
    else if(messenger!==mensajeroMostrado && inicioCambio<0) inicioCambio=ahora;
    const cambio=inicioCambio<0?-1:(ahora-inicioCambio)/1000;
    if(cambio>=SALIDA) mensajeroMostrado=messenger;
    if(cambio>=CAMBIO) inicioCambio=-1;
    const trajeActivo = mensajeroMostrado === "Rodolfo" ? 2 : mensajeroMostrado === "Duende navideño" ? 1 : 0;
    trajes.forEach((partes, i) => {
      for (const parte of partes) parte.visible = i === trajeActivo;
    });
    const plegando = view === "mesa" && game?.dataset.plegando === "true";
    if (!plegando) inicioPliegue = 0;
    else if (!inicioPliegue) inicioPliegue = ahora;
    // La carta espera al mensajero si el camino se estrecha durante la entrega.
    if (enViaje && !alternar) {
      mensajeroEnPorche ||= Math.hypot(pasoMensajero.agente.x - destinoPorche.x, pasoMensajero.agente.z - destinoPorche.z) < .22
        && Math.hypot(movilSanta.agente.x - 2.55, movilSanta.agente.z - 10.2) < .32;
      // Al irse, el recorrido lo espera si se retrasa: así no corta camino ni vuelve sobre sus pasos.
      const { x, z, destino } = pasoMensajero.agente;
      const ritmo = 1 - .85 * suavizar(Math.hypot(x - destino.x, z - destino.z), .5, 1.3);
      tiempoEntrega = Math.min(tiempoEntrega + dt * ritmo, mensajeroEnPorche ? duracion : 3.78);
    }
    const segundos = tiempoEntrega;
    const t = entregada || (alternar && enViaje) ? duracion : enViaje ? segundos : 0;
    const lectura=Number(game?.dataset.lectura ?? 0);
    if(lectura!==ultimaLectura){ultimaLectura=lectura;inicioLectura=ambiente;}
    const gesto=alternar?1:ambiente-inicioLectura;
    const regreso=suavizar(t,4.55,7.65);
    // El mensajero levanta la mano mientras el sobre aún está en el panel.
    const toma = plegando ? suavizar(ahora - inicioPliegue, 1150, 1850) : enViaje || entregada ? 1 : 0;
    const avance = suavizar(t, .85, 3.78);
    const entrega = suavizar(t, 3.79, 4.24);
    const reaccion = suavizar(t, 4.18, 4.55);
    const paso = (avance+regreso) * Math.PI * 12;
    const andando = Math.sin(regreso*Math.PI) + suavizar(t, .83, 1.22) * (1 - suavizar(t, 3.46, 3.8));
    // Una pisada cada vez que la zancada del mensajero cruza el centro: nieve fuera, madera en el porche.
    const pisada = Math.floor(paso / Math.PI);
    if (pisada !== pisadaMensajero) {
      if (andando > .35 && !alternar && enViaje) {
        sonar(mensajero.raiz.position.z > 10.6 ? "paso-nieve" : "paso-madera");
        // De camino a Santa, los cascabeles tintinean una de cada tres zancadas.
        if (!regreso && ++zancadas % 3 === 0) sonar("cascabel-mensajero");
      }
      pisadaMensajero = pisada;
    }

    nieve.forEach(({ x, y, z, lado }, i) => {
      situarParticula(coposVentana, i, x + Math.sin(ambiente * .85 + y) * .19,
        1.78 + T.MathUtils.euclideanModulo(y - ambiente * .49, 5), z, lado);
    });
    coposVentana.instanceMatrix.needsUpdate = true;
    luzFuego.intensity = fuego.animar(ambiente);

    const trayecto = avance - regreso;
    rutaMensajero.getPoint(T.MathUtils.clamp(trayecto, 0, 1), puntoMensajero);
    mensajero.raiz.position.x = puntoMensajero.x;
    mensajero.raiz.position.z = puntoMensajero.z;
    mensajero.raiz.rotation.y = T.MathUtils.lerp(.17, Math.PI / 2, suavizar(t, .64, 1.25)) + avance * .43 - suavizar(t,4.25,4.8)*2.35 + regreso*.42;
    mensajero.raiz.rotation.x=Math.sin(entrega*Math.PI)*.27;
    mensajero.cuerpo.position.y = Math.abs(Math.sin(paso)) * .092 * andando;
    mensajero.cuerpo.rotation.x = Math.sin(toma * Math.PI) * .28;
    mensajero.cabeza.rotation.x = Math.sin(toma * Math.PI) * .35 - reaccion * .12;
    mensajero.cabeza.rotation.y = Math.sin(ambiente * 1.3) * .065;
    mensajero.brazos[0].rotation.x = Math.sin(paso) * .58 * andando + Math.sin(ambiente * 1.8) * .05;
    mensajero.brazos[1].rotation.x = -.12 - toma * .91 - suavizar(t, 3.45, 3.93) * .54 + entrega * 1.37;
    mensajero.piernas[0].rotation.x = -Math.sin(paso) * .59 * andando;
    mensajero.piernas[1].rotation.x = Math.sin(paso) * .59 * andando;

    santa.raiz.rotation.y = -.19 - suavizar(t, 2.6, 3.6) * .73 + suavizar(t, 4.27, 5.05) * .68;
    santa.cuerpo.position.y = Math.sin(ambiente * 1.9) * .024;
    santa.cabeza.rotation.y = Math.sin(ambiente * 1.25) * .085;
    santa.cabeza.rotation.x = -.22 * Math.sin(avance * Math.PI) + .36 * suavizar(t, 3.9, 4.32) - suavizar(t, 4.38, 4.75) * .53
      + suavizar(t, 4.9, 5.38) * .22;
    santa.brazos[0].rotation.x = -.15 - suavizar(t, 3.3, 3.87) * 1.31 + reaccion * .42;
    santa.brazos[0].rotation.z = -.11;
    santa.brazos[1].rotation.x = -.14 - Math.sin(suavizar(t, 4.24, 5.35) * Math.PI) * 1.55;
    santa.brazos[1].rotation.z = .15 + Math.sin(suavizar(t, 4.24, 5.35) * Math.PI) * .51;

    // Con movimiento reducido apenas se dibujan fotogramas: la postura final debe valer desde el primero.
    if(alternar) progresoCafeSanta=sentadoCafeSanta=lectura?1:0;
    const camino=lectura?progresoCafeSanta:0;
    const asientoFinal=lectura?suavizar(sentadoCafeSanta,GIRO,1):0;
    // Las gafas y la carta esperan a que esté sentado de verdad, venga de donde venga.
    tiempoSentado=!lectura?0:alternar?99:sentadoCafeSanta>=.98 && tomarSanta<.3?tiempoSentado+dt:0;
    const ajustarGafas=suavizar(tiempoSentado,0,.7);
    const abrir=suavizar(tiempoSentado,.55,1.05);
    // Fogata: suena mientras Santa está sentado en el sillón frente a la chimenea.
    const sentado=lectura>0 && asientoFinal>.9;
    if(sentado!==fogataEncendida){fogataEncendida=sentado;sonar(sentado?"fogata-on":"fogata-off");}
    santa.raiz.position.set(2.55, .05, 10.2);
    if(!lectura){lecturaSaludada=0;sillonAvisado=false;}
    if(lectura && !sillonAvisado && asientoFinal>.6){
      sillonAvisado=true;
      if(view==="sentando") window.dispatchEvent(new Event("santa-en-sillon"));
    }
    if(ajustarGafas===1 && lecturaSaludada!==lectura){
      lecturaSaludada=lectura;
      window.dispatchEvent(new Event("postal-polar-abierta"));
    }
    if(lectura && ajustarGafas>0) santa.brazos.forEach((brazo,i)=>{brazo.rotation.set(-.95-(i?1.25:0)*Math.sin(ajustarGafas*Math.PI),0,i?.13:-.13);});
    gafas.visible=ajustarGafas>0;
    gafas.position.y=.32+.1*ajustarGafas;
    cartaAbierta.visible=lectura?abrir>0:((enViaje || view==="buzon") && entrega>=1);
    cartaAbierta.scale.x=lectura?.15+.85*abrir:1;
    brillo.visible=cartaAbierta.visible;
    brillo.scale.setScalar(lectura && gesto<2 ? .8+Math.sin(gesto*9)*.65 : .45);
    if(cartaAbierta.visible){
      if(!lectura) santa.raiz.rotation.y=0;
      santa.brazos.forEach((brazo,i)=>{
        brazo.rotation.x=-1.25;
        brazo.rotation.z=i===0?.18:-.18;
      });
      const consejo=!lectura && !!game?.dataset.consejo;
      const risa=consejo?9:lectura?Math.min(gesto,Math.max(0,tiempoSentado-.55)):t-4.24;
      santa.cabeza.rotation.x=.15-Math.sin(suavizar(risa,0,1.65)*Math.PI)*.27
        + (risa<1.5?Math.sin(risa*17)*.075:0);
      santa.cuerpo.position.y+=risa<1.5?Math.abs(Math.sin(risa*10))*.047:0;
    }
    // Carta no apta: Santa la deja a un lado. Si es ajena, ríe con una mano tras la nuca; si es cruel, se pone serio.
    const aconsejar=cartaAbierta.visible && !lectura && !!game?.dataset.consejo;
    if(!aconsejar) inicioConsejo=0;
    else if(!inicioConsejo) inicioConsejo=ahora;
    const apartar=aconsejar?(alternar?1:suavizar((ahora-inicioConsejo)/1000,.5,2)):0;
    cartaAbierta.position.set(.98*apartar,1.3-.75*apartar,.61-.2*apartar);
    cartaAbierta.rotation.set(-.14-.25*apartar,0,-.3*apartar);
    cartaAbierta.scale.y=1-.3*apartar;
    if(aconsejar){
      cartaAbierta.scale.x=1-.3*apartar;
      brillo.visible=false;
      const L=T.MathUtils.lerp;
      if(game?.dataset.consejo==="ajena"){
        // Carcajada: cabeza y cuerpo hacia atrás, una mano tras la nuca y la otra en la barriga.
        const carcajada=Math.sin(ambiente*13)*(.6+.4*Math.sin(ambiente*1.7));
        santa.brazos[0].rotation.x=L(-1.25,-.85+carcajada*.06,apartar);
        santa.brazos[0].rotation.z=L(.18,.55,apartar);
        santa.brazos[1].rotation.x=L(-1.25,-3.45+carcajada*.08,apartar);
        santa.brazos[1].rotation.z=L(-.18,-.12,apartar);
        santa.cabeza.rotation.x=L(.1,-.24+carcajada*.06,apartar);
        santa.cabeza.rotation.z=.07*apartar;
        santa.cuerpo.position.y+=Math.abs(carcajada)*.04*apartar;
      }else{
        // Serio: brazos firmes junto al cuerpo y un "no" lento con la cabeza.
        santa.brazos.forEach((brazo,i)=>{
          brazo.rotation.x=L(-1.25,-.12,apartar);
          brazo.rotation.z=L(i?-.18:.18,i?.2:-.2,apartar);
        });
        santa.cabeza.rotation.x=L(.1,.17,apartar);
        santa.cabeza.rotation.y=Math.sin(ambiente*1.8)*.2*apartar;
        santa.cabeza.rotation.z=0;
      }
    }else santa.cabeza.rotation.z=0;
    // Desde el sillón no hay mezcla de posturas: se levanta y vuelve andando.
    if(lectura) hayPose=false;
    const posado=cartaAbierta.visible && !lectura;
    if(posado){
      posa.ry=santa.raiz.rotation.y; posa.cy=santa.cuerpo.position.y;
      posa.hx=santa.cabeza.rotation.x;
      santa.brazos.forEach((b,i)=>{posa.bx[i]=b.rotation.x;posa.bz[i]=b.rotation.z;});
      hayPose=true; inicioRetorno=-1;
    }else{
      if(hayPose){hayPose=false;inicioRetorno=ambiente;}
      if(!enViaje && !entregada && !lectura && progresoCafeSanta===0){
        // Saludo ocasional con la mano mientras descansa.
        const ciclo=ambiente%9, saludo=ciclo>6.4?Math.sin((ciclo-6.4)/2.6*Math.PI):0;
        santa.brazos[1].rotation.x=-.14-saludo*1.55;
        santa.brazos[1].rotation.z=.15+saludo*.51+Math.sin(ambiente*9)*.18*saludo;
        santa.cabeza.rotation.y+=saludo*.15;
      }
      if(inicioRetorno>=0){
        const r=alternar?1:suavizar(ambiente-inicioRetorno,0,1.8);
        const L=T.MathUtils.lerp;
        santa.raiz.rotation.y=L(posa.ry,santa.raiz.rotation.y,r);
        santa.cuerpo.position.y=L(posa.cy,santa.cuerpo.position.y,r);
        santa.cabeza.rotation.x=L(posa.hx,santa.cabeza.rotation.x,r);
        santa.brazos.forEach((b,i)=>{b.rotation.x=L(posa.bx[i],b.rotation.x,r);b.rotation.z=L(posa.bz[i],b.rotation.z,r);});
        if(r>=1) inicioRetorno=-1;
      }
    }
    // El tramo frente al puesto y el porche se recorre en ambos sentidos.
    {
      const cambiarClaus = (fase: typeof faseClaus) => {
        faseClaus = fase;
        cambioClaus = ambiente;
        if (fase === "visita") tiempoCafeCompartido = relojCharla = 0;
      };
      const santaLibre = !enViaje && !lectura && !entregada && !plegando && view === "inicio";
      // Leer cartas no interrumpe la visita: ella sigue en el sofá con su chocolate.
      if (faseClaus === "visita" && lectura && tiempoCafeCompartido === 0) cambioClaus = ambiente;
      const interrumpe = enViaje || entregada || plegando || (view !== "inicio" && !lectura);
      const mirandoMesa = Math.cos(sraClaus.rotation.y - Math.PI) > .97;
      if (alternar) {
        progresoClaus = progresoSofa = servido = tomarSanta = 0;
        cambiarClaus("puesto");
      } else if (faseClaus === "puesto") {
        if ((faseSiesta === "paseo" || faseSiesta === "cama") && santaLibre && ambiente - cambioClaus >= (primeraVisitaClaus ? 6 : 11)) {
          primeraVisitaClaus = false;
          cambiarClaus("ida");
        }
      } else if (faseClaus === "ida" && interrumpe) cambiarClaus("vuelta");
      else if (faseClaus === "servir") {
        if (mirandoMesa) servido = Math.min(FIN_SERVICIO, servido + dt);
        if (servido === FIN_SERVICIO) cambiarClaus(interrumpe ? "recoger" : "alSofa");
      } else if (faseClaus === "recoger") {
        // Espera a que Santa devuelva su taza a la mesa.
        if (mirandoMesa && (tomarSanta === 0 || servido > 2.1)) servido = Math.max(0, servido - dt);
        if (servido === 0) cambiarClaus("vuelta");
      } else if (interrumpe && (faseClaus === "alSofa" || faseClaus === "giro" || faseClaus === "visita")) cambiarClaus("deSofa");
      else if (faseClaus === "visita" && !lectura &&
        (tiempoCafeCompartido >= DURACION_CHARLA_CAFE || (tiempoCafeCompartido === 0 && ambiente - cambioClaus > 24))) cambiarClaus("deSofa");

      const porSofa = faseClaus === "alSofa" || faseClaus === "giro" || faseClaus === "visita" || faseClaus === "deSofa";
      const situar = () => { if (porSofa) rutaSofa.getPoint(progresoSofa, puntoClaus); else rutaClaus.getPoint(progresoClaus, puntoClaus); };
      situar();
      const alcanzado = Math.hypot(pasoClaus.agente.x - puntoClaus.x, pasoClaus.agente.z - puntoClaus.z);
      if (alcanzado < .34 && sentadoCafeClaus === 0) {
        if (faseClaus === "ida" || faseClaus === "vuelta") {
          const sentido = faseClaus === "ida" ? 1 : -1;
          progresoClaus = T.MathUtils.clamp(progresoClaus + sentido * dt / duracionRutaClaus, 0, 1);
          if (alcanzado < .03 && progresoClaus === (sentido > 0 ? 1 : 0)) cambiarClaus(sentido > 0 ? "servir" : "puesto");
        } else if (faseClaus === "alSofa" || faseClaus === "deSofa") {
          const sentido = faseClaus === "alSofa" ? 1 : -1;
          progresoSofa = T.MathUtils.clamp(progresoSofa + sentido * dt / duracionSofa, 0, 1);
          if (alcanzado < .03 && progresoSofa === (sentido > 0 ? 1 : 0)) cambiarClaus(sentido > 0 ? "giro" : "recoger");
        }
        situar();
      }
      const diferenciaClaus = giroCafeClaus - sraClaus.rotation.y;
      if (faseClaus === "giro" && Math.abs(Math.atan2(Math.sin(diferenciaClaus), Math.cos(diferenciaClaus))) < .075) {
        cambiarClaus("visita");
      }
      sentadoCafeClaus = alternar ? 0 : T.MathUtils.clamp(sentadoCafeClaus + (faseClaus === "visita" ? 1 : -1) * dt, 0, 1);
      const poseClaus = suavizar(sentadoCafeClaus, 0, 1);
      const entrar = T.MathUtils.smoothstep(10.65 - puntoClaus.z, 0, .9);
      sraClaus.position.set(puntoClaus.x, entrar * .18 + .073 * poseClaus + .031 * (1 - poseClaus) * pasoClaus.marcha * Math.abs(Math.sin(pasosClaus)), puntoClaus.z);
      sraClaus.rotation.z = (1 - poseClaus) * pasoClaus.marcha * Math.sin(pasosClaus) * .023;
      faldaClaus.rotation.x = -1.19 * poseClaus;

      const ciclo = (ambiente - cambioClaus) % 9;
      const enPuesto = faseClaus === "puesto";
      const conBandeja = faseClaus === "ida" || faseClaus === "vuelta";
      const enMesa = faseClaus === "servir" || faseClaus === "recoger";
      const servir = enPuesto ? suavizar(ciclo, .6, 1.4) * (1 - suavizar(ciclo, 3.6, 4.3)) : 0;
      const saludo = enPuesto ? suavizar(ciclo, .35, .85) * (1 - suavizar(ciclo, 2.1, 2.8)) : 0;
      // Tramos del servicio.
      const posar = suavizar(servido, .15, 1.05), acercar = suavizar(servido, 1.2, 1.95), tomar = suavizar(servido, 2.1, 2.6);
      const [bIzq, bDer] = brazosClaus;
      bIzq.rotation.x = (enPuesto ? -1.22 : -.42) - saludo * .9;
      bIzq.rotation.z = saludo * (.52 + .14 * Math.sin(ambiente * 10));
      bDer.rotation.x = -1.22 - servir * .31;
      bDer.rotation.z = 0;
      if (conBandeja) {
        const balance = Math.sin(pasosClaus) * pasoClaus.marcha;
        bIzq.rotation.x = -1.2 + .12 * balance;
        bDer.rotation.x -= .09 * balance;
      }
      cabezaClaus.rotation.set(-.12 * servir, Math.sin(ambiente * .7) * .16, saludo * .08);
      piernasClaus.forEach(({ pierna, rodilla }, i) => {
        const paso = (i ? -1 : 1) * pasoClaus.marcha * Math.sin(pasosClaus);
        pierna.rotation.x = -1.51 * poseClaus + .36 * paso * (1 - poseClaus);
        rodilla.rotation.x = 1.38 * poseClaus + Math.max(0, -paso) * .43 * (1 - poseClaus);
      });
      sraClaus.rotation.x = 0;
      if (enMesa) {
        // Se inclina sobre la mesa, baja la bandeja con las dos manos, acerca una taza y se queda la otra.
        const alcance = Math.sin(Math.PI * acercar), coger = Math.sin(Math.PI * tomar);
        sraClaus.rotation.x = .17 * Math.sin(Math.PI * posar) + .15 * alcance + .1 * coger;
        bIzq.rotation.x = T.MathUtils.lerp(-1.2, -.35, posar) - 1.05 * alcance;
        bDer.rotation.x = T.MathUtils.lerp(-1.22, -.35, posar) - .85 * coger;
        bDer.rotation.x = T.MathUtils.lerp(bDer.rotation.x, -1.22, tomar);
        cabezaClaus.rotation.set(.24 * Math.max(posar * (1 - tomar), alcance), 0, 0);
      } else if (porSofa && poseClaus < 1) {
        bIzq.rotation.x += .26 * Math.sin(pasosClaus) * pasoClaus.marcha * (1 - poseClaus);
      }
      const juntos = faseClaus === "visita" && sentadoCafeSanta >= .98 && sentadoCafeClaus >= .98;
      // La charla empieza, con un brindis, cuando los dos ya tienen su taza. Tras leer cartas, vuelve a empezar.
      if (lectura) relojCharla = 0;
      else if (juntos && tomarSanta === 1) relojCharla += dt;
      actuarCharla(gestoClaus, juntos && !lectura, 0, 9.6, dt);
      if (faseClaus === "visita" || gestoClaus.cerca > .001) {
        const { cerca, inclinar, cabeza, ladeo, brindis } = gestoClaus;
        cabezaClaus.rotation.x += cabeza;
        cabezaClaus.rotation.y *= 1 - cerca;
        cabezaClaus.rotation.z += ladeo;
        bDer.rotation.x -= .62 * brindis;
        bIzq.rotation.x -= .5 * gestoClaus.risa * (1 - cerca);
        // Bebe con las dos manos: la izquierda sujeta la taza por debajo.
        llevarMano(bDer, medirBoca(bDer, cabezaClaus, bocaClaus, inclinar), cerca);
        medirBoca(bIzq, cabezaClaus, bocaClaus, inclinar).x -= .12;
        llevarMano(bIzq, puntoBoca, cerca);
      }
      const enMano = tomar === 1 || (enPuesto && ciclo > 1.35 && ciclo < 4);
      tazaClaus.g.visible = enMano;
      tazaVerde.g.visible = !enMano;
      // La bandeja solo cambia de manos a mesa, siempre a la vista.
      if (posar > 0) {
        if (bandeja.parent !== mesaCafe) mesaCafe.add(bandeja);
        sraClaus.updateWorldMatrix(true, false);
        mesaCafe.worldToLocal(sraClaus.localToWorld(desdeTaza.set(0, 1.2, .72)));
        bandeja.position.lerpVectors(desdeTaza, bandejaMesa, posar);
        const torcida = sraClaus.rotation.y - Math.PI;
        bandeja.rotation.y = Math.PI + Math.atan2(Math.sin(torcida), Math.cos(torcida)) * (1 - posar);
      } else {
        if (bandeja.parent !== sraClaus) sraClaus.add(bandeja);
        bandeja.position.set(0, 1.2 + .018 * Math.sin(ambiente * 1.6), .72);
        bandeja.rotation.y = 0;
      }
      if (tomar > 0 && tomar < 1) {
        tazaClaus.g.getWorldPosition(hastaTaza);
        bandeja.worldToLocal(hastaTaza);
        tazaVerde.g.position.lerpVectors(lugarVerde, hastaTaza, tomar).y += .12 * Math.sin(Math.PI * tomar);
      } else tazaVerde.g.position.copy(lugarVerde);

      situarTazaEnMano(tazaClaus.g, bDer, cabezaClaus, bocaClaus, reposoClaus, gestoClaus);
      tazaClaus.humo.forEach((m, i) => {
        const q = (ambiente * .65 + i / tazaClaus.humo.length) % 1;
        m.position.set(Math.sin(q * 7) * .04, .25 + q * .5, 0);
        m.scale.setScalar(Math.max(.001, (.04 + q * .08) * Math.sin(q * Math.PI)));
      });
    }
    {
      const haciaCafe = !lectura && !enViaje && (faseClaus === "servir" || faseClaus === "alSofa" || faseClaus === "giro" || faseClaus === "visita");
      const haciaSillon = haciaCafe || lectura > 0;
      const { x: sx, z: sz } = movilSanta.agente;
      if (alternar) {
        velocidadSanta = 0;
        rumboRuta = undefined;
      } else {
        const llegado = progresoCafeSanta >= .999 && Math.hypot(sx - frenteSillon.x, sz - frenteSillon.z) < .19;
        if (haciaSillon && (sentadoCafeSanta > 0 || llegado)) {
          // No empieza a bajar hasta dar la espalda al sillón.
          const desvio = Math.PI / 2 - asiento.rotation.y - (movilSanta.agente.orientacion?.rumbo ?? 0);
          const deEspaldas = sentadoCafeSanta > GIRO || Math.cos(desvio) > .985;
          sentadoCafeSanta = Math.min(deEspaldas ? 1 : GIRO, sentadoCafeSanta + dt / DURACION_SENTARSE);
        } else if (!haciaSillon && tomarSanta === 0) {
          sentadoCafeSanta -= dt / DURACION_SENTARSE;
          if (sentadoCafeSanta <= GIRO) sentadoCafeSanta = 0;
        }
        // Arranca y frena con suavidad, y la ruta lo espera si alguien se cruza.
        const falta = (haciaSillon ? 1 - progresoCafeSanta : progresoCafeSanta) * largoRutaSanta;
        rumboRuta = undefined;
        let ritmo = 0;
        if (sentadoCafeSanta === 0 && falta > .001) {
          rutaCafeSanta.getTangent(progresoCafeSanta, tangenteSanta).multiplyScalar(haciaSillon ? 1 : -1);
          rumboRuta = Math.atan2(tangenteSanta.z, tangenteSanta.x);
          // Primero se orienta y después echa a andar.
          const alineado = suavizar(Math.cos(rumboRuta - (movilSanta.agente.orientacion?.rumbo ?? rumboRuta)), .6, .97);
          ritmo = alineado * Math.min(lectura ? 3.1 : 2.3, .45 + falta * 2.2);
        }
        velocidadSanta += (ritmo - velocidadSanta) * (1 - Math.exp(-dt * 5));
        if (sentadoCafeSanta === 0 && falta > 0) {
          rutaCafeSanta.getPoint(progresoCafeSanta, puntoCafeSanta);
          const espera = 1 - suavizar(Math.hypot(sx - puntoCafeSanta.x, sz - puntoCafeSanta.z), .5, .9);
          progresoCafeSanta = T.MathUtils.clamp(progresoCafeSanta + (haciaSillon ? 1 : -1) * espera * velocidadSanta * dt / largoRutaSanta, 0, 1);
        }
      }
      if (progresoCafeSanta > 0) {
        rutaCafeSanta.getPoint(progresoCafeSanta, puntoCafeSanta);
        puntoCafeSanta.lerp(asientoSanta, suavizar(sentadoCafeSanta, GIRO + .08, .9));
        santa.raiz.position.set(puntoCafeSanta.x, .05, puntoCafeSanta.z);
      }
      // Alarga el brazo hasta la esquina de la mesa y se acerca la taza. Para leer o levantarse, la devuelve.
      const quiereTaza = haciaCafe && faseClaus === "visita" && servido === FIN_SERVICIO && sentadoCafeSanta >= .98;
      tomarSanta = T.MathUtils.clamp(tomarSanta + (quiereTaza ? dt / 1.3 : -dt / .8), 0, 1);
      const mezclandoCafe = tomarSanta === 1 && sentadoCafeClaus >= .98;
      if (tomarSanta > 0) {
        const estirar = alcanceTaza();
        santa.brazos[1].rotation.x = -1.32 - .11 * estirar;
        santa.brazos[1].rotation.z = .04 - .5 * estirar;
      }
      if (mezclandoCafe) tiempoCafeCompartido += dt;
      actuarCharla(gestoSanta, mezclandoCafe, 1.1, 12.6, dt);
      if (tomarSanta > 0) {
        const { cerca, inclinar, cabeza, ladeo, brindis, risa } = gestoSanta, brazo = santa.brazos[1];
        const carcajada = risa * Math.abs(Math.sin(ambiente * 9));
        santa.cabeza.rotation.x += cabeza - .1 * risa;
        santa.cabeza.rotation.y *= 1 - cerca;
        santa.cabeza.rotation.z += ladeo;
        santa.cuerpo.position.y += .022 * carcajada;
        santa.brazos[0].rotation.x -= .22 * risa;
        brazo.rotation.x -= .62 * brindis;
        llevarMano(brazo, medirBoca(brazo, santa.cabeza, bocaSanta, inclinar, escalaTaza), cerca);
      }
    }
    sobre.visible=!plegando && !cartaAbierta.visible;
    animarPuestos(alternar ? 0 : dt, ambiente);

    envolvedor.brazos.forEach((brazo, i) => { brazo.rotation.set(-1.12, 0, (i ? -1 : 1) * .3); });
    envolvedor.cuerpo.rotation.y = .16 * Math.sin(ambiente * .7);
    envolvedor.cabeza.rotation.y = .22 * Math.sin(ambiente * .7 - .5);

    // El archivista escribe, repasa la línea con la cabeza y levanta la vista hacia el porche.
    const turnoArchivo = ambiente % 11;
    const levantar = suavizar(turnoArchivo, 7, 8) * (1 - suavizar(turnoArchivo, 9.6, 10.6));
    const trazo = Math.sin(ambiente * 2.1) * (1 - levantar);
    archivista.brazos[0].rotation.set(-.84, 0, .16);
    archivista.brazos[1].rotation.set(-.86 - .14 * levantar, 0, -.3 + .11 * trazo);
    archivista.cabeza.rotation.set(.3 - .3 * levantar, -.05 + .06 * trazo + .26 * levantar, 0);

    // Pies sobre las losas, sin rebote en reposo ni un segundo ciclo de pasos.
    mensajero.raiz.position.y = -.045 + .095 * suavizar(avance - regreso, .88, 1);
    calmaTitulo += ((view === "inicio" ? 1 : 0) - calmaTitulo) * (alternar ? 1 : 1 - Math.exp(-dt * 4));
    origenCopos.forEach(({ x, y, z }, i) => {
      puntoCopo.set(x + Math.sin(ambiente * .6 + i) * .5, T.MathUtils.euclideanModulo(y - ambiente * .65, 10), z);
      const { x: cx, y: cy, z: cz } = puntoCopo;
      puntoCopo.project(camara);
      const tras = (1 - suavizar(Math.abs(puntoCopo.x), .78, .95)) * (1 - suavizar(puntoCopo.y, -.18, .08));
      situarParticula(coposAldea, i, cx, cy, cz, .055 * (1 - .8 * tras * calmaTitulo));
    });
    coposAldea.instanceMatrix.needsUpdate = true;
    smoke.forEach((p, i) => {
      const k = (ambiente * .19 + i / smoke.length) % 1;
      p.position.set(4.2 + k + Math.sin(k * 7 + i) * .14, 10.55 + k * 3.2, Math.sin(i + k * 4) * .12);
      p.scale.setScalar(.24 + .34 * k);
      p.material.opacity = .52 * Math.min(1, k * 9) * (1 - k);
    });
    for (let i = 0; i < motasHogar.count; i++) {
      const k = (ambiente * (.045 + .008 * (i % 4)) + i / motasHogar.count) % 1;
      const fase = i * 2.4 + ambiente * .38;
      situarParticula(motasHogar, i, -4.7 + (i * 7 % 12 - 5.5) * .24 + .18 * Math.sin(fase),
        .62 + k * 2.14, -1.6 + .72 * Math.cos(fase), .021 * Math.sin(k * Math.PI));
    }
    motasHogar.instanceMatrix.needsUpdate = true;
    animarMundo(ambiente, dt);
    movilSanta.agente.permitir = sentadoCafeSanta > 0 ||
      (progresoCafeSanta > .5 && Math.hypot(movilSanta.agente.x - asientoSanta.x, movilSanta.agente.z - asientoSanta.z) < 2.2)
      ? "sillon" : undefined;
    const clausParada = faseClaus === "servir" || faseClaus === "recoger" || faseClaus === "giro" || faseClaus === "visita" || sentadoCafeClaus > 0;
    pasoClaus.agente.permitir = progresoClaus > .81 ? "sofa-cafe" : undefined;
    pasoClaus.agente.velocidad = clausParada ? 0 : 1.7;
    pasoMensajero.agente.prioridad = enViaje ? PRIORIDAD.mensajeroActivo : PRIORIDAD.mensajeroEnReposo;
    pasoBlacky.agente.velocidad = animarBlacky ? 2.8 : 0;
    pasoBlacky.agente.permitir = faseSiesta === "paseo" ? undefined : "cama-blacky";
    const cruzaPuerta = reparto.fase === "entrar" || reparto.fase === "dentro" || reparto.fase === "salir";
    pasoReparto.agente.permitir = cruzaPuerta ? "taller-juguetes" : undefined;
    // El vano y el paso junto al trineo son más estrechos que el margen habitual.
    pasoReparto.agente.holgura = cruzaPuerta ? .44 : .48;
    pasoMensajero.agente.pasoReservado = enViaje;
    pasoMensajero.agente.interlocutor = enViaje ? movilSanta.agente : undefined;
    // El tope evita que recupere un retraso corriendo; quieto en el porche conserva su margen para apartarse.
    // Sentado no se mueve: nadie lo aparta del sillón al pasar cerca.
    movilSanta.agente.velocidad = sentadoCafeSanta >= 1 ? 0 : progresoCafeSanta > 0 ? 3.7 : 7;
    const yawPorche = santa.raiz.rotation.y;
    // Al sentarse retrocede: sin rumbo propio, la navegación no lo da la vuelta hacia donde se desplaza.
    const rumboSanta = movilSanta.agente.orientacion;
    if (sentadoCafeSanta > 0 && !alternar) movilSanta.agente.orientacion = undefined;
    resolverMoviles(dt, alternar ? `${view}/${lectura}/${enViaje}/${enOrigen}` : "", volverAMesa);
    movilSanta.agente.orientacion = rumboSanta;
    // Las poses de interacción usan el arco corto y conservan su rumbo al reanudar la marcha.
    function orientarPose(agente: typeof movilSanta.agente, cuerpo: T.Group, yaw: number, peso: number, tope = Infinity) {
      const orientacion = agente.orientacion;
      if (!orientacion || peso <= 0) return;
      const diferencia = Math.PI / 2 - yaw - orientacion.rumbo;
      orientacion.rumbo += T.MathUtils.clamp(Math.atan2(Math.sin(diferencia), Math.cos(diferencia)) * (1 - Math.exp(-dt * 13 * peso)), -tope * dt, tope * dt);
      cuerpo.rotation.y = Math.PI / 2 - orientacion.rumbo;
    }
    // La bola grande va delante de quien la empuja, gira según lo que recorre y se deshace al final del tramo.
    bolaRodante.visible = rodando.quien >= 0;
    if (bolaRodante.visible) {
      const { x, z, orientacion } = pasosTraviesos[rodando.quien].agente, rumbo = orientacion?.rumbo ?? 0;
      const lado = .22 + .5 * rodando.avance, delante = .34 + lado * .55;
      bolaRodante.scale.setScalar(lado);
      bolaRodante.position.set(x + Math.cos(rumbo) * delante, lado * .5, z + Math.sin(rumbo) * delante);
      bolaRodante.rotation.set(rodando.avance * 7, Math.PI / 2 - rumbo, 0, "YXZ");
      hastaBola.copy(bolaRodante.position);
      turnoBola = Math.floor(ambiente / CICLO_NIEVE);
    }
    // Los duendes de la nieve se encaran al detenerse y los pingüinos miran a lo que hacen.
    const llegado = ({ x, z, destino }: typeof movilSanta.agente) => Math.hypot(x - destino.x, z - destino.z) < .16;
    if (esperaCartero > 0) {
      const mira = trayectoCartero === haciaTerminal ? plazoletaPostal : buzon.position;
      const { agente } = pasoCartero;
      orientarPose(agente, cartero.raiz, Math.atan2(mira.x - agente.x, mira.z - agente.z), 1, 6);
    }
    if (llegado(pasoReparto.agente) && (reparto.fase === "abrir" || reparto.fase === "dejar")) {
      const { agente } = pasoReparto, mira = reparto.fase === "abrir" ? interiorReparto[2] : cajonesEntregados[reparto.entrega % 2];
      orientarPose(agente, carpinteroExterior.raiz, Math.atan2(mira.x - agente.x, mira.z - agente.z), .8, 7);
    }
    pasosTraviesos.forEach(({ agente }, i) => {
      const rival = pasosTraviesos[1 - i].agente;
      if (i !== rodando.quien && llegado(agente)) orientarPose(agente, traviesos[i].raiz, Math.atan2(rival.x - agente.x, rival.z - agente.z), .8, 7);
    });
    pasosPinguinos.forEach(({ agente }, i) => {
      const { g, mira } = pinguinos[i];
      if (mira !== undefined && llegado(agente)) orientarPose(agente, g, mira, .5, 5);
    });
    if (enViaje && mensajeroEnPorche && t < 4.6) {
      // Entrega la carta de frente a Santa.
      const { x, z } = pasoMensajero.agente;
      orientarPose(pasoMensajero.agente, mensajero.raiz, Math.atan2(movilSanta.agente.x - x, movilSanta.agente.z - z), .7, 5);
    }
    orientarPose(pasoBlacky.agente, perro, 1.12, faseSiesta === "cama" ? 1 : 0);
    orientarPose(pasoClaus.agente, sraClaus, giroCafeClaus, faseClaus === "giro" || faseClaus === "visita" ? 1 : sentadoCafeClaus, 3.6);
    if (faseClaus === "servir" || faseClaus === "recoger") orientarPose(pasoClaus.agente, sraClaus, Math.PI, .6, 3.6);
    pasosClaus += Math.hypot(pasoClaus.agente.x - pasoClaus.anteriorXZ.x, pasoClaus.agente.z - pasoClaus.anteriorXZ.y) * Math.PI * 2 / .81;
    animarSanta(dt, yawPorche, alternar, lectura > 0, cartaAbierta.visible || tomarSanta > 0 || (lectura > 0 && ajustarGafas > 0));
    situarTazaSanta(ambiente);
    chispasEntrega.visible = !aconsejar && enViaje && entrega >= 1 && !alternar;
    if (chispasEntrega.visible) {
      const centro = cartaAbierta.getWorldPosition(centroEntrega);
      santa.cabeza.rotation.x = .25 + Math.sin(ambiente * 6) * .04;
      for (let i = 0; i < chispasEntrega.count; i++) {
        const fase = ((segundos - 4.24) * 1.8 + i * .37) % 1;
        situarParticula(chispasEntrega, i, centro.x + Math.cos(i * 8) * (.3 + fase * .45),
          centro.y + fase * 1.2, centro.z + Math.sin(i * 8) * .24,
          .065 * Math.sin(fase * Math.PI));
      }
      chispasEntrega.instanceMatrix.needsUpdate = true;
    }
    sobre.scale.setScalar(1.5+toma*.9);
    haloSobre.visible = !plegando && toma < .05;
    matHaloSobre.opacity = .14 + .1 * Math.sin(ambiente * 2.2);
    chispaSobre.visible = haloSobre.visible;
    chispaSobre.rotation.y = ambiente * 1.5;
    chispaSobre.scale.setScalar(.7 + .4 * Math.max(0, Math.sin(ambiente * 3)));
    mensajero.mano.getWorldPosition(manoMensajero);
    santa.mano.getWorldPosition(manoSanta);
    if(cambio>=0 && cambio<CAMBIO){
      const suave=(x:number)=>x*x*(3-2*x);
      let escala:number, giro=0;
      if(cambio<SALIDA){const f=cambio/SALIDA; escala=1-f*f; giro=suave(f)*Math.PI*2;}
      else{const f=(cambio-SALIDA)/(CAMBIO-SALIDA); escala=f<.6?1.12*suave(f/.6):1.12-.12*suave((f-.6)/.4);}
      mensajero.raiz.scale.setScalar(Math.max(.001,escala));
      mensajero.raiz.rotation.y+=giro;
      const base=mensajero.raiz.position, f=cambio/CAMBIO;
      destellos.forEach((p,i)=>{
        const a=i*2.399, radio=.35+f*(1.1+(i%5)*.12);
        p.visible=true;
        p.position.set(base.x+Math.cos(a)*radio, base.y+.5+(i%7)*.22+f*1.1-f*f*.7, base.z+Math.sin(a)*radio);
        p.scale.setScalar(Math.max(.001,(i%3?.08:.12)*(1-f)));
        p.rotation.set(f*6+i, f*4, 0);
      });
    }else if(destellos[0].visible || mensajero.raiz.scale.x!==1){
      mensajero.raiz.scale.setScalar(1);
      destellos.forEach(p=>{p.visible=false;});
    }
    sobre.position.copy(mesaSobre).lerp(manoMensajero, toma).lerp(manoSanta, entrega);
    sobre.rotation.set((1 - toma) * .32 - toma * .54 + entrega * .25, avance * .85, (1 - toma) * .04 + toma * .18 + reaccion * .3);

    const ancho=host.clientWidth, alto=host.clientHeight;
    if(ancho && alto){
      camara.aspect=ancho/alto;
      const wide=camara.aspect>1;
      anchors[1].copy(mensajero.raiz.position).y += 2.7;
      const guide = Number(game?.dataset.guide ?? -1);
      // Con movimiento reducido, la medianoche no mueve la cámara.
      const enTorre = view === "inicio" && guide < 0 && torreEnfocada() && !(alternar && game?.dataset.torre === "fiesta");
      const cerrando = game?.dataset.telon === "cierra";
      const reading = !!entregada && view==="buzon" || enViaje && entrega>0;
      const move = lectura || view==="mesa" ? 1 : reading ? entrega : enViaje ? 1 - suavizar(t, 0, .65) : 0;
      const desdeMesa = view === "mesa" || (enViaje && t < .65);
      const sidePanel = !movil.matches && (tablet.matches || desdeMesa || ancho > 820);
      const panelWidth = desdeMesa ? Math.min(780,Math.max(620,ancho*.55)) : Math.min(820,ancho*.635,Math.max(640,ancho*.56));
      // En tablet, el borde izquierdo del panel delimita el área de la aldea.
      const offsetX = tablet.matches ? (ancho - (paneles?.offsetLeft ?? ancho * .38)) / 2
        : Math.max(ancho/6,((desdeMesa ? Math.min(panelWidth,ancho - 304) : panelWidth)+ancho*.02)/2);
      const enCafe = view === "inicio" && guide < 0 && !enTorre && !alternar && !lectura && !enViaje && progresoCafeSanta > .12
        && (faseClaus === "servir" || faseClaus === "alSofa" || faseClaus === "giro" || faseClaus === "visita");
      // Al cerrar las cartas siguen sentados: la cámara pasa del sillón a la sala sin salir a la portada.
      const vuelveAlCafe = enCafe && cafe.leyendo;
      cafe.leyendo = lectura > 0;
      if (vuelveAlCafe) {
        cafe.peso = 1;
        Object.assign(orbita, { yaw: 0, yawObj: 0, pitch: 0, pitchObj: 0, zoom: 1, zoomObj: 1 });
      }
      if (enCafe && cafe.peso === 0) cafe.clave = "";
      cafe.peso = alternar ? 0 : T.MathUtils.clamp(cafe.peso + (enCafe ? dt / 4.6 : -dt / (view === "inicio" && !enTorre ? 3.8 : .6)), 0, 1);
      const guiaEnMovil = guide >= 0 && view === "inicio" && movil.matches;
      const claveGuia = `${guide}x${ancho}x${alto}`;
      if ((guiaEnMovil || guide === 1) && guiaMovil.clave !== claveGuia) medirHuecoGuia(claveGuia, ancho, alto);
      if (guide === 1) {
        // El viaje de la carta: la portada, con el tejado de la cabaña centrado detrás del globo.
        cameraTarget.set(0, 7.6, 11);
        if (movil.matches) cameraPosition.set(3.6, 7.4, wide ? 31 : 34);
        else cameraPosition.set(7, 9.6, wide ? 36 : Math.min(47, 36 + (1 - camara.aspect) * 20));
      }else if (guiaEnMovil && guide <= 3) {
        const [semiancho, semialto, centro] = temasGuia[guide];
        cameraTarget.copy(anchors[anclasGuia[guide]]).y = centro;
        const mitad = Math.tan(T.MathUtils.degToRad(camara.fov / 2));
        const lejos = 1.08 * Math.max(semialto * alto / (mitad * guiaMovil.alto), semiancho * alto / (mitad * guiaMovil.ancho));
        if (guide === 3) desfaseOrbita.copy(frenteTorre).setY(.1);
        else desfaseOrbita.set(2.5, 1.7, guide === 0 ? 6 : 5);
        cameraPosition.copy(cameraTarget).addScaledVector(desfaseOrbita.normalize(), lejos);
      }else if(guide === 3){
        // Paso de la aldea: encuadra la Torre del Reloj de frente.
        cameraTarget.copy(anchors[6]);
        cameraPosition.copy(cameraTarget).addScaledVector(frenteTorre,9.5);
        cameraPosition.y += 1.4;
      }else if(enTorre){
        // El reloj, la campana y los tres niveles de luces en un mismo encuadre.
        cameraTarget.copy(anchors[6]).y = 5.1;
        cameraPosition.copy(cameraTarget).addScaledVector(frenteTorre,cerrando ? 9 : 12.5);
        cameraPosition.y += cerrando ? .4 : .9;
      }else if(guide >= 0 && guide < 3){
        cameraTarget.copy(anchors[anclasGuia[guide]]);
        cameraTarget.y = 1.3;
        cameraPosition.copy(cameraTarget);
        cameraPosition.x += 2.5;
        cameraPosition.y += 1.7;
        cameraPosition.z += guide===0?6:5;
      }else if(lectura || (entrega>0 && (enViaje || view==="buzon"))){
        const pos=santa.raiz.position;
        // En el sillón gira a tres cuartos de su frente. El desvío lateral se limita para no meterse en la pared ni tras el archivista.
        const enSillon = lectura ? suavizar(camino, .55, 1) : 0;
        cameraTarget.set(pos.x,1.48 - .06 * enSillon,pos.z);
        const distanciaSanta = tablet.matches ? Math.max(7, 2.6 * alto / (ancho - 2 * offsetX)) : ancho>820 ? 6.9 : 12.5;
        const tresCuartos = Math.max(asiento.rotation.y + .45, -Math.asin(Math.min(1, 18 / distanciaSanta ** 2))) * enSillon;
        cameraPosition.set(pos.x + Math.sin(tresCuartos) * distanciaSanta, 1.72 + .55 * enSillon, pos.z + Math.cos(tresCuartos) * distanciaSanta);
      }else if(view==="inicio"){
        // En pantallas verticales la cámara se aleja para que entre la cabaña completa.
        if (movil.matches) {
          // En el teléfono el foco de la portada es Santa en el taller.
          cameraPosition.set(3.6 + Math.sin(ambiente * .13) * .55, 7.4, wide ? 31 : 34);
          cameraTarget.set(1, 2.3, 8);
        } else {
          cameraPosition.set(7+Math.sin(ambiente*.13)*1.2,9.6,wide?36:Math.min(47,36+(1-camara.aspect)*20));
          cameraTarget.set(0,2.2,8);
        }
        if (cafe.peso > 0) {
          if (cafe.clave !== `${ancho}x${alto}`) medirFranjaCafe(ancho, alto);
          // La pareja, la mesa y la chimenea caben a lo ancho de la pantalla y a lo alto de la franja libre.
          const mitad = Math.tan(T.MathUtils.degToRad(camara.fov / 2));
          // En el teléfono apaisado la franja es baja: se aprieta más para que no queden diminutos.
          const lejos = Math.max(3.1 / (mitad * camara.aspect * .94), (movil.matches ? 1.28 : 1.62) * alto / (mitad * (cafe.abajo - cafe.arriba)));
          const subida = Math.min(.28, Math.asin(Math.min(1, 2.7 / lejos))), llano = lejos * Math.cos(subida);
          cafe.camara.set(cafe.foco.x + llano * Math.sin(.36), cafe.foco.y + lejos * Math.sin(subida), cafe.foco.z + llano * Math.cos(.36));
          // En vertical se corre un poco a la izquierda para que entre la cama de Blacky.
          const corrido = camara.aspect < .7 ? .3 : 0;
          cafe.camara.x -= corrido;
          const k = suavizar(cafe.peso, 0, 1);
          cameraTarget.lerp(puntoVista.copy(cafe.foco).setX(cafe.foco.x - corrido), k);
          cameraPosition.lerp(cafe.camara, k);
        }
        // Tras unos segundos sin tocar, la órbita vuelve suavemente al encuadre principal.
        if(!arrastre && ahora-orbita.ultimoToque>6000){
          const retorno = .985 ** pasos60;
          orbita.yawObj*=retorno; orbita.pitchObj*=retorno; orbita.zoomObj=1+(orbita.zoomObj-1)*retorno;
        }
        // Último paso de la guía: demostración suave del giro de cámara.
        if(guide === 4) orbita.yawObj = Math.sin(ahora*.0008)*.3;
        const giro = 1 - .85 ** pasos60;
        orbita.yaw+=(orbita.yawObj-orbita.yaw)*giro;
        orbita.pitch+=(orbita.pitchObj-orbita.pitch)*giro;
        orbita.zoom+=(orbita.zoomObj-orbita.zoom)*giro;
        esferaOrbita.setFromVector3(desfaseOrbita.copy(cameraPosition).sub(cameraTarget));
        esferaOrbita.theta+=orbita.yaw;
        esferaOrbita.phi=T.MathUtils.clamp(esferaOrbita.phi-orbita.pitch,.55,1.45);
        esferaOrbita.radius*=orbita.zoom;
        cameraPosition.copy(cameraTarget).add(desfaseOrbita.setFromSpherical(esferaOrbita));
      }else{
        const pos=mensajero.raiz.position;
        // Reservar espacio lateral para las astas y el giro en pantallas altas.
        const espacio = sidePanel ? ancho - 2 * offsetX * move : ancho;
        // Centrar el conjunto completo (mesa, atril y mensajero) hasta iniciar la marcha.
        const mesa = desdeMesa && !movil.matches ? move : 0;
        const distancia = movil.matches ? Math.max(5.8, 2.35 * alto / ancho)
          : Math.max(wide ? 6.8 : 7, (2.65 + 3.55 * mesa) * alto / espacio);
        cameraTarget.set(pos.x - 1.08 * mesa, 1.38, pos.z + .53 * mesa);
        const seguimiento = enViaje ? suavizar(t, 0, .85) : 0;
        cameraPosition.set(cameraTarget.x + 1.65 - 1.35 * mesa, 2.65 + 1.15 * mesa + 1.8 * seguimiento, cameraTarget.z + distancia);
        // Con el globo en pantalla la vista sube al cielo; al salir del paso 2 regresa al escritorio.
        if (enOrigen) cameraTarget.y += 7;
      }
      const siguiendo = enViaje && entrega === 0 && t >= .65;
      const blend=alternar||camara.position.lengthSq()===0 ? 1 : 1 - (siguiendo ? .82 : .935) ** pasos60;
      camara.position.lerp(cameraPosition,blend);
      objetivo.lerp(cameraTarget,blend);
      camara.lookAt(objetivo);
      const marcoX = guiaEnMovil || guide === 1 ? ancho / 2 - guiaMovil.x : sidePanel ? offsetX*move : 0;
      // Desde el paso 5 se ve la portada: solo sube lo justo para que el panel no tape a Santa.
      const marcoGuia = guide <= 3 ? alto / 2 - guiaMovil.y : wide ? 0 : Math.max(0, alto * .665 - guiaMovil.y - guiaMovil.alto / 2);
      const marcoY = guiaEnMovil || guide === 1 ? marcoGuia : (sidePanel || movil.matches ? 0 : alto*(desdeMesa?.3:.32)*move) + suavizar(cafe.peso, 0, 1) * (alto - cafe.arriba - cafe.abajo) / 2;
      // Al cerrar un panel el encuadre se recentra al mismo ritmo que la cámara, sin salto lateral.
      const recentrar = blend;
      cafe.marcoX += (marcoX - cafe.marcoX) * recentrar;
      cafe.marcoY += (marcoY - cafe.marcoY) * recentrar;
      const marco = camara.view;
      if (!marco || marco.fullWidth !== ancho || marco.fullHeight !== alto ||
          marco.offsetX !== cafe.marcoX || marco.offsetY !== cafe.marcoY) {
        camara.setViewOffset(ancho,alto,cafe.marcoX,cafe.marcoY,ancho,alto);
      }
      camara.updateMatrixWorld();
      if (plegando) {
        const vuelo = game?.querySelector<HTMLElement>(".vuelo-carta");
        if (vuelo?.parentElement) {
          const panel = vuelo.parentElement.getBoundingClientRect();
          const lienzo = host.getBoundingClientRect();
          projected.copy(manoMensajero).project(camara);
          const x = lienzo.left + (1 + projected.x) * ancho / 2;
          const y = lienzo.top + (1 - projected.y) * alto / 2;
          vuelo.style.setProperty("--vuelo-x", (x - panel.left - panel.width / 2) + "px");
          vuelo.style.setProperty("--vuelo-y", (y - panel.top - panel.height / 2) + "px");
        }
      }
      markers.forEach((marker,i)=>{
        projected.copy(anchors[i]).project(camara);
        const oculto = guide>=0 || enTorre || view!=="inicio" || Math.abs(projected.x)>1 || Math.abs(projected.y)>1 || Math.abs(projected.z)>1;
        if (marker.hidden !== oculto) marker.hidden = oculto;
        if(!oculto){
          marker.style.left = (50+projected.x*50)+"%";
          marker.style.top = (50-projected.y*50)+"%";
        }
      });
      if (cerrando) {
        // El iris se cierra sobre la esfera del reloj aunque la cámara siga acercándose.
        torre.localToWorld(projected.set(0,5.4,1.02)).project(camara);
        const velo = document.querySelector<HTMLElement>(".telon-navidad");
        velo?.style.setProperty("--iris-x", (50 + projected.x * 50) + "%");
        velo?.style.setProperty("--iris-y", (50 - projected.y * 50) + "%");
      }
      const cartel=game?.querySelector<HTMLElement>(".cartel-torre");
      if(cartel){
        // A la derecha de la esfera si cabe; en pantallas estrechas, centrado bajo ella.
        torre.localToWorld(projected.set(1.35,5.4,1)).project(camara);
        const medio=cartel.offsetWidth/2, alta=cartel.offsetHeight/2;
        let x=(1+projected.x)*ancho/2+18+medio, y=(1-projected.y)*alto/2;
        if(x+medio>ancho-12){
          torre.localToWorld(projected.set(0,2.5,1)).project(camara);
          x=(1+projected.x)*ancho/2;
          y=(1-projected.y)*alto/2+alta+10;
        }
        cartel.style.left=T.MathUtils.clamp(x,medio+12,Math.max(medio+12,ancho-medio-12))+"px";
        cartel.style.top=T.MathUtils.clamp(y,alta+96,Math.max(alta+96,alto-alta-12))+"px";
      }
      const selector=game?.querySelector<HTMLElement>(".cambiar-mensajero");
      if(selector && !movil.matches){
        anclaSelector.copy(mensajero.raiz.position);
        anclaSelector.z += .3;
        projected.copy(anclaSelector).project(camara);
        const fuera=Math.abs(projected.x)>.98 || Math.abs(projected.y)>.98 || projected.z>1;
        const x = (1 + projected.x) * ancho / 2;
        const y = (1 - projected.y) * alto / 2;
        const margen = selector.offsetWidth / 2 + 6;
        selector.style.left = T.MathUtils.clamp(x, margen, ancho - 2 * offsetX - margen) + "px";
        selector.style.top = Math.min(y + 18, alto - selector.offsetHeight - 8) + "px";
        if(fuera) delete selector.dataset.anclado; else selector.dataset.anclado="";
      }
      // Blacky puede alejarse aunque el puntero permanezca quieto.
      if (aro.visible || pendiente) blacky.updateWorldMatrix(true, true);
      if (aro.visible && !pendiente) {
        ray.setFromCamera(pointer, camara);
        if (!enInicio() || !impactoBlacky()) clearHover();
      }
      if (pendiente) {
        interact(pendiente);
        pendiente = undefined;
      }
      renderer.render(escena, camara);
      if (alListo) { const avisar = alListo; alListo = undefined; avisoListo = requestAnimationFrame(avisar); }
    }

    if (enViaje && entrega >= 1) confirmarRecepcion();
    if (enViaje && (t >= duracion || (movil.matches && view === "buzon" && entrega >= 1))) {
      entregada = true;
      enViaje = false;
    }
    // Los paneles móviles son opacos. Sus cambios de estado despiertan el
    // render mediante el observador al cerrar, girar el móvil o plegar.
    const tapado = movil.matches && (view === "buzon" || (view === "mesa" && !plegando));
    if (!tapado && ((visible && (!preferencia.matches || fundido)) || enViaje)) programar();
  }

  // Los programas de la tarjeta gráfica se compilan a la vez y sin bloquear la página. Dibujar antes
  // de que terminen obligaría a esperarlos uno por uno, con la pantalla de carga congelada.
  let preparada = false, esperaProgramas = 0, avisoListo = 0;
  function prepararProgramas() {
    renderer.compile(escena, camara);
    const programas = (renderer.info.programs ?? []) as unknown as { isReady(): boolean }[];
    const limite = performance.now() + 8000;
    const revisar = () => {
      if (performance.now() < limite && !programas.every(programa => programa.isReady())) {
        esperaProgramas = window.setTimeout(revisar, 16);
        return;
      }
      preparada = true;
      programar();
    };
    revisar();
  }

  function programar() {
    if (preparada && !frame && !document.hidden && renderer.domElement.isConnected) frame = requestAnimationFrame(dibujar);
  }

  function ajustar() {
    ajustarRenderVoxel(renderer, host, calidad.escala);
    programar();
  }

  function omitirEntrega() {
    if (!enViaje) return;
    confirmarRecepcion();
    entregada = true;
    enViaje = false;
    programar();
  }

  function alOcultar() {
    anterior = 0;
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else programar();
  }

  function alPerderContexto() {
    window.dispatchEvent(new Event("santa-en-sillon"));
    omitirEntrega();
    renderer.domElement.remove();
  }

  host.append(renderer.domElement);
  const medidas = new ResizeObserver(ajustar);
  medidas.observe(host);
  const vista = new IntersectionObserver(([entrada]) => {
    visible = entrada.isIntersecting;
    if (visible) programar();
  });
  vista.observe(host);
  preferencia.addEventListener("change", programar);
  document.addEventListener("visibilitychange", alOcultar);
  renderer.domElement.addEventListener("webglcontextlost", alPerderContexto);
  const cambios=new MutationObserver(programar);
  if(game)cambios.observe(game,{attributes:true});
  ajustar();
  ambientar();
  prepararProgramas();
  const relojAmbiente = setInterval(ambientar, 1000);
  // Con movimiento reducido la escena no se anima, pero el reloj debe seguir en hora.
  const tictac = setInterval(() => { if (preferencia.matches && visible) programar(); }, 1000);
  const alMedianoche = (e: Event) => { repicar((e as CustomEvent<Repique>).detail); encenderTorre(); programar(); };
  window.addEventListener("medianoche-aldea", alMedianoche);

  return {
    /** Redibuja los rótulos en otro idioma sin tocar el resto: nadie pierde su sitio en la escena. */
    traducir(idioma: Locale) { rotulos.forEach(pintar => pintar(idioma)); programar(); },
    finalizar() { omitirEntrega(); entregada = true; programar(); },
    entregar() {
      if (document.hidden || !renderer.domElement.isConnected) return Promise.resolve();
      mensajeroEnPorche = false;
      tiempoEntrega = 0;
      entregada = false;
      enViaje = true;
      zancadas = 0;
      programar();
      return new Promise<void>(resolve => { alRecibir = resolve; });
    },
    limpiar() {
      host.removeEventListener("pointermove", alMover);
      host.removeEventListener("pointerleave", alSalir);
      host.removeEventListener("click",interact);
      host.removeEventListener("pointerdown", alPresionar);
      host.removeEventListener("pointermove", alArrastrar);
      host.removeEventListener("pointerup", alSoltar);
      host.removeEventListener("pointercancel", alSoltar);
      host.removeEventListener("wheel", alRueda);
      cancelAnimationFrame(avisoListo);
      clearTimeout(esperaProgramas);
      clearInterval(relojAmbiente);
      clearInterval(tictac);
      window.removeEventListener("medianoche-aldea", alMedianoche);
      delete game?.dataset.franja;
      delete game?.dataset.fundido;
      cambios.disconnect();
      medidas.disconnect();
      vista.disconnect();
      preferencia.removeEventListener("change", programar);
      document.removeEventListener("visibilitychange", alOcultar);
      renderer.domElement.removeEventListener("webglcontextlost", alPerderContexto);
      omitirEntrega();
      cancelAnimationFrame(frame);
      extras.forEach((e) => e.dispose());
      mallasInstanciadas.forEach((m) => m.dispose());
      luz.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
