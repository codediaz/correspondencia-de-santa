import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { tiempoDeLectura, tiempoDeDesplazamiento, largoDe } = createRequire(import.meta.url)("../src/lib/lectura.ts");

test("cada carta dura entre 10 y 20 segundos según su longitud", () => {
  assert.deepEqual([5, 150, 200, 500].map(n => tiempoDeLectura("a".repeat(n))), [10000, 10000, 13000, 20000]);
});

test("solo se alarga por desplazamiento si el texto no cabe", () => {
  assert.equal(tiempoDeDesplazamiento(0), 0);
  assert.equal(tiempoDeDesplazamiento(200), 15000);
});

test("la letra parte de tres tamaños según la longitud", () => {
  assert.deepEqual([140, 141, 300, 301].map(n => largoDe("a".repeat(n))), ["corta", "media", "media", "larga"]);
});

const { avanzar, empezar, recibir, paraDibujar } = createRequire(import.meta.url)("../src/lib/ronda.ts");
const cartas = (n, desde = 1) => Array.from({ length: n }, (_, i) => ({ id: "c" + (desde + i) }));
const leer = (ronda, n) => { const ids = []; for (let i = 0; i < n; i++) { ids.push(ronda.id); ronda = avanzar(ronda); } return [ids, ronda]; };

test("al recargar en la carta 15 sigue por la 15 y la ronda muestra todas una vez", () => {
  const lista = cartas(20);
  const [antes, ronda] = leer(empezar(lista, [], true), 14);
  assert.equal(ronda.id, "c15");
  // Recarga: la escena se monta sin cartas y después llegan
  const otra = recibir(empezar([], ronda.vistas, false), lista);
  assert.equal(otra.id, "c15");
  assert.deepEqual(otra.cola, []);
  const [despues, fin] = leer(otra, 6);
  assert.deepEqual([...antes, ...despues], lista.map(c => c.id));
  assert.deepEqual([fin.id, fin.vistas], ["c1", []]);
});

test("una carta nueva se lee enseguida y la ronda sigue donde iba, sin volver al principio", () => {
  const lista = cartas(20);
  let [, ronda] = leer(empezar(lista, [], true), 14);
  ronda = recibir(ronda, [{ id: "nueva" }, ...lista]);
  assert.equal(ronda.id, "c15");
  assert.deepEqual(leer(ronda, 4)[0], ["c15", "nueva", "c16", "c17"]);
  // Llegó con la página cerrada: va primero y luego se retoma
  const tras = recibir(empezar([], cartas(14).map(c => c.id), false), [{ id: "nueva" }, ...lista]);
  assert.deepEqual(leer(tras, 3)[0], ["nueva", "c15", "c16"]);
});

test("la ronda aguanta cartas borradas, una sola carta y el buzón vacío", () => {
  let ronda = avanzar(empezar(cartas(3), [], true));
  ronda = recibir(ronda, [{ id: "c1" }, { id: "c3" }]);
  assert.equal(ronda.id, "c3");
  assert.equal(avanzar(empezar(cartas(1), [], true)).id, "c1");
  const vacia = empezar([], ["x"], true);
  assert.equal(vacia.id, undefined);
  assert.equal(avanzar(vacia), vacia);
  assert.equal(recibir(vacia, cartas(1)).id, "c1");
  assert.equal(empezar(cartas(3), ["c1"], true, "c3").id, "c3");
});

test("el globo dibuja 40 rutas como máximo e incluye la carta en pantalla", () => {
  const lista = cartas(100);
  const rutas = paraDibujar(lista, lista[70]);
  assert.equal(rutas.length, 40);
  assert.ok(rutas.includes(lista[70]));
  assert.deepEqual(paraDibujar(lista, lista[3]), lista.slice(0, 40));
});

test("conPlazo se cancela con su origen o al vencer", async () => {
  const { conPlazo } = await import("../src/lib/plazo.ts");
  const origen = new AbortController(), señal = conPlazo(origen.signal, 5000);
  assert.equal(señal.aborted, false);
  origen.abort();
  assert.equal(señal.aborted, true);
  assert.equal(conPlazo(AbortSignal.abort(), 5000).aborted, true);
  const corta = conPlazo(new AbortController().signal, 5);
  await new Promise(r => corta.addEventListener("abort", r));
  assert.equal(corta.reason.name, "TimeoutError");
});
