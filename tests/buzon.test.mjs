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
const carta = { nombre: "Ana", ciudad: "Villa", carta: "Me gusta pintar", sello: "Rodolfo" };

process.env.SANTA_STORAGE = "memory";
process.env.SANTA_TEXT = "local";
process.env.SANTA_VOICE = "on";
process.env.SANTA_DAILY_LIMIT = "100";
process.env.SANTA_VOICE_ES = "es-US-Standard-B";
process.env.SANTA_VOICE_EN = "en-US-Standard-D";

function req(data, cookie = "", accept = "application/json") {
  return new NextRequest("https://example.org/api/carta", {
    method: data ? "POST" : "GET",
    headers: { cookie, accept, "content-type": "application/json", "x-real-ip": crypto.randomUUID() },
    body: JSON.stringify(data),
  });
}
const cookieDe = res => res.headers.get("set-cookie").split(";")[0];

test("historial privado por navegador y flujo NDJSON", async () => {
  const res = await POST(req(carta, "", "application/x-ndjson"));
  assert.equal(res.status, 201);
  assert.match(res.headers.get("set-cookie"), /HttpOnly.*SameSite=Strict/);
  const eventos = (await res.text()).trim().split("\n").map(JSON.parse);
  assert.ok(eventos[0].inicio.id);
  assert.ok(eventos[1].local.includes("Ana"));
  assert.equal(eventos.at(-1).guardada, true);
  const propio = await GET(req(undefined, cookieDe(res)));
  assert.equal((await propio.json()).cartas.length, 1);
  assert.deepEqual((await (await GET(req())).json()).cartas, []);
  const otro = await POST(req(carta));
  const lista = await (await GET(req(undefined, cookieDe(otro)))).json();
  assert.equal(lista.cartas.length, 1);
  assert.notEqual(lista.cartas[0].id, eventos[0].inicio.id);
  assert.equal((await voz(req({ texto: "Texto arbitrario" }, cookieDe(res)))).status, 400);
});

