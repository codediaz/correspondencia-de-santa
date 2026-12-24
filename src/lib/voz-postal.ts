import { conPlazo } from "./plazo";
import type { Locale } from "./locale";
import type { CartaRecord } from "./santa";

export type EstadoVoz = "cargando" | "lista" | "leyendo" | "error" | "sinVoz";

function vozDelDispositivo(sintesis: SpeechSynthesis, locale: Locale) {
  const idioma = locale === "en-US" ? "en" : "es";
  const disponibles = sintesis.getVoices().filter(voz =>
    voz.localService && voz.lang.toLowerCase().split(/[-_]/)[0] === idioma
  );
  const preferida = /\b(jorge|pablo|diego|juan|raul|raúl|miguel|carlos|césar|andrés|alonso|david|daniel|alex|fred|mark|james|male)\b/i;
  return disponibles.find(voz => preferida.test(voz.name)) ?? disponibles[0];
}

// Audio PCM por postal, limitado al ciclo de vida de la página.
export type CacheVoz = Map<string, AudioBuffer | null>;

export function prepararVoz(locale: Locale, estado: (valor: EstadoVoz) => void, cache: CacheVoz = new Map()) {
  const ctrl = new AbortController();
  function recordar(id: string, buffer: AudioBuffer | null) {
    cache.set(id, buffer);
    if (cache.size > 4) cache.delete(cache.keys().next().value!);
  }
  const sintesis = window.speechSynthesis;
  // Algunos navegadores cargan el catálogo de voces en la primera consulta.
  sintesis?.getVoices();
  let ctx: AudioContext | undefined;
  try {
    ctx = new AudioContext();
    void ctx.resume().catch(() => {});
  } catch { /* La lectura del sistema funciona sin Web Audio. */ }

  let abierta = false;
  let reproducir: (() => void) | undefined;
  let frase: SpeechSynthesisUtterance | undefined;
  let espera: number | undefined;
  function alAbrir(iniciar: () => void) {
    if (ctrl.signal.aborted) return;
    if (abierta) iniciar();
    else reproducir = iniciar;
  }

  function leerLocal(texto: string) {
    if (!sintesis || !window.SpeechSynthesisUtterance) return estado("sinVoz");
    const voz = vozDelDispositivo(sintesis, locale);
    // No enviar contenido privado a un servicio de voz remoto del navegador.
    if (!voz) return estado("sinVoz");
    frase = new SpeechSynthesisUtterance(texto);
    frase.voice = voz;
    frase.lang = voz.lang;
    frase.pitch = 0.78;
    frase.rate = 0.88;
    function terminar(valor: EstadoVoz) {
      clearTimeout(espera);
      if (!ctrl.signal.aborted) estado(valor);
    }
    frase.onstart = () => terminar("leyendo");
    frase.onend = () => terminar("lista");
    frase.onerror = () => terminar("error");
    espera = window.setTimeout(() => {
      sintesis.cancel();
      terminar("error");
    }, 4000);
    try {
      sintesis.speak(frase);
    } catch {
      terminar("error");
    }
  }

  return {
    abrir() {
      abierta = true;
      reproducir?.();
      reproducir = undefined;
    },
    async leer(postal: Pick<CartaRecord, "id" | "audio" | "respuesta">) {
      if (ctrl.signal.aborted) return;
      const local = () => leerLocal(postal.respuesta);
      if (!postal.audio || !ctx) return alAbrir(local);
      const audio = ctx;
      try {
        let buffer = cache.get(postal.id);
        if (buffer === undefined) {
          estado("cargando");
          const res = await fetch("/api/carta/voz", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: postal.id }),
            signal: conPlazo(ctrl.signal, 16000),
          });
          if (!res.ok) throw new Error("Audio no disponible");
          buffer = await audio.decodeAudioData(await res.arrayBuffer());
          if (ctrl.signal.aborted) return;
          recordar(postal.id, buffer);
        }
        if (!buffer) return alAbrir(local);
        const pcm = buffer;
        alAbrir(() => {
          if (audio.state === "suspended") void audio.resume().catch(() => { if (!ctrl.signal.aborted) local(); });
          const fuente = audio.createBufferSource();
          fuente.buffer = pcm;
          fuente.connect(audio.destination);
          fuente.onended = () => { if (!ctrl.signal.aborted) estado("lista"); };
          fuente.start();
          estado("leyendo");
        });
      } catch {
        if (!ctrl.signal.aborted) recordar(postal.id, null);
        alAbrir(local);
      }
    },
    detener() {
      ctrl.abort();
      clearTimeout(espera);
      if (frase) sintesis.cancel();
      void ctx?.close();
    },
  };
}
