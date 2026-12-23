// ---- Música ambiental --------------------------------------------------------
// Balada synth-pop navideña de los 80 en Re mayor a 96 BPM. Progresión
// Dmaj9 → Bm7 → Em9 → A7sus4/A7(13); la melodía es original.
const pulso = 60 / 96;
type Tramo = { notas: number[]; pulsos: number };
const acordes: Tramo[][] = [
  [{ notas: [62, 66, 69, 73, 76], pulsos: 4 }],                 // Dmaj9
  [{ notas: [59, 62, 66, 69, 74], pulsos: 4 }],                 // Bm7
  [{ notas: [52, 59, 62, 67, 71, 78], pulsos: 4 }],             // Em9
  [{ notas: [57, 64, 67, 74], pulsos: 2 },                      // A7sus4
   { notas: [57, 64, 67, 73, 78], pulsos: 2 }],                 // A7(13)
];
// Punteo cristalino: pares de nota MIDI y duración en pulsos. Cero indica un silencio.
const melodia = [
  [[0, .5], [78, .5], [81, 1], [76, .5], [74, .5], [76, 1]],
  [[74, .5], [78, .5], [83, 1.5], [81, .5], [78, 1]],
  [[0, .5], [79, .5], [78, .5], [76, .5], [71, 1], [74, 1]],
  [[76, 1], [74, .5], [76, .5], [73, 2]],
  [[0, .5], [81, .5], [85, 1], [81, .5], [78, .5], [76, 1]],
  [[78, 1], [74, .5], [71, .5], [74, 2]],
  [[71, .5], [74, .5], [79, .5], [78, .5], [76, 1], [71, 1]],
  [[69, 1], [74, 1], [73, 1], [0, 1]],
];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function iniciarTeclado(ctx: AudioContext, salida: AudioNode) {
  // Pad y punteo pasan por un lowpass a 1800 Hz para que nunca saturen.
  const filtro = ctx.createBiquadFilter();
  filtro.type = "lowpass";
  filtro.frequency.value = 1800;
  filtro.Q.value = .6;
  const maestro = ctx.createGain();
  maestro.gain.value = .08;
  filtro.connect(maestro);
  // Los cascabeles del pulso van aparte (muy bajos) para conservar su brillo.
  const brillo = ctx.createBiquadFilter();
  brillo.type = "lowpass";
  brillo.frequency.value = 7000;
  const nivelCascabel = ctx.createGain();
  nivelCascabel.gain.value = .012;
  brillo.connect(nivelCascabel).connect(salida);
  maestro.connect(salida);

  // Pad de piano eléctrico: triángulo + seno levemente desafinados (chorus) y ataque suave.
  function acorde(notas: number[], inicio: number, pulsos: number) {
    const soltar = inicio + pulsos * pulso;
    for (const midi of notas) {
      for (const [onda, cents, nivel] of [["triangle", -6, .045], ["sine", 5, .05], ["triangle", 9, .02]] as const) {
        const voz = ctx.createOscillator();
        voz.type = onda;
        voz.frequency.value = hz(midi);
        voz.detune.value = cents;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0, inicio);
        env.gain.linearRampToValueAtTime(nivel, inicio + .22);
        env.gain.linearRampToValueAtTime(nivel * .6, soltar);
        env.gain.linearRampToValueAtTime(0, soltar + 1.1);
        voz.connect(env).connect(filtro);
        voz.start(inicio);
        voz.stop(soltar + 1.15);
      }
    }
  }
  // Punteo cristalino: seno con un armónico de campanita y caída natural.
  function punteo(midi: number, inicio: number, pulsos: number) {
    const fin = inicio + Math.max(.5, pulsos * pulso) + .6;
    for (const [razon, nivel] of [[1, .16], [2, .035], [3.01, .012]]) {
      const voz = ctx.createOscillator();
      voz.frequency.value = hz(midi) * razon;
      const env = ctx.createGain();
      env.gain.setValueAtTime(.0001, inicio);
      env.gain.exponentialRampToValueAtTime(nivel, inicio + .012);
      env.gain.exponentialRampToValueAtTime(nivel * .35, inicio + .25);
      env.gain.exponentialRampToValueAtTime(.0001, fin);
      voz.connect(env).connect(filtro);
      voz.start(inicio);
      voz.stop(fin + .05);
    }
  }
  // Pulso sutil de cascabeles en los tiempos 2 y 4.
  function pulsoCascabel(inicio: number) {
    for (const parcial of PARCIALES_CASCABEL) {
      const voz = ctx.createOscillator();
      voz.frequency.value = parcial * azar(.985, 1.015);
      const env = ctx.createGain();
      env.gain.setValueAtTime(.0001, inicio);
      env.gain.exponentialRampToValueAtTime(azar(.5, 1), inicio + .005);
      env.gain.exponentialRampToValueAtTime(.0001, inicio + .14);
      voz.connect(env).connect(brillo);
      voz.start(inicio);
      voz.stop(inicio + .16);
    }
  }

  let compas = 0;
  let siguiente = ctx.currentTime + .05;
  function programar() {
    if (siguiente > ctx.currentTime + .3) return;
    siguiente = Math.max(siguiente, ctx.currentTime + .02);
    let tiempo = siguiente;
    for (const { notas, pulsos } of acordes[compas % 4]) {
      acorde(notas, tiempo, pulsos);
      tiempo += pulsos * pulso;
    }
    tiempo = siguiente;
    for (const [midi, pulsos] of melodia[compas]) {
      if (midi) punteo(midi, tiempo, pulsos);
      tiempo += pulsos * pulso;
    }
    pulsoCascabel(siguiente + pulso);
    pulsoCascabel(siguiente + 3 * pulso);
    siguiente += 4 * pulso;
    compas = (compas + 1) % melodia.length;
  }
  programar();
  const timer = setInterval(programar, 100);
  return () => {
    clearInterval(timer);
    nivelCascabel.disconnect();
    maestro.disconnect();
  };
}