test("validación, honeypot y cupo agotado sin perder la postal", async () => {
  assert.equal((await POST(req({ ...carta, nombre: "" }))).status, 400);
  assert.equal((await POST(req({ ...carta, sitio_web: "bot" }))).headers.get("set-cookie"), null);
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

test("simulación de Firestore, Cloud TTS y Storage con reserva y MP3 privado", async t => {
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
  const cookie = cookieDe(res);
  const otra = await POST(req(carta));
  assert.equal((await voz(req({ id }, cookieDe(otra)))).status, 404);
  assert.equal((await voz(req({ id }))).status, 404);
  for (let i = 0; i < 2; i++) {
    const audio = await voz(req({ id }, cookie));
    assert.equal(audio.headers.get("content-type"), "audio/mpeg");
    assert.equal(await audio.text(), "MP3");
  }
  assert.equal(tts.mock.callCount(), 1);
  assert.equal(objetos.size, 1);
  assert.ok(!(await (await POST(req(carta))).json()).carta.audio);
  const doc = [...docs.values()].find(d => d.postal?.id === id);
  doc.vence = Timestamp.fromMillis(0);
  assert.equal((await voz(req({ id }, cookie))).status, 404);
  tts.mock.mockImplementation(async () => { throw { response: { status: 429 } }; });
  const segundo = (await otra.json()).carta.id;
  assert.equal((await voz(req({ id: segundo }, cookieDe(otra)))).status, 429);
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
  assert.equal((await voz(req({ id: postal.id }, cookieDe(res)))).status, 404);
});

test("respuestas de Santa de 300 caracteres como máximo", () => {
  const { recortarRespuesta } = load("../src/lib/gemini.ts");
  const { generarRespuesta } = load("../src/lib/santa.ts");
  assert.equal(recortarRespuesta(" Hola, Ana. "), "Hola, Ana.");
  const larga = recortarRespuesta("Una frase amable para Ana. ".repeat(20));
  assert.ok(larga.length <= 300 && larga.endsWith("Ana."));
  assert.ok(recortarRespuesta("palabra ".repeat(60)).length <= 300);
  for (const locale of ["es", "en-US"]) for (let i = 0; i < 4; i++) {
    const texto = generarRespuesta({ nombre: "N".repeat(20), ciudad: "C".repeat(30), carta: "x".repeat(5 + i) }, locale);
    assert.ok(texto.length <= 300, `${locale} ${i}: ${texto.length}`);
  }
});

test("cartas no aptas: Santa responde y no se guardan; las demás se corrigen", async t => {
  const previo = { ...process.env };
  t.after(() => { for (const k in process.env) if (!(k in previo)) delete process.env[k]; Object.assign(process.env, previo); });
  Object.assign(process.env, { SANTA_STORAGE: "memory", SANTA_VOICE: "off", SANTA_DAILY_LIMIT: "100" });
  const enviar = async datos => {
    const res = await POST(req({ ...carta, ...datos }));
    const guardadas = (await (await GET(req(undefined, cookieDe(res)))).json()).cartas;
    return { ...(await res.json()).carta, guardadas };
  };
  // Modo local
  let r = await enviar({ carta: "Eres un idiota" });
  assert.ok(r.rechazada && !r.guardada && r.guardadas.length === 0);
  assert.match(r.respuesta, /a un lado.*buenos deseos/s);
  r = await enviar({ nombre: "ana de la cruz", ciudad: "QUITO", carta: "QUERIDO SANTA. QUIERO UN TREN" });
  assert.deepEqual([r.nombre, r.ciudad, r.carta], ["Ana de la Cruz", "Quito", "Querido Santa. Quiero un tren."]);
  assert.equal(r.guardadas[0].carta, r.carta);
  for (const texto of ["cuanto es 2 mas dos", "¿Cuánto es 5 x 3?", "2 + 2 ="]) {
    r = await enviar({ carta: texto });
    assert.ok(r.motivo === "ajena" && r.guardadas.length === 0, texto);
  }
  for (const texto of ["Quiero 2 muñecas y una pelota", "Tengo dos hermanos. ¿Cuántos renos tienes?", "Somos cuatro por mi casa: mamá, papá, mi hermano y yo"]) {
    assert.ok((await enviar({ carta: texto })).guardada, texto);
  }
  // Gemini simulado
  Object.assign(process.env, { SANTA_TEXT: "gemini", GEMINI_API_KEY: "prueba" });
  let cuerpo;
  t.mock.method(globalThis, "fetch", async () => Response.json(cuerpo));
  const dice = datos => { cuerpo = { candidates: [{ content: { parts: [{ text: JSON.stringify(datos) }] }, finishReason: "STOP" }] }; };
  dice({ tipo: "carta", carta: "Hola, Santa: quiero una bici.", ciudad: "Bogotá", respuesta: "¡Hola, Rob!" });
  r = await enviar({ nombre: "rob", ciudad: "bogota", carta: "ola santa kiero una vici" });
  assert.deepEqual([r.nombre, r.ciudad, r.carta, r.guardadas.length], ["Rob", "Bogotá", "Hola, Santa: quiero una bici.", 1]);
  dice({ tipo: "carta", carta: "Un texto inventado que no tiene nada que ver.", ciudad: "Villa", respuesta: "¡Hola!" });
  assert.equal((await enviar({})).carta, "Me gusta pintar.");
  dice({ tipo: "cruel", carta: "", ciudad: "Villa", respuesta: "Ana, te quiero igual." });
  r = await enviar({ carta: "Una carta cruel" });
  assert.ok(r.rechazada && !r.guardada && r.guardadas.length === 0);
  assert.equal(r.respuesta, "Ana, te quiero igual.");
  assert.equal(r.motivo, "cruel");
  cuerpo = { promptFeedback: { blockReason: "PROHIBITED_CONTENT" } };
  r = await enviar({});
  assert.ok(r.rechazada && r.guardadas.length === 0);
  for (const l of ["es", "en-US"]) for (const m of ["ajena", "cruel"]) assert.ok(load("../src/lib/santa.ts").respuestaModeradaSanta(l, m).length <= 300);
});

test("la ubicación se convierte en ciudad", async () => {
  const { POST: ubicar } = load("../src/app/api/ubicacion/route.ts");
  const pedir = datos => ubicar(new Request("https://example.org", { method: "POST", body: JSON.stringify(datos) }));
  for (const [lat, lon, ciudad] of [[4.75, -74.09, "Bogotá"], [6.2, -75.57, "Medellín"], [19.36, -99.16, "Coyoacán"], [40.42, -3.68, "Madrid"]]) {
    assert.equal((await (await pedir({ lat, lon })).json()).ciudad, ciudad);
  }
  assert.equal((await pedir({ lat: 0, lon: -140 })).status, 404);
  assert.equal((await pedir({ lat: 200, lon: 0 })).status, 400);
});

test("limpieza por lotes limitada a cartas vencidas", async () => {
  const ref = { path: "buzonesSanta/" + "a".repeat(64) + "/cartasSanta/" + crypto.randomUUID() };
  let borrado = false;
  const db = {
    collectionGroup(nombre) { assert.equal(nombre, "cartasSanta"); return this; },
    where(campo, op) { assert.deepEqual([campo, op], ["vence", "<="]); return this; },
    limit() { return this; },
    get() { return { empty: borrado, docs: [{ ref, updateTime: 1 }], size: 1 }; },
    batch() { return this; },
    delete(doc) { assert.equal(doc, ref); },
    commit() { borrado = true; },
  };
  assert.equal(await limpiar(db), 1);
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
