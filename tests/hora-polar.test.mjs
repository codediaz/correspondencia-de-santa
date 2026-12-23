import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

process.env.TZ = "America/Guayaquil";
const { franjaDeHora, franjaLocal, cuentaNavidad, lucesDeAdviento, desfaseDePrueba } = createRequire(import.meta.url)("../src/lib/hora-polar.ts");

test("cada hora cae en su franja", () => {
  const horas = { noche: [0, 5, 19, 23], amanecer: [6, 7], dia: [8, 16], atardecer: [17, 18] };
  for (const [franja, lista] of Object.entries(horas)) for (const h of lista) assert.equal(franjaDeHora(h), franja, `${h} h`);
});

test("?hora sobrescribe el reloj solo si es válida", () => {
  const noche = new Date(2026, 11, 20, 22);
  assert.equal(franjaLocal("?hora=14", noche), "dia");
  assert.equal(franjaLocal("?hora=0", new Date(2026, 11, 20, 12)), "noche");
  for (const mala of ["", "?hora=", "?hora=24", "?hora=-1", "?hora=abc"]) assert.equal(franjaLocal(mala, noche), "noche", mala);
});

test("la cuenta apunta a la medianoche local del próximo 25", () => {
  assert.deepEqual(cuentaNavidad(new Date(2026, 11, 22, 20, 46, 20)), { dias: 2, horas: 3, minutos: 13, segundos: 40 });
  assert.deepEqual(cuentaNavidad(new Date(2026, 11, 24, 23, 59, 59)), { dias: 0, horas: 0, minutos: 0, segundos: 1 });
  assert.equal(cuentaNavidad(new Date(2026, 11, 25)), null);
  assert.equal(cuentaNavidad(new Date(2026, 11, 25, 23, 59, 59)), null);
  assert.deepEqual(cuentaNavidad(new Date(2026, 11, 26)), { dias: 364, horas: 0, minutos: 0, segundos: 0 });
});

test("la torre enciende una luz por día hasta las 24 de Nochebuena", () => {
  const luces = (mes, dia) => lucesDeAdviento(new Date(2026, mes, dia, 12));
  assert.deepEqual([luces(10, 30), luces(11, 1), luces(11, 22), luces(11, 24), luces(11, 25), luces(11, 26)], [0, 1, 22, 24, 24, 0]);
});

test("?ahora desplaza el reloj solo con una fecha válida", () => {
  const real = new Date(2026, 11, 20).getTime();
  assert.equal(desfaseDePrueba("?ahora=2026-12-24T23:59:50", real), new Date(2026, 11, 24, 23, 59, 50).getTime() - real);
  for (const mala of ["", "?ahora=", "?ahora=ayer", "?ahora=2026-99-99T10:00"]) assert.equal(desfaseDePrueba(mala, real), 0, mala);
});
