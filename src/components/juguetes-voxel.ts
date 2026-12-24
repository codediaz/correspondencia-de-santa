import * as T from "three";

// Catálogo de la galería de juguetes. Cada modelo es una lista de piezas; la escena las dibuja todas
// en unos pocos lotes instanciados. X sigue la marcha, Z mira a la sala e Y=0 es la superficie de la cinta.
// Límites para pasar por el túnel, el arco y la vitrina: alto .75, fondo ±.36 y largo ±.43.

export type Acabado = "mate" | "metal" | "luz";
type Eje = "x" | "y" | "z";
type Trio = [number, number, number];

export type PiezaJuguete = {
  cilindro: boolean;
  acabado: Acabado;
  /** Posición y giro dentro del juguete, sin la escala: así una pieza puede rotar sin deformarse. */
  base: T.Matrix4;
  escala: T.Vector3;
  color: T.Color;
  /** Giro continuo sobre su propio eje, en radianes por segundo. */
  giro?: [Eje, number];
};
export type Juguete = {
  piezas: PiezaJuguete[];
  /** Movimiento del conjunto sobre su bandeja, que no se mueve. */
  gesto?: "flota" | "gira" | "mira";
};

const ESCALA = .9, BANDEJA = .045;
const NOGAL = "#6a4029", ROBLE = "#a87546", ARCE = "#d3aa78", CREMA = "#efe3cd", GRAFITO = "#2c333d";
const LATON = "#c6924a", COBRE = "#b06a43", VINO = "#7b2433", ESMERALDA = "#1f6a50", VIDRIO = "#6b929b";
const CIAN = "#86ccd2", AMBAR = "#e9bd78";

function taller() {
  const piezas: PiezaJuguete[] = [];
  const raiz = new T.Object3D();
  raiz.scale.setScalar(ESCALA);
  let padre = raiz;
  function poner(cilindro: boolean, [x, y, z]: Trio, escala: Trio, giro: Trio, color: string, acabado: Acabado, gira?: [Eje, number]) {
    const pieza = new T.Object3D();
    pieza.position.set(x, y, z);
    pieza.rotation.set(...giro);
    padre.add(pieza);
    pieza.updateWorldMatrix(true, false);
    // Un grosor extra invisible, distinto en cada pieza, evita que dos caras a ras titilen.
    const extra = piezas.length * 7 % 19 * .0004;
    piezas.push({ cilindro, acabado, base: pieza.matrixWorld.clone(), escala: new T.Vector3(...escala).addScalar(extra), color: new T.Color(color), giro: gira });
  }
  return {
    piezas,
    caja(en: Trio, tamano: Trio, color: string, acabado: Acabado = "mate", giro: Trio = [0, 0, 0], gira?: [Eje, number]) {
      poner(false, en, tamano, giro, color, acabado, gira);
    },
    tubo(en: Trio, diametro: number, largo: number, eje: Eje, color: string, acabado: Acabado = "mate") {
      poner(true, en, [diametro, largo, diametro], eje === "x" ? [0, 0, Math.PI / 2] : eje === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0], color, acabado);
    },
    /** Las piezas creadas dentro quedan colocadas e inclinadas en conjunto. */
    dentro(en: Trio, giro: Trio, crear: () => void) {
      const grupo = new T.Object3D(), previo = padre;
      grupo.position.set(...en);
      grupo.rotation.set(...giro);
      padre.add(grupo);
      padre = grupo;
      crear();
      padre = previo;
    },
  };
}
type Banco = ReturnType<typeof taller>;