// Compases de 6/8. El bajo y las quintas quedan suspendidos bajo la celesta.
function iniciarCelesta(ctx: AudioContext, destino: AudioNode) {
  const salida = ctx.createGain();
  salida.connect(destino);
  const compases = [
    [38, 45, 52, 57], [35, 42, 50, 57], [31, 38, 45, 50], [33, 40, 50, 52],
  ];
  const caja = [
    [81, 0, 76, 78, 0, 74], [0, 73, 74, 78, 0, 0],
    [79, 0, 74, 69, 0, 76], [74, 0, 0, 73, 0, 0],
    [76, 78, 0, 81, 0, 86], [85, 0, 81, 78, 0, 0],
    [74, 0, 79, 81, 0, 76], [74, 0, 0, 69, 0, 0],
  ];
  const paso = 60 / 58 / 3;
  function nota(midi: number, razon: number, inicio: number, ataque: number, nivel: number, duracion: number) {
    const voz = ctx.createOscillator(), env = ctx.createGain();
    voz.frequency.value = hz(midi) * razon;
    env.gain.setValueAtTime(0, inicio);
    env.gain.linearRampToValueAtTime(nivel, inicio + ataque);
    if (ataque > .1) env.gain.linearRampToValueAtTime(nivel * .75, inicio + 6 * paso);
    env.gain.exponentialRampToValueAtTime(.000001, inicio + duracion);
    voz.connect(env).connect(salida);
    voz.start(inicio);
    voz.stop(inicio + duracion);
  }
  let compas = 0, siguiente = ctx.currentTime + .04;
  function programar() {
    if (siguiente > ctx.currentTime + .3) return;
    siguiente = Math.max(siguiente, ctx.currentTime + .02);
    for (const midi of compases[compas % 4]) {
      nota(midi, 1, siguiente, .82, .004, 4.8);
      nota(midi, 1.003, siguiente, 1.1, .002, 4.4);
    }
    caja[compas].forEach((midi, i) => {
      if (!midi) return;
      const inicio = siguiente + i * paso;
      nota(midi, 1, inicio, .009, .013, 2.8);
      nota(midi, 2.01, inicio, .006, .003, 1.25);
      nota(midi, 3.98, inicio, .004, .001, .54);
      if (i === 3) nota(midi + 12, 1.001, inicio + .17, .02, .0014, 2.3);
    });
    siguiente += 6 * paso;
    compas = (compas + 1) % caja.length;
  }
  programar();
  const timer = setInterval(programar, 100);
  return () => { clearInterval(timer); salida.disconnect(); };
}

