import * as T from "three";

// El retrato ocupa el cielo de la escena. Su geometría es independiente del muñeco del taller.
export function santaHorizonte(cubo: T.BoxGeometry) {
  const cabeza = new T.Group();
  const materiales = new Map<number, T.MeshLambertMaterial>();
  function pieza(x: number, y: number, z: number, ancho: number, alto: number, fondo: number, color: number) {
    let material = materiales.get(color);
    if (!material) {
      material = new T.MeshLambertMaterial({
        color, stencilWrite: true, stencilRef: 1, stencilZPass: T.ReplaceStencilOp,
      });
      materiales.set(color, material);
    }
    const m = new T.Mesh(cubo, material);
    m.scale.set(ancho, alto, fondo);
    m.position.set(x, y, z);
    cabeza.add(m);
    return m;
  }

  const cejas: T.Mesh[] = [], mejillas: T.Mesh[] = [], bigote: T.Mesh[] = [];
  const ojos: T.Group[] = [];
  const nieve = 0xfff9ed, sombra = 0xc8d4e2, lana = 0xe7e9ed;
  // Frente y sienes. Las capas retroceden hacia las orejas.
  pieza(0, .418, 0, .77, .49, .54, 0xda886c);
  pieza(0, .432, .204, .687, .452, .234, 0xffbb8b);
  pieza(0, .614, .323, .688, .076, .02, 0xf2a878);
  pieza(0, .329, .311, .58, .138, .08, 0xffb17e);
  for (const lado of [-1, 1]) {
    pieza(lado * .393, .374, .09, .125, .158, .19, 0xf69b76);
    pieza(lado * .383, .451, .226, .098, .344, .15, lana);
    pieza(lado * .367, .29, .29, .102, .193, .127, nieve);
    pieza(lado * .253, .344, .322, .18, .099, .082, 0xffab80);
    mejillas.push(pieza(lado * .268, .344, .365, .113, .056, .017, 0xed806c));
    const ojo = new T.Group();
    ojo.position.set(lado * .16, .448, .326);
    cabeza.add(ojo);
    ojo.add(pieza(0, 0, 0, .078, .094, .044, 0x251e2a));
    ojo.add(pieza(-.014, .021, .024, .021, .023, .007, nieve));
    ojos.push(ojo);
    cejas.push(pieza(lado * .159, .542, .331, .121, .028, .047, nieve));
  }
  // La barba continúa bajo el bigote incluso cuando se eleva al sonreír.
  pieza(0, .144, .124, .772, .255, .45, sombra);
  pieza(0, .035, .19, .612, .26, .39, lana);
  pieza(0, -.064, .23, .414, .206, .35, nieve);
  pieza(0, .147, .324, .47, .237, .15, nieve);
  pieza(0, .212, .394, .39, .133, .056, nieve);
  // Un solo arco para que la sonrisa se lea como una boca cerrada.
  const arco = new T.QuadraticBezierCurve3(
    new T.Vector3(-.084, .032, 0), new T.Vector3(0, -.032, 0), new T.Vector3(.084, .032, 0),
  );
  const boca = new T.Mesh(new T.TubeGeometry(arco, 20, .011, 8, false),
    new T.MeshLambertMaterial({ color: 0x99494b, stencilWrite: true, stencilRef: 1, stencilZPass: T.ReplaceStencilOp }));
  boca.position.set(0, .174, .43);
  cabeza.add(boca);
  for (const lado of [-1, 1]) {
    pieza(lado * .349, .197, .312, .131, .171, .115, lana);
    pieza(lado * .283, .128, .355, .122, .217, .08, nieve);
    pieza(lado * .207, .041, .38, .122, .182, .063, lana);
    bigote.push(pieza(lado * .1, .272, .411, .21, .1, .118, nieve));
    pieza(lado * .219, .242, .396, .099, .082, .114, 0xfff6de);
    pieza(lado * .268, .212, .394, .058, .06, .075, lana);
  }
  pieza(0, .35, .379, .128, .105, .136, 0xfa9674);
  pieza(0, .331, .445, .161, .094, .091, 0xff9878);
  pieza(0, .37, .493, .094, .017, .006, 0xffc59e);

  // Gorro doblado y borde de lana con esquinas escalonadas.
  pieza(0, .699, 0, .936, .134, .653, lana);
  pieza(0, .698, .283, .821, .146, .21, nieve);
  pieza(0, .848, 0, .822, .197, .613, 0xae172b);
  pieza(-.027, .857, .26, .682, .18, .137, 0xcc2335);
  pieza(.036, .991, -.016, .721, .136, .537, 0xc52335);
  pieza(.116, 1.087, -.017, .523, .097, .421, 0xd72e3a);
  pieza(.28, 1.151, -.017, .287, .055, .296, 0xe03b43);
  pieza(.414, 1.073, .012, .148, .131, .29, 0xb91e30);
  pieza(.478, .988, .046, .106, .136, .223, 0x99192d);
  pieza(.515, .889, .097, .206, .156, .166, lana);
  pieza(.515, .889, .11, .15, .212, .17, nieve);
  pieza(.515, .889, .204, .145, .133, .05, nieve);
  cabeza.position.y = -.51;
  const luzGorro = new T.PointLight(0xffba65, .048, .64, 1);
  luzGorro.position.set(-.17, .71, .56);
  const luzBarba = new T.PointLight(0xffc16d, .06, .72, 1);
  luzBarba.position.set(.14, .065, .64);
  cabeza.add(luzGorro, luzBarba);
  return {
    cabeza,
    animar(t: number, escala: number, sonrisa: number, asentimiento: number) {
      cabeza.rotation.z = -.018 * sonrisa;
      cabeza.rotation.x = sonrisa * (.065 * asentimiento - .012);
      boca.scale.set(.92 + .08 * sonrisa, .78 + .42 * sonrisa, 1);
      cejas.forEach((ceja, i) => {
        const lado = i ? 1 : -1;
        ceja.position.y = .542 + .012 * sonrisa;
        ceja.rotation.z = -lado * .06 * sonrisa;
        mejillas[i].position.y = .344 + .023 * sonrisa;
        bigote[i].position.y = .272 + .025 * sonrisa;
        bigote[i].rotation.z = lado * .08 * sonrisa;
      });
      const ciclo = t % 13;
      const distancia = Math.min(...[3.1, 7.6, 11.2].map(instante => Math.abs(ciclo - instante)));
      const apertura = .08 + .92 * T.MathUtils.smoothstep(distancia, 0, .105);
      for (const ojo of ojos) ojo.scale.y = apertura * (1 - .1 * sonrisa);
      const brillo = 1 + .1 * Math.sin(t * 1.7);
      luzGorro.distance = .64 * escala;
      luzBarba.distance = .72 * escala;
      luzGorro.intensity = .082 * escala * brillo;
      luzBarba.intensity = .105 * escala * brillo;
    },
  };
}

// Niebla delante del mentón y detrás del globo. Se desvanece en los extremos.
export function nieblaPolar() {
  return new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { tiempo: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float tiempo;
      void main(){
        float x = vUv.x - .5;
        float onda = .032*sin(x*21.+tiempo*.4)+.018*cos(x*39.-tiempo*.6);
        float y = vUv.y + onda;
        float densidad = exp(-x*x*16.) * (1.-smoothstep(.3,.93,y)) * smoothstep(0.,.2,y);
        vec3 color = mix(vec3(.045,.19,.34),vec3(.22,.79,.72),smoothstep(.35,.84,y));
        gl_FragColor = vec4(color,densidad*.91);
        #include <colorspace_fragment>
      }`,
  }));
}
