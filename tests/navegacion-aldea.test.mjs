import assert from "node:assert/strict";
import { test } from "node:test";
import { NavegacionAldea } from "../src/lib/navegacion-aldea.ts";

test("el agente rodea un muro y un círculo sin invadir sus huellas", () => {
  const mapa = new NavegacionAldea();
  mapa.caja({ minX: -1, maxX: 1, minZ: -2, maxZ: 2 });
  mapa.circulo(2, 1.8, .4);
  const agente = mapa.agente({ x: -4, z: 0 }, .48, 2, 2);
  agente.destino = { x: 4, z: 0 };
  for (let i = 0; i < 600; i++) {
    mapa.resolver(1 / 60);
    const x = Math.max(-1, Math.min(1, agente.x));
    const z = Math.max(-2, Math.min(2, agente.z));
    assert.ok(Math.hypot(agente.x - x, agente.z - z) >= .51);
    assert.ok(Math.hypot(agente.x - 2, agente.z - 1.8) >= .91);
  }
  assert.ok(agente.x > 3.99);
});

test("el barrido detecta una barandilla delgada aunque ambos extremos estén libres", () => {
  const mapa = new NavegacionAldea();
  mapa.caja({ minX: -.02, maxX: .02, minZ: -2, maxZ: 2 });
  const agente = mapa.agente({ x: -1, z: 0 }, .3, 2, 100);
  agente.destino = { x: 1, z: 0 };
  mapa.resolver(.1);
  if (agente.x > 0) {
    assert.ok(Math.abs(agente.z) > 2.3);
  } else {
    assert.ok(agente.x < -.32 || Math.abs(agente.z) > 2.3);
  }
});

test("el caminante de menor prioridad cede sitio dentro del corredor", () => {
  const mapa = new NavegacionAldea();
  mapa.caja({ minX: -8, maxX: 8, minZ: -2, maxZ: -1 });
  mapa.caja({ minX: -8, maxX: 8, minZ: 1, maxZ: 2 });
  const mensajero = mapa.agente({ x: -3, z: -.2 }, .35, 3, 2);
  const duende = mapa.agente({ x: 3, z: .2 }, .35, 0, 1.5);
  mensajero.destino = { x: 3, z: -.2 };
  duende.destino = { x: -3, z: .2 };
  for (let i = 0; i < 360; i++) {
    mapa.resolver(1 / 60);
    assert.ok(Math.hypot(mensajero.x - duende.x, mensajero.z - duende.z) >= .734);
    assert.ok(Math.abs(mensajero.z) < .616 && Math.abs(duende.z) < .616);
  }
  assert.ok(mensajero.x > 2.9 && duende.x < -2.9);
});

test("la proyección inicial saca del hielo a los caminantes y deja entrar a los pingüinos", () => {
  const mapa = new NavegacionAldea();
  mapa.caja({ minX: -1, maxX: 1, minZ: -1, maxZ: 1 }, "hielo");
  const caminante = mapa.agente({ x: 0, z: 0 }, .4, 1, 0);
  const pinguino = mapa.agente({ x: 0, z: 0 }, .25, 0, 0, "hielo");
  mapa.resolver(0, true);
  assert.ok(Math.abs(caminante.x) > 1.4);
  assert.equal(pinguino.x, 0);
});

test("el cruce se resuelve por un rodeo cuando solo cabe una fila", () => {
  const mapa = new NavegacionAldea();
  mapa.caja({ minX: -3, maxX: 3, minZ: -2, maxZ: -.53 });
  mapa.caja({ minX: -3, maxX: 3, minZ: .53, maxZ: 2 });
  const mensajero = mapa.agente({ x: -2.5, z: 0 }, .35, 3, 2);
  const duende = mapa.agente({ x: 2.5, z: 0 }, .35, 0, 1.5);
  mensajero.destino = { x: 4.1, z: 0 };
  duende.destino = { x: -4.1, z: 0 };
  for (let i = 0; i < 900; i++) {
    mapa.resolver(1 / 60);
    assert.ok(Math.hypot(mensajero.x - duende.x, mensajero.z - duende.z) >= .734);
  }
  assert.ok(mensajero.x > 4 && duende.x < -4);
});

