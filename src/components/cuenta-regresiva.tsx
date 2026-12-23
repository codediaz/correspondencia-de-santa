import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language";
import { cuentaNavidad, type Cuenta } from "@/lib/hora-polar";

const dos = (n: number) => String(n).padStart(2, "0");

export function CuentaRegresiva() {
  const { t } = useLanguage();
  // El servidor no conoce la zona horaria del visitante: la cuenta empieza al montar.
  const [cuenta, setCuenta] = useState<Cuenta | null>(null);
  useEffect(() => {
    let timer = 0;
    const avanzar = () => {
      setCuenta(cuentaNavidad(new Date()));
      // Se alinea con el cambio de segundo para no acumular retraso ni saltarse números.
      timer = window.setTimeout(avanzar, 1005 - Date.now() % 1000);
    };
    timer = window.setTimeout(avanzar, 0);
    return () => clearTimeout(timer);
  }, []);
  if (!cuenta) return null;
  return (
    <span className="cuenta-regresiva" role="timer">
      <span>{t("La Gran Noche en:")}</span>{" "}
      <b className="tabular-nums">{dos(cuenta.dias)}d {dos(cuenta.horas)}h {dos(cuenta.minutos)}m {dos(cuenta.segundos)}s</b>
    </span>
  );
}
