"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { TallerPolar, type TallerPolarHandle } from "@/components/taller-polar";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { SelloPostal } from "@/components/sello-postal";
import { sellosNavidenos, type Sello, type CartaRecord } from "@/lib/santa";

import { iniciarTeclado, risaSanta } from "@/lib/audio-polar";

const MAX_CARTA_LENGTH = 500;

const SUGERENCIAS_RAPIDAS = [
  {
    icono: "✨",
    texto: "Este año me esforcé mucho y quiero desearte una Feliz Navidad.",
  },
  {
    icono: "🎁",
    texto:
      "Me encantaría recibir un libro de aventuras y mucha alegría para mi familia.",
  },
  {
    icono: "🦌",
    texto:
      "Mándale un saludo especial a Rodolfo y a todos los elfos del taller.",
  },
  {
    icono: "🍪",
    texto: "Prometo dejar leche y galletas junto al árbol en Nochebuena.",
  },
];

const pasos = [
  "Acércate al escritorio para escribir tu carta.",
  "Elige a tu mensajero mágico: Muñeco de nieve, Duende o Rodolfo.",
  "Envía la carta y sigue su viaje hasta las manos de Santa.",
];
const rincones = [
  ["Escritorio", "Aquí empieza tu carta."], ["Mensajero", "¡Listo para salir!"],
  ["Árbol", "Una luz por cada deseo."], ["Santa", "¡Jo, jo, jo! Te escucho."],
  ["Chimenea", "El fuego sigue encendido."], ["Regalos", "¿Qué habrá dentro?"],
];

type TabActiva = "postal" | "recientes";