// Un único volumen después de la mezcla. Si se invierte el fundido, continuar
// desde el nivel instantáneo de cada pista y cancelar su retirada pendiente.
export function iniciarMusica(ctx: AudioContext) {
  const volumen = ctx.createGain();
  volumen.gain.value = 0;
  volumen.connect(ctx.destination);
  const duracion = 1.5;
  function pista(iniciar: (ctx: AudioContext, salida: AudioNode) => () => void) {
    const canal = ctx.createGain();
    canal.gain.value = 0;
    canal.connect(volumen);
    let parar: (() => void) | undefined;
    let retiro: ReturnType<typeof setTimeout> | undefined;
    let desde = 0, hasta = 0, inicio = 0;
    function retirar() {
      clearTimeout(retiro);
      parar?.();
      parar = undefined;
    }
    return {
      mostrar(activa: boolean) {
        if (Boolean(hasta) === activa) return;
        clearTimeout(retiro);
        if (activa) parar ??= iniciar(ctx, canal);
        const ahora = ctx.currentTime;
        desde += (hasta - desde) * Math.min(1, (ahora - inicio) / duracion);
        inicio = ahora;
        hasta = Number(activa);
        canal.gain.cancelScheduledValues(ahora);
        canal.gain.setValueAtTime(desde, ahora);
        canal.gain.linearRampToValueAtTime(hasta, ahora + duracion);
        if (!activa) retiro = setTimeout(retirar, duracion * 1000 + 50);
      },
      detener() { retirar(); canal.disconnect(); },
    };
  }
  const taller = pista(iniciarTeclado), cielo = pista(iniciarCelesta);
  return {
    escena(noche: boolean) { taller.mostrar(!noche); cielo.mostrar(noche); },
    ajustar(nivel: number) { volumen.gain.setTargetAtTime(nivel, ctx.currentTime, .045); },
    detener() { taller.detener(); cielo.detener(); volumen.disconnect(); },
  };
}

// ---- Volumen de los efectos ---------------------------------------------------
// Todos los efectos (pasos, cascabeles, campanadas…) pasan por un bus con su propio volumen, que la página
// sincroniza con el control de música: así un solo deslizador sube o baja todo el sonido.
const buses = new WeakMap<BaseAudioContext, GainNode>();
let nivelEfectos = 1;
export function salidaEfectos(ctx: BaseAudioContext): GainNode {
  let bus = buses.get(ctx);
  if (!bus) {
    bus = ctx.createGain();
    bus.gain.value = nivelEfectos;
    bus.connect(ctx.destination);
    buses.set(ctx, bus);
  }
  return bus;
}
export function ajustarEfectos(ctx: BaseAudioContext, nivel: number) {
  nivelEfectos = nivel;
  salidaEfectos(ctx).gain.setTargetAtTime(nivel, ctx.currentTime, .045);
}

// ---- Máquina de escribir ---------------------------------------------------
const ruidos = new WeakMap<BaseAudioContext, AudioBuffer>();
function ruido(ctx: BaseAudioContext) {
  let buffer = ruidos.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * .5), ctx.sampleRate);
    const datos = buffer.getChannelData(0);
    for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
    ruidos.set(ctx, buffer);
  }
  return buffer;
}
const azar = (min: number, max: number) => min + Math.random() * (max - min);

/** Una tecla: golpe mecánico ultracorto y aterciopelado (≈22 ms), con el tono variando ±8% en cada pulsación. */
export function golpeTecla(ctx: AudioContext, nivel = 1) {
  const t = ctx.currentTime + .002;
  const variacion = azar(.92, 1.08);
  const paso = ctx.createBiquadFilter();
  paso.type = "lowpass";
  paso.frequency.value = 2500;
  const salida = ctx.createGain();
  salida.gain.value = azar(.03, .06) * nivel;
  paso.connect(salida).connect(salidaEfectos(ctx));

  // Micro-pulso de ruido: la tecla tocando el papel.
  const pulso = ctx.createBufferSource();
  pulso.buffer = ruido(ctx);
  const banda = ctx.createBiquadFilter();
  banda.type = "bandpass";
  banda.frequency.value = 1850 * variacion;
  banda.Q.value = 2.5;
  const envPulso = ctx.createGain();
  envPulso.gain.setValueAtTime(1, t);
  envPulso.gain.exponentialRampToValueAtTime(.0001, t + .022);
  pulso.connect(banda).connect(envPulso).connect(paso);
  pulso.start(t); pulso.stop(t + .025);

  // Caída grave amortiguada: el impacto sobre el rodillo.
  const golpe = ctx.createOscillator();
  golpe.type = "sine";
  golpe.frequency.setValueAtTime(150 * variacion, t);
  golpe.frequency.exponentialRampToValueAtTime(55 * variacion, t + .018);
  const envGolpe = ctx.createGain();
  envGolpe.gain.setValueAtTime(.0001, t);
  envGolpe.gain.exponentialRampToValueAtTime(.8, t + .002);
  envGolpe.gain.exponentialRampToValueAtTime(.0001, t + .022);
  golpe.connect(envGolpe).connect(paso);
  golpe.start(t); golpe.stop(t + .025);
}

