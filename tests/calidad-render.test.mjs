import assert from "node:assert/strict";
import test from "node:test";
import { CalidadRender, escalaMaxima, topesFijos, topesNitidos } from "../src/lib/calidad-render.ts";

/** Simula una pantalla de `hz` y una GPU que tarda `fijo + pixel·escala²` ms por fotograma. */
function simular({ fijo, pixel, maxima, hz = 60, minutos = 10, tiron }) {
  const calidad = new CalidadRender(), cambios = [], refresco = 1000 / hz;
  let ahora = 0;
  while (ahora < minutos * 60_000) {
    const coste = fijo + pixel * Math.min(calidad.escala, maxima) ** 2 + (tiron?.(ahora) ?? 0);
    const delta = Math.ceil(coste / refresco - 1e-9) * refresco;
    ahora += delta;
    if (calidad.medir(delta, ahora, () => maxima)) cambios.push({ ahora, escala: calidad.escala });
  }
  return { escala: calidad.escala, cambios };
}

test("topes: teléfono 2× casi completo y computadora 2× con más píxeles", () => {
  assert.equal(escalaMaxima(390, 844, topesNitidos(true)), 2);
  assert.ok(escalaMaxima(390, 844, topesNitidos(true)) > escalaMaxima(390, 844, topesFijos(true)));
  assert.ok(Math.abs(escalaMaxima(1920, 1080, topesNitidos(false)) - 1.336) < .01);
  for (const [w, h] of [[430, 932], [1024, 1366]]) {
    const e = escalaMaxima(w, h, topesNitidos(true));
    assert.ok(w * h * e * e <= 2_000_001);
  }
});

test("empieza en 1× y un equipo rápido sube hasta el máximo y se queda", () => {
  assert.equal(new CalidadRender().escala, 1);
  const { escala, cambios } = simular({ fijo: 3, pixel: 2, maxima: 2 });
  assert.equal(escala, 2);
  assert.ok(cambios.every((c, i) => !i || c.escala > cambios[i - 1].escala));
});

test("un equipo lento baja hasta 0.7× y no menos", () => {
  const { escala } = simular({ fijo: 10, pixel: 40, maxima: 2 });
  assert.ok(Math.abs(escala - .7) < 1e-9);
});

test("un equipo intermedio no sube y baja sin parar", () => {
  for (const hz of [60, 90, 120]) for (const pixel of [5, 6, 7, 8, 9, 10]) {
    const { cambios } = simular({ fijo: 4, pixel, maxima: 2, hz });
    const bajadas = cambios.filter((c, i) => c.escala < (cambios[i - 1]?.escala ?? 1));
    // Los reintentos se espacian (4 s, 8 s, 16 s…): pocos en total y a lo sumo un reintento (dos pasos) en la segunda mitad.
    assert.ok(bajadas.length <= 12, `${hz} Hz, ${pixel}: ${bajadas.length} bajadas en 10 min`);
    assert.ok(bajadas.filter(c => c.ahora > 300_000).length <= 2, `${hz} Hz, ${pixel}: sigue oscilando`);
  }
});

test("tras un tirón pasajero recupera la nitidez", () => {
  const { escala } = simular({ fijo: 3, pixel: 2, maxima: 2, tiron: t => t > 30_000 && t < 32_000 ? 40 : 0 });
  assert.equal(escala, 2);
});

test("al ir lento, la primera bajada ya reduce el lienzo aunque el tope lo recorte", () => {
  const calidad = new CalidadRender();
  let ahora = 0;
  for (let i = 0; i < 3000; i++) calidad.medir(16.6, ahora += 16.6, () => 1.3);
  assert.equal(calidad.escala, 1.3);
  while (!calidad.medir(40, ahora += 40, () => 1.3));
  assert.ok(calidad.escala < 1.3);
});

test("una carga a tirones no deja la imagen borrosa mucho tiempo", () => {
  const { cambios } = simular({ fijo: 3, pixel: 2, maxima: 2, minutos: 1, tiron: t => t < 2_500 ? 40 : 0 });
  assert.ok(cambios.find(c => c.escala >= 1 && c.ahora > 2_500).ahora < 20_000);
});
