export type PuntoXZ = { x: number; z: number };
type Caja = { minX: number; minZ: number; maxX: number; maxZ: number };
type Circulo = PuntoXZ & { radio: number };
type Obstaculo = { caja: Caja; circulo?: Circulo; zona?: string };

export type AgenteAldea = PuntoXZ & {
  radio: number;
  prioridad: number;
  zona?: string;
  permitir?: string;
  holgura?: number;
  activo: boolean;
  orientacion?: { rumbo: number; reposo: number };
  destino: PuntoXZ;
  velocidad: number;
  ruta: PuntoXZ[];
  recalcular: number;
  pausaRodeo: number;
  pasoReservado?: boolean;
  /** A quien va a ver: se para a su lado sin esquivarlo. La colisión entre ambos sigue activa. */
  interlocutor?: AgenteAldea;
  velocidadActual: number;
  encuentro?: AgenteAldea;
  refugio?: PuntoXZ;
  relojEvasion: number;
  espera: number;
  maniobraHecha: boolean;
  /** Cruce frontal en curso. `lado` es 1 si ambos pasan por su derecha y -1 si lo hacen por su izquierda. */
  cruce?: { con: AgenteAldea; rumbo: number; lado: number; reloj: number; cede: boolean };
  /** Rumbo que intenta seguir, o `undefined` si no quiere moverse. */
  intento?: number;
  /** Segundos intentando caminar sin avanzar `AVANCE_MINIMO` desde `ancla`. */
  stuckTimer: number;
  /** Mientras es mayor que cero, atraviesa a otros personajes, nunca muros ni objetos. */
  softPassTimer: number;
  ancla: PuntoXZ;
};

type Perfil = Pick<AgenteAldea, "radio" | "zona" | "permitir" | "holgura"> & Partial<Pick<AgenteAldea, "pasoReservado" | "prioridad" | "softPassTimer">>;

/** Por debajo están los duendes y animales, que dejan paso al mensajero cuando lleva una carta. */
export const PRIORIDAD_PRINCIPAL = 20;