/** Campanilla de retorno de carro: muy suave y apagada, nunca estridente. */
export function campanillaRetorno(ctx: AudioContext) {
  const t = ctx.currentTime + .01;
  const apagado = ctx.createBiquadFilter();
  apagado.type = "lowpass";
  apagado.frequency.value = 2600;
  const salida = ctx.createGain();
  salida.gain.value = .025;
  apagado.connect(salida).connect(salidaEfectos(ctx));
  const fundamental = 1320 * azar(.98, 1.02);
  [[1, 1, 1.1], [2.76, .25, .45]].forEach(([razon, nivelParcial, caida]) => {
    const osc = ctx.createOscillator();
    osc.frequency.value = fundamental * razon;
    const env = ctx.createGain();
    env.gain.setValueAtTime(.0001, t);
    env.gain.exponentialRampToValueAtTime(nivelParcial, t + .012);
    env.gain.exponentialRampToValueAtTime(.0001, t + caida);
    osc.connect(env).connect(apagado);
    osc.start(t); osc.stop(t + caida + .05);
  });
}

/** Destello mágico cristalino al cambiar de mensajero: arpegio ascendente suave y brillante. */
export function destelloMagico(ctx: AudioContext, intensidad = 1) {
  const t = ctx.currentTime + .01;
  const suave = ctx.createBiquadFilter();
  suave.type = "lowpass";
  suave.frequency.value = 5200;
  const salida = ctx.createGain();
  salida.gain.value = .035 * intensidad;
  suave.connect(salida).connect(salidaEfectos(ctx));
  [1568, 1976, 2349, 3136, 3951].forEach((hz, i) => {
    const inicio = t + i * .055;
    for (const [razon, nivel] of [[1, .9], [2.01, .2]]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = hz * razon * azar(.995, 1.005);
      const env = ctx.createGain();
      env.gain.setValueAtTime(.0001, inicio);
      env.gain.exponentialRampToValueAtTime(nivel, inicio + .008);
      env.gain.exponentialRampToValueAtTime(.0001, inicio + .55 - i * .05);
      osc.connect(env).connect(suave);
      osc.start(inicio); osc.stop(inicio + .6);
    }
  });
}

/** Burbuja breve del chocolate caliente: dos "blups" con el tono subiendo. */
export function burbujaChocolate(ctx: AudioContext) {
  const t0 = ctx.currentTime + .01;
  const salida = ctx.createGain();
  salida.gain.value = .045;
  salida.connect(salidaEfectos(ctx));
  [0, .11].forEach((retraso, i) => {
    const t = t0 + retraso;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(260 + i * 60, t);
    osc.frequency.exponentialRampToValueAtTime(780 + i * 120, t + .07);
    const env = ctx.createGain();
    env.gain.setValueAtTime(.0001, t);
    env.gain.exponentialRampToValueAtTime(1, t + .008);
    env.gain.exponentialRampToValueAtTime(.0001, t + .09);
    osc.connect(env).connect(salida);
    osc.start(t); osc.stop(t + .1);
  });
}

// ---- Campanas y cascabeles -------------------------------------------------
const PARCIALES_CASCABEL = [2637, 3520, 4186, 5274];

