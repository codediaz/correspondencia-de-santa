import * as T from "three";
import type { Franja } from "@/lib/hora-polar";

type Ambiente = {
  /** Niebla y línea del horizonte: comparten color para que la nieve se funda con el cielo. */
  horizonte: string;
  /** Bóveda con degradado; sin ella el cielo es el color liso del horizonte. */
  boveda?: { medio: string; alto: string; halo: string; fuerza: number; altura?: number };
  cielo: string; suelo: string; difusa: number;
  sol: string; intensidad: number; posicion: [number, number, number];
  contraluz: number;
  /** Luz fría rasante que recorta las siluetas contra la nieve. */
  contorno: number;
  brilloNieve: string;
  /** Encendido de faroles, ventanas y guirnaldas, de 0 a 1. */
  faroles: number;
};

export const ambientes: Record<Franja, Ambiente> = {
  noche: {
    horizonte: "#253751",
    cielo: "#f3eceb", suelo: "#6b6390", difusa: 1.65,
    sol: "#ffe1bc", intensidad: 2.05, posicion: [-28, 49, 42],
    contraluz: .62, contorno: .7, brilloNieve: "#2b3a52", faroles: 1,
  },
  amanecer: {
    horizonte: "#e3d3ec",
    boveda: { medio: "#b3c1ef", alto: "#7fb2e8", halo: "#ffd9cf", fuerza: .7 },
    cielo: "#e6e4ff", suelo: "#a99fc4", difusa: 1.75,
    sol: "#ffdccb", intensidad: 1.7, posicion: [48, 26, 38],
    contraluz: .5, contorno: .6, brilloNieve: "#2f3450", faroles: .3,
  },
  dia: {
    horizonte: "#b5dbf6",
    boveda: { medio: "#62aeeb", alto: "#2b7bd0", halo: "#ffffff", fuerza: .35 },
    cielo: "#e4f1ff", suelo: "#a9bcd2", difusa: 1.9,
    sol: "#fff8ea", intensidad: 2.5, posicion: [-30, 52, 36],
    contraluz: .5, contorno: .45, brilloNieve: "#26364a", faroles: 0,
  },
  atardecer: {
    horizonte: "#ffc181",
    boveda: { medio: "#ee8178", alto: "#383578", halo: "#ffdb90", fuerza: .68, altura: .09 },
    cielo: "#b9c4ff", suelo: "#8979ac", difusa: 1.58,
    sol: "#ffb474", intensidad: 2.85, posicion: [-64, 15, 28],
    contraluz: .42, contorno: .65, brilloNieve: "#603c4b", faroles: .72,
  },
};

/** Bóveda que acompaña a la cámara. La vista principal solo muestra unos grados sobre el horizonte. */
export function bovedaPolar() {
  const material = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthTest: false,
    uniforms: {
      uHorizonte: { value: new T.Color() }, uMedio: { value: new T.Color() }, uAlto: { value: new T.Color() },
      uHalo: { value: new T.Color() }, uFuerza: { value: 0 }, uAltura: { value: .3 },
    },
    vertexShader: `
      varying vec3 vDireccion;
      void main() {
        vDireccion = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform vec3 uHorizonte; uniform vec3 uMedio; uniform vec3 uAlto; uniform vec3 uHalo; uniform float uFuerza; uniform float uAltura;
      varying vec3 vDireccion;
      void main() {
        vec3 d = normalize(vDireccion);
        vec3 c = mix(uHorizonte, uMedio, smoothstep(-.09, .05, d.y));
        c = mix(c, uAlto, smoothstep(.02, uAltura, d.y));
        vec2 lejos = vec2(atan(d.x, -d.z) + .5, (d.y - .04) * 3.);
        c = mix(c, uHalo, uFuerza * exp(-dot(lejos, lejos) * 9.) * smoothstep(-.02, .03, d.y));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const malla = new T.Mesh(new T.SphereGeometry(100, 32, 24), material);
  malla.renderOrder = -1;
  malla.frustumCulled = false;
  malla.onBeforeRender = (_r, _e, camara) => {
    malla.matrixWorld.copyPosition(camara.matrixWorld);
    malla.modelViewMatrix.multiplyMatrices(camara.matrixWorldInverse, malla.matrixWorld);
  };
  return {
    malla,
    pintar(visible: boolean, cielo: { horizonte: T.Color; medio: T.Color; alto: T.Color; halo: T.Color; fuerza: number; altura: number }) {
      malla.visible = visible;
      if (!visible) return;
      const u = material.uniforms;
      u.uHorizonte.value.copy(cielo.horizonte);
      u.uMedio.value.copy(cielo.medio);
      u.uAlto.value.copy(cielo.alto);
      u.uHalo.value.copy(cielo.halo);
      u.uFuerza.value = cielo.fuerza;
      u.uAltura.value = cielo.altura;
    },
  };
}
