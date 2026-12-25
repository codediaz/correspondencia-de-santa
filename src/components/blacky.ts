import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import * as T from "three";

// Secciones del cuerpo a lo largo de Z, de la cola hacia la nariz.
// Cada anillo define profundidad, altura del centro, semiancho, semialto y tono.
type Seccion = [number, number, number, number, string?, number?];

export function crearBlacky(perro: T.Group, extras: (T.Material | T.BufferGeometry | T.Texture)[]) {
  const pelo = "#202126", sombra = "#15161a";
  const piel = new T.MeshPhongMaterial({
    vertexColors: true, specular: 0x3a4a66, shininess: 14, emissive: 0x0a0b10,
  });
  extras.push(piel);

  function grupo(padre: T.Object3D, x: number, y: number, z: number) {
    const g = new T.Group();
    g.position.set(x,y,z);
    padre.add(g);
    return g;
  }

  function perfil(padre: T.Object3D, secciones: Seccion[], canas = false) {
    const lados = canas ? 36 : 16;
    const vertices: number[] = [], colores: number[] = [], indices: number[] = [];
    const tono = new T.Color();
    secciones.forEach(([z,y,rx,ry,color = pelo,x = 0], fila) => {
      for (let i = 0; i < lados; i++) {
        const angulo = 2*Math.PI*i/lados;
        const vertical = Math.sin(angulo);
        vertices.push(x + rx*Math.cos(angulo), y + ry*vertical, z);
        tono.set(color);
        // Canas irregulares en los belfos. El puente del hocico conserva el pelo negro.
        if (canas && vertical < .48) {
          const mota = Math.sin(i*17.3 + fila*37.9);
          tono.multiplyScalar(1 + .21*mota);
        }
        colores.push(tono.r, tono.g, tono.b);
        if (fila) {
          const a = (fila-1)*lados+i, b = (fila-1)*lados+(i+1)%lados;
          indices.push(a,b,a+lados,b,b+lados,a+lados);
        }
      }
    });
    const geometria = new T.BufferGeometry();
    geometria.setAttribute("position", new T.Float32BufferAttribute(vertices,3));
    geometria.setAttribute("color", new T.Float32BufferAttribute(colores,3));
    geometria.setIndex(indices);
    geometria.computeVertexNormals();
    extras.push(geometria);
    const pieza = new T.Mesh(geometria, piel);
    padre.add(pieza);
    return pieza;
  }

  const esfera = new T.SphereGeometry(1,16,10);
  extras.push(esfera);
  const tonos = new Map<string,T.Material>();
  function piezaColor(forma: T.BufferGeometry, padre: T.Object3D, x: number, y: number, z: number,
    rx: number, ry: number, rz: number, color: string) {
    let material = tonos.get(color);
    if (!material) {
      material = color === "#fff4e2" ? new T.MeshBasicMaterial({color})
        : new T.MeshPhongMaterial({color, specular: 0x111114, shininess: 24});
      tonos.set(color,material);
      extras.push(material);
    }
    const pieza = new T.Mesh(forma, material);
    pieza.position.set(x,y,z);
    pieza.scale.set(rx,ry,rz);
    padre.add(pieza);
    return pieza;
  }

  const ovalo = piezaColor.bind(null, esfera);
  const torso = grupo(perro, 0, .74, 0);
  perfil(torso, [
    [-.71,0,0,0],[-.62,.005,.218,.23],[-.47,.005,.282,.3],
    [-.23,.027,.257,.268],[.04,-.003,.283,.304],[.31,-.033,.315,.355],
    [.5,-.026,.298,.343],[.64,.024,.208,.267],[.705,.07,0,0],
  ]);
  const cuelloBlacky = grupo(torso,0,0,.38);
  ovalo(cuelloBlacky,0,.236,.113,.251,.43,.246,pelo).rotation.x = .48;
  const formaBlacky = new RoundedBoxGeometry(1, 1, 1, 1, .32);
  extras.push(formaBlacky);
  piezaColor(formaBlacky, cuelloBlacky, 0, .23, .135, .58, .165, .54, "#ce2033").rotation.x = .42;
  piezaColor(formaBlacky, cuelloBlacky, 0, .24, .139, .59, .038, .55, "#ffe5b6").rotation.x = .42;
  piezaColor(formaBlacky, torso, .19, .04, .695, .17, .4, .095, "#ce2033").rotation.z = .24;
  piezaColor(formaBlacky, torso, .23, -.107, .7, .176, .045, .1, "#ffe5b6").rotation.z = .24;
  const cabeza = grupo(torso,0,.45,.66);
  perfil(cabeza, [
    [-.245,.012,0,0],[-.185,.029,.186,.205],[-.087,.039,.259,.253],
    [.034,.046,.287,.266],[.149,.025,.277,.246],[.217,.006,.243,.207],
    [.267,-.019,.195,.155],[.318,-.057,.159,.119],[.362,-.064,0,0],
  ]);
  perfil(cabeza, [
    [.166,-.059,0,0],[.23,-.046,.198,.14,"#2a2b2f"],
    [.285,-.043,.193,.132,"#393a3d"],[.315,-.049,.19,.123,"#505054"],
    [.344,-.053,.184,.114,"#636264"],[.372,-.057,.18,.109,"#747272"],
    [.402,-.058,.174,.108,"#858180"],[.432,-.057,.166,.106,"#898480"],
    [.46,-.052,.154,.099,"#747170"],[.49,-.043,.127,.079,"#585556"],
    [.508,-.037,.097,.066,"#373537"],[.526,-.039,0,0],
  ],true);
  ovalo(cabeza,0,.036,.374,.124,.052,.136,"#26262a").rotation.x = .18;
  ovalo(cabeza,0,.015,.508,.105,.065,.066,"#151519");
  const barbilla = grupo(cabeza,0,-.188,.16);
  perfil(barbilla, [
    [-.09,.05,0,0],[.01,.024,.183,.081],[.135,-.015,.145,.067,"#444247"],
    [.246,-.044,.119,.053,"#646165"],[.311,-.042,0,0],
  ]);
  ovalo(barbilla,0,.035,.144,.155,.074,.163,"#28171c").rotation.x = .22;
  const lengua = grupo(barbilla,0,.037,.186);
  perfil(lengua, [
    [-.034,0,0,0],[.028,0,.079,.027,"#bb5161"],[.099,-.011,.077,.029,"#da687c"],
    [.154,-.051,.072,.03,"#ea8294"],[.195,-.118,.058,.037,"#ef8da1"],
    [.211,-.14,.041,.027,"#ef8da1"],[.219,-.151,0,0,"#ef8da1"],
  ]);
  const ojos = grupo(cabeza,0,.076,.242);
  const brilloOjos = grupo(ojos,0,0,0);
  const orejas = [-1,1].map(lado => {
    ovalo(cabeza,lado*.052,.019,.563,.02,.014,.008,"#070708");
    const x = lado*.15;
    ovalo(ojos,x,0,0,.055,.046,.033,sombra);
    ovalo(ojos,x,0,.016,.041,.038,.028,"#97572b");
    ovalo(ojos,x,.006,.028,.031,.032,.024,"#190f0c");
    ovalo(brilloOjos,x-.011,.019,.05,.011,.011,.005,"#fff4e2");
    ovalo(cabeza,x,.147,.184,.081,.033,.043,"#323236").rotation.z = -lado*.19;
    const base = grupo(cabeza,lado*.213,.206,-.035);
    // Pliegue alto, borde ancho y punta redondeada que cae junto a la mejilla.
    const oreja = perfil(base, [
      [-.034,0,0,0],[0,0,.076,.105,pelo,lado*.025],
      [.064,-.012,.081,.141,pelo,lado*.079],[.156,-.034,.055,.125,sombra,lado*.111],
      [.257,-.064,.037,.079,sombra,lado*.128],[.319,-.078,.022,.04,sombra,lado*.152],
      [.341,-.083,0,0,sombra,lado*.164],
    ]);
    oreja.rotation.x = Math.PI/2;
    return base;
  });
  const cola = grupo(torso,0,.125,-.55);
  perfil(cola,[[-.425,0,0,0],[-.385,0,.062,.063],[-.16,0,.084,.087],[.018,0,.088,.088],[.09,0,0,0]]);
  const punta = grupo(cola,0,0,-.36);
  perfil(punta,[[-.5,.018,0,0],[-.433,.008,.035,.037],[-.19,0,.055,.057],[0,0,.066,.068],[.06,0,0,0]]);
  const patas = [-1,1].flatMap(lado => [-1,1].map(extremo => {
    const trasera = extremo < 0;
    const pata = grupo(perro,lado*.177,.665,extremo*.43);
    const rodilla = grupo(pata,0,-.325,0);
    const pie = grupo(rodilla,0,-.325,0);
    const muslo = perfil(pata, [
      [-.293,0,0,0],[-.194,0,.096,.124],[-.055,0,.128,trasera ? .202 : .147],
      [.076,0,.129,trasera ? .192 : .132],[.201,0,.096,trasera ? .136 : .103],
      [.309,0,.071,.08],[.359,0,.055,.052],[.386,0,0,0],
    ]);
    muslo.rotation.x = Math.PI/2;
    const segmento = perfil(rodilla, [
      [-.07,0,0,0],[-.026,0,.066,.07],[.066,0,.065,.068],
      [.207,0,.051,.054],[.295,0,.059,.062],[.35,0,0,0],
    ]);
    segmento.rotation.x = Math.PI/2;
    ovalo(pie,0,.006,.036,.078,.062,.116,sombra);
    return {pata,rodilla,pie,extremo,desfase:(lado < 0 ? .5 : 0) + (trasera ? 0 : .24)};
  }));
  return {patas,torso,cuelloBlacky,cabeza,ojos,brilloOjos,barbilla,lengua,orejas,cola,punta};
}
