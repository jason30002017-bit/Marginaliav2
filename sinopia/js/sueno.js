// El sueño de Teo: la primera vez que se entra al estudio, Teo duerme flotando en un cielo onírico
// rodeado de frascos, galaxias, cristales y pinceles (Three.js, con profundidad real). La persona lo
// despierta tocándolo, el sueño estalla en pintura y empieza el diálogo con el Director Cookie.
// Todo el texto es constante del código. Sin innerHTML: solo createElement/textContent.
import { caminoMancha } from './intro.js';

const RUTA_THREE = '../../comun/vendor/three-0.187.0/build/three.module.js';
const PIGMENTOS = ['#2a4fd8', '#e0337a', '#f7b500', '#18b3a8', '#ff6b4a', '#8b5cf6'];
const A = (n) => `assets/${n}.webp`;

const TEO = {
  durmiendo: A('teo-durmiendo'), despierto: A('teo-despierto'), cerca: A('teo-cerca'), guino: A('teo-cerca-guino'),
  estirandose: A('teo-estirandose'), brazos: A('teo-brazos'), emocionado: A('teo-emocionado'),
  ojosCerrados: A('teo-ojos-cerrados'), sonriendo: A('teo-sonriendo'), suspirando: A('teo-suspirando'), triste: A('teo-triste'),
};
const DIR = { cerca: A('director-cerca'), sonriendo: A('director-sonriendo'), cuerpo: A('director-cuerpo') };
const OBJ = {
  paleta: A('sueno-paleta'), frascos: A('sueno-frascos'), galaxiaA: A('sueno-galaxia-a'), galaxiaB: A('sueno-galaxia-b'),
  estallidoA: A('sueno-estallido-a'), estallidoB: A('sueno-estallido-b'), manchaA: A('sueno-mancha-a'), manchaB: A('sueno-mancha-b'),
  ranita: A('ranita-sombrero'),
};

// El Director, fuera de cuadro, mientras Teo duerme.
const SUSURROS = [
  'Shh… Mira quién se quedó dormido otra vez.',
  '¿Me ayudas a despertarlo? Toca a Teo.',
];
// Teo despierta: acercamientos y estiramiento (solo él).
const DESPERTAR = [
  { teo: 'cerca', texto: 'Mmm… ¿quién apagó el cielo?' },
  { teo: 'guino', texto: 'Cinco minutitos más… estaba pintando una galaxia con los ojos cerrados.' },
  { teo: 'estirandose', texto: '¡Aaaah…! Bueno, bueno. Ya estoy despierto.' },
];
// Diálogo entre los dos. quien: 'teo' | 'dir' | 'ambos'.
const DIALOGO = [
  { quien: 'dir', dir: 'cuerpo', teo: 'suspirando', texto: '¡Teo! ¿Otra vez dormido en horario de estudio?' },
  { quien: 'teo', dir: 'cuerpo', teo: 'suspirando', texto: 'No estaba dormido, Director. Me estaba inspirando… con los ojos cerrados.' },
  { quien: 'dir', dir: 'cerca', teo: 'triste', texto: '¿Inspirando? ¡Tenemos visita! Llevo toda la mañana buscándote.' },
  { quien: 'teo', dir: 'cerca', teo: 'triste', texto: 'Perdón, Director…' },
  { quien: 'dir', dir: 'sonriendo', teo: 'triste', texto: 'Ay, muchacho… No hay quien te regañe en serio.' },
  { quien: 'ambos', dir: 'sonriendo', teo: 'emocionado', texto: '¡Ja, ja, ja!', risa: true },
  { quien: 'dir', dir: 'cuerpo', teo: 'ojosCerrados', texto: 'Te presento a Teo, el guía oficial de Sinopia. Te acompañará durante toda tu estadía.' },
  { quien: 'teo', dir: 'cuerpo', teo: 'brazos', texto: 'Soy el hermano gemelo de Lira. Ella es la ordenada de la familia… yo soy el relajado.' },
  { quien: 'teo', dir: 'sonriendo', teo: 'sonriendo', texto: 'Si me necesitas, estaré en una esquina del estudio. ¡Vamos a pintar algo!' },
];
const NOMBRES = { teo: 'Teo', dir: 'Director Cookie', ambos: 'Teo y el Director' };

// ---------- utilidades ----------
const rnd = (a, b) => a + Math.random() * (b - a);
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const imagen = (src, cls) => { const i = el('img', cls); i.src = src; i.alt = ''; i.decoding = 'async'; i.draggable = false; return i; };
const precargar = (srcs) => Promise.all(srcs.map((s) => { const i = new Image(); i.src = s; return i.decode().catch(() => {}); }));
const suaveIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const suaveO = (t) => 1 - Math.pow(1 - t, 3);

