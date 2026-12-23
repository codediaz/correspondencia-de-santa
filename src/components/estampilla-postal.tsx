import { Bandera } from "./bandera";
import { useLanguage } from "@/components/language";
import { useId } from "react";
import type { Sello } from "@/lib/santa";
import { cx } from "@/utils/cx";
import { SelloPostal } from "./sello-postal";

/**
 * Estampilla postal con borde perforado carmesí y filete dorado, con la bandera de origen o la ilustración del mensajero,
 * y un matasellos circular de tinta sepia (doble aro, texto curvo arriba y abajo y fecha) sobre su esquina.
 * El tamaño se controla con la variable CSS --ancho del contenedor.
 */
export function EstampillaPostal({ sello, pais, className }: { sello: Sello; pais?: string; className?: string }) {
  const { t } = useLanguage();
  const id = useId().replace(/:/g, "");
  return (
    <span className={cx("estampilla", className)} aria-hidden="true">
      <span className="estampilla-marco">
        <span key={pais ?? sello} className="estampilla-ilustracion">{pais ? <Bandera codigo={pais} /> : <SelloPostal sello={sello} />}</span>
        <small>{t("Correo")}</small>
      </span>
      <svg className="matasellos-tinta" viewBox="0 0 120 120">
        <defs>
          <path id={`${id}-arriba`} d="M22 60a38 38 0 0 1 76 0" />
          <path id={`${id}-abajo`} d="M17 60a43 43 0 0 0 86 0" />
          <filter id={`${id}-tinta`} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="1" seed="4" />
            <feDisplacementMap in="SourceGraphic" scale="2.2" />
          </filter>
        </defs>
        <g filter={`url(#${id}-tinta)`} fill="currentColor" stroke="currentColor">
          <circle cx="60" cy="60" r="55" fill="none" strokeWidth="4" />
          <circle cx="60" cy="60" r="27" fill="none" strokeWidth="2.5" />
          <text fontSize="15" fontWeight="700" letterSpacing="1.5" stroke="none" textAnchor="middle">
            <textPath href={`#${id}-arriba`} startOffset="50%">{t("POLO NORTE")}</textPath>
          </text>
          <text fontSize="13.5" fontWeight="700" letterSpacing="1.5" stroke="none" textAnchor="middle">
            <textPath href={`#${id}-abajo`} startOffset="50%">{t("VÍA AÉREA")}</textPath>
          </text>
          <text x="60" y="58" fontSize="17" fontWeight="700" stroke="none" textAnchor="middle">24</text>
          <text x="60" y="74" fontSize="12" fontWeight="700" letterSpacing="1" stroke="none" textAnchor="middle">{t("DIC")}</text>
        </g>
      </svg>
    </span>
  );
}
