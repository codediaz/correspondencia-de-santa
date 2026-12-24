/** Señal que se cancela con `origen` o al vencer el plazo. Como `AbortSignal.any`, que falta en Safari < 17.4 y Chrome < 116. */
export function conPlazo(origen: AbortSignal, ms: number): AbortSignal {
  const control = new AbortController();
  const cortar = () => { clearTimeout(reloj); control.abort(origen.reason); };
  const reloj = setTimeout(() => {
    origen.removeEventListener("abort", cortar);
    control.abort(new DOMException("Plazo agotado", "TimeoutError"));
  }, ms);
  if (origen.aborted) cortar();
  else origen.addEventListener("abort", cortar, { once: true });
  return control.signal;
}
