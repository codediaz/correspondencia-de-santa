"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CartaRecord } from "./santa";
import { normalizarCartas } from "./coleccion-cartas";

// Copias que las versiones anteriores dejaron en este navegador. Eran privadas: se muestran aquí hasta caducar y no se envían.
function anteriores() {
  try {
    return normalizarCartas(JSON.parse(localStorage.getItem("cartas-v1") ?? "[]"))
      .filter(c => Date.parse(c.fecha) > Date.now() - 30 * 86400000);
  } catch { return []; }
}

/** Cada cuánto se buscan cartas nuevas. Al volver a la pestaña, abrir el buzón o enviar una se consulta enseguida. */
const CONSULTA_BUZON_MS = 30_000;
/** Mirando la aldea solo hace falta para el número de cartas nuevas: cada petición cuenta en Cloud Run. */
const CONSULTA_ALDEA_MS = 120_000;

export function useCartas(buzonAbierto: boolean) {
  const [cartas, setCartas] = useState<CartaRecord[]>([]);
  const [vozActiva, setVoz] = useState(false);
  const [pendiente, setPendiente] = useState(true);
  const [fallo, setFallo] = useState(false);
  const secuencia = useRef(0);
  const aplicar = useCallback((lista: CartaRecord[]) => {
    setCartas(prev => JSON.stringify(prev) === JSON.stringify(lista) ? prev : lista);
  }, []);
  const cargar = useCallback(async () => {
    const turno = ++secuencia.current;
    try {
      const res = await fetch("/api/carta", { cache: "no-cache", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw Error();
      const datos = await res.json();
      if (turno !== secuencia.current) return;
      aplicar(normalizarCartas([...datos.cartas, ...anteriores()]));
      setVoz(Boolean(datos.voz));
      setFallo(false);
    } catch { if (turno === secuencia.current) setFallo(true); }
    finally { if (turno === secuencia.current) setPendiente(false); }
  }, [aplicar]);
  useEffect(() => {
    async function vigilarAlVolver() { if (!document.hidden) await cargar(); }
    void vigilarAlVolver();
    document.addEventListener("visibilitychange", vigilarAlVolver);
    function invalidar() { secuencia.current++; }
    return () => {
      invalidar();
      document.removeEventListener("visibilitychange", vigilarAlVolver);
    };
  }, [cargar]);
  useEffect(() => {
    const reloj = window.setInterval(() => { if (!document.hidden) void cargar(); }, buzonAbierto ? CONSULTA_BUZON_MS : CONSULTA_ALDEA_MS);
    return () => window.clearInterval(reloj);
  }, [cargar, buzonAbierto]);
  return { cartas, vozActiva, pendiente, fallo, cargar };
}
