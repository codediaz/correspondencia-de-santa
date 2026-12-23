import type { Locale } from "./locale";

export const sellosNavidenos = ["Muñeco de nieve", "Duende navideño", "Rodolfo"] as const;
export const sellos = { "Muñeco de nieve": "⛄", "Duende navideño": "🎄", Rodolfo: "🦌", Elfo: "🧝", Reno: "🦌", Luna: "☾", Zorro: "🦊", Casita: "⌂" } as const;
export type Sello = keyof typeof sellos;

export interface CartaInput {
  nombre: string;
  ciudad: string;
  carta: string;
}

/** "ajena": no es una carta para Santa (cuentas, tareas…). "cruel": ofensiva o dañina. */
export type MotivoRechazo = "ajena" | "cruel";

export interface CartaRecord extends CartaInput {
  pais?: string;
  sello?: Sello;
  locale?: Locale;
  audio?: boolean;
  guardada?: boolean;
  /** Carta no apta: Santa responde, pero no se guarda. */
  rechazada?: boolean;
  motivo?: MotivoRechazo;
  id: string;
  respuesta: string;
  fecha: string;
}

const FEMENINOS = new Set("abigail araceli beatriz belen carmen caridad carol consuelo dolores elizabeth esther flor ines irene isabel jazmin judith karen leonor lourdes luz mabel maribel marisol mercedes milagros miriam monserrat montserrat nicole noemi paz pilar raquel rocio rosario ruth soledad sol yasmin".split(" "));
const MASCULINOS = new Set("aaron abel adrian agustin alvaro andres angel axel benjamin borja bautista carlos cesar cristian cristobal daniel david diego edgar elias emmanuel enrique esteban fabian felipe felix fermin gabriel gael german gaspar hector hugo ian isaac ismael ivan jaime javier jesus joaquin joel jonas jorge jose josue juan julian kevin lucas luis manuel marcos martin mateo matias miguel moises nicolas oliver omar oscar rafael ramon raul ruben samuel santos sebastian simon thiago tomas victor vicente william xavier".split(" "));
/** Terminan en -a u -o, pero se usan para cualquier género o contradicen la regla. */
const AMBIGUOS = new Set("noa luca nicola sasha joshua akira amparo socorro".split(" "));

/** Saludo según el primer nombre; si no es claro, uno neutro en vez de adivinar. */
export function saludar(nombre: string): string {
  const primero = nombre.trim().split(/[\s-]+/)[0].normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (FEMENINOS.has(primero)) return `Querida ${nombre}`;
  if (MASCULINOS.has(primero)) return `Querido ${nombre}`;
  if (primero.length > 2 && !AMBIGUOS.has(primero)) {
    if (primero.endsWith("a")) return `Querida ${nombre}`;
    if (primero.endsWith("o")) return `Querido ${nombre}`;
  }
  return `Hola, ${nombre}`;
}

/** La carta llevaba un teléfono, un correo o una dirección. */
export function respuestaDatosPersonales(locale: Locale = "es") {
  return locale === "en-US"
    ? "Thank you for writing to me! Your letter has a phone number, email or address, and anyone can read this mailbox. I set it aside to keep you safe. Will you write it again without those details?\n\nWith love,\nSanta Claus"
    : "¡Gracias por escribirme! Tu carta lleva un teléfono, un correo o una dirección, y este buzón lo puede leer cualquiera. La dejé a un lado para cuidarte. ¿Me la escribes de nuevo sin esos datos?\n\nCon cariño,\nSanta Claus";
}

type PlantillaSanta = (input: CartaInput) => string;

