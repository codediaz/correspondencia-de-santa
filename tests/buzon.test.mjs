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
