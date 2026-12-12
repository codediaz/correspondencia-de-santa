import { NextResponse } from "next/server";
import { generarRespuesta, sellos, sellosNavidenos, type Sello, type CartaRecord } from "@/lib/santa";

const MAX_CARTA_LENGTH = 500;
const MAX_CARTAS_EN_MEMORIA = 30;

// Almacenamiento en memoria del servidor para las cartas recientes.
const cartasRecientes: CartaRecord[] = [];

export async function GET() {
  return NextResponse.json({ cartas: cartasRecientes });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const nombre = typeof body?.nombre === "string" ? body.nombre.trim() : "";
    const ciudad = typeof body?.ciudad === "string" ? body.ciudad.trim() : "";
    const carta = typeof body?.carta === "string" ? body.carta.trim() : "";

    if (!nombre || !ciudad || !carta) {
      return NextResponse.json(
        {
          error:
            "Por favor completa tu nombre, tu ciudad y tu carta para Santa.",
        },
        { status: 400 }
      );
    }

    if (carta.length > MAX_CARTA_LENGTH) {
      return NextResponse.json(
        {
          error: `La carta no puede superar los ${MAX_CARTA_LENGTH} caracteres.`,
        },
        { status: 400 }
      );
    }

    const respuesta = generarRespuesta({ nombre, ciudad, carta });

    const nuevoRegistro: CartaRecord = {
      sello: typeof body.sello === "string" && Object.hasOwn(sellos, body.sello) ? body.sello as Sello : sellosNavidenos[0],
      id: crypto.randomUUID(),
      nombre,
      ciudad,
      carta,
      respuesta,
      fecha: new Date().toISOString(),
    };

    cartasRecientes.unshift(nuevoRegistro);
    if (cartasRecientes.length > MAX_CARTAS_EN_MEMORIA) {
      cartasRecientes.length = MAX_CARTAS_EN_MEMORIA;
    }

    return NextResponse.json(
      { carta: nuevoRegistro, respuesta },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "No pudimos procesar tu carta. Inténtalo de nuevo." },
      { status: 400 }
    );
  }
}
