import { cieloNavidad } from "./cielo-navidad";
import { crearBlacky } from "./blacky";
import { modeloSobre } from "./sobre-voxel";
import * as T from "three";
import { punto, texturaHalo, tierraVoxel } from "./tierra-voxel";
import { paises, type Luz } from "@/lib/origen";
import { santaHorizonte, nieblaPolar } from "./santa-horizonte";
import { ajustarRenderVoxel, escalaMaximaDe, liberarMallas } from "./materiales-voxel";
import { CalidadRender, topesFijos } from "@/lib/calidad-render";

const rad = Math.PI / 180;

type Estado = { asentimiento: number; blacky: boolean; expresion: "lectura" | "smile"; actual?: Luz; pausa: boolean; oculta: boolean };

export function montar(canvas: HTMLCanvasElement, cartas: Luz[], estado: () => Estado, alListo: () => void) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: "high-performance", antialias: true, stencil: true });
  renderer.autoClear = false;
  const fondo = new T.Scene(), escena = new T.Scene();
  const cam = new T.OrthographicCamera(-5, 5, 5, -5, .1, 120);
  cam.position.z = 50;
  const aurora = new T.CanvasTexture(cieloNavidad());
  aurora.colorSpace = T.SRGBColorSpace;
  fondo.background = aurora;
  const unidad = new T.BoxGeometry();
  const pivote = new T.Group(), niebla = nieblaPolar();
  const santa = santaHorizonte(unidad);
  pivote.add(santa.cabeza);
  // La Tierra se pinta después y oculta a Blacky al bajar tras el horizonte.
  const perro = new T.Group();
  const recursosPerro: (T.Material | T.BufferGeometry | T.Texture)[] = [];
  const blacky = crearBlacky(perro, recursosPerro);
  // Igual que en el retrato, las rutas pasan por detrás del perro.
  for (const recurso of recursosPerro) {
    if (recurso instanceof T.Material) {
      recurso.stencilWrite = true;
      recurso.stencilRef = 1;
      recurso.stencilZPass = T.ReplaceStencilOp;
    }
  }
  perro.visible = false;
  fondo.add(perro);
  const reducir = matchMedia("(prefers-reduced-motion: reduce)");
  let presencia = 0, espacio = 0, escalaPerro = 0, desplazamiento = 0;
  const oro = new T.PointLight(0xffdb9e);
  const filo = new T.DirectionalLight(0x96ffef, 2.1);
  filo.position.set(4, 3, -1);
  const principal = new T.DirectionalLight(0xffeee0, 1.45);
  principal.position.set(-3, 4, 5);
  fondo.add(pivote, niebla, oro, filo, principal, new T.HemisphereLight(0xe7f1ff, 0xb1c5ea, 1.54));

  const globo = new T.Group(), mundo = new T.Group();
  globo.add(mundo); escena.add(globo);
  const boreal = new T.DirectionalLight(0x83ffda, 3.6);
  boreal.position.set(5, 1.4, .35);
  escena.add(boreal, new T.HemisphereLight(0x87b2ff, 0x283977, 1.25));
  const voxels = tierraVoxel(unidad);
  voxels.material.stencilWrite = true;
  voxels.material.stencilRef = 0;
  voxels.material.stencilZPass = T.ReplaceStencilOp;
  mundo.add(voxels);
  const halo = texturaHalo(), sobre = modeloSobre();
  const anillo = new T.Mesh(new T.RingGeometry(.86, 1, 48),
    new T.MeshBasicMaterial({ color: 0xffdc80, transparent: true, depthWrite: false, side: T.DoubleSide }));
  mundo.add(anillo);
  const normal = new T.Vector3(), frente = new T.Vector3(), arriba = new T.Vector3();
  const matriz = new T.Matrix4(), inversa = new T.Quaternion();
  const ciudades = Object.values(paises).flatMap(([, , lista]) => Object.values(lista));
  const luces = new T.BufferGeometry().setFromPoints(ciudades.map(([lat, lng]) => punto(lat, lng, 2.077)));
  const faros = new T.Points(luces, new T.PointsMaterial({
    map: halo, transparent: true, depthWrite: false, sizeAttenuation: false, blending: T.AdditiveBlending,
  }));
  mundo.add(faros);
  function brillo() {
    const sprite = new T.Sprite(new T.SpriteMaterial({
      map: halo, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    }));
    mundo.add(sprite);
    return sprite;
  }
  // Las piezas del globo solo se pintan donde la Tierra no las tapa.
  function trasLaTierra(raiz: T.Object3D) {
    raiz.traverse(objeto => {
      if (objeto === voxels) return;
      if (objeto instanceof T.Mesh || objeto instanceof T.Sprite || objeto instanceof T.Points) {
        objeto.material.stencilWrite = true;
        objeto.material.stencilFunc = T.EqualStencilFunc;
        objeto.material.stencilRef = 0;
        objeto.material.stencilWriteMask = 0;
      }
    });
  }
  let escala = 1, creados = 0;
  function crearViaje(lat: number, lng: number, grupo: Luz[]) {
    const i = creados++;
    const curva = new T.CatmullRomCurve3(Array.from({ length: 41 }, (_, k) => {
      const f = k / 40, elevacion = Math.sin(Math.PI * f);
      return punto(lat + (90 - lat) * f, lng + (i % 2 ? 1 : -1) * 20 * elevacion,
        2.094 + (.36 + i % 4 * .085) * elevacion);
    }));
    const arco = new T.Mesh(new T.TubeGeometry(curva, 48, .0035, 4, false),
      new T.MeshBasicMaterial({ color: 0xffce66, transparent: true, depthWrite: false }));
    mundo.add(arco);
    const foco = brillo();
    curva.getPoint(0, foco.position);
    const carta = sobre.clone();
    mundo.add(carta);
    const chispas = Array.from({ length: 8 }, brillo);
    [arco, foco, carta, ...chispas].forEach(trasLaTierra);
    function animar(t: number, { actual }: Estado) {
      const activo = grupo.some(c => c.id === actual?.id);
      const progreso = t / (6 + i % 5) + i * .381 + .12;
      const f = progreso % 1;
      arco.material.opacity = activo ? .86 : grupo.length ? .61 : .32;
      foco.scale.setScalar((grupo.length ? .18 + .05 * Math.log2(grupo.length) : .095) * (1 + .16 * Math.sin(t * 3 + i)));
      if (activo) {
        const fase = (t / 2) % 1;
        anillo.position.copy(foco.position).multiplyScalar(1.004);
        anillo.quaternion.setFromUnitVectors(normal.set(0, 0, 1), frente.copy(foco.position).normalize());
        anillo.scale.setScalar(escala * (.65 + fase * 1.04));
        anillo.material.opacity = .98 - .74 * fase * fase;
      }
      const parametro = curva.getUtoTmapping(f, 0);
      curva.getPoint(parametro, carta.position);
      // La tangente fija el rumbo. La normal de la cámara estabiliza la solapa.
      curva.getPoint(Math.max(0, parametro - .0001), normal);
      curva.getPoint(Math.min(1, parametro + .0001), frente).sub(normal).normalize();
      arriba.crossVectors(normal.set(0, 0, 1).applyQuaternion(inversa), frente);
      if (arriba.lengthSq() < .00001) arriba.crossVectors(normal.set(0, 1, 0), frente);
      arriba.normalize();
      normal.crossVectors(frente, arriba);
      carta.quaternion.setFromRotationMatrix(matriz.makeBasis(frente, arriba, normal));
      carta.rotateX(.22 + .18 * Math.sin(t * 1.5 + i));
      carta.scale.setScalar(escala * (activo ? 1.18 : .79) * Math.min(1, (1 - f) * 14, f * 22));
      chispas.forEach((m, j) => {
        const retraso = (j + 1) * .011;
        curva.getPointAt(Math.max(0, f - retraso), m.position);
        m.position.x += j * .0023 * Math.sin(t * 4 + j);
        m.position.y += j * .0018 * Math.cos(t * 3 + i);
        m.material.opacity = (activo ? .86 : .54) * Math.max(0, 1 - j / 9) * Math.min(1, f / retraso);
        m.scale.setScalar(escala * (.56 - .05 * j));
      });
    }
    return {
      animar,
      agrupar(cartasRuta: Luz[]) { grupo = cartasRuta; },
      quitar() {
        // El sobre comparte geometría y materiales con los demás viajes: solo se retira.
        mundo.remove(arco, foco, carta, ...chispas);
        arco.geometry.dispose();
        for (const pieza of [arco, foco, ...chispas]) pieza.material.dispose();
      },
    };
  }
  // Rutas ambientales del correo polar. Solo los grupos reales activan la tarjeta.
  const ambientales = [[19,-99],[41,-74],[49,-123],[51,0],[31,31],[28,77],[35,140],[-34,151],[-23,-46],[61,25],[1,104],[6,3]];
  const viajes = new Map<string, ReturnType<typeof crearViaje>>();
  /** Añade o retira solo las rutas que cambian: el resto del globo sigue girando sin cortes. */
  function repartir(lista: Luz[]) {
    const grupos = new Map<string, Luz[]>();
    for (const c of lista) {
      const k = c.lat + "," + c.lng;
      const grupo = grupos.get(k);
      if (grupo) grupo.push(c);
      else grupos.set(k, [c]);
    }
    const relleno = Math.max(0, 15 - grupos.size);
    ambientales.slice(0, relleno).forEach(([lat, lng], i) => {
      if (!viajes.has("ambiente" + i)) viajes.set("ambiente" + i, crearViaje(lat, lng, []));
    });
    for (const [k, grupo] of grupos) {
      const viaje = viajes.get(k);
      if (viaje) viaje.agrupar(grupo);
      else viajes.set(k, crearViaje(grupo[0].lat, grupo[0].lng, grupo));
    }
    for (const [k, viaje] of viajes) {
      if (k.startsWith("ambiente") ? Number(k.slice(8)) < relleno : grupos.has(k)) continue;
      viaje.quitar();
      viajes.delete(k);
    }
  }
  repartir(cartas);
  const polo = brillo();
  polo.position.set(0, 2.099, 0);
  trasLaTierra(mundo);
  let alturaOrigen = .8;
  // Entrada: el globo sube al encuadre y Santa asoma tras el horizonte.
  let entrada = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0, fotogramas = 0;
  let alturaGlobo = 0, alturaSanta = 0;
  const calidad = new CalidadRender();
  const maxima = () => escalaMaximaDe(canvas, topesFijos);
  const redimensionar = () => ajustarRenderVoxel(renderer, canvas, calidad.escala, topesFijos);
  let inicioEntrada: number | undefined;
  function ajustar() {
    const w = canvas.clientWidth, h = Math.max(1, canvas.clientHeight), ratio = w / h;
    redimensionar();
    cam.left = -5 * ratio; cam.right = 5 * ratio;
    const vertical = ratio <= 1.15;
    const cima = vertical ? 1.4 : -.18;

    const radio = Math.max(vertical ? 3.55 : 5.3, ratio * 5.55);
    // Reservar espacio bajo el punto para la tarjeta vertical y el pulso.
    alturaOrigen = Math.max(.69, 1 - (vertical ? 1.65 : 2.4) / radio);
    globo.scale.setScalar(radio / 2.065);
    const alcance = Math.max(15, radio * 1.6);
    cam.position.z = alcance + 1;
    cam.near = .2;
    cam.far = cam.position.z + alcance;
    cam.updateProjectionMatrix();
    alturaGlobo = cima - radio;
    const tam = Math.min((4.48 - cima) / 1.235, ratio * (vertical ? 7.1 : 2.52));
    pivote.scale.setScalar(tam);
    // Dejar sitio a la cola en vertical sin invadir la tarjeta lateral.
    espacio = Math.min(.81, .52 + .32 * (5 * ratio / tam - .5));
    escalaPerro = Math.min(.45, .29 + .2 * (5 * ratio / tam - .5));
    desplazamiento = Math.max(0, espacio + escalaPerro * 1.15 - 5 * ratio / tam);
    alturaSanta = cima + .546 * tam;
    niebla.position.set(0, cima - .005 * tam, tam);
    niebla.scale.set(tam * 2.65, tam * .63, 1);
    oro.position.set(-tam * .48, cima - .3, tam * .99);
    oro.intensity = tam * tam * 1.25;
    faros.material.size = Math.max(3, Math.min(w, h) * .007);
    escala = Math.max(13, Math.min(24, h * .028)) * 10 / (h * globo.scale.x);
  }
  const observer = new ResizeObserver(ajustar);
  observer.observe(canvas); ajustar();
  let sonrisa = 0;
  let t = 0, prev = performance.now();
  // El eje Y de la cámara corta la esfera por encima del ecuador.
  // Girar también en latitud para que la ciudad activa quede en la parte visible.
  const inclinacion = (lat: number) => lat * rad - Math.asin(alturaOrigen);
  let giro = -(estado().actual?.lng ?? 0) * rad - .3;
  globo.rotation.x = inclinacion(estado().actual?.lat ?? 0);
  let activa = estado().actual?.id, inicio = 0;
  let avisoListo = 0;
  function dibujar(now: number) {
    const carta = estado();
    const delta = Math.max(0, (now - prev) / 1000);
    const dt = Math.min(delta, 0.05);
    prev = now;
    // Tras el telón basta con tenerla lista: no compite por la GPU con el trineo.
    if (carta.oculta && fotogramas >= 2) return;
    if (!carta.pausa) t += dt;
    niebla.material.uniforms.tiempo.value = t;
    const cambio = activa !== carta.actual?.id;
    if (cambio) {
      activa = carta.actual?.id;
      inicio = t;
    }
    // El arco activo pasa por el hemisferio visible sin saltar en el antimeridiano.
    const objetivo = -(carta.actual?.lng ?? 0) * rad + .33 * Math.sin((t - inicio) * .26 - 1.1);
    const diferencia = objetivo - giro;
    const avance = carta.pausa ? (cambio ? 1 : 0) : 1 - Math.exp(-dt * 1.85);
    giro += Math.atan2(Math.sin(diferencia), Math.cos(diferencia)) * avance;
    globo.rotation.x += (inclinacion(carta.actual?.lat ?? 0) - globo.rotation.x) * avance;
    mundo.rotation.y = giro;
    mundo.getWorldQuaternion(inversa).invert();
    // Sincronizar la entrada con el iris incluso si se pierden cuadros al abrir.
    if (!carta.oculta && entrada < 1) {
      inicioEntrada ??= now;
      entrada = Math.min(1, (now - inicioEntrada) / 1600);
    }
    if (!carta.oculta && calidad.medir(delta * 1000, now, maxima)) redimensionar();
    const salida = (1 - T.MathUtils.smootherstep(entrada, .15, 1)) * pivote.scale.x;
    globo.position.y = alturaGlobo - 2.2 * (1 - T.MathUtils.smootherstep(entrada, 0, .7));
    pivote.position.y = alturaSanta - 1.5 * salida;
    const meta = carta.expresion === "smile" ? 1 : 0;
    sonrisa = carta.pausa ? meta : T.MathUtils.damp(sonrisa, meta, 5, dt);
    santa.animar(t, pivote.scale.x, sonrisa, carta.asentimiento);
    const destino = carta.blacky ? 1 : 0;
    if (reducir.matches) presencia = destino;
    else if (presencia !== destino) {
      presencia = T.MathUtils.clamp(presencia + (destino ? dt / 1.05 : -dt / .85), 0, 1);
    }
    const entradaPerro = T.MathUtils.smootherstep(presencia, 0, 1);
    const tam = pivote.scale.x;
    pivote.position.x = tam * (.013 * Math.sin(t * .69) + desplazamiento * entradaPerro);
    perro.visible = presencia > 0;
    if (perro.visible) {
      const ritmo = reducir.matches ? 0 : t;
      const x = (desplazamiento - espacio) * tam;
      const radio = globo.scale.x * 2.065;
      const horizonte = globo.position.y + Math.sqrt(Math.max(0, radio * radio - x * x));
      const lado = escalaPerro * tam;
      perro.scale.setScalar(lado * (.72 + .28 * entradaPerro));
      perro.position.set(x, horizonte + lado * (-1.7 + 1.58 * entradaPerro + .025 * Math.sin(ritmo * 4)), 0);
      perro.rotation.y = .49;
      blacky.cabeza.rotation.set(-.09 - .13 * sonrisa, -.42 + .24 * sonrisa, .1 * Math.sin(ritmo * 2));
      blacky.cola.rotation.set(.75, (.64 + .22 * sonrisa) * Math.sin(ritmo * 12), 0);
      blacky.punta.rotation.set(.45, .36 * Math.sin(ritmo * 12 - .65), 0);
      blacky.lengua.rotation.x = .1 * Math.sin(ritmo * 6);
    }
    pivote.rotation.set(.07 + .045 * Math.sin(t * 1.65), .13 * Math.sin(t * .53 + .8), .025 * Math.sin(t * .77));
    polo.scale.setScalar(.21 + .03 * Math.sin(t * 3));
    viajes.forEach(v => v.animar(t, carta));
    renderer.clear();
    renderer.render(fondo, cam);
    renderer.clearDepth();
    renderer.render(escena, cam);
    if (++fotogramas === 2) avisoListo = window.setTimeout(alListo, 0);
  }
  // Preparar los programas por etapas mientras el telón cubre el globo.
  let desmontado = false;
  async function iniciar() {
    if (estado().oculta && !reducir.matches) {
      try {
        await renderer.compileAsync(fondo, cam);
        if (desmontado) return;
        await renderer.compileAsync(escena, cam);
      } catch { /* El primer render compila lo que falte. */ }
    }
    if (!desmontado) renderer.setAnimationLoop(dibujar);
  }
  void iniciar();
  return { repartir, limpiar() {
    desmontado = true;
    clearTimeout(avisoListo);
    observer.disconnect(); renderer.setAnimationLoop(null);
    liberarMallas([escena, fondo, sobre]);
    voxels.dispose(); halo.dispose(); aurora.dispose(); renderer.dispose();
  } };
}
