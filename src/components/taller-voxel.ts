import { NavegacionAldea } from "@/lib/navegacion-aldea";
import { crearBlacky } from "./blacky";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { rostroTaller } from "./rostro-taller";
import { pantallaMovil, tabletVertical } from "@/lib/pantalla";
import * as T from "three";
import { ambientes, bovedaPolar } from "./cielo-polar";
import { ahoraLocal, duermeBlacky, franjaDeHora, horaAldea, lucesDeAdviento, LUCES_POR_NIVEL, type Franja } from "@/lib/hora-polar";
import { ajustarRenderVoxel, crearFlama, crearRenderVoxel, superficiesVoxel, texturaPixel } from "./materiales-voxel";

const crema = "#ffe5b6";
const oro = "#ffbd59";
const rojo = "#b8323d";
const verde = "#31885d";
const madera = "#76452f";
const piel = "#ffbd92";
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

  function bloqueMovil(...args: Parameters<typeof bloque>) {
    const pieza = bloque(...args);
    fijas.delete(pieza);
    return pieza;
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
      const clave = [pieza.geometry.id, material.type, material.map?.id, pieza.castShadow, farol, material.polygonOffset].join("/");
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
    bloque(sala, x, -.055, 2.75, .78, .1, 15.5, ["#955b43", "#844b36", "#a16849"][i % 3], false, "madera");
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
    bloque(sala, x, 3, 2.75, .25, 6, 15.5, "#315047");
    bloque(sala, x, .58, 2.75, .36, 1.16, 15.5, madera);
    bloque(sala, x, 1.19, 2.75, .43, .1, 15.5, "#c18450");
    for (const z of [-4.5, -.8, 3.2, 7]) bloque(sala, x, 3, z, .45, 6, .2, madera);
  }
  for (let i = 0; i < 26; i++) {
    bloque(sala, -7.7 + i * .6, .56, -4.54, .57, 1.12, .22, i % 2 ? madera : "#885138");
  }
  for (const y of [1.15, 5.77]) bloque(sala, 0, y, -4.43, 16, .15, .27, "#be8254");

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

  const chimenea = grupo(sala, -4.85, 0, -3.49);
  bloque(chimenea, 0, .13, .39, 3.1, .26, 1.66, "#795352");
  bloque(chimenea, 0, .92, -.17, 1.86, 1.55, .57, "#241e25");
  for (let fila = 0; fila < 12; fila++) {
    for (let col = -2; col <= 2; col++) {
      if (fila < 5 && Math.abs(col) < 2) continue;
      bloque(chimenea, col * .52 + fila % 2 * .075, .38 + fila * .31, 0,
        .5, .295, .89, ["#92534a", "#ad6555", "#80504c"][(fila + col + 3) % 3], false, "ladrillo");
    }
  }
  bloque(chimenea, 0, 2.03, .17, 3.02, .23, 1.16, "#a67552");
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
  luzFuego.position.set(-4.68, 1.02, -2.48);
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
  regalo(5.35, .9, .83, "#345874", crema);
  regalo(6.4, .85, .96, "#a74e42", oro);
  regalo(5.04, -1.51, .51, "#376d60", crema);
  regalo(5.68, -1.56, .41, "#bf813f", rojo);
  regalo(6.18, -2.16, .52, "#814459", oro);
  regalo(7.0, -.35, .6, verde, crema);

  bloqueCapa(sala, .03, .011, 1.05, 7.7, .024, 3.33, "#743440");
  bloqueCapa(sala, .03, .031, 1.05, 7.45, .014, 3.06, "#c98b57");
  bloqueCapa(sala, .03, .046, 1.05, 7.24, .014, 2.87, "#97454b", false, "alfombra");
  for (let i = 0; i < 15; i++) {
    for (const z of [-.24, 2.33]) {
      bloqueCapa(sala, -3.34 + i * .48, .06, z, .16, .012, .14, "#cf9161").rotation.y = Math.PI / 4;
    }
  }

  function escritorio(x: number, z: number, ancho: number, alto: number, fondo: number, suelo = 0) {
    const mesa = grupo(sala, x, 0, z);
    huella(mesa, 0, 0, ancho, fondo);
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
  const mesaSanta = escritorio(2.6, -.25, 2.83, 1.17, 1.01);
  const libro = bloque(mesaSanta, .55, 1.29, .04, .67, .08, .48, "#7a2f3b");
  libro.rotation.y = -.2;
  bloque(mesaSanta, .55, 1.34, .04, .55, .04, .39, crema).rotation.y = -.2;
  bloque(mesaSanta, -.87, 1.32, -.17, .33, .15, .33, "#70503e");
  bloque(mesaSanta, -.87, 1.53, -.17, .15, .36, .15, crema);
  bloque(mesaSanta, -.87, 1.78, -.17, .1, .17, .1, oro, true);
  bloque(mesaSanta, 1.03, 1.32, .2, .29, .16, .21, "#355755");

  for (const x of [-3.2, 3.15]) {
    for (let i = 0; i < 8; i++) {
      const y = 5.45 - Math.sin(i / 7 * Math.PI) * .25;
      bloque(sala, x + (i - 3.5) * .38, y, -4.39, .42, .12, .17, "#527d52");
      bloque(sala, x + (i - 3.5) * .38, y - .09, -4.27, .09, .12, .08, [oro, rojo, "#acdcc1"][i % 3], true);
    }
  }

  function personaje(x: number, z: number, papaNoel = false, traje = verde) {
    const raiz = grupo(escena, x, .05, z);
    const cuerpo = grupo(raiz, 0, 0, 0);
    const color = papaNoel ? rojo : traje;
    bloque(cuerpo, 0, 1.15, 0, .89, .79, .55, color);
    bloque(cuerpo, 0, .96, 0, .91, .15, .57, "#40303b");
    bloque(cuerpo, 0, .96, .306, .22, .16, .05, oro);
    bloque(cuerpo, 0, .96, .334, .11, .075, .018, "#40303b");
    if (papaNoel) {
      bloque(cuerpo, 0, .78, 0, .92, .14, .59, crema);
      bloque(cuerpo, 0, 1.29, .284, .14, .42, .04, crema);
    }
    const cabeza = grupo(cuerpo, 0, 1.51, 0);
    rostroTaller(cabeza, bloque, papaNoel, color);

    const brazos = [-1, 1].map((lado) => {
      const brazo = grupo(cuerpo, lado * .54, 1.46, 0);
      bloque(brazo, 0, -.25, 0, .22, .52, .24, color);
      bloque(brazo, 0, -.49, 0, .23, .12, .25, papaNoel ? crema : rojo);
      bloque(brazo, 0, -.592, 0, .21, .14, .24, papaNoel ? "#51313b" : piel);
      return brazo;
    });
    const piernas = [-1, 1].map((lado) => {
      const pierna = grupo(raiz, lado * .235, .76, 0);
      bloque(pierna, 0, -.29, 0, .28, .58, .32, papaNoel ? rojo : "#355b45");
      bloque(pierna, 0, -.665, .055, .33, .19, .48, "#372a32");
      return pierna;
    });
    const mano = grupo(brazos[papaNoel ? 0 : 1], 0, -.6, .14);
    return { raiz, cuerpo, cabeza, brazos, piernas, mano };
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
  const matSuelo = new T.MeshLambertMaterial({ color: "#eef6ff", emissive: "#2b3a52" });
  suelo.material = matSuelo;
  const matMonticulo = new T.MeshLambertMaterial({ color: "#f4f9ff", emissive: "#2b3a52" });
  const extrasSuelo: T.Material[] = [matSuelo, matMonticulo];
  const coposAldea = particulas(escena, 95, crema);
  const origenCopos = Array.from({ length: coposAldea.count }, (_, i) => ({
    x: Math.sin(i * 38) * 15, y: i * 3.71, z: 8 + i * 19 % 22,
  }));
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
  for (let i = 0; i < 110; i++) {
    const e = new T.Mesh(cubo, matEstrella);
    const lado = i % 6 === 0 ? .2 : .12;
    e.scale.setScalar(lado);
    e.position.set(Math.sin(i * 63) * 55, 7 + (i * 19 % 23), -34 - (i % 5));
    cieloNocturno.add(e);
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
  const poste = grupo(fuera, -9.5, 0, 19.7);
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
  volumen(trineo);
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
  const farolesEntrada = [[-8.6, 11.2], [9.35, 13.2]] as const;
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
  const estanque = grupo(fuera, -8.95, 0, 15.1);
  for (let i = 0; i < 9; i++) {
    const w = 4.2 - Math.abs(i - 4) ** 1.6 * .3;
    huella(estanque, 0, (i - 4) * .36, w, .36, "hielo");
    bloqueCapa(estanque, 0, .023, (i - 4) * .36, w, .05, .36, i % 2 ? "#b9dcf2" : "#c6e5f7");
  }
  for (let i = 0; i < 6; i++) bloqueCapa(estanque, -1.2 + i * .5, .059 + (i % 2) * .011, -.6 + (i % 3) * .45, .5, .01, .04, "#e9f6ff").rotation.y = .4 + i * .3;
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2;
    navegacion.circulo(estanque.position.x + Math.cos(a) * 2.25, estanque.position.z + Math.sin(a) * 1.75, .36);
    bloque(estanque, Math.cos(a) * 2.25, .08, Math.sin(a) * 1.75, .55, .16 + (i % 3) * .04, .42, "#f4f9ff").rotation.y = -a;
  }
  const pinguinos = [0, 1].map((k) => {
    const g = grupo(estanque, 0, .05, k ? .57 : -.57);
    g.scale.setScalar(1.15);
    const cuerpo = grupo(g, 0, 0, 0);
    bloque(cuerpo, 0, .32, 0, .36, .5, .3, "#24262e");
    bloque(cuerpo, 0, .3, .13, .26, .38, .08, "#f6f6f2");
    bloque(cuerpo, 0, .66, 0, .28, .22, .26, "#24262e");
    bloque(cuerpo, 0, .64, .16, .14, .08, .12, "#f39a2a");
    bloque(cuerpo, 0, .54, 0, .4, .1, .34, k ? "#239c99" : "#d52d3f");
    bloque(cuerpo, .1, .44, .17, .1, .2, .06, k ? "#239c99" : "#d52d3f");
    for (const lado of [-1, 1]) {
      bloque(cuerpo, lado * .08, .7, .13, .045, .045, .02, "#ffffff");
      bloque(cuerpo, lado * .2, .34, 0, .06, .3, .18, "#1c1d24").rotation.z = lado * .35;
      bloque(cuerpo, lado * .09, .04, .06, .1, .05, .16, "#f39a2a");
    }
    return { g, cuerpo, fase: k * 2.4 };
  });

  // ---- Conejos blancos saltando junto a los pinos ----
  const conejos = [[-15.8, 19.6, 0], [-11.6, 9.4, 2.7]].map(([x, z, fase]) => {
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
  bloque(casita, 0, 1.05, 0, 3, 2.1, 2.4, "#7a4b33");
  for (let i = 0; i < 5; i++) bloque(casita, 0, .2 + i * .42, 1.21, 3.02, .04, .02, "#5f3826");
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
  const andantes: { d: ReturnType<typeof personaje>; caja: T.Object3D; ruta: T.CurvePath<T.Vector3>; periodo: number; fase: number }[] = [];
  function duendeAndante(desde: T.Vector3, hasta: T.Vector3, traje: string, periodo: number, fase: number, paradas: T.Vector3[] = []) {
    const d = personaje(desde.x, desde.z, false, traje);
    d.raiz.scale.setScalar(.72);
    const caja = cajaRegalo(d.cuerpo, 0, 1.12, .42, .5, [rojo, "#345874", verde][andantes.length % 3], oro);
    const ruta = new T.CurvePath<T.Vector3>();
    const puntos = [desde, ...paradas, hasta];
    for (let i = 1; i < puntos.length; i++) ruta.add(new T.LineCurve3(puntos[i - 1], puntos[i]));
    andantes.push({ d, caja, ruta, periodo, fase });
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
  const ANDEN_Z0 = -6, ANDEN_Z1 = 7.5;
  {
    const largo = ANDEN_Z1 - ANDEN_Z0, medio = (ANDEN_Z0 + ANDEN_Z1) / 2;
    for (let z = ANDEN_Z0 - .6; z < ANDEN_Z1 + .6; z += .5) huella(estacion, 0, z + .25, 3.05, .5, "anden");
    for (const x of [-1.2, 1.2]) for (const z of [6.6, 2, -2.6]) huella(estacion, x, z, .3, .3);
    bloque(estacion, 0, .28, medio, 3, .5, largo, "#8a5638");
    for (let z = ANDEN_Z0 + .4; z < ANDEN_Z1; z += .8) bloqueCapa(estacion, 0, .535, z, 3.02, .02, .05, "#6b3f2a");
    bloque(estacion, 1.46, .545, medio, .08, .03, largo, oro);
    bloque(estacion, -1.42, .57, medio, .16, .07, largo, "#f4f9ff");
    for (const z of [ANDEN_Z0 - .3, ANDEN_Z1 + .3]) bloque(estacion, 0, .12, z, 2.6, .24, .6, "#7a4b33");
    // Pilares carmesí con remate dorado y techo a dos aguas nevado
    for (const x of [-1.2, 1.2]) for (const z of [6.6, 2, -2.6]) {
      bloque(estacion, x, 2, z, .22, 2.9, .22, "#8b1e24");
      bloque(estacion, x, 3.42, z, .3, .1, .3, oro);
    }
    for (const x of [-1.2, 1.2]) bloque(estacion, x, 3.52, 2, .2, .18, 10.2, "#5a3a26");
    const techo = grupo(estacion, 0, 0, 2);
    techoDosAguas(techo, 3.9, 10.8, 3.6, 1.35, 6, "#4a2e1b");
    // Rótulo del Expreso Polar colgado del frente del techo
    const lienzoEstacion = document.createElement("canvas");
    lienzoEstacion.width = 512; lienzoEstacion.height = 112;
    const texEstacion = texturaPixel(lienzoEstacion);
    rotular(texEstacion, idioma => {
      const c2 = lienzoEstacion.getContext("2d");
      if (!c2) return;
      c2.fillStyle = "#2b1d12"; c2.fillRect(0, 0, 512, 112);
      c2.strokeStyle = "#e5c17b"; c2.lineWidth = 6; c2.strokeRect(8, 8, 496, 96);
      c2.fillStyle = "#ffe8b0"; c2.textAlign = "center"; c2.textBaseline = "middle";
      c2.font = "700 52px Georgia, serif";
      c2.fillText(translate(idioma, "EXPRESO POLAR"), 256, 58);
    });
    texEstacion.colorSpace = T.SRGBColorSpace;
    const matRotuloEstacion = new T.MeshBasicMaterial({ map: texEstacion });
    extras.push(texEstacion, matRotuloEstacion);
    const rotuloEstacion = new T.Mesh(new T.PlaneGeometry(2.9, .64), matRotuloEstacion);
    extras.push(rotuloEstacion.geometry);
    rotuloEstacion.position.set(1.32, 3.0, 2);
    rotuloEstacion.rotation.y = Math.PI / 2;
    estacion.add(rotuloEstacion);
    for (const z of [3.2, .8]) bloque(estacion, 1.3, 3.36, z, .03, .34, .03, "#2b2a2e");
  }
  // Guirnaldas de luces cálidas: festones bajo los aleros y espirales en los pilares
  const lucesEstacion: T.Mesh[] = [];
  const tonosLuz = ["#ffd36b", "#ff8a5c", "#fff1c2", "#ffb347"];
  for (const x of [-1.9, 1.9]) {
    for (let z = -3.1; z <= 7.1; z += .42) {
      const tramo = ((z + 2.6) / 4.6 % 1 + 1) % 1;
      lucesEstacion.push(bloqueMovil(estacion, x, 3.48 - Math.sin(tramo * Math.PI) * .32, z, .09, .09, .09, tonosLuz[lucesEstacion.length % 4], true));
    }
  }
  for (const x of [-1.2, 1.2]) for (const z of [6.6, 2, -2.6]) {
    for (let k = 0; k < 6; k++) {
      const ang = k * 1.6;
      lucesEstacion.push(bloqueMovil(estacion, x + Math.cos(ang) * .15, .9 + k * .42, z + Math.sin(ang) * .15, .08, .08, .08, tonosLuz[(k + lucesEstacion.length) % 4], true));
    }
  }
  const luzEstacion = luzExterior("#ffc979", 7, 10);
  luzEstacion.position.set(0, 3, 2);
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
    bloque(l, 0, 1.92, 1.72, .36, .32, .22, "#fff2b0", true);
    bloque(l, 0, 1.92, 1.6, .44, .4, .2, negroTren);
    const halo = new T.Mesh(cubo, traslucido("#fff1b8", .35));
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
  function cochePasajeros(padre: T.Object3D, cuerpo: string, franja: string, rayas = false): Coche {
    const v = grupo(padre, 0, 0, 0);
    bloque(v, 0, .5, 0, 1.4, .24, 3.2, negroTren);
    for (const x of [-.76, .76]) for (const z of [-1.05, -.45, .45, 1.05]) rueda(v, x, z, .56, negroTren, franja);
    bloque(v, 0, 1.3, 0, 1.45, 1.38, 3.2, cuerpo);
    if (rayas) for (let z = -1.45; z <= 1.45; z += .58) bloque(v, 0, 1.3, z, 1.47, 1.4, .16, "#d42f3b");
    bloque(v, 0, 2.05, 0, 1.6, .16, 3.4, negroTren);
    bloque(v, 0, 2.17, 0, 1.45, .1, 3.2, "#f4f9ff");
    for (const x of [-.74, .74]) {
      for (const z of [-1.16, -.39, .39, 1.16]) bloque(v, x, 1.45, z, .04, .5, .5, ventanaTren, true);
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
      ...Array.from({ length: 5 }, () => (g: T.Group) => cochePasajeros(g, "#7d1820", oro)),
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
  const vaporExpreso = Array.from({ length: 12 }, () => bloqueMovil(escena, 0, -50, 0, .4, .4, .4, "#f4f6fb"));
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
  {
    const vestido = "#b8202c";
    bloque(sraClaus, 0, .45, 0, .78, .9, .56, vestido);
    bloque(sraClaus, 0, .07, 0, .84, .14, .6, crema);
    bloque(sraClaus, 0, 1.15, 0, .66, .6, .46, vestido);
    bloque(sraClaus, 0, .8, .285, .5, .9, .03, "#f8efdc");
    bloque(sraClaus, 0, 1.28, .24, .5, .1, .03, "#f8efdc");
    bloque(sraClaus, 0, 1.47, 0, .7, .1, .5, crema);
    for (const l of [-1, 1]) bloque(sraClaus, l * .18, -.02, .05, .22, .1, .3, "#2b2a2e");
  }
  const cabezaClaus = grupo(sraClaus, 0, 1.52, 0);
  bloque(cabezaClaus, 0, .3, 0, .56, .56, .5, piel);
  bloque(cabezaClaus, 0, .58, -.02, .62, .14, .56, "#f2f0ec");
  bloque(cabezaClaus, 0, .42, -.22, .6, .4, .14, "#f2f0ec");
  bloque(cabezaClaus, 0, .72, -.12, .3, .22, .3, "#f2f0ec");
  for (const lado of [-1, 1]) {
    bloque(cabezaClaus, lado * .3, .4, -.02, .06, .28, .4, "#f2f0ec");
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
  for (const [x, z, c] of [[-.26, .05, rojo], [.26, -.05, verde]] as const) {
    bloque(bandeja, x, .14, z, .16, .2, .16, c);
    bloque(bandeja, x, .245, z, .12, .02, .12, "#5a3220");
  }
  for (const [x, z] of [[0, .12], [0, -.12]]) {
    bloque(bandeja, x, .07, z, .2, .04, .14, "#b5713c");
    bloque(bandeja, x, .1, z, .08, .02, .06, "#fffaf0");
  }
  const vaporBandeja = [-.26, .26].flatMap((x) => [0, 1].map((k) => {
    const m = new T.Mesh(cubo, matVapor);
    m.userData.x = x; m.userData.fase = k / 2;
    bandeja.add(m);
    return m;
  }));
  function tazaChocolate(padre: T.Object3D, x: number, y: number, z: number) {
    const g = grupo(padre, x, y, z);
    bloque(g, 0, .1, 0, .16, .2, .16, rojo);
    bloque(g, 0, .205, 0, .12, .02, .12, "#5a3220");
    bloque(g, .11, .1, 0, .05, .1, .04, rojo);
    const humo = [0, 1].map((k) => {
      const m = new T.Mesh(cubo, matVapor);
      m.userData.fase = k / 2;
      g.add(m);
      return m;
    });
    g.visible = false;
    return { g, humo };
  }
  const tazaClaus = tazaChocolate(brazosClaus[1], 0, -.56, .1);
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

  // Guerra de bolas de nieve de orilla a orilla del estanque helado (a la izquierda), con su muñeco de nieve
  const traviesos = [personaje(-12.8, 14, false, "#c9323b"), personaje(-7.6, 12.6, false, "#2f7a5a")];
  traviesos.forEach((d) => d.raiz.scale.setScalar(.66));
  traviesos[0].raiz.rotation.y = Math.atan2(-7.6 + 12.8, 12.6 - 14);
  traviesos[1].raiz.rotation.y = Math.atan2(-12.8 + 7.6, 14 - 12.6);
  {
    const m = grupo(fuera, -11.8, 0, 16.5);
    m.rotation.y = .6;
    bloque(m, 0, .45, 0, .9, .9, .9, "#f4f9ff");
    bloque(m, 0, 1.15, 0, .66, .6, .66, "#f4f9ff");
    bloque(m, 0, 1.7, 0, .48, .48, .48, "#f4f9ff");
    bloque(m, 0, 1.7, .3, .08, .08, .26, "#ff8a3c");
    for (const l of [-1, 1]) bloque(m, l * .1, 1.82, .245, .06, .06, .02, "#1d1b1f");
    bloque(m, 0, 1.38, 0, .7, .1, .7, rojo);
    bloque(m, .2, 1.22, .3, .12, .3, .06, rojo);
    bloque(m, 0, 2, 0, .42, .08, .42, "#2b2a2e");
    bloque(m, 0, 2.18, 0, .3, .3, .3, "#2b2a2e");
  }
  navegacion.circulo(-11.8, 16.5, .63);
  for (const [x, z] of [[-13.6, 14.6], [-7, 13.3], [-12.4, 15.6]]) {
    huella(fuera, x, z, .5, .5);
    bloque(fuera, x, .12, z, .5, .24, .5, "#f4f9ff");
  }
  const bolaNieve = bloqueMovil(escena, 0, -10, 0, .2, .2, .2, "#ffffff");
  const desdeBola = new T.Vector3(), hastaBola = new T.Vector3();
  claros.push([-12.4, 15, 2.6]);

  // Cinta transportadora en el lado derecho del taller: juguetes y regalos hacia un saco rojo
  const cinta = grupo(sala, 5.15, 0, 2.3);
  const LARGO_CINTA = 3.2;
  for (const x of [-1.4, 0, 1.4]) for (const z of [-.3, .3]) bloque(cinta, x, .35, z, .12, .7, .12, "#4a4f57");
  bloque(cinta, 0, .76, 0, LARGO_CINTA + .2, .14, .72, "#2b2e33");
  for (const z of [-.39, .39]) bloque(cinta, 0, .86, z, LARGO_CINTA + .3, .14, .06, "#c9a24a");
  const tablillas = Array.from({ length: 12 }, () => bloqueMovil(cinta, 0, .845, 0, .14, .03, .62, "#5a5f68"));
  const engranajes = [-1.35, -.45, .45, 1.35].map((x, i) => {
    const e = grupo(cinta, x, .5, .42);
    const radio = i % 2 ? .22 : .28;
    bloque(e, 0, 0, 0, radio * 1.4, radio * 1.4, .06, i % 2 ? oro : "#9aa0a8");
    for (let d = 0; d < 8; d++) {
      const diente = bloque(e, Math.cos(d * Math.PI / 4) * radio, Math.sin(d * Math.PI / 4) * radio, 0, .1, .1, .06, i % 2 ? oro : "#9aa0a8");
      diente.rotation.z = d * Math.PI / 4;
    }
    bloque(e, 0, 0, .04, .1, .1, .04, "#2b2a2e");
    return { e, sentido: i % 2 ? 1.3 : -1 };
  });
  const saco = grupo(sala, 7.2, 0, 2.3);
  bloque(saco, 0, .45, 0, .85, .9, .8, "#b8202c");
  bloque(saco, 0, .95, 0, .65, .14, .6, "#9b1b24");
  bloque(saco, 0, 1.03, 0, .5, .08, .5, oro);
  bloque(saco, 0, .95, 0, .72, .06, .66, crema);
  volumen(saco);
  function juguetecito(tipo: number) {
    const g = grupo(cinta, 0, .9, 0);
    if (tipo === 0) cajaRegalo(g, 0, 0, 0, .34, rojo, oro);
    else if (tipo === 1) {
      bloque(g, 0, .14, 0, .24, .28, .2, "#9aa0a8");
      bloque(g, 0, .36, 0, .2, .16, .18, "#9aa0a8");
      bloque(g, 0, .38, .1, .12, .04, .02, "#5fd3ff", true);
      bloque(g, 0, .48, 0, .03, .1, .03, "#e2343f");
    } else if (tipo === 2) cajaRegalo(g, 0, 0, 0, .3, verde, "#f4f9ff");
    else {
      bloque(g, 0, .08, 0, .38, .12, .22, "#3a78c2");
      bloque(g, -.04, .2, 0, .18, .12, .2, "#9fd0ff");
      for (const l of [-1, 1]) bloque(g, l * .12, .03, 0, .08, .08, .24, "#2b2a2e");
    }
    return g;
  }
  const cargas = [0, 1, 2, 3].map((tipo) => juguetecito(tipo));

  // Establo de los renos (derecha, detrás del trineo)
  const establo = grupo(fuera, 12.2, 0, -2.5);
  establo.rotation.y = -.13;
  bloque(establo, 0, 1.4, 0, 5.2, 2.8, 3.6, "#7a3b2a");
  for (let i = 0; i < 9; i++) bloque(establo, -2.3 + i * .575, 1.4, 1.81, .04, 2.7, .02, "#5e2c20");
  bloque(establo, 0, 1, 1.83, 1.8, 2, .06, "#5b3826");
  for (const lado of [-1, 1]) bloque(establo, 0, 1, 1.88, 2.62, .14, .04, "#e8dcc4").rotation.z = lado * Math.atan2(2, 1.8);
  bloque(establo, 0, 2.05, 1.88, 1.96, .14, .04, "#e8dcc4");
  for (const lado of [-1, 1]) bloque(establo, lado * .95, 1, 1.88, .14, 2.1, .04, "#e8dcc4");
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
  const manecillaHora = grupo(reloj, 0, 0, .1);
  bloque(manecillaHora, 0, .19, 0, .07, .38, .02, "#2b2a2e");
  const manecillaMinuto = grupo(reloj, 0, 0, .12);
  bloque(manecillaMinuto, 0, .27, 0, .045, .54, .02, "#2b2a2e");
  const segundero = grupo(reloj, 0, 0, .14);
  bloque(segundero, 0, .2, 0, .022, .66, .015, "#c9323b");
  function ponerEnHora() {
    const ahora = ahoraLocal();
    // El segundero avanza a saltos cortos, como el de un reloj mecánico.
    const s = ahora.getSeconds() - 1 + T.MathUtils.smoothstep(ahora.getMilliseconds(), 0, 160);
    const m = ahora.getMinutes() + ahora.getSeconds() / 60;
    segundero.rotation.z = -s / 60 * Math.PI * 2;
    manecillaMinuto.rotation.z = -m / 60 * Math.PI * 2;
    manecillaHora.rotation.z = -(ahora.getHours() % 12 + m / 60) / 12 * Math.PI * 2;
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
  const cacao = "#542d26", jengibre = "#a45c39", glaseado = "#fff0d2", caramelo = "#b62f46";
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
    new T.Vector3(18.65, .05, 6.9), new T.Vector3(18.18, .05, 9.97), new T.Vector3(11.98, .05, 10.13)];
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
  huella(juguetesSanta, 0, .03, 5.57, 3.98);
  const pinoTaller = "#245749", rojoTaller = "#96373d", nogal = "#654033";
  bloque(juguetesSanta, 0, .14, 0, 5.57, .28, 3.98, nogal);
  bloque(juguetesSanta, 0, 1.72, -1.8, 5.36, 2.88, .23, "#85543b", false, "madera");
  for (const x of [-2.55, 2.55]) {
    bloque(juguetesSanta, x, 1.72, -.1, .24, 2.88, 3.63, "#a06b47", false, "madera");
    bloque(juguetesSanta, x, 1.64, 1.86, .22, 3.18, .23, rojoTaller);
  }
  bloque(juguetesSanta, 0, .58, 1.77, 5.12, .62, .24, "#935e42", false, "madera");
  bloque(juguetesSanta, 0, 2.88, 1.77, 5.12, .56, .24, "#a8724d", false, "madera");
  for (const x of [-2.33, -.65, .65, 2.33]) {
    bloque(juguetesSanta, x, 1.77, 1.76, .17, 1.87, .28, nogal);
  }
  bloque(juguetesSanta, 0, 1.2, 1.81, 1.12, 2.34, .24, pinoTaller);
  bloque(juguetesSanta, 0, 1.14, 1.96, .87, 2.13, .08, "#37725a");
  bloque(juguetesSanta, .29, 1.08, 2.015, .095, .095, .04, oro);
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

  for (const [x, z, escala] of [[-16.65, 5.12, .86], [-9.42, 8.35, .71]]) {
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
  const puertaJuguetes = aMundo(juguetesSanta, .14, .23, 2.72);
  const repartoJuguetes = [[-10.48, 10.31], [-8.63, 11.96], [-5.22, 12.31], [-2.89, 13.55], [.6, 12.64], [.6, 9.48]]
    .map(([x, z]) => new T.Vector3(x, .05, z));
  // Las losas del ramal conectan con el camino existente en el porche.
  sendero(puertaJuguetes.x, puertaJuguetes.z, -10.48, 10.31);
  sendero(-10.48, 10.31, -8.63, 11.96);
  const carpinteroExterior = duendeAndante(puertaJuguetes, repartoJuguetes.at(-1)!, "#a66a43", 36, 0, repartoJuguetes.slice(0, -1));
  bloque(carpinteroExterior.cuerpo, 0, 1.23, .3, .46, .5, .055, "#e5c59e");
  bloque(carpinteroExterior.cuerpo, 0, 1.17, .336, .27, .17, .03, nogal);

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
          huella(tramo, lado * (ANCHO / 2 + .14), z, .3, .95);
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
        const brillo = new T.Mesh(cubo, matBrilloFarol);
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

  // Circuito cerrado por los claros de la aldea. Dejar el paso libre al plantar pinos.
  const paradasBlacky = [
    [4.07,14.65], [3.65,16.5], [5.2,18.25], [7.9,17.6], // oso
    [7.55,13.6], [7.65,11.55], [8.83,10.25], [8.85,7.2], [11.7,5.8], // chocolate
    [13.9,4.1], [15.15,1.8], [15.5,-2.5], [14,-6.45], // establo e iglú
    [9,-7.8], [0,-7.4], [-9,-7.5], [-12,-6], // detrás del taller
    [-12,-2], [-15,-.9], [-18.2,3], [-18.1,7.65], // cabañas y estación
    [-15.2,9.4], [-11.6,10.81], [-10.6,11.9], [-9,12.27], [-7.12,11.55], // torre y estanque
    [-6,14.2], [-4.5,16.8], [-2.9,15.4], [-2.3,13], // buzón
    [0,12.3], [2.8,12.25], [4.1,13],
  ].map(([x,z]) => new T.Vector3(x, 0, z));
  // En escritorio sale junto al estanque, fuera del texto de portada.
  // El encuadre estrecho muestra mejor el tramo junto al oso.
  if (!matchMedia(pantallaMovil).matches && host.clientWidth > host.clientHeight) {
    const inicioEstanque = paradasBlacky.findIndex(p => p.x === -6 && p.z === 14.2);
    paradasBlacky.push(...paradasBlacky.splice(0, inicioEstanque));
  }
  const bosqueBlacky = new T.CatmullRomCurve3(paradasBlacky, true);
  for (const punto of bosqueBlacky.getSpacedPoints(Math.ceil(bosqueBlacky.getLength()))) {
    claros.push([punto.x, punto.z, .65]);
  }

  // Pinos nevados agrupados en el borde, con alturas variadas
  claros.push([-15, -4, 3.4], [-9.8, 13.6, 3], [-12.2, 17.2, 1.8], [-11.6, 9.4, 1.8], [-7.2, 18.2, 2.2], [-9.5, 19.7, 1.4],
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
      arboles.push({ matriz, piezas });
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
  baston(-10.3, 15.6, 3.3); baston(-9.4, 14.8, 2.4);

  const rotulo = grupo(fuera, -7.2, 0, 18.2);
  rotulo.rotation.y = .5;
  // Poste de madera con flechas direccionales (sin el cartel de POLO NORTE)
  bloque(rotulo, 0, .1, 0, .7, .2, .6, "#f4f9ff");
  bloque(rotulo, 0, 1.95, 0, .2, 3.9, .2, madera);
  bloque(rotulo, 0, 3.94, 0, .3, .1, .3, nevado);
  const flechasRotulo: [string, number, number][] = [["Taller de Santa", 3.45, -1], ["Expreso Polar", 2.9, -1], ["Establo", 2.35, 1], ["Chocolatería", 1.8, 1]];
  for (const [etiqueta, y, sentido] of flechasRotulo) {
    const flecha = grupo(rotulo, 0, y, .14);
    flecha.scale.x = sentido;
    bloque(flecha, 1.02, 0, 0, 1.9, .4, .08, "#a26a3e");
    const punta = bloque(flecha, 2.0, 0, 0, .29, .29, .08, "#a26a3e");
    punta.rotation.z = Math.PI / 4;
    bloque(flecha, 1.02, .22, 0, 1.94, .06, .12, nevado);
    const lienzoFlecha = document.createElement("canvas");
    lienzoFlecha.width = 512; lienzoFlecha.height = 104;
    const tex = texturaPixel(lienzoFlecha);
    rotular(tex, idioma => {
      const c2 = lienzoFlecha.getContext("2d");
      if (!c2) return;
      const texto = translate(idioma, etiqueta);
      c2.fillStyle = "#a26a3e"; c2.fillRect(0, 0, 512, 104);
      c2.fillStyle = "#fff3d6"; c2.textAlign = "center"; c2.textBaseline = "middle";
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

  // Corona navideña voxel con lazo rojo en el centro del hastial
  const corona = grupo(sala, 0, BASE_TECHO + 1.15, frenteTecho - .05);
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    bloque(corona, Math.cos(a) * .62, Math.sin(a) * .62, 0, .3, .3, .22, i % 3 ? "#245a3f" : "#1d4632").rotation.z = a;
    if (i % 3 === 1) bloque(corona, Math.cos(a) * .66, Math.sin(a) * .66, .14, .09, .09, .06, "#e2343f", true);
  }
  for (const lado of [-1, 1]) {
    bloque(corona, lado * .2, -.64, .16, .3, .18, .08, rojo).rotation.z = lado * .45;
    bloque(corona, lado * .14, -.86, .16, .09, .3, .06, rojo).rotation.z = lado * .25;
  }
  bloque(corona, 0, -.64, .2, .12, .12, .08, "#9b2430");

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
  const cortinas = ([["#2dffa0", 0, 0, 13], ["#2fd9e0", 2.1, -2, 14.2], ["#a68bff", 4.3, -4, 15.6]] as const).map(([color, fase, dz, y]) => {
    const m = new T.ShaderMaterial({
      uniforms: { uTiempo: { value: 0 }, uFase: { value: fase }, uColor: { value: new T.Color(color) } },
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
        uniform float uTiempo; uniform float uFase; uniform vec3 uColor; varying vec2 vUv;
        #include <logdepthbuf_pars_fragment>
        void main() {
          #include <logdepthbuf_fragment>
          float vertical = smoothstep(0., .3, vUv.y) * (1. - smoothstep(.45, 1., vUv.y));
          float rayos = .55 + .45 * sin(vUv.x * 90. + sin(vUv.x * 13. + uTiempo * .6 + uFase) * 3.);
          float bordes = smoothstep(0., .12, vUv.x) * (1. - smoothstep(.88, 1., vUv.x));
          float pulso = .75 + .25 * sin(uTiempo * .5 + uFase + vUv.x * 6.);
          vec3 c = mix(uColor, vec3(.85, 1., .95), (1. - vUv.y) * .25);
          gl_FragColor = vec4(c, vertical * rayos * bordes * pulso * .55);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    });
    extras.push(m);
    const cortina = new T.Mesh(geoAurora, m);
    cortina.position.set(-4, y, -28 + dz);
    cieloNocturno.add(cortina);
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
  function juguete(padre: T.Object3D, x: number, y: number, z: number, tipo: number) {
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
    const x = lado * 7.45;
    for (const yNivel of [1.7, 2.55, 3.4]) {
      bloque(sala, x, yNivel, 5.1, .5, .07, 3.4, "#93583c");
      bloque(sala, x - lado * .23, yNivel - .1, 5.1, .05, .12, 3.4, "#6b3f2a");
    }
    for (const z of [3.42, 6.78]) bloque(sala, x, 2.55, z, .5, 1.85, .08, "#6b3f2a");
    let t = lado > 0 ? 3 : 0;
    for (const yNivel of [1.735, 2.585, 3.435]) {
      for (let k = 0; k < 4; k++) juguete(sala, x, yNivel, 3.9 + k * .78, t++);
    }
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
        [crema, "#b86960", "#85a8a0", "#d5ad79"][col]);
      sobre.rotation.z = (col % 2 ? 1 : -1) * .09;
      bloque(clasificador, x + .4, y - .08, .238, .08, .08, .025, rojo).rotation.z = Math.PI / 4;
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

  function animarMundo(a: number) {
    animarChocolateria(a);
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
    fugaz.visible = a > 0 && vida >= 0 && vida < duracionFugaz;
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
        tren.halo.scale.setScalar(.7 + Math.sin(a * 3) * .05);
      }
      const fuerza = detenido ? 1 : .55;
      vaporExpreso.forEach((p, i) => {
        const k = (a * (detenido ? .55 : .9) + i / vaporExpreso.length) % 1;
        p.visible = tren.grupo.visible;
        p.position.copy(chimeneaTren).addScaledVector(dirVia, -k * (detenido ? .4 : 2.2));
        p.position.y += k * (detenido ? 3 : 1.6);
        p.position.x += Math.sin(i * 2.3 + a) * .25 * k;
        p.scale.setScalar(Math.max(.001, (.35 + k * .9) * (1 - k) * fuerza));
      });
    }
    lucesEstacion.forEach((l, i) => l.scale.setScalar(.115 * (.9 + .15 * Math.sin(a * 2.4 + i * 1.3))));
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

    // Pingüinos: caminan y se lanzan de panza sobre el hielo
    pinguinos.forEach(({ g, cuerpo, fase }, i) => {
      const u = a * .55 + fase, v = Math.cos(u);
      rutasPinguinos[i].getPoint((Math.sin(u) + 1) / 2, puntoPinguino);
      g.position.x = puntoPinguino.x - estanque.position.x;
      g.position.z = puntoPinguino.z - estanque.position.z;
      g.rotation.y = Math.tanh(v * 3) * 1.05;
      const desliz = suavizar(Math.abs(v), .45, 1);
      cuerpo.rotation.x = desliz * .48;
      cuerpo.position.y = desliz * .1;
      cuerpo.rotation.z = Math.sin(a * 8 + fase) * .08 * (1 - desliz);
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
    vaporBandeja.forEach((m) => {
      const p = (a * .5 + (m.userData.fase as number)) % 1;
      m.position.set((m.userData.x as number) + Math.sin(p * 7) * .04, .3 + p * .6, 0);
      m.scale.setScalar(Math.max(.001, (.04 + p * .1) * Math.sin(p * Math.PI)));
    });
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
    // Bolas de nieve: los dos elfos se las lanzan por turnos
    {
      const ciclo = 2.6, vuelta = Math.floor(a / ciclo), f = (a % ciclo) / ciclo;
      const lanza = traviesos[vuelta % 2], recibe = traviesos[(vuelta + 1) % 2];
      const vuelo = T.MathUtils.clamp((f - .25) / .45, 0, 1);
      traviesos.forEach((d) => { d.brazos[1].rotation.x = -.2; d.raiz.position.y = .05; });
      lanza.brazos[1].rotation.x = f < .25 ? -f / .25 * 2.6 : -2.6 + vuelo * 2.2;
      recibe.raiz.position.y = .05 + (vuelo > .85 ? Math.sin((vuelo - .85) / .15 * Math.PI) * .15 : 0);
      lanza.mano.getWorldPosition(desdeBola);
      recibe.cabeza.getWorldPosition(hastaBola);
      bolaNieve.visible = a > 0 && vuelo > 0 && vuelo < 1;
      bolaNieve.position.lerpVectors(desdeBola, hastaBola, vuelo);
      bolaNieve.position.y += Math.sin(vuelo * Math.PI) * 1.3 - vuelo * .25;
    }
    // Cinta transportadora: tablillas y engranajes giran; los juguetes avanzan y caen en el saco
    tablillas.forEach((t, i) => { t.position.x = -LARGO_CINTA / 2 + ((i / tablillas.length + a * .12) % 1) * LARGO_CINTA; });
    engranajes.forEach(({ e, sentido }) => { e.rotation.z = a * 1.6 * sentido; });
    cargas.forEach((c, i) => {
      const p = (a * .12 + i / cargas.length) % 1;
      const caida = T.MathUtils.clamp((p - .86) / .14, 0, 1);
      c.position.set(-LARGO_CINTA / 2 + Math.min(p, .86) / .86 * (LARGO_CINTA - .1) + caida * .5, .9 + caida * .25 - caida * caida * .55, 0);
      c.rotation.y = caida * 2;
      c.scale.setScalar(Math.max(.001, p < .05 ? p / .05 : 1 - caida));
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
    andantes.forEach(({ d, caja, ruta, periodo, fase }) => {
      const u = ((a + fase) % periodo) / periodo;
      const ida = u < .5;
      const avance = ida ? T.MathUtils.smoothstep(u, .05, .45) : 1 - T.MathUtils.smoothstep(u, .55, .95);
      const caminando = a > 0 && (ida ? u > .05 && u < .45 : u > .55 && u < .95);
      ruta.getPoint(avance, d.raiz.position);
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
  const cameraTarget=new T.Vector3(), cameraPosition=new T.Vector3();
  const santa = personaje(2.55, 10.2, true);
  santa.raiz.scale.setScalar(1.14);
  const gafas = grupo(santa.cabeza,0,.42,.364);
  for(const lado of [-1,1]){
    for(const y of [-.085,.085]) bloque(gafas,lado*.17,y,0,.255,.026,.035,oro);
    for(const dx of [-.12,.12]) bloque(gafas,lado*.17+dx,0,0,.025,.17,.035,oro);
  }
  bloque(gafas,0,.018,0,.1,.025,.035,oro);
  const asiento = grupo(sala,-2.45,0,-1.55);
  bloque(asiento,0,.49,0,1.52,.75,1.18,"#793c37");
  bloque(asiento,0,1.22,-.47,1.56,1.55,.28,"#934b42");
  for(const lado of [-1,1]) bloque(asiento,lado*.71,.95,0,.24,.45,1.12,madera);
  const cartaAbierta = grupo(santa.cuerpo,0,1.3,.61);
  cartaAbierta.rotation.x=-.14;
  bloque(cartaAbierta,0,0,0,1.04,.70,.035,"#ffebc5");
  for(let i=0;i<4;i++) bloque(cartaAbierta,-.11,.17-i*.087,.024,i===3?.36:.60,.018,.014,"#ab886a");
  bloque(cartaAbierta,.34,.19,.025,.13,.15,.025,rojo);
  const brillo = grupo(cartaAbierta,.39,.24,.05);
  bloque(brillo,0,0,0,.18,.035,.035,oro,true);
  bloque(brillo,0,0,0,.035,.18,.035,oro,true);
  const ayudante = personaje(2.84, -2.66, false, "#397d76");
  ayudante.raiz.scale.setScalar(.75);
  ayudante.raiz.rotation.y = -.42;
  const carpintero = personaje(-.85,-3.47,false,"#3a7774");
  const banco = escritorio(-.85,-2.6,1.55,.95,.75);
  bloque(banco,.16,1.12,0,.58,.21,.32,"#cf9154");
  for(const lado of [-1,1]) bloque(banco,.16+lado*.20,1.06,.18,.14,.14,.1,"#584135");
  const martillo = grupo(carpintero.mano,0,-.08,.03);
  bloque(martillo,0,0,.14,.07,.07,.38,madera);
  bloque(martillo,0,0,.34,.24,.17,.15,"#687472");
  const virutas = Array.from({length:4},(_,i)=>bloqueMovil(banco,.16,1.12,0,.045,.035,.07,i%2?oro:crema));
  const envolvedor = personaje(4.25,-.79,false,"#aa4650");
  const paquete = bloque(sala,4.25,1.02,.06,.68,.51,.58,"#477765");
  bloque(paquete,0,0,.51,.16,1.01,.06,oro);
  bloque(paquete,0,.51,0,.16,.06,1,oro);
  const inspector = personaje(-5.9,1.3,false,"#8e5751");
  const lapiz = grupo(inspector.mano, -.11, 0, .015);
  lapiz.rotation.z = -.88;
  bloque(lapiz, 0, .035, 0, .045, .36, .045, oro);
  bloque(lapiz, 0, -.16, 0, .027, .04, .028, "#49362d");
  const lista = grupo(inspector.cuerpo,0,1.28,.48);
  lista.rotation.x=-.18;
  bloque(lista,0,-.22,0,.61,.94,.04,crema);
  for(let i=0;i<6;i++) bloque(lista,0,.11-i*.11,.024,.42,.025,.015,"#9f7952");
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
  Object.assign(luz.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 130 });
  luz.shadow.camera.updateProjectionMatrix();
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

  // ---- Amanecer, día, atardecer o noche según el reloj del visitante ----
  const boveda = bovedaPolar();
  escena.add(boveda.malla);
  extras.push(boveda.malla.geometry, boveda.malla.material);
  const vidrioApagado = new T.Color("#5c7196"), blanco = new T.Color(0xffffff), tinte = new T.Color();
  let franja: Franja | undefined;
  let nocheBlacky = false;
  function ambientar() {
    encenderTorre();
    const hora = horaAldea();
    nocheBlacky = duermeBlacky(hora);
    const actual = franjaDeHora(hora);
    if (actual === franja) return;
    franja = actual;
    const ambiente = ambientes[franja];
    fondo.set(ambiente.horizonte);
    niebla.color.set(ambiente.horizonte);
    boveda.pintar(ambiente);
    cieloNocturno.visible = franja === "noche";
    luzCielo.color.set(ambiente.cielo);
    luzCielo.groundColor.set(ambiente.suelo);
    luzCielo.intensity = ambiente.difusa;
    luz.color.set(ambiente.sol);
    luz.intensity = ambiente.intensidad;
    luz.position.set(...ambiente.posicion);
    luz.shadow.needsUpdate = true;
    luzVentana.intensity = ambiente.contraluz;
    matSuelo.emissive.set(ambiente.brilloNieve);
    nivelFaroles = ambiente.faroles;
    lucesExteriores.forEach(({ luz: l, base }) => { l.intensity = base * nivelFaroles; });
    tinte.copy(vidrioApagado).lerp(blanco, nivelFaroles);
    vidrios.forEach(({ material, encendido }) => material.color.copy(encendido).multiply(tinte));
    matLuz.opacity = nivelFaroles;
    matBrilloFarol.opacity = .28 * nivelFaroles;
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
    new T.Vector3(2.55,3.1,10.2),new T.Vector3(-4.85,2.6,-3.49),new T.Vector3(5.35,1.3,.9),
    new T.Vector3(-13.5,4.4,12.5)];
  // Dirección hacia la que mira la esfera del reloj (la torre gira hacia la cámara inicial).
  const frenteTorre = new T.Vector3(Math.sin(Math.atan2(20.5,23.5)),0,Math.cos(Math.atan2(20.5,23.5)));
  mensajero.raiz.userData.point = 1;
  arbol.userData.point = 2;
  santa.raiz.userData.point = 3;
  chimenea.userData.point = 4;
  // Huellas en el suelo. Escaleras, alfombras y andadores se pueden pisar.
  for (const obj of [chimenea, caseta, buzon, caldero]) volumen(obj);
  huella(casita, 0, 0, 3.02, 2.49);
  huella(establo, 0, .03, 5.21, 3.74);
  huella(fabrica, 0, .04, 5.4, 4.1);
  huella(torre, 0, 0, 2.3, 2.3);
  huella(iglu, 0, 1.99, 1.06, .75);
  navegacion.circulo(iglu.position.x, iglu.position.z, 1.96);
  navegacion.circulo(oso.position.x, oso.position.z, .84);
  huella(arbol, 0, 0, 2.92, 2.92);
  navegacion.circulo(poste.position.x, poste.position.z, .39);
  huella(rotulo, 0, 0, .7, .6);
  huella(rotulo, 1.03, .14, 2.14, .11, "rotulo-alto");
  for (const x of [-1.05, 3.45]) navegacion.circulo(x, 10.75, .16);
  huella(cinta, .15, 0, 4.1, 1.07);
  huella(sala, 4.25, .06, .72, .63);
  huella(asiento, 0, 0, 1.67, 1.24, "sillon");

  const blacky = grupo(fuera, 0, .02, 0);
  const perro = grupo(blacky, 0, 0, 0);
  perro.userData.toque = "blacky";
  // Bordes suaves sobre la misma cuadrícula voxel, con reflejos fríos en el pelo negro.
  const formaBlacky = new RoundedBoxGeometry(1, 1, 1, 1, .32);
  extras.push(formaBlacky);
  function rasgo(...args: Parameters<typeof bloque>) {
    const pieza = bloque(...args);
    pieza.geometry = formaBlacky;
    return pieza;
  }
  const {patas, torso, cuelloBlacky, cabeza, ojos, brilloOjos, barbilla, lengua, orejas, cola, punta} = crearBlacky(perro, extras);
  rasgo(cuelloBlacky, 0, .23, .135, .58, .165, .54, "#ce2033").rotation.x = .42;
  rasgo(cuelloBlacky, 0, .24, .139, .59, .038, .55, crema).rotation.x = .42;
  rasgo(torso, .19, .04, .695, .17, .4, .095, "#ce2033").rotation.z = .24;
  rasgo(torso, .23, -.107, .7, .176, .045, .1, crema).rotation.z = .24;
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
  let nocheAnterior = false;
  function pasearBlacky(dt: number, quieto: boolean) {
    if (quieto) tiempoBlacky = distanciaBlacky = cicloBlacky = 0;
    // Al entrar de madrugada ya está dormido. Si cambia la hora con la página
    // abierta, se tumba donde esté y se levanta al amanecer sin saltar de posición.
    if (nocheBlacky && (!nocheAnterior || quieto)) {
      const fase = tiempoBlacky % 46;
      tiempoBlacky = !tiempoBlacky ? 12 : fase >= 6 && fase <= 15 ? Math.min(fase, 12) : 6;
    } else if (!nocheBlacky && nocheAnterior && !quieto) {
      tiempoBlacky = 15;
    }
    nocheAnterior = nocheBlacky;
    tiempoBlacky += dt;
    const t = tiempoBlacky;
    const segundo = nocheBlacky ? Math.min(t, 12) : t % 46;
    const tramo = (a: number, b: number, c: number, d: number) =>
      T.MathUtils.smoothstep(segundo, a, b) - T.MathUtils.smoothstep(segundo, c, d);
    const pausa = tramo(1, 2, 18, 19);
    const cavar = tramo(2, 2.65, 5.25, 6);
    const palada = t*2.25;
    escarbarNieve(palada, cavar);
    const reposo = tramo(6, 7, 17, 18);
    const dormir = tramo(9, 10.5, 15, 16.5);
    const sentado = reposo - dormir;
    const correr = tramo(20, 21.2, 24, 25.2);
    const marcha = 1 - pausa;
    const recorrido = dt * marcha * (.83 + 1.65*correr);
    distanciaBlacky += recorrido;
    const caminata = marcha * pasoBlacky.marcha;
    cicloBlacky += recorrido * pasoBlacky.marcha / (.55 + .44*correr);
    const avance = (distanciaBlacky % largoRutaBlacky) / largoRutaBlacky;
    rutaBlacky.getPoint(avance, blacky.position);
    const { x, z } = blacky.position;
    const sobrePiedras = 1 - T.MathUtils.smoothstep(Math.abs(x - 1.2), .85, 1.25);
    blacky.position.y = .015 + (z < 13.4 ? .12 * sobrePiedras : 0);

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
    const respiracion = .012*Math.sin(t*2.3);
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
  }

  // El taller oculta parte del circuito. Un clic sobre su pared debe pasar de largo.
  const volumenTaller = new T.Box3(new T.Vector3(-8, -.18, -5), new T.Vector3(8, 6.2, 10.5));
  const cruceTaller = new T.Vector3();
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
    const impacto = ray.intersectObjects(objetivos, true)[0];
    let object: T.Object3D | null = impacto?.object ?? null;
    // Elementos de la aldea que responden al clic: torre del reloj, trineo con renos y caseta de chocolate.
    for (let o: T.Object3D | null = object; o; o = o.parent) {
      const tipo = o.userData.toque as string | undefined;
      if (!tipo) continue;
      if (tipo === "blacky" && ray.ray.intersectBox(volumenTaller, cruceTaller)
        && cruceTaller.distanceTo(ray.ray.origin) < impacto.distance) return clearHover();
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
  function rutaComprobada(puntos: T.Vector3[], radio: number, zona?: string) {
    const ruta = new T.CurvePath<T.Vector3>();
    const seguros = navegacion.rutaSegura(puntos, radio, zona);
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
  const rutaBlacky = rutaComprobada([...paradasBlacky, paradasBlacky[0]], .67, "rotulo-alto");
  const largoRutaBlacky = rutaBlacky.getLength() || 1;
  rutaBlacky.getTangent(0, direccionBlacky);
  perro.rotation.y = Math.atan2(direccionBlacky.x, direccionBlacky.z);
  rutaCacao = rutaComprobada(paradasCacao, .45);
  largoRutaCacao = rutaCacao.getLength();
  for (const turno of andantes) {
    const lineas = turno.ruta.curves as T.LineCurve3[];
    turno.ruta = rutaComprobada([lineas[0].v1, ...lineas.map(linea => linea.v2)], .44);
  }
  const rutasPinguinos = pinguinos.map(({ g }) => rutaComprobada(
    [-1.15, 1.15].map(x => aMundo(estanque, x, g.position.y, g.position.z)), .245, "hielo",
  ));
  const puntoPinguino = new T.Vector3();
  const destinoPorche = new T.Vector3(1.32, .05, 10.7);
  const rutaMensajero = rutaComprobada([
    new T.Vector3(inicioMensajeroX, .05, 22.7), new T.Vector3(1.2, .05, 13.4), destinoPorche,
  ], .56);
  rutaMensajero.getPoint(1, destinoPorche);
  const puntoMensajero = new T.Vector3();
  const rutaClaus = rutaComprobada([
    aMundo(sraClaus, 0, 0, 0),
    new T.Vector3(7.5, -.18, 11.35),
    new T.Vector3(4.24, -.18, 11.55),
  ], .49);
  const duracionRutaClaus = Math.max(1, rutaClaus.getLength() / 1.3);
  const puntoClaus = new T.Vector3();
  let progresoClaus = 0;
  let faseClaus: "puesto" | "ida" | "visita" | "vuelta" = "puesto";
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
      if (obj !== santa.raiz) agente.holgura = .6;
    }
    return { obj, mundo, cuerpo, piernas, agente, anteriorXZ: new T.Vector2(), marcha: 0 };
  }
  const pasoMensajero = registrarMovil(mensajero.raiz, .56, 3, 8, undefined, mensajero.piernas);
  const pasoBlacky = registrarMovil(blacky, .67, 2, 2.8, "rotulo-alto", undefined, perro);
  const movilSanta = registrarMovil(santa.raiz, .64, 1, 7);
  const pasoClaus = registrarMovil(sraClaus, .49, 1, 1.7);
  const moviles = [
    pasoMensajero, pasoBlacky, movilSanta,
    pasoClaus,
    registrarMovil(chocolatero.raiz, .45, 0, 1.7, undefined, chocolatero.piernas),
    ...andantes.map(({ d }) => registrarMovil(d.raiz, .44, 0, 1.65, undefined, d.piernas)),
    ...pinguinos.map(({ g }) => registrarMovil(g, .245, 0, 1.15, "hielo")),
    ...conejos.map(({ g }) => registrarMovil(g, .24, 0, 1.1)),
    ...zorros.map(({ g }) => registrarMovil(g, .43, 0, 1.45)),
    ...guardias.map(({ g }, i) => registrarMovil(g, .64 * g.scale.x, 1, 0, i ? "anden" : undefined)),
    ...[jefeEstacion, ...traviesos, ayudante, carpintero, envolvedor, inspector]
      .map(({ raiz }) => registrarMovil(raiz, .44, 1, 0)),
  ];
  let navegacionIniciada = false;
  let colocacionReducida = "";
  function resolverMoviles(dt: number, poseReducida: string) {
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
        if (presentar) agente.orientacion.rumbo = agente.orientacion.reposo;
      }
    }
    navegacion.resolver(dt, presentar);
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
  agruparBloques();
  const SALIDA = .22, CAMBIO = .68;
  let mensajeroMostrado: string | undefined;
  let inicioCambio = -1;
  const anclaSelector = new T.Vector3();
  let lecturaSaludada=0;
  let inicioCaminata=0;
  let ultimaLectura=0, inicioLectura=0;
  const duracion = 7.9;
  const posa = { pos: new T.Vector3(), ry: 0, cy: 0, hx: 0, bx: [0, 0], bz: [0, 0], px: [0, 0] };
  let hayPose = false;
  let inicioRetorno = -1;
  // Sonidos sincronizados con la animación: la página decide si suenan (botón global de Sonido).
  const sonar = (tipo: "paso-nieve" | "paso-madera" | "cascabel-mensajero" | "fogata-on" | "fogata-off") =>
    window.dispatchEvent(new CustomEvent("sonido-aldea", { detail: tipo }));
  let zancadas = 0, pisadaMensajero = 0, pisadaSanta = -1, fogataEncendida = false;

  // Usar resolución CSS al arrancar. Ajustar solo el lienzo 3D tras medir
  // fotogramas continuos, sin cambiar el tamaño ni la nitidez del formulario.
  let inicioMesa = 0;
  let tiempoSimulacion = 0, tiempoEntrega = 0;
  let escala = 1, anterior = 0, muestras = 0, acumulado = 0, ultimoAjuste = 0;
  function ajustarCalidad(ahora: number) {
    const delta = ahora - anterior;
    const primera = !anterior;
    anterior = ahora;
    if (preferencia.matches || !visible || document.hidden || primera || (inicioMesa && ahora - inicioMesa > 1800) || delta <= 0 ||
        delta > 1000 || ahora - ultimoAjuste < 1200) return;
    acumulado += delta;
    muestras++;
    if (muestras < 15 || (muestras < 120 && acumulado / muestras <= 36)) return;
    const media = acumulado / muestras;
    muestras = acumulado = 0;
    const siguiente = media > 36 ? Math.max(1, escala - .25)
      : media < 18 ? Math.min(2, Math.max(1, window.devicePixelRatio || 1), escala + .1) : escala;
    if (siguiente !== escala) {
      ultimoAjuste = ahora;
      escala = siguiente;
      ajustarRenderVoxel(renderer, host, escala);
    }
  }

  function dibujar(ahora: number) {
    frame = 0;
    const view = game?.dataset.view;
    const messenger = game?.dataset.sello;
    // Paso 2: el globo terráqueo ocupa el lugar del mensajero.
    const enOrigen = game?.dataset.origen === "true";
    mensajero.raiz.visible = !enOrigen;
    if (view !== "mesa") inicioMesa = 0;
    else if (!inicioMesa) inicioMesa = ahora;
    // Dejar tiempo al formulario tras el acercamiento. Los cambios de personaje,
    // el plegado y la entrega siempre se dibujan en el primer frame disponible.
    if (inicioMesa && ahora - inicioMesa > 1800 && !preferencia.matches && !movil.matches &&
        !game?.dataset.plegando && !enViaje && inicioCambio < 0 &&
        messenger === mensajeroMostrado && ahora - anterior < 31) {
      programar();
      return;
    }
    // Mantener la misma suavidad de cámara independientemente de los FPS.
    const delta = anterior ? Math.max(0, (ahora - anterior) / 1000) : 1 / 60;
    const dt = Math.min(delta, 0.05);
    const pasos60 = dt * 60;
    ajustarCalidad(ahora);
    const alternar = preferencia.matches;
    if (!alternar) tiempoSimulacion += dt;
    const ambiente = alternar ? 0 : tiempoSimulacion;
    const animarBlacky = !alternar && (enInicio() || enViaje) && !torreEnfocada() && !aro.visible;
    pasearBlacky(animarBlacky ? dt : 0, alternar);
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
      mensajeroEnPorche ||= Math.hypot(pasoMensajero.agente.x - destinoPorche.x, pasoMensajero.agente.z - destinoPorche.z) < .22;
      tiempoEntrega = Math.min(tiempoEntrega + dt, mensajeroEnPorche ? duracion : 3.78);
    }
    const segundos = tiempoEntrega;
    const t = entregada || (alternar && enViaje) ? duracion : enViaje ? segundos : 0;
    const lectura=Number(game?.dataset.lectura ?? 0);
    if(lectura && !ultimaLectura) inicioCaminata=ambiente;
    const reloj=alternar?6:ambiente-inicioCaminata;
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

    const camino=lectura?suavizar(reloj,0,3.8):0;
    const asientoFinal=lectura?suavizar(reloj,3.8,4.5):0;
    const ajustarGafas=lectura?suavizar(reloj,4.45,5.15):0;
    const abrir=lectura?suavizar(reloj,5.05,5.55):0;
    const pisadaSillon=Math.sin(camino*16*Math.PI)*Math.sin(camino*Math.PI);
    // Pasos de Santa sobre la madera, al ritmo de sus piernas, camino del sillón.
    const pasoSanta=lectura?Math.floor(camino*16):-1;
    if(pasoSanta!==pisadaSanta){
      if(pasoSanta>0 && camino<.98 && !alternar) sonar("paso-madera");
      pisadaSanta=pasoSanta;
    }
    // Fogata: suena mientras Santa está sentado en el sillón frente a la chimenea.
    const sentado=lectura>0 && asientoFinal>.9;
    if(sentado!==fogataEncendida){fogataEncendida=sentado;sonar(sentado?"fogata-on":"fogata-off");}
    santa.raiz.position.set(
      2.55 - 5 * T.MathUtils.smoothstep(camino, .29, .84),
      .05 + .09 * Math.abs(pisadaSillon) - .09 * asientoFinal,
      10.2 - 9.1 * Math.min(1, camino / .72) - 2.56 * T.MathUtils.smoothstep(camino, .78, 1),
    );
    if(lectura){
      santa.raiz.rotation.y=-2.73*suavizar(reloj,0,.4)*(1-suavizar(reloj,3.05,3.85));
      santa.brazos.forEach((brazo,i)=>{brazo.rotation.x=pisadaSillon*(i?-.5:.5)
        -(i?2.3:0)*Math.sin(ajustarGafas*Math.PI);});
    }
    if(!lectura) lecturaSaludada=0;
    if(ajustarGafas===1 && lecturaSaludada!==lectura){
      if(view==="sentando") window.dispatchEvent(new Event("santa-en-sillon"));
      lecturaSaludada=lectura;
      window.dispatchEvent(new Event("postal-polar-abierta"));
    }
    gafas.visible=ajustarGafas>0;
    gafas.position.y=.32+.1*ajustarGafas;
    cartaAbierta.visible=lectura?abrir>0:((enViaje || view==="buzon") && entrega>=1);
    cartaAbierta.scale.x=lectura?.15+.85*abrir:1;
    brillo.visible=cartaAbierta.visible;
    brillo.scale.setScalar(lectura && gesto<2 ? .8+Math.sin(gesto*9)*.65 : .45);
    santa.piernas.forEach((pierna,i)=>{pierna.rotation.x=-1.2*asientoFinal+pisadaSillon*(i?.65:-.65);});
    if(cartaAbierta.visible){
      santa.raiz.rotation.y=0;
      santa.brazos.forEach((brazo,i)=>{
        brazo.rotation.x=-1.25;
        brazo.rotation.z=i===0?.18:-.18;
      });
      const consejo=!lectura && !!game?.dataset.consejo;
      const risa=consejo?9:lectura?Math.min(gesto,Math.max(0,reloj-5.1)):t-4.24;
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
    const posado=cartaAbierta.visible || lectura>0;
    if(posado){
      posa.pos.copy(santa.raiz.position); posa.ry=santa.raiz.rotation.y; posa.cy=santa.cuerpo.position.y;
      posa.hx=santa.cabeza.rotation.x;
      santa.brazos.forEach((b,i)=>{posa.bx[i]=b.rotation.x;posa.bz[i]=b.rotation.z;});
      santa.piernas.forEach((p,i)=>{posa.px[i]=p.rotation.x;});
      hayPose=true; inicioRetorno=-1;
    }else{
      if(hayPose){hayPose=false;inicioRetorno=ambiente;}
      if(!enViaje && !entregada){
        // Saludo ocasional con la mano mientras descansa.
        const ciclo=ambiente%9, saludo=ciclo>6.4?Math.sin((ciclo-6.4)/2.6*Math.PI):0;
        santa.brazos[1].rotation.x=-.14-saludo*1.55;
        santa.brazos[1].rotation.z=.15+saludo*.51+Math.sin(ambiente*9)*.18*saludo;
        santa.cabeza.rotation.y+=saludo*.15;
      }
      if(inicioRetorno>=0){
        const r=alternar?1:suavizar(ambiente-inicioRetorno,0,1.8);
        const L=T.MathUtils.lerp;
        santa.raiz.position.lerpVectors(posa.pos,santa.raiz.position.clone(),r);
        santa.raiz.rotation.y=L(posa.ry,santa.raiz.rotation.y,r);
        santa.cuerpo.position.y=L(posa.cy,santa.cuerpo.position.y,r);
        santa.cabeza.rotation.x=L(posa.hx,santa.cabeza.rotation.x,r);
        santa.brazos.forEach((b,i)=>{b.rotation.x=L(posa.bx[i],b.rotation.x,r);b.rotation.z=L(posa.bz[i],b.rotation.z,r);});
        santa.piernas.forEach((p,i)=>{p.rotation.x=L(posa.px[i],p.rotation.x,r)+Math.sin(r*Math.PI*6)*(i?.4:-.4)*Math.sin(r*Math.PI);});
        // El regreso al frente es silencioso: ocurre al cerrar la postal, con la cámara ya alejada,
        // y unas pisadas sin nadie caminando a la vista sonaban como un fallo.
        if(r>=1) inicioRetorno=-1;
      }
    }
    // El tramo frente al puesto y el porche se recorre en ambos sentidos.
    {
      const cambiarClaus = (fase: typeof faseClaus) => {
        faseClaus = fase;
        cambioClaus = ambiente;
      };
      const santaLibre = !enViaje && !lectura && !entregada;
      if (alternar) {
        progresoClaus = 0;
        cambiarClaus("puesto");
      } else if (faseClaus === "puesto" && santaLibre && ambiente - cambioClaus >= (primeraVisitaClaus ? 6 : 11)) {
        primeraVisitaClaus = false;
        cambiarClaus("ida");
      } else if (faseClaus === "visita" && (!santaLibre || ambiente - cambioClaus >= 3.2)) {
        cambiarClaus("vuelta");
      }

      rutaClaus.getPoint(progresoClaus, puntoClaus);
      const alcanzado = Math.hypot(pasoClaus.agente.x - puntoClaus.x, pasoClaus.agente.z - puntoClaus.z);
      if (alcanzado < .34 && (faseClaus === "ida" || faseClaus === "vuelta")) {
        const sentido = faseClaus === "ida" ? 1 : -1;
        progresoClaus = T.MathUtils.clamp(progresoClaus + sentido * dt / duracionRutaClaus, 0, 1);
        if (alcanzado < .11 && progresoClaus === (sentido > 0 ? 1 : 0)) {
          cambiarClaus(sentido > 0 ? "visita" : "puesto");
        }
        rutaClaus.getPoint(progresoClaus, puntoClaus);
      }
      sraClaus.position.set(puntoClaus.x, .018 * pasoClaus.marcha * Math.abs(Math.sin(ambiente * 8)), puntoClaus.z);
      sraClaus.rotation.z = pasoClaus.marcha * Math.sin(ambiente * 8) * .023;

      const ciclo = (ambiente - cambioClaus) % 9;
      const enPuesto = faseClaus === "puesto";
      const viajando = faseClaus === "ida" || faseClaus === "vuelta";
      const servir = enPuesto ? suavizar(ciclo, .6, 1.4) * (1 - suavizar(ciclo, 3.6, 4.3)) : 0;
      const saludo = viajando ? 0 : suavizar(ciclo, .35, .85) * (1 - suavizar(ciclo, 2.1, 2.8));
      const [bIzq, bDer] = brazosClaus;
      bIzq.rotation.x = (enPuesto ? -1.22 : -.42) - saludo * .9;
      bIzq.rotation.z = saludo * (.52 + .14 * Math.sin(ambiente * 10));
      bDer.rotation.x = -1.22 - servir * .31;
      cabezaClaus.rotation.set(-.12 * servir, Math.sin(ambiente * .7) * .16, saludo * .08);
      bandeja.visible = enPuesto;
      bandeja.position.y = 1.2 + .018 * Math.sin(ambiente * 1.6);
      tazaClaus.g.visible = !enPuesto || (ciclo > 1.35 && ciclo < 4);
      tazaClaus.g.rotation.x = -bDer.rotation.x;
      tazaClaus.humo.forEach((m, i) => {
        const q = (ambiente * .65 + i / tazaClaus.humo.length) % 1;
        m.position.set(Math.sin(q * 7) * .04, .25 + q * .5, 0);
        m.scale.setScalar(Math.max(.001, (.04 + q * .08) * Math.sin(q * Math.PI)));
      });
    }
    sobre.visible=!plegando && !cartaAbierta.visible;
    const golpe=ambiente*3.1;
    carpintero.brazos[1].rotation.x=-1.25-.72*Math.cos(golpe);
    carpintero.cabeza.rotation.x=.18+.1*Math.sin(golpe);
    virutas.forEach((v,i)=>{
      const fase=(golpe/(2*Math.PI)+.5+i*.04)%1;
      v.position.set(.16+(i-1.5)*fase*.32,1.24+Math.sin(fase*Math.PI)*.34,fase*.25);
      v.visible=fase<.65;
    });
    envolvedor.brazos.forEach((brazo,i)=>{
      brazo.rotation.x=-1.1+.21*Math.sin(ambiente*2+i);
      brazo.rotation.z=(i?-1:1)*(.32+.16*Math.cos(ambiente*2));
    });
    inspector.cabeza.rotation.y=.12*Math.sin(ambiente*1.6);
    inspector.cabeza.rotation.x=.24+.08*Math.cos(ambiente);
    lista.rotation.x = -.18 + .025 * Math.sin(ambiente * 1.2);
    inspector.brazos[1].rotation.z = .08 + .045 * Math.sin(ambiente * 3.1);
    inspector.brazos[0].rotation.x=-1.02;
    inspector.brazos[1].rotation.x=-1.14+.17*Math.sin(ambiente);
    ayudante.cabeza.rotation.y = Math.sin(ambiente * 1.4) * .21;
    ayudante.cuerpo.position.y = Math.sin(ambiente * 2.2) * .032;
    ayudante.brazos[1].rotation.x = -.29 + Math.sin(ambiente * 2.1) * .19;

    // Pies sobre las losas, sin rebote en reposo ni un segundo ciclo de pasos.
    mensajero.raiz.position.y = -.045 + .095 * suavizar(avance - regreso, .88, 1);
    origenCopos.forEach(({ x, y, z }, i) => {
      situarParticula(coposAldea, i, x + Math.sin(ambiente * .6 + i) * .5,
        T.MathUtils.euclideanModulo(y - ambiente * .65, 10), z, .055);
    });
    coposAldea.instanceMatrix.needsUpdate = true;
    smoke.forEach((p, i) => {
      const k = (ambiente * .19 + i / smoke.length) % 1;
      p.position.set(4.2 + k + Math.sin(k * 7 + i) * .14, 10.55 + k * 3.2, Math.sin(i + k * 4) * .12);
      p.scale.setScalar(.24 + .34 * k);
      p.material.opacity = .52 * Math.min(1, k * 9) * (1 - k);
    });
    animarMundo(ambiente);
    movilSanta.agente.permitir = camino > .87 || inicioRetorno >= 0 ? "sillon" : undefined;
    pasoMensajero.agente.prioridad = enViaje ? 3 : 1;
    pasoBlacky.agente.velocidad = animarBlacky ? 2.8 : 0;
    pasoMensajero.agente.pasoReservado = enViaje;
    resolverMoviles(dt, alternar ? `${view}/${lectura}/${enViaje}/${enOrigen}` : "");
    chispasEntrega.visible = !aconsejar && enViaje && entrega >= 1 && !alternar;
    if (chispasEntrega.visible) {
      const centro = cartaAbierta.getWorldPosition(new T.Vector3());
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
      if(guide === 3){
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
        cameraTarget.copy(anchors[[0,1,3][guide]]);
        cameraTarget.y = 1.3;
        cameraPosition.copy(cameraTarget);
        cameraPosition.x += guide===1?-2:2.5;
        cameraPosition.y += 1.7;
        cameraPosition.z += guide===0?6:5;
      }else if(lectura || (entrega>0 && (enViaje || view==="buzon"))){
        const pos=santa.raiz.position;
        cameraTarget.set(pos.x,1.48,pos.z);
        const distanciaSanta = tablet.matches ? Math.max(7, 2.6 * alto / (ancho - 2 * offsetX)) : ancho>820 ? 6.9 : 12.5;
        cameraPosition.set(pos.x, 1.72, pos.z + distanciaSanta);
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
        cameraPosition.set(cameraTarget.x + 1.65 - 1.35 * mesa, 2.65 + 1.15 * mesa, cameraTarget.z + distancia);
        // Con el globo en pantalla la vista sube al cielo; al salir del paso 2 regresa al escritorio.
        if (enOrigen) cameraTarget.y += 7;
      }
      const blend=alternar||camara.position.lengthSq()===0 ? 1 : 1 - .935 ** pasos60;
      camara.position.lerp(cameraPosition,blend);
      objetivo.lerp(cameraTarget,blend);
      camara.lookAt(objetivo);
      camara.setViewOffset(ancho,alto,sidePanel ? offsetX*move : 0,sidePanel || movil.matches ? 0 : alto*(desdeMesa?.3:.32)*move,ancho,alto);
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
        if (!enInicio() || !ray.intersectObject(perro, true).length) clearHover();
      }
      if (pendiente) {
        interact(pendiente);
        pendiente = undefined;
      }
      renderer.render(escena, camara);
      if (alListo) { const avisar = alListo; alListo = undefined; requestAnimationFrame(() => avisar()); }
    }

    if (enViaje && entrega >= 1) confirmarRecepcion();
    if (enViaje && (t >= duracion || (movil.matches && view === "buzon" && entrega >= 1))) {
      entregada = true;
      enViaje = false;
    }
    // Los paneles móviles son opacos. Sus cambios de estado despiertan el
    // render mediante el observador al cerrar, girar el móvil o plegar.
    const tapado = movil.matches && (view === "buzon" || (view === "mesa" && !plegando));
    if (!tapado && ((visible && !preferencia.matches) || enViaje)) programar();
  }

  function programar() {
    if (!frame && !document.hidden && renderer.domElement.isConnected) frame = requestAnimationFrame(dibujar);
  }

  function ajustar() {
    ajustarRenderVoxel(renderer, host, escala);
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
  const relojAmbiente = setInterval(ambientar, 15000);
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
      clearInterval(relojAmbiente);
      clearInterval(tictac);
      window.removeEventListener("medianoche-aldea", alMedianoche);
      delete game?.dataset.franja;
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