export default function Home() {
  const [vista,setVista] = useState("inicio");
  const [paso, setPaso] = useState(-1);
  useEffect(() => {
    try {
      if (!localStorage.getItem("guia-polar-v1")) {
        const frame = requestAnimationFrame(() => {
          setPaso(0);
          try { localStorage.setItem("guia-polar-v1","1"); } catch {}
        });
        return () => cancelAnimationFrame(frame);
      }
    } catch {}
  }, []);
  const [sonido,setSonido] = useState(false);
  const [volumen,setVolumen] = useState(80);
  const musica = useRef<ReturnType<typeof iniciarTeclado> | null>(null);
  const audio = useRef<AudioContext | null>(null);
  function activar(on:boolean) {
    if(on){ audio.current ??= new AudioContext(); void audio.current.resume(); }
    else {window.speechSynthesis?.cancel(); void audio.current?.suspend();}
    setSonido(on);
  }
  function tono(hz:number,delay=0,volume=.025){
    const ctx=audio.current;
    if(!ctx || ctx.state!=="running") return;
    const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime+delay;
    osc.frequency.value=hz; gain.gain.setValueAtTime(volume,t);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.7);
    osc.connect(gain).connect(ctx.destination); osc.start(t); osc.stop(t+.7);
  }
  useEffect(()=>{
    if (!sonido || !audio.current) return;
    musica.current = iniciarTeclado(audio.current);
    return () => { musica.current?.detener(); musica.current = null; };
  },[sonido]);
  useEffect(() => { musica.current?.ajustar(volumen / 100); }, [volumen, sonido]);
  const [lectura,setLectura] = useState(0);
  function reir() {
    if(audio.current?.state==="running") risaSanta(audio.current);
  }
  useEffect(()=>{
    function mostrarLista() {
      setVista(actual => actual === "sentando" ? "buzon" : actual);
    }
    window.addEventListener("santa-en-sillon",mostrarLista);
    window.addEventListener("postal-polar-abierta",reir);
    return ()=>{window.removeEventListener("santa-en-sillon",mostrarLista);window.removeEventListener("postal-polar-abierta",reir);};
  },[]);
  function leer() {
    setLectura(n=>n+1);
    if(!audio.current) activar(true);
    if (!document.querySelector(".taller-viewport canvas")) reir();
  }
  useEffect(()=>{window.speechSynthesis?.getVoices(); return ()=>{window.speechSynthesis?.cancel();void audio.current?.close();};},[]);
  const [sello, setSello] = useState<Sello>(sellosNavidenos[0]);
  const [abierta, setAbierta] = useState(false);
  const [abriendo, setAbriendo] = useState(false);
  const [nombre, setNombre] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [carta, setCarta] = useState("");

  const taller = useRef<TallerPolarHandle>(null);
  const [entregando, setEntregando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [postalActual, setPostalActual] = useState<CartaRecord | null>(null);
  const [cartasRecientes, setCartasRecientes] = useState<CartaRecord[]>([]);
  const [cargandoRecientes, setCargandoRecientes] = useState(false);
  const [tabActiva, setTabActiva] = useState<TabActiva>("postal");

  function abrirRecientes() {
    setPaso(-1);
    leer();
    setTabActiva("recientes");
    const sentado = vista === "buzon" && lectura > 0;
    const animar = !sentado && document.querySelector(".taller-viewport canvas");
    setVista(animar ? "sentando" : "buzon");
    void cargarCartasRecientes();
  }

  async function cargarCartasRecientes() {
    setCargandoRecientes(true);
    try {
      const res = await fetch("/api/carta");
      if (res.ok) {
        const data = (await res.json()) as { cartas: CartaRecord[] };
        setCartasRecientes(data.cartas ?? []);
      }
    } catch {
      // Silencioso en carga inicial; se reintenta al cambiar de pestaña o enviar
    } finally {
      setCargandoRecientes(false);
    }
  }

  useEffect(() => {
    let activo = true;
    fetch("/api/carta")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { cartas?: CartaRecord[] } | null) => {
        if (activo && data?.cartas) {
          setCartasRecientes(data.cartas);
        }
      })
      .catch(() => {
        // Silencioso en carga inicial; se reintenta al cambiar de pestaña o enviar
      });
    return () => {
      activo = false;
    };
  }, []);

  function aplicarSugerencia(sugerencia: string) {
    setCarta((prev) => {
      const base = prev.trim();
      const combinado = base ? `${base} ${sugerencia}` : sugerencia;
      return combinado.slice(0, MAX_CARTA_LENGTH);
    });
    if (error) setError(null);
  }

  async function manejarEnvio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando) return;
    setError(null);

    if (!nombre.trim() || !ciudad.trim() || !carta.trim()) {
      setError("Por favor completa tu nombre, tu ciudad y tu carta para Santa.");
      return;
    }

    setEnviando(true);
    try {
      const res = await fetch("/api/carta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sello,
          nombre: nombre.trim(),
          ciudad: ciudad.trim(),
          carta: carta.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data?.error ?? "Ocurrió un error al enviar tu carta.");
        return;
      }

      const nuevaCarta = data.carta as CartaRecord;
      setEntregando(true); setVista("viaje"); tono(880,.75);
      await taller.current?.entregar(() => {
        reir();
        [523,659,784,1047].forEach((hz,i)=>tono(hz,.12+i*.15,.018));
      });
      setLectura(0);
      setVista("buzon"); setAbierta(true);
      setAbriendo(false);
      setPostalActual(nuevaCarta);
      setCartasRecientes((prev) => [nuevaCarta, ...prev]);
      setTabActiva("postal");
      setCarta("");
      requestAnimationFrame(() => {
        const buzon = document.getElementById("buzon");
        buzon?.focus({ preventScroll: true });
        buzon?.scrollIntoView();
      });
    } catch {
      setError("No pudimos conectar con el Polo Norte. Inténtalo de nuevo.");
    } finally {
      setEntregando(false);
      setEnviando(false);
    }
  }

  return (
    <div className="polar-game" data-lectura={(vista==="buzon" || vista==="sentando")?lectura:0} data-guide={paso} data-view={vista} data-sello={sello}>
      <main>
        <TallerPolar ref={taller} />
        <div className="scene-points">{rincones.map(([name,line],i)=><button type="button" hidden key={name} data-point={i} aria-label={name}
          onPointerEnter={()=>tono(784,0,.012)} onClick={e=>{
            tono(988); tono(1319,.08,.015); e.currentTarget.focus();
            if(i===0){if(!audio.current) activar(true); setVista("mesa");}
          }}><i aria-hidden="true">◆</i><span>{line}</span></button>)}</div>
        <header className="game-hud"><strong>✦　Polo Norte</strong><div>
          <button disabled={enviando} onClick={()=>{setVista("inicio");setPaso(0);tono(784);}}>？ Guía</button>
          <span className="control-musica">
          <button onClick={e => {activar(!sonido); e.currentTarget.focus();}} aria-pressed={sonido}>{sonido ? "♪ Sonido" : "♪ Silencio"}</button>
          <label className="volumen-musica">Música <input type="range" min="0" max="100" value={volumen} aria-label="Volumen de la música" aria-valuetext={volumen+" %"} onChange={e=>setVolumen(Number(e.target.value))} /></label>
          </span>
          <button disabled={enviando || vista==="sentando"} onClick={abrirRecientes}>📬 Cartas recientes ({cartasRecientes.length})</button>
        </div></header>
        {paso >= 0 && <aside className="polar-guide" aria-label="Guía del taller"><small>GUÍA DEL TALLER · {paso+1}/3</small><p aria-live="polite">{pasos[paso]}</p><div><button onClick={()=>setPaso(-1)}>Saltar</button><button onClick={()=>{tono(988);setPaso(paso===2?-1:paso+1);}}>{paso===2?"Terminar":"Siguiente →"}</button></div></aside>}
        {vista === "inicio" && paso < 0 && <div className="game-title"><small>Oficina de Papá Noel</small><h1>Correo de <em>Medianoche</em></h1><button onClick={() => {if (!audio.current) activar(true); setVista("mesa");}}>Escribir carta a Santa　→</button></div>}
        <div className="game-panels">
        {["mesa","buzon"].includes(vista) && <button className="close-panel" disabled={enviando} onClick={() => setVista("inicio")} aria-label="Cerrar panel">×</button>}
        <section
          id="escribir" tabIndex={-1} aria-labelledby="titulo-formulario"
          className="flex flex-col rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8 lg:col-span-6"
        >
          <div className="mb-6">
            <h2
              id="titulo-formulario"
              className="font-serif text-2xl font-bold text-[#8B1E24] sm:text-[26px]"
            >
              Mesa de correspondencia
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5c4b43]">
              ¿Qué te gustaría contarle este año?
            </p>
          </div>

          <form onSubmit={manejarEnvio} className="space-y-5">
            <fieldset disabled={enviando} className="min-w-0 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Tu nombre" name="nombre" value={nombre} onChange={setNombre} maxLength={80} isRequired />
              <Input label="Tu ciudad" name="ciudad" value={ciudad} onChange={setCiudad} maxLength={80} isRequired />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="carta"
                  className="block text-sm font-semibold text-[#2d211c]"
                >
                  Tu carta para Santa
                </label>
                <span
                  className={`text-xs font-medium transition-colors ${
                    carta.length >= MAX_CARTA_LENGTH
                      ? "text-[#8B1E24]"
                      : "text-stone-500"
                  }`}
                >
                  {carta.length}/{MAX_CARTA_LENGTH}
                </span>
              </div>
              <textarea
                id="carta"
                name="carta"
                rows={5}
                value={carta}
                onChange={(e) =>
                  setCarta(e.target.value.slice(0, MAX_CARTA_LENGTH))
                }
                placeholder="Querido Santa, esta Navidad me gustaría..."
                maxLength={MAX_CARTA_LENGTH}
                required
                className="mt-1.5 w-full resize-y rounded-xl border border-stone-200 bg-[#FDFBF7] px-3.5 py-2.5 text-base leading-relaxed text-[#1f1612] placeholder:text-stone-400 transition-all duration-200 ease-out focus:border-[#8B1E24] focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>

            <div>
              <details><summary className="cursor-pointer mb-2.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
                Ideas para empezar
              </summary>
              <div className="flex flex-wrap gap-2">
                {SUGERENCIAS_RAPIDAS.map((sugerencia) => (
                  <button
                    key={sugerencia.texto}
                    type="button"
                    onClick={() => aplicarSugerencia(sugerencia.texto)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#C59B27]/30 bg-[#FDFBF7] px-3.5 py-1.5 text-left text-xs font-medium text-[#3d2e27] shadow-xs transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#8B1E24]/40 hover:bg-amber-50/80 hover:text-[#8B1E24]"
                  >
                    <span aria-hidden="true">{sugerencia.icono}</span>
                    <span>{sugerencia.texto}</span>
                  </button>
                ))}
              </div></details>
            </div>

            <fieldset>
              <legend className="mb-2 font-semibold">Elige tu mensajero</legend>
              <div className="flex gap-3">
                {sellosNavidenos.map(opcion => <button type="button" className="seal-choice" key={opcion} aria-pressed={sello === opcion} onClick={() => {setSello(opcion);tono(784);tono(988,.09,.015);}}><span aria-hidden="true"><SelloPostal sello={opcion} /></span>{opcion}</button>)}
              </div>
            </fieldset>
            </fieldset>
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#8B1E24]"
              >
                {error}
              </div>
            )}

            <Button type="submit" disabled={enviando} className="w-full">
              {entregando ? "Entregando tu carta…" : enviando ? "Sellando tu carta…" : "Sellar y enviar carta ✉️"}
            </Button>
            <span role="status" className="sr-only">
              {entregando ? "Tu mensajero lleva tu carta a Santa." : postalActual && !enviando ? "Santa recibió tu carta. Tu postal está en el buzón." : ""}
            </span>
          </form>
        </section>

        {/* Panel Derecho: Buzón */}

        <section
          id="buzon" tabIndex={-1} aria-labelledby="titulo-buzon"
          className="flex flex-col rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8 lg:col-span-6"
        >
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="titulo-buzon"
              className="font-serif text-2xl font-bold text-[#163A28] sm:text-[26px]"
            >
              Oficina de Papá Noel
            </h2>

            {/* Segmented control moderno */}
            <div
              role="tablist"
              aria-label="Vistas del buzón"
              className="relative inline-grid grid-cols-2 rounded-xl border border-stone-200/80 bg-[#F4EFE6] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tabActiva === "postal"}
                onClick={() => {if(postalActual) leer(); setTabActiva("postal");}}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all duration-200 ease-out ${
                  tabActiva === "postal"
                    ? "bg-[#163A28] text-white shadow-sm"
                    : "text-[#4a3b34] hover:text-[#163A28]"
                }`}
              >
                Postal de Santa
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tabActiva === "recientes"}
                onClick={abrirRecientes}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all duration-200 ease-out ${
                  tabActiva === "recientes"
                    ? "bg-[#163A28] text-white shadow-sm"
                    : "text-[#4a3b34] hover:text-[#163A28]"
                }`}
              >
                Cartas recientes ({cartasRecientes.length})
              </button>
            </div>
          </div>

          {tabActiva === "postal" ? (
            <div className="flex flex-1 flex-col">
              {enviando ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#C59B27]/40 bg-[#FDFBF7] p-8 text-center">
                  <p className="animate-bounce text-4xl" aria-hidden="true">
                    🛷
                  </p>
                  <p className="mt-3 font-serif text-xl font-semibold text-[#8B1E24]">
                    Los elfos están entregando tu carta...
                  </p>
                  <p className="mt-1 text-sm text-[#5c4b43]">
                    Santa está preparando tu postal desde el taller.
                  </p>
                </div>
              ) : postalActual && !abierta ? (
                <div className="mail-stage">
                  <button type="button" className={abriendo ? "envelope opening" : "envelope"} onPointerMove={e => {
                    const box = e.currentTarget.getBoundingClientRect();
                    e.currentTarget.style.setProperty("--tilt", ((e.clientX - box.left) / box.width * 10 - 5) + "deg");
                  }} onPointerLeave={e => e.currentTarget.style.removeProperty("--tilt")} onClick={() => {
                    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setAbierta(true);
                    else setAbriendo(true);
                  }} onAnimationEnd={e => { if (e.animationName === "lift-flap") setAbierta(true); }}>
                    <span className="flap" aria-hidden="true" />
                    <span className="wax" aria-hidden="true">{[0,1].map(i => <i key={i}><SelloPostal sello={postalActual.sello ?? "Luna"} /></i>)}</span>
                    <small>Polo Norte → {postalActual.ciudad}</small>
                    <strong>Abrir mi postal</strong>
                  </button>
                </div>
              ) : postalActual ? (
                <div
                  key={postalActual.id}
                  className="animate-postcard-arrive postcard-frame flex flex-1 flex-col rounded-xl shadow-lg"
                >
                  <article className="cotton-paper flex flex-1 flex-col justify-between rounded-lg p-6 shadow-inner sm:p-7">
                    <div>
                      <div className="flex items-start justify-between gap-4 border-b border-[#C59B27]/25 pb-4">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#8B1E24]">
                            Correo Aéreo · Polo Norte
                          </p>
                          <p className="mt-1 text-sm font-medium text-[#5c4b43]">
                            Para:{" "}
                            <strong className="text-[#1f1612]">
                              {postalActual.nombre}
                            </strong>{" "}
                            ({postalActual.ciudad})
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          {/* Matasellos circular vintage */}
                          <div
                            aria-hidden="true"
                            className="hidden h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full border border-[#8B1E24]/35 text-center text-[8px] font-bold uppercase leading-tight tracking-wider text-[#8B1E24]/70 sm:flex"
                          >
                            <span>Polo Norte</span>
                            <span className="my-0.5 h-px w-8 bg-[#8B1E24]/30" />
                            <span>Oficial</span>
                          </div>

                          {/* Estampilla con borde dentado y destello dorado */}
                          <div className="animate-stamp-glow flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-sm border-2 border-dashed border-[#8B1E24]/70 bg-gradient-to-b from-red-50 to-amber-50/70 text-center shadow-sm">
                            <span className="text-xl" aria-hidden="true">
                              <SelloPostal sello={postalActual.sello ?? "Luna"} />
                            </span>
                            <span className="text-[8px] font-bold uppercase tracking-wider text-[#8B1E24]">
                              Polo Norte
                            </span>
                          </div>
                        </div>
                      </div>

                      <p
                        className="respuesta-postal"
                      >
                        {postalActual.respuesta}
                      </p>
                    </div>

                    <div className="mt-6 flex flex-col gap-1 border-t border-[#C59B27]/20 pt-3 sm:flex-row sm:items-center sm:justify-between">
                      <p
                        style={{ fontFamily: "var(--font-handwriting), cursive" }}
                        className="text-2xl font-bold text-[#8B1E24]"
                      >
                        Santa Claus, Polo Norte
                      </p>
                      <span className="text-xs text-stone-500">
                        Matasellos oficial ·{" "}
                        {new Date(postalActual.fecha).toLocaleString("es-ES", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                    </div>
                  </article>
                  <button type="button" className="print-postal" onClick={() => window.print()}>Guardar postal como PDF</button>
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#C59B27]/40 bg-[#FDFBF7] p-8 text-center">
                  <div className="preview-envelope" aria-hidden="true"><span><SelloPostal sello={sello} /></span></div>
                  <h3 className="mt-3 font-serif text-xl font-bold text-[#2d211c]">
                    Destino · Polo Norte
                  </h3>
                  <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-[#5c4b43]">
                    {ciudad.trim() ? `Desde ${ciudad.trim()} · ` : ""}Santa responderá con el sello que elijas.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="archivo-cartas">
              {cargandoRecientes && cartasRecientes.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#5c4b43]">
                  Cargando cartas recientes...
                </p>
              ) : cartasRecientes.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#C59B27]/40 bg-[#FDFBF7] p-8 text-center">
                  <p className="text-3xl" aria-hidden="true">
                    ❄️
                  </p>
                  <p className="mt-2 text-sm font-medium text-[#5c4b43]">
                    Aún no hay cartas en el buzón. ¡Sé la primera persona en
                    escribirle a Santa!
                  </p>
                </div>
              ) : (
                cartasRecientes.map((item) => (
                  <article
                    key={item.id}
                    className="ficha-postal"
                  >
                    <div className="cabecera-ficha">
                      <span className="estampilla-ficha" aria-label={item.sello ?? "Luna"}><SelloPostal sello={item.sello ?? "Luna"} /></span>
                      <p className="text-sm font-bold text-[#8B1E24]">
                        {item.nombre}{" "}
                        <span className="font-normal text-[#5c4b43]">
                          desde {item.ciudad}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          leer(); setAbierta(true);
                          setAbriendo(false);
                          setPostalActual(item);
                          setTabActiva("postal");
                        }}
                        className="abrir-ficha"
                      >
                        Ver postal →
                      </button>
                    </div>
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#2d211c]">
                      “{item.carta}”
                    </p>
                  </article>
                ))
              )}
            </div>
          )}
        </section>
        </div>
      </main>
    </div>
  );
}
