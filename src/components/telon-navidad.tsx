import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { useLanguage } from "@/components/language";
import { cieloNavidad } from "@/components/cielo-navidad";

/**
 * `cierra`: el iris cubre la aldea y pasa el trineo · `abre`: descubre la escena de Navidad.
 * Con movimiento reducido no hay telón: `cruza` espera a que la escena esté dibujada y `funde` la muestra.
 */
export type FaseTelon = "" | "cierra" | "abre" | "cruza" | "funde";

/** Vuelo del trineo, en ms desde que empieza a cerrarse el círculo. */
const SALIDA_MS = 1150, VUELO_MS = 3300;
/** Modo foto: el trineo entra hasta el centro, se queda flotando y sale justo antes de que se abra el telón. */
const LLEGADA_MS = 2600, PARTIDA_MS = 1900, MARGEN_MS = 200;
const RAFAGA_MS = 11000, CAIDA_MS = 3850, TITULO_MS = 15000, TITULO_LISTO_MS = 3900;
/** Escritura del título: empieza con el círculo ya cerrado y la pluma avanza a velocidad constante. */
const PLUMA_MS = 1500, TRAZO_MS = 1600;

/** Recorrido en diagonal (vw, vh) para t de 0 a 1. Pasa por el centro y allí frena un poco para lucirse. */
function ruta(t: number) {
  const p = t + .5 * Math.sin(2 * Math.PI * t) / (2 * Math.PI);
  return { x: -45 + 190 * p, y: 81 - 72 * p - 9 * Math.sin(Math.PI * p) };
}

const giroEn = (t: number) => -15 + 5 * Math.cos(Math.PI * t);
/** Tramos del vuelo: qué parte de la ruta recorre cada uno, cuándo y con qué ritmo. */
type Tramo = { desde: number; hasta: number; inicio: number; dura: number; ritmo: (u: number) => number };
const tramos = (foto?: number): Tramo[] => foto ? [
  { desde: 0, hasta: .5, inicio: SALIDA_MS, dura: LLEGADA_MS, ritmo: u => 1 - (1 - u) ** 2.4 },
  { desde: .5, hasta: 1, inicio: foto - MARGEN_MS - PARTIDA_MS, dura: PARTIDA_MS, ritmo: u => u ** 2.2 },
] : [{ desde: 0, hasta: 1, inicio: SALIDA_MS, dura: VUELO_MS, ritmo: u => u }];

/** Pinta por adelantado el cielo y el trineo, mientras suenan las campanadas. */
export async function prepararTelon(vivo: boolean) {
  cieloNavidad();
  return (await import("./trineo-voxel")).trineoPintado(vivo);
}

