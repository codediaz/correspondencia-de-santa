"use client";

import { IconoBuzon } from "@/components/icono-buzon";
import { mencionaBlacky } from "@/lib/mencion-blacky";
import { useCartas } from "@/lib/use-cartas";
import { recibirCartas, textoNovedades, type Novedades } from "@/lib/novedades";
import { paraGlobo } from "@/lib/coleccion-cartas";
import { movilHorizontal, pantallaMovil } from "@/lib/pantalla";
import { useLanguage } from "@/components/language";
import dynamic from "next/dynamic";
import { paises, coordenadas, normalizar, type Luz } from "@/lib/origen";
import { useCallback, useMemo, useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { useAvisoDespejado } from "@/components/aviso-cookies";
import { TallerPolar, type TallerPolarHandle } from "@/components/taller-polar";
import { Select, SelectItem } from "@/components/base/select/select";
import { Bandera } from "@/components/bandera";
import { RiLoader4Line, RiMapPin2Fill, RiQuestionMark, RiVolumeDownLine, RiVolumeMuteLine, RiVolumeUpLine } from "@remixicon/react";
import { Input } from "@/components/base/input/input";
import { MedallaSanta } from "@/components/retratos-polares";
import { SelloPostal } from "@/components/sello-postal";
import { EstampillaPostal } from "@/components/estampilla-postal";
import { cx } from "@/utils/cx";
import { FichaCarta } from "@/components/ficha-carta";
import { prepararVoz, type EstadoVoz, type CacheVoz } from "@/lib/voz-postal";
import { pulirCarta, pulirNombre } from "@/lib/redaccion";
import { conPlazo } from "@/lib/plazo";
import { responderSinIA } from "@/lib/respaldo";
import { sellosNavidenos, type Sello, type CartaRecord } from "@/lib/santa";

import { ajustarEfectos, fundirMaestro, burbujaChocolate, campanadaReloj, repiqueMedianoche, campanillaRetorno, cascabeles, firmaMensajero, rocePergamino, trazoPluma, plegarPapel, golpeTecla, iniciarFogata, iniciarMusica, pasoMadera, pasoNieve, silbatoVapor, chuchuVapor, siseoVapor, redobleTambor, destelloMagico, type Repique } from "@/lib/audio-polar";

import { CartelTorre, CuentaRegresiva, type EstadoTorre } from "@/components/cuenta-regresiva";
import { prepararTelon, TelonNavidad, type FaseTelon } from "@/components/telon-navidad";
import { ahoraLocal, duracionDePrueba, franjaLocal, msHastaNavidad, recienPasadaMedianoche, relojRetenido } from "@/lib/hora-polar";
import { Autocompletar } from "@/components/autocompletar";
const GloboOrigen = dynamic(() => import("@/components/globo-origen"), { ssr: false });
const cargarNavidad = () => import("@/components/navidad");
const Navidad = dynamic(cargarNavidad,{ssr:false});
function esDia25(){
  const hoy = ahoraLocal();
  return hoy.getMonth()===11 && hoy.getDate()===25;
}
/** Las campanadas empiezan antes de las 00:00 para que la duodécima caiga justo a medianoche. */
const CUENTA_ATRAS_MS = 12000;
/** Si la medianoche quedó aplazada, repique corto de cinco campanadas. */
const REPIQUE_APLAZADO_MS = 4000;
/** Desde la última campanada: iris cerrado, fin del vuelo del trineo y espera máxima a la nueva escena. */
const CIERRE_MS = 1450, TRINEO_MS = 4700, SEGURIDAD_MS = 2000, APERTURA_MS = 1650, FUNDIDO_MS = 600;
/** Tiempo que el trineo se queda volando antes de descubrir la pantalla de Navidad. */
const TRINEO_SEGUNDOS = 20;
/** Vuelo corto para quien abre la página recién pasada la medianoche. */
const TRINEO_TARDIO_SEGUNDOS = 20;
/** Lo máximo que se espera a que el trineo esté pintado antes de empezar ese vuelo. */
const ESPERA_TRINEO_MS = 8000;
/** En esta sesión ya pasó el trineo: al recargar se va directo a la escena de Navidad. */
const CLAVE_TRINEO = "trineo-visto";
const trineoVisto = () => { try { return sessionStorage.getItem(CLAVE_TRINEO) === "1"; } catch { return false; } };
const anotarTrineo = () => { try { sessionStorage.setItem(CLAVE_TRINEO, "1"); } catch {} };
/** Santa lee la carta en su sillón antes de que suenen las campanas aplazadas. */
const LECTURA_SANTA_MS = 3200;
const pruebaNavidad = () => new URLSearchParams(location.search).get("navidad")==="1";
function esNavidad(){
  return esDia25() || pruebaNavidad();
}

const MAX_CARTA_LENGTH = 500;
/** Espera máxima al servidor: cubre un arranque en frío y el plazo de Gemini (7 s) para no perder el guardado. */
const PLAZO_ENVIO_MS = 15000;
const paraBuscar = (texto: string) => texto.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase();
/** Máximo de caracteres por campo (el servidor aplica los mismos límites). */
const LIMITES = { nombre: 40, ciudad: 30, carta: MAX_CARTA_LENGTH } as const;
type Campo = keyof typeof LIMITES;
const MENSAJES_CHOCOLATE = [
  "¡Chocolate calentito con malvaviscos! ☕",
  "Los elfos dicen: una taza más y a envolver regalos 🎁",
  "Receta secreta de Mamá Noel: canela y una pizca de magia ✨",
  "¡Cuidado, quema! Sopla despacito como el viento del norte ❄️",
];
const TECLAS_DECORATIVAS = ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"];
const TECLAS_MUDAS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "Tab", "Escape", "Dead", "Unidentified"]);

const SUGERENCIAS_RAPIDAS = [
  {
    etiqueta: "Salud y familia",
    texto: "Querido Santa: este año solo te pido salud para toda mi familia y muchos momentos juntos alrededor de la mesa. ¡Gracias por cuidar de nosotros!",
  },
  {
    etiqueta: "Un deseo especial",
    texto: "Querido Santa: me esforcé mucho este año y me encantaría recibir un libro de aventuras para leerlo en las noches de invierno. ¡Prometo dejarte leche y galletas!",
  },
  {
    etiqueta: "Agradecimiento",
    texto: "Querido Santa: quiero darte las gracias a ti, a Rodolfo y a todos los elfos del taller por trabajar tanto para que cada Navidad sea mágica.",
  },
  {
    etiqueta: "Alegría para todos",
    texto: "Querido Santa: esta Navidad deseo que ningún niño se quede sin sonrisa y que haya alegría, abrazos y paz en todas las casas del mundo.",
  },
];

/** Silencio elegido por el visitante. Dura lo que la pestaña: en la siguiente visita vuelve a sonar. */
const CLAVE_SILENCIO = "sonido-silenciado";
/** Los altavoces de los teléfonos son pequeños: con el nivel de escritorio apenas se oiría la música. */
const VOLUMEN_INICIAL = 20, VOLUMEN_MOVIL = 50;
/** El iPhone con el interruptor en silencio calla el audio web. Solo si se pide sonido con el botón, se trata como un reproductor. */
function sonarEnSilencio() {
  if ("audioSession" in navigator) (navigator.audioSession as { type: string }).type = "playback";
}
// Paso de la guía que enseña el globo.
const PASO_VIAJE = 1;
// Pasos de la guía. `resalta` ilumina un botón del HUD.
// El índice también mueve la cámara 3D (0 escritorio, 1 mensajero, 2 Santa, 3 Torre del Reloj, 4 giro de cámara).
const pasos: { titulo: string; texto: string; resalta?: "recientes" | "sonido" | "guia" }[] = [
  { titulo: "Tu escritorio", texto: "Aquí escribes tu carta a Santa: eliges quién la llevará y cuentas tu deseo. ¿Sin ideas? Pulsa «✨ Generar mensaje»." },
  { titulo: "El viaje de tu carta", texto: "Elige tu país y tu ciudad para ver la ruta al Polo Norte. También puedes pulsar «Usar mi ubicación» y dar permiso al navegador para completar esos datos." },
  { titulo: "Sella y envía", texto: "Sella tu carta y sigue al mensajero hasta Santa. Abre la postal para leer su respuesta, escucharla con la bocina o guardarla como imagen o PDF. Puedes enviar hasta 3 cartas cada 5 minutos." },
  { titulo: "Explora la aldea", texto: "La aldea está llena de sorpresas: la torre, el tren, los vecinos… Cuando termines la guía, toca lo que te llame la atención y descubre cómo reacciona cada uno. ¿Las encontrarás todas?" },
  { titulo: "Mueve la cámara", texto: "Arrastra con el ratón o el dedo para girar la vista y usa la rueda (o pellizca) para acercarte. Al soltar, vuelve sola al encuadre." },
  { titulo: "Cartas recientes", texto: "El número rojo del buzón te avisa de las cartas nuevas que aún no has visto. Toca el icono del buzón para leerlas o filtrar por idioma.", resalta: "recientes" },
  { titulo: "Música y guía", texto: "Activa o silencia la música navideña y ajusta su volumen. Puedes volver a abrir esta guía cuando quieras con el botón «?».", resalta: "sonido" },
];
const rincones = [
  ["Escritorio", "Aquí empieza tu carta."], ["Mensajero", "¡Listo para salir!"],
  ["Árbol", "Una luz por cada deseo."], ["Santa", "¡Jo, jo, jo! Te escucho."],
  ["Chimenea", "El fuego sigue encendido."], ["Regalos", "¿Qué habrá dentro?"],
];

/** Idioma en que se envió la carta; las antiguas no lo guardaban y eran en español. */
const idiomaDe = (carta: CartaRecord) => carta.locale ?? "es";



type TabActiva = "postal" | "recientes";
const CLAVE_BLOQUEO = "correo-bloqueo-v1";
/** Reloj leído solo desde manejadores de eventos y efectos (nunca durante el render). */
const relojEnvio = () => performance.now();
const marcaDeTiempo = () => Date.now();



