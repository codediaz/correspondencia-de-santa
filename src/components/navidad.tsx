"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { Luz } from "@/lib/origen";
import { useLanguage } from "./language";
import { montar } from "./globo";
import { Bandera } from "./bandera";

function ejemplos(en: boolean): Luz[] {
  return [
    { nombre: "Luna", ciudad: "Guayaquil", pais: "EC", lat: -2.196, lng: -79.886, mensaje: en ? "Dear Santa, I wish for a big table where my whole family can sit together." : "Querido Santa, deseo una mesa grande donde podamos sentarnos todos en familia." },
    { nombre: "Leo", ciudad: "Madrid", pais: "ES", lat: 40.42, lng: -3.7, mensaje: en ? "Please bring a little snow so my sister and I can make a snowman!" : "¡Trae un poquito de nieve para hacer un muñeco con mi hermana!" },
    { nombre: "Mia", ciudad: "Tokyo", pais: "JP", lat: 35.7, lng: 139.7, mensaje: en ? "Thank you for the stories. I’m learning to read them to my brother." : "Gracias por los cuentos. Estoy aprendiendo a leérselos a mi hermano." }
  ].map((c, i) => ({ ...c, id: String(i), createdAt: "", mensajero: "Rodolfo", locale: en ? "en-US" : "es" }));
}

export default function Navidad({ nueva, escribir, destello, sonido }: { sonido: ReactNode; nueva?: Luz; escribir: () => void; destello: () => void }) {
  const { locale, t } = useLanguage(), en = locale === "en-US";
  const [lista, setLista] = useState<Luz[]>(()=>nueva?[nueva]:[]);
  const [indice, cambiar] = useState(0);
  const [saliendo, salir] = useState(false);
  const [pausa, pausar] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cartas = useMemo(() => lista.length ? lista : ejemplos(en), [lista, en]);
  const actual = cartas[indice % cartas.length];
  const estado = useRef({ actual, pausa, destello });
  useEffect(() => { estado.current.actual = actual; estado.current.pausa = pausa; estado.current.destello = destello }, [actual, pausa, destello]);
  useEffect(() => {
    const ctrl = new AbortController();
    let propias: Luz[] = [];
    try {
      propias = JSON.parse(localStorage.getItem("luces-v1") || "[]").filter((c: Luz) => c && typeof c.id === "string" && typeof c.mensaje === "string" && typeof c.nombre === "string" && typeof c.ciudad === "string" && /^[A-Z]{2}$/.test(c.pais) && Number.isFinite(c.lat) && Number.isFinite(c.lng) && Date.parse(c.createdAt) > Date.now() - 2592000000);
      localStorage.setItem("luces-v1", JSON.stringify(propias));
    } catch { }
    async function cargar() {
      const res = await fetch("/api/cartas/mapa", { signal: ctrl.signal }).catch(() => null);
      if (ctrl.signal.aborted) return;
      const datos = res?.ok ? await res.json().catch(() => null) : null;
      const remotas: Luz[] = datos?.cartas ?? [];
      const todas = [...(nueva ? [nueva] : []), ...propias, ...remotas];
      const porId = new Map<string, Luz>();
      for (const carta of todas) if (!porId.has(carta.id)) porId.set(carta.id, carta);
      const unicas = [...porId.values()];
      setLista(prev => prev.map(c => c.id).join() === unicas.map(c => c.id).join() ? prev : unicas);
    }
    void cargar();
    const timer = setInterval(cargar, 60000);
    return () => { clearInterval(timer); ctrl.abort(); };
  }, [nueva]);
  useEffect(() => {
    try { return montar(canvas.current!, cartas, () => estado.current) }
    catch { console.warn("WebGL no disponible") }
  }, [cartas, locale]);
  useEffect(() => {
    if (saliendo) {
      const demora = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 170;
      const timer = window.setTimeout(() => { cambiar(i => i + 1); salir(false); }, demora);
      return () => clearTimeout(timer);
    }
    if (pausa) return;
    const timer = window.setTimeout(() => salir(true), Math.max(8500, actual.mensaje.length * 65));
    return () => clearTimeout(timer);
  }, [actual, indice, pausa, saliendo]);

  return <main className="noche">
    <canvas key={cartas.map(c => c.id).join() + locale} ref={canvas} aria-label={en ? "Santa and the world of letters" : "Santa y el mundo de las cartas"} />
    {sonido}
    <section>
      <h1 className="sr-only">{en ? "Christmas Night" : "Noche de Navidad"}</h1>
      <article tabIndex={0} key={indice + "-" + actual.id} className="lectura-mapa" data-saliendo={saliendo || undefined} aria-live="polite">
        <small><Bandera codigo={actual.pais} /><span>{actual.ciudad} · {new Intl.DisplayNames(locale, { type: "region" }).of(actual.pais)}</span>
          <b className="folio-mapa">{indice % cartas.length + 1} / {cartas.length}</b>
        </small>
        <h2>{actual.nombre}</h2>
        <p>{actual.mensaje}</p>
      </article>
      <div>
        <button onClick={() => pausar(!pausa)}>{pausa ? (en ? "▶ Resume" : "▶ Reanudar") : (en ? "Ⅱ Pause" : "Ⅱ Pausar")}</button>
        <button onClick={() => salir(true)}>{en ? "Next →" : "Siguiente →"}</button>
      </div>
      <button className="escribir-noche" onClick={escribir}>{t("Escribir carta a Santa　→").replace("　", "\u00a0")}</button>
    </section>
  </main>
}
