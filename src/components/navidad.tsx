"use client";

import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { mencionaBlacky } from "@/lib/mencion-blacky";
import type { Luz } from "@/lib/origen";
import { useLanguage } from "./language";
import { montar } from "./globo";
import { Bandera } from "./bandera";
import { largoDe, REPOSO_MS, ritmoRespuesta, tiempoDeDesplazamiento, tiempoDeLectura } from "@/lib/lectura";
import { avanzar, empezar, guardarIds, leerIds, guardarVistas, leerVistas, paraDibujar, recibir, type Ronda } from "@/lib/ronda";

function ejemplos(en: boolean): Luz[] {
  const respuestas = en ? [
    "Luna, I saved you a place at our table. The elves are bringing extra chairs and a very large pie!\n\nSanta",
    "Leo, I’ll ask the clouds for snow. Have a carrot ready for that snowman!\n\nSanta",
    "Mia, your brother is lucky to have you reading to him. Try giving the smallest elf the deepest voice!\n\nSanta",
  ] : [
    "Luna, te guardé un sitio en nuestra mesa. ¡Los elfos traen más sillas y un pastel enorme!\n\nSanta",
    "Leo, les pediré nieve a las nubes. ¡Ten lista una zanahoria para ese muñeco!\n\nSanta",
    "Mia, qué suerte tiene tu hermano de que le leas. ¡Prueba a darle la voz más grave al elfo más pequeño!\n\nSanta",
  ];
  return [
    { nombre: "Luna", ciudad: "Guayaquil", pais: "EC", lat: -2.196, lng: -79.886, mensaje: en ? "Dear Santa, I wish for a big table where my whole family can sit together." : "Querido Santa, deseo una mesa grande donde podamos sentarnos todos en familia." },
    { nombre: "Leo", ciudad: "Madrid", pais: "ES", lat: 40.42, lng: -3.7, mensaje: en ? "Please bring a little snow so my sister and I can make a snowman!" : "¡Trae un poquito de nieve para hacer un muñeco con mi hermana!" },
    { nombre: "Mia", ciudad: "Tokyo", pais: "JP", lat: 35.7, lng: 139.7, mensaje: en ? "Thank you for the stories. I’m learning to read them to my brother." : "Gracias por los cuentos. Estoy aprendiendo a leérselos a mi hermano." }
  ].map((c, i) => ({ ...c, respuesta: respuestas[i], id: String(i), createdAt: "", mensajero: "Rodolfo", locale: en ? "en-US" : "es" }));
}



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

type Props = {
  sonido: ReactNode; nueva?: Luz; escribir: () => void; alPasarCarta: (indice: number) => void;
  alLlegarCartas: () => void;
  /** Mientras el telón la cubre, la escena espera para hacer su entrada. */
  oculta: boolean;
  /** Fundido cruzado con la aldea (movimiento reducido): "" si no hay ninguno en curso. */
  fundido: "" | "cruza" | "funde";
  /** Se llama con dos fotogramas ya dibujados y la primera consulta de cartas resuelta. */
  alListo: () => void;
  lista: Luz[];
  pendiente: boolean;
  fallo: boolean;
};

export default function Navidad(props: Props) {
  const { locale } = useLanguage();
  const en = locale === "en-US";
  const demo = new URLSearchParams(location.search).get("demo") === "1";
  const lista = useMemo(() => demo ? ejemplos(en) : props.lista, [demo, en, props.lista]);
  return <Escena {...props} lista={lista} demo={demo} />;
}

