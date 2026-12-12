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
