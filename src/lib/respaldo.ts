import type { Locale } from "./locale";
import { pulirNombre } from "./redaccion";
import { generarRespuesta, respuestaApoyo, respuestaConsuelo, respuestaDatosPersonales, respuestaModeradaSanta, type CartaInput, type MotivoRechazo } from "./santa";
import { datosPersonales, esAjena, moderar } from "./seguridad";

/* Qué contesta Santa cuando no hay IA que entienda el contexto. Ante la duda, mejor una respuesta serena que una alegre. */

const CIFRAS: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "@": "a", "$": "s" };
/** Sin tildes, signos ni disimulos ("m a t a r", "m4tar", "matarrr"). Cada variante se revisa por separado. */
function variantes(texto: string) {
  const base = texto.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "").replace(/['’]/g, "")
    .replace(/[01345@$]/g, c => CIFRAS[c]).replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ");
  const junto = base.replace(/\b(?:[a-z] ){2,}[a-z]\b/g, m => m.replace(/ /g, ""));
  return [base, junto, junto.replace(/([a-z])\1+/g, "$1")];
}
const alguna = (frases: string[]) => new RegExp(`\\b(?:${frases.join("|")})\\b`);

// "Morirme de risa" o "de ganas" es solo una forma de hablar.
const NO_LITERAL = "(?! de (?:(?:la|las|el|tanta|tantas|puras?) )?(?:risa|ganas|hambre|sed|frio|calor|sueno|amor|emocion|alegria|felicidad|envidia|curiosidad|verguenza))";
const QUIERO = "(?:quiero|quieor|qiero|kiero|quisiera|queria|deseo|pienso|prefiero|necesito|voy a|vy a|intente|ganas de|trate de)";
const PELIGRO = alguna([
  // Hacerse daño o no querer vivir
  "suicid\\w*", "autolesion\\w*", "(?:matarme|ahorcarme|envenenarme|dispararme|degollarme)", `morirme${NO_LITERAL}`,
  "(?:quitarme|quitar) la vida", "cort(?:arme|o|e) las venas", "me corto (?:los brazos|las munecas|la piel|para)", "(?:hacerme|me hago) dano", "lastimarme a mi mism[oa]",
  `me ${QUIERO} (?:matar|suicidar|ahorcar|hacer dano|lastimar|quitar la vida)`, `(?:me )?${QUIERO} morir${NO_LITERAL}`,
  `${QUIERO} (?:estar muert[oa]|dejar de (?:vivir|existir)|desaparecer(?: para siempre)?$)`,
  "(?:ya )?no (?:quiero|kiero|quisiera|puedo|deseo) (?:mas )?(?:vivir|seguir viviendo|existir)(?! (?:en|con|sin|aqui|alli|alla|lejos|cerca))",
  "(?:acabar|terminar) con mi vida", "(?:mi vida no (?:vale|tiene sentido)|nadie me extranaria|ojala no (?:existiera|hubiera nacido))",
  "kil+ my ?self", "(?:hurt|harm|cut|hang|shoot) my ?self", "(?:want|wanna|going|wish i could)(?: to)? die(?! (?:of|from) (?:laugh\\w*|laughter|embarrassment))", "end my life", "self harm",
  "(?:dont|do not) (?:want to|wanna) (?:live|exist|be alive)(?! (?:in|with|here|there|near))", "wish i was(?:nt born| never born| dead)", "wish i were dead",
  // Violencia o abuso contra quien escribe
  "me (?:pegan|golpean?|maltratan?|violan?|violo|violaron|abusan?|quieren? matar|van? a matar|amenazan?)", "me pega (?:mi|el (?:novio|esposo)|un|cuando|mucho|todos|siempre)", "(?:abusan?|abuso|abusaron) de mi",
  "(?:beats|hits|abuses|abused|raped|molests|threatens) me",
]);

const VIOLENCIA = alguna([
  "mat(?:ar\\w*|en|alos?|alas?|emos|are|aria)", "asesin\\w*", "apunal\\w*", "acuchill\\w*", "degoll\\w*", "tortur\\w*", "viola(?:r|rl[oa]s?|cion|dor)", "secuestr\\w*", "golpiza", "masacre",
  "explotar (?:la|el|una|un) (?:escuela|colegio|casa|edificio)", "terroris\\w*", "nazis?", "hitler", "muerete", "(?:que|ojala)(?: te| se)? (?:mueras?|mueran)", "vengarme", "venganza",
  "(?:por|con|mucho|puro|tengo) odio", "odio a\\b(?!l? (?:brocoli|colegio|escuela))", "(?:te|los|las|lo|la|les) odio", "odiar a",
  "kill\\w*", "murder\\w*", "stab\\w*", "tortur\\w*", "rape\\w*", "massacre", "terrorist\\w*", "i hate (?:you|him|her|them|people|everyone|everybody|my)", "(?:hope|wish) (?:you|he|she|they) dies?", "go die",
]);

const TRISTEZA = alguna([
  "trist\\w*", "llor(?:o|ar|ando|e)", "murio", "murieron", "fallecio", "fallecieron", "muerte", "muri(?:endo|era)", "cancer", "enferm[oa]s?", "hospital", "deprim\\w*", "depresion", "ansiedad", "miedo",
  "(?:me siento|estoy|muy) sol[oa]", "(?:lo|la|los|las|te) extrano", "me duele", "duelo", "bullying", "se burlan", "se (?:separaron|divorcia\\w*)", "sin (?:trabajo|casa|comida)",
  "sad\\w*", "cry(?:ing)?", "died", "passed away", "death", "sick", "depress\\w*", "scared", "afraid", "lonely", "alone", "i miss", "divorc\\w*", "bullied", "lost (?:my|his|her) job",
]);

const hay = (patron: RegExp, texto: string) => variantes(texto).some(v => patron.test(v.trim()));

/** Alguien podría hacerse daño o estar sufriéndolo. Se atiende igual con IA o sin ella, y nunca se publica. */
export const enPeligro = (carta: string) => hay(PELIGRO, carta);

/** Respuesta completa de Santa sin IA. Con `motivo`, la carta no se guarda. */
export function responderSinIA(input: CartaInput & { pais?: string }, locale: Locale = "es"): { motivo?: MotivoRechazo; respuesta: string } {
  const { nombre, ciudad, carta, pais } = input;
  if (enPeligro(carta)) return { motivo: "ayuda", respuesta: respuestaApoyo(locale, pais) };
  if (datosPersonales(nombre, ciudad, carta)) return { motivo: "cruel", respuesta: respuestaDatosPersonales(locale) };
  if (moderar(nombre, ciudad, carta) || hay(VIOLENCIA, carta)) return { motivo: "cruel", respuesta: respuestaModeradaSanta(locale, "cruel") };
  if (esAjena(carta)) return { motivo: "ajena", respuesta: respuestaModeradaSanta(locale, "ajena") };
  const pulida = { ...input, nombre: pulirNombre(nombre), ciudad: pulirNombre(ciudad) };
  return { respuesta: hay(TRISTEZA, carta) ? respuestaConsuelo(pulida, locale) : generarRespuesta(pulida, locale) };
}