// ======================================================================
// Escena 3D: el sueño con profundidad (cerca, medio y fondo)
// ======================================================================
async function crear3D(lienzo, { reducido, pocos }) {
  let THREE, render;
  try {
    THREE = await import(RUTA_THREE);
    render = new THREE.WebGLRenderer({ canvas: lienzo, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (e) { return null; }
  if (!render.getContext()) return null;
  render.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  render.outputColorSpace = THREE.SRGBColorSpace;
  render.setClearColor(0x000000, 0);

  const escena = new THREE.Scene();
  escena.fog = new THREE.Fog(0xd9c6ee, 30, 78);
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
  const CAM_LEJOS = 50, CAM_SUENO = 21, CAM_CERCA = 7.5;
  cam.position.set(0, 0.8, reducido ? CAM_SUENO : CAM_LEJOS);
  escena.add(new THREE.HemisphereLight(0xfff3e8, 0xa98fe0, 1.7));
  const sol = new THREE.DirectionalLight(0xffffff, 1.5); sol.position.set(5, 9, 7); escena.add(sol);
  const contraluz = new THREE.DirectionalLight(0xff9ac0, 0.8); contraluz.position.set(-6, -3, -5); escena.add(contraluz);

  // texturas generadas en canvas: nube suave y punto de luz
  const texCanvas = (tam, pintar) => {
    const c = document.createElement('canvas'); c.width = c.height = tam;
    pintar(c.getContext('2d'), tam);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const texNube = texCanvas(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(0.45, 'rgba(255,248,252,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
  const texPunto = texCanvas(64, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });

  const cargador = new THREE.TextureLoader();
  const cargar = (src) => new Promise((res) => cargador.load(src, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, () => res(null)));
  const claves = ['durmiendo', 'despierto'];
  const [tDurm, tDesp, ...tObj] = await Promise.all([...claves.map((k) => cargar(TEO[k])), ...Object.values(OBJ).map(cargar)]);
  const T = {}; Object.keys(OBJ).forEach((k, i) => { T[k] = tObj[i]; });
  if (!tDurm) { render.dispose(); return null; }

  const plano = (t, alto, opac = 1) => {
    const m = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: opac });
    const s = new THREE.Sprite(m);
    const asp = t && t.image ? t.image.width / t.image.height : 1;
    s.scale.set(alto * asp, alto, 1);
    s.userData.base = s.scale.clone();
    return s;
  };

  // ---------- Teo, dormido sobre una nube ----------
  const ALTO_TEO = 5.2;
  const teo = plano(tDurm, ALTO_TEO);
  teo.material.rotation = 1.32;           // recostado en el aire (cabeza a la izquierda)
  teo.material.fog = false;
  teo.renderOrder = 5;
  const nube = new THREE.Group();
  [[0, -1.5, 7, 2.4], [-2.2, -1.2, 4.2, 1.9], [2.4, -1.35, 4.6, 2], [0.6, -1.9, 5.5, 1.6]].forEach(([x, y, w, h]) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texNube, transparent: true, depthWrite: false, opacity: 0.9, color: 0xfff0f6 }));
    s.position.set(x, y, -0.3); s.scale.set(w, h, 1); nube.add(s);
  });
  escena.add(nube, teo);

  // ---------- objetos del sueño ----------
  const vuelan = [];   // { obj, tipo: 'orbita'|'deriva', ... }
  const orbitar = (obj, r, y, { vel = rnd(0.05, 0.11), ang = rnd(0, 6.28), elip = 0.55, giro = rnd(-0.25, 0.25), by = rnd(0.2, 0.5) } = {}) => {
    vuelan.push({ obj, tipo: 'orbita', r, y, vel: vel * (Math.random() < 0.5 ? -1 : 1), ang, elip, giro, by, fase: rnd(0, 6.28) });
    escena.add(obj);
  };
  const derivar = (obj, x, y, z, { giro = rnd(-0.15, 0.15), by = rnd(0.2, 0.6), dx = rnd(-0.12, 0.12) } = {}) => {
    obj.position.set(x, y, z);
    vuelan.push({ obj, tipo: 'deriva', x, y, z, giro, by, dx, fase: rnd(0, 6.28) });
    escena.add(obj);
  };

  // fondo: galaxias y manchas grandes, lejos (la niebla las funde con el cielo)
  if (T.galaxiaA) derivar(plano(T.galaxiaA, 13, 0.95), -11, 5.5, -26, { giro: 0.035 });
  if (T.galaxiaB) derivar(plano(T.galaxiaB, 10, 0.9), 13, -3.5, -30, { giro: -0.04 });
  if (T.manchaA) derivar(plano(T.manchaA, 15, 0.42), 3, 9, -40, { giro: 0.01 });
  if (T.manchaB && !pocos) derivar(plano(T.manchaB, 16, 0.4), -14, -9, -44, { giro: -0.012 });

  // anillo alrededor de Teo: pasan por delante y por detrás de él
  if (T.frascos) orbitar(plano(T.frascos, 2.6), 6.4, 1.6, { ang: 0.4 });
  if (T.paleta) orbitar(plano(T.paleta, 2.1), 7.6, -1.9, { ang: 2.6 });
  if (T.ranita) orbitar(plano(T.ranita, 1.9), 5.4, 2.9, { ang: 4.4, vel: 0.08 });
  if (T.galaxiaB) orbitar(plano(T.galaxiaB, 2.4, 0.95), 8.6, 3.6, { ang: 5.4 });

  // cristales, gotas de pintura y pinceles en 3D
  const mats = PIGMENTOS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.18, metalness: 0.05, flatShading: true, transparent: true, opacity: 0.9, emissive: c, emissiveIntensity: 0.22 }));
  const matsGota = PIGMENTOS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.22, metalness: 0.0, emissive: c, emissiveIntensity: 0.12 }));
  const geoCristal = new THREE.OctahedronGeometry(1, 0);
  const perfil = [];
  for (let i = 0; i <= 24; i++) {
    const th = (i / 24) * Math.PI;
    perfil.push(new THREE.Vector2(0.52 * Math.sin(th) * Math.pow(Math.sin(th / 2), 1.1), Math.cos(th) * 0.95));
  }
  const geoGota = new THREE.LatheGeometry(perfil, 28);
  const cristal = (i, t = 1) => { const m = new THREE.Mesh(geoCristal, mats[i % mats.length]); m.scale.set(0.42 * t, 0.95 * t, 0.42 * t); return m; };
  const gota = (i, t = 1) => { const m = new THREE.Mesh(geoGota, matsGota[i % matsGota.length]); m.scale.setScalar(0.55 * t); return m; };
  const matMadera = new THREE.MeshStandardMaterial({ color: 0x9a6236, roughness: 0.55 });
  const matMetal = new THREE.MeshStandardMaterial({ color: 0xd7d2cc, roughness: 0.25, metalness: 0.8 });
  const geoMango = new THREE.CylinderGeometry(0.06, 0.085, 2.2, 12);
  const geoVirola = new THREE.CylinderGeometry(0.1, 0.07, 0.42, 14);
  const geoPelo = new THREE.ConeGeometry(0.11, 0.48, 14);
  const pincel = (i) => {
    const g = new THREE.Group();
    const mango = new THREE.Mesh(geoMango, matMadera); mango.position.y = -0.6;
    const virola = new THREE.Mesh(geoVirola, matMetal); virola.position.y = 0.68;
    const pelo = new THREE.Mesh(geoPelo, matsGota[i % matsGota.length]); pelo.position.y = 1.12;
    g.add(mango, virola, pelo); return g;
  };

  const nCrist = pocos ? 4 : 7, nGotas = pocos ? 5 : 9;
  for (let i = 0; i < nCrist; i++) orbitar(cristal(i, rnd(0.8, 1.3)), rnd(4.4, 9), rnd(-3.6, 4), { giro: rnd(0.4, 0.9) });
  for (let i = 0; i < nGotas; i++) orbitar(gota(i + 2, rnd(0.7, 1.2)), rnd(4, 8.5), rnd(-3.2, 3.6), { giro: rnd(0.3, 0.8) });
  for (let i = 0; i < 3; i++) orbitar(pincel(i * 2), rnd(5, 8), rnd(-2.6, 3), { giro: rnd(0.25, 0.5) });

  // primer plano: lo que la cámara atraviesa al acercarse (paralaje fuerte)
  const cercanos = [
    () => cristal(1, 1.6), () => gota(4, 1.5), () => pincel(3), () => cristal(3, 1.3), () => gota(0, 1.3),
    () => (T.frascos ? plano(T.frascos, 2.8) : gota(2)), () => cristal(5, 1.1), () => (T.paleta ? plano(T.paleta, 2.6) : gota(5)),
  ];
  const sitios = [[-6.5, 3.2, 31], [7, -3, 27], [-5.2, -4.4, 36], [6, 4.4, 40], [-3.8, 5.4, 44], [5.4, 1.8, 15], [-6.8, -2.2, 11], [-5, 2.2, 17]];
  (pocos ? sitios.slice(0, 5) : sitios).forEach(([x, y, z], i) => derivar(cercanos[i](), x, y, z, { giro: rnd(0.2, 0.5) }));

  // polvo de estrellas
  const N = pocos ? 140 : 280;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const paleta = ['#fff3b0', '#ffd1e8', '#c9d8ff', '#ffffff', '#ffe2c2'].map((c) => new THREE.Color(c));
  for (let i = 0; i < N; i++) {
    const r = rnd(6, 42), th = rnd(0, 6.28), ph = Math.acos(rnd(-1, 1));
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th); pos[i * 3 + 1] = r * Math.cos(ph) * 0.7; pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 8;
    const c = paleta[i % paleta.length]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const geoPolvo = new THREE.BufferGeometry();
  geoPolvo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geoPolvo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const polvo = new THREE.Points(geoPolvo, new THREE.PointsMaterial({ size: 0.42, map: texPunto, vertexColors: true, transparent: true, depthWrite: false, opacity: 0.95 }));
  escena.add(polvo);

  // ---------- bucle ----------
  let vel = reducido ? 0 : 1;             // multiplicador del movimiento del sueño
  let t = 0, previo = performance.now(), rafId = 0, vivo = true;
  let apuntar = { x: 0, y: 0 };
  const efimeros = new Set();             // { fn(dt) → true al terminar }
  let camObjetivoZ = cam.position.z, camDesdeZ = cam.position.z, camT = 1, camDur = 1;

  const ajustarTam = () => {
    const w = lienzo.clientWidth || innerWidth, h = lienzo.clientHeight || innerHeight;
    render.setSize(w, h, false);
    cam.aspect = w / h;
    cam.fov = cam.aspect < 0.8 ? 62 : 50;
    cam.updateProjectionMatrix();
  };
  ajustarTam();
  const ro = new ResizeObserver(ajustarTam); ro.observe(lienzo);
  const alMover = (e) => { apuntar = { x: (e.clientX / innerWidth - 0.5) * 2, y: (e.clientY / innerHeight - 0.5) * 2 }; };
  window.addEventListener('pointermove', alMover, { passive: true });

  function moverCamara(z, dur) { camDesdeZ = cam.position.z; camObjetivoZ = z; camT = 0; camDur = Math.max(0.001, dur); }
  if (!reducido) moverCamara(CAM_SUENO, 7.5);

  function cuadro(ahora) {
    const dt = Math.min(0.05, (ahora - previo) / 1000); previo = ahora;
    t += dt;
    const dtv = dt * vel;
    for (const v of vuelan) {
      if (v.muerto) continue;
      v.fase += dtv;
      if (v.tipo === 'orbita') {
        v.ang += v.vel * dtv;
        v.obj.position.set(Math.cos(v.ang) * v.r, v.y + Math.sin(v.fase * 0.7) * v.by, Math.sin(v.ang) * v.r * v.elip);
      } else {
        v.obj.position.set(v.x + Math.sin(v.fase * 0.3) * v.dx * 8, v.y + Math.sin(v.fase * 0.55) * v.by, v.z);
      }
      if (v.obj.isSprite) v.obj.material.rotation += v.giro * dtv * 0.3;
      else { v.obj.rotation.y += v.giro * dtv; v.obj.rotation.x += v.giro * 0.4 * dtv; }
    }
    // Teo respira y flota
    if (!teo.userData.despierto) {
      teo.position.y = Math.sin(t * 0.9) * 0.18 * vel;
      const res = 1 + Math.sin(t * 1.6) * 0.012 * vel;
      teo.scale.set(teo.userData.base.x * res, teo.userData.base.y / res, 1);
    }
    nube.position.y = teo.position.y * 0.6;
    polvo.rotation.y += dtv * 0.012;
    // cámara: acercamiento + leve vaivén que sigue al puntero
    if (camT < 1) { camT = Math.min(1, camT + dt / camDur); cam.position.z = camDesdeZ + (camObjetivoZ - camDesdeZ) * suaveIO(camT); }
    const vaiven = reducido ? 0 : 1;
    cam.position.x += ((Math.sin(t * 0.13) * 0.7 + apuntar.x * 0.9) * vaiven - cam.position.x) * Math.min(1, dt * 1.5);
    cam.position.y += ((0.8 + Math.sin(t * 0.17) * 0.35 - apuntar.y * 0.5) * vaiven + 0.8 * (1 - vaiven) - cam.position.y) * Math.min(1, dt * 1.5);
    cam.lookAt(0, 0.2, 0);
    for (const f of [...efimeros]) if (f(dt)) efimeros.delete(f);
    render.render(escena, cam);
  }
  const bucle = (ahora) => { if (!vivo) return; cuadro(ahora); rafId = requestAnimationFrame(bucle); };
  rafId = requestAnimationFrame(bucle);
  const alVisibilidad = () => {
    if (document.hidden) cancelAnimationFrame(rafId);
    else if (vivo) { previo = performance.now(); rafId = requestAnimationFrame(bucle); }
  };
  document.addEventListener('visibilitychange', alVisibilidad);

  // interpolación dentro del bucle
  const animar = (dur, fn, retraso = 0) => new Promise((res) => {
    let pasado = -retraso;
    const f = (dt) => { pasado += dt; if (pasado < 0) return false; const p = Math.min(1, pasado / dur); fn(p); if (p >= 1) { res(); return true; } return false; };
    efimeros.add(f);
    setTimeout(() => { if (efimeros.has(f)) { efimeros.delete(f); fn(1); res(); } }, (dur + retraso) * 1000 + 400);   // respaldo
  });

  // Dónde está Teo en pantalla (para el botón invisible, la pista y las «zzz»)
  const v3 = new THREE.Vector3();
  function proyectarTeo() {
    const r = lienzo.getBoundingClientRect();
    v3.copy(teo.position).project(cam);
    const x = r.left + (v3.x + 1) / 2 * r.width, y = r.top + (1 - v3.y) / 2 * r.height;
    const d = cam.position.distanceTo(teo.position);
    const alto = ALTO_TEO / (2 * d * Math.tan((cam.fov * Math.PI) / 360)) * r.height;
    // con Teo recostado, la cabeza queda a la izquierda y un poco arriba
    const ang = teo.material.rotation;
    return { x, y, alto, cabeza: { x: x - Math.sin(ang) * alto * 0.36, y: y - Math.cos(ang) * alto * 0.36 } };
  }

  // El despertar: Teo se endereza con un ojo abierto, todo se congela y estalla en pintura.
  async function despertar() {
    teo.userData.despierto = true;
    if (tDesp) { teo.material.map = tDesp; const asp = tDesp.image.width / tDesp.image.height; teo.userData.base.set(ALTO_TEO * asp * 0.92, ALTO_TEO * 0.92, 1); }
    const rot0 = teo.material.rotation, y0 = teo.position.y;
    await Promise.all([
      animar(reducido ? 0.01 : 0.55, (p) => {
        const k = suaveO(p);
        teo.material.rotation = rot0 * (1 - k);
        teo.position.y = y0 + Math.sin(p * Math.PI) * 0.6;
        teo.scale.copy(teo.userData.base);
      }),
      animar(reducido ? 0.01 : 0.45, (p) => { vel = (reducido ? 0 : 1) * (1 - p); }),
    ]);
    await new Promise((r) => setTimeout(r, reducido ? 60 : 380));   // el instante congelado
    // estallido: cada objeto se infla y revienta en una mancha de pintura
    const texSalp = [T.estallidoA, T.estallidoB, T.manchaA, T.manchaB].filter(Boolean);
    const lista = vuelan.filter((v) => !v.muerto);
    let n = 0;
    const proms = lista.map((v, i) => {
      const retraso = reducido ? 0 : 0.03 * i;
      const s0 = v.obj.scale.clone();
      if (texSalp.length && n < (pocos ? 8 : 14) && !reducido) {
        const s = plano(texSalp[n % texSalp.length], 0.5, 1);
        n++;
        s.material.rotation = rnd(0, 6.28);
        s.visible = false;
        escena.add(s);
        const tam = Math.max(2.2, Math.max(s0.x, s0.y) * (v.obj.isSprite ? 1.5 : 3.2));
        animar(0.9, (p) => {
          s.visible = true;
          s.position.copy(v.obj.position);
          const k = suaveO(p);
          s.scale.set(s.userData.base.x * (0.4 + k * tam * 2), s.userData.base.y * (0.4 + k * tam * 2), 1);
          s.material.opacity = p < 0.35 ? 1 : 1 - (p - 0.35) / 0.65;
        }, retraso + 0.12).then(() => { escena.remove(s); s.material.dispose(); });
      }
      return animar(reducido ? 0.2 : 0.28, (p) => {
        const k = p < 0.4 ? 1 + p * 0.5 : 1.2 * (1 - (p - 0.4) / 0.6);
        v.obj.scale.set(s0.x * k, s0.y * k, s0.z * k);
        if (v.obj.isSprite && reducido) v.obj.material.opacity = 1 - p;
      }, retraso).then(() => { v.obj.visible = false; v.muerto = true; });
    });
    animar(reducido ? 0.2 : 0.9, (p) => { polvo.material.opacity = 0.95 * (1 - p); nube.children.forEach((c) => { c.material.opacity = 0.9 * (1 - p); }); });
    if (!reducido) moverCamara(CAM_CERCA, 1.6);
    await Promise.all(proms);
    await new Promise((r) => setTimeout(r, reducido ? 100 : 900));
  }

  function destruir() {
    vivo = false;
    cancelAnimationFrame(rafId);
    ro.disconnect();
    window.removeEventListener('pointermove', alMover);
    document.removeEventListener('visibilitychange', alVisibilidad);
    escena.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
    render.dispose();
    try { render.forceContextLoss(); } catch (e) { /* nada */ }
  }

  return { proyectarTeo, despertar, destruir };
}

