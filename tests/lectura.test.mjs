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
