import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { recibirCartas, textoNovedades } = createRequire(import.meta.url)("../src/lib/novedades.ts");
const carta = n => ({ id: `c${n}`, fecha: new Date(Date.UTC(2026, 11, 20) + n * 1000).toISOString() });

test("las cartas que ya existían al cargar no son novedades", () => {
  const inicio = recibirCartas(undefined, [carta(2), carta(1)], false);
  assert.equal(inicio.sinVer, 0);
  assert.equal(recibirCartas(inicio, [carta(2), carta(1)], false), inicio);
});

test("cuenta lo que llega con el buzón cerrado y se vacía al abrirlo", () => {
  let n = recibirCartas(undefined, [], false);
  n = recibirCartas(n, [carta(1)], false);
  n = recibirCartas(n, [carta(3), carta(2), carta(1)], false);
  assert.equal(n.sinVer, 3);
  n = recibirCartas(n, [carta(4), carta(3)], true);
  assert.equal(n.sinVer, 0);
  assert.equal(recibirCartas(n, [carta(4), carta(3)], false).sinVer, 0);
});

test("sigue contando aunque la lista solo traiga las más recientes", () => {
  let n = recibirCartas(undefined, [carta(0)], false);
  for (let i = 1; i <= 120; i++) n = recibirCartas(n, [carta(i), carta(i - 1)], false);
  assert.equal(n.sinVer, 120);
  assert.deepEqual([1, 99, 100, n.sinVer].map(textoNovedades), ["1", "99", "99+", "99+"]);
});

test("una carta antigua que reaparece no es una novedad", () => {
  const n = recibirCartas(undefined, [carta(9), carta(5)], false);
  assert.equal(recibirCartas(n, [carta(5), carta(2)], false).sinVer, 0);
});