// ======================================================================
// Respaldo sin WebGL: el mismo sueño en 2D con perspectiva CSS
// ======================================================================
function crear2D(capa, { reducido }) {
  const caja = el('div', 's-plano2d');
  const objs = [
    [OBJ.galaxiaA, 8, 12, 34, -260], [OBJ.galaxiaB, 74, 58, 26, -200], [OBJ.frascos, 70, 14, 22, -40],
    [OBJ.paleta, 10, 66, 22, 30], [OBJ.ranita, 60, 74, 15, 60], [OBJ.manchaA, 30, -6, 40, -320],
  ].map(([src, x, y, w, z], i) => {
    const img = imagen(src, 's-obj2d');
    img.style.cssText = `left:${x}%;top:${y}%;width:${w}vmin;--z:${z}px;--d:${-i * 1.3}s`;
    caja.appendChild(img); return img;
  });
  const teo = imagen(TEO.durmiendo, 's-teo2d');
  caja.appendChild(teo);
  capa.appendChild(caja);
  return {
    proyectarTeo() {
      const r = teo.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, alto: r.width, cabeza: { x: r.left + r.width * 0.15, y: r.top + r.height * 0.3 } };
    },
    async despertar() {
      teo.src = TEO.despierto; teo.classList.add('despierto');
      const d = reducido ? 1 : 1;
      await Promise.all(objs.map((o, i) => o.animate([{ opacity: 1, transform: 'translateZ(var(--z)) scale(1)' }, { opacity: 0, transform: 'translateZ(var(--z)) scale(1.4)' }],
        { duration: reducido ? 250 : 420, delay: reducido ? 0 : i * 60 * d, fill: 'forwards' }).finished.catch(() => {})));
    },
    destruir() { caja.remove(); },
  };
}

