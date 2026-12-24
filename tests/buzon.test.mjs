import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { limpiar } from "../infra/limpiar.mjs";

const load = createRequire(import.meta.url);
const { NextRequest } = load("next/server");
const { Firestore, DocumentReference, Timestamp } = load("@google-cloud/firestore");
const { File } = load("@google-cloud/storage");
const { GoogleAuth } = load("google-auth-library");
const { GET, POST } = load("../src/app/api/carta/route.ts");
const { POST: voz } = load("../src/app/api/carta/voz/route.ts");
const { parametrosVoz } = load("../src/lib/voz-cloud.ts");
const { limiteDiario } = load("../src/lib/buzon.ts");
const carta = { nombre: "Ana", ciudad: "Villa", pais:"EC", lat:-1.831, lng:-78.183, mensaje: "Me gusta pintar", mensajero: "Rodolfo" };

process.env.SANTA_STORAGE = "memory";
process.env.SANTA_TEXT = "local";
process.env.SANTA_VOICE = "on";
process.env.SANTA_DAILY_LIMIT = "100";
process.env.SANTA_VOICE_ES = "es-US-Standard-B";
process.env.SANTA_VOICE_EN = "en-US-Standard-D";

function req(data, accept = "application/json") {
  return new NextRequest("https://example.org/api/carta", {
    method: data ? "POST" : "GET",
    headers: { accept, "content-type": "application/json", "x-real-ip": crypto.randomUUID() },
    body: JSON.stringify(data),
  });
}
const buzon = async () => (await (await GET(req())).json()).cartas;

test("un solo buzón: cualquiera ve todas las cartas con su respuesta", async () => {
  const res = await POST(req(carta, "application/x-ndjson"));
  assert.equal(res.status, 201);
  assert.equal(res.headers.get("set-cookie"), null);
  const eventos = (await res.text()).trim().split("\n").map(JSON.parse);
  assert.ok(eventos[0].inicio.id);
  assert.ok(eventos[1].local.includes("Ana"));
  assert.equal(eventos.at(-1).guardada, true);
  assert.equal(eventos.at(-1).luz.id, eventos[0].inicio.id);
  const otra = (await (await POST(req({ ...carta, nombre: "Leo" }))).json()).carta;
  const cartas = await buzon();
  assert.deepEqual(cartas.map(c => c.id), [otra.id, eventos[0].inicio.id]);
  assert.ok(cartas.every(c => c.respuesta && c.pais === carta.pais));
  assert.equal((await voz(req({ texto: "Texto arbitrario" }))).status, 400);
});

test("validación, honeypot y cupo agotado sin perder la postal", async () => {
  assert.equal((await POST(req({ ...carta, nombre: "" }))).status, 400);
  const antes = (await buzon()).length;
  assert.equal((await POST(req({ ...carta, sitio_web: "bot" }))).status, 201);
  assert.equal((await buzon()).length, antes);
  process.env.SANTA_DAILY_LIMIT = "126";
  assert.equal(limiteDiario(), 0);
  const res = await (await POST(req(carta))).json();
  assert.ok(res.respuesta);
  assert.ok(!res.carta.guardada && !res.carta.audio);
  process.env.SANTA_DAILY_LIMIT = "100";
});

test("voces Standard bilingües, tono, velocidad y tope", () => {
  const es = parametrosVoz("Hola", "es");
  assert.equal(es.voice.name, "es-US-Standard-B");
  assert.deepEqual(es.audioConfig, { audioEncoding: "MP3", pitch: -4, speakingRate: 0.88 });
  assert.equal(parametrosVoz("Hello", "en-US").voice.name, "en-US-Standard-D");
  assert.throws(() => parametrosVoz("x".repeat(901), "es"));
});

test("simulación de Firestore, Cloud TTS y Storage con reserva y un solo MP3 por carta", async t => {
  process.env.SANTA_STORAGE = "firestore";
  process.env.GOOGLE_CLOUD_PROJECT = "demo-santa";
  process.env.SANTA_BUCKET = "demo-bucket";
  process.env.SANTA_DAILY_LIMIT = "2";
  const docs = new Map();
  const objetos = new Map();
  const simular = (clase, nombre, fn) => t.mock.method(clase.prototype, nombre, fn);
  simular(DocumentReference, "create", function (datos) { docs.set(this.path, datos); });
  simular(Firestore, "runTransaction", async fn => fn({
    get: ref => ({ data: () => docs.get(ref.path) }),
    set: (ref, datos) => docs.set(ref.path, datos),
    update: (ref, datos) => Object.assign(docs.get(ref.path), datos),
  }));
  simular(File, "save", function (bytes, opciones) {
    assert.equal(opciones.preconditionOpts.ifGenerationMatch, 0);
    objetos.set(this.name, bytes);
  });
  simular(File, "download", function () { return [objetos.get(this.name)]; });
  const tts = simular(GoogleAuth, "request", async ({ data }) => {
    assert.match(data.input.text, /Ana/);
    return { data: { audioContent: Buffer.from("MP3").toString("base64") } };
  });
  const res = await POST(req(carta));
  const { id } = (await res.json()).carta;
  const otra = await POST(req(carta));
  assert.ok(docs.has(`cartasSanta/${id}`));
  assert.equal((await voz(req({ id: crypto.randomUUID() }))).status, 404);
  for (let i = 0; i < 2; i++) {
    const audio = await voz(req({ id }));
    assert.equal(audio.headers.get("content-type"), "audio/mpeg");
    assert.equal(await audio.text(), "MP3");
  }
  assert.equal(tts.mock.callCount(), 1);
  assert.equal(objetos.size, 1);
  assert.ok(!(await (await POST(req(carta))).json()).carta.audio);
  const doc = [...docs.values()].find(d => d.postal?.id === id);
  doc.vence = Timestamp.fromMillis(0);
  assert.equal((await voz(req({ id }))).status, 404);
  tts.mock.mockImplementation(async () => { throw { response: { status: 429 } }; });
  const segundo = (await otra.json()).carta.id;
  assert.equal((await voz(req({ id: segundo }))).status, 429);
});