const CELDA = 2;
const MARGEN = .035;
const MAX_AVOID_TIME = 1.2;
const MAX_TURN_RATE = 8;
const ESPERA_PASO = .6;
const VELOCIDAD_MINIMA_GIRO = .05;
const TIEMPO_CESION = .8;
const TIEMPO_ATASCO = 1.5;
const AVANCE_MINIMO = .1;
const TIEMPO_PASO_SUAVE = 1.5;
const HOLGURA_CRUCE = .12;
// Primero se prueba el desvío más corto hacia la derecha.
const ABANICO = [.45, -.45, .9, -.9, 1.35, -1.35];
const VECINOS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
const clave = (x: number, z: number) => x + z * 4096;
const distancia = (a: PuntoXZ, b: PuntoXZ) => Math.hypot(a.x - b.x, a.z - b.z);
const anguloCorto = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const limitar = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function segmentoCirculo(a: PuntoXZ, dx: number, dz: number, x: number, z: number, radio: number) {
  const t = limitar(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return (a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2 < radio ** 2;
}

function segmentoCaja(a: PuntoXZ, dx: number, dz: number, minX: number, minZ: number, maxX: number, maxZ: number) {
  if ((!dx && (a.x <= minX || a.x >= maxX)) || (!dz && (a.z <= minZ || a.z >= maxZ))) return false;
  const x0 = dx ? (minX - a.x) / dx : -Infinity, x1 = dx ? (maxX - a.x) / dx : Infinity;
  const z0 = dz ? (minZ - a.z) / dz : -Infinity, z1 = dz ? (maxZ - a.z) / dz : Infinity;
  return Math.max(0, Math.min(x0, x1), Math.min(z0, z1)) < Math.min(1, Math.max(x0, x1), Math.max(z0, z1));
}

function barridoCaja(a: PuntoXZ, dx: number, dz: number, b: Caja, r: number) {
  const { minX, minZ, maxX, maxZ } = b;
  return segmentoCaja(a, dx, dz, minX - r, minZ, maxX + r, maxZ)
    || segmentoCaja(a, dx, dz, minX, minZ - r, maxX, maxZ + r)
    || segmentoCirculo(a, dx, dz, minX, minZ, r) || segmentoCirculo(a, dx, dz, minX, maxZ, r)
    || segmentoCirculo(a, dx, dz, maxX, minZ, r) || segmentoCirculo(a, dx, dz, maxX, maxZ, r);
}

export class NavegacionAldea {
  private celdas = new Map<number, Obstaculo[]>();
  private activos: AgenteAldea[] = [];
  readonly agentes: AgenteAldea[] = [];

  private insertar(obstaculo: Obstaculo) {
    const { minX, minZ, maxX, maxZ } = obstaculo.caja;
    for (let iz = Math.floor(minZ / CELDA); iz <= Math.floor(maxZ / CELDA); iz++) {
      for (let ix = Math.floor(minX / CELDA); ix <= Math.floor(maxX / CELDA); ix++) {
        const k = clave(ix, iz), celda = this.celdas.get(k);
        if (celda) celda.push(obstaculo);
        else this.celdas.set(k, [obstaculo]);
      }
    }
  }

  caja(caja: Caja, zona?: string) {
    this.insertar({ caja, zona });
  }

  circulo(x: number, z: number, radio: number, zona?: string) {
    this.insertar({ caja: { minX: x - radio, minZ: z - radio, maxX: x + radio, maxZ: z + radio },
      circulo: { x, z, radio }, zona });
  }

  agente(punto: PuntoXZ, radio: number, prioridad: number, velocidad: number, zona?: string): AgenteAldea {
    const agente = { ...punto, radio, prioridad, velocidad, zona, activo: true, destino: { ...punto }, ruta: [], recalcular: 0, pausaRodeo: 0, velocidadActual: 0, relojEvasion: 0, espera: 0, maniobraHecha: false, stuckTimer: 0, softPassTimer: 0, ancla: { ...punto } };
    this.agentes.push(agente);
    return agente;
  }

  private *cercanos(x: number, z: number, radio: number, agente: Perfil) {
    for (let iz = Math.floor((z - radio) / CELDA); iz <= Math.floor((z + radio) / CELDA); iz++) {
      for (let ix = Math.floor((x - radio) / CELDA); ix <= Math.floor((x + radio) / CELDA); ix++) {
        const celda = this.celdas.get(clave(ix, iz));
        if (!celda) continue;
        for (const obstaculo of celda) {
          if (!obstaculo.zona || (obstaculo.zona !== agente.zona && obstaculo.zona !== agente.permitir)) yield obstaculo;
        }
      }
    }
  }

  private contacto(x: number, z: number, radio: number, o: Obstaculo): PuntoXZ | undefined {
    const { circulo, caja: b } = o;
    const dx = x - (circulo?.x ?? limitar(x, b.minX, b.maxX));
    const dz = z - (circulo?.z ?? limitar(z, b.minZ, b.maxZ));
    const alcance = radio + (circulo?.radio ?? 0);
    const d2 = dx * dx + dz * dz;
    if (d2 >= alcance * alcance) return;
    if (d2 > 0) {
      const factor = (alcance + .001) / Math.sqrt(d2) - 1;
      return { x: dx * factor, z: dz * factor };
    }
    if (circulo) return { x: alcance + .001, z: 0 };
    const lados = [x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z];
    const menor = Math.min(...lados);
    const salida = menor + radio + .001;
    const lado = lados.indexOf(menor);
    return { x: lado === 0 ? -salida : lado === 1 ? salida : 0, z: lado === 2 ? -salida : lado === 3 ? salida : 0 };
  }

  private seAtraviesan(a: Perfil, b: AgenteAldea) {
    if ((a.softPassTimer ?? 0) > 0 || b.softPassTimer > 0) return true;
    return Boolean((a.pasoReservado && b.prioridad < PRIORIDAD_PRINCIPAL) || (b.pasoReservado && (a.prioridad ?? 0) < PRIORIDAD_PRINCIPAL));
  }

  private seReunen(a: AgenteAldea, b: AgenteAldea) {
    return a.interlocutor === b || b.interlocutor === a;
  }

  private solapado(a: AgenteAldea) {
    return this.agentes.some(b => b !== a && b.activo && distancia(a, b) < a.radio + b.radio + MARGEN);
  }

  /** Cuenta el tiempo sin avance real y, si se agota, abre el paso entre personajes. */
  private vigilarAtasco(a: AgenteAldea, fin: PuntoXZ, dt: number) {
    if (a.softPassTimer > 0) {
      a.softPassTimer -= dt;
      // No recuperar la colisión encima de alguien: volvería a trabarse.
      if (a.softPassTimer <= 0) a.softPassTimer = this.solapado(a) ? dt : 0;
    }
    if (distancia(a, fin) < .25 || distancia(a, a.ancla) >= AVANCE_MINIMO) {
      a.ancla.x = a.x;
      a.ancla.z = a.z;
      a.stuckTimer = 0;
      return;
    }
    a.stuckTimer += dt;
    if (a.stuckTimer < TIEMPO_ATASCO) return;
    a.stuckTimer = a.espera = a.recalcular = 0;
    a.softPassTimer = TIEMPO_PASO_SUAVE;
    a.ruta.length = 0;
    a.encuentro = a.refugio = a.cruce = undefined;
  }

  /** Separación lateral que falta para que `a` pase a `b` por el lado indicado. */
  private faltaCruce(a: AgenteAldea, b: AgenteAldea, rumbo: number, lado: number) {
    const lateral = (b.z - a.z) * Math.cos(rumbo) - (b.x - a.x) * Math.sin(rumbo);
    return a.radio + b.radio + MARGEN + HOLGURA_CRUCE + lateral * lado;
  }

  private apartadero(a: AgenteAldea, b: AgenteAldea, rumbo: number, lado: number) {
    const falta = this.faltaCruce(a, b, rumbo, lado);
    if (falta <= 0) return { x: a.x, z: a.z };
    const giro = rumbo + lado * Math.PI / 2;
    for (const parte of [1, .7]) {
      const p = { x: a.x + Math.cos(giro) * falta * parte, z: a.z + Math.sin(giro) * falta * parte };
      if (this.tramo(a, p, a, true)) return p;
    }
  }

  /** Decide una sola vez, para los dos, por qué lado se cruzan. Solo cede el de menor prioridad. */
  private iniciarCruce(a: AgenteAldea, b: AgenteAldea) {
    const [alto, bajo] = a.prioridad >= b.prioridad ? [a, b] : [b, a];
    const rumbo = bajo.intento!;
    // Si ya van por carriles opuestos se respeta el lado, y si no, cada uno toma su derecha.
    const lateral = (alto.z - bajo.z) * Math.cos(rumbo) - (alto.x - bajo.x) * Math.sin(rumbo);
    const preferido = lateral > (a.radio + b.radio) / 2 ? -1 : 1;
    for (const lado of [preferido, -preferido]) {
      const refugio = this.apartadero(bajo, alto, rumbo, lado);
      if (!refugio) continue;
      bajo.cruce = { con: alto, rumbo, lado, reloj: TIEMPO_CESION, cede: true };
      alto.cruce = { con: bajo, rumbo: alto.intento!, lado, reloj: TIEMPO_CESION * 2, cede: false };
      alto.espera = bajo.espera = 0;
      alto.refugio = undefined;
      bajo.refugio = distancia(bajo, refugio) > .045 ? refugio : undefined;
      bajo.relojEvasion = TIEMPO_CESION;
      return;
    }
  }

  rutaSegura(puntos: PuntoXZ[], radio: number, zona?: string, holgura = .6) {
    if (!puntos.length) return [];
    const perfil: Perfil = { radio, holgura, zona };
    const ruta = [this.proyectar(puntos[0], perfil)];
    for (const destino of puntos.slice(1)) {
      const origen = ruta[ruta.length - 1];
      const fin = this.proyectar(destino, perfil);
      if (distancia(origen, fin) < .002) continue;
      if (this.tramo(origen, fin, perfil)) {
        ruta.push(fin);
        continue;
      }
      const desvio = this.buscarRuta({ ...perfil, ...origen }, fin);
      // Conservar únicamente aristas verificadas por el barrido estático.
      for (let i = 0; i < desvio.length;) {
        const anterior = ruta[ruta.length - 1];
        let siguiente = desvio.length - 1;
        while (siguiente > i && !this.tramo(anterior, desvio[siguiente], perfil)) siguiente--;
        if (!this.tramo(anterior, desvio[siguiente], perfil)) break;
        ruta.push(desvio[siguiente]);
        i = siguiente + 1;
      }
    }
    return ruta;
  }

  private libre(x: number, z: number, a: Perfil, moviles = false) {
    const radio = Math.max(a.radio + MARGEN, a.holgura ?? 0);
    for (const o of this.cercanos(x, z, radio, a)) {
      if (this.contacto(x, z, radio, o)) return false;
    }
    if (moviles) {
      for (const b of this.agentes) {
        if (a === b || !b.activo || this.seAtraviesan(a, b)) continue;
        if ((x - b.x) ** 2 + (z - b.z) ** 2 < (a.radio + MARGEN + b.radio) ** 2) return false;
      }
    }
    return true;
  }

  private proyectar(p: PuntoXZ, a: Perfil, moviles = false): PuntoXZ {
    let { x, z } = p;
    const radio = Math.max(a.radio + MARGEN, a.holgura ?? 0);
    for (let i = 0; i < 8; i++) {
      let corregido = false;
      for (const o of this.cercanos(x, z, radio, a)) {
        const salida = this.contacto(x, z, radio, o);
        if (!salida) continue;
        x += salida.x;
        z += salida.z;
        corregido = true;
      }
      if (!corregido) break;
    }
    if (this.libre(x, z, a, moviles)) return { x, z };
    // Un punto entre varios colliders superpuestos necesita buscar fuera de la unión.
    for (let r = .2; r <= 7; r += .2) {
      for (let i = 0; i < 24; i++) {
        const angulo = i * Math.PI / 12;
        x = p.x + r * Math.cos(angulo);
        z = p.z + r * Math.sin(angulo);
        if (this.libre(x, z, a, moviles)) return { x, z };
      }
    }
    return p;
  }

  private tramo(origen: PuntoXZ, fin: PuntoXZ, a: Perfil, moviles = false) {
    const dx = fin.x - origen.x, dz = fin.z - origen.z, radio = Math.max(a.radio + MARGEN, a.holgura ?? 0);
    for (const o of this.cercanos((fin.x + origen.x) / 2, (fin.z + origen.z) / 2, radio + Math.max(Math.abs(dx), Math.abs(dz)) / 2, a)) {
      const b = o.circulo;
      if (b ? segmentoCirculo(origen, dx, dz, b.x, b.z, a.radio + MARGEN + b.radio) : barridoCaja(origen, dx, dz, o.caja, radio)) return false;
    }
    if (moviles) for (const b of this.agentes) {
      if (b === a || !b.activo || this.seAtraviesan(a, b)) continue;
      const alcance = a.radio + MARGEN + b.radio, bx = b.x - origen.x, bz = b.z - origen.z;
      // Quien ya está en contacto puede dar pasos que lo alejen. Si no, ambos quedarían bloqueados.
      if (bx * bx + bz * bz < alcance * alcance && bx * dx + bz * dz <= 0) continue;
      if (segmentoCirculo(origen, dx, dz, b.x, b.z, alcance)) return false;
    }
    return true;
  }

  // A* local para rodear edificios, cercas y obstáculos cóncavos.
  private buscarRuta(a: Perfil & PuntoXZ, fin: PuntoXZ, esquivarMoviles = false) {
    const paso = .48;
    type Nodo = PuntoXZ & { ix: number; iz: number; coste: number; estimado: number; anterior?: Nodo };
    const inicio: Nodo = { x: a.x, z: a.z, ix: 0, iz: 0, coste: 0, estimado: distancia(a, fin) };
    const abiertos = [inicio];
    const costes = new Map([[0, 0]]);
    const ruta: PuntoXZ[] = [];
    let mejor = inicio;
    for (let visitados = 0; abiertos.length && visitados < 1150; visitados++) {
      let indice = 0;
      for (let i = 1; i < abiertos.length; i++) if (abiertos[i].estimado < abiertos[indice].estimado) indice = i;
      const [n] = abiertos.splice(indice, 1);
      if (distancia(n, fin) < distancia(mejor, fin)) mejor = n;
      if (distancia(n, fin) < 1.3 && this.tramo(n, fin, a, esquivarMoviles)) {
        mejor = n;
        ruta.push(fin);
        break;
      }
      for (const [dx, dz] of VECINOS) {
        const ix = n.ix + dx, iz = n.iz + dz;
        const k = clave(ix, iz), coste = n.coste + Math.hypot(dx, dz) * paso;
        if (coste >= (costes.get(k) ?? Infinity)) continue;
        const p = { x: inicio.x + ix * paso, z: inicio.z + iz * paso };
        if (!this.tramo(n, p, a, esquivarMoviles)) continue;
        costes.set(k, coste);
        abiertos.push({ ...p, ix, iz, coste, estimado: coste + distancia(p, fin), anterior: n });
      }
    }
    for (let n = mejor; n.anterior; n = n.anterior) ruta.push({ x: n.x, z: n.z });
    return ruta.reverse();
  }

  resolver(delta: number, inicializar: boolean | AgenteAldea = false) {
    const dt = Math.min(delta, .05);
    const activos = this.activos;
    activos.length = 0;
    for (const agente of this.agentes) if (agente.activo) activos.push(agente);
    activos.sort((a, b) => b.prioridad - a.prioridad);
    for (const a of activos) {
      const inicial = inicializar === true || inicializar === a;
      if (inicial || !this.libre(a.x, a.z, a)) {
        Object.assign(a, this.proyectar(inicial ? a.destino : a, a, true));
        a.ruta.length = 0;
        a.encuentro = a.refugio = a.cruce = undefined;
        a.velocidadActual = a.espera = 0;
        if (inicial) {
          a.stuckTimer = a.softPassTimer = 0;
          a.ancla = { x: a.x, z: a.z };
          a.intento = undefined;
          continue;
        }
      }
      if (dt <= 0) continue;
      if (a.velocidad <= 0) {
        a.intento = a.cruce = undefined;
        a.stuckTimer = a.softPassTimer = 0;
        continue;
      }
      const fin = this.libre(a.destino.x, a.destino.z, a) ? a.destino : this.proyectar(a.destino, a);
      this.vigilarAtasco(a, fin, dt);
      a.recalcular -= dt;
      a.pausaRodeo -= dt;
      if (a.ruta.length && distancia(a, a.ruta[a.ruta.length - 1]) < .035) a.ruta.length = 0;
      if (a.recalcular <= 0 && (!a.ruta.length || distancia(fin, a.ruta[a.ruta.length - 1]) > 1.6)) {
        a.recalcular = .65;
        if (this.tramo(a, fin, a)) a.ruta.length = 0;
        else a.ruta = this.buscarRuta(a, fin);
      }
      while (a.ruta.length > 1 && (distancia(a, a.ruta[0]) < .035 || this.tramo(a, a.ruta[1], a, true))) a.ruta.shift();
      const objetivoRuta = a.ruta[0] ?? fin;
      const rumbo = Math.atan2(objetivoRuta.z - a.z, objetivoRuta.x - a.x);
      a.intento = distancia(a, fin) > .1 ? rumbo : undefined;
      if (a.cruce) {
        const { con, rumbo: ida } = a.cruce;
        a.cruce.reloj -= dt;
        const superado = (con.x - a.x) * Math.cos(ida) + (con.z - a.z) * Math.sin(ida) < 0;
        if (superado || a.cruce.reloj <= 0 || !con.activo || this.seAtraviesan(a, con)) a.cruce = a.refugio = undefined;
      }
      if (!a.cruce && a.intento !== undefined) {
        const contrario = activos.find(b => {
          if (b === a || b.cruce || b.intento === undefined || this.seReunen(a, b) || this.seAtraviesan(a, b)) return false;
          const alcance = a.radio + b.radio;
          return distancia(a, b) < alcance + 1.3
            && Math.cos(b.intento - rumbo) < -.5
            && (b.x - a.x) * Math.cos(rumbo) + (b.z - a.z) * Math.sin(rumbo) > 0
            && Math.abs((b.z - a.z) * Math.cos(rumbo) - (b.x - a.x) * Math.sin(rumbo)) < alcance + MARGEN + HOLGURA_CRUCE;
        });
        if (contrario) this.iniciarCruce(a, contrario);
      }
      const mirada = a.orientacion?.rumbo ?? rumbo;
      const fx = Math.cos(rumbo), fz = Math.sin(rumbo);
      const miradaX = Math.cos(mirada), miradaZ = Math.sin(mirada);
      const frente = activos.find(b => {
        if (a === b || a.cruce?.con === b || a.softPassTimer > 0 || this.seReunen(a, b)) return false;
        const x = b.x - a.x, z = b.z - a.z, d = Math.hypot(x, z);
        if (b.pasoReservado && a.prioridad < PRIORIDAD_PRINCIPAL && b.orientacion && b.velocidadActual > .05) {
          const cos = Math.cos(b.orientacion.rumbo), sin = Math.sin(b.orientacion.rumbo);
          const llegada = -x * cos - z * sin;
          if (llegada > 0 && llegada < 2.8 && Math.abs(x * sin - z * cos) < a.radio + b.radio + .2) return true;
        }
        return !this.seAtraviesan(a, b) && d < Math.max(1.1, a.radio + b.radio + .3) && x * miradaX + z * miradaZ > .5 * d;
      });
      if (a.encuentro && (!a.encuentro.activo || (
        !frente && !a.refugio && distancia(a, a.encuentro) > (a.encuentro.pasoReservado ? 3 : 1.55)
      ))) {
        a.encuentro = undefined;
      }
      if (frente && !a.encuentro) {
        a.encuentro = frente;
        a.maniobraHecha = false;
        a.espera = !frente.pasoReservado && !a.cruce && activos.indexOf(a) > activos.indexOf(frente) ? ESPERA_PASO : 0;
      }
      if (a.refugio) {
        a.relojEvasion -= dt;
        if (a.relojEvasion <= 0 || distancia(a, a.refugio) < .045) a.refugio = undefined;
      }
      if (a.espera > 0) a.espera = Math.max(0, a.espera - dt);
      if (frente && !a.cruce && !a.refugio && !a.maniobraHecha && !a.espera) {
        const menor = activos.indexOf(a) > activos.indexOf(frente);
        const referencia = frente.pasoReservado ? frente.orientacion?.rumbo ?? rumbo : rumbo;
        const cruz = Math.cos(referencia) * (frente.z - a.z) - Math.sin(referencia) * (frente.x - a.x);
        const librePrimero = cruz >= 0 ? -1 : 1;
        for (const escala of frente.pasoReservado ? [1, -1] : [1, .44, -1, -.44]) {
          const lado = librePrimero * escala;
          const giro = referencia + Math.sign(lado) * Math.PI / 2;
          const ancho = Math.max(.9, a.radio + frente.radio + .12) * Math.abs(lado);
          const refugio = { x: a.x + Math.cos(giro) * ancho, z: a.z + Math.sin(giro) * ancho };
          if (!this.tramo(a, refugio, a, true)) continue;
          a.refugio = refugio;
          a.relojEvasion = MAX_AVOID_TIME;
          break;
        }
        a.maniobraHecha = true;
        // Si el paso solo admite una fila, quien tiene prioridad toma un rodeo que llegue al destino.
        if (!a.refugio && !menor) {
          const rodeo = this.buscarRuta(a, fin, true);
          if (rodeo.at(-1) === fin) {
            a.ruta = rodeo;
            a.recalcular = MAX_AVOID_TIME;
          }
        }
      }
      // Quien cede espera en su apartadero hasta que lo superan. Quien tiene prioridad nunca se detiene.
      const apartado = a.cruce?.cede && !a.refugio && this.faltaCruce(a, a.cruce.con, a.cruce.rumbo, a.cruce.lado) > 0;
      const objetivo = a.refugio ?? a.ruta[0] ?? fin;
      const restante = distancia(a, objetivo);
      const detenido = !a.refugio && (apartado || a.espera > 0 || (frente && frente.velocidad > 0 && frente.prioridad > a.prioridad && objetivo === fin && a.maniobraHecha && !this.tramo(a, { x: a.x + fx * .55, z: a.z + fz * .55 }, a, true)));
      let direccion = Math.atan2(objetivo.z - a.z, objetivo.x - a.x);
      if (a.cruce && !a.cruce.cede && restante > .6) {
        const falta = this.faltaCruce(a, a.cruce.con, a.cruce.rumbo, a.cruce.lado);
        const desvio = direccion + a.cruce.lado * limitar(falta, 0, .4);
        if (this.tramo(a, { x: a.x + Math.cos(desvio) * .5, z: a.z + Math.sin(desvio) * .5 }, a)) direccion = desvio;
      }
      const diferencia = a.orientacion ? Math.abs(anguloCorto(direccion - a.orientacion.rumbo)) : 0;
      const limite = a.refugio ? Math.max(1.3, a.velocidad) : a.velocidad;
      const velocidad = detenido || restante < .004 ? 0 : Math.min(limite, Math.max(.12, restante * 8), diferencia > .23 && (!a.cruce || a.cruce.cede) ? .18 : limite);
      a.velocidadActual += (velocidad - a.velocidadActual) * (1 - Math.exp(-dt * 16));
      if (velocidad === 0 && a.velocidadActual < .05) a.velocidadActual = 0;
      const paso = Math.min(restante, a.velocidadActual * dt);
      if (paso <= 0) continue;
      let punto = { x: a.x + paso * Math.cos(direccion), z: a.z + paso * Math.sin(direccion) };
      let libre = this.tramo(a, punto, a, true);
      if (!libre && !a.refugio && this.tramo(a, punto, a)) {
        // Solo estorba otro personaje: rodearlo pegado a él en vez de frenar en seco.
        for (const angulo of ABANICO) {
          const giro = direccion + angulo * (a.cruce?.lado ?? 1);
          const lateral = { x: a.x + paso * Math.cos(giro), z: a.z + paso * Math.sin(giro) };
          if (!this.tramo(a, lateral, a, true)) continue;
          punto = lateral;
          libre = true;
          break;
        }
      }
      if (!libre) {
        a.velocidadActual = 0;
        // El cálculo estático reinicia `recalcular`; este rodeo lleva su propia pausa para no quedarse sin turno.
        if (!a.refugio && a.pausaRodeo <= 0) {
          a.pausaRodeo = .5;
          const rodeo = this.buscarRuta(a, fin, true);
          if (rodeo.at(-1) === fin) {
            a.ruta = rodeo;
            a.recalcular = MAX_AVOID_TIME;
          }
        }
        continue;
      }
      if (a.orientacion && paso / dt > VELOCIDAD_MINIMA_GIRO) {
        const giro = anguloCorto(Math.atan2(punto.z - a.z, punto.x - a.x) - a.orientacion.rumbo);
        a.orientacion.rumbo += limitar(giro * (1 - Math.exp(-dt * 18)), -MAX_TURN_RATE * dt, MAX_TURN_RATE * dt);
      }
      Object.assign(a, punto);
    }
  }
}
