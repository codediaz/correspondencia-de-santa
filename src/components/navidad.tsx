"use client";

import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Luz } from "@/lib/origen";
import { useLanguage } from "./language";
import { montar } from "./globo";
import { Bandera } from "./bandera";
import { largoDe, REPOSO_MS, tiempoDeDesplazamiento, tiempoDeLectura } from "@/lib/lectura";

function ejemplos(en: boolean): Luz[] {
  return [
    { nombre: "Luna", ciudad: "Guayaquil", pais: "EC", lat: -2.196, lng: -79.886, mensaje: en ? "Dear Santa, I wish for a big table where my whole family can sit together." : "Querido Santa, deseo una mesa grande donde podamos sentarnos todos en familia." },
    { nombre: "Leo", ciudad: "Madrid", pais: "ES", lat: 40.42, lng: -3.7, mensaje: en ? "Please bring a little snow so my sister and I can make a snowman!" : "¡Trae un poquito de nieve para hacer un muñeco con mi hermana!" },
    { nombre: "Mia", ciudad: "Tokyo", pais: "JP", lat: 35.7, lng: 139.7, mensaje: en ? "Thank you for the stories. I’m learning to read them to my brother." : "Gracias por los cuentos. Estoy aprendiendo a leérselos a mi hermano." }
  ].map((c, i) => ({ ...c, id: String(i), createdAt: "", mensajero: "Rodolfo", locale: en ? "en-US" : "es" }));
}

/** Cada cuánto se buscan cartas recién enviadas. */
const CONSULTA_MS = 5000;

/** Reduce la letra lo justo para que la carta quepa entera, sin bajar de un tamaño legible. */
function ajustarLetra(hoja: HTMLElement) {
  const texto = hoja.querySelector("p")!;
  texto.style.fontSize = "";
  let letra = parseFloat(getComputedStyle(texto).fontSize);
  const minima = Math.min(letra, Math.max(15, letra * .7));
  while (hoja.scrollHeight > hoja.clientHeight + 1 && letra > minima) {
    letra = Math.max(minima, letra - .5);
    texto.style.fontSize = letra + "px";
  }
}

type Correo = { lista: Luz[]; id?: string; cola: string[]; cargado: boolean };

/** Las cartas que llegan con la escena abierta pasan a la cola: se leen justo después de la actual. */
function recibir(correo: Correo, lista: Luz[]): Correo {
  const conocidas = new Set(correo.lista.map(c => c.id)), vigentes = new Set(lista.map(c => c.id));
  const recientes = correo.cargado ? lista.filter(c => !conocidas.has(c.id)).map(c => c.id).reverse() : [];
  if (correo.cargado && !recientes.length && lista.length === correo.lista.length) return correo;
  // Se fija la carta en pantalla por su id: así una llegada no la desplaza a media lectura.
  return { ...correo, lista, id: correo.id ?? lista[0]?.id, cargado: true, cola: [...correo.cola.filter(id => vigentes.has(id)), ...recientes] };
}

