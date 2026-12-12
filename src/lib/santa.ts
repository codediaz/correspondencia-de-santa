export const sellosNavidenos = ["Muñeco de nieve", "Duende navideño", "Rodolfo"] as const;
export const sellos = { "Muñeco de nieve": "⛄", "Duende navideño": "🎄", Rodolfo: "🦌", Elfo: "🧝", Reno: "🦌", Luna: "☾", Zorro: "🦊", Casita: "⌂" } as const;
export type Sello = keyof typeof sellos;

export interface CartaInput {
  nombre: string;
  ciudad: string;
  carta: string;
}

export interface CartaRecord extends CartaInput {
  sello?: Sello;
  id: string;
  respuesta: string;
  fecha: string;
}

type PlantillaSanta = (input: CartaInput) => string;

const PLANTILLAS_SANTA: PlantillaSanta[] = [
  ({ nombre, ciudad }) =>
    `¡Jo, jo, jo! Querido/a ${nombre} de ${ciudad}:\n\n` +
    `Muchas gracias por enviarme tu carta hasta el Polo Norte. Acabo de leerla junto a la chimenea mientras los elfos terminan de envolver los últimos regalos en el taller.\n\n` +
    `Rodolfo ya está preparando su nariz brillante para iluminar el camino del trineo rumbo a ${ciudad}. Sigue compartiendo alegría y buenos deseos esta Navidad.\n\n` +
    `Con todo mi cariño,\nSanta Claus`,

  ({ nombre, ciudad }) =>
    `¡Hola, ${nombre}! Qué alegría recibir noticias tuyas desde ${ciudad}.\n\n` +
    `Tu carta llegó volando a nuestro buzón mágico y nos sacó una gran sonrisa a mí y a todos los elfos. Agradezco de corazón tus palabras y tu espíritu navideño.\n\n` +
    `Ya anoté tu visita en la ruta especial del trineo. ¡Nos vemos muy pronto bajo las estrellas de ${ciudad}!\n\n` +
    `Un abrazo gigante,\nSanta Claus`,

  ({ nombre, ciudad }) =>
    `Querido/a ${nombre} en ${ciudad}:\n\n` +
    `¡Gracias por escribirme! Aquí en el Polo Norte está nevando suavemente, y los elfos hicieron una pausa con chocolate caliente para celebrar que tu carta llegó a salvo.\n\n` +
    `Rodolfo y el resto del equipo del trineo están listos para surcar el cielo rumbo a ${ciudad} en Nochebuena. Nunca dejes de creer en la magia de estas fiestas.\n\n` +
    `Con afecto navideño,\nSanta Claus`,

  ({ nombre, ciudad }) =>
    `¡Jo, jo, jo! Saludos desde el Polo Norte, ${nombre}:\n\n` +
    `He recibido tu hermosa carta enviada desde ${ciudad} y quiero darte las gracias por tomarte el tiempo de escribirme. Cada mensaje como el tuyo llena de energía el taller de los elfos.\n\n` +
    `Prometo revisar los preparativos del trineo junto a Rodolfo para que la magia de la Navidad llegue con fuerza a ${ciudad}.\n\n` +
    `¡Feliz Navidad!\nSanta Claus`,
];

/**
 * Genera la respuesta de Santa a partir de los datos de la carta.
 * Diseñada para poder reemplazarse fácilmente por una llamada a un modelo de IA.
 */
export function generarRespuesta({ nombre, ciudad, carta }: CartaInput): string {
  const indice =
    (nombre.length + ciudad.length + carta.length) % PLANTILLAS_SANTA.length;
  return PLANTILLAS_SANTA[indice]({ nombre, ciudad, carta });
}
