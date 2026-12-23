"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import * as T from "three";
import { pantallaMovil } from "@/lib/pantalla";
import { useLanguage } from "./language";
import { punto, texturaHalo, tierraVoxel } from "./tierra-voxel";
import { ajustarRenderVoxel } from "./materiales-voxel";

type Destino = { lat: number; lng: number } | null;
const rad = Math.PI / 180;
const esMovil = () => matchMedia(pantallaMovil).matches;
function observarPantalla(cambio: () => void) {
  const media = matchMedia(pantallaMovil);
  media.addEventListener("change", cambio);
  return () => media.removeEventListener("change", cambio);
}

function montarGlobo(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: "high-performance", alpha: true, antialias: true });
  const ajustar = () => ajustarRenderVoxel(renderer, canvas);
  const medidas = new ResizeObserver(ajustar);
  medidas.observe(canvas);
  ajustar();
  const reducir = matchMedia("(prefers-reduced-motion: reduce)");
  const escena = new T.Scene();
  const camara = new T.OrthographicCamera(-2.8, 2.8, 2.8, -2.8, .2, 14);
  camara.position.z = 10;
  const inclinacion = new T.Group(), mundo = new T.Group();
  const sol = new T.DirectionalLight(0xfff4d3, 2.4);
  sol.position.set(-4, 5, 4);
  const borde = new T.DirectionalLight(0x75efed, 2.1);
  borde.position.set(4, 1, -1);
  escena.add(inclinacion, sol, borde, new T.HemisphereLight(0xc2e9ff, 0x6373ba, 1.65));
  inclinacion.add(mundo);
  const cubo = new T.BoxGeometry(), tierra = tierraVoxel(cubo);
  mundo.add(tierra);
  const halo = texturaHalo();
  function luz(color: number) {
    const foco = new T.Mesh(cubo, new T.MeshBasicMaterial({ color }));
    const brillo = new T.Sprite(new T.SpriteMaterial({ map: halo, depthWrite: false }));
    foco.add(brillo);
    brillo.scale.setScalar(6);
    mundo.add(foco);
    return foco;
  }
  const norte = luz(0xfff8c2), origen = luz(0xffbf36);
  norte.position.set(0, 2.14, 0);
  const arco = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({
    color: 0xffdd84, transparent: true, opacity: .8, depthWrite: false,
  }));
  mundo.add(arco);
  // Ondas de luz que recorren la superficie mientras se busca la ubicación, y una sobre el pin al encontrarla.
  const aro = new T.TorusGeometry(1, .03, 6, 56), frente = new T.Vector3(0, 0, 1);
  const ondas = [0, 1].map(() => {
    const malla = new T.Mesh(aro, new T.MeshBasicMaterial({ color: 0xffc83d, transparent: true, depthWrite: false }));
    malla.visible = false;
    mundo.add(malla);
    return { malla, centro: new T.Vector3(), edad: 1 };
  });
  function lanzar(onda: (typeof ondas)[number], centro: T.Vector3) {
    onda.centro.copy(centro).normalize();
    onda.malla.quaternion.setFromUnitVectors(frente, onda.centro);
    onda.edad = 0;
  }
  /** Un punto cualquiera de la cara visible, en coordenadas del planeta. */
  function puntoVisible() {
    inclinacion.updateMatrixWorld(true);
    return mundo.worldToLocal(new T.Vector3((Math.random() - .5) * 1.5, (Math.random() - .5) * 1.3, 1.5));
  }
  let buscando = false, velocidad = .15, espera = 0, ritmo = 4.8;
  let giro = .55, altura = .29, automatico = true;
  let arrastre: { x: number; y: number } | null = null;
  function localizar(destino: Destino) {
    automatico = !destino;
    arco.visible = origen.visible = !!destino;
    if (!destino) return;
    const { lat, lng } = destino;
    giro = -lng * rad;
    altura = Math.max(.04, (lat * .62 + 10) * rad);
    origen.position.copy(punto(lat, lng, 2.134));
    const ruta = new T.CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => {
      const f = i / 40, curva = Math.sin(Math.PI * f);
      return punto(lat + (90 - lat) * f, lng + 22 * curva, 2.14 + .45 * curva);
    }));
    arco.geometry.dispose();
    arco.geometry = new T.TubeGeometry(ruta, 48, .017, 5, false);
  }
  let previo: Destino = null;
  function buscar(activo: boolean, destino: Destino) {
    // Si la búsqueda falla se vuelve al destino que ya había, sin celebrarlo.
    const encontrado = buscando && !activo && !!destino && (destino.lat !== previo?.lat || destino.lng !== previo?.lng);
    if (!buscando) previo = destino;
    buscando = activo;
    localizar(activo ? null : destino);
    // Al salir de la búsqueda el globo viaja más despacio hasta el pin.
    ritmo = encontrado ? 2.4 : 4.8;
    if (activo) { espera = 0; altura = .29; }
    else for (const o of ondas) o.edad = 1;
    if (encontrado && !reducir.matches) lanzar(ondas[0], origen.position);
  }
  function girar(dx: number, dy: number) {
    automatico = false;
    ritmo = 4.8;
    giro += dx;
    altura = T.MathUtils.clamp(altura + dy, -1.35, 1.35);
  }
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    arrastre = { x: e.clientX, y: e.clientY };
  };
  canvas.onpointermove = e => {
    if (!arrastre || !canvas.hasPointerCapture(e.pointerId)) return;
    const factor = 4 / canvas.clientWidth;
    girar((e.clientX - arrastre.x) * factor, (e.clientY - arrastre.y) * factor);
    arrastre = { x: e.clientX, y: e.clientY };
  };
  canvas.onlostpointercapture = () => { arrastre = null; };
  canvas.onkeydown = e => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    girar(e.key === "ArrowLeft" ? -.25 : e.key === "ArrowRight" ? .25 : 0,
      e.key === "ArrowUp" ? -.18 : e.key === "ArrowDown" ? .18 : 0);
  };
  let anterior = performance.now();
  renderer.setAnimationLoop(ahora => {
    // El primer fotograma puede llevar una hora anterior al montaje: sin tope inferior, el globo saldría disparado.
    const dt = Math.min(.1, Math.max(0, (ahora - anterior) / 1000));
    anterior = ahora;
    const onda = reducir.matches ? 0 : Math.sin(ahora * .004);
    velocidad += ((buscando ? 1.15 : .15) - velocidad) * (1 - Math.exp(-dt * 3));
    if (automatico && !reducir.matches) giro += velocidad * dt;
    espera -= dt;
    if (buscando && !reducir.matches && espera <= 0) {
      const libre = ondas.find(o => o.edad >= 1);
      if (libre) { lanzar(libre, puntoVisible()); espera = .75; }
    }
    for (const o of ondas) {
      o.edad = Math.min(1, o.edad + dt / 1.5);
      o.malla.visible = o.edad < 1;
      // Círculo que se abre sobre la esfera: el radio crece y el plano se hunde siguiendo la curvatura.
      const angulo = .06 + .72 * (1 - (1 - o.edad) ** 2);
      o.malla.position.copy(o.centro).multiplyScalar(2.1 * Math.cos(angulo));
      o.malla.scale.setScalar(2.1 * Math.sin(angulo));
      o.malla.material.opacity = .95 * (1 - o.edad);
    }
    const paso = reducir.matches ? 1 : 1 - Math.exp(-dt * (arrastre ? 18 : ritmo));
    const delta = giro - mundo.rotation.y;
    mundo.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * paso;
    inclinacion.rotation.x += (altura - inclinacion.rotation.x) * paso;
    origen.scale.setScalar(.137 + onda * .035);
    norte.scale.setScalar(.16 - onda * .012);
    renderer.render(escena, camara);
  });
  return {
    buscar,
    limpiar() {
      medidas.disconnect();
      renderer.setAnimationLoop(null);
      canvas.onpointerdown = canvas.onpointermove = canvas.onlostpointercapture = canvas.onkeydown = null;
      escena.traverse(objeto => {
        if (objeto instanceof T.Mesh || objeto instanceof T.Sprite) {
          objeto.geometry.dispose();
          objeto.material.dispose();
        }
      });
      tierra.dispose();
      halo.dispose();
      renderer.dispose();
    },
  };
}

export default function GloboOrigen({ destino, buscando }: { destino: Destino; buscando: boolean }) {
  const { locale } = useLanguage();
  const movil = useSyncExternalStore(observarPantalla, esMovil, () => true);
  const canvas = useRef<HTMLCanvasElement>(null);
  const globo = useRef<ReturnType<typeof montarGlobo> | null>(null);
  const lat = destino?.lat, lng = destino?.lng;
  useEffect(() => {
    const nodo = canvas.current!;
    try {
      globo.current = montarGlobo(nodo);
    } catch {
      nodo.hidden = true;
      return;
    }
    return () => { globo.current?.limpiar(); globo.current = null; };
  }, [movil]);
  useEffect(() => {
    globo.current?.buscar(buscando, lat !== undefined && lng !== undefined ? { lat, lng } : null);
  }, [lat, lng, buscando, movil]);
  const planeta = <canvas className="globo-origen" ref={canvas} tabIndex={0}
    aria-label={locale === "es" ? "Ruta al Polo Norte. Arrastra o usa las flechas para girar el globo." : "Route to the North Pole. Drag or use the arrow keys to rotate the globe."} />;
  return movil ? planeta : createPortal(planeta, document.body);
}