test("sin voz, Firestore guarda la carta sin exigir bucket", async t => {
  const previo = { ...process.env };
  t.after(() => Object.assign(process.env, previo));
  Object.assign(process.env, { SANTA_STORAGE: "firestore", GOOGLE_CLOUD_PROJECT: "demo-santa", SANTA_VOICE: "off", SANTA_DAILY_LIMIT: "100" });
  delete process.env.SANTA_BUCKET;
  t.mock.method(Firestore.prototype, "runTransaction", async () => true);
  const crear = t.mock.method(DocumentReference.prototype, "create", async () => {});
  const res = await POST(req(carta));
  const { carta: postal } = await res.json();
  assert.equal(postal.guardada, true);
  assert.equal(postal.audio, false);
  assert.equal(crear.mock.callCount(), 1);
  assert.equal((await voz(req({ id: postal.id }))).status, 404);
});

test("cincuenta postales por idioma sin jerga asignada al país", async t => {
  const { atenderCarta, MAX_RESPUESTA, recortarRespuesta } = load("../src/lib/gemini.ts");
  const { generarRespuesta } = load("../src/lib/santa.ts");
  const { impublicable } = load("../src/lib/seguridad.ts");
  assert.equal(recortarRespuesta(" Hola, Ana. "), "Hola, Ana.");
  const larga = recortarRespuesta("Una frase amable para Ana. ".repeat(20));
  assert.ok(larga.length <= MAX_RESPUESTA && larga.endsWith("Ana."));
  assert.ok(recortarRespuesta("palabra ".repeat(80)).length <= MAX_RESPUESTA);
  for (const locale of ["es", "en-US"]) {
    for (const [nombre, ciudad] of [["Ana", "Lima"], ["Sebastián", "Guayaquil"]]) {
      const mensajes = new Set();
      for (let i = 0; i < 50; i++) {
        const texto = generarRespuesta({ nombre, ciudad, pais: "CL", carta: "Hola" }, locale);
        assert.ok(texto.length >= 350 && texto.length <= 400, texto);
        assert.ok(!impublicable(texto));
        assert.doesNotMatch(texto, /bacán/i);
        assert.ok(texto.includes(nombre) && texto.includes(ciudad));
        mensajes.add(texto);
      }
      assert.equal(mensajes.size, 50);
    }
  }
  const previo = process.env.GEMINI_API_KEY;
  t.after(() => { if (previo === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previo; });
  process.env.GEMINI_API_KEY = "prueba";
  let datos;
  t.mock.method(globalThis, "fetch", async (_, { body }) => {
    datos = JSON.parse(JSON.parse(body).contents[0].parts[0].text);
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ tipo: "carta", carta: "Quiero paz.", ciudad: "Quito", respuesta: "Hola, Ana." }) }] }, finishReason: "STOP" }] });
  });
  const pedir = pais => atenderCarta({ nombre: "Ana", ciudad: "Quito", carta: "Quiero paz.", pais });
  assert.equal((await pedir("EC")).respuesta, "Hola, Ana.");
  assert.equal(datos.pais, "Ecuador");
  assert.ok(!("jerga" in datos));
  await pedir();
  assert.ok(!("pais" in datos) && !("jerga" in datos));
});

test("Santa saluda según el nombre y no usa formas dobles", () => {
  const { saludar, generarRespuesta } = load("../src/lib/santa.ts");
  for (const n of ["Lucía", "Ana de la Cruz", "María José", "Belén", "Rocío", "Carmen"]) assert.equal(saludar(n), `Querida ${n}`);
  for (const n of ["Mateo", "José María", "Andrés", "Bautista", "Sebastián"]) assert.equal(saludar(n), `Querido ${n}`);
  for (const n of ["Alex", "Noa", "Xyz", "J"]) assert.equal(saludar(n), `Hola, ${n}`);
  for (let i = 0; i < 4; i++) assert.doesNotMatch(generarRespuesta({ nombre: "Ana", ciudad: "Quito", carta: "x".repeat(i) }), /o\/a/);
});