const azar = (n: number) => { const s = Math.sin(n) * 43758.5453; return s - Math.floor(s); };
type Estilo = CSSProperties & Record<`--${string}`, string | number>;
const estrellas: Estilo[] = Array.from({ length: 30 }, (_, i) => ({
  left: `${(azar(i * 12.9 + 1) * 100).toFixed(1)}%`, top: `${(azar(i * 78.2 + 4) * 74).toFixed(1)}%`,
  "--lado": `${8 + i * 7 % 4 * 5}px`, "--ritmo": `${1.7 + i % 5 * .55}s`, "--fase": `${-(i * .73) % 4}s`,
}));
/** Tres profundidades de nieve fina. Mosaicos grandes con copos al azar para que no se note la repetición. */
const nevada: Estilo[] = [[340, 26, .7, 12, .55], [470, 24, 1.1, 10, .75], [610, 16, 1.7, 8, .85]].map(([paso, copos, radio, segundos, opacity], capa) => ({
  opacity, "--paso": `${paso}px`, "--vaiven": `${8 + capa * 7}px`, animationDuration: `${segundos}s,${5 + capa * 1.7}s`,
  backgroundImage: Array.from({ length: copos }, (_, i) => {
    const n = capa * 100 + i + 1, r = radio * (.7 + azar(n * 9.7) * .6);
    return `radial-gradient(circle at ${(3 + azar(n * 12.9) * 94).toFixed(1)}% ${(3 + azar(n * 78.2) * 94).toFixed(1)}%,#f4f9ff ${r.toFixed(2)}px,transparent ${(r * 1.7).toFixed(2)}px)`;
  }).join(","),
}));
/** Cada chispa queda suspendida donde pasó el patín del trineo y luego cae y se apaga. */
const chispa = (i: number, t: number, espera: number): Estilo => {
  const { x, y } = ruta(t);
  return {
    left: `calc(${x.toFixed(2)}vw - var(--trineo) * ${(.31 + azar(i * 12.9) * .14).toFixed(3)})`,
    top: `calc(${y.toFixed(2)}vh + var(--trineo) * ${(.12 + azar(i * 78.2) * .12).toFixed(3)})`,
    "--lado": `${(4 + azar(i * 37.7) ** 2 * 9).toFixed(1)}px`, "--espera": `${Math.round(espera)}ms`,
    "--deriva": `${((azar(i * 93.9) - .7) * 5).toFixed(2)}rem`, "--caida": `${(1 + azar(i * 51.3) * 4).toFixed(2)}rem`,
    "--tono": i % 4 ? "#ffcf5c" : "#fff4cf",
  };
};
/** Estela del vuelo, en el tramo en que la popa está a la vista. */
const estela = (foto?: number) => tramos(foto).flatMap(({ desde, hasta, inicio, dura, ritmo }, k) => {
  const n = foto ? 65 : 130;
  return Array.from({ length: n }, (_, i) => {
    // Repartidas por distancia: el instante se busca invirtiendo el ritmo del tramo.
    const t = Math.max(desde, .2) + (hasta - Math.max(desde, .2)) * (i + .5) / n, meta = (t - desde) / (hasta - desde);
    let a = 0, b = 1;
    for (let v = 0; v < 14; v++) { const m = (a + b) / 2; if (ritmo(m) < meta) a = m; else b = m; }
    return chispa(k * n + i, t, inicio + a * dura);
  });
});
/** Polvo de oro que suelta la pluma: cada mota nace cuando el destello pasa por su sitio. */
const polvo: Estilo[] = Array.from({ length: 44 }, (_, i) => {
  const x = .03 + .94 * (i + azar(i * 7.7)) / 44;
  return {
    left: `${(x * 100).toFixed(1)}%`, top: `${(28 + azar(i * 23.1) * 45).toFixed(1)}%`,
    "--lado": `${(3 + azar(i * 41.9) ** 2 * 5).toFixed(1)}px`, "--espera": `${Math.round(PLUMA_MS + x * TRAZO_MS)}ms`,
    "--vida": `${Math.round(1100 + azar(i * 13.7) * 900)}ms`, "--deriva": `${((azar(i * 67.3) - .6) * 3).toFixed(2)}rem`,
    "--caida": `${(2.5 + azar(i * 29.9) * 4).toFixed(2)}rem`, "--tono": i % 3 ? "#ffcf5c" : "#fff4cf",
  };
});
/** Mientras el trineo flota, las chispas siguen saliendo de la popa y el viento las arrastra hacia atrás. */
const flotantes = (foto: number): Estilo[] => Array.from({ length: 84 }, (_, i) => {
  const vida = 3000 + azar(i * 5.3) * 1400, espera = SALIDA_MS + LLEGADA_MS * .7 + azar(i * 17.1) * vida;
  return {
    ...chispa(500 + i, .5, espera), "--lado": `${(5 + azar(i * 37.7) ** 2 * 10).toFixed(1)}px`, "--vida": `${Math.round(vida)}ms`,
    "--veces": Math.max(1, Math.floor((foto - MARGEN_MS - PARTIDA_MS - espera) / vida) + 1),
    "--deriva": `${(-9 - azar(i * 93.9) * 25).toFixed(1)}vw`, "--caida": `${(5 + azar(i * 51.3) * 15).toFixed(1)}vh`,
  };
});
/** Ráfagas de paquetes que saltan del saco cada once segundos. Solo empiezan las que caben antes de la salida. */
const paquetes = (foto: number): Estilo[] => {
  const inicio = SALIDA_MS + LLEGADA_MS + 1200, libre = foto - MARGEN_MS - PARTIDA_MS - inicio - CAIDA_MS - 900;
  if (libre < 0) return [];
  return Array.from({ length: 9 }, (_, i) => {
    const lejos = -27 + i * 4.4 + azar(i * 8.3) * 3;
    return {
      backgroundImage: `var(--regalo-${i % 4})`, "--lado": `${(2.1 + azar(i * 21.7) * 1.5).toFixed(2)}rem`,
      "--espera": `${Math.round(inicio + azar(i * 31.1) * 900)}ms`, "--vida": `${RAFAGA_MS}ms`, "--veces": Math.floor(libre / RAFAGA_MS) + 1,
      "--x": `${lejos.toFixed(1)}vw`, "--salto": `${(-7 - azar(i * 44.9) * 7).toFixed(1)}vh`, "--fondo": `${(30 + azar(i * 63.7) * 18).toFixed(1)}vh`,
      "--giro": `${Math.round((azar(i * 71.3) - .5) * 260)}deg`,
    };
  });
};