test("la orientación cambia solo al desplazarse y respeta la velocidad angular máxima", () => {
  const mapa = new NavegacionAldea();
  const agente = mapa.agente({ x: 0, z: 0 }, .35, 1, 2);
  agente.orientacion = { rumbo: Math.PI / 2, reposo: Math.PI };
  agente.destino = { x: -2, z: 0 };

  const dt = 1 / 60;
  for (let i = 0; i < 145; i++) {
    const x = agente.x, z = agente.z, rumbo = agente.orientacion.rumbo;
    mapa.resolver(dt);
    const giro = agente.orientacion.rumbo - rumbo;
    assert.ok(Math.abs(giro) <= 8 * dt + 1e-9);
    if (Math.hypot(agente.x - x, agente.z - z) / dt <= .05) assert.equal(giro, 0);
  }
  assert.ok(agente.x < -1.99);
  assert.ok(Math.cos(agente.orientacion.rumbo - Math.PI) > .98);
});

test("un fotograma tardío consume como máximo 50 ms de simulación", () => {
  const posiciones = [5, .05].map(delta => {
    const mapa = new NavegacionAldea();
    const agente = mapa.agente({ x: 0, z: 0 }, .4, 0, 4);
    agente.destino.x = 4;
    mapa.resolver(delta);
    return agente.x;
  });
  assert.equal(posiciones[0], posiciones[1]);
  assert.ok(posiciones[0] > 0 && posiciones[0] < .2);
});

test("la planificación conserva 0.6 unidades de margen en los tramos y destinos", () => {
  const mapa = new NavegacionAldea();
  mapa.caja({ minX: -1, maxX: 1, minZ: -1, maxZ: 1 });
  const ruta = mapa.rutaSegura([{ x: -3, z: 0 }, { x: 0, z: 0 }, { x: 3, z: 0 }], .35);
  assert.deepEqual(ruta.at(-1), { x: 3, z: 0 });
  for (let i = 1; i < ruta.length; i++) {
    const desde = ruta[i - 1], hasta = ruta[i];
    for (let j = 0; j <= 100; j++) {
      const x = desde.x + (hasta.x - desde.x) * j / 100;
      const z = desde.z + (hasta.z - desde.z) * j / 100;
      assert.ok(Math.hypot(Math.max(0, Math.abs(x) - 1), Math.max(0, Math.abs(z) - 1)) >= .599);
    }
  }
});

test("un mensajero con el paso reservado puede salir de un cruce ocupado por un duende", () => {
  const mapa = new NavegacionAldea();
  const mensajero = mapa.agente({ x: -2, z: 0 }, .45, 3, 3);
  const duende = mapa.agente({ x: 0, z: 0 }, .35, 0, 1.6);
  mensajero.pasoReservado = true;
  mensajero.orientacion = { rumbo: 0, reposo: 0 };
  mensajero.destino.x = 2;
  let despejeAnticipado = 0;
  for (let i = 0; i < 240; i++) {
    mapa.resolver(1 / 60);
    if (mensajero.x < 0) despejeAnticipado = Math.max(despejeAnticipado, Math.abs(duende.z));
  }
  assert.ok(despejeAnticipado > mensajero.radio + duende.radio);
  assert.ok(mensajero.x > 1.99);
});

test("un encuentro frontal solo inicia un desvío y no gira al agente mientras está parado", () => {
  const mapa = new NavegacionAldea();
  const caminante = mapa.agente({ x: 0, z: 0 }, .35, 0, 1.6);
  const guardia = mapa.agente({ x: 1, z: 0 }, .35, 1, 0);
  caminante.destino.x = 3;
  caminante.orientacion = { rumbo: 0, reposo: 0 };
  const dt = 1 / 60;
  let maniobras = 0, duracion = 0;
  for (let i = 0; i < 210; i++) {
    const previo = caminante.refugio;
    const antes = { x: caminante.x, z: caminante.z, rumbo: caminante.orientacion.rumbo };
    mapa.resolver(dt);
    if (i < 35) {
      assert.equal(caminante.velocidadActual, 0);
      assert.equal(caminante.orientacion.rumbo, 0);
    }
    if (!previo && caminante.refugio) maniobras++;
    if (caminante.refugio) duracion += dt;
    if (Math.hypot(caminante.x - antes.x, caminante.z - antes.z) / dt <= .05) {
      assert.equal(caminante.orientacion.rumbo, antes.rumbo);
    }
    assert.ok(Math.hypot(caminante.x - guardia.x, caminante.z - guardia.z) >= .734);
  }
  assert.equal(maniobras, 1);
  assert.ok(duracion <= 1.2 + 1e-9);
});