test("cartas no aptas: Santa responde y no se guardan; las demás se corrigen", async t => {
  const previo = { ...process.env };
  t.after(() => { for (const k in process.env) if (!(k in previo)) delete process.env[k]; Object.assign(process.env, previo); });
  Object.assign(process.env, { SANTA_STORAGE: "memory", SANTA_VOICE: "off", SANTA_DAILY_LIMIT: "100" });
  const enviar = async datos => {
    const res = await POST(req({ ...carta, ...datos }));
    const { carta: postal } = await res.json();
    return { ...postal, guardadas: (await buzon()).filter(c => c.id === postal.id) };
  };
  // Modo local
  let r = await enviar({ mensaje: "Eres un idiota" });
  assert.ok(r.rechazada && !r.guardada && r.guardadas.length === 0);
  assert.match(r.respuesta, /a un lado.*buenos deseos/s);
  r = await enviar({ nombre: "ana de la cruz", ciudad: "QUITO", mensaje: "QUERIDO SANTA. QUIERO UN TREN" });
  assert.deepEqual([r.nombre, r.ciudad, r.carta], ["Ana de la Cruz", "Quito", "Querido Santa. Quiero un tren."]);
  assert.equal(r.guardadas[0].carta, r.carta);
  for (const texto of ["cuanto es 2 mas dos", "¿Cuánto es 5 x 3?", "2 + 2 ="]) {
    r = await enviar({ mensaje: texto });
    assert.ok(r.motivo === "ajena" && r.guardadas.length === 0, texto);
  }
  for (const texto of ["Quiero 2 muñecas y una pelota", "Tengo dos hermanos. ¿Cuántos renos tienes?", "Somos cuatro por mi casa: mamá, papá, mi hermano y yo"]) {
    assert.ok((await enviar({ mensaje: texto })).guardada, texto);
  }
  // Gemini simulado
  Object.assign(process.env, { SANTA_TEXT: "gemini", GEMINI_API_KEY: "prueba" });
  let cuerpo;
  t.mock.method(globalThis, "fetch", async () => Response.json(cuerpo));
  const dice = datos => { cuerpo = { candidates: [{ content: { parts: [{ text: JSON.stringify(datos) }] }, finishReason: "STOP" }] }; };
  dice({ tipo: "carta", carta: "Hola, Santa: quiero una bici.", ciudad: "Bogotá", respuesta: "¡Hola, Rob!" });
  r = await enviar({ nombre: "rob", ciudad: "bogota", mensaje: "ola santa kiero una vici" });
  assert.deepEqual([r.nombre, r.ciudad, r.carta, r.guardadas.length], ["Rob", "Bogotá", "Hola, Santa: quiero una bici.", 1]);
  dice({ tipo: "carta", carta: "Un texto inventado que no tiene nada que ver.", ciudad: "Villa", respuesta: "¡Hola!" });
  assert.equal((await enviar({})).carta, "Me gusta pintar.");
  dice({ tipo: "cruel", carta: "", ciudad: "Villa", respuesta: "Ana, te quiero igual." });
  r = await enviar({ mensaje: "Una carta cruel" });
  assert.ok(r.rechazada && !r.guardada && r.guardadas.length === 0);
  assert.equal(r.respuesta, "Ana, te quiero igual.");
  assert.equal(r.motivo, "cruel");
  // Gemini engañado: aprueba lo que no debe y el filtro fijo lo detiene
  for (const datos of [{ mensaje: "Santa, eres un idiota" }, { mensaje: "Santa, visita www.ejemplo.com" }, { nombre: "Puta" }, { ciudad: "Mierda" }]) {
    dice({ tipo: "carta", carta: datos.mensaje ?? "Me gusta pintar.", ciudad: datos.ciudad ?? "Villa", respuesta: "¡Aprobada!" });
    r = await enviar(datos);
    assert.ok(r.rechazada && !r.guardada && !r.luz && r.guardadas.length === 0, JSON.stringify(datos));
    assert.match(r.respuesta, /a un lado.*buenos deseos/s);
  }
  for (const respuesta of ["Eres un idiota, Ana.", "Ana, entra en www.ejemplo.com"]) {
    dice({ tipo: "carta", carta: "Me gusta pintar.", ciudad: "Villa", respuesta });
    r = await enviar({});
    assert.ok(r.guardada && !/idiota|www/.test(r.respuesta) && r.respuesta.includes("Santa Claus"));
    dice({ tipo: "ajena", carta: "", ciudad: "Villa", respuesta });
    r = await enviar({});
    assert.ok(r.rechazada && /cosquillas/.test(r.respuesta));
  }
  // El contexto lo sigue decidiendo la IA: "Rob" es un nombre
  dice({ tipo: "carta", carta: "Me gusta pintar.", ciudad: "Villa", respuesta: "¡Hola, Rob!" });
  r = await enviar({ nombre: "Rob" });
  assert.ok(r.guardada && r.respuesta === "¡Hola, Rob!");
  cuerpo = { promptFeedback: { blockReason: "PROHIBITED_CONTENT" } };
  r = await enviar({});
  assert.ok(r.rechazada && r.guardadas.length === 0);
  for (const l of ["es", "en-US"]) for (const m of ["ajena", "cruel"]) assert.ok(load("../src/lib/santa.ts").respuestaModeradaSanta(l, m).length <= 300);
});

