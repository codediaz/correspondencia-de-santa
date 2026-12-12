import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { preferredLocale } from "@/lib/locale";

const DEFAULT_TTS_MODEL = "gemini-2.5-flash-preview-tts";
const DEFAULT_VOICE = "Charon";

const esquemaVoz = z.object({
  texto: z.string().trim().min(1).max(1500),
  locale: z.enum(["es", "en-US"]).optional(),
});

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY no configurada." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido." }, { status: 400 });
  }

  const parsed = esquemaVoz.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Texto inválido para generar voz." },
      { status: 400 },
    );
  }

  const locale =
    parsed.data.locale ?? preferredLocale(request.headers.get("accept-language"));
  const model = process.env.GEMINI_TTS_MODEL?.trim() || DEFAULT_TTS_MODEL;
  const voiceName = process.env.GEMINI_VOICE?.trim() || DEFAULT_VOICE;

  const textoLimpio = parsed.data.texto.replace(/\bjo,?\s*jo,?\s*jo\b/gi, "Ho, ho, ho");

  const prompt =
    locale === "en-US"
      ? `You are Santa Claus, a man aged 65 to 75. Read only the postcard in natural American English. Keep your voice deep, warm, gently gravelly and joyful throughout. Speak at a relaxed storytelling pace with a smile, a short pause after the greeting and a tender farewell:\n\n${textoLimpio}`
      : `Eres Papá Noel, un hombre mayor de entre 65 y 75 años. Lee únicamente la postal en español latinoamericano. Mantén una voz masculina grave, cálida, ronca y alegre durante toda la lectura. Cuenta la historia con calma y una sonrisa, como junto a la chimenea. Haz una breve pausa tras el saludo y despídete con ternura:\n\n${textoLimpio}`;

  try {
    const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } });
    const stream = await ai.models.generateContentStream({
      model,
      contents: prompt,
      config: {
        abortSignal: request.signal,
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });

    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            const parts = chunk.candidates?.[0]?.content?.parts ?? [];
            for (const part of parts) {
              if (part.inlineData?.data) {
                const pcm = Buffer.from(part.inlineData.data, "base64");
                controller.enqueue(new Uint8Array(pcm));
              }
            }
          }
          controller.close();
        } catch (err) {
          console.error("Error en stream de voz Gemini TTS:", err);
          controller.error(err);
        }
      },
    });

    return new NextResponse(readable, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Error al generar voz con Gemini TTS:", err);
    return NextResponse.json(
      { error: "No se pudo generar la voz de Santa." },
      { status: 500 },
    );
  }
}
