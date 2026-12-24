import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

process.env.TZ = "America/Guayaquil";
const { inicioTorre, segundosTorre, duermeBlacky, horaAldea, franjaDeHora, franjaLocal, cuentaNavidad, lucesDeAdviento, desfaseDePrueba, duracionDePrueba, msHastaNavidad, recienPasadaMedianoche } = createRequire(import.meta.url)("../src/lib/hora-polar.ts");

test("cada hora cae en su franja", () => {
  const horas = { noche: [0, 5, 19, 23], amanecer: [6, 7], dia: [8, 16], atardecer: [17, 18] };
  for (const [franja, lista] of Object.entries(horas)) for (const h of lista) assert.equal(franjaDeHora(h), franja, `${h} h`);
});

test("?hora sobrescribe el reloj solo si es válida", () => {
  const noche = new Date(2026, 11, 20, 22);
  assert.equal(franjaLocal("?hora=14", noche), "dia");
  assert.equal(franjaLocal("?hora=17:30", noche), "atardecer");
  assert.equal(franjaLocal("?hora=0", new Date(2026, 11, 20, 12)), "noche");
  for (const mala of ["", "?hora=", "?hora=24", "?hora=17:60", "?hora=-1", "?hora=abc"]) assert.equal(franjaLocal(mala, noche), "noche", mala);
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

test("?medianoche=1 lleva a cinco segundos de Navidad", () => {
  const real = new Date(2026, 6, 3, 10).getTime();
  assert.equal(msHastaNavidad(new Date(real + desfaseDePrueba("?medianoche=1", real))), 5000);
  assert.equal(desfaseDePrueba("?medianoche=0", real), 0);
});

test("?duracion alarga el telón solo en la prueba de medianoche", () => {
  assert.equal(duracionDePrueba("?medianoche=1&duracion=60"), 60);
  assert.equal(duracionDePrueba("?medianoche=1&duracion=600"), 60);
  assert.equal(duracionDePrueba("?medianoche=1&duracion=2"), 8);
  for (const sinEfecto of ["", "?duracion=60", "?medianoche=0&duracion=60", "?medianoche=1", "?medianoche=1&duracion=", "?medianoche=1&duracion=-5", "?medianoche=1&duracion=abc"])
    assert.equal(duracionDePrueba(sinEfecto), undefined, sinEfecto);
});

test("Blacky duerme de 22:00 a 7:00 según el reloj de la aldea", () => {
  const horas = Array.from({ length: 24 }, (_, h) => h);
  assert.deepEqual(horas.filter(duermeBlacky), [0, 1, 2, 3, 4, 5, 6, 22, 23]);
  const madrugada = new Date(2026, 11, 23, 6, 59, 59);
  assert.equal(duermeBlacky(horaAldea("", madrugada)), true);
  assert.equal(duermeBlacky(horaAldea("?hora=7", madrugada)), false);
});

test("la torre avanza desde la navegación, incluso tras una pausa o al cruzar medianoche", () => {
  assert.equal(segundosTorre(inicioTorre("?hora=10"), 0), 36000);
  assert.equal(segundosTorre(inicioTorre("?hora=17:30"), 61250), 63061.25);
  assert.equal(segundosTorre(inicioTorre("?hora=23%3A59"), 60500), .5);
  assert.equal(segundosTorre(inicioTorre("?hora=00:00"), 0), 0);
});

test("sin hora válida la torre usa la misma hora local que la cuenta", () => {
  const local = () => new Date(2026, 11, 24, 8, 30, 0, 125);
  for (const valor of ["", "24", "17:60", "10:2", "-1", "texto"]) {
    assert.equal(segundosTorre(inicioTorre("?hora=" + valor), 15000, local), 30600.125);
  }
  assert.equal(segundosTorre(inicioTorre(""), 0, local), 30600.125);
});

test("solo los cinco primeros minutos del 25 cuentan como recién pasada la medianoche", () => {
  const en = (dia, h, m, s) => recienPasadaMedianoche(new Date(2026, 11, dia, h, m, s));
  assert.deepEqual([en(25, 0, 0, 0), en(25, 0, 0, 30), en(25, 0, 4, 59)], [true, true, true]);
  assert.deepEqual([en(24, 23, 59, 59), en(25, 0, 5, 0), en(25, 12, 0, 0), en(26, 0, 0, 30)], [false, false, false, false]);
});
