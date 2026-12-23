"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CartaRecord } from "./santa";
import { normalizarCartas } from "./coleccion-cartas";

const CLAVE = "cartas-v1";
function leer(clave: string) {
  try { return normalizarCartas(JSON.parse(localStorage.getItem(clave) ?? "[]")); }
  catch { return []; }
}

async function local(iniciales: CartaRecord[], nueva?: CartaRecord) {
  function actualizar() {
    const inicial = localStorage.getItem(CLAVE) === null;
    const existentes = inicial ? (iniciales.length ? iniciales : leer("luces-v1")) : leer(CLAVE);
    const cartas = normalizarCartas(nueva ? [nueva, ...existentes] : existentes)
      .filter(c => Date.parse(c.fecha) > Date.now() - 30 * 86400000);
    if (inicial || nueva) localStorage.setItem(CLAVE, JSON.stringify(cartas));
    return cartas;
  }
  return navigator.locks ? navigator.locks.request(CLAVE, actualizar) : actualizar();
}

export function useCartas() {
  const [cartas, setCartas] = useState<CartaRecord[]>([]);
  const [vozActiva, setVoz] = useState(false);
  const [pendiente, setPendiente] = useState(true);
  const [fallo, setFallo] = useState(false);
  const secuencia = useRef(0);
  const origenLocal = useRef(false);
  const aplicar = useCallback((lista: CartaRecord[]) => {
    setCartas(prev => JSON.stringify(prev) === JSON.stringify(lista) ? prev : lista);
  }, []);
  const cargar = useCallback(async () => {
    const turno = ++secuencia.current;
    try {
      if (origenLocal.current && localStorage.getItem(CLAVE) !== null) {
        const resultado = await local([]);
        if (turno === secuencia.current) { aplicar(resultado); setFallo(false); }
        return;
      }
      const res = await fetch("/api/carta?coleccion=1", { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw Error();
      const datos = await res.json();
      if (turno !== secuencia.current) return;
      origenLocal.current = datos.origen === "local";
      const lista = normalizarCartas(datos.cartas);
      const resultado = origenLocal.current ? await local(lista) : lista;
      if (turno !== secuencia.current) return;
      aplicar(resultado);
      setVoz(Boolean(datos.voz));
      setFallo(false);
    } catch { if (turno === secuencia.current) setFallo(true); }
    finally { if (turno === secuencia.current) setPendiente(false); }
  }, [aplicar]);
  useEffect(() => {
    let activo = true, timer = 0;
    async function vigilar() {
      if (!document.hidden) await cargar();
      if (activo) timer = window.setTimeout(vigilar, 5000);
    }
    function sincronizar(e: StorageEvent) {
      if (origenLocal.current && (e.key === CLAVE || e.key === null)) void cargar();
    }
    void vigilar();
    document.addEventListener("visibilitychange", vigilarAlVolver);
    function vigilarAlVolver() { if (!document.hidden) void cargar(); }
    window.addEventListener("storage", sincronizar);
    function invalidar() { secuencia.current++; }
    return () => {
      activo = false; invalidar(); clearTimeout(timer);
      document.removeEventListener("visibilitychange", vigilarAlVolver);
      window.removeEventListener("storage", sincronizar);
    };
  }, [cargar]);
  async function guardarLocal(carta: CartaRecord) {
    // Si el primer envío precede a la carga inicial, migra también el buzón anterior.
    if (localStorage.getItem(CLAVE) === null) await cargar();
    aplicar(await local([], carta));
  }
  return { cartas, vozActiva, pendiente, fallo, cargar, guardarLocal };
}
