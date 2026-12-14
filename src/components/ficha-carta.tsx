"use client";

import { useLanguage } from "@/components/language";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SelloPostal } from "@/components/sello-postal";
import type { CartaRecord } from "@/lib/santa";
import { cx } from "@/utils/cx";

const MARGEN = 8;

export function FichaCarta({ carta, onVer }: { carta: CartaRecord; onVer: () => void }) {
  const { t } = useLanguage();
  const ficha = useRef<HTMLElement>(null);
  const texto = useRef<HTMLParagraphElement>(null);
  const nota = useRef<HTMLDivElement>(null);
  const [truncada, setTruncada] = useState(false);
  const [abierta, setAbierta] = useState(false);

  // La carta solo es "extensa" si el line-clamp-3 realmente la cortó (termina en …).
  useEffect(() => {
    const el = texto.current;
    if (!el) return;
    const medir = () => setTruncada(el.scrollHeight > el.clientHeight + 1);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, [carta.carta]);

  // Si el panel hace scroll o cambia el tamaño mientras la nota está abierta, se cierra.
  useEffect(() => {
    if (!abierta) return;
    const cerrar = () => setAbierta(false);
    window.addEventListener("scroll", cerrar, true);
    window.addEventListener("resize", cerrar);
    return () => {
      window.removeEventListener("scroll", cerrar, true);
      window.removeEventListener("resize", cerrar);
    };
  }, [abierta]);

  // Coloca la nota dentro del área de cartas (debajo de las pestañas del panel):
  // encima de la tarjeta si cabe, si no debajo, y si tampoco, centrada en el alto disponible.
  useLayoutEffect(() => {
    const tip = nota.current, card = ficha.current;
    if (!abierta || !tip || !card) return;
    const c = card.getBoundingClientRect();
    const zona = (card.closest(".buzon-scroll") ?? document.documentElement).getBoundingClientRect();
    const limiteArriba = Math.max(zona.top, 0) + MARGEN;
    const limiteAbajo = Math.min(zona.bottom, window.innerHeight) - MARGEN;
    const { width, height } = tip.getBoundingClientRect();

    let top: number;
    if (c.top - MARGEN - height >= limiteArriba) top = c.top - MARGEN - height;
    else if (c.bottom + MARGEN + height <= limiteAbajo) top = c.bottom + MARGEN;
    else top = Math.max(limiteArriba, Math.min(limiteAbajo - height, c.top + c.height / 2 - height / 2));

    const izquierda = Math.max(zona.left, 0) + MARGEN;
    const derecha = Math.min(zona.right, window.innerWidth) - MARGEN;
    const left = Math.max(izquierda, Math.min(derecha - width, c.left + c.width / 2 - width / 2));

    tip.style.top = `${top}px`;
    tip.style.left = `${left}px`;
    tip.style.visibility = "visible";
  }, [abierta]);

  const mostrar = () => { if (truncada) setAbierta(true); };
  const ocultar = () => setAbierta(false);
  const sello = carta.sello ?? "Luna";

  return (
    <article ref={ficha} className="ficha-postal flex h-[176px] flex-col justify-between overflow-hidden">
      <div className="cabecera-ficha">
        <span className="estampilla-ficha" aria-label={t(sello)}><SelloPostal sello={sello} /></span>
        <p className="min-w-0 flex-1 truncate text-sm font-bold text-[#8B1E24]" title={`${carta.nombre} ${t("desde")} ${carta.ciudad}`}>
          {carta.nombre}{" "}
          <span className="font-normal text-[#5c4b43]"><span className="desde-ficha">{t("desde")}</span><span className="punto-ficha">·</span> {carta.ciudad}</span>
        </p>
      </div>
      <p
        ref={texto}
        tabIndex={truncada ? 0 : undefined}
        aria-label={truncada ? `${t("Carta de")} ${carta.nombre}. ${carta.carta}` : undefined}
        onMouseEnter={mostrar}
        onMouseLeave={ocultar}
        onFocus={mostrar}
        onBlur={ocultar}
        className={cx("mt-2 line-clamp-3 whitespace-pre-line text-sm leading-normal text-[#2d211c]", truncada && "cursor-help")}
      >
        “{carta.carta}”
      </p>
      <button type="button" onClick={onVer} className="abrir-ficha mt-auto self-end">
        {t("Ver postal →")}
      </button>
      {abierta && truncada && createPortal(
        <div
          ref={nota}
          role="tooltip"
          style={{ top: 0, left: 0, visibility: "hidden" }}
          className="pointer-events-none fixed z-50 h-auto w-[380px] max-w-[85vw] rounded-sm border-2 border-[#8B6B43] bg-[#2B1D12] p-4 pb-5 font-serif text-[#FAF3E0] shadow-2xl"
        >
          <strong className="mb-2 block border-b border-[#8B6B43]/60 pb-1.5 text-sm text-[#E5C17B] [overflow-wrap:anywhere]">
            {carta.nombre} · {carta.ciudad}
          </strong>
          <p className="whitespace-pre-line text-[15px] leading-relaxed [overflow-wrap:anywhere]">{carta.carta}</p>
        </div>,
        document.body,
      )}
    </article>
  );
}