const PLANTILLAS_SANTA: PlantillaSanta[] = [
  ({ nombre, ciudad }) =>
    `¡Jo, jo, jo! ${saludar(nombre)} de ${ciudad}:\n\n` +
    `Muchas gracias por enviarme tu carta hasta el Polo Norte. Acabo de leerla junto a la chimenea.\n\n` +
    `Rodolfo ya está preparando su nariz brillante. Sigue compartiendo alegría esta Navidad.\n\n` +
    `Con todo mi cariño,\nSanta Claus`,

  ({ nombre, ciudad }) =>
    `¡Hola, ${nombre}! Qué alegría recibir noticias tuyas desde ${ciudad}.\n\n` +
    `Tu carta llegó volando a nuestro buzón mágico y nos sacó una gran sonrisa a mí y a los elfos.\n\n` +
    `Ya anoté tu casa en la ruta del trineo. ¡Feliz Navidad!\n\n` +
    `Un abrazo gigante,\nSanta Claus`,

  ({ nombre, ciudad }) =>
    `${saludar(nombre)} de ${ciudad}:\n\n` +
    `¡Gracias por escribirme! Aquí en el Polo Norte los elfos celebraron tu carta con chocolate caliente.\n\n` +
    `Nunca dejes de creer en la magia de estas fiestas.\n\n` +
    `Con afecto navideño,\nSanta Claus`,

  ({ nombre, ciudad }) =>
    `¡Jo, jo, jo! Saludos desde el Polo Norte, ${nombre}:\n\n` +
    `Recibí tu hermosa carta desde ${ciudad}. Cada mensaje como el tuyo llena de energía el taller.\n\n` +
    `Rodolfo y yo ya estamos preparando el trineo.\n\n` +
    `¡Feliz Navidad!\nSanta Claus`,
];

/**
 * Genera la respuesta de Santa a partir de los datos de la carta.
 * Diseñada para poder reemplazarse fácilmente por una llamada a un modelo de IA.
 */
const englishReplies: PlantillaSanta[] = [
  ({ nombre, ciudad }) => `Dear ${nombre},

Your letter made it all the way from ${ciudad}! I read it by the fire while the elves wrapped presents. Rudolph poked his shiny nose over my shoulder to peek.

Merry Christmas!
Santa Claus`,
  ({ nombre, ciudad }) => `Ho, ho, ho, ${nombre}!

Guess what landed in my mailbox today? A letter from you! The elves and I are sending a big Christmas hug all the way to ${ciudad}.

Your friend,
Santa Claus`,
  ({ nombre, ciudad }) => `Dear ${nombre},

Snow was falling on my workshop when your letter from ${ciudad} arrived. We took a little cocoa break to read it. Thank you for thinking of us!

With love from the North Pole,
Santa Claus`,
  ({ nombre, ciudad }) => `Hello, ${nombre}!

Thank you for writing from ${ciudad}. An elf just rang the sleigh bells outside my window. Time to check the sleigh with Rudolph! I hope your Christmas is full of happy surprises.

With love,
Santa Claus`,
];

export function generarRespuesta({ nombre, ciudad, carta }: CartaInput, locale: Locale = "es"): string {
  const replies = locale === "en-US" ? englishReplies : PLANTILLAS_SANTA;
  const indice =
    (nombre.length + ciudad.length + carta.length) % replies.length;
  return replies[indice]({ nombre, ciudad, carta });
}

/** Mensaje de cariño cuando una carta no se guarda y no hay respuesta de la IA. */
export function respuestaModeradaSanta(locale: Locale = "es", motivo: MotivoRechazo = "cruel"): string {
  if (motivo === "ajena") {
    return locale === "en-US"
      ? "That tickled my beard! But it doesn't look like a letter to Santa. Tell me about you: what do you wish for this Christmas, and who would you like to share it with?\n\nI'll be waiting,\nSanta Claus"
      : "¡Qué cosquillas en la barba! Pero esto no parece una carta para Santa. Mejor cuéntame de ti: ¿qué deseas esta Navidad y con quién te gustaría compartirla?\n\nTe espero,\nSanta Claus";
  }
  if (locale === "en-US") {
    return "Thank you for writing to me. Some days are hard, and I care about you just the same. I'll set this letter aside. If something is hurting you, talk to someone you trust. Will you write me another one full of good wishes?\n\nWith love,\nSanta Claus";
  }
  return "Gracias por escribirme. Hay días difíciles y te quiero igual. Dejaré esta carta a un lado. Si algo te duele, habla con alguien de confianza. ¿Me escribes otra llena de buenos deseos?\n\nCon cariño,\nSanta Claus";
}
