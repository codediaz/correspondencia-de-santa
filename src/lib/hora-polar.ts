export type Franja = "amanecer" | "dia" | "atardecer" | "noche";

export function franjaDeHora(hora: number): Franja {
  if (hora >= 6 && hora < 8) return "amanecer";
  if (hora >= 8 && hora < 17) return "dia";
  if (hora >= 17 && hora < 19) return "atardecer";
  return "noche";
}

const esPruebaMedianoche = (busqueda: string) => new URLSearchParams(busqueda).get("medianoche") === "1";

/**
 * Diferencia con el reloj real que piden `?ahora=2026-12-24T23:59:50` (hora local) o `?medianoche=1`
 * (23:59:55 de Nochebuena). Vale 0 si no hay prueba o no es válida.
 */
export function desfaseDePrueba(busqueda: string, real: number): number {
  if (esPruebaMedianoche(busqueda)) return new Date(new Date(real).getFullYear(), 11, 24, 23, 59, 55).getTime() - real;
  const prueba = new URLSearchParams(busqueda).get("ahora") ?? "";
  const fecha = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(prueba) ? new Date(prueba).getTime() : NaN;
  return Number.isNaN(fecha) ? 0 : fecha - real;
}

/**
 * Segundos de telón cerrado que pide `?medianoche=1&duracion=20`, entre 8 (lo que tarda el trineo en
 * entrar y salir) y 60. `undefined` sin la prueba de medianoche o con un valor no válido: rige la duración normal.
 */
export function duracionDePrueba(busqueda: string): number | undefined {
  const pedida = new URLSearchParams(busqueda).get("duracion") ?? "";
  if (!esPruebaMedianoche(busqueda) || !/^\d{1,4}$/.test(pedida)) return undefined;
  return Math.min(60, Math.max(8, Number(pedida)));
}

let desfase: number | undefined;
/** Instante en que quedó detenido el reloj de `?medianoche=1`, a la espera de que la aldea esté dibujada. */
let retenido: number | undefined;
export const relojRetenido = () => retenido !== undefined;
/** Pone en marcha el reloj retenido: los cinco segundos cuentan desde que hay algo que ver. */
export function soltarReloj() {
  if (retenido === undefined || desfase === undefined) return;
  desfase -= Date.now() - retenido;
  retenido = undefined;
}
/** Reloj del visitante. Con `?ahora=` arranca en ese instante al cargar la página y sigue corriendo. */
export function ahoraLocal(destino = new Date()): Date {
  if (desfase === undefined) {
    desfase = desfaseDePrueba(window.location.search, Date.now());
    if (esPruebaMedianoche(window.location.search)) retenido = Date.now();
  }
  destino.setTime((retenido ?? Date.now()) + desfase);
  return destino;
}

/** Segundos desde medianoche al cargar la página. Solo afecta a la esfera de la torre. */
export function inicioTorre(busqueda: string): number | undefined {
  const hora = new URLSearchParams(busqueda).get("hora") ?? "";
  const partes = /^([01]?\d|2[0-3])(?::([0-5]\d))?$/.exec(hora);
  if (!partes) return undefined;
  return Number(partes[1]) * 3600 + Number(partes[2] ?? 0) * 60;
}

export function segundosTorre(inicio: number | undefined, transcurridosMs: number, local = ahoraLocal): number {
  if (inicio !== undefined) return (inicio + transcurridosMs / 1000) % 86400;
  const fecha = local();
  return fecha.getHours() * 3600 + fecha.getMinutes() * 60 + fecha.getSeconds() + fecha.getMilliseconds() / 1000;
}

export const LUCES_POR_NIVEL = 8;
/** Luces encendidas en la torre: una por cada día de diciembre, hasta las 24 (tres niveles) en Nochebuena. */
export function lucesDeAdviento(ahora: Date): number {
  if (ahora.getMonth() !== 11 || ahora.getDate() > 25) return 0;
  return Math.min(ahora.getDate(), 3 * LUCES_POR_NIVEL);
}

/** Hora según el reloj del visitante. `?hora=0…23` la sobrescribe para probarla. */
export function horaAldea(busqueda = window.location.search, ahora = ahoraLocal()): number {
  const inicio = inicioTorre(busqueda);
  return inicio === undefined ? ahora.getHours() : Math.floor(inicio / 3600);
}

export function franjaLocal(busqueda = window.location.search, ahora = ahoraLocal()): Franja {
  return franjaDeHora(horaAldea(busqueda, ahora));
}

/** Blacky duerme de 22:00 a 7:00, hora del visitante. */
export function duermeBlacky(hora: number): boolean {
  return hora >= 22 || hora < 7;
}

export type Cuenta = { dias: number; horas: number; minutos: number; segundos: number };

/** Milisegundos hasta las próximas 00:00 locales del 25 de diciembre. */
export function msHastaNavidad(ahora: Date): number {
  let meta = new Date(ahora.getFullYear(), 11, 25);
  if (meta <= ahora) meta = new Date(ahora.getFullYear() + 1, 11, 25);
  return meta.getTime() - ahora.getTime();
}

/** Margen tras las 00:00 del 25 en que quien abre la página todavía ve pasar el trineo. */
export const LLEGADA_TARDIA_MS = 5 * 60_000;
export function recienPasadaMedianoche(ahora: Date): boolean {
  const pasado = ahora.getTime() - new Date(ahora.getFullYear(), 11, 25).getTime();
  return pasado >= 0 && pasado < LLEGADA_TARDIA_MS;
}

/** Tiempo hasta las 00:00 locales del próximo 25 de diciembre, o `null` durante ese mismo día. */
export function cuentaNavidad(ahora: Date): Cuenta | null {
  if (ahora.getMonth() === 11 && ahora.getDate() === 25) return null;
  const total = Math.ceil(msHastaNavidad(ahora) / 1000);
  return {
    dias: Math.floor(total / 86400),
    horas: Math.floor(total / 3600) % 24,
    minutos: Math.floor(total / 60) % 60,
    segundos: total % 60,
  };
}
