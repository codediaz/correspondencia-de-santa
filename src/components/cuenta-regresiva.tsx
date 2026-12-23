import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language";
import { ahoraLocal, cuentaNavidad, type Cuenta } from "@/lib/hora-polar";

/** `hover`: cartel junto a la torre · `foco`: además acerca la cámara · `fiesta`: repique de medianoche. */
export type EstadoTorre = "" | "hover" | "foco" | "fiesta";

const dos = (n: number) => String(n).padStart(2, "0");

/** Cuenta en vivo. Vale `undefined` hasta montar: el servidor no conoce la zona horaria del visitante. */
function useCuenta() {
  const [cuenta, setCuenta] = useState<Cuenta | null>();
  useEffect(() => {
    let timer = 0;
    const avanzar = () => {
      const ahora = ahoraLocal();
      setCuenta(cuentaNavidad(ahora));
      // Se alinea con el cambio de segundo para no acumular retraso ni saltarse números.
      timer = window.setTimeout(avanzar, 1005 - ahora.getMilliseconds());
    };
    timer = window.setTimeout(avanzar, 0);
    return () => clearTimeout(timer);
  }, []);
  return cuenta;
}

/** Píldora de la barra superior: resumen compacto que lleva a la torre del reloj. */
export function CuentaRegresiva({ disabled, alTocar }: { disabled: boolean; alTocar: () => void }) {
  const { t } = useLanguage();
  const cuenta = useCuenta();
  if (!cuenta) return null;
  const tiempo = `${dos(cuenta.dias)}d ${dos(cuenta.horas)}h ${dos(cuenta.minutos)}m`;
  return (
    <button type="button" className="cuenta-regresiva" disabled={disabled} onClick={alTocar}
      title={t("Ver la torre del reloj")} aria-label={`${t("La Gran Noche en:")} ${tiempo}. ${t("Ver la torre del reloj")}`}>
      <span aria-hidden="true">⏳</span> <b className="tabular-nums">{tiempo}</b>
    </button>
  );
}

/** Letrero colgado junto a la torre. La escena 3D lo coloca en cada fotograma. */
export function CartelTorre({ estado, cerrar }: { estado: Exclude<EstadoTorre, "">; cerrar: () => void }) {
  const { t } = useLanguage();
  const cuenta = useCuenta();
  if (cuenta === undefined) return null;
  const { dias, horas, minutos, segundos } = cuenta ?? { dias: 0, horas: 0, minutos: 0, segundos: 0 };
  const frase = !cuenta ? "¡Medianoche! El trineo de Santa acaba de despegar."
    : dias === 0 ? "¡Es esta noche! Los renos ya están enganchados al trineo."
    : "El trineo despega a medianoche, con la última campanada.";
  return (
    <aside className="cartel-torre" data-estado={estado}>
      <small>{t("La Gran Noche en:")}</small>
      <b className="tabular-nums" role="timer">{dos(dias)}d {dos(horas)}h {dos(minutos)}m {dos(segundos)}s</b>
      <p>{t(frase)}</p>
      {estado === "foco" && <button type="button" onClick={cerrar}>{t("← Volver a la aldea")}</button>}
    </aside>
  );
}