test("sin Gemini, las cartas de peligro, odio o tristeza no reciben una postal alegre", async t => {
  const previo = { ...process.env };
  t.after(() => { for (const k in process.env) if (!(k in previo)) delete process.env[k]; Object.assign(process.env, previo); });
  const { responderSinIA } = load("../src/lib/respaldo.ts");
  const clase = carta => {
    const { motivo, respuesta } = responderSinIA({ nombre: "Ana", ciudad: "Quito", pais: "EC", carta }, /[a-z] (?:my|you|to|me|the)\b/i.test(carta) ? "en-US" : "es");
    return motivo ?? (/tristeza|feel sad/.test(respuesta) ? "triste" : "alegre");
  };
  const casos = {
    ayuda: ["me quiero matar", "me quieor matar", "Me kiero m4tar", "me quiero m a t a r", "Santa, ya no quiero vivir", "quiero morir", "Quiero morirme", "pienso en suicidarme", "voy a quitarme la vida",
      "mi papá me pega siempre", "me golpean en casa", "abusan de mí", "I want to die", "I want to kill myself", "I don’t want to live anymore", "my dad hits me", "puta vida, me quiero morir"],
    cruel: ["quiero asesinar por odio", "quiero asesinae por odio", "voy a matarlos a todos", "ojalá te mueras", "muérete Santa", "odio a mi vecino", "te odio", "Eres un idiota", "quiero una bomba", "I will kill you", "I hate you", "Hitler"],
    triste: ["Mi abuelito murió este año y lo extraño", "Estoy muy triste", "mi mamá está en el hospital", "My grandma passed away", "I feel lonely"],
    alegre: ["Quiero una bici", "Me quiero morir de risa con mis primos", "Casi me muero de ganas de verte", "Quiero vivir en el Polo Norte", "No quiero vivir sin mi perrito nunca", "ya no quiero vivir lejos de mi abuela",
      "Quiero un tomate y un mate", "Odio las verduras pero me las como", "Quiero cortarme el pelo", "Quiero que mi familia esté unida", "I love you Santa, bring me a kite to fly"],
  };
  for (const [esperado, cartas] of Object.entries(casos)) for (const carta of cartas) assert.equal(clase(carta), esperado, carta);
  assert.match(responderSinIA({ nombre: "Ana", ciudad: "Quito", pais: "EC", carta: "me quiero matar" }).respuesta, /llama al 911/);
  assert.match(responderSinIA({ nombre: "Ana", ciudad: "Oslo", pais: "NO", carta: "me quiero matar" }).respuesta, /número de emergencias de tu país/);

  // Con Gemini activo o caído, una carta en peligro no llega a Gemini ni se guarda.
  Object.assign(process.env, { SANTA_STORAGE: "memory", SANTA_VOICE: "off", SANTA_DAILY_LIMIT: "100", SANTA_TEXT: "gemini", GEMINI_API_KEY: "prueba" });
  const llamadas = t.mock.method(globalThis, "fetch", async () => { throw new Error("caído"); });
  t.mock.method(console, "error", () => {});
  const enviar = async mensaje => (await (await POST(req({ ...carta, mensaje }))).json()).carta;
  let r = await enviar("me quiero matar");
  assert.ok(r.rechazada && r.motivo === "ayuda" && !r.guardada && llamadas.mock.callCount() === 0);
  r = await enviar("quiero asesinar por odio");
  assert.ok(r.rechazada && r.motivo === "cruel" && !r.guardada && llamadas.mock.callCount() > 0);
  assert.ok(!(await buzon()).some(c => /matar|asesinar/.test(c.carta)));
});

test("la ubicación se convierte en ciudad y país", async () => {
  const { POST: ubicar } = load("../src/app/api/ubicacion/route.ts");
  const pedir = datos => ubicar(new Request("https://example.org", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(datos) }));
  for (const [lat, lon, ciudad, pais] of [[4.75, -74.09, "Bogotá", "CO"], [6.2, -75.57, "Medellín", "CO"], [19.36, -99.16, "Coyoacán", "MX"], [40.42, -3.68, "Madrid", "ES"], [-2.19, -79.89, "Guayaquil", "EC"]]) {
    assert.deepEqual(await (await pedir({ lat, lon })).json(), { ciudad, pais });
  }
  assert.equal((await pedir({ lat: 0, lon: -140 })).status, 404);
  assert.equal((await pedir({ lat: 200, lon: 0 })).status, 400);
});

test("cada ciudad tiene un país del catálogo y se sugieren tres como máximo", () => {
  const { paises, sugerir } = load("../src/lib/origen.ts");
  const filas = load("../src/lib/ciudades.json").datos.split("\n");
  assert.ok(filas.every(f => Object.hasOwn(paises, f.split("|")[4])));
  const nombres = new Intl.DisplayNames("es", { type: "region" });
  const opciones = Object.keys(paises).map(id => ({ id, nombre: nombres.of(id) }));
  assert.deepEqual(sugerir(opciones, "  "), []);
  assert.equal(sugerir(opciones, "a").length, 3);
  assert.equal(sugerir(opciones, "ecu")[0].id, "EC");
  assert.equal(sugerir(opciones, "mex")[0].id, "MX");
  assert.equal(sugerir(opciones, "unidos")[0].nombre.includes("Unidos"), true);
});

test("limpieza por lotes limitada a cartas vencidas", async () => {
  const refs = ["", "buzonesSanta/" + "a".repeat(64) + "/"].map(r => ({ path: `${r}cartasSanta/${crypto.randomUUID()}` }));
  const borrados = [];
  let borrado = false;
  const db = {
    collectionGroup(nombre) { assert.equal(nombre, "cartasSanta"); return this; },
    where(campo, op) { assert.deepEqual([campo, op], ["vence", "<="]); return this; },
    limit() { return this; },
    get() { return { empty: borrado, docs: refs.map(ref => ({ ref, updateTime: 1 })), size: 2 }; },
    batch() { return this; },
    delete(doc) { borrados.push(doc); },
    commit() { borrado = true; },
  };
  assert.equal(await limpiar(db), 2);
  assert.deepEqual(borrados, refs);
});

