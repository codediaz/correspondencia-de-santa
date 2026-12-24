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
  pasoReservado?: boolean;
  velocidadActual: number;
  encuentro?: AgenteAldea;
  refugio?: PuntoXZ;
  relojEvasion: number;
  espera: number;
  maniobraHecha: boolean;

};

type Perfil = Pick<AgenteAldea, "radio" | "zona" | "permitir" | "holgura">;

const CELDA = 2;
const MARGEN = .035;
const MAX_AVOID_TIME = 1.2;
const MAX_TURN_RATE = 8;
const ESPERA_PASO = .6;
const VELOCIDAD_MINIMA_GIRO = .05;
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
    const agente = { ...punto, radio, prioridad, velocidad, zona, activo: true, destino: { ...punto }, ruta: [], recalcular: 0, velocidadActual: 0, relojEvasion: 0, espera: 0, maniobraHecha: false };
    this.agentes.push(agente);
    return agente;
  }

  private *cercanos(x: number, z: number, radio: number, agente: Perfil) {
    for (let iz = Math.floor((z - radio) / CELDA); iz <= Math.floor((z + radio) / CELDA); iz++) {
      for (let ix = Math.floor((x - radio) / CELDA); ix <= Math.floor((x + radio) / CELDA); ix++) {
        for (const obstaculo of this.celdas.get(clave(ix, iz)) ?? []) {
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

  private pasoPrioritario(a: Perfil & Partial<Pick<AgenteAldea, "pasoReservado" | "prioridad">>, b: AgenteAldea) {
    return (a.pasoReservado && b.prioridad === 0) || (b.pasoReservado && a.prioridad === 0);
  }

  rutaSegura(puntos: PuntoXZ[], radio: number, zona?: string) {
    if (!puntos.length) return [];
    const perfil: Perfil = { radio, holgura: .6, zona };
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
        if (a === b || !b.activo || this.pasoPrioritario(a, b)) continue;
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
      if (b !== a && b.activo && !this.pasoPrioritario(a, b) && segmentoCirculo(origen, dx, dz, b.x, b.z, a.radio + MARGEN + b.radio)) return false;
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

  resolver(delta: number, inicial = false) {
    const dt = Math.min(delta, .05);
    const activos = this.agentes.filter(a => a.activo).sort((a, b) => b.prioridad - a.prioridad);
    for (const a of activos) {
      if (inicial || !this.libre(a.x, a.z, a)) {
        Object.assign(a, this.proyectar(inicial ? a.destino : a, a, true));
        a.ruta.length = 0;
        a.encuentro = a.refugio = undefined;
        a.velocidadActual = a.espera = 0;
        if (inicial) continue;
      }
      if (dt <= 0 || a.velocidad <= 0) continue;
      const fin = this.libre(a.destino.x, a.destino.z, a) ? a.destino : this.proyectar(a.destino, a);
      a.recalcular -= dt;
      if (a.ruta.length && distancia(a, a.ruta[a.ruta.length - 1]) < .035) a.ruta.length = 0;
      if (a.recalcular <= 0 && (!a.ruta.length || distancia(fin, a.ruta[a.ruta.length - 1]) > 1.6)) {
        a.recalcular = .65;
        a.ruta = this.tramo(a, fin, a) ? [] : this.buscarRuta(a, fin);
      }
      while (a.ruta.length > 1 && (distancia(a, a.ruta[0]) < .035 || this.tramo(a, a.ruta[1], a, true))) a.ruta.shift();
      const objetivoRuta = a.ruta[0] ?? fin;
      const rumbo = Math.atan2(objetivoRuta.z - a.z, objetivoRuta.x - a.x);
      const mirada = a.orientacion?.rumbo ?? rumbo;
      const fx = Math.cos(rumbo), fz = Math.sin(rumbo);
      const miradaX = Math.cos(mirada), miradaZ = Math.sin(mirada);
      const frente = activos.find(b => {
        if (a === b) return false;
        const x = b.x - a.x, z = b.z - a.z, d = Math.hypot(x, z);
        if (b.pasoReservado && a.prioridad === 0 && b.orientacion && b.velocidadActual > .05) {
          const cos = Math.cos(b.orientacion.rumbo), sin = Math.sin(b.orientacion.rumbo);
          const llegada = -x * cos - z * sin;
          if (llegada > 0 && llegada < 2.8 && Math.abs(x * sin - z * cos) < a.radio + b.radio + .2) return true;
        }
        return !this.pasoPrioritario(a, b) && d < 1.1 && x * miradaX + z * miradaZ > .5 * d;
      });
      if (a.encuentro && (!a.encuentro.activo || (
        !frente && !a.refugio && distancia(a, a.encuentro) > (a.encuentro.pasoReservado ? 3 : 1.55)
      ))) {
        a.encuentro = undefined;
      }
      if (frente && !a.encuentro) {
        a.encuentro = frente;
        a.maniobraHecha = false;
        a.espera = !frente.pasoReservado && activos.indexOf(a) > activos.indexOf(frente) ? ESPERA_PASO : 0;
      }
      if (a.refugio) {
        a.relojEvasion -= dt;
        if (a.relojEvasion <= 0 || distancia(a, a.refugio) < .045) a.refugio = undefined;
      }
      if (a.espera > 0) a.espera = Math.max(0, a.espera - dt);
      if (frente && !a.refugio && !a.maniobraHecha && !a.espera) {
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
        // Si el paso solo admite una fila, quien tiene prioridad toma un rodeo comprobado.
        if (!a.refugio && !menor) {
          const rodeo = this.buscarRuta(a, fin, true);
          if (rodeo.length) {
            a.ruta = rodeo;
            a.recalcular = MAX_AVOID_TIME;
          }
        }
      }
      const objetivo = a.refugio ?? a.ruta[0] ?? fin;
      const restante = distancia(a, objetivo);
      const detenido = !a.refugio && (a.espera > 0 || (frente && objetivo === fin && a.maniobraHecha && !this.tramo(a, { x: a.x + fx * .55, z: a.z + fz * .55 }, a, true)));
      const direccion = Math.atan2(objetivo.z - a.z, objetivo.x - a.x);
      const diferencia = a.orientacion ? Math.abs(anguloCorto(direccion - a.orientacion.rumbo)) : 0;
      const limite = a.refugio ? Math.max(1.3, a.velocidad) : a.velocidad;
      const velocidad = detenido || restante < .004 ? 0 : Math.min(limite, Math.max(.12, restante * 8), diferencia > .23 ? .18 : limite);
      a.velocidadActual += (velocidad - a.velocidadActual) * (1 - Math.exp(-dt * 16));
      if (velocidad === 0 && a.velocidadActual < .05) a.velocidadActual = 0;
      const paso = Math.min(restante, a.velocidadActual * dt);
      if (paso <= 0) continue;
      const punto = { x: a.x + paso * Math.cos(direccion), z: a.z + paso * Math.sin(direccion) };
      if (!this.tramo(a, punto, a, true)) {
        a.velocidadActual = 0;
        if (!a.encuentro && !a.refugio && a.recalcular <= 0) a.ruta = this.buscarRuta(a, fin, true);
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