export default function Navidad({ nueva, escribir, destello, sonido, oculta, fundido, alListo }: {
  sonido: ReactNode; nueva?: Luz; escribir: () => void; destello: () => void;
  /** Mientras el telón la cubre, la escena espera para hacer su entrada. */
  oculta: boolean;
  /** Fundido cruzado con la aldea (movimiento reducido): "" si no hay ninguno en curso. */
  fundido: "" | "cruza" | "funde";
  /** Se llama con dos fotogramas ya dibujados y la primera consulta de cartas resuelta. */
  alListo: () => void;
}) {
  const { locale, t } = useLanguage(), en = locale === "en-US";
  const [correo, setCorreo] = useState<Correo>(() => ({ lista: nueva ? [nueva] : [], id: nueva?.id, cola: [], cargado: false }));
  const [fresca, setFresca] = useState<string>();
  const [dibujada, setDibujada] = useState(false);
  const [consultado, setConsultado] = useState(Boolean(nueva));
  const [turno, cambiar] = useState(0);
  const [saliendo, salir] = useState(false);
  const [pausa, pausar] = useState(false);
  // `?proyeccion=1`: solo la escena y la carta, sin controles. Este componente nunca se dibuja en el servidor.
  const [proyeccion] = useState(() => new URLSearchParams(location.search).get("proyeccion") === "1");
  const canvas = useRef<HTMLCanvasElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  const barra = useRef<HTMLElement>(null);
  const reloj = useRef<Animation | null>(null);
  const globo = useRef<ReturnType<typeof montar> | null>(null);
  const cartas = useMemo(() => correo.lista.length ? correo.lista : ejemplos(en), [correo.lista, en]);
  const indice = Math.max(0, cartas.findIndex(c => c.id === correo.id));
  const actual = cartas[indice];
  const estado = useRef({ actual, pausa, oculta, destello, cartas });
  useEffect(() => { estado.current = { actual, pausa, oculta, destello, cartas }; }, [actual, pausa, oculta, destello, cartas]);
  const avisar = useRef(alListo);
  useEffect(() => { avisar.current = alListo; }, [alListo]);
  useEffect(() => { if (dibujada && consultado) avisar.current(); }, [dibujada, consultado]);
  useEffect(() => {
    const ctrl = new AbortController();
    let propias: Luz[] = [], timer = 0;
    try {
      propias = JSON.parse(localStorage.getItem("luces-v1") || "[]").filter((c: Luz) => c && typeof c.id === "string" && typeof c.mensaje === "string" && typeof c.nombre === "string" && typeof c.ciudad === "string" && /^[A-Z]{2}$/.test(c.pais) && Number.isFinite(c.lat) && Number.isFinite(c.lng) && Date.parse(c.createdAt) > Date.now() - 2592000000);
      localStorage.setItem("luces-v1", JSON.stringify(propias));
    } catch { }
    async function cargar() {
      const res = await fetch("/api/cartas/mapa", { signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(8000)]) }).catch(() => null);
      const datos = res?.ok ? await res.json().catch(() => null) : null;
      if (ctrl.signal.aborted) return;
      // Si una consulta falla se conserva lo que ya está en pantalla.
      const remotas: Luz[] | undefined = datos?.cartas;
      const porId = new Map<string, Luz>();
      for (const carta of [...(nueva ? [nueva] : []), ...propias, ...(remotas ?? [])]) if (!porId.has(carta.id)) porId.set(carta.id, carta);
      const unicas = [...porId.values()];
      setCorreo(previo => remotas || !previo.cargado ? { ...recibir(previo, unicas), cargado: Boolean(remotas) || previo.cargado } : previo);
      setConsultado(true);
    }
    async function vigilar() {
      if (!document.hidden) await cargar();
      if (!ctrl.signal.aborted) timer = window.setTimeout(vigilar, CONSULTA_MS);
    }
    void vigilar();
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [nueva]);
  useEffect(() => {
    try {
      const montado = montar(canvas.current!, estado.current.cartas, () => estado.current, () => setDibujada(true));
      globo.current = montado;
      return () => { globo.current = null; montado.limpiar(); };
    } catch {
      console.warn("WebGL no disponible");
      const aviso = requestAnimationFrame(() => setDibujada(true));
      return () => cancelAnimationFrame(aviso);
    }
  }, []);
  useEffect(() => { globo.current?.repartir(cartas); }, [cartas]);
  useLayoutEffect(() => {
    const ajustar = () => ajustarLetra(hoja.current!);
    ajustar();
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, [actual.id, actual.mensaje, turno]);
  useEffect(() => {
    if (saliendo) {
      const demora = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320;
      const timer = window.setTimeout(() => {
        const llegada = correo.cola[0];
        const id = llegada ?? cartas[(indice + 1) % cartas.length].id;
        setCorreo(previo => ({ ...previo, id, cola: previo.cola.filter(c => c !== id) }));
        setFresca(llegada);
        cambiar(n => n + 1);
        salir(false);
      }, demora);
      return () => clearTimeout(timer);
    }
    if (oculta || !consultado) return;
    // La propia barra es el reloj: lo que se ve es siempre el tiempo que queda, también en pausa.
    const papel = hoja.current!, reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const exceso = () => papel.scrollHeight - papel.clientHeight;
    const duracion = Math.max(tiempoDeLectura(actual.mensaje), tiempoDeDesplazamiento(exceso()));
    const cuenta = barra.current!.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: duracion });
    cuenta.onfinish = () => salir(true);
    if (estado.current.pausa) cuenta.pause();
    reloj.current = cuenta;
    // Si ni con la letra mínima cabe, el texto sube solo; en cuanto alguien lo mueve a mano, manda esa persona.
    let cuadro = 0;
    const soltar = () => cancelAnimationFrame(cuadro);
    const subir = () => {
      const resto = exceso();
      if (resto > 1) {
        const avance = Math.min(1, Math.max(0, (Number(cuenta.currentTime) - REPOSO_MS) / (duracion - 2 * REPOSO_MS)));
        const pagina = papel.clientHeight * .8;
        // Con movimiento reducido pasa por páginas en vez de deslizarse.
        papel.scrollTop = reducido ? Math.min(resto, Math.floor(avance * (Math.ceil(resto / pagina) + 1)) * pagina) : avance * resto;
      }
      cuadro = requestAnimationFrame(subir);
    };
    subir();
    const gestos = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    gestos.forEach(g => papel.addEventListener(g, soltar, { passive: true }));
    return () => {
      soltar();
      gestos.forEach(g => papel.removeEventListener(g, soltar));
      cuenta.onfinish = null;
      cuenta.cancel();
      reloj.current = null;
    };
    // La llegada de otras cartas no debe reiniciar el tiempo de lectura de la actual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual.id, turno, oculta, consultado, saliendo]);
  useEffect(() => {
    if (pausa) reloj.current?.pause();
    else if (reloj.current?.playState === "paused") reloj.current.play();
  }, [pausa]);

  return <main className="noche" data-oculta={oculta || undefined} data-fundido={fundido || undefined} data-dibujada={dibujada || undefined} data-cartas={consultado || undefined} data-proyeccion={proyeccion || undefined}>
    <canvas ref={canvas} aria-label={en ? "Santa and the world of letters" : "Santa y el mundo de las cartas"} />
    {!proyeccion && sonido}
    <section>
      <h1 className="sr-only">{en ? "Christmas Night" : "Noche de Navidad"}</h1>
      <article key={turno + "-" + actual.id} className="lectura-mapa" data-largo={largoDe(actual.mensaje)} data-saliendo={saliendo || undefined} aria-live="polite">
        <small><Bandera codigo={actual.pais} /><span>{actual.ciudad} · {new Intl.DisplayNames(locale, { type: "region" }).of(actual.pais)}</span>
          <b className="folio-mapa">{indice + 1} / {cartas.length}</b>
        </small>
        {fresca === actual.id && <span className="recien-llegada">✦ {t("Recién llegada")}</span>}
        <div ref={hoja} tabIndex={proyeccion ? -1 : 0} className="hoja-mapa">
          <h2>{actual.nombre}</h2>
          <p>{actual.mensaje}</p>
        </div>
        <i ref={barra} className="tiempo-mapa" aria-hidden="true" />
      </article>
      {!proyeccion && <><div>
        <button onClick={() => pausar(!pausa)}>{pausa ? (en ? "▶ Resume" : "▶ Reanudar") : (en ? "Ⅱ Pause" : "Ⅱ Pausar")}</button>
        <button onClick={() => salir(true)}>{en ? "Next →" : "Siguiente →"}</button>
      </div>
      <button className="escribir-noche" onClick={escribir}>{t("Escribir carta a Santa　→").replace("　", "\u00a0")}</button></>}
    </section>
  </main>
}
