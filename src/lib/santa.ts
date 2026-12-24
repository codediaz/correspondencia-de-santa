import { expresionDe } from "./jerga";
import type { Locale } from "./locale";

export const sellosNavidenos = ["Muñeco de nieve", "Duende navideño", "Rodolfo"] as const;
export const sellos = { "Muñeco de nieve": "⛄", "Duende navideño": "🎄", Rodolfo: "🦌", Elfo: "🧝", Reno: "🦌", Luna: "☾", Zorro: "🦊", Casita: "⌂" } as const;
export type Sello = keyof typeof sellos;

export interface CartaInput {
  nombre: string;
  ciudad: string;
  carta: string;
}

/** "ajena": no es una carta para Santa (cuentas, tareas…). "cruel": ofensiva o dañina. "ayuda": alguien podría estar en peligro. */
export type MotivoRechazo = "ajena" | "cruel" | "ayuda";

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

/** Emergencias por país. Donde no hay seguridad del número, se pide marcar el del país sin citarlo. */
const EMERGENCIAS: Record<string, string> = {
  AR: "911", AU: "000", CA: "911", CO: "123", CR: "911", DO: "911", EC: "911", ES: "112", GB: "999", HN: "911", IE: "112",
  MX: "911", NZ: "111", PA: "911", PR: "911", PY: "911", SV: "911", US: "911", UY: "911", VE: "911",
};

/** Alguien habla de hacerse daño o de que se lo hacen: sin magia ni bromas, acompañar y llevarle a pedir ayuda. */
export function respuestaApoyo(locale: Locale = "es", pais?: string) {
  const numero = pais && Object.hasOwn(EMERGENCIAS, pais) ? EMERGENCIAS[pais] : undefined;
  return locale === "en-US"
    ? `Thank you for telling me. What you feel matters, and so do you. You don't have to go through this alone.\n\nPlease talk right now with someone you trust, such as family, a teacher, or a friend, and stay close to them. If you are in danger, call ${numero ?? "your local emergency number"}. There are people ready to listen and help you.\n\nWith all my love,\nSanta Claus`
    : `Gracias por contármelo. Lo que sientes importa, y tú también. No tienes que pasar por esto a solas.\n\nPor favor, habla ahora mismo con alguien de confianza, como tu familia, una profesora o un amigo, y quédate cerca de esa persona. Si estás en peligro, llama al ${numero ?? "número de emergencias de tu país"}. Hay personas listas para escucharte y ayudarte.\n\nCon todo mi cariño,\nSanta Claus`;
}

/** Carta triste sin IA: compañía en vez de fiesta. */
export function respuestaConsuelo({ nombre, ciudad }: CartaInput, locale: Locale = "es") {
  return locale === "en-US"
    ? `Dear ${nombre},\n\nI read your letter from ${ciudad} slowly, sitting by the fire. Thank you for trusting me with something so important. It is okay to feel sad or afraid, even at Christmas.\n\nShare what you feel with someone who loves you, and let them give you a long hug. I am sending you one too, all the way from the North Pole.\n\nWith all my love,\nSanta Claus`
    : `${saludar(nombre)}:\n\nLeí tu carta desde ${ciudad} despacio, junto a la chimenea. Gracias por confiarme algo tan importante. Está bien sentir tristeza o miedo, también en Navidad.\n\nCuéntale lo que sientes a alguien que te quiera y deja que te dé un abrazo largo. Yo te mando otro desde el Polo Norte, de los que abrigan por dentro.\n\nCon todo mi cariño,\nSanta Claus`;
}

type PlantillaSanta = (input: CartaInput & { expresion: string }) => string;