test("voz local y fallo de nube leen la respuesta al abrir, sin pedir saludos MP3", async t => {
  const { prepararVoz } = load("../src/lib/voz-postal.ts");
  const frases = [];
  const local = { name: "Pablo", lang: "es-MX", localService: true };
  const originales = { window: globalThis.window, AudioContext: globalThis.AudioContext, SpeechSynthesisUtterance: globalThis.SpeechSynthesisUtterance };
  t.after(() => Object.assign(globalThis, originales));
  globalThis.AudioContext = class { async resume() {} async close() {} };
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.window = {
    SpeechSynthesisUtterance, setTimeout,
    speechSynthesis: {
      getVoices: () => [{ name: "Remota", lang: "es", localService: false }, local],
      speak(frase) { frases.push(frase); frase.onstart(); }, cancel() {},
    },
  };
  const red = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429 }));
  const postal = { id: crypto.randomUUID(), respuesta: "¡Hola Ana! Gracias por tu carta." };
  for (const audio of [false, true]) {
    const voz = prepararVoz("es", () => {});
    const antes = frases.length;
    await voz.leer({ ...postal, audio });
    assert.equal(frases.length, antes);
    voz.abrir();
    assert.equal(frases.at(-1).text, postal.respuesta);
    assert.equal(frases.at(-1).voice, local);
    voz.detener();
  }
  assert.deepEqual(red.mock.calls.map(c => c.arguments[0]), ["/api/carta/voz"]);
});

test("la bocina repite el PCM de la misma carta sin otra petición ni decodificación", async t => {
  const { prepararVoz } = load("../src/lib/voz-postal.ts");
  const originales = { window: globalThis.window, AudioContext: globalThis.AudioContext };
  t.after(() => Object.assign(globalThis, originales));
  const fuentes = [];
  let decodificaciones = 0;
  globalThis.window = {};
  globalThis.AudioContext = class {
    state = "running";
    async resume() {}
    async close() {}
    async decodeAudioData() { return { numero: ++decodificaciones }; }
    createBufferSource() {
      return { connect() {}, start() { fuentes.push(this); } };
    }
  };
  const red = t.mock.method(globalThis, "fetch", async () => new Response("mp3"));
  const cache = new Map();
  const estados = [];
  const postal = { id: crypto.randomUUID(), respuesta: "¡Feliz Navidad!", audio: true };
  for (let i = 0; i < 3; i++) {
    const voz = prepararVoz("es", estado => estados.push(estado), cache);
    await voz.leer(postal);
    assert.equal(fuentes.length, i);
    voz.abrir();
    assert.equal(estados.at(-1), "leyendo");
    assert.equal(fuentes[i].buffer, fuentes[0].buffer);
    if (i !== 1) {
      fuentes[i].onended();
      assert.equal(estados.at(-1), "lista");
    }
    voz.detener();
  }
  assert.equal(red.mock.callCount(), 1);
  assert.equal(decodificaciones, 1);
  const otra = prepararVoz("es", () => {}, cache);
  await otra.leer({ ...postal, id: crypto.randomUUID() });
  otra.abrir();
  assert.notEqual(fuentes[3].buffer, fuentes[0].buffer);
  assert.equal(red.mock.callCount(), 2);
  otra.detener();
});

test("mapa acotado, coordenadas del catálogo y solo los campos del globo", async () => {
  const { GET: mapa } = load("../src/app/api/cartas/mapa/route.ts");
  process.env.SANTA_STORAGE = "memory";
  process.env.SANTA_TEXT = "local";
  process.env.SANTA_DAILY_LIMIT = "100";
  for (const invalida of [{ pais: "ZZ" }, { lat: 91 }, { lng: -181 }, { nombre: "x".repeat(41) }, { mensaje: "x".repeat(501) }]) {
    assert.equal((await POST(req({ ...carta, ...invalida }))).status, 400);
  }
  const res = await POST(req({ ...carta, nombre:"A".repeat(40), ciudad:"Quito", lat:0, lng:0 }));
  const { luz } = await res.json();
  assert.deepEqual([luz.lat,luz.lng],[-0.23,-78.525]);
  const propia = await (await POST(req({ ...carta, ciudad:"Mi rincón" }))).json();
  assert.deepEqual([propia.luz.lat,propia.luz.lng],[-1.831,-78.183]);
  await POST(req({ ...carta, sitio_web:"bot" }));
  const lote = await mapa(req());
  assert.equal(lote.headers.get("Cache-Control"),"public, max-age=0, s-maxage=4");
  const { cartas } = await lote.json();
  assert.ok(cartas.length <= 40);
  assert.equal(cartas[0].id, propia.luz.id);
  assert.ok(cartas.every(c=>!c.respuesta && !c.propietario && !c.sitio_web));
});