/** Racimo de cascabeles navideños (sleigh bells): golpes metálicos brillantes repartidos en estéreo. */
export function cascabeles(ctx: AudioContext, sacudidas = 6) {
  const t0 = ctx.currentTime + .01;
  const suave = ctx.createBiquadFilter();
  suave.type = "lowpass";
  suave.frequency.value = 8000;
  const salida = ctx.createGain();
  salida.gain.value = .028;
  suave.connect(salida).connect(salidaEfectos(ctx));
  for (let golpe = 0; golpe < sacudidas; golpe++) {
    const t = t0 + golpe * .07 + azar(0, .025);
    const lado = ctx.createStereoPanner();
    lado.pan.value = azar(-.6, .6);
    lado.connect(suave);
    const fuerza = golpe === 0 ? 1 : azar(.45, .85);
    for (const parcial of [...PARCIALES_CASCABEL, 6272]) {
      // Dos voces ligeramente separadas por parcial: el batido crea el shimmer.
      for (const desvio of [-6, 6]) {
        const osc = ctx.createOscillator();
        osc.frequency.value = parcial * azar(.985, 1.015) + desvio;
        const env = ctx.createGain();
        env.gain.setValueAtTime(.0001, t);
        env.gain.exponentialRampToValueAtTime(.32 * fuerza * (parcial > 5000 ? .5 : 1), t + .005);
        env.gain.exponentialRampToValueAtTime(.0001, t + .32);
        osc.connect(env).connect(lado);
        osc.start(t); osc.stop(t + .34);
      }
    }
  }
}

/** Campana tubular navideña de la Torre del Reloj: acorde de Re mayor (D4 + A4 + F#5) con resonancia larga. */
/** Segundos hasta la primera campanada y número de campanadas. */
export type Repique = { espera: number; golpes: number };
export function campanadaReloj(ctx: AudioContext, espera = 0) {
  const t0 = ctx.currentTime + .01 + espera;
  const suave = ctx.createBiquadFilter();
  suave.type = "lowpass";
  suave.frequency.value = 3200;
  const salida = ctx.createGain();
  salida.gain.value = .034;
  suave.connect(salida).connect(salidaEfectos(ctx));
  // Parciales típicos de una campana tubular, con su caída propia.
  const parciales = [[1, 1, 5.5], [2.76, .38, 3.2], [5.4, .16, 1.8], [8.93, .06, .9]];
  [[62, 0, .9], [69, .045, .7], [78, .09, .45]].forEach(([midi, retraso, nivelNota]) => {
    const t = t0 + retraso, base = hz(midi);
    for (const [razon, nivel, caida] of parciales) {
      for (const cents of [-3, 3]) {
        const osc = ctx.createOscillator();
        osc.frequency.value = base * razon;
        osc.detune.value = cents;
        const env = ctx.createGain();
        env.gain.setValueAtTime(.0001, t);
        env.gain.exponentialRampToValueAtTime(nivel * nivelNota * .5, t + .006);
        env.gain.exponentialRampToValueAtTime(.0001, t + caida);
        osc.connect(env).connect(suave);
        osc.start(t); osc.stop(t + caida + .05);
      }
    }
  });
}

/** Campanadas de medianoche, una por segundo tras `espera`, al compás de la campana de la torre. */
export function repiqueMedianoche(ctx: AudioContext, { espera, golpes }: Repique) {
  for (let i = 0; i < golpes; i++) campanadaReloj(ctx, espera + i);
}

// ---- Pasos -----------------------------------------------------------------
/** Pisada en la nieve: crujido grave y apagado (ruido entre 420 y 680 Hz, 90 ms). */
export function pasoNieve(ctx: AudioContext) {
  const t = ctx.currentTime + .005;
  const fuente = ctx.createBufferSource();
  fuente.buffer = ruido(ctx);
  fuente.playbackRate.value = azar(.85, 1.1);
  const graves = ctx.createBiquadFilter();
  graves.type = "highpass";
  graves.frequency.value = 420;
  const agudos = ctx.createBiquadFilter();
  agudos.type = "lowpass";
  agudos.frequency.value = 680;
  // El filtro estrecho se come casi toda la energía del ruido: se compensa antes de la envolvente.
  const compensa = ctx.createGain();
  compensa.gain.value = 3.2;
  const env = ctx.createGain();
  const nivel = .035 * azar(.75, 1);
  env.gain.setValueAtTime(.0001, t);
  env.gain.exponentialRampToValueAtTime(nivel, t + .01);
  env.gain.exponentialRampToValueAtTime(nivel * .45, t + .04);
  env.gain.exponentialRampToValueAtTime(.0001, t + .09);
  fuente.connect(graves).connect(agudos).connect(compensa).connect(env).connect(salidaEfectos(ctx));
  fuente.start(t, azar(0, .35)); fuente.stop(t + .1);
}