function locomotora({ caja, tubo }: Banco, color: string, franja: string) {
  caja([.01, .13, 0], [.7, .06, .22], GRAFITO);
  tubo([.09, .29, 0], .24, .4, "x", color);
  for (const x of [-.03, .19]) tubo([x, .29, 0], .255, .025, "x", LATON, "metal");
  tubo([.315, .29, 0], .25, .06, "x", GRAFITO);
  tubo([.35, .29, 0], .15, .025, "x", LATON, "metal");
  tubo([.23, .45, 0], .075, .13, "y", GRAFITO);
  tubo([.23, .525, 0], .12, .04, "y", COBRE, "metal");
  tubo([.07, .425, 0], .1, .08, "y", LATON, "metal");
  caja([-.22, .32, 0], [.24, .34, .29], color);
  caja([-.22, .2, 0], [.25, .035, .3], franja);
  caja([-.22, .38, 0], [.13, .12, .305], AMBAR, "luz");
  caja([-.22, .505, 0], [.33, .045, .36], CREMA);
  caja([.38, .1, 0], [.06, .07, .22], franja);
  for (const z of [-.15, .15]) {
    tubo([-.22, .14, z], .19, .045, "z", franja);
    for (const x of [.04, .22]) tubo([x, .115, z], .14, .045, "z", franja);
    caja([-.22, .14, z * 1.19], [.15, .022, .02], LATON, "metal", [0, 0, 0], ["z", -1.6]);
    caja([-.22, .14, z * 1.19], [.022, .15, .02], LATON, "metal", [0, 0, 0], ["z", -1.6]);
    for (const x of [.04, .22]) tubo([x, .115, z * 1.18], .05, .02, "z", LATON, "metal");
  }
}

function dron({ caja, tubo }: Banco) {
  tubo([0, .14, 0], .03, .22, "y", LATON, "metal");
  tubo([0, .056, 0], .16, .025, "y", LATON, "metal");
  caja([0, .32, 0], [.25, .1, .3], CREMA);
  caja([0, .38, 0], [.16, .035, .2], ESMERALDA);
  tubo([0, .31, .165], .1, .05, "z", GRAFITO);
  tubo([0, .31, .195], .055, .02, "z", CIAN, "luz");
  for (const lado of [-1, 1]) {
    caja([0, .325, 0], [.66, .035, .05], GRAFITO, "mate", [0, lado * Math.PI / 4, 0]);
    for (const z of [-.232, .232]) {
      tubo([lado * .232, .36, z], .075, .08, "y", COBRE, "metal");
      caja([lado * .232, .415, z], [.25, .012, .036], ROBLE, "mate", [0, lado * z * 3, 0], ["y", lado * z > 0 ? 9 : -9]);
    }
  }
}

function telescopio({ caja, tubo, dentro }: Banco) {
  for (const giro of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) dentro([0, .37, 0], [0, giro, 0], () => {
    caja([.085, -.165, 0], [.035, .37, .035], ROBLE, "mate", [0, 0, .45]);
    caja([.16, -.315, 0], [.05, .025, .045], LATON, "metal");
  });
  tubo([0, .385, 0], .09, .05, "y", LATON, "metal");
  tubo([0, .43, 0], .05, .06, "y", GRAFITO);
  dentro([0, .5, 0], [0, 0, .32], () => {
    tubo([.02, 0, 0], .125, .42, "x", LATON, "metal");
    tubo([.02, 0, 0], .14, .17, "x", NOGAL);
    tubo([.24, 0, 0], .16, .06, "x", COBRE, "metal");
    tubo([.272, 0, 0], .125, .012, "x", VIDRIO, "metal");
    tubo([-.225, 0, 0], .085, .09, "x", GRAFITO);
    tubo([-.28, 0, 0], .065, .03, "x", LATON, "metal");
  });
}

function robot({ caja, tubo }: Banco) {
  for (const lado of [-1, 1]) {
    caja([lado * .09, .085, .02], [.13, .08, .2], GRAFITO);
    tubo([lado * .09, .15, 0], .075, .07, "y", LATON, "metal");
    caja([lado * .2, .29, 0], [.07, .2, .11], CREMA);
    caja([lado * .2, .18, .01], [.075, .05, .115], ROBLE);
    tubo([lado * .195, .52, 0], .11, .045, "x", LATON, "metal");
  }
  caja([0, .29, 0], [.3, .22, .22], CREMA);
  caja([0, .3, .113], [.17, .11, .02], ROBLE);
  tubo([0, .3, .13], .06, .02, "z", LATON, "metal");
  tubo([0, .41, 0], .11, .045, "y", GRAFITO);
  caja([0, .52, 0], [.35, .19, .27], CREMA);
  caja([0, .525, .137], [.28, .1, .02], GRAFITO);
  caja([0, .525, .15], [.2, .032, .012], CIAN, "luz");
  tubo([0, .64, 0], .02, .06, "y", LATON, "metal");
  tubo([0, .68, 0], .05, .035, "y", VINO);
}