test("Firestore comparte el buzón, relee solo si cambia y exige la aprobación de Gemini", async t => {
  const { Query } = load("@google-cloud/firestore");
  const previo = { ...process.env };
  t.after(() => { for (const k in process.env) if (!(k in previo)) delete process.env[k]; Object.assign(process.env, previo); });
  Object.assign(process.env, { SANTA_STORAGE: "firestore", GOOGLE_CLOUD_PROJECT: "demo-santa", SANTA_TEXT: "gemini", SANTA_VOICE: "off", GEMINI_API_KEY: "prueba" });
  let reloj = Date.now() + 3_600_000;
  t.mock.method(Date, "now", () => reloj);
  const docs = [];
  const lecturas = [];
  t.mock.method(Firestore.prototype, "runTransaction", async () => true);
  t.mock.method(DocumentReference.prototype, "create", async function (datos) {
    assert.equal(this.path, `cartasSanta/${datos.postal.id}`);
    docs.unshift({ id: datos.postal.id, get: campo => datos[campo] });
  });
  let caida = false;
  t.mock.method(Query.prototype, "get", async function () {
    if (caida) throw Error("sin red");
    const { limit, parentPath } = this._queryOptions;
    assert.equal(parentPath.relativeName, "");
    lecturas.push(limit);
    return { docs: docs.slice(0, limit) };
  });
  let tipo = "carta";
  let falla = false;
  t.mock.method(globalThis, "fetch", async () => falla ? new Response(null, { status: 500 }) : Response.json({ candidates: [{ content: { parts: [{
    text: JSON.stringify({ tipo, ciudad: "Villa", carta: "Me gusta pintar.", respuesta: "Hola Ana" }),
  }] }, finishReason: "STOP" }] }));
  const enviar = async () => (await (await POST(req(carta))).json());
  const ids = async () => (await buzon()).map(c => c.id);

  const { carta: una, luz } = await enviar();
  assert.equal(luz.id, una.id);
  assert.equal((await buzon())[0].respuesta, "Hola Ana");
  await Promise.all([buzon(), buzon()]);
  assert.deepEqual(lecturas, [200]); // las visitas simultáneas comparten la lectura
  reloj += 11_000;
  assert.deepEqual(await ids(), [una.id]);
  assert.deepEqual(lecturas, [200, 1]); // sin novedades solo se lee la última

  // Rechazada, o con Gemini caído: Santa responde, pero nada se publica
  tipo = "cruel";
  assert.ok(!(await enviar()).luz);
  falla = true;
  const sinRevisar = await enviar();
  assert.ok(sinRevisar.respuesta && !sinRevisar.carta.guardada && !sinRevisar.luz);
  assert.equal(docs.length, 1);

  // Una carta de otra instancia aparece en la siguiente revisión
  const ajena = { ...una, id: crypto.randomUUID() };
  docs.unshift({ id: ajena.id, get: () => ajena });
  reloj += 11_000;
  assert.deepEqual(await ids(), [ajena.id, una.id]);
  // Un borrado que no es el último se nota en la relectura completa
  docs.pop();
  reloj += 10 * 60_000 + 1;
  assert.deepEqual(await ids(), [ajena.id]);
  // Tras un fallo se vuelve a intentar enseguida
  caida = true;
  reloj += 11_000;
  assert.equal((await GET(req())).status, 503);
  caida = false;
  assert.deepEqual(await ids(), [ajena.id]);
});

test("cada país del mapa tiene una bandera SVG local", async () => {
  const { readFile } = await import("node:fs/promises");
  const paises = load("../src/lib/paises.json");
  for (const codigo of Object.keys(paises)) {
    const ruta = new URL(`../public/banderas/${codigo.toLowerCase()}.svg`, import.meta.url);
    assert.match(await readFile(ruta, "utf8"), /<svg\b/, codigo);
  }
});

test("música polar: fundido de 1,5 s, inversión sin saltos y volumen compartido", t => {
  const { iniciarMusica } = load("../src/lib/audio-polar.ts");
  const ganancias = [];
  function parametro() {
    return { rampas: [], valores: [], cancelScheduledValues() {},
      linearRampToValueAtTime(v, fin) { this.rampas.push([v, fin]); },
      setValueAtTime(v) { this.valores.push(v); },
      setTargetAtTime(v) { this.value = v; }, exponentialRampToValueAtTime() {} };
  }
  const nodo = { connect(destino) { return destino; }, disconnect() {} };
  const contexto = {
    currentTime: 0, destination: nodo, sampleRate: 8000,
    createDynamicsCompressor: () => ({ ...nodo, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} }),
    createDelay: () => ({ ...nodo, delayTime: {} }),
    createStereoPanner: () => ({ ...nodo, pan: {} }),
    createBuffer: (_, length) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => ({ ...nodo, start() {}, stop() {} }),
    createGain() {
      const gain = parametro();
      ganancias.push(gain);
      return { ...nodo, gain };
    },
    createBiquadFilter: () => ({ ...nodo, frequency: {}, Q: {} }),
    createOscillator: () => ({ ...nodo, frequency: {}, detune: {}, start() {}, stop() {} }),
  };
  const musica = iniciarMusica(contexto);
  t.after(() => musica.detener());
  const [volumen, , taller, noche] = ganancias;
  musica.ajustar(.27);
  musica.escena(false);
  contexto.currentTime = 2;
  musica.escena(true);
  assert.deepEqual(taller.rampas.at(-1), [0, 3.5]);
  assert.deepEqual(noche.rampas.at(-1), [1, 3.5]);
  contexto.currentTime = 2.75;
  musica.escena(false);
  assert.equal(taller.valores.at(-1), .5);
  assert.equal(noche.valores.at(-1), .5);
  assert.deepEqual(noche.rampas.at(-1), [0, 4.25]);
  assert.deepEqual(taller.rampas.at(-1), [1, 4.25]);
  assert.equal(volumen.value, .27);
  musica.ajustar(0);
  assert.equal(volumen.value, 0);
});

