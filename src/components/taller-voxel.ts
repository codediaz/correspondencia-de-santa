import * as T from "three";

const crema = "#ffe5b6";
const oro = "#ffbd59";
const rojo = "#b8323d";
const verde = "#31885d";
const madera = "#76452f";
const piel = "#ffbd92";

export function montarTaller(host: HTMLElement) {
  const renderer = new T.WebGLRenderer({ antialias: false });
  const escena = new T.Scene();
  escena.background = new T.Color("#253751");
  escena.fog = new T.Fog("#253751", 38, 115);
  const camara = new T.PerspectiveCamera(43, 1, .1, 130);
  const cubo = new T.BoxGeometry();
  const materiales = new Map<string, T.MeshLambertMaterial | T.MeshBasicMaterial>();

  function bloque(
    padre: T.Object3D, x: number, y: number, z: number,
    ancho: number, alto: number, fondo: number, color: string, brillante = false,
  ) {
    const clave = brillante ? color + "*" : color;
    let material = materiales.get(clave);
    if (!material) {
      material = brillante ? new T.MeshBasicMaterial({ color }) : new T.MeshLambertMaterial({ color });
      materiales.set(clave, material);
    }
    const pieza = new T.Mesh(cubo, material);
    pieza.position.set(x, y, z);
    pieza.scale.set(ancho, alto, fondo);
    padre.add(pieza);
    return pieza;
  }

  function grupo(padre: T.Object3D, x: number, y: number, z: number) {
    const pieza = new T.Group();
    pieza.position.set(x, y, z);
    padre.add(pieza);
    return pieza;
  }

  const sala = grupo(escena, 0, 0, 0);
  bloque(sala, 0, -.17, 2.75, 16, .28, 15.5, "#49302c");
  bloque(sala, 0, 6.13, 2.75, 16, .26, 15.5, "#674031");
  for (const z of [-4.35, -1.15, 2.05, 5.25, 8.45]) {
    bloque(sala, 0, 5.94, z, 16, .24, .28, madera);
  }
  for (let i = 0; i < 20; i++) {
    const x = -7.6 + i * .8;
    bloque(sala, x, -.055, 2.75, .78, .1, 15.5, ["#955b43", "#844b36", "#a16849"][i % 3]);
    for (let j = 0; j < 4; j++) {
      bloque(sala, x, -.002, -4 + j * 3.4 + i % 3 * .6, .77, .013, .025, "#644034");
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
    return { x, y, pieza: bloque(exterior, x, y, (i % 7) * .38, lado, lado, lado, "#daeaf4", true) };
  });

  const chimenea = grupo(sala, -4.85, 0, -3.49);
  bloque(chimenea, 0, .13, .39, 3.1, .26, 1.66, "#795352");
  bloque(chimenea, 0, .92, -.17, 1.86, 1.55, .57, "#241e25");
  for (let fila = 0; fila < 12; fila++) {
    for (let col = -2; col <= 2; col++) {
      if (fila < 5 && Math.abs(col) < 2) continue;
      bloque(chimenea, col * .52 + fila % 2 * .075, .38 + fila * .31, 0,
        .5, .295, .89, ["#92534a", "#ad6555", "#80504c"][(fila + col + 3) % 3]);
    }
  }
  bloque(chimenea, 0, 2.03, .17, 3.02, .23, 1.16, "#a67552");
  for (const x of [-.82, .87]) {
    bloque(chimenea, x, 1.77, .82, .18, .11, .13, crema);
    bloque(chimenea, x, 1.57, .82, .18, .29, .13, rojo);
    bloque(chimenea, x - .067, 1.46, .82, .31, .15, .13, rojo);
  }
  bloque(chimenea, 0, .34, .63, 1.62, .13, .64, "#432a26");
  const fuego = Array.from({ length: 17 }, (_, i) => {
    const pieza = bloque(chimenea, (i * 7 % 17 - 8) * .082, .49, .5 + i % 4 * .13,
      .12 + i % 3 * .07, .7, .19, ["#ff6333", "#ff9a3c", "#ffdb76"][i % 3], true);
    return { pieza, alto: .3 + (i * 3 % 7) * .095 };
  });
  const luzFuego = new T.PointLight("#ff803c", 20, 8);
  luzFuego.position.set(-4.85, .88, -2.55);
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
    bloque(caja, 0, lado * .39, 0, lado, lado * .78, lado, color);
    bloque(caja, 0, lado * .73, 0, lado * 1.06, lado * .17, lado * 1.06, color);
    bloque(caja, 0, lado * .81, 0, lado * .18, .035, lado * 1.07, cinta);
    bloque(caja, 0, lado * .39, lado * .52, lado * .18, lado * .8, .045, cinta);
    bloque(caja, 0, lado * .88, 0, lado * .44, .12, .16, cinta);
  }
  regalo(4.35, .78, .72, rojo, oro);
  regalo(5.35, .9, .83, "#345874", crema);
  regalo(6.4, .85, .96, "#a74e42", oro);
  regalo(7.0, -.35, .6, verde, crema);

  bloque(sala, .03, .009, 1.05, 7.7, .024, 3.33, "#743440");
  bloque(sala, .03, .025, 1.05, 7.45, .014, 3.06, "#c98b57");
  bloque(sala, .03, .034, 1.05, 7.24, .014, 2.87, "#97454b");
  for (let i = 0; i < 15; i++) {
    for (const z of [-.24, 2.33]) {
      bloque(sala, -3.34 + i * .48, .046, z, .16, .012, .14, "#cf9161").rotation.y = Math.PI / 4;
    }
  }

  function escritorio(x: number, z: number, ancho: number, alto: number, fondo: number) {
    const mesa = grupo(sala, x, 0, z);
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        bloque(mesa, dx * (ancho / 2 - .15), alto / 2, dz * (fondo / 2 - .14), .2, alto, .2, madera);
      }
    }
    bloque(mesa, 0, alto - .18, fondo / 2 - .105, ancho - .15, .22, .16, "#93583c");
    bloque(mesa, 0, alto, 0, ancho, .16, fondo, "#bc8053");
    bloque(mesa, 0, alto - .18, fondo / 2, .17, .08, .08, oro);
    return mesa;
  }

  escritorio(-3.65, 23.78, 2.18, 1.13, .91).userData.point = 0;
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
    bloque(cabeza, 0, .68, 0, .82, .16, .73, papaNoel ? crema : rojo);
    bloque(cabeza, .045, .82, 0, .63, .22, .59, color);
    bloque(cabeza, .16, .99, 0, .42, .19, .45, color);
    bloque(cabeza, .36, 1.04, 0, .18, .18, .22, papaNoel ? crema : oro);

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

  const duende = personaje(-3.65, 1.7);
  const game = host.closest<HTMLElement>(".polar-game");
  const snowman = grupo(duende.raiz,0,0,0);
  bloque(snowman,0,.65,0,1.1,1.15,.95,"#fff9e7");
  bloque(snowman,0,1.48,0,.75,.7,.73,"#fff9e7");
  bloque(snowman,0,1.15,0,.84,.15,.8,rojo);
  bloque(snowman,0,1.48,.44,.14,.14,.28,"#f99a47");
  bloque(snowman,0,1.89,0,.93,.12,.85,"#30343a");
  bloque(snowman,0,2.08,0,.65,.34,.6,"#30343a");
  const reno = grupo(duende.raiz,0,0,0);
  bloque(reno,0,.9,0,.8,.7,1.25,"#996342");
  bloque(reno,0,1.5,.5,.62,.7,.65,"#b98556");
  bloque(reno,0,1.39,.9,.23,.21,.22,rojo,true);
  for(const lado of [-1,1]){
    bloque(snowman,lado*.18,1.59,.37,.09,.09,.05,"#33333b");
    bloque(reno,lado*.18,1.62,.83,.09,.1,.05,"#302737");
    bloque(reno,lado*.24,2,.43,.1,.52,.11,madera);
    bloque(reno,lado*.34,2.08,.43,.25,.09,.11,madera);
    for(const z of [-.4,.4]) bloque(reno,lado*.27,.36,z,.21,.72,.22,madera);
  }
  bloque(escena,0,-.48,13,65,.6,60,"#cfdfec");
  for(let i=0;i<38;i++){
    if(i===9 || i===27) continue; // claro para el trineo y los renos
    const x=(i%2?1:-1)*(10.4+(i*17%19)), z=-10+(i*13%46);
    for(let j=0;j<3;j++){
      const w=3.2-j*.85;
      bloque(escena,x,.8+j*1.05,z,w,1.45,w,"#315c53");
      bloque(escena,x,1.55+j*1.05,z,w*.94,.18,w*.94,"#e6eee7");
    }
  }
  const flakes = Array.from({length:95},(_,i)=>bloque(escena,Math.sin(i*38)*15,0,8+i*19%22,.055,.055,.055,crema,true));
  const sparks = Array.from({length:28},()=>bloque(escena,0,0,0,.09,.09,.09,oro,true));
  const smoke = Array.from({length:12},()=>bloque(escena,0,0,0,.5,.4,.5,"#9c98a1"));
  bloque(escena,4,6.8,0,1,1.3,1,"#935e50");
  bloque(escena,4,7.5,0,1.12,.16,1.12,"#f4f7fb");

  // ---- Escenografía exterior y animada --------------------------------------
  const extras: (T.Material | T.BufferGeometry | T.Texture)[] = [];
  function traslucido(color: string, opacidad: number) {
    const m = new T.MeshBasicMaterial({ color, transparent: true, opacity: opacidad, depthWrite: false });
    extras.push(m);
    return m;
  }
  const nevado = "#f7f7ef", bronce = "#2b2a2e";
  const fuera = grupo(escena, 0, -.18, 0);

  function cajaRegalo(padre: T.Object3D, x: number, y: number, z: number, lado: number, color: string, cinta: string) {
    const c = grupo(padre, x, y, z);
    bloque(c, 0, lado / 2, 0, lado, lado, lado, color);
    bloque(c, 0, lado / 2, 0, lado * 1.04, lado * .16, lado * 1.04, cinta);
    bloque(c, 0, lado / 2, 0, lado * .16, lado * 1.04, lado * 1.04, cinta);
    return c;
  }

  // Cielo estrellado lejano (sin niebla)
  const matEstrella = new T.MeshBasicMaterial({ color: crema, fog: false });
  extras.push(matEstrella);
  for (let i = 0; i < 110; i++) {
    const e = new T.Mesh(cubo, matEstrella);
    const lado = i % 6 === 0 ? .2 : .12;
    e.scale.setScalar(lado);
    e.position.set(Math.sin(i * 63) * 55, 7 + (i * 19 % 23), -34 - (i % 5));
    escena.add(e);
  }

  // Cordillera voxel con picos nevados en el horizonte
  const roca = ["#3b4f63", "#44596e", "#34475a", "#4a6075"];
  function montana(x: number, z: number, alto: number, base: number) {
    const capas = Math.max(4, Math.round(alto / .75));
    const h = alto / capas;
    for (let k = 0; k < capas; k++) {
      const f = k / capas;
      const ancho = base * (1 - f * .9);
      const nevada = f > .6 || (f > .45 && k % 2 === 0);
      bloque(escena, x + Math.sin(k * 1.7 + x) * .3 * (1 - f), -.18 + h * (k + .5), z, ancho, h + .02, ancho * .65,
        nevada ? (k % 2 ? "#eef3f8" : "#dce6ef") : roca[(k + Math.abs(Math.round(x))) % roca.length]);
    }
  }
  for (let i = 0; i < 13; i++) montana(-54 + i * 9 + (i % 2) * 1.5, -24 - (i % 3) * 1.5, 9 + (i * 37 % 6), 11 + (i % 3) * 2);
  for (let i = 0; i < 12; i++) montana(-48 + i * 9 + 4, -19.5, 4.5 + (i * 23 % 4), 8 + (i % 2) * 2);

  // Camino de losas nevadas: entrada del taller → escritorio del mensajero, y ramal al trineo
  function losa(x: number, z: number, i: number) {
    const g = grupo(fuera, x, .03, z);
    g.rotation.y = Math.sin(i * 2.3) * .5;
    const ancho = .8 + (i * 7 % 3) * .12, fondo = .6 + (i * 5 % 3) * .1;
    bloque(g, 0, 0, 0, ancho, .1, fondo, i % 3 ? "#8d8a91" : "#a09ba3");
    bloque(g, (i % 2 ? .12 : -.1), .06, (i % 3 - 1) * .08, ancho * .55, .05, fondo * .5, "#f4f7fb");
  }
  const tramos: [number, number, number, number][] = [[1.1, 11.6, -3.2, 22.2], [1.6, 12.4, 4.6, 13.6]];
  let nLosa = 0;
  for (const [x0, z0, x1, z1] of tramos) {
    const pasos = Math.round(Math.hypot(x1 - x0, z1 - z0) / .95);
    for (let k = 0; k <= pasos; k++) {
      const t = k / pasos;
      losa(x0 + (x1 - x0) * t + Math.sin(k * 1.3) * .15, z0 + (z1 - z0) * t, nLosa++);
    }
  }

  // Poste del Polo Norte rayado con esfera dorada
  const poste = grupo(fuera, -5.3, 0, 17.4);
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

  // Trineo y renos: agrupados y llevados hacia el fondo, al claro de la derecha
  const caravana = grupo(fuera, 1.2, 0, -7);

  // Renos de Santa
  const haloNariz = traslucido("#ff4a3a", .35);
  function renoMundo(x: number, z: number, ry: number, rodolfo: boolean, fase: number) {
    const r = grupo(caravana, x, 0, z);
    r.rotation.y = ry;
    const pelo = "#9a6642", claro = "#c9996a";
    bloque(r, 0, 1, 0, .75, .66, 1.2, pelo);
    bloque(r, 0, .75, .02, .6, .16, .95, claro);
    bloque(r, 0, 1.2, -.66, .2, .3, .14, nevado);
    const cuello = grupo(r, 0, 1.25, .5);
    bloque(cuello, 0, .2, .1, .38, .55, .38, pelo);
    const cabeza = grupo(cuello, 0, .5, .25);
    bloque(cabeza, 0, 0, .12, .5, .44, .56, claro);
    bloque(cabeza, 0, -.1, .46, .32, .26, .22, "#e8cfae");
    const nariz = bloque(cabeza, 0, -.04, .6, .17, .17, .12, rodolfo ? "#ff2a2a" : "#2b2128", rodolfo);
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
  cajaRegalo(caravana, 8.1, 0, 19.3, .5, "#477765", oro);
  cajaRegalo(caravana, 8.7, 0, 22.9, .6, "#345874", crema);
  for (const [x, z, giro] of [[11.3, 19.4, .3], [11.5, 22.7, -.4]]) {
    const pila = grupo(caravana, x, 0, z);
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

  // Dos faroles delgados a los lados exteriores de la entrada, con luz puntual cálida
  const lucesFarol: T.PointLight[] = [];
  function farol(x: number, z: number) {
    const g = grupo(fuera, x, 0, z);
    bloque(g, 0, .08, 0, .26, .16, .26, bronce);
    bloque(g, 0, 1.4, 0, .07, 2.8, .07, bronce);
    bloque(g, 0, 2.82, 0, .3, .05, .3, bronce);
    bloque(g, 0, 3.04, 0, .2, .36, .2, "#ffd27a", true);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) bloque(g, dx * .11, 3.04, dz * .11, .035, .4, .035, bronce);
    bloque(g, 0, 3.27, 0, .32, .07, .32, bronce);
    bloque(g, 0, 3.34, 0, .24, .06, .24, nevado);
    const luzF = new T.PointLight("#ffc979", 5, 5.5, 2);
    luzF.position.set(0, 3.04, 0);
    g.add(luzF);
    lucesFarol.push(luzF);
  }
  for (const x of [-8.6, 8.6]) farol(x, 11.2);

  // Bastones de caramelo, letrero y muñecos de nieve
  function baston(x: number, z: number, alto: number) {
    const g = grupo(fuera, x, 0, z);
    const n = Math.round(alto / .3);
    for (let i = 0; i < n; i++) bloque(g, 0, i * .3, 0, .26, .3, .26, i % 2 ? "#f8f4e8" : "#c9323b");
    [[.2, 0, 0], [.4, 0, 1], [.52, -.3, 0]].forEach(([dx, dy, k]) => {
      bloque(g, dx, n * .3 + dy, 0, .3, .3, .26, k ? "#f8f4e8" : "#c9323b");
    });
  }
  baston(-6.8, 14.6, 3.3); baston(-5.8, 15.2, 2.4);

  const rotulo = grupo(fuera, -7.2, 0, 18.2);
  rotulo.rotation.y = .5;
  for (const x of [-1.05, 1.05]) bloque(rotulo, x, 1.2, 0, .22, 2.4, .22, madera);
  bloque(rotulo, 0, 2.15, 0, 2.9, 1.05, .18, "#5b3826");
  bloque(rotulo, 0, 2.72, 0, 3, .16, .24, nevado);
  // El lienzo tiene la misma proporción que la placa (2.75 × .95) para que el texto no se estire.
  const lienzo = document.createElement("canvas");
  lienzo.width = 512; lienzo.height = 177;
  const pincel = lienzo.getContext("2d");
  if (pincel) {
    pincel.fillStyle = "#d9a867"; pincel.fillRect(0, 0, 512, 177);
    pincel.strokeStyle = "#8a5a35"; pincel.lineWidth = 10; pincel.strokeRect(8, 8, 496, 161);
    pincel.fillStyle = "#7a1f27";
    pincel.textAlign = "center"; pincel.textBaseline = "middle";
    let tam = 72;
    do pincel.font = `bold ${tam}px Georgia, serif`;
    while (pincel.measureText("POLO NORTE").width > 400 && (tam -= 2) > 30);
    pincel.fillText("POLO NORTE", 256, 74);
    pincel.fillStyle = "#31604a"; pincel.font = "bold 30px Georgia, serif";
    pincel.fillText("✦ Taller de Santa ✦", 256, 132);
  }
  const textoRotulo = new T.CanvasTexture(lienzo);
  textoRotulo.magFilter = T.NearestFilter;
  textoRotulo.colorSpace = T.SRGBColorSpace;
  extras.push(textoRotulo);
  const geoRotulo = new T.PlaneGeometry(2.75, .95);
  const matRotulo = new T.MeshBasicMaterial({ map: textoRotulo });
  extras.push(geoRotulo, matRotulo);
  const placa = new T.Mesh(geoRotulo, matRotulo);
  placa.position.set(0, 2.15, .1);
  rotulo.add(placa);

  function muneco(x: number, z: number, e: number, ry: number) {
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

  // Guirnalda fina de pino (1 voxel) pegada al borde del techo, con foquitos diminutos
  const bombillas: T.Mesh[] = [];
  for (let i = 0; i <= 98; i++) {
    const x = -7.84 + i * .16;
    const y = 5.93 - Math.abs(Math.sin(i / 98 * Math.PI * 8)) * .14;
    bloque(sala, x, y, 10.58, .17, .14, .14, i % 3 ? "#1d4632" : "#26583f");
    if (i % 4 === 2) bombillas.push(bloque(sala, x, y - .11, 10.62, .07, .09, .07, ["#ff3b3b", "#ffc94a", "#fff1c8"][(i >> 2) % 3], true));
  }

  // Nieve acumulada sobre el techo y carámbanos en el borde frontal
  bloque(sala, 0, 6.33, 2.75, 16.1, .14, 15.6, "#f4f7fb");
  for (let i = 0; i < 26; i++) {
    const x = -7.85 + i * .63;
    bloque(sala, x, 6.42 + (i * 7 % 3) * .04, 10.42, .66, .12 + (i * 5 % 3) * .05, .32, i % 2 ? "#ffffff" : "#e8eff6");
  }
  for (let i = 0; i < 25; i++) {
    const x = -7.52 + i * .64;
    const largo = .16 + (i * 7 % 5) * .07;
    bloque(sala, x, 5.99 - largo / 2, 10.68, .07, largo, .07, "#d5ecff", true);
    bloque(sala, x, 5.99 - largo - .02, 10.68, .035, .05, .035, "#f2fbff", true);
  }

  // Aurora boreal: cortinas de luz ondulantes con degradado y mezcla aditiva
  const geoAurora = new T.PlaneGeometry(80, 10, 160, 1);
  extras.push(geoAurora);
  const cortinas = ([["#2dffa0", 0, 0, 13], ["#2fd9e0", 2.1, -2, 14.2], ["#a68bff", 4.3, -4, 15.6]] as const).map(([color, fase, dz, y]) => {
    const m = new T.ShaderMaterial({
      uniforms: { uTiempo: { value: 0 }, uFase: { value: fase }, uColor: { value: new T.Color(color) } },
      vertexShader: `
        uniform float uTiempo; uniform float uFase; varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * .11 + uTiempo * .35 + uFase) * 1.6 + sin(p.x * .047 - uTiempo * .18 + uFase * 1.7) * 2.2;
          p.y += sin(p.x * .08 + uTiempo * .25 + uFase) * .9;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        uniform float uTiempo; uniform float uFase; uniform vec3 uColor; varying vec2 vUv;
        void main() {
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
    escena.add(cortina);
    return m;
  });

  // Estrella fugaz ocasional
  const matFugaz = new T.MeshBasicMaterial({ color: "#fffbe8", transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false });
  extras.push(matFugaz);
  const fugaz = new T.Mesh(cubo, matFugaz);
  fugaz.scale.set(2.6, .07, .07);
  fugaz.rotation.z = -Math.atan2(5, 14);
  fugaz.visible = false;
  escena.add(fugaz);

  // Trenecito de juguete alrededor del árbol
  const centroArbol = { x: 5.35, z: -2.43 }, radioVia = 1.75;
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
  const tren = [vagon(rojo, true), vagon(verde, false), vagon("#345874", false)];

  // Chispas de la chimenea y luces del árbol
  const chispas = Array.from({ length: 14 }, (_, i) => bloque(chimenea, 0, 0, .5, .07, .07, .07, i % 2 ? oro : "#ff7a3a", true));
  const lucesArbol = Array.from({ length: 15 }, (_, i) => {
    const lado = 2.78 - Math.floor(i / 5) * .72 - i % 5 * .14;
    const a = i * 2.4;
    return bloque(arbol, Math.cos(a) * lado * .52, .8 + i * .22, Math.sin(a) * lado * .52, .13, .13, .13,
      [oro, "#ff5a6a", "#7dd9ff", "#9dffb8"][i % 4], true);
  });

  function animarMundo(a: number) {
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
    const parpadeo = 5 + .6 * Math.sin(a * 7) + .4 * Math.sin(a * 13);
    lucesFarol.forEach((l, i) => { l.intensity = parpadeo + i * .3; });
    bombillas.forEach((b, i) => {
      const k = .75 + .4 * Math.max(0, Math.sin(a * 2.6 + i * 1.3));
      b.scale.set(.07 * k, .09 * k, .07 * k);
    });
    lucesArbol.forEach((b, i) => b.scale.setScalar(.13 * (.7 + .6 * Math.max(0, Math.sin(a * 3 + i * 1.7)))));
    cortinas.forEach((m) => { m.uniforms.uTiempo.value = a; });
    const ciclo = 11, vuelta = Math.floor(a / ciclo), f = (a % ciclo) / 1.1;
    fugaz.visible = a > 0 && f < 1;
    if (fugaz.visible) {
      fugaz.position.set(-24 + (vuelta * 37 % 30) + f * 14, 18 + (vuelta * 13 % 5) - f * 5, -30);
      matFugaz.opacity = Math.sin(f * Math.PI) * .9;
    }
    halo.opacity = .16 + .08 * Math.sin(a * 2.2);
    destellosTrineo.forEach((d, i) => d.scale.setScalar(.12 * Math.max(0, Math.sin(a * 1.8 + i * 2.1))));
    tren.forEach((v, k) => {
      const ang = a * 1.1 - k * .42;
      v.position.set(centroArbol.x + Math.cos(ang) * radioVia, .12, centroArbol.z + Math.sin(ang) * radioVia);
      v.rotation.y = -ang;
    });
    chispas.forEach((c, i) => {
      const p = (a * .7 + i * .37) % 1;
      c.position.set((i * .37 % 1 - .5) * 1.1 + Math.sin(a * 3 + i) * .1, .75 + p * 1.05, .5);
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
  const ayudante = personaje(3.51, -2.66, false, "#397d76");
  ayudante.raiz.scale.setScalar(.75);
  ayudante.raiz.rotation.y = -.42;
  const carpintero = personaje(-.85,-3.25,false,"#3a7774");
  const banco = escritorio(-.85,-2.6,1.55,.95,.75);
  bloque(banco,.16,1.12,0,.58,.21,.32,"#cf9154");
  for(const lado of [-1,1]) bloque(banco,.16+lado*.20,1.06,.18,.14,.14,.1,"#584135");
  const martillo = grupo(carpintero.mano,0,-.08,.03);
  bloque(martillo,0,0,.14,.07,.07,.38,madera);
  bloque(martillo,0,0,.34,.24,.17,.15,"#687472");
  const virutas = Array.from({length:4},(_,i)=>bloque(banco,.16,1.12,0,.045,.035,.07,i%2?oro:crema));
  const envolvedor = personaje(4.25,-.35,false,"#aa4650");
  const paquete = bloque(sala,4.25,1.02,.06,.68,.51,.58,"#477765");
  bloque(paquete,0,0,.51,.16,1.01,.06,oro);
  bloque(paquete,0,.51,0,.16,.06,1,oro);
  const inspector = personaje(-5.9,1.3,false,"#8e5751");
  const lista = grupo(inspector.cuerpo,0,1.28,.48);
  lista.rotation.x=-.18;
  bloque(lista,0,-.22,0,.61,.94,.04,crema);
  for(let i=0;i<6;i++) bloque(lista,0,.11-i*.11,.024,.42,.025,.015,"#9f7952");
  const sobre = grupo(escena, -3.51, 1.24, 23.55);
  bloque(sobre, 0, 0, 0, .55, .058, .36, "#fff0bd", true);
  bloque(sobre, 0, .035, .048, .09, .025, .09, rojo, true).rotation.y = Math.PI / 4;
  for (const lado of [-1, 1]) {
    bloque(sobre, lado * .091, .033, -.023, .25, .014, .019, "#d6a66c").rotation.y = lado * -.65;
  }

  escena.add(new T.HemisphereLight("#fff0db", "#796381", 1.65));
  const luz = new T.DirectionalLight("#ffe1bc", 2.05);
  luz.position.set(-4, 7, 6);
  escena.add(luz);
  const luzVentana = new T.DirectionalLight("#a0c8ff", .62);
  luzVentana.position.set(1, 5, -8);
  escena.add(luzVentana);

  const preferencia = matchMedia("(prefers-reduced-motion: reduce)");
  const mesaSobre = sobre.position.clone();
  const manoDuende = new T.Vector3();
  const manoSanta = new T.Vector3();
  const objetivo = new T.Vector3();
  const suavizar = T.MathUtils.smoothstep;
  let inicio = 0;
  let terminar: (() => void) | undefined;
  let entregada = false;
  let visible = false;
  let frame = 0;
  const markers = Array.from(game?.querySelectorAll<HTMLButtonElement>("[data-point]") ?? []);
  const anchors = [new T.Vector3(-3.65,1.8,23.8),new T.Vector3(),new T.Vector3(5.35,4.6,-2.43),
    new T.Vector3(2.55,3.1,10.2),new T.Vector3(-4.85,2.6,-3.49),new T.Vector3(5.35,1.3,.9)];
  duende.raiz.userData.point = 1;
  arbol.userData.point = 2;
  santa.raiz.userData.point = 3;
  chimenea.userData.point = 4;
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  let hovered: HTMLButtonElement | undefined;
  function clearHover() {
    hovered?.removeAttribute("data-hover");
    hovered = undefined;
    host.style.cursor = "";
  }
  function interact(event: PointerEvent | MouseEvent) {
    if(game?.dataset.view !== "inicio" || game.dataset.guide !== "-1") return clearHover();
    const rect = host.getBoundingClientRect();
    pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(pointer,camara);
    let object: T.Object3D | null = ray.intersectObjects(escena.children,true)[0]?.object ?? null;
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
  host.addEventListener("pointermove",interact);
  host.addEventListener("pointerleave",clearHover);
  host.addEventListener("click",interact);
  const projected = new T.Vector3();
  // Transición mágica al cambiar de mensajero: copos y destellos dorados.
  const destellos = Array.from({ length: 28 }, (_, i) => {
    const p = bloque(escena, 0, 0, 0, 1, 1, 1, i % 3 ? "#f4fbff" : oro, true);
    p.visible = false;
    return p;
  });
  const SALIDA = .38, CAMBIO = .95;
  let mensajeroMostrado: string | undefined;
  let inicioCambio = -1;
  const anclaSelector = new T.Vector3();
  let recibir: (()=>void) | undefined;
  let lecturaSaludada=0;
  let inicioCaminata=0;
  let ultimaLectura=0, inicioLectura=0;
  const duracion = 7.9;
  const posa = { pos: new T.Vector3(), ry: 0, cy: 0, hx: 0, bx: [0, 0], bz: [0, 0], px: [0, 0] };
  let hayPose = false;
  let inicioRetorno = -1;

  function dibujar(ahora: number) {
    frame = 0;
    const alternar = preferencia.matches;
    const ambiente = alternar ? 0 : ahora / 1000;
    const view=game?.dataset.view;
    if(view==="mesa" || (view==="inicio" && !terminar)) entregada=false;
    const messenger=game?.dataset.sello;
    if(mensajeroMostrado===undefined || alternar){mensajeroMostrado=messenger;inicioCambio=-1;}
    else if(messenger!==mensajeroMostrado && inicioCambio<0) inicioCambio=ahora;
    const cambio=inicioCambio<0?-1:(ahora-inicioCambio)/1000;
    if(cambio>=SALIDA) mensajeroMostrado=messenger;
    if(cambio>=CAMBIO) inicioCambio=-1;
    duende.cuerpo.visible=mensajeroMostrado==="Duende navideño";
    duende.piernas.forEach(pierna => {pierna.visible=duende.cuerpo.visible});
    snowman.visible=mensajeroMostrado==="Muñeco de nieve";
    reno.visible=mensajeroMostrado==="Rodolfo";
    const t = entregada || (alternar && terminar) ? duracion : terminar ? (ahora - inicio) / 1000 : 0;
    const lectura=Number(game?.dataset.lectura ?? 0);
    if(lectura && !ultimaLectura) inicioCaminata=ahora;
    const reloj=alternar?6:(ahora-inicioCaminata)/1000;
    if(lectura!==ultimaLectura){ultimaLectura=lectura;inicioLectura=ahora;}
    const gesto=alternar?1:(ahora-inicioLectura)/1000;
    const regreso=suavizar(t,4.55,7.65);
    if(t>=4.24 && recibir){recibir();recibir=undefined;}
    const toma = suavizar(t, 0, .76);
    const avance = suavizar(t, .85, 3.78);
    const entrega = suavizar(t, 3.79, 4.24);
    const reaccion = suavizar(t, 4.18, 4.55);
    const paso = (avance+regreso) * Math.PI * 12;
    const andando = Math.sin(regreso*Math.PI) + suavizar(t, .83, 1.22) * (1 - suavizar(t, 3.46, 3.8));

    for (const { pieza, x, y } of nieve) {
      pieza.position.x = x + Math.sin(ambiente * .85 + y) * .19;
      pieza.position.y = 1.78 + ((y - ambiente * .49) % 5 + 5) % 5;
    }
    for (const [i, { pieza, alto }] of fuego.entries()) {
      const pulso = Math.sin(Math.floor(ambiente * 13) * .79 + i * 1.77);
      pieza.scale.y = alto + pulso * .16;
      pieza.position.y = .37 + pieza.scale.y / 2;
    }
    luzFuego.intensity = 20 + Math.sin(ambiente * 15) * 3 + Math.sin(ambiente * 7) * 3;

    duende.raiz.position.x = T.MathUtils.lerp(-3.65, 1.32, avance-regreso);
    duende.raiz.position.z = 22.7 - (avance-regreso)*12;
    duende.raiz.rotation.y = T.MathUtils.lerp(.17, Math.PI / 2, suavizar(t, .64, 1.25)) + avance * .43 - suavizar(t,4.25,4.8)*2.35 + regreso*.42;
    duende.raiz.rotation.x=Math.sin(entrega*Math.PI)*.27;
    duende.cuerpo.position.y = Math.abs(Math.sin(paso)) * .092 * andando;
    duende.cuerpo.rotation.x = Math.sin(toma * Math.PI) * .28;
    duende.cabeza.rotation.x = Math.sin(toma * Math.PI) * .35 - reaccion * .12;
    duende.cabeza.rotation.y = Math.sin(ambiente * 1.3) * .065;
    duende.brazos[0].rotation.x = Math.sin(paso) * .58 * andando + Math.sin(ambiente * 1.8) * .05;
    duende.brazos[1].rotation.x = -.12 - toma * .91 - suavizar(t, 3.45, 3.93) * .54 + entrega * 1.37;
    duende.piernas[0].rotation.x = -Math.sin(paso) * .59 * andando;
    duende.piernas[1].rotation.x = Math.sin(paso) * .59 * andando;

    santa.raiz.rotation.y = -.19 - suavizar(t, 2.6, 3.6) * .73 + suavizar(t, 4.27, 5.05) * .68;
    santa.cuerpo.position.y = Math.sin(ambiente * 1.9) * .024;
    santa.cabeza.rotation.y = Math.sin(ambiente * 1.25) * .085;
    santa.cabeza.rotation.x = .36 * suavizar(t, 3.9, 4.32) - suavizar(t, 4.38, 4.75) * .53
      + suavizar(t, 4.9, 5.38) * .22;
    santa.brazos[0].rotation.x = -.15 - suavizar(t, 3.3, 3.87) * 1.31 + reaccion * .42;
    santa.brazos[0].rotation.z = -.11;
    santa.brazos[1].rotation.x = -.14 - Math.sin(suavizar(t, 4.24, 5.35) * Math.PI) * 1.55;
    santa.brazos[1].rotation.z = .15 + Math.sin(suavizar(t, 4.24, 5.35) * Math.PI) * .51;

    const camino=lectura?suavizar(reloj,0,3.8):0;
    const asientoFinal=lectura?suavizar(reloj,3.8,4.5):0;
    const ajustarGafas=lectura?suavizar(reloj,4.45,5.15):0;
    const abrir=lectura?suavizar(reloj,5.05,5.55):0;
    const pisada=Math.sin(camino*16*Math.PI)*Math.sin(camino*Math.PI);
    santa.raiz.position.set(2.55-5*camino,.05+.09*Math.abs(pisada)-.09*asientoFinal,10.2-11.66*camino);
    if(lectura){
      santa.raiz.rotation.y=-2.73*suavizar(reloj,0,.4)*(1-suavizar(reloj,3.05,3.85));
      santa.brazos.forEach((brazo,i)=>{brazo.rotation.x=pisada*(i?-.5:.5)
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
    cartaAbierta.visible=lectura?abrir>0:((!!terminar || view==="buzon") && entrega>=1);
    cartaAbierta.scale.x=lectura?.15+.85*abrir:1;
    brillo.visible=cartaAbierta.visible;
    brillo.scale.setScalar(lectura && gesto<2 ? .8+Math.sin(gesto*9)*.65 : .45);
    santa.piernas.forEach((pierna,i)=>{pierna.rotation.x=-1.2*asientoFinal+pisada*(i?.65:-.65);});
    if(cartaAbierta.visible){
      santa.raiz.rotation.y=0;
      santa.brazos.forEach((brazo,i)=>{
        brazo.rotation.x=-1.25;
        brazo.rotation.z=i===0?.18:-.18;
      });
      const risa=lectura?Math.min(gesto,Math.max(0,reloj-5.1)):t-4.24;
      santa.cabeza.rotation.x=.15-Math.sin(suavizar(risa,0,1.65)*Math.PI)*.27
        + (risa<1.5?Math.sin(risa*17)*.075:0);
      santa.cuerpo.position.y+=risa<1.5?Math.abs(Math.sin(risa*10))*.047:0;
    }
    const posado=cartaAbierta.visible || lectura>0;
    if(posado){
      posa.pos.copy(santa.raiz.position); posa.ry=santa.raiz.rotation.y; posa.cy=santa.cuerpo.position.y;
      posa.hx=santa.cabeza.rotation.x;
      santa.brazos.forEach((b,i)=>{posa.bx[i]=b.rotation.x;posa.bz[i]=b.rotation.z;});
      santa.piernas.forEach((p,i)=>{posa.px[i]=p.rotation.x;});
      hayPose=true; inicioRetorno=-1;
    }else{
      if(hayPose){hayPose=false;inicioRetorno=ahora;}
      if(!terminar && !entregada){
        // Saludo ocasional con la mano mientras descansa.
        const ciclo=ambiente%9, saludo=ciclo>6.4?Math.sin((ciclo-6.4)/2.6*Math.PI):0;
        santa.brazos[1].rotation.x=-.14-saludo*1.55;
        santa.brazos[1].rotation.z=.15+saludo*.51+Math.sin(ambiente*9)*.18*saludo;
        santa.cabeza.rotation.y+=saludo*.15;
      }
      if(inicioRetorno>=0){
        const r=alternar?1:suavizar((ahora-inicioRetorno)/1000,0,1.8);
        const L=T.MathUtils.lerp;
        santa.raiz.position.lerpVectors(posa.pos,santa.raiz.position.clone(),r);
        santa.raiz.rotation.y=L(posa.ry,santa.raiz.rotation.y,r);
        santa.cuerpo.position.y=L(posa.cy,santa.cuerpo.position.y,r);
        santa.cabeza.rotation.x=L(posa.hx,santa.cabeza.rotation.x,r);
        santa.brazos.forEach((b,i)=>{b.rotation.x=L(posa.bx[i],b.rotation.x,r);b.rotation.z=L(posa.bz[i],b.rotation.z,r);});
        santa.piernas.forEach((p,i)=>{p.rotation.x=L(posa.px[i],p.rotation.x,r)+Math.sin(r*Math.PI*6)*(i?.4:-.4)*Math.sin(r*Math.PI);});
        if(r>=1) inicioRetorno=-1;
      }
    }
    sobre.visible=!cartaAbierta.visible;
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
    inspector.brazos[0].rotation.x=-1.02;
    inspector.brazos[1].rotation.x=-1.14+.17*Math.sin(ambiente);
    ayudante.cabeza.rotation.y = Math.sin(ambiente * 1.4) * .21;
    ayudante.cuerpo.position.y = Math.sin(ambiente * 2.2) * .032;
    ayudante.brazos[1].rotation.x = -.29 + Math.sin(ambiente * 2.1) * .19;

    duende.raiz.position.y=.05+Math.abs(Math.sin(ambiente*(andando?12:2)))*(.06+andando*.12);
    flakes.forEach((f,i)=>{f.position.y=((i*3.71-ambiente*.65)%10+10)%10;f.position.x=Math.sin(i*38)*15+Math.sin(ambiente*.6+i)*.5});
    smoke.forEach((p,i)=>{const h=(ambiente*.5+i*.27)%3.2;p.position.set(4+h*.3+Math.sin(h*2.2+i)*.18,7.5+h,Math.sin(i*5+h)*.12);p.scale.setScalar((.2+h*.16)*(1-h/3.2*.45))});
    animarMundo(ambiente);
    sparks.forEach((p,i)=>{const r=(t-4.2)*2;p.visible=!!terminar&&r>0;p.position.set(2.55+Math.cos(i*8)*r,2+r*(1+i%4*.3)-r*r*.28,10.2+Math.sin(i*8)*r)});
    sobre.scale.setScalar(1+toma*1.4);
    duende.mano.getWorldPosition(manoDuende);
    if(reno.visible || snowman.visible) duende.raiz.localToWorld(manoDuende.set(0,reno.visible?1.32:.95,reno.visible?-.15:.56));
    santa.mano.getWorldPosition(manoSanta);
    if(cambio>=0 && cambio<CAMBIO){
      const suave=(x:number)=>x*x*(3-2*x);
      let escala:number, giro=0;
      if(cambio<SALIDA){const f=cambio/SALIDA; escala=1-f*f; giro=suave(f)*Math.PI*2;}
      else{const f=(cambio-SALIDA)/(CAMBIO-SALIDA); escala=f<.6?1.12*suave(f/.6):1.12-.12*suave((f-.6)/.4);}
      duende.raiz.scale.setScalar(Math.max(.001,escala));
      duende.raiz.rotation.y+=giro;
      const base=duende.raiz.position, f=cambio/CAMBIO;
      destellos.forEach((p,i)=>{
        const a=i*2.399, radio=.35+f*(1.1+(i%5)*.12);
        p.visible=true;
        p.position.set(base.x+Math.cos(a)*radio, base.y+.5+(i%7)*.22+f*1.1-f*f*.7, base.z+Math.sin(a)*radio);
        p.scale.setScalar(Math.max(.001,(i%3?.08:.12)*(1-f)));
        p.rotation.set(f*6+i, f*4, 0);
      });
    }else if(destellos[0].visible || duende.raiz.scale.x!==1){
      duende.raiz.scale.setScalar(1);
      destellos.forEach(p=>{p.visible=false;});
    }
    sobre.position.copy(mesaSobre).lerp(manoDuende, toma).lerp(manoSanta, entrega);
    sobre.rotation.set(-toma * .54 + entrega * .25, avance * .85, .18 + reaccion * .3);

    const ancho=host.clientWidth, alto=host.clientHeight;
    if(ancho && alto){
      camara.aspect=ancho/alto;
      const wide=camara.aspect>1;
      anchors[1].copy(duende.raiz.position).y += 2.7;
      const guide = Number(game?.dataset.guide ?? -1);
      if(guide >= 0){
        cameraTarget.copy(anchors[[0,1,3][guide]]);
        cameraTarget.y = 1.3;
        cameraPosition.copy(cameraTarget);
        cameraPosition.x += guide===1?-2:2.5;
        cameraPosition.y += 1.7;
        cameraPosition.z += guide===0?6:5;
      }else if(lectura || (entrega>0 && (terminar || view==="buzon"))){
        const pos=santa.raiz.position;
        cameraTarget.set(pos.x,1.48,pos.z);
        cameraPosition.set(pos.x,1.72,pos.z+(ancho>820?6.9:12.5));
      }else if(view==="inicio"){
        cameraPosition.set(7+Math.sin(ambiente*.13)*1.2,9,wide?33:37);
        cameraTarget.set(0,1.7,8);
      }else{
        const pos=duende.raiz.position;
        cameraPosition.set(pos.x+2.5,3.2,pos.z+(wide?5.8:7));
        cameraTarget.set(pos.x,1.45,pos.z);
      }
      const blend=alternar||camara.position.lengthSq()===0?1:.065;
      camara.position.lerp(cameraPosition,blend);
      objetivo.lerp(cameraTarget,blend);
      camara.lookAt(objetivo);
      const reading = !!entregada && view==="buzon" || !!terminar && entrega>0;
      const move = lectura || view==="mesa" ? 1 : reading ? entrega : 0;
      const sidePanel = ancho > 820;
      const panelWidth = view==="mesa" ? Math.min(780,Math.max(620,ancho*.55)) : Math.min(820,ancho*.635,Math.max(640,ancho*.56));
      const offsetX = Math.max(ancho/6,(panelWidth+ancho*.02)/2);
      camara.setViewOffset(ancho,alto,sidePanel ? offsetX*move : 0,sidePanel ? 0 : alto*(view==="mesa"?.21:.265)*move,ancho,alto);
      camara.updateMatrixWorld();
      markers.forEach((marker,i)=>{
        projected.copy(anchors[i]).project(camara);
        marker.hidden = guide>=0 || view!=="inicio" || Math.abs(projected.x)>1 || Math.abs(projected.y)>1 || Math.abs(projected.z)>1;
        if(!marker.hidden){
          marker.style.left = (50+projected.x*50)+"%";
          marker.style.top = (50-projected.y*50)+"%";
        }
      });
      const selector=game?.querySelector<HTMLElement>(".cambiar-mensajero");
      if(selector){
        anclaSelector.copy(duende.raiz.position);
        anclaSelector.x+=1.05; anclaSelector.y+=1.25;
        projected.copy(anclaSelector).project(camara);
        const fuera=Math.abs(projected.x)>.98 || Math.abs(projected.y)>.98 || projected.z>1;
        selector.style.left=(50+projected.x*50)+"%";
        selector.style.top=(50-projected.y*50)+"%";
        if(fuera) delete selector.dataset.anclado; else selector.dataset.anclado="";
      }
      renderer.render(escena, camara);
    }

    if (terminar && t >= duracion) {
      entregada = true;
      const resolver = terminar;
      terminar = undefined;
      resolver();
    }
    if ((visible && !preferencia.matches) || terminar) programar();
  }

  function programar() {
    if (!frame && renderer.domElement.isConnected) frame = requestAnimationFrame(dibujar);
  }

  function ajustar() {
    const escala = host.clientWidth < 600 ? 1.5 : 2;
    renderer.setSize(Math.max(1, Math.round(host.clientWidth / escala)),
      Math.max(1, Math.round(host.clientHeight / escala)), false);
    programar();
  }

  function omitirEntrega() {
    if (!terminar) return;
    recibir=undefined;
    entregada = true;
    const resolver = terminar;
    terminar = undefined;
    resolver();
    programar();
  }

  function alOcultar() {
    if (document.hidden) omitirEntrega();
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

  return {
    entregar(alRecibir: ()=>void) {
      recibir=alRecibir;
      if (document.hidden || !renderer.domElement.isConnected) {recibir=undefined;return Promise.resolve();}
      inicio = performance.now();
      entregada = false;
      return new Promise<void>((resolver) => {
        terminar = resolver;
        programar();
      });
    },
    limpiar() {
      host.removeEventListener("pointermove",interact);
      host.removeEventListener("pointerleave",clearHover);
      host.removeEventListener("click",interact);
      cambios.disconnect();
      medidas.disconnect();
      vista.disconnect();
      preferencia.removeEventListener("change", programar);
      document.removeEventListener("visibilitychange", alOcultar);
      renderer.domElement.removeEventListener("webglcontextlost", alPerderContexto);
      omitirEntrega();
      cancelAnimationFrame(frame);
      cubo.dispose();
      extras.forEach((e) => e.dispose());
      materiales.forEach((material) => material.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
