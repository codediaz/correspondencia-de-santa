export type Franja = "amanecer" | "dia" | "atardecer" | "noche";

export function franjaDeHora(hora: number): Franja {
  if (hora >= 6 && hora < 8) return "amanecer";
  if (hora >= 8 && hora < 17) return "dia";
  if (hora >= 17 && hora < 19) return "atardecer";
  return "noche";
}

/** Diferencia con el reloj real que pide `?ahora=2026-12-24T23:59:50` (hora local), o 0 si no es válida. */
export function desfaseDePrueba(busqueda: string, real: number): number {
  const prueba = new URLSearchParams(busqueda).get("ahora") ?? "";
  const fecha = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(prueba) ? new Date(prueba).getTime() : NaN;
  return Number.isNaN(fecha) ? 0 : fecha - real;
}

let desfase: number | undefined;
/** Reloj del visitante. Con `?ahora=` arranca en ese instante al cargar la página y sigue corriendo. */
export function ahoraLocal(): Date {
  desfase ??= desfaseDePrueba(window.location.search, Date.now());
  return new Date(Date.now() + desfase);
}

export const LUCES_POR_NIVEL = 8;
/** Luces encendidas en la torre: una por cada día de diciembre, hasta las 24 (tres niveles) en Nochebuena. */
export function lucesDeAdviento(ahora: Date): number {
  if (ahora.getMonth() !== 11 || ahora.getDate() > 25) return 0;
  return Math.min(ahora.getDate(), 3 * LUCES_POR_NIVEL);
}

/** Franja según el reloj del visitante. `?hora=0…23` la sobrescribe para probarla. */
export function franjaLocal(busqueda = window.location.search, ahora = ahoraLocal()): Franja {
  const prueba = new URLSearchParams(busqueda).get("hora") ?? "";
  const valida = /^\d{1,2}$/.test(prueba) && Number(prueba) < 24;
  return franjaDeHora(valida ? Number(prueba) : ahora.getHours());
}

export type Cuenta = { dias: number; horas: number; minutos: number; segundos: number };

/** Tiempo hasta las 00:00 locales del próximo 25 de diciembre, o `null` durante ese mismo día. */
export function cuentaNavidad(ahora: Date): Cuenta | null {
  if (ahora.getMonth() === 11 && ahora.getDate() === 25) return null;
  let meta = new Date(ahora.getFullYear(), 11, 25);
  if (meta <= ahora) meta = new Date(ahora.getFullYear() + 1, 11, 25);
  const total = Math.ceil((meta.getTime() - ahora.getTime()) / 1000);
  return {
    dias: Math.floor(total / 86400),
    horas: Math.floor(total / 3600) % 24,
    minutos: Math.floor(total / 60) % 60,
    segundos: total % 60,
  };
}