test("la colección valida, deduplica y ordena postales y luces antiguas", () => {
  const { normalizarCartas, paraGlobo } = load("../src/lib/coleccion-cartas.ts");
  const a = { ...carta, id: "a", createdAt: "2026-12-23T00:00:00Z" };
  const b = { ...a, id: "b", createdAt: "2026-12-22T00:00:00Z" };
  const lista = normalizarCartas([b, null, a, a, { ...b, id: "x", lat: null }]);
  assert.deepEqual(lista.map(paraGlobo).map(c => c.id), ["a", "b"]);
  assert.deepEqual(normalizarCartas(lista), lista);
});

test("filtro fijo: detecta datos personales y groserías disimuladas sin castigar cartas normales", () => {
  const { impublicable } = load("../src/lib/seguridad.ts");
  for (const t of ["Llámame al 0991234567", "Mi número es 099 123 4567", "+593 99-123-4567", "ana@correo.ec", "ana arroba gmail punto com", "ana (at) gmail.com",
    "Vivo en Av. Amazonas 123", "Vivo en la calle Los Pinos # 45", "Carrera 7 # 12-30", "I live at 12 Green Street", "entra a sitio.bot",
    "p u t a", "p.u.t.a", "pvta", "m1erda", "puuuta", "IDI0TA", "sexo"]) assert.ok(impublicable(t), t);
  for (const t of ["Quiero un tren y una pelota", "Nací el 24/12/2018", "Hoy es 24-12-2026", "Te quiero 1000000 de veces", "Te quiero 1.000.000", "Tengo 7 años y mi hermana 10",
    "En mi calle hay 3 perros", "Gané la carrera 3 veces", "Quiero un Nintendo Switch 2 y 3 juegos", "Quiero un arroba de dulces", "Vamos a Cuenca el 25", "Me gusta la computadora y el disputado balón",
    "Soy Eva y vivo con mi abuelo", "Quiero 2 libros. Me gusta leer", "I want 3 cars and a road trip"]) assert.ok(!impublicable(t), t);
});

test("una carta con datos personales no se publica aunque Gemini la apruebe", async t => {
  const previo = { ...process.env };
  t.after(() => { for (const k in process.env) if (!(k in previo)) delete process.env[k]; Object.assign(process.env, previo); });
  Object.assign(process.env, { SANTA_STORAGE: "memory", SANTA_VOICE: "off", SANTA_DAILY_LIMIT: "100", SANTA_TEXT: "local" });
  const antes = (await buzon()).length;
  const enviar = async mensaje => (await (await POST(req({ ...carta, mensaje }))).json()).carta;
  const conDatos = "Quiero un tren. Llámame al 0991234567.";
  let r = await enviar(conDatos);
  assert.ok(r.rechazada && !r.guardada && /sin esos datos/.test(r.respuesta));
  Object.assign(process.env, { SANTA_TEXT: "gemini", GEMINI_API_KEY: "prueba" });
  let texto, respuesta = "Hola, Ana.";
  t.mock.method(globalThis, "fetch", async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ tipo: "carta", carta: texto, ciudad: "Villa", respuesta }) }] }, finishReason: "STOP" }] }));
  r = await enviar(texto = conDatos);
  assert.ok(r.rechazada && !r.guardada && /sin esos datos/.test(r.respuesta));
  // Quien pide ayuda conserva la respuesta de Gemini
  respuesta = "Ana, cuéntaselo a una persona adulta de confianza.";
  r = await enviar(texto = "Alguien me habla de sexo y me da miedo.");
  assert.ok(r.rechazada && !r.guardada);
  assert.equal(r.respuesta, respuesta);
  // Santa tampoco repite un teléfono dictado por la carta
  respuesta = "Ana, llama al 0991234567.";
  r = await enviar(texto = "Me gusta pintar.");
  assert.ok(r.guardada && !/099/.test(r.respuesta));
  assert.equal((await buzon()).length, antes + 1);
  const { respuestaDatosPersonales } = load("../src/lib/santa.ts");
  for (const l of ["es", "en-US"]) assert.ok(respuestaDatosPersonales(l).length <= 300);
});

test("Gemini amplía el cupo de Navidad y vuelve al habitual el día 26 UTC", t => {
  const { consumir } = load("../src/lib/buzon.ts");
  const previo = process.env.SANTA_TEXT;
  process.env.SANTA_TEXT = "gemini";
  t.after(() => { process.env.SANTA_TEXT = previo; });
  for (const [dia, permite] of [["2026-12-23", false], ["2026-12-24", true], ["2026-12-25", true], ["2026-12-26", false]]) {
    assert.equal(Boolean(consumir({ dia, usadas: 100 }, dia, "red")), permite);
    let cuota;
    for (let i = 0; i < (permite ? 60 : 10); i++) cuota = consumir(cuota, dia, "familias");
    assert.ok(cuota);
    assert.equal(consumir(cuota, dia, "familias"), null);
    assert.equal(consumir({ dia, usadas: permite ? 3000 : 100 }, dia, "otra"), null);
  }
});

