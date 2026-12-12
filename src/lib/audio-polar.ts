// Estribillo de Jingle Bells en do mayor. Cada par indica nota MIDI y pulsos.
const frases = [
  [[64,1],[64,1],[64,2]], [[64,1],[64,1],[64,2]],
  [[64,1],[67,1],[60,1.5],[62,.5]], [[64,4]],
  [[65,1],[65,1],[65,1.5],[65,.5]], [[65,1],[64,1],[64,1],[64,.5],[64,.5]],
  [[64,1],[62,1],[62,1],[64,1]], [[62,2],[67,2]],
  [[64,1],[64,1],[64,2]], [[64,1],[64,1],[64,2]],
  [[64,1],[67,1],[60,1.5],[62,.5]], [[64,4]],
  [[65,1],[65,1],[65,1.5],[65,.5]], [[65,1],[64,1],[64,1],[64,1]],
  [[67,1],[67,1],[65,1],[62,1]], [[60,4]],
];
const acordes = [[48,55,64],[53,57,60],[43,55,59],[50,57,62]];
const armonia = [0,0,0,0,1,0,3,2,0,0,0,0,1,0,2,0];
const frecuencia = (midi: number) => 440 * 2 ** ((midi-69)/12);

export function tocarVillancico(ctx: AudioContext) {
  const salida = ctx.createGain();
  salida.gain.value=.64;
  salida.connect(ctx.destination);
  function nota(hz:number, t:number, duracion:number, volumen:number) {
    const voz=ctx.createOscillator(), nivel=ctx.createGain();
    voz.frequency.value=hz;
    nivel.gain.setValueAtTime(.00001,t);
    nivel.gain.linearRampToValueAtTime(volumen,t+.16);
    nivel.gain.setValueAtTime(volumen*.9,t+duracion*.65);
    nivel.gain.exponentialRampToValueAtTime(.00001,t+duracion);
    voz.connect(nivel).connect(salida);
    voz.start(t); voz.stop(t+duracion);
  }
  let compas=0, siguiente=ctx.currentTime+.05;
  function programar() {
    if(siguiente<ctx.currentTime) siguiente=ctx.currentTime+.04;
    if(siguiente>ctx.currentTime+.25) return;
    let tiempo=siguiente;
    for(const [midi,pulsos] of frases[compas]){
      nota(frecuencia(midi),tiempo,pulsos*.56+.28,.032);
      tiempo+=pulsos*.56;
    }
    acordes[armonia[compas]].forEach((midi,i)=>nota(frecuencia(midi),siguiente+i*.045,2.2,.014));
    siguiente=tiempo;
    compas=(compas+1)%frases.length;
  }
  programar();
  const timer=setInterval(programar,100);
  return ()=>{clearInterval(timer); salida.disconnect();};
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