/** Pisada sobre madera: golpecito hueco (triángulo 195→95 Hz en 55 ms) con un toque de ruido a 900 Hz. */
export function pasoMadera(ctx: AudioContext) {
  const t = ctx.currentTime + .005;
  const variacion = azar(.94, 1.06);
  const salida = ctx.createGain();
  salida.gain.value = .045 * azar(.8, 1);
  salida.connect(salidaEfectos(ctx));

  const golpe = ctx.createOscillator();
  golpe.type = "triangle";
  golpe.frequency.setValueAtTime(195 * variacion, t);
  golpe.frequency.exponentialRampToValueAtTime(95 * variacion, t + .055);
  const envGolpe = ctx.createGain();
  envGolpe.gain.setValueAtTime(.0001, t);
  envGolpe.gain.exponentialRampToValueAtTime(1, t + .004);
  envGolpe.gain.exponentialRampToValueAtTime(.0001, t + .06);
  golpe.connect(envGolpe).connect(salida);
  golpe.start(t); golpe.stop(t + .07);

  const roce = ctx.createBufferSource();
  roce.buffer = ruido(ctx);
  const banda = ctx.createBiquadFilter();
  banda.type = "bandpass";
  banda.frequency.value = 900;
  banda.Q.value = 1.4;
  const envRoce = ctx.createGain();
  envRoce.gain.setValueAtTime(.35, t);
  envRoce.gain.exponentialRampToValueAtTime(.0001, t + .025);
  roce.connect(banda).connect(envRoce).connect(salida);
  roce.start(t, azar(0, .4)); roce.stop(t + .03);
}

// ---- Fogata ----------------------------------------------------------------
/** Fogata crepitando: murmullo grave de llamas (ruido marrón, lowpass 170 Hz) y chasquidos de leña. */
export function iniciarFogata(ctx: AudioContext) {
  const ahora = ctx.currentTime;
  const salida = ctx.createGain();
  salida.gain.setValueAtTime(0, ahora);
  salida.gain.linearRampToValueAtTime(.022, ahora + 1.2);
  salida.connect(salidaEfectos(ctx));

  // Ruido marrón en bucle para el murmullo continuo.
  const largo = Math.round(ctx.sampleRate * 3);
  const marron = ctx.createBuffer(1, largo, ctx.sampleRate);
  const datos = marron.getChannelData(0);
  let ultimo = 0;
  for (let i = 0; i < largo; i++) {
    ultimo = (ultimo + .02 * (Math.random() * 2 - 1)) / 1.02;
    datos[i] = ultimo * 3.5;
  }
  const llamas = ctx.createBufferSource();
  llamas.buffer = marron;
  llamas.loop = true;
  const grave = ctx.createBiquadFilter();
  grave.type = "lowpass";
  grave.frequency.value = 170;
  const nivelLlamas = ctx.createGain();
  nivelLlamas.gain.value = .55;
  llamas.connect(grave).connect(nivelLlamas).connect(salida);
  llamas.start(ahora);

  // Chasquidos aleatorios de 4–8 ms entre 1400 y 2800 Hz, a veces en ráfagas.
  function chasquido(t: number) {
    const fuente = ctx.createBufferSource();
    fuente.buffer = ruido(ctx);
    const banda = ctx.createBiquadFilter();
    banda.type = "bandpass";
    banda.frequency.value = azar(1400, 2800);
    banda.Q.value = 1.2;
    const env = ctx.createGain();
    const dur = azar(.004, .008);
    env.gain.setValueAtTime(azar(.15, .55), t);
    env.gain.exponentialRampToValueAtTime(.0001, t + dur);
    fuente.connect(banda).connect(env).connect(salida);
    fuente.start(t, azar(0, .4)); fuente.stop(t + dur + .002);
  }
  let proximo = ahora + .2;
  const timer = setInterval(() => {
    while (proximo < ctx.currentTime + .25) {
      chasquido(proximo);
      if (Math.random() < .3) chasquido(proximo + azar(.015, .05));
      proximo += azar(.06, .45);
    }
  }, 100);

  return {
    detener() {
      clearInterval(timer);
      const t = ctx.currentTime;
      salida.gain.cancelScheduledValues(t);
      salida.gain.setValueAtTime(salida.gain.value, t);
      salida.gain.linearRampToValueAtTime(0, t + .8);
      llamas.stop(t + .85);
      setTimeout(() => salida.disconnect(), 900);
    },
  };
}