test("dos agentes en contacto pueden separarse", () => {
  const nav = new NavegacionAldea();
  const perro = nav.agente({ x: 8.9, z: 10.7 }, .67, 2, 2.8);
  const anfitriona = nav.agente({ x: 7.97, z: 11.45 }, .49, 1, 1.7);
  Object.assign(perro.destino, { x: 8.9, z: 6 });
  Object.assign(anfitriona.destino, { x: 5, z: 11.45 });
  for (let i = 0; i < 400; i++) {
    nav.resolver(1 / 60);
    // Alejarse no debe servir de excusa para atravesarse.
    assert.ok(Math.hypot(perro.x - anfitriona.x, perro.z - anfitriona.z) > .67 + .49);
  }
  assert.ok(Math.hypot(perro.x - 8.9, perro.z - 6) < .1);
  assert.ok(Math.hypot(anfitriona.x - 5, anfitriona.z - 11.45) < .1);
});

test("dos agentes anchos se esquivan en el rincón del puesto de chocolate", () => {
  const nav = new NavegacionAldea();
  nav.caja({ minX: 7.67, maxX: 8.13, minZ: -5, maxZ: 10.5 });
  nav.caja({ minX: 9.43, maxX: 11.8, minZ: 8.3, maxZ: 10.1 });
  const perro = nav.agente({ x: 8.9, z: 10.7 }, .67, 2, 2.8);
  const anfitriona = nav.agente({ x: 7.97, z: 11.45 }, .49, 1, 1.7);
  for (const a of [perro, anfitriona]) { a.holgura = .6; a.orientacion = { rumbo: 0, reposo: 0 }; }
  // Cada uno espera su siguiente punto de ruta, que cae dentro del espacio del otro.
  Object.assign(perro.destino, { x: 8.46, z: 11.58 });
  Object.assign(anfitriona.destino, { x: 8.33, z: 11.51 });
  for (let i = 0; i < 1500; i++) {
    if (i === 400) Object.assign(perro.destino, { x: 5, z: 12.2 });
    // Como en la escena, ella solo avanza al siguiente punto cuando alcanza el anterior.
    if (Math.hypot(anfitriona.x - 8.33, anfitriona.z - 11.51) < .34) Object.assign(anfitriona.destino, { x: 8.81, z: 10.75 });
    nav.resolver(1 / 60);
    // Solo pueden solaparse mientras dura el desatasco.
    const suave = perro.softPassTimer > 0 || anfitriona.softPassTimer > 0;
    assert.ok(suave || Math.hypot(perro.x - anfitriona.x, perro.z - anfitriona.z) > .67 + .49);
  }
  assert.ok(Math.hypot(perro.x - 5, perro.z - 12.2) < .2);
  assert.ok(Math.hypot(anfitriona.x - 8.81, anfitriona.z - 10.75) < .2);
});

