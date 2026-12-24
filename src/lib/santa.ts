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

// Diez escenas del taller y cinco deseos forman cincuenta postales por idioma.
const postales = {
  es: {
    escenas: [
      "Abrí tu sobre junto a la ventana del taller. Un copo se quedó en el cristal y, por un momento, tuve la impresión de que también él se había detenido a leer conmigo.",
      "Rodolfo oyó el crujido del papel y asomó la nariz por encima de mi hombro. Le acerqué una silla y allí nos quedamos los dos, compartiendo un rato de lectura.",
      "Estaba remendando un bolsillo de mi abrigo cuando llegó el correo. Guardé la aguja, encendí la lámpara de mi mesa y me tomé un momento para leer tus palabras.",
      "La campana de la estación acababa de sonar cuando un duende me acercó tu sobre. Todavía llevaba las manoplas puestas y tuve que quitármelas para abrirlo con cuidado.",
      "Hoy encontré tu carta encima de mi cuaderno de rutas. Aparté los mapas, acerqué mi sillón al fuego y disfruté de ese pequeño viaje que se puede hacer leyendo.",
      "La señora Claus estaba sacando pan del horno cuando abrí tu carta. Me guardó una rebanada y se sentó a mi lado mientras yo terminaba de leer junto a la cocina.",
      "Tu sobre llegó mientras colgábamos una estrella de papel. Dejé la escalera junto al árbol y me senté en el último peldaño para dedicarle un rato a tu carta.",
      "Esta tarde el viento hizo bailar los cascabeles del trineo. Cerré la puerta del taller, puse tu carta bajo la luz de mi lámpara y disfruté de leerte en calma.",
      "Había un lápiz detrás de mi oreja y otro entre mis dedos cuando empecé a contestarte. Los duendes se echaron a reír al verme buscar por todas partes con qué escribir.",
      "Me llevé tu carta al rincón donde guardo los libros. Allí hay una manta de cuadros y una silla que cruje un poquito cada vez que me inclino para leer una línea.",
    ],
    deseos: [
      "Deseo que esta Navidad alguien te escuche con tiempo, como yo he podido hacer hoy. A veces lo más bonito que podemos regalarnos es un rato de compañía.",
      "Ojalá el año que empieza te traiga algo que aprender por puro gusto y una persona con quien compartir tu primer intento. Me alegrará pensar en ti ese día.",
      "Te deseo un día con sitio para las cosas pequeñas, desde una conversación tranquila hasta una risa inesperada. Aquí tienes un amigo que se acuerda de ti.",
      "Mi deseo para ti es que encuentres un lugar donde puedas ser tú y contar lo que sientes. Desde este rincón nevado te mando un abrazo para cuando lo necesites.",
      "Espero que estas fiestas te dejen un recuerdo sencillo y bonito, de esos que vuelven a la memoria mucho después y todavía consiguen dibujarnos una sonrisa.",
    ],
  },
  "en-US": {
    escenas: [
      "I opened your envelope by the workshop window. A snowflake caught on the glass, and for a moment it looked as though it had stopped there to read along with me.",
      "Rudolph heard the paper rustle and poked his nose over my shoulder. I pulled up a chair and the two of us spent a quiet moment together with your letter.",
      "I was mending a pocket in my red coat when the mail arrived. I put my needle away, turned on my desk lamp and took a little time to enjoy the words you sent.",
      "The station bell had just rung when an elf brought me your envelope. I still had my mittens on and had to slip them off so I could open your letter carefully.",
      "I found your letter on top of my book of sleigh routes. I set my maps aside and pulled my chair up to the fire for the kind of journey you can take by reading.",
      "Mrs. Claus was taking bread out of the oven when I opened your letter. She saved me a warm slice and sat beside me while I finished reading at the kitchen table.",
      "Your envelope arrived while we were hanging a paper star. I left the ladder by the tree and perched on the bottom step to give your letter my full attention.",
      "This afternoon the wind set the sleigh bells ringing all by itself. I shut the workshop door, set your letter under my lamp and enjoyed a quiet moment with it.",
      "I had a pencil behind my ear and another in my hand as I sat down to answer you. The elves had a good laugh when I asked if anyone had seen something to write with.",
      "I took your letter over to the corner where I keep my books. There is a checked blanket there and a chair that creaks a little whenever I lean in to read a line.",
    ],
    deseos: [
      "My Christmas wish is that someone takes the time to listen to you, just as I got to do today. A little time together is one of the loveliest gifts I know.",
      "May the new year bring you something to learn just for the fun of it and someone to share your very first try. I will be smiling at the thought of you that day.",
      "I wish you a day with room for the little things, from a quiet conversation to a laugh you never saw coming. You have a friend up here who is thinking of you.",
      "My wish for you is a place where you can be yourself and say how you feel. From this snowy corner of the world I am sending a hug for whenever you need one.",
      "I hope these holidays leave you with a lovely little memory, the kind that comes back to you long afterwards and still manages to put a smile on your face.",
    ],
  },
};

const turnos = { es: Math.floor(Math.random() * 50), "en-US": Math.floor(Math.random() * 50) };

export function generarRespuesta({ nombre, ciudad }: CartaInput & { pais?: string }, locale: Locale = "es"): string {
  const { escenas, deseos } = postales[locale];
  const turno = turnos[locale];
  // Siete es coprimo con cincuenta: se recorren todas las combinaciones antes de repetir.
  turnos[locale] = (turno + 7) % (escenas.length * deseos.length);
  const saludo = locale === "es" ? saludar(nombre) + ":" : "Dear " + nombre + ",";
  const firma = locale === "es" ? `Un abrazo hasta ${ciudad},` : `Sending love to ${ciudad},`;
  return `${saludo}\n\n${escenas[turno % escenas.length]}\n\n${deseos[Math.floor(turno / escenas.length)]}\n\n${firma}\nSanta Claus`;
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