function Escena({ lista, demo, pendiente, fallo, nueva, escribir, alPasarCarta, alLlegarCartas, sonido, oculta, fundido, alListo }: Props & { demo: boolean }) {
  const { locale, t } = useLanguage(), en = locale === "en-US";
  const [correo, setCorreo] = useState<Ronda<Luz>>(() => empezar(lista, demo ? [] : leerVistas(), demo || !pendiente, nueva?.id, demo ? [] : leerIds()));
  const [fresca, setFresca] = useState<string>();
  const [dibujada, setDibujada] = useState(false);
  const consultado = demo || !pendiente;
  const [turno, cambiar] = useState(0);
  const [respuestaDe, responder] = useState<string>();
  const tinta = useRef<HTMLSpanElement>(null);
  const pendienteTexto = useRef<HTMLSpanElement>(null);
  const [saliendo, salir] = useState(false);
  const [pausa, pausar] = useState(false);
  // `?proyeccion=1`: solo la escena y la carta, sin controles. Este componente nunca se dibuja en el servidor.
  const [proyeccion] = useState(() => new URLSearchParams(location.search).get("proyeccion") === "1");
  const canvas = useRef<HTMLCanvasElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  const barra = useRef<HTMLElement>(null);
  const reloj = useRef<Animation | null>(null);
  const lecturaRespuesta = useRef<{ id: string; turno: number; ms: number } | null>(null);
  const globo = useRef<ReturnType<typeof montar> | null>(null);
  const cartas = correo.lista;
  const indice = Math.max(0, cartas.findIndex(c => c.id === correo.id));
  const actual = cartas[indice];
  const respuesta = actual && respuestaDe === actual.id ? actual.respuesta?.trim() : undefined;
  const texto = respuesta || actual?.mensaje || "";
  const blacky = !!actual && mencionaBlacky(actual.nombre, actual.mensaje);
  const expresion = respuesta ? "smile" as const : "lectura" as const;
  const estado = useRef({ asentimiento: 0, blacky, expresion, actual, pausa, oculta, alPasarCarta, correo });
  useLayoutEffect(() => {
    Object.assign(estado.current, { blacky, expresion, actual, pausa, oculta, alPasarCarta, correo });
  }, [blacky, expresion, actual, pausa, oculta, alPasarCarta, correo]);
  // Al recargar se sigue por la primera carta sin leer.
  useEffect(() => { if (!demo && correo.cargado) guardarVistas(correo.vistas); }, [demo, correo.cargado, correo.vistas]);
  useEffect(() => { if (!demo && correo.cargado) guardarIds(correo.seenIds); }, [demo, correo.cargado, correo.seenIds]);
  const feedAnterior = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!consultado || fallo || document.hidden) return;
    const anterior = feedAnterior.current;
    if (anterior && oculta) return;
    feedAnterior.current = correo.seenIds;
    if (anterior && !oculta && !document.hidden && correo.lista.some(carta => !anterior.has(carta.id))) {
      alLlegarCartas();
    }
  }, [correo.lista, correo.seenIds, consultado, fallo, oculta, alLlegarCartas]);
  const avisar = useRef(alListo);
  useEffect(() => { avisar.current = alListo; }, [alListo]);
  useEffect(() => { if (dibujada && consultado) avisar.current(); }, [dibujada, consultado]);
  if (correo.fuente !== lista && consultado && !fallo) setCorreo(recibir(correo, lista));
  useEffect(() => {
    let aviso = 0;
    const preparar = () => {
      const { correo, actual } = estado.current;
      try {
        globo.current = montar(canvas.current!, paraDibujar(correo.fuente, actual), () => estado.current, () => setDibujada(true));
      } catch {
        console.warn("WebGL no disponible");
        aviso = requestAnimationFrame(() => setDibujada(true));
      }
    };
    // El taller se desmonta a los 1,45 s. Esperar al final de la entrada del trineo
    // antes de crear el segundo contexto y compilar los materiales del globo.
    const espera = estado.current.oculta && !matchMedia("(prefers-reduced-motion: reduce)").matches
      ? window.setTimeout(preparar, 2400) : 0;
    if (!espera) preparar();
    return () => {
      clearTimeout(espera);
      cancelAnimationFrame(aviso);
      globo.current?.limpiar();
      globo.current = null;
    };
  }, []);
  useEffect(() => { globo.current?.repartir(paraDibujar(correo.fuente, actual)); }, [correo.fuente, actual]);
  useLayoutEffect(() => {
    if (!hoja.current) return;
    const ajustar = () => ajustarLetra(hoja.current!);
    ajustar();
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, [actual?.id, texto, turno, expresion]);
  useLayoutEffect(() => {
    if (!actual) return;
    if (saliendo) {
      const demora = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320;
      const timer = window.setTimeout(() => {
        const previo = estado.current.correo, llegada = previo.cola[0];
        const proximo = avanzar(previo), id = proximo.id;
        responder(undefined);
        setCorreo(proximo);
        const siguiente = proximo.lista.findIndex(c => c.id === id);
        if (id !== actual.id && siguiente >= 0 && !oculta && !document.hidden) {
          estado.current.alPasarCarta(siguiente);
        }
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
    const ritmo = respuesta && !reducido && typeof Intl.Segmenter === "function"
      ? ritmoRespuesta(texto, actual.locale) : null;
    const margen = ritmo?.margen ?? REPOSO_MS;
    const duracion = Math.max(ritmo ? Math.max(10000, ritmo.escritura + margen) : tiempoDeLectura(texto),
      tiempoDeDesplazamiento(exceso()) + margen - REPOSO_MS);
    let n = 0;
    let anteriores = -1;
    // El tramo transparente reserva el espacio de la respuesta completa desde el inicio.
    const revelar = (ms: number) => {
      if (!ritmo || !tinta.current || !pendienteTexto.current) return;
      // Un asentimiento al iniciar la respuesta, con el mismo reloj que la tinta.
      const fase = Math.min(1, ms / Math.min(1800, ritmo.escritura));
      estado.current.asentimiento = Math.sin(Math.PI * fase) ** 2;
      while (n < ritmo.marcas.length && ritmo.marcas[n].ms <= ms) n++;
      if (n === anteriores) return;
      anteriores = n;
      const corte = n ? ritmo.marcas[n - 1].corte : 0;
      tinta.current.textContent = texto.slice(0, corte);
      pendienteTexto.current.textContent = texto.slice(corte);
    };
    const cuenta = barra.current!.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: duracion });
    cuenta.onfinish = () => {
      if (!respuesta && actual.respuesta?.trim()) responder(actual.id);
      else salir(true);
    };
    if (estado.current.pausa) cuenta.pause();
    const guardada = lecturaRespuesta.current;
    if (respuesta && guardada?.id === actual.id && guardada.turno === turno) {
      cuenta.currentTime = Math.min(guardada.ms, duracion);
    }
    reloj.current = cuenta;
    // Si ni con la letra mínima cabe, el texto sube solo; en cuanto alguien lo mueve a mano, manda esa persona.
    let cuadro = 0;
    let manual = false;
    const soltar = () => { manual = true; };
    const parrafo = papel.querySelector("p")!;
    const completar = () => {
      if (!ritmo || Number(cuenta.currentTime) >= ritmo.escritura) return;
      // Adelantar la barra sin reanudarla si estaba en pausa.
      cuenta.currentTime = ritmo.escritura;
      revelar(ritmo.escritura);
    };
    const alTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Enter") completar();
    };
    if (ritmo) {
      parrafo.addEventListener("click", completar);
      papel.addEventListener("keydown", alTeclar);
    }
    const subir = () => {
      revelar(Number(cuenta.currentTime));
      const resto = manual ? 0 : exceso();
      if (resto > 1) {
        const recorrido = Math.max(1, duracion - REPOSO_MS - margen);
        const avance = Math.min(1, Math.max(0, (Number(cuenta.currentTime) - REPOSO_MS) / recorrido));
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
      cancelAnimationFrame(cuadro);
      parrafo.removeEventListener("click", completar);
      papel.removeEventListener("keydown", alTeclar);
      estado.current.asentimiento = 0;
      gestos.forEach(g => papel.removeEventListener(g, soltar));
      cuenta.onfinish = null;
      cuenta.cancel();
      reloj.current = null;
    };
    // La llegada de otras cartas no debe reiniciar el tiempo de lectura de la actual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual?.id, turno, respuesta, oculta, consultado, saliendo]);
  useEffect(() => {
    if (pausa) reloj.current?.pause();
    else if (reloj.current?.playState === "paused") reloj.current.play();
  }, [pausa]);

  const botonEscribir = !proyeccion && <button className="escribir-noche" onClick={escribir}>
    {t("Escribir carta a Santa　→").replace("　", "\u00a0")}
  </button>;
  return <main className="noche" data-oculta={oculta || undefined} data-fundido={fundido || undefined} data-dibujada={dibujada || undefined} data-cartas={consultado || undefined} data-proyeccion={proyeccion || undefined}>
    <canvas ref={canvas} aria-label={en ? "Santa and the world of letters" : "Santa y el mundo de las cartas"} />
    {!proyeccion && sonido}
    <section>
      <h1 className="sr-only">{en ? "Christmas Night" : "Noche de Navidad"}</h1>
      {actual ? <article key={turno + "-" + actual.id} className="lectura-mapa" data-respuesta={respuesta ? "" : undefined} data-largo={largoDe(texto)} data-saliendo={saliendo || undefined} aria-live="polite">
        <small>{respuesta ? <><span className="sello-respuesta" aria-hidden="true">✦</span><span>{en ? "North Pole" : "Polo Norte"}</span></> : <><Bandera codigo={actual.pais} /><span>{actual.ciudad} · {new Intl.DisplayNames(locale, { type: "region" }).of(actual.pais)}</span></>}
          <b className="folio-mapa">{demo && "Demo · "}{indice + 1} / {cartas.length}</b>
        </small>
        {!respuesta && fresca === actual.id && <span className="recien-llegada">✦ {t("Recién llegada")}</span>}
        <div key={expresion} ref={hoja} tabIndex={proyeccion ? -1 : 0} className="hoja-mapa">
          <h2>{respuesta ? (en ? "Santa’s reply" : "Respuesta de Santa") : actual.nombre}</h2>
          <p lang={actual.locale}>{respuesta ? <>
            <span className="sr-only">{texto}</span>
            <span aria-hidden="true"><span ref={tinta}>{texto}</span><span ref={pendienteTexto} className="tinta-pendiente" /></span>
          </> : texto}</p>
        </div>
        {actual.respuesta?.trim() && !proyeccion && (
          <button type="button" className="ver-respuesta" disabled={saliendo} onClick={() => {
            if (respuesta) {
              lecturaRespuesta.current = { id: actual.id, turno, ms: Number(reloj.current?.currentTime ?? 0) };
              responder(undefined);
            } else responder(actual.id);
          }}>
            {respuesta ? (en ? "← View original letter" : "← Ver carta original")
              : (en ? "Read Santa’s reply →" : "Ver respuesta de Santa →")}
          </button>
        )}
        <i ref={barra} className="tiempo-mapa" aria-hidden="true" />
      </article> : consultado && !fallo ? <article key="bienvenida" className="lectura-mapa bienvenida-noche">
        <small><span className="sello-bienvenida" aria-hidden="true">✦</span>{en ? "North Pole" : "Polo Norte"}</small>
        <h2>{en ? "The mailbox is waiting" : "El buzón está esperando"}</h2>
        <p>{en ? "No letters have arrived yet. Write the first one and light up the first arc to Santa." : "Aún no hay cartas registradas. Escribe la primera y enciende el primer arco hacia Santa."}</p>
        {botonEscribir}
      </article> : fallo && <p role="status">{en ? "Could not load letters." : "No se pudieron cargar las cartas."}</p>}
      {!proyeccion && <>{actual && <div>
        <button onClick={() => pausar(!pausa)}>{pausa ? (en ? "▶ Resume" : "▶ Reanudar") : (en ? "Ⅱ Pause" : "Ⅱ Pausar")}</button>
        <button onClick={() => salir(true)}>{en ? "Next →" : "Siguiente →"}</button>
      </div>}
      {(actual || fallo) && botonEscribir}</>}
    </section>
  </main>
}
