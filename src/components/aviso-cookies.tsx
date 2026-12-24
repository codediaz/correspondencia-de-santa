"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLanguage } from "@/components/language";

const KEY = "aviso-cookies-v1";

// La guía espera a que el aviso deje de tapar la pantalla: aceptado (ahora o antes) o plegado en la galleta.
let despejado = false;
const oyentes = new Set<() => void>();
function despejar() {
  despejado = true;
  oyentes.forEach(avisar => avisar());
}
function escuchar(avisar: () => void) {
  oyentes.add(avisar);
  return () => { oyentes.delete(avisar); };
}
export const useAvisoDespejado = () => useSyncExternalStore(escuchar, () => despejado, () => false);

export function AvisoCookies() {
  const { locale } = useLanguage();
  const en = locale === "en-US";
  const [estado, setEstado] = useState<"pendiente" | "aviso" | "galleta" | "oculto">("pendiente");
  const [details, setDetails] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === "aceptado") { despejar(); return; }
    } catch {}
    const mostrar = window.setTimeout(() => setEstado("aviso"), 1000);
    return () => window.clearTimeout(mostrar);
  }, []);

  useEffect(() => {
    if (estado !== "aviso" || details) return;
    const reducir = window.setTimeout(() => { setEstado("galleta"); despejar(); }, 5000);
    return () => window.clearTimeout(reducir);
  }, [estado, details]);

  function aceptar() {
    try { localStorage.setItem(KEY, "aceptado"); } catch {}
    setEstado("oculto");
    despejar();
  }

  if (estado === "pendiente" || estado === "oculto") return null;
  if (estado === "galleta") {
    return (
      <button
        type="button"
        onClick={() => setEstado("aviso")}
        aria-label={en ? "Open cookie notice" : "Abrir aviso de cookies"}
        title={en ? "Cookie settings" : "Aviso de cookies"}
        className="cookie-attention fixed bottom-3 left-3 z-[100] grid size-12 place-items-center rounded-full border border-[#d8c9aa] bg-[#fffdf8] text-xl shadow-[0_8px_24px_-8px_rgba(25,20,12,.5)] transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27553c] [margin-bottom:env(safe-area-inset-bottom)]"
      >🍪</button>
    );
  }
  return (
    <aside aria-label={en ? "Cookie notice" : "Aviso de cookies"} className="fixed inset-x-1.5 bottom-1.5 z-[100] mx-auto max-h-[min(65dvh,24rem)] w-auto max-w-[30rem] overflow-y-auto rounded-xl border border-[#d8c9aa] bg-[#fffdf8] text-[#2b1d12] shadow-[0_12px_36px_-14px_rgba(25,20,12,.5)] [padding-bottom:max(.25rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-4 sm:max-h-[min(70vh,24rem)]">
      <div className="h-0.5 rounded-t-xl bg-gradient-to-r from-[#8b1e24] via-[#c59b27] to-[#27553c]" />
      <div className="px-3 py-2 sm:px-3.5 sm:py-2.5">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="shrink-0 text-base">🍪</span>
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-sm font-semibold leading-tight sm:text-base">{en ? "Cookies & privacy" : "Cookies y privacidad"}</h2>
            <p className="mt-0.5 text-xs leading-snug text-[#57483c]">
              {en
                ? "We save your language and preferences here. Letters go to a public mailbox."
                : "Guardamos tu idioma y preferencias aquí. Las cartas van a un buzón público."}
            </p>
            <div id="cookie-details" hidden={!details} className="mt-3 rounded-xl border border-[#e9dfcc] bg-[#faf6ed] p-3 text-[.82rem] leading-relaxed text-[#57483c]">
              {en
                ? "You can clear browser storage at any time. Clearing it may remove saved preferences and older letters stored only here. The language cookie lasts up to one year. Letters you send are visible to everyone for 30 days."
                : "Puedes borrar estos datos desde los ajustes del navegador. Al hacerlo, podrías perder preferencias y cartas antiguas guardadas solo aquí. La cookie de idioma dura hasta un año. Las cartas que envías son visibles para todos durante 30 días."}
            </div>
            <div className="mt-1.5 flex items-center justify-end gap-2">
              <button type="button" onClick={() => setDetails(!details)} aria-expanded={details} aria-controls="cookie-details" className="min-h-10 rounded-lg px-2 text-[.7rem] font-semibold text-[#57483c] underline decoration-[#b7a68a] underline-offset-4 hover:bg-[#f5efe3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27553c] sm:mr-auto sm:text-xs">
                {details ? (en ? "Show less" : "Ver menos") : (en ? "More information" : "Más información")}
              </button>
              <button type="button" onClick={aceptar} className="min-h-10 rounded-lg bg-[#27553c] px-3 py-1.5 text-xs font-bold text-white shadow-[0_2px_0_#183a29] transition hover:bg-[#1f432f] active:translate-y-px active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27553c]">
                {en ? "Accept" : "Aceptar"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
