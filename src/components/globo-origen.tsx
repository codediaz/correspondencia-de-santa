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
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const ajustar = () => ajustarRenderVoxel(renderer, canvas);
  const medidas = new ResizeObserver(ajustar);
  medidas.observe(canvas);
  ajustar();
  const reducir = matchMedia("(prefers-reduced-motion: reduce)");
  const escena = new T.Scene();
  const camara = new T.OrthographicCamera(-2.8, 2.8, 2.8, -2.8, .1, 30);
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
  let giro = .55, altura = .29, automatico = true;
  let arrastre: { x: number; y: number } | null = null;
  function localizar(destino: Destino) {
    automatico = !destino;
    arco.visible = origen.visible = !!destino;
    if (!destino) return;
    const { lat, lng } = destino;
    giro = -lng * rad;
    altura = Math.max(.04, (lat * .62 + 10) * rad);
    origen.position.copy(punto(lat, lng, 2.13));
    const ruta = new T.CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => {
      const f = i / 40, curva = Math.sin(Math.PI * f);
      return punto(lat + (90 - lat) * f, lng + 22 * curva, 2.14 + .45 * curva);
    }));
    arco.geometry.dispose();
    arco.geometry = new T.TubeGeometry(ruta, 48, .017, 5, false);
  }
  function girar(dx: number, dy: number) {
    automatico = false;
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
    const dt = Math.min(.1, (ahora - anterior) / 1000);
    anterior = ahora;
    const onda = reducir.matches ? 0 : Math.sin(ahora * .004);
    if (automatico && !reducir.matches) giro += .15 * dt;
    const paso = reducir.matches ? 1 : 1 - Math.exp(-dt * (arrastre ? 18 : 4.8));
    const delta = giro - mundo.rotation.y;
    mundo.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * paso;
    inclinacion.rotation.x += (altura - inclinacion.rotation.x) * paso;
    origen.scale.setScalar(.137 + onda * .035);
    norte.scale.setScalar(.16 - onda * .012);
    renderer.render(escena, camara);
  });
  return {
    localizar,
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

export default function GloboOrigen({ destino }: { destino: Destino }) {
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
    globo.current?.localizar(lat !== undefined && lng !== undefined ? { lat, lng } : null);
  }, [lat, lng, movil]);
  const planeta = <canvas className="globo-origen" ref={canvas} tabIndex={0}
    aria-label={locale === "es" ? "Ruta al Polo Norte. Arrastra o usa las flechas para girar el globo." : "Route to the North Pole. Drag or use the arrow keys to rotate the globe."} />;
  return movil ? planeta : createPortal(planeta, document.body);
}