export function TelonNavidad({ fase, foto }: {
  fase: "cierra" | "abre";
  /** Modo foto: ms desde que empieza a cerrarse el telón hasta que se abre. */
  foto?: number;
}) {
  const { t } = useLanguage();
  const cielo = useRef<HTMLDivElement>(null);
  const trineo = useRef<HTMLDivElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const nodo = trineo.current!, fondo = cielo.current!;
    fondo.append(cieloNavidad());
    const lista = tramos(foto);
    const vuelos = lista.map(({ desde, hasta, inicio, dura, ritmo }, k) => nodo.animate(Array.from({ length: 31 }, (_, n) => {
      const t = desde + (hasta - desde) * ritmo(n / 30), { x, y } = ruta(t);
      return { transform: `translate(${x}vw,${y}vh) translate(-50%,-50%) rotate(${giroEn(t)}deg)` };
    }), { duration: dura, delay: inicio, fill: k ? "forwards" : "both" }));
    let activo = true;
    const puestos: HTMLCanvasElement[] = [];
    prepararTelon(Boolean(foto)).then(({ cuadros, ciclo, regalos, nariz }) => {
      if (!activo) return;
      nodo.style.setProperty("--nariz-x", nariz.x + "%");
      nodo.style.setProperty("--nariz-y", nariz.y + "%");
      regalos.forEach((url, i) => nodo.parentElement!.style.setProperty(`--regalo-${i}`, `url(${url})`));
      puestos.push(...cuadros);
      cuerpo.current!.prepend(...cuadros);
      // Cada lienzo se ve solo durante su parte del ciclo.
      const n = cuadros.length, base = document.timeline.currentTime;
      // Intercambiar la opacidad por reloj evita los huecos entre keyframes coincidentes:
      // con carga alta, esos huecos dejaban todos los cuadros transparentes por un instante.
      let raf = 0;
      const mostrarCuadro = (ahora: number) => {
        const indice = Math.floor((((ahora - Number(base)) % ciclo) + ciclo) % ciclo / ciclo * n);
        cuadros.forEach((lienzo, k) => { lienzo.style.opacity = k === indice ? "1" : "0"; });
        raf = requestAnimationFrame(mostrarCuadro);
      };
      mostrarCuadro(Number(base));
      const detener = () => cancelAnimationFrame(raf);
      // Se registra con el resto de animaciones para compartir el ciclo de limpieza.
      vuelos.push({ cancel: detener } as Animation);
    }).catch(() => { /* Sin WebGL quedan el cielo, las chispas y el título. */ });
    return () => { activo = false; vuelos.forEach(v => v.cancel()); puestos.forEach(c => c.remove()); fondo.replaceChildren(); };
  }, [foto]);
  const chispas = useMemo(() => estela(foto), [foto]);
  const vivas = useMemo(() => foto ? { chispas: flotantes(foto), paquetes: paquetes(foto) } : undefined, [foto]);
  // El título acaba siempre a la vista: el ciclo se ajusta para caber un número entero de veces.
  const libre = (foto ?? 0) - TITULO_LISTO_MS, veces = Math.round(libre / TITULO_MS);
  const ciclo: Estilo | undefined = veces > 0 ? { "--ciclo": `${Math.round(libre / veces)}ms`, "--veces": veces, "--espera": `${TITULO_LISTO_MS}ms` } : undefined;
  const [saludo, ...resto] = t("¡Feliz Navidad!").split(" ");
  const letras = <span className="telon-letras">{saludo} <em>{resto.join(" ")}</em></span>;
  const pluma: Estilo = { "--pluma": `${PLUMA_MS}ms`, "--trazo": `${TRAZO_MS}ms` };
  return (
    <div className="telon-navidad" data-fase={fase} data-foto={foto ? "" : undefined}>
      <div className="telon-noche">
        <div ref={cielo} className="telon-cielo" />
        <div className="telon-aurora" /><div className="telon-aurora" />
        <div className="telon-fondo" />
        {estrellas.map((estilo, i) => <i key={i} className="telon-estrella" style={estilo} />)}
        {foto && <div className="telon-halo" />}
        {nevada.map((estilo, i) => <div key={i} className="telon-nieve" style={estilo} />)}
      </div>
      <div className="telon-borde" aria-hidden="true" />
      <div className="telon-vuelo" aria-hidden="true">
        {chispas.map((estilo, i) => <i key={i} style={estilo} />)}
        {vivas?.chispas.map((estilo, i) => <i key={i} className="telon-flotante" style={estilo} />)}
        {/* Detrás del trineo, para no tapar a Santa */}
        {vivas?.paquetes.map((estilo, i) => <i key={i} className="telon-paquete" style={estilo} />)}
        <div ref={trineo} className="telon-trineo"><div ref={cuerpo}><b /></div></div>
      </div>
      <div className="telon-titulo" role="status" style={pluma}>
        <div data-ciclo={ciclo ? "" : undefined} style={ciclo}>
          <p>
            <span className="telon-escrito">{letras}</span>
            <span className="telon-reflejo" aria-hidden="true">{letras}</span>
            <span className="telon-pluma" aria-hidden="true"><b /></span>
            {polvo.map((estilo, i) => <i key={i} className="telon-polvo" style={estilo} />)}
          </p>
          <hr aria-hidden="true" />
          <small>{t("25 de diciembre · Polo Norte")}</small>
        </div>
      </div>
    </div>
  );
}
