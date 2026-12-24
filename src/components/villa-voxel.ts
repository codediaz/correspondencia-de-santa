import * as T from "three";

import { crearRenderVoxel, ajustarRenderVoxel } from "./materiales-voxel";
import { topesFijos } from "@/lib/calidad-render";

export function montarVilla(host: HTMLElement) {
  const render = crearRenderVoxel(true);
  const escena = new T.Scene();
  const camara = new T.OrthographicCamera(-10, 10, 10, -10, .2, 65);
  const cubo = new T.BoxGeometry();
  const materiales = new Map<string, T.MeshLambertMaterial>();
  const piezas = new Map<string, T.Matrix4[]>();
  let base = 0;
  function bloque(x:number,y:number,z:number,w:number,h:number,d:number,color:string) {
    const matriz = new T.Matrix4().makeScale(w,h,d).setPosition(x,y+h/2,z+base);
    if (!piezas.has(color)) piezas.set(color, []);
    piezas.get(color)!.push(matriz);
  }
  const nieve="#f7f0d6", pino="#316758", madera="#a76544", oro="#ffc565", rojo="#be4345";
  function abeto(x:number,z:number,t:number) {
    bloque(x,0,z,.5,t,.5,madera);
    for(let i=0;i<4;i++) {
      const lado=(4-i)*t*.36, y=t*.48+i*t*.36;
      bloque(x,y,z,lado,t*.41,lado,pino);
      bloque(x,y+t*.41,z,lado*.84,.13,lado*.84,nieve);
    }
  }
  function personaje(x:number,z:number,santa:boolean) {
    const ropa=santa?rojo:"#4b9963", piel="#ffca96";
    for(const dx of [-.3,.3]) bloque(x+dx,0,z+.08,.42,.35,.62,"#483438");
    bloque(x,.35,z,1.15,1.15,.8,ropa);
    bloque(x,.65,z+.03,1.18,.17,.85,"#453538");
    bloque(x,1.5,z,.91,.8,.8,piel);
    for(const dx of [-.22,.22]) bloque(x+dx,1.94,z+.41,.12,.12,.09,"#352e37");
    if(santa) bloque(x,1.44,z+.38,.9,.35,.24,nieve);
    else for(const dx of [-.53,.53]) bloque(x+dx,1.85,z,.2,.25,.35,piel);
    bloque(x,2.22,z,1.08,.21,.91,santa?nieve:rojo);
    bloque(x,2.43,z,.82,.38,.75,ropa);
    bloque(x+.18,2.81,z,.46,.27,.47,ropa);
    bloque(x+.45,2.84,z,.26,.24,.26,santa?nieve:oro);
  }
  function edificio(correo:boolean) {
    bloque(0,-1,0,14,.78,11,"#536967");
    bloque(0,-.22,0,14,.22,11,nieve);
    for(let i=0;i<9;i++) bloque(-3.6+i*.9,0,-.7,.88,.2,6.7,i%2?"#c58b5c":"#d59c69");
    for(let i=0;i<8;i++) {
      const c=i%2?"#895943":"#97664a";
      bloque(0,.2+i*.48,-4,8.1,.47,.44,c);
      bloque(-4,.2+i*.48,-1.35,.45,.47,5.5,c);
    }
    bloque(0,4,-4,8.5,.28,.74,nieve);
    bloque(-4,4.004,-1.35,.73,.28,5.8,nieve);
    for(let i=0;i<9;i++) bloque(-3.5+i*.87,3.52+Math.abs(i-4)*.08,-3.67,.19,.25,.18,[oro,rojo,"#82cbaa"][i%3]);
    if(correo) {
      for(let i=0;i<4;i++) for(let j=0;j<3;j++){
        const x=-2.8+i*1.15,y=.65+j*.83;
        bloque(x,y,-3.53,1.1,.77,.55,"#644a37");
        bloque(x,y+.1,-3.19,.78,.34,.15,j%2?nieve:"#d9af73");
      }
      for(const x of [1.7,3.1]) {
        bloque(x,.1,2,.3,1.4,.3,madera);
        bloque(x,1.35,2,1.2,1.1,.9,rojo);
        bloque(x,2.45,2,1.35,.14,1,nieve);
        bloque(x,2.02,2.46,.82,.14,.05,"#4c3436");
      }
      personaje(-.8,1,true);
    } else {
      bloque(.7,1.45,-3.7,3.4,1.7,.36,"#254d58");
      bloque(.7,1.45,-3.47,.13,1.7,.1,oro);
      bloque(.7,2.24,-3.47,3.4,.12,.1,oro);
      for(const x of [-1.8,1.8]) for(const z of [0,1]) bloque(x,.2,z,.26,1.2,.25,madera);
      bloque(0,1.4,.5,4.4,.3,1.8,"#dca066");
      bloque(.4,1.7,.6,1.25,.08,.8,nieve);
      bloque(-1.3,1.7,.45,.26,.65,.26,rojo);
      bloque(-1.3,2.35,.45,.17,.29,.17,oro);
      personaje(-2.9,1.8,false);
      bloque(4.7,0,3,1.2,1.2,1.1,nieve);
      bloque(4.7,1.2,3,.88,.84,.82,nieve);
      bloque(4.7,1.52,3.48,.17,.15,.34,"#f58d49");
      bloque(4.7,2.04,3,1.05,.13,.99,"#393b43");
      bloque(4.7,2.17,3,.7,.45,.65,"#393b43");
    }
    abeto(5,-3,2.8); abeto(-5.6,2,1.85);
    for(let i=0;i<3;i++){
      bloque(2.4+i*.63,.1,-1,.6,.52,.62,[rojo,pino,oro][i]);
      bloque(2.4+i*.63,.1,-1,.13,.55,.65,nieve);
    }
  }
  edificio(false);
  base=20; edificio(true);
  for(let i=0;i<10;i++){base=5.5+i;bloque(0,-.4,0,2.1,.24,.85,"#a37556");if(i%3===0)abeto(i%2?3:-3,0,1.3);}
  for(const [color, matrices] of piezas) {
    const material=new T.MeshLambertMaterial({color});materiales.set(color,material);
    const mesh=new T.InstancedMesh(cubo,material,matrices.length);
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));escena.add(mesh);
  }
  escena.add(new T.HemisphereLight(0xfff1da,0xa0baca,1.9));
  const luz=new T.DirectionalLight(0xffdeae,2);luz.position.set(-8,16,9);escena.add(luz);
  host.append(render.domElement);
  const destino = document.getElementById("buzon")!;
  const inicio = document.getElementById("escribir")!;
  const preferencia=matchMedia("(prefers-reduced-motion: reduce)");
  let pendiente=0;
  function dibujar(){
    pendiente=0;
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const a=inicio.getBoundingClientRect().top,b=destino.getBoundingClientRect().top;
    const progreso=T.MathUtils.clamp((innerHeight*.48-a)/(b-a),0,1);
    const t=preferencia.matches?Number(progreso>.6):T.MathUtils.smoothstep(progreso,.25,.87);
    const rumbo=.64+.24*Math.sin(t*Math.PI);
    const z=t*20;
    camara.position.set(Math.sin(rumbo)*23,18+3*Math.sin(Math.PI*t),z+Math.cos(rumbo)*23);
    camara.lookAt(0,1.2,z);
    const altura=Math.max(7.4,9*h/w);
    camara.left=-altura*w/h;camara.right=-camara.left;camara.top=altura;camara.bottom=-altura;
    camara.updateProjectionMatrix();render.render(escena,camara);
  }
  function programar(){if(!pendiente)pendiente=requestAnimationFrame(dibujar);}
  function ajustar(){ajustarRenderVoxel(render, host, undefined, topesFijos);programar();}
  const observer=new ResizeObserver(ajustar);observer.observe(host);ajustar();
  window.addEventListener("scroll",programar,{passive:true});preferencia.addEventListener("change",programar);
  return ()=>{observer.disconnect();window.removeEventListener("scroll",programar);preferencia.removeEventListener("change",programar);cancelAnimationFrame(pendiente);escena.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();});cubo.dispose();materiales.forEach(m=>m.dispose());render.dispose();render.domElement.remove();};
}
