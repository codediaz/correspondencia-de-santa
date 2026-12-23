"use client";

import { Bandera } from "@/components/bandera";
import { useLanguage } from "@/components/language";
import { SelloPostal } from "@/components/sello-postal";
import type { CartaRecord } from "@/lib/santa";

export function FichaCarta({ carta, onVer }: { carta: CartaRecord; onVer: () => void }) {
  const { t, locale } = useLanguage();
  const sello = carta.sello ?? "Luna";

  return (
    <article className="ficha-postal flex h-[176px] flex-col justify-between overflow-hidden">
      <div className="cabecera-ficha">
        <span className="estampilla-ficha" aria-label={t(sello)}><SelloPostal sello={sello} /></span>
        <p className="origen-ficha text-sm font-bold text-[#8B1E24]">
          <span className="truncate">{carta.nombre}</span>
          <span className="desde-ficha font-normal">{t("desde")}</span>
          <span className="punto-ficha">·</span>
          <span className="truncate font-normal text-[#5c4b43]">{carta.ciudad}</span>
          {carta.pais && <Bandera codigo={carta.pais} locale={locale} />}
        </p>
      </div>
      <p className="extracto-ficha mt-2 whitespace-pre-line text-sm leading-normal text-[#2d211c]">
        “{carta.carta}”
      </p>
      {carta.respuesta ? <button type="button" onClick={onVer} className="abrir-ficha mt-auto self-end">
        {t("Ver postal →")}
      </button> : <details className="overflow-auto">
        <summary>{locale === "es" ? "Leer carta" : "Read letter"}</summary>
        <p className="whitespace-pre-line">{carta.carta}</p>
      </details>}
    </article>
  );
}