function cohete({ caja, tubo }: Banco) {
  tubo([0, .075, 0], .13, .06, "y", GRAFITO);
  tubo([0, .29, 0], .2, .36, "y", CREMA);
  tubo([0, .15, 0], .212, .06, "y", VINO);
  tubo([0, .445, 0], .212, .025, "y", LATON, "metal");
  [[.49, .18, .07], [.545, .135, .05], [.59, .09, .05]].forEach(([y, d, alto]) => tubo([0, y, 0], d, alto, "y", VINO));
  tubo([0, .645, 0], .03, .08, "y", LATON, "metal");
  tubo([0, .34, .095], .11, .03, "z", LATON, "metal");
  tubo([0, .34, .112], .075, .012, "z", CIAN, "luz");
  for (let i = 0; i < 4; i++) {
    const giro = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(giro), s = -Math.sin(giro);
    caja([c * .13, .17, s * .13], [.1, .13, .028], VINO, "mate", [0, giro, 0]);
    caja([c * .17, .1, s * .17], [.05, .11, .032], COBRE, "metal", [0, giro, 0]);
  }
}

function cajaMusical({ caja, tubo }: Banco) {
  caja([0, .215, 0], [.36, .3, .34], ARCE);
  for (const y of [.07, .375]) caja([0, y, 0], [.41, .04, .39], NOGAL);
  for (const x of [-.178, .178]) for (const z of [-.168, .168]) caja([x, .22, z], [.03, .27, .03], LATON, "metal");
  // Nota musical incrustada en el frente.
  caja([0, .22, .172], [.22, .2, .012], NOGAL);
  for (const x of [-.045, .045]) {
    caja([x + .018, .235, .181], [.016, .11, .012], LATON, "metal");
    caja([x, .175, .181], [.05, .038, .013], LATON, "metal");
  }
  caja([.018, .285, .181], [.106, .024, .014], LATON, "metal");
  // Manivela y pino giratorio.
  tubo([.21, .22, 0], .04, .06, "x", LATON, "metal");
  caja([.243, .22, 0], [.02, .17, .032], LATON, "metal", [0, 0, 0], ["x", 1.3]);
  tubo([0, .405, 0], .2, .025, "y", LATON, "metal");
  for (const [y, lado] of [[.455, .15], [.52, .11], [.58, .07]]) caja([0, y, 0], [lado, .065, lado], ESMERALDA, "mate", [0, y * 9, 0], ["y", .9]);
  caja([0, .635, 0], [.035, .045, .035], AMBAR, "luz", [0, 0, 0], ["y", .9]);
}

function consola({ caja, tubo, dentro }: Banco) {
  caja([0, .07, -.02], [.36, .05, .24], NOGAL);
  caja([0, .15, -.1], [.2, .2, .03], ROBLE, "mate", [-.2, 0, 0]);
  dentro([0, .085, .02], [-.2, 0, 0], () => {
    caja([0, .19, 0], [.62, .35, .045], GRAFITO);
    caja([0, .19, -.004], [.64, .37, .026], LATON, "metal");
    for (const lado of [-1, 1]) caja([lado * .25, .19, .012], [.105, .34, .048], ROBLE);
    caja([0, .19, .025], [.37, .29, .012], "#2f5a64", "luz");
    caja([0, .085, .032], [.37, .08, .008], "#4b7f63", "luz");
    caja([-.08, .15, .033], [.045, .06, .008], CREMA, "luz");
    caja([.11, .27, .033], [.05, .05, .008], AMBAR, "luz");
    tubo([-.25, .25, .045], .065, .03, "z", GRAFITO);
    caja([-.25, .13, .04], [.055, .02, .02], LATON, "metal");
    caja([-.25, .13, .04], [.02, .055, .021], LATON, "metal");
    tubo([.25, .25, .042], .04, .02, "z", VINO);
    tubo([.25, .17, .042], .04, .02, "z", LATON, "metal");
  });
}