export default function Home() {
  const { locale, switchLanguage, t } = useLanguage();
  const [vista,setVista] = useState("inicio");
  const [paso, setPaso] = useState(-1);
  const [sonido,setSonido] = useState(true);
  const [volumen,setVolumen] = useState(VOLUMEN_INICIAL);
  const musica = useRef<ReturnType<typeof iniciarMusica> | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const pausaAudio = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // El contexto vigente, para que música y volumen se apliquen en cuanto existe.
  const [motor,setMotor] = useState<AudioContext>();
  const [corriendo,setCorriendo] = useState(false);
  /** Lo que de verdad se oye: el navegador puede retener el audio aunque `sonido` esté activado. */
  const suena = sonido && corriendo;
  const deseado = useRef(true);
  const activar = useCallback((on:boolean) => {
    deseado.current = on;
    setSonido(on);
    clearTimeout(pausaAudio.current);
    if (on && !audio.current && typeof AudioContext !== "undefined") {
      const nuevo = audio.current = new AudioContext();
      nuevo.addEventListener("statechange", () => {
        if (audio.current !== nuevo) return;
        setCorriendo(nuevo.state === "running");
        // La subida empieza cuando el navegador da paso, no antes.
        if (nuevo.state === "running" && deseado.current) fundirMaestro(nuevo, true);
      });
      musica.current = iniciarMusica(nuevo, franjaLocal());
      setMotor(nuevo);
    }
    const ctx = audio.current;
    if (!ctx) return;
    if (on) {
      if (ctx.state === "running") fundirMaestro(ctx, true);
      else void ctx.resume().catch(() => {});
    } else {
      window.speechSynthesis?.cancel();
      fundirMaestro(ctx, false);
      pausaAudio.current = setTimeout(() => { void ctx.suspend(); }, 250);
    }
  }, []);
  // Sonido activado de entrada, salvo que en esta sesión se haya elegido silencio.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      let silencio = false;
      try { silencio = sessionStorage.getItem(CLAVE_SILENCIO) === "1"; } catch {}
      if (matchMedia("(pointer: coarse)").matches) setVolumen(VOLUMEN_MOVIL);
      activar(!silencio);
    });
    return () => cancelAnimationFrame(frame);
  }, [activar]);
  function alternarSonido() {
    if (suena) detenerVoz();
    else sonarEnSilencio();
    activar(!suena);
    try {
      if (suena) sessionStorage.setItem(CLAVE_SILENCIO, "1");
      else sessionStorage.removeItem(CLAVE_SILENCIO);
    } catch {}
  }
  const [navidad,setNavidad]=useState(false);
  const [torre,setTorre]=useState<EstadoTorre>("");
  const [nueva,setNueva]=useState<Luz>();
  const [telon,setTelon]=useState<FaseTelon>("");
  const [nocheLista,setNocheLista]=useState(false);
  /** Vuelo largo del trineo (`?medianoche=1&duracion=8` lo acorta para probar): ms desde que empieza a cerrarse el telón hasta que se abre. */
  const [fotoMs,setFotoMs]=useState<number>();
  // La medianoche nunca interrumpe a quien escribe o lee: queda aplazada hasta que vuelva a la aldea.
  const ocupado=useRef(false);
  const aplazada=useRef(false);
  const revisarMedianoche=useRef<(()=>void)|null>(null);
  const celebrando=useRef(false);
  const inicioTelon=useRef(0);
  useEffect(()=>{
    let timer=0, vispera=false, recienAbierta=true, desmontado=false;
    let actos:number[]=[];
    /** Cierra el telón y, con la aldea ya cubierta, la desmonta y prepara la escena de Navidad. */
    const despegar=()=>{
      anotarTrineo();
      inicioTelon.current=performance.now();
      setTelon("cierra");
      actos.push(window.setTimeout(()=>{
        window.dispatchEvent(new CustomEvent("sonido-aldea",{detail:"trineo-despega"}));
        celebrando.current=false;
        setTorre("");
        actualizar();
      },CIERRE_MS));
    };
    /** Quien llega recién pasada la medianoche no oye las campanadas, pero sí ve pasar el trineo. */
    const recibirTarde=()=>{
      celebrando.current=true;
      void cargarNavidad();
      setFotoMs(CIERRE_MS+TRINEO_TARDIO_SEGUNDOS*1000);
      // El vuelo empieza con el trineo ya pintado, para que en un móvil lento no se pierda parte.
      let listo=false;
      const empezar=()=>{
        if(listo || desmontado) return;
        listo=true;
        // Si entretanto se puso a escribir o a leer, la celebración espera a que vuelva a la aldea.
        if(ocupado.current){ celebrando.current=false; aplazada.current=true; return; }
        despegar();
      };
      actos.push(window.setTimeout(empezar,ESPERA_TRINEO_MS));
      prepararTelon(true).then(empezar,empezar);
    };
    /** `falta`: milisegundos hasta la última campanada, que da paso al telón. */
    const celebrar=(falta:number)=>{
      celebrando.current=true;
      // Esta medianoche ya está atendida: no debe detectarse otra vez al cambiar de escena.
      vispera=false;
      void cargarNavidad();
      const duracion=duracionDePrueba(window.location.search) ?? TRINEO_SEGUNDOS;
      const foto=CIERRE_MS+duracion*1000;
      setFotoMs(foto);
      if(!matchMedia("(prefers-reduced-motion: reduce)").matches) void prepararTelon(true).catch(()=>{});
      setTorre("fiesta");
      const repique:Repique={espera:falta%1000/1000,golpes:Math.floor(falta/1000)+1};
      window.dispatchEvent(new CustomEvent("medianoche-aldea",{detail:repique}));
      actos=[window.setTimeout(()=>{
        if(matchMedia("(prefers-reduced-motion: reduce)").matches){setTelon("cruza");return;}
        despegar();
      },falta)];
    };
    const actualizar=()=>{
      if(celebrando.current || relojRetenido()) return;
      const es25=esDia25(), visible=document.visibilityState==="visible", alAbrir=recienAbierta;
      recienAbierta=false;
      if(alAbrir && visible && recienPasadaMedianoche(ahoraLocal()) && !pruebaNavidad() && !trineoVisto()
        && !matchMedia("(prefers-reduced-motion: reduce)").matches){ recibirTarde(); return; }
      if(es25 && vispera && !pruebaNavidad() && (visible || ocupado.current)) aplazada.current=true;
      vispera=!es25;
      if(!es25) aplazada.current=false;
      if(aplazada.current){
        if(!ocupado.current && visible){ aplazada.current=false; celebrar(REPIQUE_APLAZADO_MS); }
        return;
      }
      const falta=msHastaNavidad(ahoraLocal());
      if(!es25 && falta<CUENTA_ATRAS_MS && !ocupado.current && visible && !pruebaNavidad()){ celebrar(falta); return; }
      const hoy=esNavidad();
      setNavidad(hoy);
    };
    revisarMedianoche.current=actualizar;
    const frame=requestAnimationFrame(actualizar);
    const latir=()=>{actualizar();timer=window.setTimeout(latir,1005-ahoraLocal().getMilliseconds());};
    timer=window.setTimeout(latir,1000);
    window.addEventListener("popstate", actualizar);
    return ()=>{
      desmontado=true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      actos.forEach(clearTimeout);
      revisarMedianoche.current=null;
      window.removeEventListener("popstate", actualizar);
    };
  },[]);
  // La nueva escena solo se descubre cuando ya está dibujada, o al agotar el margen de seguridad.
  useEffect(()=>{
    if(!telon || (telon==="cierra" && !navidad)) return;
    const resto=(fotoMs ?? TRINEO_MS)-(performance.now()-inicioTelon.current);
    const [siguiente,demora]:[FaseTelon,number]=
      telon==="cierra" ? ["abre",Math.max(0,nocheLista?resto:Math.max(resto,SEGURIDAD_MS))]
      : telon==="cruza" ? ["funde",nocheLista?0:SEGURIDAD_MS]
      : ["",telon==="abre"?APERTURA_MS:FUNDIDO_MS+50];
    const espera=window.setTimeout(()=>{
      // Terminado el fundido, la aldea deja de hacer falta.
      if(telon==="funde"){celebrando.current=false;setTorre("");setNavidad(true);}
      setTelon(siguiente);
    },demora);
    return ()=>clearTimeout(espera);
  },[telon,navidad,nocheLista,fotoMs]);
  // Primera visita: la guía se abre sola cuando el aviso de cookies deja libre la pantalla.
  // Si para entonces ya se está haciendo otra cosa, no interrumpe y queda para la próxima visita.
  const cookiesDespejadas = useAvisoDespejado();
  const abrirGuiaInicial = useEffectEvent(() => {
    if (vista !== "inicio" || paso >= 0 || torre || telon || navidad) return;
    try {
      if (!esNavidad() && !relojRetenido() && !localStorage.getItem("guia-polar-v2")) setPaso(0);
    } catch {}
  });
  useEffect(() => {
    if (!cookiesDespejadas) return;
    const frame = requestAnimationFrame(() => abrirGuiaInicial());
    return () => cancelAnimationFrame(frame);
  }, [cookiesDespejadas]);
  // Abierta sola o con el botón «?», ya no vuelve a salir por su cuenta.
  const guiaAbierta = paso >= 0;
  useEffect(() => {
    if (guiaAbierta) try { localStorage.setItem("guia-polar-v2","1"); } catch {}
  }, [guiaAbierta]);
  // Los navegadores no dejan sonar audio sin un gesto: mientras siga retenido, cada toque, clic o tecla lo reintenta.
  useEffect(() => {
    if (!sonido || corriendo || !motor) return;
    const desbloquear = (e: Event) => {
      // El botón de sonido decide por su cuenta: si se desbloqueara aquí, su clic lo silenciaría.
      if (e.target instanceof Element && e.target.closest("[data-alternar-sonido]")) return;
      if (motor.state !== "closed") void motor.resume().catch(() => {});
    };
    const gestos = ["pointerdown", "pointerup", "touchend", "click", "keydown"];
    gestos.forEach(gesto => window.addEventListener(gesto, desbloquear, { capture: true }));
    return () => gestos.forEach(gesto => window.removeEventListener(gesto, desbloquear, { capture: true }));
  }, [sonido, corriendo, motor]);
  function toque() {
    efecto(ctx => golpeTecla(ctx, .7));
  }
  // Efectos de máquina de escribir: solo suenan si el sonido global está encendido.
  function efecto(sonar: (ctx: AudioContext) => void) {
    const ctx = audio.current;
    if (!sonido || !ctx) return;
    if (ctx.state === "running") sonar(ctx);
    // El gesto que enciende el sonido también debe oírse: el contexto tarda un instante en arrancar.
    else if (navigator.userActivation?.isActive) void ctx.resume().then(() => sonar(ctx));
  }
  function teclear(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: EventTarget | null }) {
    if (e.ctrlKey || e.metaKey || e.altKey || TECLAS_MUDAS.has(e.key)) return;
    if (e.key === "Enter" && e.target instanceof HTMLTextAreaElement) {
      efecto(ctx => { golpeTecla(ctx); campanillaRetorno(ctx); });
      return;
    }
    efecto(ctx => golpeTecla(ctx));
    pulsarTeclaDecorativa(e.key);
  }
  function cambiarMensajero(direccion: 1 | -1) {
    const opciones: readonly Sello[] = sellosNavidenos;
    const actual = Math.max(0, opciones.indexOf(sello));
    const elegido = opciones[(actual + direccion + opciones.length) % opciones.length];
    setSello(elegido);
    efecto(ctx => firmaMensajero(ctx, elegido));
  }
  // La Torre del Reloj de la escena 3D avisa con un evento al tocarla.
  const efectoRef = useRef(efecto);
  useEffect(() => { efectoRef.current = efecto; });
  useEffect(() => {
    if (vista === "mesa") efectoRef.current(rocePergamino);
  }, [vista]);
  // El ambiente sonoro sigue la hora del visitante, igual que el cielo de la aldea.
  useEffect(() => {
    if (!sonido) return;
    const ambientar = () => musica.current?.ambientar(franjaLocal());
    ambientar();
    const reloj = setInterval(ambientar, 15000);
    return () => clearInterval(reloj);
  }, [sonido]);
  const [burbuja, setBurbuja] = useState<{ x: number; y: number; texto: string; id: number } | null>(null);
  useEffect(() => {
    let siguiente = 0;
    const alTocar = (e: Event) => {
      const { tipo, x, y } = (e as CustomEvent<{ tipo: string; x: number; y: number }>).detail;
      if (tipo === "reloj") efectoRef.current(ctx => campanadaReloj(ctx));
      else if (tipo === "trineo") efectoRef.current(ctx => cascabeles(ctx));
      else if (tipo === "tren") efectoRef.current(ctx => silbatoVapor(ctx));
      else if (tipo === "cascanueces") efectoRef.current(ctx => redobleTambor(ctx));
      else if (tipo === "oso") efectoRef.current(ctx => { destelloMagico(ctx); pasoNieve(ctx); });
      else if (tipo === "chocolate") {
        efectoRef.current(ctx => burbujaChocolate(ctx));
        setBurbuja({ x, y, texto: MENSAJES_CHOCOLATE[siguiente++ % MENSAJES_CHOCOLATE.length], id: Date.now() });
      }
    };
    window.addEventListener("toque-aldea", alTocar);
    return () => window.removeEventListener("toque-aldea", alTocar);
  }, []);
  // Torre del Reloj: el cartel aparece al pasar el cursor y la cámara se acerca al tocarla.
  useEffect(() => {
    const alInteractuar = (e: Event) => {
      const gesto = (e as CustomEvent<"entra" | "sale" | "toca" | "fuera">).detail;
      setTorre(actual => {
        if (actual === "fiesta") return actual;
        if (gesto === "toca") return "foco";
        if (gesto === "fuera") return "";
        if (actual === "foco") return actual;
        return gesto === "entra" ? "hover" : "";
      });
    };
    const alEscapar = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      setPaso(-1);
      setTorre(actual => actual === "foco" ? "" : actual);
    };
    const alRepicar = (e: Event) => efectoRef.current(ctx => repiqueMedianoche(ctx, (e as CustomEvent<Repique>).detail));
    window.addEventListener("torre-aldea", alInteractuar);
    window.addEventListener("keydown", alEscapar);
    window.addEventListener("medianoche-aldea", alRepicar);
    return () => {
      window.removeEventListener("torre-aldea", alInteractuar);
      window.removeEventListener("keydown", alEscapar);
      window.removeEventListener("medianoche-aldea", alRepicar);
    };
  }, []);
  // Sonidos que dispara la escena 3D: pasos (nieve o madera) y la fogata mientras Santa está sentado.
  const [fogata, setFogata] = useState(false);
  useEffect(() => {
    const alSonar = (e: Event) => {
      const tipo = (e as CustomEvent<string>).detail;
      if (tipo === "paso-nieve") efectoRef.current(ctx => pasoNieve(ctx));
      else if (tipo === "cascabel-mensajero") efectoRef.current(ctx => cascabeles(ctx, 2, .6));
      else if (tipo === "paso-madera") efectoRef.current(ctx => pasoMadera(ctx));
      else if (tipo === "trineo-despega") efectoRef.current(ctx => { destelloMagico(ctx); cascabeles(ctx, 12); });
      else if (tipo === "tren-llega") efectoRef.current(ctx => { silbatoVapor(ctx, [[0, .9]]); siseoVapor(ctx); });
      else if (tipo === "tren-sale") efectoRef.current(ctx => { silbatoVapor(ctx); chuchuVapor(ctx); });
      else if (tipo === "fogata-on" || tipo === "fogata-off") setFogata(tipo === "fogata-on");
    };
    window.addEventListener("sonido-aldea", alSonar);
    return () => window.removeEventListener("sonido-aldea", alSonar);
  }, []);
  useEffect(() => {
    const ctx = audio.current;
    if (!fogata || !sonido || !ctx) return;
    const fuego = iniciarFogata(ctx);
    return () => fuego.detener();
  }, [fogata, sonido, motor]);
  useEffect(() => {
    if (!burbuja) return;
    const t = setTimeout(() => setBurbuja(null), 3400);
    return () => clearTimeout(t);
  }, [burbuja]);

  // Exporta el pergamino de la postal como PNG (sin los botones de acción).
  const postalRef = useRef<HTMLDivElement>(null);
  const [guardandoImagen, setGuardandoImagen] = useState(false);
  const [horizontal, setHorizontal] = useState(false);
  useEffect(() => {
    const pantalla = window.matchMedia(movilHorizontal);
    const actualizar = () => setHorizontal(pantalla.matches);
    actualizar();
    pantalla.addEventListener("change", actualizar);
    return () => pantalla.removeEventListener("change", actualizar);
  }, []);
  const [originalVisible, setOriginalVisible] = useState(false);
  const [errorImagen, setErrorImagen] = useState(false);
  async function guardarImagen() {
    const nodo = postalRef.current;
    if (!nodo || !postalActual || guardandoImagen) return;
    setGuardandoImagen(true);
    setErrorImagen(false);
    nodo.classList.add("capturando");
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(nodo, {
        pixelRatio: 2,
        cacheBust: true,
        filter: (n) => !(n instanceof Element && n.classList.contains("no-print")),
      });
      const enlace = document.createElement("a");
      const nombreArchivo = postalActual.nombre.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "postal";
      enlace.href = url;
      enlace.download = `${locale === "es" ? "postal-de-santa" : "santas-postcard"}-${nombreArchivo}.png`;
      enlace.click();
    } catch {
      setErrorImagen(true);
    } finally {
      nodo.classList.remove("capturando");
      setGuardandoImagen(false);
    }
  }
  function pulsarTeclaDecorativa(tecla: string) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const teclas = document.querySelectorAll<HTMLElement>(".teclas-vintage span");
    teclas[tecla.charCodeAt(0) % teclas.length]?.animate(
      [{ transform: "translateY(3px)", boxShadow: "0 0 0 1px #5d6066,0 0 0 #0b0909" }, { transform: "none" }],
      { duration: 140, easing: "ease-out" },
    );
  }
  const nocheVisible = navidad && vista === "inicio";
  useEffect(() => {
    if (sonido) musica.current?.escena(nocheVisible);
  }, [nocheVisible, sonido, motor]);
  // Un solo control para todo: la música sigue el porcentaje y los efectos se escalan en la misma proporción
  // (con el 80 % original, efectos y música quedaban equilibrados; se conserva esa relación).
  const nivelEfectos = Math.min(1.25, volumen / 80);
  useEffect(() => {
    musica.current?.ajustar(volumen / 100);
    if (audio.current) ajustarEfectos(audio.current, nivelEfectos);
  }, [volumen, sonido, motor, nivelEfectos]);
  const [lectura,setLectura] = useState(0);
  // El servidor indica si la lectura en voz alta está habilitada (SANTA_VOICE).
  const { cartas: cartasRecientes, vozActiva, pendiente: cargandoRecientes, fallo, cargar: cargarCartasRecientes } = useCartas(vista === "buzon" || vista === "sentando");
  // El lector usa la respuesta del buzón sin añadirla a la API del mapa.
  const luces = useMemo(() => cartasRecientes.map(c => ({ ...paraGlobo(c), respuesta: c.respuesta })), [cartasRecientes]);
  const cacheVoz = useRef<CacheVoz>(new Map());
  const [estadoVoz, setEstadoVoz] = useState<EstadoVoz>("lista");
  const avisoVoz = estadoVoz === "sinVoz"
    ? t("Falta una voz instalada para el idioma de esta postal. Revisa las voces de tu dispositivo.")
    : estadoVoz === "error" ? t("No se pudo iniciar la lectura. Pulsa la bocina para reintentar.") : "";
  const etiquetaVoz = t(estadoVoz === "leyendo" ? "Detener lectura" : estadoVoz === "cargando" ? "Preparando voz" : "Volver a escuchar");
  const voz = useRef<ReturnType<typeof prepararVoz> | null>(null);
  const alSellar = useRef<(() => void) | null>(null);
  const envio = useRef<AbortController | null>(null);
  function liberarVoz() {
    voz.current?.detener();
    voz.current = null;
  }
  function detenerVoz() {
    liberarVoz();
    setEstadoVoz("lista");
  }
  useEffect(() => {
    if (vista === "inicio" || vista === "mesa") liberarVoz();
  }, [vista]);
  useEffect(()=>{
    function mostrarLista() {
      setVista(actual => actual === "sentando" ? "buzon" : actual);
    }
    window.addEventListener("santa-en-sillon",mostrarLista);
    return ()=>{window.removeEventListener("santa-en-sillon",mostrarLista);envio.current?.abort();envio.current = null;liberarVoz();};
  },[]);
  function leer() {
    setLectura(n=>n+1);
  }
  useEffect(() => () => { clearTimeout(pausaAudio.current); musica.current?.detener(); musica.current = null; void audio.current?.close(); audio.current = null; }, []);
  const [abierta, setAbierta] = useState(false);
  const [abriendo, setAbriendo] = useState(false);
  // El sobre entra deslizándose antes de abrirse (al elegir "Ver postal" en Cartas recientes).
  const [llegando, setLlegando] = useState(false);
  const [etapa,setEtapa]=useState(1);
  useEffect(()=>{
    if(vista!=="mesa") return;
    const panel=document.getElementById("escribir");
    panel?.scrollTo(0,0);
    panel?.querySelector("form")?.scrollTo(0,0);
    if(etapa>1 && !window.matchMedia(pantallaMovil).matches) panel?.querySelector<HTMLElement>(etapa===2?"[name=pais]":"textarea")?.focus({preventScroll:true});
  },[etapa,vista]);
  const [buscaPais,setBuscaPais]=useState("");
  const [codigo,setCodigo]=useState("");
  const opciones=useMemo(()=>{
    const nombres=new Intl.DisplayNames(locale,{type:"region"});
    return Object.keys(paises).map(id=>({id,nombre:nombres.of(id)!}))
      .sort((a,b)=>a.nombre.localeCompare(b.nombre,locale));
  },[locale]);
  const origen=opciones.find(p=>p.id===codigo);
  const [nombre, setNombre] = useState("");
  // Mensajero elegido en el paso 1: aparece en la escena 3D y entrega la carta.
  const [sello, setSello] = useState<Sello>(sellosNavidenos[0]);
  const [ciudad, setCiudad] = useState("");
  const ciudades = useMemo(() => codigo ? Object.keys(paises[codigo][2]).map(nombre => ({ id: nombre, nombre })) : [], [codigo]);
  const [carta, setCarta] = useState("");
  const [sugerenciaActiva, setSugerenciaActiva] = useState<string | null>(null);
  const [errores, setErrores] = useState<Partial<Record<"nombre" | "ciudad" | "carta", string>>>({});
  const limpiarError = (campo: Campo) =>
    setErrores(prev => (prev[campo] ? { ...prev, [campo]: undefined } : prev));
  // Si se intenta escribir o pegar más del límite, se recorta y se avisa en la línea del campo durante unos segundos.
  const temporizadoresLimite = useRef<Partial<Record<Campo, number>>>({});
  function escribirCampo(campo: Campo, valor: string, guardar: (v: string) => void) {
    const max = LIMITES[campo];
    if (valor.length <= max) {
      guardar(valor);
      limpiarError(campo);
      return;
    }
    guardar(valor.slice(0, max));
    const aviso = `* Máximo ${max} caracteres`;
    setErrores(prev => ({ ...prev, [campo]: aviso }));
    window.clearTimeout(temporizadoresLimite.current[campo]);
    temporizadoresLimite.current[campo] = window.setTimeout(
      () => setErrores(prev => (prev[campo] === aviso ? { ...prev, [campo]: undefined } : prev)),
      3000,
    );
  }

  // Completa el país y la ciudad con la ubicación del navegador. Solo se envían coordenadas redondeadas (~1 km) y no se guardan.
  const [ubicando, setUbicando] = useState(false);
  const [sinUbicacion, setSinUbicacion] = useState(false);
  const busquedaUbicacion = useRef<AbortController | null>(null);
  function cancelarUbicacion() {
    busquedaUbicacion.current?.abort();
    busquedaUbicacion.current = null;
    setUbicando(false);
  }
  async function usarUbicacion() {
    if (ubicando) return;
    const control = busquedaUbicacion.current = new AbortController();
    // Hay navegadores que no responden si se ignora el permiso: la búsqueda completa tiene un límite.
    const limite = window.setTimeout(() => control.abort("plazo"), 25000);
    setUbicando(true);
    setSinUbicacion(false);
    limpiarError("ciudad");
    try {
      // Con una posición ya conocida la respuesta es inmediata: se deja ver el globo buscando un instante.
      const visible = new Promise(resolve => setTimeout(resolve, 900));
      const { coords } = await new Promise<GeolocationPosition>((resolve, reject) => {
        control.signal.addEventListener("abort", () => reject(new Error("Búsqueda interrumpida")));
        if (!navigator.geolocation) return reject(new Error("Sin geolocalización"));
        // Para saber la ciudad basta una posición aproximada y reciente (hasta 24 h): evita esperar una nueva.
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 8000, maximumAge: 86400000 });
      });
      const res = await fetch("/api/ubicacion", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: Number(coords.latitude.toFixed(2)), lon: Number(coords.longitude.toFixed(2)) }),
        signal: conPlazo(control.signal, 10000),
      });
      if (!res.ok) throw new Error("Ciudad no encontrada");
      const datos = (await res.json()) as { ciudad: string; pais: string };
      await visible;
      if (control.signal.aborted) throw new Error("Búsqueda interrumpida");
      setBuscaPais("");
      setCodigo(datos.pais);
      setCiudad(datos.ciudad.slice(0, LIMITES.ciudad));
    } catch {
      // Si la persona la canceló (escribiendo o cambiando de paso) no hay nada que avisar.
      if (busquedaUbicacion.current === control) setSinUbicacion(true);
    } finally {
      clearTimeout(limite);
      if (busquedaUbicacion.current === control) cancelarUbicacion();
    }
  }

  const taller = useRef<TallerPolarHandle>(null);
  const [consejo, setConsejo] = useState<CartaRecord["motivo"]>();
  const [entregando, setEntregando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    ocupado.current = vista !== "inicio" || paso >= 0 || enviando;
    if (!ocupado.current && aplazada.current) revisarMedianoche.current?.();
  }, [vista, paso, enviando]);
  const vuelo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!enviando || vista !== "mesa") return;
    const salir = alSellar.current;
    const animacion = vuelo.current?.getAnimations().find(a =>
      a instanceof CSSAnimation && a.animationName === "entregar-sobre"
    );
    // Sin animación (movimiento reducido) o al cancelarse, no bloquear el envío.
    void Promise.resolve(animacion?.finished).then(() => salir?.(), () => salir?.());
  }, [enviando, vista]);
  const [error, setError] = useState<string | null>(null);

  // Bloqueo anti-abuso: en el cuarto intento en 5 minutos el servidor responde 429 con la espera y el formulario queda
  // deshabilitado (ni escribir ni enviar) con una cuenta regresiva. Se recuerda al recargar la página.
  const [bloqueoHasta, setBloqueoHasta] = useState(0);
  const [ahora, setAhora] = useState(0);
  const segundosBloqueo = Math.max(0, Math.ceil((bloqueoHasta - ahora) / 1000));
  const bloqueado = segundosBloqueo > 0;
  const cuentaBloqueo = `${Math.floor(segundosBloqueo / 60)}:${String(segundosBloqueo % 60).padStart(2, "0")}`;
  function bloquearFormulario(segundos: number) {
    const t = marcaDeTiempo();
    const hasta = t + segundos * 1000;
    setBloqueoHasta(hasta);
    setAhora(t);
    try { localStorage.setItem(CLAVE_BLOQUEO, String(hasta)); } catch {}
  }
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const hasta = Number(localStorage.getItem(CLAVE_BLOQUEO));
        if (Number.isFinite(hasta) && hasta > Date.now()) { setBloqueoHasta(hasta); setAhora(Date.now()); }
        else localStorage.removeItem(CLAVE_BLOQUEO);
      } catch {}
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!bloqueoHasta) return;
    const reloj = window.setInterval(() => {
      const t = Date.now();
      setAhora(t);
      if (t >= bloqueoHasta) {
        setBloqueoHasta(0);
        setError(null);
        try { localStorage.removeItem(CLAVE_BLOQUEO); } catch {}
      }
    }, 1000);
    return () => window.clearInterval(reloj);
  }, [bloqueoHasta]);
  const [postalActual, setPostalActual] = useState<CartaRecord | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const terminos = paraBuscar(busqueda).split(/\s+/).filter(Boolean);
  // Solo se ofrecen los países que tienen cartas, con su cantidad.
  const [filtroPais, setFiltroPais] = useState("todos");
  const paisesCartas = opciones
    .map(p => ({ ...p, cantidad: cartasRecientes.filter(c => c.pais === p.id).length }))
    .filter(p => p.cantidad > 0);
  const paisActivo = paisesCartas.some(p => p.id === filtroPais) ? filtroPais : "todos";
  // Mientras nadie elija otro, sigue el idioma de la página. Va sin banderas: en este panel una bandera siempre es un país.
  const [idiomaElegido, setIdiomaElegido] = useState<string>();
  const filtroIdioma = idiomaElegido ?? locale;
  const soloFaltaIdioma = terminos.length === 0 && paisActivo === "todos";
  const cartasFiltradas = cartasRecientes.filter(c => {
    if (filtroIdioma !== "todos" && idiomaDe(c) !== filtroIdioma) return false;
    if (paisActivo !== "todos" && c.pais !== paisActivo) return false;
    const fecha = new Date(c.fecha).toLocaleDateString(locale, { dateStyle: "long" });
    const contenido = paraBuscar([c.nombre, c.ciudad, opciones.find(p => p.id === c.pais)?.nombre, c.carta, c.respuesta, fecha].join(" "));
    return terminos.every(termino => contenido.includes(termino));
  });

  const [tabActiva, setTabActiva] = useState<TabActiva>("recientes");
  // Modo entrega: la postal recién llegada se muestra sola, sin pestañas ni botones del HUD.
  const [modoEntrega, setModoEntrega] = useState(false);
  const enEntrega = modoEntrega && vista === "buzon";
  // Aviso de cartas nuevas. Ver la postal recién entregada no cuenta como abrir «Cartas recientes».
  const [novedades, setNovedades] = useState<Novedades>();
  if (!cargandoRecientes && !fallo) {
    const siguiente = recibirCartas(novedades, cartasRecientes, !modoEntrega && (vista === "buzon" || vista === "sentando"));
    if (siguiente !== novedades) setNovedades(siguiente);
  }
  const sinVer = novedades?.sinVer ?? 0;
  const viendoPostal = tabActiva === "postal" && postalActual && abierta && (!enviando || enEntrega);
  const etiquetaImagen = t(guardandoImagen ? "Preparando imagen…" : "Guardar como imagen");
  useEffect(() => {
    if (vista === "buzon" && tabActiva === "postal" && abierta) {
      postalRef.current?.closest(".buzon-scroll")?.scrollTo({ top: 0 });
      voz.current?.abrir();
    }
  }, [vista, tabActiva, abierta, postalActual]);

  function abrirRecientes() {
    setModoEntrega(false);
    // Cada vez que se abre el buzón se ven todas las cartas; al volver de una postal se conserva el filtro.
    setBusqueda("");
    setFiltroPais("todos");
    setIdiomaElegido("todos");
    setPaso(-1);
    leer();
    setTabActiva("recientes");
    const sentado = vista === "buzon" && lectura > 0;
    const animar = !sentado && document.querySelector(".taller-viewport canvas");
    setVista(animar ? "sentando" : "buzon");
    void cargarCartasRecientes();
  }

  // "Ver postal" desde Cartas recientes: llega el sobre y se abre con su animación.
  function verPostal(item: CartaRecord) {
    leer();
    detenerVoz();
    if (vozActiva) voz.current = prepararVoz(item.locale ?? locale, setEstadoVoz, cacheVoz.current);
    void voz.current?.leer(item);
    setOriginalVisible(false);
    setErrorImagen(false);
    setPostalActual(item);
    setTabActiva("postal");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setAbriendo(false); setAbierta(true);
    } else {
      setAbierta(false); setAbriendo(true); setLlegando(true);
    }
    requestAnimationFrame(() => document.querySelector(".buzon-scroll")?.scrollTo({ top: 0 }));
  }

  function volverARecientes() {
    detenerVoz();
    setTabActiva("recientes");
    setAbriendo(false); setLlegando(false);
    void cargarCartasRecientes();
    requestAnimationFrame(() => document.querySelector(".buzon-scroll")?.scrollTo({ top: 0 }));
  }

  // Reemplaza por completo la carta con la sugerencia (nunca concatena).
  function aplicarSugerencia(sugerencia: (typeof SUGERENCIAS_RAPIDAS)[number]) {
    setCarta(t(sugerencia.texto).slice(0, MAX_CARTA_LENGTH));
    limpiarError("carta");
    setSugerenciaActiva(sugerencia.etiqueta);
    efecto(trazoPluma);
    if (error) setError(null);
  }

  // Un solo botón propone un mensaje distinto en cada pulsación.
  function generarMensaje() {
    const actual = SUGERENCIAS_RAPIDAS.findIndex(s => s.etiqueta === sugerenciaActiva);
    aplicarSugerencia(SUGERENCIAS_RAPIDAS[(actual + 1) % SUGERENCIAS_RAPIDAS.length]);
  }

  const avisoPublico = <p className="nota-mapa">{locale === "es" ? "Buzón público: nombre, ciudad, carta y respuesta se ven 30 días. Usa un apodo y evita datos personales." : "Public mailbox: name, city, letter and reply are visible for 30 days. Use a nickname and skip personal details."}</p>;

  async function manejarEnvio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando || bloqueado) return;
    setError(null);

    if(nombre.trim().length<2){
      setErrores({nombre:"* Tu nombre necesita al menos 2 letras"});
      setEtapa(1);
      return;
    }
    if(etapa===1){toque();setEtapa(2);return;}
    if(!origen || ciudad.trim().length<2){
      setErrores({ciudad:!origen ? (locale==="es"?"* Selecciona un país":"* Select a country") : "* Tu ciudad necesita al menos 2 letras"});
      setEtapa(2);
      return;
    }
    if(etapa===2){toque();cancelarUbicacion();setSinUbicacion(false);setEtapa(3);return;}
    if(carta.trim().length<5){setErrores({carta:"* Escribe un poquito más para Santa"});return;}

    const inicio = relojEnvio();
    const ctrl = new AbortController();
    envio.current = ctrl;
    detenerVoz();
    if (vozActiva) voz.current = prepararVoz(locale, setEstadoVoz, cacheVoz.current);
    setConsejo(undefined);
    setEnviando(true);
    const limite = window.setTimeout(() => ctrl.abort("plazo"), inicio + PLAZO_ENVIO_MS - relojEnvio());
    const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reducir) efecto(ctx => plegarPapel(ctx, ctrl.signal));
    const recepcion = new Promise<void>(resolve => {
      const salir = async () => {
        if (alSellar.current !== salir || envio.current !== ctrl) return;
        alSellar.current = null;
        setEntregando(true);
        setVista("viaje");
        await taller.current?.entregar();
        if (envio.current === ctrl) efecto(ctx => destelloMagico(ctx, .8));
        resolve();
      };
      alSellar.current = salir;
    });

    let registro: CartaRecord = {
      nombre: nombre.trim(), ciudad: ciudad.trim(), pais: codigo || undefined, carta: carta.trim(), sello,
      respuesta: "", fecha: new Date().toISOString(), id: String(marcaDeTiempo()),
    };
    let abiertaAhora = false;
    let luz:Luz|undefined;
    async function presentar(postal: CartaRecord) {
      clearTimeout(limite);
      // La escena lo sabe antes de la entrega: Santa no ríe y aparta la carta con calma.
      setConsejo(postal.motivo);
      // En Navidad (o si la medianoche llegó mientras escribía) la carta va directa a la escena del mapa.
      const alMapa = () => (navidad && luz) || (aplazada.current && !postal.rechazada && (luz || postal.guardada));
      if (!postal.rechazada && !alMapa()) void voz.current?.leer(postal);
      await recepcion;
      if (envio.current !== ctrl) return;
      abiertaAhora = true;
      if(!postal.rechazada) setEtapa(1);
      if (luz) setNueva(luz);
      if(alMapa()){
        if(aplazada.current){
          await new Promise(resolve => setTimeout(resolve, LECTURA_SANTA_MS));
          if(envio.current !== ctrl) return;
        }
        setVista("inicio");
        return;
      }
      setOriginalVisible(false);
      setErrorImagen(false);
      setPostalActual(postal);
      setLectura(0);
      setModoEntrega(true);
      setVista("buzon");
      const conSobre = !postal.rechazada;
      setAbierta(conSobre && reducir);
      setAbriendo(conSobre && !reducir);
      setLlegando(conSobre && !reducir);
      setTabActiva("postal");
      requestAnimationFrame(() => document.getElementById("buzon")?.focus({ preventScroll: true }));
    }
    try {
      const res = await fetch("/api/carta", {
        method: "POST",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/json", "Accept-Language": locale, Accept: "application/x-ndjson" },
        body: JSON.stringify({
          mensajero:sello, pais:codigo, ...coordenadas(codigo,ciudad),
          nombre: nombre.trim(),
          ciudad: ciudad.trim(),
          mensaje: carta.trim(),
          sitio_web: (e.currentTarget.elements.namedItem("sitio_web") as HTMLInputElement | null)?.value ?? "",
        }),
      });

      const data = !res.ok ? await res.json() : null;

      if (res.status === 429) {
        bloquearFormulario(Number(data?.espera) || 300);
        return;
      }

      if (!res.ok) {
        const campo = data?.campo==="mensaje"?"carta":data?.campo as "nombre" | "ciudad" | "carta" | undefined;
        const mensaje: string = data?.error ?? "Ocurrió un error al enviar tu carta.";
        // Los errores de un campo se muestran en su línea de aviso; el resto, en el chasis.
        if (campo && ["nombre", "ciudad", "carta"].includes(campo)) {
          setEtapa(campo==="nombre"?1:campo==="ciudad"?2:3);
          setErrores({ [campo]: mensaje.startsWith("*") ? mensaje : `* ${mensaje}` });
          // El fieldset sigue deshabilitado hasta que termina el envío: enfocamos tras ese render.
          setTimeout(() => document.querySelector<HTMLElement>(`#escribir [name="${campo}"]`)?.focus(), 60);
        } else setError(mensaje);
        return;
      }

      if (!res.body) throw new Error("Sin flujo");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let pendiente = "";
      let completo = false;
      while (!completo) {
        const { value, done } = await reader.read();
        pendiente += value ?? "";
        const lineas = pendiente.split("\n");
        pendiente = done ? "" : lineas.pop()!;
        for (const linea of lineas) {
          if (!linea.trim()) continue;
          const evento = JSON.parse(linea);
          if (evento.inicio || evento.carta) {
            registro = evento.inicio ?? evento.carta;
          }
          if (evento.respuesta || evento.local) registro = { ...registro, respuesta: evento.respuesta ?? evento.local };
          if (evento.fin) luz = evento.luz;
          if (evento.fin) registro = { ...registro, ...evento.textos, audio: evento.audio, guardada: evento.guardada, rechazada: evento.rechazada, motivo: evento.motivo };
          completo = Boolean(evento.fin || evento.carta);
        }
        if (done) break;
      }
      if (!completo || !registro.respuesta) throw new Error("Flujo incompleto");
      if (luz || registro.guardada) void cargarCartasRecientes();
      await presentar(registro);
      setCarta("");
      setSugerenciaActiva(null);
    } catch {
      if (ctrl.signal.aborted && ctrl.signal.reason !== "plazo") return;
      if (process.env.NODE_ENV === "development") console.warn("[Santa] Flujo interrumpido. Usando plantilla local.");
      const local = { ...registro, nombre: pulirNombre(registro.nombre), ciudad: pulirNombre(registro.ciudad), carta: pulirCarta(registro.carta) };
      // Sin servidor rige el mismo filtro: una carta delicada no recibe una postal alegre.
      const { motivo, respuesta } = responderSinIA(registro, locale);
      await presentar({ ...local, guardada: false, motivo, rechazada: Boolean(motivo), respuesta });
    } finally {
      clearTimeout(limite);
      alSellar.current = null;
      if (!abiertaAhora) {
        ctrl.abort();
        taller.current?.finalizar();
        setVista("mesa");
        detenerVoz();
      }
      envio.current = null;
      setEntregando(false);
      setEnviando(false);
    }
  }

  const selectorMensajero = (clase: string) => (
    <div className={clase} role="group" aria-label={t("Mensajero")}>
      <button type="button" disabled={bloqueado} onClick={() => cambiarMensajero(-1)} aria-label={t("Mensajero anterior")}>◀</button>
      <span aria-live="polite"><i key={sello} className="figura-mensajero"><SelloPostal sello={sello} /></i><b>{t(sello)}</b></span>
      <button type="button" disabled={bloqueado} onClick={() => cambiarMensajero(1)} aria-label={t("Siguiente mensajero")}>▶</button>
    </div>
  );
  const retrato = <MedallaSanta hablando={estadoVoz === "leyendo"} />;
  const bocina = vozActiva && postalActual && (
    <button type="button" className="bocina-postal no-print"
      title={avisoVoz || etiquetaVoz} aria-label={etiquetaVoz} aria-describedby={avisoVoz ? "aviso-voz" : undefined} disabled={estadoVoz === "cargando"}
      onClick={() => {
        detenerVoz();
        if (estadoVoz === "leyendo") return;
        voz.current = prepararVoz(postalActual.locale ?? locale, setEstadoVoz, cacheVoz.current);
        voz.current.abrir();
        void voz.current.leer(postalActual);
      }}>
      {estadoVoz === "leyendo" ? (
        <span aria-hidden="true" className="ecualizador"><i /><i /><i /></span>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 4 5 9H2v6h3l6 5zM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>
        </svg>
      )}
    </button>
  );
  const accionesPostal = viendoPostal && (
    <div className="acciones-postal">
      <button type="button" title={t("Escribir otra carta")} aria-label={t("Escribir otra carta")}
        onClick={() => { detenerVoz(); setModoEntrega(false); setVista("mesa"); }}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 5l3 3M8 16l4-1L22 5l-3-3L9 12z"/></svg>
      </button>
      <button type="button" className="print-postal" title={t("Guardar postal como PDF")}
        aria-label={t("Guardar postal como PDF")} onClick={() => window.print()}>PDF</button>
      <button type="button" title={etiquetaImagen} aria-label={etiquetaImagen}
        onClick={guardarImagen} disabled={guardandoImagen} aria-busy={guardandoImagen}>
        {guardandoImagen ? "…" : <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 18 5-5 3 3 5-6 5 6"/></svg>}
      </button>
    </div>
  );

  const cambioIdioma = locale === "es" ? "Switch to English" : "Cambiar a español";
  const IconoSonido = suena ? RiVolumeUpLine : sonido ? RiVolumeDownLine : RiVolumeMuteLine;
  const controlMusica = (
    <span className={cx("control-musica", pasos[paso]?.resalta === "sonido" && "resaltado-guia")}>
      <button type="button" className="boton-hud" data-alternar-sonido aria-pressed={suena} aria-label={t("Sonido")}
        title={t(suena ? "Silenciar" : sonido ? "El sonido empezará con tu primer toque" : "Activar sonido")}
        onClick={e => { alternarSonido(); e.currentTarget.focus(); }}>
        <IconoSonido aria-hidden="true" />
        {cookiesDespejadas && !guiaAbierta && sonido && motor && !corriendo && (
          <span className="aviso-sonido">{t("Toca para escuchar la Navidad")}</span>
        )}
      </button>
      <label className="volumen-musica">{t("Música")}
        <input type="range" min="0" max="100" value={volumen} aria-label={t("Volumen de la música")}
          aria-valuetext={volumen + " %"} onChange={e => setVolumen(Number(e.target.value))} />
      </label>
    </span>
  );
  const reaccionBlacky = enviando && mencionaBlacky(nombre, carta) ? "envio"
    : vista === "buzon" && viendoPostal && postalActual && mencionaBlacky(postalActual.nombre, postalActual.carta)
      ? postalActual.id : undefined;
  const cortina = (telon === "cierra" || telon === "abre") && <TelonNavidad fase={telon} foto={fotoMs}
    sonido={controlMusica} explorar={nocheLista && nocheVisible ? () => setTelon("abre") : undefined} />;
  const fundido = telon === "cruza" || telon === "funde" ? telon : "";
  const noche = (nocheVisible || fundido) && (
    <Navidad oculta={telon === "cierra" || telon === "cruza"} fundido={fundido} alListo={() => setNocheLista(true)} sonido={controlMusica} lista={luces} pendiente={cargandoRecientes} fallo={fallo} nueva={nueva} alLlegarCartas={() => efecto(() => musica.current?.llegadaCartas())} alPasarCarta={indice => efecto(() => musica.current?.pasarCarta(indice))}
      escribir={() => { setPaso(-1); setVista("mesa"); }} />
  );
  const torreActiva = vista === "inicio" && paso < 0 ? torre : "";
  const torreCerca = torreActiva === "foco" || torreActiva === "fiesta";
  // Durante el fundido cruzado conviven las dos escenas; en los demás casos solo hay una montada.
  return (<>
    {!nocheVisible && <div className="polar-game" data-blacky={reaccionBlacky} data-telon={telon || undefined} data-torre={torreActiva || undefined} data-plegando={enviando && vista === "mesa" || undefined} data-lectura={(vista==="buzon" || vista==="sentando")?lectura:0} data-guide={paso} data-view={vista} data-consejo={consejo} data-sello={sello} data-origen={vista === "mesa" && etapa === 2 || undefined}>
      <main>
        <TallerPolar ref={taller} puedeRecordar={vista === "inicio" && paso === -1 && !telon && !torreActiva} />
        <div className="scene-points">{rincones.map(([name,line],i)=><button type="button" hidden key={name} data-point={i} aria-label={t(name)}
          onClick={e=>{
            toque(); e.currentTarget.focus();
            if(i===0){setVista("mesa");}
          }}><i aria-hidden="true">◆</i><span>{t(line)}</span></button>)}</div>
        {burbuja && vista === "inicio" && (
          <div key={burbuja.id} className="burbuja-aldea" role="status" style={{ left: `${burbuja.x}%`, top: `${burbuja.y}%` }}>
            {t(burbuja.texto)}
          </div>
        )}
        {vista === "mesa" && etapa === 1 && !enviando && selectorMensajero("cambiar-mensajero")}
        <header className="game-hud"><span className="rotulo-polo"><strong>{t("✦　Polo Norte")}</strong>{!navidad && <CuentaRegresiva disabled={enviando || torre === "fiesta" || !["inicio","mesa","buzon"].includes(vista)}
          alTocar={() => { toque(); setPaso(-1); setVista("inicio"); setTorre(actual => actual === "fiesta" ? actual : "foco"); }} />}</span><div>
          <button type="button" className="boton-hud" disabled={enviando} onClick={() => { setIdiomaElegido(undefined); switchLanguage(); }} lang={locale === "es" ? "en" : "es"}
            aria-label={cambioIdioma} title={cambioIdioma}><Bandera codigo={locale === "es" ? "US" : "ES"} /></button>
          {!navidad && !enEntrega && <button type="button" className={cx("boton-hud", pasos[paso]?.resalta === "guia" && "resaltado-guia")} disabled={enviando || torre === "fiesta"} aria-label={t("Guía")} title={t("Guía")}
            onClick={()=>{setVista("inicio");setTorre("");setPaso(0);toque();}}><RiQuestionMark aria-hidden="true" /></button>}
          {controlMusica}
          {!enEntrega && <button type="button" className={cx("boton-hud boton-buzon", pasos[paso]?.resalta === "recientes" && "resaltado-guia")} disabled={enviando || torre === "fiesta" || vista==="sentando"} title={t("Cartas recientes")}
            aria-label={t("Cartas recientes") + (sinVer > 0 ? `, ${sinVer} ${t(sinVer === 1 ? "carta nueva" : "cartas nuevas")}` : "")}
            onClick={() => { setTorre(""); void abrirRecientes(); }}><IconoBuzon />
            {/* La clave hace que el sello vuelva a saltar cada vez que cambia el número. */}
            {sinVer > 0 && <span key={sinVer} className="aviso-buzon" aria-hidden="true">{textoNovedades(sinVer)}</span>}</button>}
        </div></header>
        {paso === PASO_VIAJE && vista === "inicio" && (
          <GloboOrigen enGuia destino={null} buscando={false} />
        )}
        {paso >= 0 && (
          <aside className="polar-guide" aria-label={t("Guía del taller")}>
            <small>{t("GUÍA DEL TALLER ·")} {paso + 1}/{pasos.length}</small>
            <h2 aria-live="polite">{t(pasos[paso].titulo)}</h2>
            <p>{t(pasos[paso].texto)}</p>
            <ol className="puntos-guia" aria-label={t("Pasos de la guía")}>
              {pasos.map((p, i) => (
                <li key={p.titulo}>
                  <button type="button" aria-label={`${t("Paso")} ${i + 1}: ${t(p.titulo)}`} aria-current={i === paso ? "step" : undefined} onClick={() => { toque(); setPaso(i); }} />
                </li>
              ))}
            </ol>
            <div className="acciones-guia">
              <button type="button" onClick={() => setPaso(-1)}>{t("Saltar")}</button>
              <span>
                {paso > 0 && <button type="button" onClick={() => { toque(); setPaso(paso - 1); }}>{t("← Atrás")}</button>}
                <button type="button" className="guia-siguiente" onClick={() => {
                  toque();
                  if (paso < pasos.length - 1) { setPaso(paso + 1); return; }
                  setPaso(-1);
                  setVista("mesa");
                }}>
                  {paso === pasos.length - 1 ? t("¡A escribir!") : t("Siguiente →")}
                </button>
              </span>
            </div>
          </aside>
        )}
        {torreActiva && <CartelTorre estado={torreActiva} cerrar={() => setTorre("")} />}
        {vista === "inicio" && paso < 0 && !torreCerca && <div className="game-title"><small>{t("Oficina de Papá Noel")}</small><h1>{t("Correo de")} <em>{t("Medianoche")}</em></h1><button onClick={() => {setVista("mesa");}}>{t("Escribir carta a Santa　→")}</button></div>}
        <div className="game-panels">
        {["mesa","buzon"].includes(vista) && <button className="close-panel" disabled={enviando} onClick={() => { setVista("inicio"); }} aria-label={t("Cerrar panel")}>✕</button>}
        <section
          id="escribir" tabIndex={-1} aria-labelledby="titulo-formulario"
          className="flex flex-col rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8 lg:col-span-6"
        >
          <div className="mb-6">
            <h2
              id="titulo-formulario"
              className="font-serif text-2xl font-bold text-[#8B1E24] sm:text-[26px]"
            >
              {t("Mesa de correspondencia")}
            </h2>
          </div>

          <form onSubmit={manejarEnvio} noValidate className="maquina-escribir" data-step={etapa}>
            <fieldset disabled={enviando || bloqueado} className={cx("min-w-0", bloqueado && "formulario-bloqueado")}>
              {/* Hoja de papel saliendo del rodillo */}
              <input type="text" name="sitio_web" tabIndex={-1} autoComplete="off" aria-hidden="true" className="campo-trampa" defaultValue="" />
              <div key={etapa} className="hoja-carta" data-etapa={etapa}>
                <div className="cabecera-hoja">
                  <div className="renglones-datos">
                    <div className="paso-papel" aria-live="polite">
                      <small>{locale==="es"?`Paso ${etapa} de 3`:`Step ${etapa} of 3`}</small>
                      {etapa>1 && <button type="button" onClick={()=>{setError(null);cancelarUbicacion();toque();setEtapa(etapa-1)}}>{locale==="es"?"← Atrás":"← Back"}</button>}
                      <div className="titulo-paso">
                        <h3>{(locale==="es"?["¿Quién escribe?","¿Desde dónde viaja?","Tu carta para Santa"]:["Who is writing?","Where is it traveling from?","Your letter to Santa"])[etapa-1]}</h3>
                        {etapa===2 && <button type="button" className="localizar" disabled={ubicando} onClick={usarUbicacion}>
                          {ubicando ? <RiLoader4Line aria-hidden="true" className="girando" /> : <RiMapPin2Fill aria-hidden="true" />}
                          {ubicando ? t("Localizando…") : t("Usar mi ubicación")}
                        </button>}
                      </div>
                      {etapa===2 && sinUbicacion && <p className="nota-ubicacion">{t("No pudimos ver tu ubicación. Elige tu país y tu ciudad a mano.")}</p>}
                    </div>
                    {etapa===1 && <>
                    <Input label={t("Tu nombre")} name="nombre" maxLength={40} value={nombre} onChange={v => escribirCampo("nombre", v, setNombre)} onKeyDown={teclear} isInvalid={!!errores.nombre} errorMessage={errores.nombre && t(errores.nombre)} className="campo-hoja" isRequired validationBehavior="aria" fieldClassName="bg-transparent rounded-none ring-0 px-0 py-1 border-b-2 border-[#8B6B43]/60 focus-within:border-[#8B1E24] focus-within:bg-[#8B6B43]/10 data-invalid:border-[#991B1B] data-invalid:bg-transparent" inputClassName="text-lg leading-relaxed text-[#2e2016]" />
                    {selectorMensajero("selector-hoja")}
                    {avisoPublico}
                    </>}
                    {etapa===2 && <>
                      <Autocompletar alElegir={toque} campo="pais" etiqueta={locale === "es" ? "País" : "Country"}
                        ayuda={locale === "es" ? "Escribe tu país" : "Type your country"}
                        valor={origen?.nombre ?? buscaPais} opciones={opciones} codigo={codigo} buscando={ubicando}
                        cambiar={valor => {
                          cancelarUbicacion();
                          setSinUbicacion(false);
                          const id = opciones.find(p => normalizar(p.nombre) === normalizar(valor))?.id ?? "";
                          setBuscaPais(valor);
                          if (id !== codigo) { setCodigo(id); setCiudad(""); }
                          limpiarError("ciudad");
                        }} />
                      <Autocompletar alElegir={toque} key={codigo} campo="ciudad" etiqueta={t("Tu ciudad")} valor={ciudad}
                        ayuda={locale === "es" ? "Escribe tu ciudad" : "Type your city"}
                        opciones={ciudades} buscando={ubicando}
                        cambiar={valor => { cancelarUbicacion(); setSinUbicacion(false); escribirCampo("ciudad", valor, setCiudad); }} />
                      {errores.ciudad && <p role="alert" className="aviso-linea">{t(errores.ciudad)}</p>}
                    </>}
                  </div>
                  {etapa === 2 && vista === "mesa" && (
                    <GloboOrigen destino={codigo ? coordenadas(codigo, ciudad) : null} buscando={ubicando} />
                  )}
                  {etapa === 3 && <EstampillaPostal sello={sello} pais={codigo} className="estampilla-hoja" />}
                </div>
                {etapa===3 && <>
                <div className="mt-6">
                  <label htmlFor="carta" className="sr-only">{t("Tu carta para Santa")}</label>
                  <textarea
                    id="carta"
                    name="carta"
                    rows={8} maxLength={500}
                    value={carta}
                    onChange={(e) => {
                      escribirCampo("carta", e.target.value, setCarta);
                    }}
                    aria-invalid={!!errores.carta}
                    aria-describedby={errores.carta ? "carta-aviso" : undefined}
                    onKeyDown={teclear}
                    placeholder={t("Querido Santa, esta Navidad me gustaría...")}
                    required
                    className="texto-hoja"
                  />
                </div>

                {avisoPublico}
                <div className="sugerencias-hoja" role="group" aria-label={t("Sugerencias rápidas para tu carta")}>
                  {/* Contador o aviso, en la misma línea que el botón. */}
                  <span className="estado-carta">
                    <span id="carta-aviso" role="alert">{errores.carta && t(errores.carta)}</span>
                    {!errores.carta && <span className={carta.length >= MAX_CARTA_LENGTH ? "lleno" : undefined}>{carta.length}/{MAX_CARTA_LENGTH}</span>}
                  </span>
                  <button type="button" onClick={generarMensaje} className="generar-mensaje">
                    <span aria-hidden="true">✨</span>
                    {t("Generar mensaje")}
                  </button>
                </div>
                </>}
              </div>

              {/* Rodillo con barra sujetapapeles */}
              <div className="rodillo" aria-hidden="true">
                <span className="perilla" />
                <span className="cilindro" />
                <span className="perilla" />
                <span className="sujetapapeles"><i /><i /></span>
              </div>

              {/* Chasis metálico */}
              <div className="chasis">
                <div className="teclas-vintage" aria-hidden="true">
                  {TECLAS_DECORATIVAS.map(t => <span key={t}>{t}</span>)}
                </div>
                {bloqueado && (
                  <div role="status" className="aviso-bloqueo">
                    <span aria-hidden="true">🦌</span>
                    <p><strong>{t("Los renos están descansando.")}</strong> {t("Ya enviaste 3 cartas en poco tiempo; podrás escribir otra en")} <b>{cuentaBloqueo}</b>.</p>
                  </div>
                )}
                {error && !bloqueado && (
                  <div role="alert" className="aviso-chasis">
                    {t(error)}
                  </div>
                )}
                <button type="submit" disabled={enviando} className="boton-sellar flex w-full cursor-pointer items-center justify-center">
                  <span className="contenido-sellar">
                    <svg className="icono-sellar" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5 14.3 9.7 22.5 12l-8.2 2.3L12 22.5l-2.3-8.2L1.5 12l8.2-2.3Z"/></svg>
                    {etapa===1?(locale==="es"?"Continuar →":"Continue →"):etapa===2?(locale==="es"?"Escribir carta →":"Write letter →"):entregando ? t("Entregando tu carta…") : enviando ? t("Sellando tu carta…") : bloqueado ? (locale === "en-US" ? `Ready in ${cuentaBloqueo}` : `Disponible en ${cuentaBloqueo}`) : t("Sellar y enviar carta")}
                  </span>
                </button>
              </div>
            </fieldset>
            <span role="status" className="sr-only">
              {entregando ? t("Tu mensajero lleva tu carta a Santa.") : postalActual && !postalActual.rechazada && !enviando ? t("Santa recibió tu carta. Tu postal está en el buzón.") : ""}
            </span>
          </form>
        </section>

        {enviando && vista === "mesa" && (
          <div ref={vuelo} className="vuelo-carta" aria-hidden="true">
            <div className="sobre-salida">
              <div className="pliegue-inferior" />
              <div className="solapa-salida" />
              <span className="destino-salida">{t("Para: Santa Claus · Polo Norte")}</span>
              <EstampillaPostal sello={sello} pais={codigo} className="estampilla-salida" />
              <span className="lacre-salida">❄</span>
            </div>
          </div>
        )}

        {/* Panel Derecho: Buzón */}

        <section
          id="buzon" data-postal={viendoPostal || undefined} tabIndex={-1} aria-labelledby="titulo-buzon"
          className="flex flex-col rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8 lg:col-span-6"
        >
          <div className="no-print mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="titulo-buzon"
              className="font-serif text-2xl font-bold sm:text-[26px]"
            >
              {horizontal && viendoPostal ? t("Respuesta de Santa") : enEntrega ? t("Respuesta de Papá Noel") : t("Oficina de Papá Noel")}
            </h2>

            {!enEntrega && tabActiva === "postal" && (
              <button type="button" className="volver-recientes" onClick={volverARecientes}
                title={t("Cartas recientes")} aria-label={t("Cartas recientes")}>
                <span aria-hidden="true">←</span>
                {!viendoPostal && !horizontal && <span>{t("Todas las cartas recientes")}</span>}
              </button>
            )}
            {!horizontal && accionesPostal}
          </div>
          {horizontal && viendoPostal && (
            <div className="controles-horizontal no-print">
              {retrato}
              {bocina}
              {accionesPostal}
            </div>
          )}

          {viendoPostal && errorImagen && <p role="alert" className="aviso-imagen no-print">{t("No pudimos crear la imagen. Prueba con “Guardar postal como PDF”.")}</p>}
          <div className="buzon-scroll">
          {tabActiva === "postal" ? (
            <div className="flex flex-1 flex-col">
              {enviando && !enEntrega ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#C59B27]/40 bg-[#FDFBF7] p-8 text-center">
                  <p className="animate-bounce text-4xl" aria-hidden="true">
                    🛷
                  </p>
                  <p className="mt-3 font-serif text-xl font-semibold text-[#8B1E24]">
                    {t("Los elfos están entregando tu carta...")}
                  </p>
                  <p className="mt-1 text-sm text-[#5c4b43]">
                    {t("Santa está preparando tu postal desde el taller.")}
                  </p>
                </div>
              ) : postalActual?.rechazada ? (
                <div className="consejo-santa" data-motivo={postalActual.motivo}>
                  <div className="consejo-escena" aria-hidden="true">
                    <MedallaSanta hablando={postalActual.motivo === "ajena"} />
                    <span className="consejo-carta"><i /><i /><i /></span>
                  </div>
                  <div className="consejo-globo" role="status">
                    {postalActual.respuesta.split(/\n+/).map((parrafo, i) => <p key={i}>{parrafo}</p>)}
                  </div>
                  <p className="consejo-nota">{t(postalActual.motivo === "ayuda" ? "Tu carta es privada: no se guardó ni se publicó." : "Esta carta no se guardó. Aquí tienes una hoja nueva.")}</p>
                  <button type="button" className="sello-boton" onClick={() => { setModoEntrega(false); setVista("mesa"); requestAnimationFrame(() => document.getElementById("carta")?.focus()); }}>
                    {t(postalActual.motivo === "ayuda" ? "Escribir otra carta" : "Escribir una carta de buenos deseos")}
                  </button>
                </div>
              ) : postalActual && !abierta ? (
                <div className="mail-stage">
                  <button type="button" className={cx("envelope", abriendo && "opening", llegando && "llega")} onPointerMove={e => {
                    const box = e.currentTarget.getBoundingClientRect();
                    e.currentTarget.style.setProperty("--tilt", ((e.clientX - box.left) / box.width * 10 - 5) + "deg");
                  }} onPointerLeave={e => e.currentTarget.style.removeProperty("--tilt")} onClick={() => {
                    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setAbierta(true);
                    else setAbriendo(true);
                  }} onAnimationEnd={e => { if (e.animationName === "lift-flap") { setAbierta(true); setAbriendo(false); setLlegando(false); } }}>
                    <span className="flap" aria-hidden="true" />
                    <span className="wax" aria-hidden="true">{[0,1].map(i => <i key={i}><SelloPostal sello={postalActual.sello ?? "Luna"} /></i>)}</span>
                    <small>{t("Polo Norte →")} {postalActual.ciudad}</small>
                    <strong>{t("Abrir mi postal")}</strong>
                  </button>
                </div>
              ) : postalActual ? (
                <div
                  key={postalActual.id}
                  ref={postalRef}
                  className="animate-postcard-arrive postcard-frame flex flex-1 flex-col rounded-xl shadow-lg"
                >
                  <article className="cotton-paper flex flex-1 flex-col justify-between rounded-lg px-6 py-4 shadow-inner sm:px-7 sm:py-5">
                    <div>
                      <div className="destino-postal flex items-start justify-between gap-4 border-b border-[#C59B27]/25 pb-3">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#8B1E24]">
                            {t("Correo Aéreo · Polo Norte")}
                          </p>
                          <p className="mt-1 text-sm font-medium text-[#5c4b43]">
                            {t("Para:")}{" "}
                            <strong className="text-[#1f1612]">
                              {postalActual.nombre}
                            </strong>{" "}
                            ({postalActual.ciudad})
                          </p>
                        </div>

                        <EstampillaPostal sello={postalActual.sello ?? "Luna"} className="estampilla-postal" />
                      </div>

                      <div className="cabecera-respuesta">
                        {!horizontal && retrato}
                        <h3 className="titulo-respuesta">{t("Respuesta de Santa")}</h3>
                        {!horizontal && bocina}
                      </div>
                      <p
                        className="respuesta-postal"
                      >
                        {postalActual.respuesta.split(/\r?\n(?:[ \t]*\r?\n)+/).map((parrafo, i) => (
                          <span className="parrafo-postal" key={i}>
                            {enEntrega ? parrafo.split(/(\s+)/).map((palabra, j) =>
                              <span key={j} className="palabra-postal">{palabra}</span>
                            ) : parrafo}
                          </span>
                        ))}
                      </p>
                      {!horizontal && <button type="button" className="mostrar-original no-print" aria-controls="original" aria-expanded={originalVisible}
                        onClick={() => setOriginalVisible(v => !v)}>
                        {t("Tu carta original")} <span aria-hidden="true">{originalVisible ? "−" : "+"}</span>
                      </button>}
                      <section id="original" className="carta-original" aria-label={t("Carta original")}>
                        <h3>{t("Tu carta original")}</h3>
                        <p tabIndex={0}>{postalActual.carta}</p>
                      </section>
                    </div>

                    <div className="firma-postal mt-4 flex flex-col gap-1 border-t border-[#C59B27]/20 pt-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <p
                        style={{ fontFamily: "var(--font-handwriting), cursive" }}
                        className="text-2xl font-bold text-[#8B1E24]"
                      >
                        {t("Santa Claus, Polo Norte")}
                      </p>
                      <span className="text-xs text-stone-500">
                        {t("Matasellos oficial ·")}{" "}
                        {new Date(postalActual.fecha).toLocaleString(locale, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                    </div>
                  </article>
                  {navidad && enEntrega && !postalActual.rechazada && postalActual.id!==nueva?.id && (
                    <p role="status" className="no-print text-sm text-stone-700">
                      {locale==="es"?"Esta carta no se publicó en el mapa.":"This letter wasn’t published on the map."}
                    </p>
                  )}
                  {!postalActual.guardada && (
                    <p role="status" className="no-print text-sm text-stone-700">
                      {t("Esta postal no se guardó en el buzón. Puedes descargarla ahora.")}
                    </p>
                  )}
                  <span id="aviso-voz" className="sr-only no-print" role="status">{avisoVoz}</span>
                </div>
              ) : (
                <div className="buzon-vacio flex-1">
                  <span className="postal-vacia-sello" aria-hidden="true">
                    <SelloPostal sello={sello} />
                    <small>{t("Polo Norte")}</small>
                  </span>
                  <p>{t("Aún no has recibido una postal de Santa. ¡Envía tu carta y espera la respuesta de Papá Noel!")}</p>
                  <button type="button" className="sello-boton" onClick={() => setVista("mesa")}>{t("Abrir la mesa de correspondencia")}</button>
                </div>
              )}
            </div>
          ) : (
            <>
            {cartasRecientes.length > 0 && (
              <div className="buscador-cartas">
                <Input type="search" fieldClassName="campo-busqueda" label={t("Buscar cartas")} placeholder={t("Nombre, ciudad, fecha o mensaje")} value={busqueda} onChange={setBusqueda} />
                {paisesCartas.length > 0 && (
                  <Select label={t("País")} selectedKey={paisActivo} onSelectionChange={id => setFiltroPais(String(id))}
                    className="filtro-pais" popoverClassName="lista-paises">
                    <SelectItem id="todos" textValue={t("Todos")}>{t("Todos")}</SelectItem>
                    {paisesCartas.map(p => (
                      <SelectItem key={p.id} id={p.id} textValue={p.nombre}>
                        <Bandera codigo={p.id} />
                        <span className="truncate">{p.nombre}</span>
                        <span className="cantidad-pais">{p.cantidad}</span>
                      </SelectItem>
                    ))}
                  </Select>
                )}
                <Select label={t("Idioma")} selectedKey={filtroIdioma} onSelectionChange={id => setIdiomaElegido(String(id))}
                  className="filtro-pais filtro-idioma" popoverClassName="lista-paises">
                  <SelectItem id="todos" textValue={t("Todos")}>{t("Todos")}</SelectItem>
                  <SelectItem id="es" textValue={t("Español")}>{t("Español")}</SelectItem>
                  <SelectItem id="en-US" textValue={t("Inglés")}>{t("Inglés")}</SelectItem>
                </Select>
                <p role="status" className="sr-only">{(terminos.length > 0 || paisActivo !== "todos" || filtroIdioma !== "todos") && `${cartasFiltradas.length} / ${cartasRecientes.length}`}</p>
              </div>
            )}
            <div className="archivo-cartas grid grid-cols-1 gap-4 md:grid-cols-2">
              {cargandoRecientes && cartasRecientes.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#e9dcc0]">
                  {t("Cargando cartas recientes...")}
                </p>
              ) : cartasRecientes.length === 0 ? (
                <div className="buzon-vacio">
                  <span className="buzon-vacio-sello" aria-hidden="true">📮</span>
                  <p>{fallo ? (locale === "es" ? "No se pudo cargar el buzón." : "Could not load the mailbox.") : t("Aún no han llegado cartas esta noche. ¡Sé el primero en escribirle a Santa!")}</p>
                  <button type="button" className="sello-boton" onClick={() => setVista("mesa")}>{t("Escribir mi carta")}</button>
                </div>
              ) : cartasFiltradas.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#e9dcc0] md:col-span-2">
                  <p>{t(soloFaltaIdioma ? "Aún no hay cartas en este idioma." : "Ninguna carta coincide con tu búsqueda.")}</p>
                  <button type="button" className="limpiar-busqueda" onClick={() => { setBusqueda(""); setFiltroPais("todos"); setIdiomaElegido("todos"); }}>{t(soloFaltaIdioma ? "Ver todas las cartas" : "Limpiar búsqueda")}</button>
                </div>
              ) : (
                cartasFiltradas.map((item) => (
                  <FichaCarta
                    key={item.id}
                    carta={item}
                    onVer={() => verPostal(item)}
                  />
                ))
              )}
            </div>
            </>
          )}
          </div>
        </section>
        </div>
      </main>
    </div>}
    {noche}
    {cortina}
  </>);
}
