import type { Locale } from "./locale";

export function prepararVoz(locale: Locale) {
  const ctrl = new AbortController();
  let ctx: AudioContext | undefined;
  try {
    ctx = new AudioContext();
    void ctx.resume().catch(() => {});
  } catch { /* La postal se puede leer aunque el dispositivo no permita audio. */ }

  // El audio se solicita durante la caminata y se reproduce al abrir el sobre.
  let abrir!: () => void;
  const apertura = new Promise<void>(resolve => { abrir = resolve; });

  async function reproducir(res: Response, audio: AudioContext) {
    if (!res.ok || !res.body) throw new Error("TTS " + res.status);
    const reader = res.body.getReader();
    let resto = new Uint8Array(0);
    let recibido = false;
    let siguiente = 0;
    while (!ctrl.signal.aborted) {
      const { done, value } = await reader.read();
      if (done || ctrl.signal.aborted) break;
      const bytes = new Uint8Array(resto.length + value.length);
      bytes.set(resto);
      bytes.set(value, resto.length);
      const n = Math.floor(bytes.length / 2);
      resto = bytes.slice(n * 2);
      if (!n) continue;
      const pcm = new DataView(bytes.buffer);
      const buffer = audio.createBuffer(1, n, 24000);
      const canal = buffer.getChannelData(0);
      for (let i = 0; i < n; i++) canal[i] = pcm.getInt16(i * 2, true) / 32768;
      if (!recibido) await apertura;
      if (ctrl.signal.aborted) return;
      const fuente = audio.createBufferSource();
      fuente.buffer = buffer;
      fuente.connect(audio.destination);
      const inicio = Math.max(siguiente, audio.currentTime);
      fuente.start(inicio);
      siguiente = inicio + buffer.duration;
      recibido = true;
    }
    if (!recibido) throw new Error("TTS sin audio");
  }

  return {
    abrir,
    async leer(texto: string) {
      if (!ctx || !texto.trim() || ctrl.signal.aborted) return;
      try {
        const respuesta = await fetch("/api/carta/voz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ texto, locale }),
          signal: ctrl.signal,
        });
        await reproducir(respuesta, ctx);
      } catch {
        if (!ctrl.signal.aborted && process.env.NODE_ENV === "development") {
          console.warn("[Santa] Falló Gemini TTS. La postal queda disponible sin audio.");
        }
      }
    },
    detener() {
      ctrl.abort();
      abrir();
      void ctx?.close();
    },
  };
}