function helicoptero({ caja, tubo }: Banco) {
  caja([.05, .28, 0], [.32, .2, .22], VINO);
  caja([.05, .215, 0], [.33, .03, .23], CREMA);
  caja([.225, .28, 0], [.09, .15, .19], VIDRIO, "metal");
  caja([.07, .32, .108], [.12, .09, .012], VIDRIO, "metal");
  caja([.07, .32, -.108], [.12, .09, .012], VIDRIO, "metal");
  caja([.03, .4, 0], [.2, .05, .14], CREMA);
  caja([-.23, .32, 0], [.28, .055, .055], CREMA);
  caja([-.36, .37, 0], [.055, .16, .03], VINO);
  caja([-.36, .38, .03], [.15, .018, .012], LATON, "metal", [0, 0, 0], ["z", 10]);
  tubo([.03, .455, 0], .035, .08, "y", LATON, "metal");
  tubo([.03, .5, 0], .075, .025, "y", COBRE, "metal");
  for (const giro of [0, Math.PI / 2]) caja([.03, .515, 0], [.66, .012, .042], GRAFITO, "mate", [0, giro, 0], ["y", 7]);
  for (const z of [-.11, .11]) {
    caja([.05, .065, z], [.4, .028, .03], LATON, "metal");
    for (const x of [-.05, .15]) caja([x, .13, z * .92], [.025, .12, .025], GRAFITO);
  }
}

function camara({ caja, tubo }: Banco) {
  caja([0, .22, 0], [.4, .25, .17], NOGAL);
  for (const y of [.085, .36]) caja([0, y, 0], [.43, .035, .19], LATON, "metal");
  tubo([0, .22, .1], .23, .06, "z", LATON, "metal");
  tubo([0, .22, .145], .19, .07, "z", GRAFITO);
  tubo([0, .22, .185], .2, .025, "z", COBRE, "metal");
  tubo([0, .22, .2], .13, .012, "z", VIDRIO, "metal");
  caja([-.02, .41, 0], [.13, .07, .12], ROBLE);
  caja([-.02, .41, .062], [.08, .04, .012], VIDRIO, "metal");
  tubo([-.16, .395, 0], .055, .04, "y", VINO);
  tubo([.15, .43, 0], .03, .12, "y", LATON, "metal");
  tubo([.15, .53, .015], .16, .035, "z", LATON, "metal");
  tubo([.15, .53, .034], .1, .014, "z", CREMA);
}

/** Diez juguetes en orden de salida: nunca coinciden dos iguales seguidos, tampoco al repetir la vuelta. */
export function catalogoJuguetes(): Juguete[] {
  return ([
    [banco => locomotora(banco, ESMERALDA, VINO)],
    [dron, "flota"],
    [telescopio, "mira"],
    [robot, "mira"],
    [cohete, "gira"],
    [cajaMusical],
    [consola],
    [banco => locomotora(banco, VINO, ESMERALDA)],
    [helicoptero, "flota"],
    [camara, "mira"],
  ] as [(banco: Banco) => void, Juguete["gesto"]?][]).map(([armar, gesto]) => {
    const banco = taller();
    armar(banco);
    return { piezas: banco.piezas, gesto };
  });
}

/** Bandeja de nogal con cantos de latón: asienta cada juguete en el carril. */
export function bandejaJuguete(): PiezaJuguete[] {
  const banco = taller();
  banco.caja([0, .026, 0], [.86, .034, .5], NOGAL);
  for (const x of [-.42, .42]) banco.caja([x, .03, 0], [.03, .038, .51], LATON, "metal");
  return banco.piezas;
}
export const ALTO_BANDEJA = BANDEJA * ESCALA;
