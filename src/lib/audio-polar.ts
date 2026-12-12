const pulso = 60 / 96;
const acordes = [[50,57,61,66], [47,54,57,62], [52,55,59,62], [45,52,55,62]];
// Pares de nota MIDI y duración en pulsos. Cero indica un silencio.
const melodia = [
  [[0,.5],[66,1.5],[69,1],[73,1]],
  [[71,1.5],[69,.5],[66,2]],
  [[67,1],[71,1.5],[69,.5],[64,1]],
  [[62,1.5],[64,.5],[67,1],[0,1]],
  [[69,1.5],[66,.5],[73,2]],
  [[74,1],[71,1],[66,1.5],[0,.5]],
  [[64,1],[67,.5],[69,.5],[71,2]],
  [[69,1.5],[67,.5],[62,2]],
];

export function iniciarTeclado(ctx: AudioContext) {
  const filtro = ctx.createBiquadFilter();
  filtro.type = "lowpass";
  filtro.frequency.value = 950;
  filtro.Q.value = .7;
  const maestro = ctx.createGain();
  maestro.gain.value = .08;
  const volumen = ctx.createGain();
  const entrada = ctx.createGain();
  entrada.gain.setValueAtTime(0, ctx.currentTime);
  entrada.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5);
  filtro.connect(maestro).connect(volumen).connect(entrada).connect(ctx.destination);

  function nota(midi: number, inicio: number, pulsos: number, nivel: number, onda: "sine" | "triangle") {
    const voz = ctx.createOscillator();
    const envolvente = ctx.createGain();
    const soltar = inicio + pulsos * pulso;
    voz.type = onda;
    voz.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    envolvente.gain.setValueAtTime(0, inicio);
    envolvente.gain.linearRampToValueAtTime(nivel, inicio + .1);
    envolvente.gain.linearRampToValueAtTime(nivel * .72, soltar);
    envolvente.gain.linearRampToValueAtTime(0, soltar + .8);
    voz.connect(envolvente).connect(filtro);
    voz.start(inicio);
    voz.stop(soltar + .8);
  }

  let compas = 0;
  let siguiente = ctx.currentTime + .04;
  function programar() {
    if (siguiente > ctx.currentTime + .25) return;
    siguiente = Math.max(siguiente, ctx.currentTime + .02);
    for (const midi of acordes[compas % 4]) nota(midi, siguiente, 4, .105, "sine");
    let tiempo = siguiente;
    for (const [midi, pulsos] of melodia[compas]) {
      if (midi) nota(midi, tiempo, pulsos, .22, "triangle");
      tiempo += pulsos * pulso;
    }
    siguiente += 4 * pulso;
    compas = (compas + 1) % melodia.length;
  }
  programar();
  const timer = setInterval(programar, 100);
  return {
    ajustar(nivel: number) { volumen.gain.setTargetAtTime(nivel, ctx.currentTime, .045); },
    detener() { clearInterval(timer); entrada.disconnect(); },
  };
}

export function risaSanta(ctx: AudioContext) {
  const synth=window.speechSynthesis;
  const voz=synth?.getVoices().find(v=>/^es(?:[-_]|$)/i.test(v.lang));
  if(voz){
    const saludo=new SpeechSynthesisUtterance("¡Jo, jo, jo! ¡Feliz Navidad!");
    saludo.voice=voz;
    saludo.lang=voz.lang;
    saludo.pitch=.65;
    saludo.rate=.85;
    saludo.volume=.72;
    synth.cancel();
    synth.speak(saludo);
    return;
  }
  [330,392,494].forEach((hz,i)=>{
    const t=ctx.currentTime+i*.19, osc=ctx.createOscillator(), nivel=ctx.createGain();
    osc.frequency.value=hz;
    nivel.gain.setValueAtTime(.0001,t);
    nivel.gain.exponentialRampToValueAtTime(.028,t+.035);
    nivel.gain.exponentialRampToValueAtTime(.0001,t+.6);
    osc.connect(nivel).connect(ctx.destination);
    osc.start(t); osc.stop(t+.6);
  });
}

// ---- Máquina de escribir ---------------------------------------------------
const ruidos = new WeakMap<BaseAudioContext, AudioBuffer>();
function ruido(ctx: BaseAudioContext) {
  let buffer = ruidos.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * .05), ctx.sampleRate);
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
  paso.connect(salida).connect(ctx.destination);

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
  apagado.connect(salida).connect(ctx.destination);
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
export function destelloMagico(ctx: AudioContext) {
  const t = ctx.currentTime + .01;
  const suave = ctx.createBiquadFilter();
  suave.type = "lowpass";
  suave.frequency.value = 5200;
  const salida = ctx.createGain();
  salida.gain.value = .035;
  suave.connect(salida).connect(ctx.destination);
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

/** Campanada suave de la Torre del Reloj: bronce grave con parciales inarmónicos y cola larga. */
export function campanadaReloj(ctx: AudioContext) {
  const t = ctx.currentTime + .01;
  const suave = ctx.createBiquadFilter();
  suave.type = "lowpass";
  suave.frequency.value = 2400;
  const salida = ctx.createGain();
  salida.gain.value = .05;
  suave.connect(salida).connect(ctx.destination);
  const fundamental = 392;
  [[.5, .5, 3.2], [1, 1, 2.6], [2.01, .35, 1.6], [2.76, .22, 1.1], [5.4, .08, .5]].forEach(([razon, nivel, caida]) => {
    const osc = ctx.createOscillator();
    osc.frequency.value = fundamental * razon;
    const env = ctx.createGain();
    env.gain.setValueAtTime(.0001, t);
    env.gain.exponentialRampToValueAtTime(nivel, t + .015);
    env.gain.exponentialRampToValueAtTime(.0001, t + caida);
    osc.connect(env).connect(suave);
    osc.start(t); osc.stop(t + caida + .05);
  });
}

/** Cascabeles del trineo: varios golpecitos metálicos suaves y desordenados. */
export function cascabeles(ctx: AudioContext) {
  const t0 = ctx.currentTime + .01;
  const suave = ctx.createBiquadFilter();
  suave.type = "lowpass";
  suave.frequency.value = 6000;
  const salida = ctx.createGain();
  salida.gain.value = .03;
  suave.connect(salida).connect(ctx.destination);
  for (let golpe = 0; golpe < 7; golpe++) {
    const t = t0 + golpe * .075 + azar(0, .03);
    const base = azar(2100, 2500);
    for (const [razon, nivel] of [[1, .8], [1.51, .45], [2.37, .25]]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = base * razon;
      const env = ctx.createGain();
      env.gain.setValueAtTime(.0001, t);
      env.gain.exponentialRampToValueAtTime(nivel * azar(.6, 1), t + .004);
      env.gain.exponentialRampToValueAtTime(.0001, t + .16);
      osc.connect(env).connect(suave);
      osc.start(t); osc.stop(t + .2);
    }
  }
}

/** Burbuja breve del chocolate caliente: dos "blups" con el tono subiendo. */
export function burbujaChocolate(ctx: AudioContext) {
  const t0 = ctx.currentTime + .01;
  const salida = ctx.createGain();
  salida.gain.value = .045;
  salida.connect(ctx.destination);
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