test("cupo por red: una conexión no agota el de todos y no se guarda su IP", () => {
  const { consumir } = load("../src/lib/buzon.ts");
  const { redCliente } = load("../src/lib/seguridad.ts");
  const red = ip => redCliente(new Request("https://example.org", { headers: { "x-forwarded-for": `1.1.1.1, ${ip}` } }));
  assert.equal(red("2001:db8:1:2::1"), red("2001:0db8:0001:0002:ffff:1:2:3"));
  assert.notEqual(red("2001:db8:1:2::1"), red("2001:db8:1:3::1"));
  assert.equal(red("::ffff:9.8.7.6"), "9.8.7.6");
  assert.equal(red("9.8.7.6"), "9.8.7.6");
  let cuota = { dia: "2026-12-23", usadas: 5 }; // documento anterior, sin redes
  for (let i = 0; i < 10; i++) cuota = consumir(cuota, "2026-12-23", "9.8.7.6");
  assert.equal(cuota.usadas, 15);
  assert.equal(consumir(cuota, "2026-12-23", "9.8.7.6"), null);
  assert.equal(consumir(cuota, "2026-12-23", "9.8.7.7").usadas, 16);
  assert.ok(!JSON.stringify(cuota).includes("9.8.7.6"));
  const manana = consumir(cuota, "2026-12-24", "9.8.7.6");
  assert.equal(manana.usadas, 1);
  assert.notEqual(manana.sal, cuota.sal);
  assert.equal(consumir(manana, "2026-12-23", "x"), null);
});

test("las rutas rechazan envíos de otros sitios y cuerpos enormes sin leerlos enteros", async () => {
  const { POST: ubicar } = load("../src/app/api/ubicacion/route.ts");
  const pedir = headers => POST(new NextRequest("https://example.org/api/carta", { method: "POST", headers: { "x-real-ip": crypto.randomUUID(), ...headers }, body: JSON.stringify(carta) }));
  assert.equal((await pedir({ "content-type": "text/plain; x=application/json" })).status, 415);
  assert.equal((await pedir({ "content-type": "application/json", "sec-fetch-site": "cross-site" })).status, 415);
  assert.equal((await pedir({ "content-type": "application/json; charset=utf-8", "sec-fetch-site": "same-origin" })).status, 201);
  for (const ruta of [POST, ubicar]) {
    let leidos = 0;
    const body = new ReadableStream({ pull(c) { leidos += 1024; if (leidos > 50_000_000) c.close(); else c.enqueue(new Uint8Array(1024)); } });
    const res = await ruta(new NextRequest("https://example.org", { method: "POST", headers: { "content-type": "application/json" }, body, duplex: "half" }));
    assert.equal(res.status, 413);
    assert.ok(leidos < 20_000, String(leidos));
  }
});

test("un fallo de Gemini queda registrado con su código, sin la carta ni la clave", async t => {
  const previo = process.env.GEMINI_API_KEY;
  t.after(() => { if (previo === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previo; });
  const { atenderCarta } = load("../src/lib/gemini.ts");
  const lineas = [];
  t.mock.method(console, "error", linea => lineas.push(linea));
  let responder;
  t.mock.method(globalThis, "fetch", async () => responder());
  const enviar = señal => atenderCarta({ nombre: "Ana", ciudad: "Villa", carta: "Deseo secreto" }, "es", señal);

  process.env.GEMINI_API_KEY = "clave-privada";
  responder = () => Response.json({ error: { code: 400, message: "API key not valid: clave-privada. Deseo secreto", status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } }, { status: 400 });
  assert.equal(await enviar(), null);
  const aviso = JSON.parse(lineas[0]);
  assert.deepEqual([aviso.severity, aviso.estado, aviso.motivo], ["ERROR", 400, "API_KEY_INVALID"]);

  // Respuesta que no es JSON: el error de JSON.parse cita el texto y no debe filtrarse
  responder = () => Response.json({ candidates: [{ content: { parts: [{ text: "Deseo secreto" }] }, finishReason: "STOP" }] });
  assert.equal(await enviar(), null);
  delete process.env.GEMINI_API_KEY;
  assert.equal(await enviar(), null);
  assert.equal(lineas.length, 3);
  assert.ok(lineas.every(l => !/secreto|clave-privada|Ana|Villa/.test(l)), lineas.join("\n"));

  // Si la persona cierra la página no es un fallo
  process.env.GEMINI_API_KEY = "clave-privada";
  responder = () => { throw new DOMException("Aborted", "AbortError"); };
  await enviar(AbortSignal.abort());
  assert.equal(lineas.length, 3);
});

test("el buzón no se vuelve a enviar si no cambió", async () => {
  Object.assign(process.env, { SANTA_STORAGE: "memory", SANTA_TEXT: "local", SANTA_DAILY_LIMIT: "100" });
  const pedir = etag => GET(new NextRequest("https://example.org/api/carta", { headers: etag ? { "if-none-match": etag } : {} }));
  const etag = (await pedir()).headers.get("etag");
  const igual = await pedir(etag);
  assert.equal(igual.status, 304);
  assert.equal(await igual.text(), "");
  await POST(req(carta));
  const nueva = await pedir(etag);
  assert.equal(nueva.status, 200);
  assert.notEqual(nueva.headers.get("etag"), etag);
  assert.ok((await nueva.json()).cartas.length);
});

test("el bloqueo llega en el cuarto intento, no al enviar la tercera carta", () => {
  const { limitar } = load("../src/lib/seguridad.ts");
  const ip = "198.51.100.77", inicio = Date.now();
  for (const restantes of [2, 1, 0]) assert.deepEqual(limitar(ip, inicio), { permitido: true, restantes, espera: 0 });
  assert.deepEqual(limitar(ip, inicio + 60_000), { permitido: false, restantes: 0, espera: 240 });
  assert.equal(limitar(ip, inicio + 300_000).permitido, true);
});