// ---- Sonidos del tren ---------------------------------------------------------
/**
 * Silbato de vapor: acorde de tres tubos agudo (Si♭5–Re6–Fa6), fuera del registro y la tonalidad
 * de la música para que se distinga, con soplo de aire y una leve subida de tono al abrir la válvula.
 */
export function silbatoVapor(ctx: AudioContext, toques: [number, number][] = [[0, .35], [.5, 1.2]]) {
  const t0 = ctx.currentTime + .01;
  const suave = ctx.createBiquadFilter();
  suave.type = "lowpass";
  suave.frequency.value = 4800;
  const salida = ctx.createGain();
  salida.gain.value = .04;
  suave.connect(salida).connect(salidaEfectos(ctx));
  const fin = Math.max(...toques.map(([i, d]) => i + d)) + .6;
  const vibrato = ctx.createOscillator();
  vibrato.frequency.value = 6;
  const hondo = ctx.createGain();
  hondo.gain.value = 6;
  vibrato.connect(hondo);
  vibrato.start(t0); vibrato.stop(t0 + fin);
  for (const [inicio, dur] of toques) {
    const t = t0 + inicio;
    for (const [frec, nivel] of [[932.3, .45], [1174.7, .4], [1396.9, .32]]) {
      for (const onda of ["sawtooth", "sine"] as const) {
        const osc = ctx.createOscillator();
        osc.type = onda;
        osc.frequency.setValueAtTime(frec * .93, t);
        osc.frequency.exponentialRampToValueAtTime(frec, t + .12);
        osc.frequency.setValueAtTime(frec, t + dur);
        osc.frequency.exponentialRampToValueAtTime(frec * .96, t + dur + .22);
        hondo.connect(osc.detune);
        const pico = nivel * (onda === "sine" ? .7 : .12);
        const env = ctx.createGain();
        env.gain.setValueAtTime(.0001, t);
        env.gain.exponentialRampToValueAtTime(pico, t + .08);
        env.gain.setValueAtTime(pico, t + dur);
        env.gain.exponentialRampToValueAtTime(.0001, t + dur + .28);
        osc.connect(env).connect(suave);
        osc.start(t); osc.stop(t + dur + .32);
      }
    }
    const soplo = ctx.createBufferSource();
    soplo.buffer = ruido(ctx);
    soplo.loop = true;
    const banda = ctx.createBiquadFilter();
    banda.type = "bandpass";
    banda.frequency.value = 2300;
    banda.Q.value = .9;
    const env = ctx.createGain();
    env.gain.setValueAtTime(.0001, t);
    env.gain.exponentialRampToValueAtTime(.22, t + .05);
    env.gain.setValueAtTime(.16, t + dur);
    env.gain.exponentialRampToValueAtTime(.0001, t + dur + .35);
    soplo.connect(banda).connect(env).connect(suave);
    soplo.start(t); soplo.stop(t + dur + .4);
  }
}

/** "Chu-chu" del vapor al arrancar: soplidos que se aceleran poco a poco. */
export function chuchuVapor(ctx: AudioContext, soplidos = 9) {
  let t = ctx.currentTime + .02, hueco = .48;
  const salida = ctx.createGain();
  salida.gain.value = .16;
  salida.connect(salidaEfectos(ctx));
  for (let k = 0; k < soplidos; k++) {
    const fuente = ctx.createBufferSource();
    fuente.buffer = ruido(ctx);
    const banda = ctx.createBiquadFilter();
    banda.type = "bandpass";
    banda.frequency.value = k % 2 ? 750 : 950;
    banda.Q.value = .9;
    const env = ctx.createGain();
    const nivel = k % 2 ? .6 : 1;
    env.gain.setValueAtTime(.0001, t);
    env.gain.exponentialRampToValueAtTime(nivel, t + .02);
    env.gain.exponentialRampToValueAtTime(.0001, t + Math.min(.26, hueco * .8));
    fuente.connect(banda).connect(env).connect(salida);
    fuente.start(t, azar(0, .2)); fuente.stop(t + .3);
    t += hueco;
    hueco = Math.max(.2, hueco * .9);
  }
}

