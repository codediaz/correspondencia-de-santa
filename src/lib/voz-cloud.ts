import { GoogleAuth } from "google-auth-library";
import type { Locale } from "./locale";

const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] });

export function parametrosVoz(texto: string, locale: Locale) {
  const ingles = locale === "en-US";
  const languageCode = ingles ? "en-US" : "es-US";
  const nombre = ingles ? process.env.SANTA_VOICE_EN : process.env.SANTA_VOICE_ES;
  const name = nombre || (ingles ? "en-US-Standard-D" : "es-US-Standard-B");
  if (!name.startsWith(languageCode + "-Standard-") || !/^[a-z]{2}-US-Standard-[A-Z]$/.test(name)) {
    throw new Error("Voz Standard no válida");
  }
  if (!texto.trim() || texto.length > 900) throw new Error("Texto fuera del límite");
  return {
    input: { text: texto },
    voice: { languageCode, name },
    audioConfig: { audioEncoding: "MP3", pitch: -4, speakingRate: 0.88 },
  };
}

export async function sintetizar(texto: string, locale: Locale) {
  const data = parametrosVoz(texto, locale);
  const respuesta = await auth.request<{ audioContent: string }>({
    url: "https://texttospeech.googleapis.com/v1/text:synthesize",
    method: "POST", data, timeout: 12000, retry: false,
  });
  if (!respuesta.data.audioContent) throw new Error("MP3 vacío");
  return Buffer.from(respuesta.data.audioContent, "base64");
}