test("en un cruce frontal cada uno se aparta a su derecha y el prioritario no frena", () => {
  const nav = new NavegacionAldea();
  nav.caja({ minX: -9, maxX: 9, minZ: -3, maxZ: -1.4 });
  nav.caja({ minX: -9, maxX: 9, minZ: 1.4, maxZ: 3 });
  const alto = nav.agente({ x: -4, z: 0 }, .44, 15, 1.65);
  const bajo = nav.agente({ x: 4, z: 0 }, .44, 14, 1.65);
  for (const a of [alto, bajo]) a.holgura = .6;
  alto.orientacion = { rumbo: 0, reposo: 0 };
  bajo.orientacion = { rumbo: Math.PI, reposo: 0 };
  alto.destino.x = 4;
  bajo.destino.x = -4;
  let cedido = 0, alCruzar;
  for (let i = 0; i < 600; i++) {
    const x = alto.x, z = alto.z;
    nav.resolver(1 / 60);
    if (i > 30 && alto.x < 3) assert.ok(Math.hypot(alto.x - x, alto.z - z) * 60 > .8, `frenó en ${alto.x}`);
    if (bajo.cruce) cedido += 1 / 60;
    if (!alCruzar && alto.x > bajo.x) alCruzar = [alto.z, bajo.z];
    assert.ok(Math.hypot(alto.x - bajo.x, alto.z - bajo.z) > .88);
    assert.equal(alto.softPassTimer + bajo.softPassTimer, 0);
  }
  // Yendo hacia +x la derecha es +z; el otro queda en el lado contrario del pasillo.
  assert.ok(alCruzar[0] > .05 && alCruzar[1] < -.3, String(alCruzar));
  assert.ok(cedido > 0 && cedido <= .9, `cedió ${cedido}`);
  assert.ok(alto.x > 3.9 && bajo.x < -3.9);
});

test("el desatasco se activa a los 1.5 s, cruza un pasillo de una fila y respeta los muros", () => {
  const nav = new NavegacionAldea();
  nav.caja({ minX: -30, maxX: 30, minZ: -2, maxZ: -.62 });
  nav.caja({ minX: -30, maxX: 30, minZ: .62, maxZ: 2 });
  const a = nav.agente({ x: -2, z: 0 }, .44, 15, 1.65);
  const b = nav.agente({ x: 2, z: 0 }, .44, 14, 1.65);
  a.destino.x = 4;
  b.destino.x = -4;
  let contacto = -1, activado = -1;
  for (let i = 0; i < 720; i++) {
    nav.resolver(1 / 60);
    if (contacto < 0 && b.x - a.x < .95) contacto = i / 60;
    if (activado < 0 && (a.softPassTimer > 0 || b.softPassTimer > 0)) activado = i / 60 - contacto;
    for (const p of [a, b]) assert.ok(Math.abs(p.z) <= .62 - .44 + 1e-9);
    if (!a.softPassTimer && !b.softPassTimer) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > .88);
  }
  assert.ok(activado > 1.3 && activado < 2, String(activado));
  assert.ok(a.x > 3.9 && b.x < -3.9);
});

test("el desatasco no abre los muros a quien está encerrado", () => {
  const nav = new NavegacionAldea();
  nav.caja({ minX: 1, maxX: 1.4, minZ: -40, maxZ: 40 });
  const a = nav.agente({ x: 0, z: 0 }, .44, 15, 1.65);
  a.destino.x = 5;
  for (let i = 0; i < 900; i++) {
    nav.resolver(1 / 60);
    assert.ok(a.x < 1 - .44);
  }
});

test("quien va a ver a alguien se para a su lado y se marcha sin volver", () => {
  const nav = new NavegacionAldea();
  const santa = nav.agente({ x: 2.55, z: 10.2 }, .64, 31, 7);
  const mensajero = nav.agente({ x: 1.2, z: 14 }, .56, 50, 8);
  mensajero.orientacion = { rumbo: -Math.PI / 2, reposo: 0 };
  mensajero.interlocutor = santa;
  mensajero.destino = { x: 1.32, z: 10.7 };
  for (let i = 0; i < 180; i++) nav.resolver(1 / 60);
  for (let i = 0; i < 60; i++) {
    nav.resolver(1 / 60);
    assert.ok(Math.hypot(mensajero.x - 1.32, mensajero.z - 10.7) < .05);
  }
  mensajero.destino = { x: 1.2, z: 16 };
  let anterior = mensajero.z;
  for (let i = 0; i < 240; i++) {
    nav.resolver(1 / 60);
    assert.ok(mensajero.z >= anterior - .01);
    assert.ok(Math.hypot(mensajero.x - santa.x, mensajero.z - santa.z) >= 1.2);
    anterior = mensajero.z;
  }
  assert.ok(mensajero.z > 15.9);
});