// Con un nombre y una ciudad corrientes, cada plantilla queda entre 350 y 400 caracteres.
const PLANTILLAS_SANTA: PlantillaSanta[] = [
  ({ nombre, ciudad, expresion }) =>
    `${saludar(nombre)}:\n\n` +
    `${expresion} Tu carta llegó desde ${ciudad} hasta el Polo Norte y acabo de leerla junto a la chimenea, con una taza de chocolate caliente. Los elfos se asomaron para escucharla y terminaron aplaudiendo.\n\n` +
    `Rodolfo ya está puliendo su nariz brillante. Sigue compartiendo tu alegría con quienes más quieres, que esa es la verdadera magia.\n\n` +
    `Con todo mi cariño,\nSanta Claus`,

  ({ nombre, ciudad, expresion }) =>
    `¡Hola, ${nombre}!\n\n` +
    `${expresion} Hoy sonó la campanita del buzón mágico y era tu carta, recién llegada de ${ciudad}. La leí en voz alta en el taller y nos sacó una gran sonrisa a mí y a todos los elfos.\n\n` +
    `Ya marqué tu ciudad en el gran mapa del trineo. Esta Navidad regala muchos abrazos, de esos que calientan mucho más que mi abrigo rojo.\n\n` +
    `Un abrazo gigante,\nSanta Claus`,

  ({ nombre, ciudad, expresion }) =>
    `${saludar(nombre)}:\n\n` +
    `${expresion} ¡Gracias por escribirme desde ${ciudad}! Afuera nevaba mucho cuando llegó tu carta, y en el taller hicimos una pausa para leerla juntos. Hasta los renos levantaron las orejas para no perderse nada.\n\n` +
    `Nunca dejes de creer en la magia de estas fiestas: vive en cada gesto amable que tienes con los demás.\n\n` +
    `Con afecto navideño,\nSanta Claus`,

  ({ nombre, ciudad, expresion }) =>
    `¡Jo, jo, jo! Saludos, ${nombre}:\n\n` +
    `${expresion} Recibí tu hermosa carta desde ${ciudad} y la guardé en mi cajón favorito, el de las que me alegran el día. Mensajes como el tuyo llenan de energía y de risas a todo el taller.\n\n` +
    `Rodolfo y yo estamos dejando listo el trineo. Mira al cielo en Nochebuena y piensa muy fuerte en tu deseo más bonito.\n\n` +
    `¡Feliz Navidad!\nSanta Claus`,
];

const englishReplies: PlantillaSanta[] = [
  ({ nombre, ciudad, expresion }) => `Dear ${nombre},

${expresion} Your letter made it all the way from ${ciudad} to the North Pole! I read it by the fire with a mug of hot cocoa while the elves wrapped the last presents. Rudolph poked his shiny nose over my shoulder to peek.

Keep sharing your joy with the people you love most. That is where the real magic of Christmas lives.

Merry Christmas!
Santa Claus`,
  ({ nombre, ciudad, expresion }) => `Ho, ho, ho, ${nombre}!

${expresion} Guess what landed in my magic mailbox today? A letter from you! I read it out loud in the workshop, and all the elves clapped until their hats fell off.

We are sending a great big Christmas hug all the way to ${ciudad}. Pass it on to someone who needs one, because hugs always grow bigger when you share them.

Your friend,
Santa Claus`,
  ({ nombre, ciudad, expresion }) => `Dear ${nombre},

${expresion} Snow was falling on my workshop when your letter from ${ciudad} arrived. We took a cozy little cocoa break to read it, and even the reindeer perked up their ears to listen in. Thank you for thinking of us!

Never stop believing in the magic of this season. It shines in every kind thing you do, even the smallest ones.

With love,
Santa Claus`,
  ({ nombre, ciudad, expresion }) => `Hello, ${nombre}!

${expresion} Thank you for writing to me from ${ciudad}. I put your letter in my favorite drawer, the one for the letters that brighten my whole day.

An elf just rang the sleigh bells outside my window, so it is time to check the sleigh with Rudolph. Look up at the sky on Christmas Eve and think of your very happiest wish.

With love,
Santa Claus`,
];

/** Respuesta de Santa sin IA, a partir de los datos de la carta y con una expresión del país. */
export function generarRespuesta({ nombre, ciudad, carta, pais }: CartaInput & { pais?: string }, locale: Locale = "es"): string {
  const replies = locale === "en-US" ? englishReplies : PLANTILLAS_SANTA;
  const indice =
    (nombre.length + ciudad.length + carta.length) % replies.length;
  return replies[indice]({ nombre, ciudad, carta, expresion: expresionDe(pais, locale) });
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
