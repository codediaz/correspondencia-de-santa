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
  const camara = new T.PerspectiveCamera(43, 1, .1, 60);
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
  bloque(exterior, 0, 3, -3.7, 23, 12, .2, "#233e61", true);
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
  regalo(4.26, -1.39, .72, rojo, oro);
  regalo(5.22, -.83, .83, "#345874", crema);
  regalo(6.17, -1.22, .96, "#a74e42", oro);
  regalo(6.56, -2.03, .6, verde, crema);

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
    const x=(i%2?1:-1)*(10.4+(i*17%19)), z=-10+(i*13%46);
    for(let j=0;j<3;j++){
      const w=3.2-j*.85;
      bloque(escena,x,.8+j*1.05,z,w,1.45,w,"#315c53");
      bloque(escena,x,1.55+j*1.05,z,w*.94,.18,w*.94,"#e6eee7");
    }
  }
  for(let i=0;i<15;i++) bloque(escena,-1,-.04,15+i*.28,4,.22,.26,"#b99777");
  for(let i=0;i<74;i++) bloque(escena,Math.sin(i*63)*34,7+i*19%18,-18,.09,.09,.09,crema,true);
  for(let i=0;i<29;i++) bloque(escena,i-14,8+Math.sin(i*.23)*1.3,-15,.99,1+Math.sin(i*.31)*.6,.1,i%3?"#538f94":"#65979d");
  const flakes = Array.from({length:95},(_,i)=>bloque(escena,Math.sin(i*38)*15,0,8+i*19%22,.055,.055,.055,crema,true));
  const sparks = Array.from({length:28},()=>bloque(escena,0,0,0,.09,.09,.09,oro,true));
  const smoke = Array.from({length:6},()=>bloque(escena,0,0,0,.5,.4,.5,"#9c98a1"));
  bloque(escena,4,6.8,0,1,1.3,1,"#935e50");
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
    new T.Vector3(2.55,3.1,10.2),new T.Vector3(-4.85,2.6,-3.49),new T.Vector3(5.22,1.3,-.83)];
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
  let recibir: (()=>void) | undefined;
  let lecturaSaludada=0;
  let inicioCaminata=0;
  let ultimaLectura=0, inicioLectura=0;
  const duracion = 7.9;

  function dibujar(ahora: number) {
    frame = 0;
    const alternar = preferencia.matches;
    const ambiente = alternar ? 0 : ahora / 1000;
    const view=game?.dataset.view;
    if(view==="mesa") entregada=false;
    const messenger=game?.dataset.sello;
    duende.cuerpo.visible=messenger==="Duende navideño";
    duende.piernas.forEach(pierna => {pierna.visible=duende.cuerpo.visible});
    snowman.visible=messenger==="Muñeco de nieve";
    reno.visible=messenger==="Rodolfo";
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
    cartaAbierta.visible=lectura?abrir>0:entrega>=1;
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
    flakes.forEach((f,i)=>{f.position.y=((i*3.71-ambiente*.65)%10+10)%10});
    smoke.forEach((p,i)=>{const h=(ambiente*.6+i*.52)%3.2;p.position.set(4+h*.35,7.5+h,0);p.scale.setScalar(.2+h*.18)});
    sparks.forEach((p,i)=>{const r=(t-4.2)*2;p.visible=!!terminar&&r>0;p.position.set(2.55+Math.cos(i*8)*r,2+r*(1+i%4*.3)-r*r*.28,10.2+Math.sin(i*8)*r)});
    sobre.scale.setScalar(1+toma*1.4);
    duende.mano.getWorldPosition(manoDuende);
    if(reno.visible || snowman.visible) duende.raiz.localToWorld(manoDuende.set(0,reno.visible?1.32:.95,reno.visible?-.15:.56));
    santa.mano.getWorldPosition(manoSanta);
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
      const panelWidth = view==="mesa" ? Math.min(520,Math.max(480,ancho*.36)) : Math.min(820,ancho*.635,Math.max(640,ancho*.56));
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
      materiales.forEach((material) => material.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