/** Siseo de vapor al frenar en el andén. */
export function siseoVapor(ctx: AudioContext) {
  const t = ctx.currentTime + .02;
  const fuente = ctx.createBufferSource();
  fuente.buffer = ruido(ctx);
  fuente.loop = true;
  const agudos = ctx.createBiquadFilter();
  agudos.type = "highpass";
  agudos.frequency.value = 2500;
  const env = ctx.createGain();
  env.gain.setValueAtTime(.0001, t);
  env.gain.exponentialRampToValueAtTime(.025, t + .15);
  env.gain.exponentialRampToValueAtTime(.0001, t + 1.6);
  fuente.connect(agudos).connect(env).connect(salidaEfectos(ctx));
  fuente.start(t); fuente.stop(t + 1.7);
}

// ---- Redoble de tambor de los cascanueces --------------------------------------
/** Redoble breve de caja: golpes rápidos de ruido que crecen y un golpe final con cuerpo. */
export function redobleTambor(ctx: AudioContext) {
  const t0 = ctx.currentTime + .02;
  const salida = ctx.createGain();
  salida.gain.value = .07;
  salida.connect(salidaEfectos(ctx));
  function golpe(t: number, fuerza: number, cuerpo: boolean) {
    const fuente = ctx.createBufferSource();
    fuente.buffer = ruido(ctx);
    const banda = ctx.createBiquadFilter();
    banda.type = "bandpass";
    banda.frequency.value = azar(1700, 2200);
    banda.Q.value = .8;
    const env = ctx.createGain();
    env.gain.setValueAtTime(.0001, t);
    env.gain.exponentialRampToValueAtTime(fuerza, t + .003);
    env.gain.exponentialRampToValueAtTime(.0001, t + (cuerpo ? .22 : .07));
    fuente.connect(banda).connect(env).connect(salida);
    fuente.start(t, azar(0, .3)); fuente.stop(t + .25);
    if (!cuerpo) return;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(110, t + .12);
    const envOsc = ctx.createGain();
    envOsc.gain.setValueAtTime(.0001, t);
    envOsc.gain.exponentialRampToValueAtTime(fuerza * .9, t + .004);
    envOsc.gain.exponentialRampToValueAtTime(.0001, t + .18);
    osc.connect(envOsc).connect(salida);
    osc.start(t); osc.stop(t + .2);
  }
  const golpes = 22;
  for (let k = 0; k < golpes; k++) golpe(t0 + k * .042 + azar(0, .006), .25 + .6 * (k / golpes), false);
  golpe(t0 + golpes * .042 + .06, 1, true);
}

/** Roce del papel, cierre de la solapa y golpe amortiguado del lacre. */
export function plegarPapel(ctx: AudioContext, signal: AbortSignal) {
  const inicio = ctx.currentTime;
  for (const [retardo, duracion, frecuencia, nivel] of [
    [0, .38, 2300, .12], [.39, .41, 1450, .14], [.81, .31, 1900, .13], [1.28, .13, 360, .5],
  ]) {
    const fuente = ctx.createBufferSource();
    fuente.buffer = ruido(ctx);
    const filtro = ctx.createBiquadFilter();
    filtro.type = "bandpass";
    const t = inicio + retardo;
    filtro.frequency.setValueAtTime(frecuencia, t);
    filtro.frequency.exponentialRampToValueAtTime(frecuencia * .48, t + duracion);
    const salida = ctx.createGain();
    salida.gain.setValueAtTime(0, t);
    salida.gain.linearRampToValueAtTime(nivel, t + .012);
    salida.gain.exponentialRampToValueAtTime(.0001, t + duracion);
    fuente.connect(filtro).connect(salida).connect(salidaEfectos(ctx));
    fuente.start(t);
    fuente.stop(t + duracion);
    signal.addEventListener("abort", () => fuente.stop(), { once: true });
  }
}