// ======================================================================
// Orquestación
// ======================================================================
export function iniciarSueno({ alTerminar } = {}) {
  const raiz = document.getElementById('sueno');
  const html = document.documentElement;
  const reducido = html.dataset.movimiento === 'reducido';
  const pocos = html.dataset.efectos === 'no' || (navigator.hardwareConcurrency || 8) <= 4;
  let cancelada = false, terminada = false;
  const vivas = new Set();
  const esperas = [];

  const anim = (nodo, frames, opts = {}) => {
    if (cancelada || !nodo) return Promise.resolve();
    const a = nodo.animate(frames, { fill: 'forwards', easing: 'cubic-bezier(.3,.7,.2,1)', ...opts });
    vivas.add(a);
    const tope = new Promise((res) => setTimeout(res, (opts.duration || 0) + (opts.delay || 0) + 150));
    return Promise.race([a.finished, tope])
      .then(() => { try { a.finish(); a.commitStyles(); } catch (e) { /* nodo fuera */ } a.cancel(); }, () => {})
      .finally(() => vivas.delete(a));
  };
  const espera = (ms) => new Promise((res) => { if (cancelada) return res(); const t = setTimeout(res, ms); esperas.push([t, res]); });

  // ---------- estructura ----------
  raiz.replaceChildren();
  raiz.hidden = false;
  html.dataset.sueno = '';
  const pantallas = [...document.querySelectorAll('.pantalla')];
  pantallas.forEach((p) => { p.inert = true; });

  const cielo = el('div', 's-cielo');
  for (let i = 0; i < 4; i++) cielo.appendChild(el('i', 's-nube'));
  const dia = el('div', 's-dia');
  const lienzo = el('canvas', 's-3d'); lienzo.setAttribute('aria-hidden', 'true');
  const capa2d = el('div', 's-capa2d'); capa2d.setAttribute('aria-hidden', 'true');
  const zetas = el('div', 's-zetas'); zetas.setAttribute('aria-hidden', 'true');
  const pista = el('div', 's-pista'); pista.setAttribute('aria-hidden', 'true');
  const pistaTexto = el('span'); pistaTexto.textContent = 'Toca a Teo'; pista.appendChild(pistaTexto);
  const toque = el('button', 's-toque'); toque.type = 'button'; toque.setAttribute('aria-label', 'Despertar a Teo');
  const grano = el('div', 's-grano');

  // escenario del diálogo
  const escenario = el('div', 's-escenario');
  const tablado = el('div', 's-tablado');
  const imgTeo = imagen(TEO.cerca, 's-pj s-pj-teo');
  const imgDir = imagen(DIR.cuerpo, 's-pj s-pj-dir');
  tablado.append(imgTeo, imgDir);
  const salpicaduras = el('div', 's-salpicaduras'); salpicaduras.setAttribute('aria-hidden', 'true');
  tablado.prepend(salpicaduras);

  const burbuja = el('div', 'burbuja s-burbuja');
  burbuja.setAttribute('role', 'button'); burbuja.tabIndex = 0; burbuja.setAttribute('aria-label', 'Continuar el diálogo');
  const manchasB = el('div', 'burbuja-manchas'); manchasB.setAttribute('aria-hidden', 'true');
  [[-1.5, -6, 28, 3], [97.5, 84, 32, 1], [90, -4, 13, 2], [6, 92, 11, 4], [99, 30, 9, 0]].forEach(([x, y, tm, c], i) => {
    const s = sv('svg', { viewBox: '0 0 100 100' });
    s.appendChild(sv('path', { d: caminoMancha(50, 50, 38, 9, 0.42), fill: PIGMENTOS[c] }));
    if (tm > 20) s.appendChild(sv('circle', { cx: i ? 8 : 94, cy: i ? 14 : 88, r: 6, fill: PIGMENTOS[c] }));
    s.style.cssText = `left:${x}%;top:${y}%;width:${tm}px;height:${tm}px;margin:${-tm / 2}px 0 0 ${-tm / 2}px`;
    manchasB.appendChild(s);
  });
  const nombre = el('div', 'burbuja-nombre');
  const texto = el('p', 'burbuja-texto'); texto.setAttribute('aria-hidden', 'true');
  const vivo = el('p', 'solo-lector'); vivo.setAttribute('aria-live', 'polite');
  const sigue = el('span', 'burbuja-sigue'); sigue.setAttribute('aria-hidden', 'true');
  burbuja.append(manchasB, nombre, texto, vivo, sigue);
  escenario.append(tablado, burbuja);

  const saltarBtn = el('button', 'btn s-saltar'); saltarBtn.type = 'button'; saltarBtn.textContent = 'Saltar';
  raiz.append(cielo, dia, lienzo, capa2d, zetas, pista, toque, escenario, grano, saltarBtn);

  // ---------- diálogo ----------
  let completar = null, avanzar = null;
  function escribir(linea) {
    vivo.textContent = linea;
    sigue.classList.remove('lista');
    return new Promise((res) => {
      if (reducido || cancelada) { texto.textContent = linea; sigue.classList.add('lista'); return res(); }
      let i = 0, tm;
      const paso = () => {
        i++;
        texto.textContent = linea.slice(0, i);
        if (i >= linea.length) { completar = null; sigue.classList.add('lista'); return res(); }
        tm = setTimeout(paso, /[.,…!?:]/.test(linea[i - 1]) ? 190 : 26);
      };
      completar = () => { clearTimeout(tm); texto.textContent = linea; completar = null; sigue.classList.add('lista'); res(); };
      paso();
    });
  }
  const esperarToque = () => new Promise((res) => { if (cancelada) return res(); avanzar = res; });
  function alPulsar(e) {
    if (e.target.closest && e.target.closest('.s-saltar, .s-toque')) return;
    if (completar) return completar();
    if (avanzar) { const r = avanzar; avanzar = null; r(); }
  }
  function alTecla(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); saltar(); return; }
    if (!['Enter', ' ', 'ArrowRight'].includes(e.key)) return;
    if (e.target.closest && e.target.closest('.s-saltar, .s-toque')) return;
    e.preventDefault();
    alPulsar(e);
  }
  raiz.addEventListener('click', alPulsar);
  document.addEventListener('keydown', alTecla, true);

  async function decir(quien, linea, { enfasis = false } = {}) {
    nombre.textContent = NOMBRES[quien];
    burbuja.dataset.quien = quien;
    texto.classList.toggle('enfasis', enfasis);
    burbuja.classList.add('abierta');
    await escribir(linea);
    await esperarToque();
  }

  const POSES_TEO = TEO, POSES_DIR = DIR;
  function pose(img, src) {
    if (img.getAttribute('src') === src) return Promise.resolve();
    if (reducido) { img.src = src; return Promise.resolve(); }
    return anim(img, [{ opacity: 1 }, { opacity: 0.25 }], { duration: 110, easing: 'ease-in' })
      .then(() => { img.src = src; return img.decode().catch(() => {}); })
      .then(() => anim(img, [{ opacity: 0.25 }, { opacity: 1 }], { duration: 180 }));
  }

  function salpicar(n) {
    if (html.dataset.efectos === 'no') return;
    for (let i = 0; i < n; i++) {
      const s = sv('svg', { class: 'gota', viewBox: '0 0 100 100' });
      s.appendChild(sv('path', { d: caminoMancha(50, 50, 34, 9, 0.5), fill: PIGMENTOS[i % PIGMENTOS.length] }));
      const tam = rnd(14, 40), ang = rnd(0, Math.PI * 2), dist = rnd(30, 48);
      s.style.cssText = `width:${tam}px;height:${tam}px;left:calc(50% + ${Math.cos(ang) * dist}% - ${tam / 2}px);top:calc(50% + ${Math.sin(ang) * dist * 0.8}% - ${tam / 2}px)`;
      salpicaduras.appendChild(s);
      const g = rnd(-40, 40);
      anim(s, [{ transform: `scale(0) rotate(${g}deg)`, opacity: 1 }, { transform: `scale(1.15) rotate(${g}deg)`, opacity: 1, offset: 0.55 }, { transform: `scale(1) rotate(${g}deg)`, opacity: 0.7 }],
        { duration: reducido ? 1 : rnd(380, 600), delay: reducido ? 0 : i * 60, easing: 'cubic-bezier(.2,1.4,.4,1)' });
    }
  }

  // ---------- «zzz» y posición del botón sobre Teo ----------
  let mundo = null, seguir = 0, zT = 0, dormido = true;
  function seguirTeo() {
    if (!mundo || terminada) return;
    const p = mundo.proyectarTeo();
    const lado = Math.max(80, p.alto * 0.9);
    toque.style.cssText = `left:${p.x - lado / 2}px;top:${p.y - lado / 2}px;width:${lado}px;height:${lado}px`;
    pista.style.transform = `translate(${p.x}px,${p.y}px)`;
    pista.style.setProperty('--tam', `${lado}px`);
    zetas.style.transform = `translate(${p.cabeza.x}px,${p.cabeza.y}px)`;
    seguir = requestAnimationFrame(seguirTeo);
  }
  function soltarZeta() {
    if (!dormido || cancelada || reducido) return;
    const z = el('span', 's-zeta');
    z.textContent = 'z';
    z.style.setProperty('--x', `${rnd(-10, 14)}px`);
    z.style.setProperty('--s', rnd(0.8, 1.35).toFixed(2));
    z.style.color = PIGMENTOS[(zT++) % PIGMENTOS.length];
    zetas.appendChild(z);
    anim(z, [
      { opacity: 0, transform: 'translate(0,0) scale(calc(var(--s) * .5)) rotate(-10deg)' },
      { opacity: 1, transform: 'translate(calc(var(--x) * -1),-34px) scale(var(--s)) rotate(6deg)', offset: 0.35 },
      { opacity: 0, transform: 'translate(var(--x),-96px) scale(calc(var(--s) * 1.2)) rotate(-8deg)' },
    ], { duration: 2600, easing: 'linear', fill: 'none' }).then(() => z.remove());
    esperas.push([setTimeout(soltarZeta, 900), () => {}]);
  }

  // ---------- guion ----------
  let despertado = null;
  const tocado = new Promise((res) => { despertado = res; });
  toque.addEventListener('click', () => { if (despertado) { const r = despertado; despertado = null; r(); } });

  async function correr() {
    const ini = performance.now();
    mundo = await crear3D(lienzo, { reducido, pocos });
    if (!mundo) { lienzo.remove(); mundo = crear2D(capa2d, { reducido }); }
    if (cancelada) return;
    raiz.classList.add('listo');
    seguirTeo();
    soltarZeta();
    // primero se ve a Teo lejos; la cámara se acerca sola (unos 7 s)
    await espera(Math.max(0, (reducido ? 400 : 4200) - (performance.now() - ini)));
    if (despertado) {
      // el Director susurra fuera de cuadro; tocar a Teo en cualquier momento lo despierta
      burbuja.classList.add('susurro');
      const susurros = (async () => {
        for (const l of SUSURROS) { if (!despertado || cancelada) return; await decir('dir', l); }
        if (despertado && !cancelada) { burbuja.classList.remove('abierta'); pista.classList.add('visible'); }
      })();
      void susurros;
    }
    await tocado;
    if (cancelada) return;
    // despertar
    dormido = false;
    avanzar = null; completar = null;
    burbuja.classList.remove('abierta', 'susurro');
    pista.classList.remove('visible');
    toque.hidden = true;
    anim(zetas, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
    raiz.classList.add('despierto');
    await mundo.despertar();
    if (cancelada) return;
    cancelAnimationFrame(seguir);
    // amanece: el sueño se va y queda el estudio
    anim(dia, [{ opacity: 0 }, { opacity: 1 }], { duration: reducido ? 300 : 900 });
    await anim(raiz.querySelector('.s-3d') || capa2d, [{ opacity: 1 }, { opacity: 0 }], { duration: reducido ? 300 : 700 });
    mundo.destruir(); mundo = null;

    // acercamientos: Teo solo
    escenario.classList.add('visible', 'solo');
    imgDir.style.opacity = 0;
    imgTeo.src = TEO.cerca;
    await imgTeo.decode().catch(() => {});
    await anim(imgTeo, [{ opacity: 0, transform: 'scale(1.12)' }, { opacity: 1, transform: 'none' }], { duration: reducido ? 260 : 900, easing: 'cubic-bezier(.2,.8,.2,1)' });
    burbuja.dataset.cola = 'centro';
    for (const l of DESPERTAR) {
      if (cancelada) return;
      if (l.teo === 'estirandose') { escenario.classList.add('estira'); }
      await pose(imgTeo, POSES_TEO[l.teo]);
      if (l.teo === 'estirandose' && !reducido) anim(imgTeo, [{ transform: 'scaleY(.96)' }, { transform: 'scaleY(1.04) translateY(-2%)', offset: 0.6 }, { transform: 'none' }], { duration: 900, easing: 'ease-out' });
      await decir('teo', l.texto);
    }
    if (cancelada) return;
    // entra el Director
    burbuja.classList.remove('abierta');
    escenario.classList.remove('solo', 'estira');
    escenario.classList.add('duo');
    imgTeo.src = TEO.suspirando;
    await imgTeo.decode().catch(() => {});
    imgDir.style.opacity = '';
    salpicar(8);
    anim(imgTeo, [{ transform: 'translateX(18%)' }, { transform: 'none' }], { duration: reducido ? 1 : 520, easing: 'cubic-bezier(.2,1,.3,1)', fill: 'none' });
    await anim(imgDir, [{ opacity: 0, transform: 'translateX(40%) scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: reducido ? 260 : 620, easing: 'cubic-bezier(.2,1.2,.35,1)' });
    for (const l of DIALOGO) {
      if (cancelada) return;
      escenario.dataset.habla = l.quien;
      burbuja.dataset.cola = l.quien === 'teo' ? 'izq' : l.quien === 'dir' ? 'der' : 'centro';
      await Promise.all([pose(imgTeo, POSES_TEO[l.teo]), pose(imgDir, POSES_DIR[l.dir])]);
      escenario.classList.toggle('risa', !!l.risa);
      if (l.risa) salpicar(6);
      await decir(l.quien, l.texto, { enfasis: !!l.risa });
    }
    if (cancelada) return;
    await salir();
  }

  // Al final el Director se va y Teo se encoge hasta su esquina del estudio.
  async function salir() {
    burbuja.classList.remove('abierta');
    escenario.dataset.habla = 'ambos';
    const guia = document.getElementById('teoGuia');
    await anim(imgDir, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translate(30%,-12%) scale(.85) rotate(6deg)' }], { duration: reducido ? 200 : 520, easing: 'cubic-bezier(.5,0,.75,.4)' });
    if (guia && !reducido) {
      guia.hidden = false;
      const a = imgTeo.getBoundingClientRect(), b = guia.getBoundingClientRect();
      guia.hidden = true;
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height * 0.3);
      const k = b.width / Math.max(1, a.width);
      await Promise.all([
        anim(imgTeo, [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(${k})`, opacity: 0.2 }], { duration: 760, easing: 'cubic-bezier(.6,0,.3,1)' }),
        anim(dia, [{ opacity: 1 }, { opacity: 0 }], { duration: 760 }),
        anim(cielo, [{ opacity: 1 }, { opacity: 0 }], { duration: 600 }),
        anim(grano, [{ opacity: 1 }, { opacity: 0 }], { duration: 600 }),
      ]);
    } else {
      await anim(raiz, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 });
    }
  }

  function cerrar() {
    if (terminada) return;
    terminada = true;
    cancelAnimationFrame(seguir);
    for (const [t] of esperas) clearTimeout(t);
    document.removeEventListener('keydown', alTecla, true);
    raiz.removeEventListener('click', alPulsar);
    if (mundo) { mundo.destruir(); mundo = null; }
    raiz.replaceChildren();
    raiz.hidden = true;
    raiz.className = 'sueno';
    raiz.removeAttribute('style');
    delete html.dataset.sueno;
    pantallas.forEach((p) => { p.inert = false; });
    if (typeof alTerminar === 'function') alTerminar();
  }
  function saltar() {
    if (cancelada) return;
    cancelada = true;
    for (const a of vivas) { try { a.finish(); } catch (e) { /* nada */ } }
    for (const [t, res] of esperas) { clearTimeout(t); res(); }
    if (avanzar) avanzar();
    if (completar) completar();
    if (despertado) despertado();
    raiz.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.then(cerrar, cerrar);
    setTimeout(cerrar, 500);
  }
  saltarBtn.addEventListener('click', saltar);

  precargar([TEO.durmiendo, TEO.despierto, TEO.cerca]).then(correr).then(() => { if (!cancelada) cerrar(); }, () => cerrar());
  return { saltar };
}
