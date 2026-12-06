/* =====================================================================
   Lanzador de Marginalia: galaxia 3D onírica donde cada app es una estrella.
   Reglas (MARGINALIA-NO-TOCAR.txt §11):
   - Three.js se carga desde /comun/vendor (versión fijada), nunca desde CDN.
   - APPS es texto constante: nada del usuario entra al DOM ni a la escena.
   - El lanzador no lee ni escribe IndexedDB ni localStorage.
   - Sin eval, sin handlers inline; los textos entran con textContent.
   ===================================================================== */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ---------- apps del ecosistema (texto fijo) ---------- */
const APPS = Object.freeze([
  {
    id: 'marginalia', nombre: 'Marginalia', rol: 'Escritura',
    frase: 'Escribe tus libros, ordena la historia en la pizarra y practica con Clara y Lira.',
    color: '#1d5c3c', claro: '#9fe0b2', url: 'marginalia/', activa: true, arte: 'rana',
    radio: 4.4, angulo: 0.55, altura: 0.18,
  },
  {
    id: 'sinopia', nombre: 'Sinopia', rol: 'Dibujo',
    frase: 'El estudio del Director Cookie: pinta portadas, personajes y escenarios con todo el color.',
    color: '#b0482a', claro: '#ffbf8f', url: 'sinopia/', activa: true, arte: 'sinopia',
    radio: 6.3, angulo: 2.75, altura: -0.22,
  },
  {
    id: 'editor', nombre: 'Editor', rol: 'Edición de imágenes',
    frase: 'Capas, texto e imágenes para componer como en un taller.',
    color: '#8a4a3a', claro: '#ffc4a8', url: null, activa: false, arte: 'editor',
    radio: 5.5, angulo: 4.55, altura: 0.26,
  },
]);

/* Dibujos fijos para las tarjetas (constantes, sin datos de usuario). */
const ARTE_SVG = {
  cuarzo: `<svg class="figura" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="gq" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1e8ff"/><stop offset=".55" stop-color="#b89cff"/><stop offset="1" stop-color="#5b3f9e"/></linearGradient></defs><g fill="url(#gq)" stroke="#f6f0ff" stroke-opacity=".7" stroke-width="1.2" stroke-linejoin="round"><path d="M60 10 78 38 70 104 50 104 42 38Z"/><path d="M42 38 60 10 60 104 50 104Z" fill-opacity=".55"/><path d="M30 56 42 44 46 104 34 104 26 70Z" fill-opacity=".75"/><path d="M90 60 80 46 76 104 88 104 96 74Z" fill-opacity=".75"/></g></svg>`,
  editor: `<svg class="figura" viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke="#ffe1d2" stroke-width="2" stroke-linejoin="round"><rect x="22" y="30" width="58" height="46" rx="5" fill="#8a4a3a" fill-opacity=".55"/><rect x="34" y="42" width="58" height="46" rx="5" fill="#c27a5e" fill-opacity=".55"/><rect x="46" y="54" width="58" height="46" rx="5" fill="#ffc4a8" fill-opacity=".35"/><path d="M52 92 66 74 76 84 84 76 98 92"/><circle cx="88" cy="66" r="4"/></g></svg>`,
};

/* ---------- utilidades ---------- */
const $ = (s) => document.querySelector(s);
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tactil = matchMedia('(pointer: coarse)').matches;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function azar(semilla) { // mulberry32: generador reproducible para que la galaxia sea siempre la misma
  let s = semilla >>> 0;
  return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rnd = azar(20261205);
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * v); };

/* ---------- interfaz: botones accesibles y tarjeta ---------- */
const nav = $('#apps');
const canvas = $('#cielo');
const ancla = $('#ancla');
const tarjeta = $('#tarjeta');
const destello = $('#destello');
const pista = $('#pista');
if (tactil) pista.textContent = 'Desliza para girar el cielo · toca una estrella';

const botones = new Map();
const etiquetas = new Map(); // nombre tenue bajo cada estrella (texto fijo)
for (const app of APPS) {
  const el = document.createElement('span');
  el.className = 'etiqueta' + (app.activa ? '' : ' apagada');
  el.textContent = app.nombre;
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  etiquetas.set(app.id, el);
}
for (const app of APPS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = app.activa ? `Abrir ${app.nombre} (${app.rol})` : `${app.nombre} (${app.rol}): próximamente`;
  if (!app.activa) b.setAttribute('aria-disabled', 'true');
  b.addEventListener('click', () => { if (app.activa) entrar(app); else abrirTarjeta(app); });
  b.addEventListener('focus', () => { if (!document.body.classList.contains('sin-webgl')) abrirTarjeta(app); });
  nav.appendChild(b);
  botones.set(app.id, b);
}

let appTarjeta = null; // la app que muestra la tarjeta (sigue valiendo mientras se cierra)
function llenarTarjeta(app) {
  appTarjeta = app;
  tarjeta.style.setProperty('--app', app.color);
  tarjeta.style.setProperty('--app-claro', app.claro);
  $('#tRol').textContent = app.rol;
  $('#tNombre').textContent = app.nombre;
  $('#tFrase').textContent = app.frase;
  $('#tNota').textContent = app.activa ? '' : 'Aún en el taller';
  const abrir = $('#tAbrir');
  abrir.textContent = app.activa ? 'Abrir' : 'Próximamente';
  abrir.disabled = !app.activa;
  const arte = $('#tArte');
  arte.replaceChildren();
  if (app.arte === 'rana') {
    const img = document.createElement('img');
    img.src = 'assets/rana-crayon.png'; img.alt = ''; img.decoding = 'async';
    arte.appendChild(img);
  } else if (app.arte === 'sinopia') {
    const img = document.createElement('img');
    img.src = 'sinopia/assets/logo-cristal.webp'; img.alt = ''; img.decoding = 'async';
    img.className = 'cristal';
    arte.appendChild(img);
  } else if (ARTE_SVG[app.arte]) {
    arte.innerHTML = ARTE_SVG[app.arte]; // constante del código, nunca datos del usuario
  }
}

let actual = null;        // app con la tarjeta abierta
let sobreTarjeta = false;
let cierreT = 0;
let entrando = null;      // {app, t0, desde, mirarDesde}

function abrirTarjeta(app) {
  clearTimeout(cierreT);
  if (actual === app && tarjeta.classList.contains('abierta')) return;
  actual = app;
  llenarTarjeta(app);
  tarjeta.classList.remove('abierta');
  tarjeta.setAttribute('aria-hidden', 'false');
  colocarTarjeta(true);
  void tarjeta.offsetWidth; // reinicia la transición para que se despliegue de nuevo
  tarjeta.classList.add('abierta');
}
function cerrarTarjeta() {
  clearTimeout(cierreT);
  actual = null;
  tarjeta.classList.remove('abierta', 'siguiendo');
  tarjeta.setAttribute('aria-hidden', 'true');
}
function programarCierre(ms = 320) {
  clearTimeout(cierreT);
  cierreT = setTimeout(() => { if (!sobreTarjeta && !tarjeta.contains(document.activeElement)) cerrarTarjeta(); }, ms);
}
$('#tAbrir').addEventListener('click', () => { if (appTarjeta && appTarjeta.activa) entrar(appTarjeta); });
tarjeta.addEventListener('pointerenter', () => { sobreTarjeta = true; clearTimeout(cierreT); });
tarjeta.addEventListener('pointerleave', () => {
  sobreTarjeta = false;
  tarjeta.classList.remove('siguiendo');
  tarjeta.style.setProperty('--tx', '0deg'); tarjeta.style.setProperty('--ty', '0deg');
  if (!tactil) programarCierre();
});
tarjeta.addEventListener('pointermove', (e) => { // inclinación 3D siguiendo el puntero
  if (quieto || e.pointerType === 'touch') return;
  const r = tarjeta.getBoundingClientRect();
  const nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = ((e.clientY - r.top) / r.height) * 2 - 1;
  tarjeta.classList.add('siguiendo');
  tarjeta.style.setProperty('--ty', `${(nx * 9).toFixed(2)}deg`);
  tarjeta.style.setProperty('--tx', `${(-ny * 7).toFixed(2)}deg`);
  tarjeta.style.setProperty('--bx', `${((nx + 1) * 50).toFixed(1)}%`);
  tarjeta.style.setProperty('--by', `${((ny + 1) * 50).toFixed(1)}%`);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarTarjeta(); });
nav.addEventListener('focusout', (e) => { if (!tarjeta.contains(e.relatedTarget)) programarCierre(150); });

function respaldoSinWebGL() {
  document.body.classList.add('sin-webgl');
  pista.classList.add('fuera');
}

/* =====================================================================
   Escena
   ===================================================================== */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  respaldoSinWebGL();
  throw err;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 600);

/* Niveles de calidad: si el equipo no llega a ~45 fps se baja uno. */
const MAX_P = 150000;
const NIVELES = [
  { n: 45000, dpr: 1, bloom: false },
  { n: 85000, dpr: 1.5, bloom: true },
  { n: MAX_P, dpr: 2, bloom: true },
];
let nivel = (tactil || innerWidth < 700) ? 1 : 2;

const U = { // uniformes compartidos
  uTime: { value: 0 },
  uPix: { value: 1 },
  uScale: { value: 800 },
  uTw: { value: quieto ? 0 : 1 },
  uGain: { value: 1 },
};

/* ---------- texturas hechas en canvas (sin imágenes externas) ---------- */
function texturaBrillo(interior = 0.22) {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d'), g = cx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(interior, 'rgba(255,255,255,.32)');
  g.addColorStop(0.55, 'rgba(255,255,255,.07)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = g; cx.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(cv);
}
function texturaAnillo() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d'), g = cx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.72, 'rgba(255,255,255,0)');
  g.addColorStop(0.84, 'rgba(255,255,255,.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = g; cx.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(cv);
}
/* Nube de nebulosa: ruido fbm con deformación, enmascarado en círculo. Parece una mancha de acuarela. */
function texturaNube(semilla) {
  const r = azar(semilla), S = 192;
  const rejillas = [3, 6, 12, 24, 48].map((n) => { const g = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i < g.length; i++) g[i] = r(); return { n, g }; });
  const muestra = ({ n, g }, x, y) => {
    x = ((x % 1) + 1) % 1; y = ((y % 1) + 1) % 1;
    const fx = x * n, fy = y * n, ix = Math.min(n - 1, fx | 0), iy = Math.min(n - 1, fy | 0), tx = fx - ix, ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), w = n + 1;
    const a = g[iy * w + ix], b = g[iy * w + ix + 1], c = g[(iy + 1) * w + ix], d = g[(iy + 1) * w + ix + 1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const fbm = (x, y) => { let s = 0, p = 0.5; for (const rj of rejillas) { s += muestra(rj, x, y) * p; p *= 0.5; } return s / 0.97; };
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d'), img = cx.createImageData(S, S), d = img.data;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = i / S, y = j / S;
    const wx = x + 0.22 * (fbm(x + 0.31, y + 0.77) - 0.5), wy = y + 0.22 * (fbm(x + 0.53, y + 0.12) - 0.5);
    const n = fbm(wx, wy);
    const dx = x - 0.5, dy = y - 0.5, rr = Math.sqrt(dx * dx + dy * dy) * 2;
    const masc = Math.pow(clamp(1 - rr, 0, 1), 1.4);
    const a = clamp((n - 0.36) * 2.1, 0, 1) * masc;
    const k = (j * S + i) * 4;
    d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.round(a * 255);
  }
  cx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(cv);
}
function texturaFondo() {
  const W = 512, cv = document.createElement('canvas'); cv.width = cv.height = W;
  const cx = cv.getContext('2d');
  let g = cx.createRadialGradient(W * 0.5, W * 0.55, 0, W * 0.5, W * 0.55, W * 0.75);
  g.addColorStop(0, '#1b1440'); g.addColorStop(0.45, '#0e0b28'); g.addColorStop(1, '#050414');
  cx.fillStyle = g; cx.fillRect(0, 0, W, W);
  g = cx.createRadialGradient(W * 0.2, W * 0.25, 0, W * 0.2, W * 0.25, W * 0.5);
  g.addColorStop(0, 'rgba(80,40,110,.35)'); g.addColorStop(1, 'rgba(80,40,110,0)');
  cx.fillStyle = g; cx.fillRect(0, 0, W, W);
  g = cx.createRadialGradient(W * 0.85, W * 0.8, 0, W * 0.85, W * 0.8, W * 0.45);
  g.addColorStop(0, 'rgba(30,60,110,.3)'); g.addColorStop(1, 'rgba(30,60,110,0)');
  cx.fillStyle = g; cx.fillRect(0, 0, W, W);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
scene.background = texturaFondo();
const TEX_BRILLO = texturaBrillo();
const TEX_BRILLO_SUAVE = texturaBrillo(0.08);
const TEX_ANILLO = texturaAnillo();
const TEX_NUBES = [texturaNube(11), texturaNube(23), texturaNube(37), texturaNube(59)];

/* ---------- la galaxia ---------- */
const galaxia = new THREE.Group();
galaxia.rotation.z = 0.12; // un poco ladeada, menos simétrica
scene.add(galaxia);

const R_MAX = 9.5;
const BRAZOS = 4;
// Rotación diferencial: el centro gira un poco más rápido. La misma fórmula en el shader y en JS (estrellas-app, nubes).
const omega = (r) => 0.016 * (1 + 0.45 / (1 + r));

const PALETA = {
  nucleo: ['#ffe2b8', '#ffc27a', '#ff9f86', '#ffd0a0'].map((c) => new THREE.Color(c)),
  medio: ['#a98cff', '#f08cc0', '#ffa98f', '#8f7dff', '#d79bff'].map((c) => new THREE.Color(c)),
  borde: ['#5d6ff0', '#7f9bff', '#5ccfc4', '#a38bff', '#5258c8'].map((c) => new THREE.Color(c)),
};
const tomar = (arr) => arr[(rnd() * arr.length) | 0];
const tmpC = new THREE.Color();
function colorPara(r) {
  const t = clamp(r / R_MAX + gauss() * 0.1, 0, 1);
  if (t < 0.13) return tmpC.copy(tomar(PALETA.nucleo));
  if (t < 0.5) return tmpC.copy(tomar(PALETA.medio)).lerp(tomar(PALETA.nucleo), clamp((0.3 - t) * 2, 0, 0.6));
  return tmpC.copy(tomar(PALETA.borde)).lerp(tomar(PALETA.medio), clamp((0.7 - t) * 1.6, 0, 0.7));
}
// Radio con distribución de disco exponencial (más denso al centro)
const H = 2.9, F = 1 - Math.exp(-R_MAX / H);
const radioDisco = () => -Math.log(1 - rnd() * F) * H;

const VERT_GAL = /* glsl */`
  uniform float uTime, uPix, uScale, uTw;
  attribute vec3 aColor; attribute float aSize; attribute float aPhase;
  varying vec3 vColor; varying float vAlpha; varying float vRot; varying float vSeed;
  void main(){
    float r = position.x, th0 = position.z;
    float th = th0 + uTime * 0.016 * (1.0 + 0.45 / (1.0 + r));
    vec3 p = vec3(cos(th) * r, position.y, sin(th) * r);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.74 + 0.26 * sin(uTime * (0.5 + fract(aPhase * 7.31) * 2.2) + aPhase * 6.2831);
    vColor = aColor * mix(1.0, tw, uTw);
    float z = max(-mv.z, 0.05);
    gl_PointSize = clamp(aSize * uPix * uScale / z, 0.0, 90.0 * uPix);
    vAlpha = smoothstep(0.4, 2.0, z);
    vRot = aPhase * 6.2831 + th;
    vSeed = aPhase;
  }`;
/* Mancha de pincel: elipse rotada con borde irregular y un corazón brillante */
const FRAG_GAL = /* glsl */`
  uniform float uGain;
  varying vec3 vColor; varying float vAlpha; varying float vRot; varying float vSeed;
  void main(){
    vec2 uv = gl_PointCoord - 0.5;
    float c = cos(vRot), s = sin(vRot);
    uv = mat2(c, -s, s, c) * uv;
    uv.x *= 1.0 + 1.1 * fract(vSeed * 13.17);
    float d = length(uv) * 2.0;
    float a = atan(uv.y, uv.x);
    float borde = 1.0 + 0.14 * sin(a * 3.0 + vSeed * 20.0) + 0.09 * sin(a * 5.0 + vSeed * 41.0);
    float f = pow(clamp(1.0 - d / borde, 0.0, 1.0), 1.7);
    float nucleo = exp(-d * d * 16.0);
    float alfa = (f * 0.5 + nucleo * 0.85) * vAlpha;
    if (alfa < 0.004) discard;
    gl_FragColor = vec4(vColor * uGain, alfa);
  }`;
const FRAG_POLVO = /* glsl */`
  uniform float uGain;
  varying vec3 vColor; varying float vAlpha; varying float vRot; varying float vSeed;
  void main(){
    vec2 uv = gl_PointCoord - 0.5;
    float c = cos(vRot), s = sin(vRot);
    uv = mat2(c, -s, s, c) * uv; uv.x *= 1.6;
    float d = length(uv) * 2.0;
    float f = pow(clamp(1.0 - d, 0.0, 1.0), 2.0);
    float alfa = f * 0.32 * vAlpha;
    if (alfa < 0.004) discard;
    gl_FragColor = vec4(vColor, alfa);
  }`;

function crearParticulas(cuantas, generar) {
  const pos = new Float32Array(cuantas * 3), col = new Float32Array(cuantas * 3);
  const tam = new Float32Array(cuantas), fase = new Float32Array(cuantas);
  for (let i = 0; i < cuantas; i++) {
    const p = generar(i);
    pos[i * 3] = p.r; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.th;
    col[i * 3] = p.c.r * p.k; col[i * 3 + 1] = p.c.g * p.k; col[i * 3 + 2] = p.c.b * p.k;
    tam[i] = p.s; fase[i] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(tam, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(fase, 1));
  return g;
}

// Estrellas y luz de los brazos
const geoGal = crearParticulas(MAX_P, () => {
  const tipo = rnd();
  let r, th, y, s, k;
  if (tipo < 0.07) { // bulbo central
    r = Math.abs(gauss()) * 1.05;
    th = rnd() * 6.2831;
    y = gauss() * 0.42 * Math.exp(-r * 0.9);
    s = 0.05 + rnd() * 0.09; k = 0.16;
  } else if (tipo < 0.82) { // brazos espirales
    r = radioDisco() + 0.25;
    const brazo = (rnd() * BRAZOS) | 0;
    const ancho = 0.2 + 0.05 * r;
    th = brazo * (6.2831 / BRAZOS) + r * 0.62 + gauss() * ancho / Math.max(0.6, r) * 1.6;
    r += gauss() * 0.18;
    y = gauss() * (0.09 + 0.02 * r);
    const grande = rnd() < 0.14;
    s = grande ? 0.22 + rnd() * 0.32 : 0.04 + rnd() * 0.1;
    k = grande ? 0.1 : 0.26;
  } else if (tipo < 0.99) { // disco difuso entre los brazos
    r = radioDisco() * 1.08;
    th = rnd() * 6.2831;
    y = gauss() * 0.16;
    s = 0.05 + rnd() * 0.12; k = 0.1;
  } else { // estrellas brillantes sueltas: chispas para el bloom
    r = radioDisco() * 1.05;
    th = rnd() * 6.2831;
    y = gauss() * 0.14;
    s = 0.04 + rnd() * 0.05; k = 1.4;
    return { r, th, y, s, k, c: tmpC.set(rnd() < 0.5 ? '#eaf0ff' : '#fff0e0') };
  }
  return { r: Math.max(0.02, r), th, y, s, k, c: colorPara(r) };
});
const matGal = new THREE.ShaderMaterial({
  uniforms: U, vertexShader: VERT_GAL, fragmentShader: FRAG_GAL,
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
});
const puntosGal = new THREE.Points(geoGal, matGal);
puntosGal.frustumCulled = false;
galaxia.add(puntosGal);

// Polvo oscuro en el borde interior de cada brazo
const MAX_POLVO = 9000;
const colPolvo = new THREE.Color('#0a0618');
const geoPolvo = crearParticulas(MAX_POLVO, () => {
  const r = radioDisco() * 0.9 + 0.9;
  const brazo = (rnd() * BRAZOS) | 0;
  const th = brazo * (6.2831 / BRAZOS) + r * 0.62 - 0.22 + gauss() * 0.07;
  return { r, th, y: gauss() * 0.05, s: 0.35 + rnd() * 0.5, k: 1, c: colPolvo };
});
const puntosPolvo = new THREE.Points(geoPolvo, new THREE.ShaderMaterial({
  uniforms: U, vertexShader: VERT_GAL, fragmentShader: FRAG_POLVO,
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.NormalBlending,
}));
puntosPolvo.frustumCulled = false;
puntosPolvo.renderOrder = 2;
galaxia.add(puntosPolvo);

// Nebulosas: manchas de acuarela grandes y tenues que giran con los brazos
const nubes = [];
const COL_NUBES = ['#9b7cff', '#f08fc0', '#6f8cff', '#ffb38a', '#7fd6cf', '#c98bff'];
for (let i = 0; i < 46; i++) {
  const r = 1.2 + rnd() * 7.6;
  const brazo = (rnd() * BRAZOS) | 0;
  const th = brazo * (6.2831 / BRAZOS) + r * 0.62 + gauss() * 0.25;
  const m = new THREE.SpriteMaterial({
    map: tomar(TEX_NUBES), color: new THREE.Color(tomar(COL_NUBES)),
    transparent: true, opacity: 0.07 + rnd() * 0.1, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending, rotation: rnd() * 6.28,
  });
  const sp = new THREE.Sprite(m);
  const esc = 1.8 + rnd() * 3.4;
  sp.scale.set(esc, esc * (0.7 + rnd() * 0.5), 1);
  sp.renderOrder = 1;
  galaxia.add(sp);
  nubes.push({ sp, r, th, y: gauss() * 0.15 });
}
// Corazón luminoso
const nucleo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: TEX_BRILLO_SUAVE, color: new THREE.Color('#ffb98a'), transparent: true, opacity: 0.32,
  depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
}));
nucleo.scale.set(5.5, 5.5, 1);
galaxia.add(nucleo);

// Cielo lejano: estrellas en una esfera grande
{
  const N = 3200, pos = new Float32Array(N * 3), fase = new Float32Array(N), tam = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = rnd() * 2 - 1, a = rnd() * 6.2831, s = Math.sqrt(1 - u * u), R = 140 + rnd() * 60;
    pos[i * 3] = Math.cos(a) * s * R; pos[i * 3 + 1] = u * R; pos[i * 3 + 2] = Math.sin(a) * s * R;
    fase[i] = rnd(); tam[i] = 0.8 + Math.pow(rnd(), 6) * 2.6;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aPhase', new THREE.BufferAttribute(fase, 1));
  g.setAttribute('aSize', new THREE.BufferAttribute(tam, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float uTime, uPix, uTw; attribute float aPhase; attribute float aSize; varying float vA;
      void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        vA = mix(0.55, 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.4 + aPhase * 1.7) + aPhase * 40.0), 2.0), uTw);
        gl_PointSize = aSize * uPix * 1.6; }`,
    fragmentShader: /* glsl */`
      varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float f = exp(-d * d * 5.0);
        gl_FragColor = vec4(vec3(0.82, 0.84, 1.0), f * vA); }`,
  });
  const lejanas = new THREE.Points(g, m);
  lejanas.frustumCulled = false;
  lejanas.renderOrder = -1;
  scene.add(lejanas);
}

/* ---------- estrellas-app ---------- */
const estrellas = APPS.map((app) => {
  const g = new THREE.Group();
  const claro = new THREE.Color(app.claro), oscuro = new THREE.Color(app.color);
  const add = (map, color, op, esc, orden = 4, blending = THREE.AdditiveBlending) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity: op, depthWrite: false, depthTest: false, blending }));
    s.scale.set(esc, esc, 1); s.renderOrder = orden; g.add(s); return s;
  };
  const e = { app, g, pos: new THREE.Vector3(), pantalla: { x: -999, y: -999, ok: false, radio: 30 }, foco: 0 };
  if (app.id === 'marginalia') {
    // Pantano: una bruma verde oscura que tapa la galaxia detrás, y encima la estrella con luciérnagas
    e.bruma = add(TEX_NUBES[0], new THREE.Color('#04140b'), 0.9, 3.6, 3, THREE.NormalBlending);
    e.bruma2 = add(TEX_NUBES[1], oscuro, 0.7, 2.8, 3);
  }
  e.halo = add(TEX_BRILLO_SUAVE, oscuro, app.activa ? 0.95 : 0.7, app.activa ? 3.0 : 1.7);
  e.nucleo = add(TEX_BRILLO, claro, app.activa ? 1 : 0.6, app.activa ? 0.8 : 0.4, 5);
  e.anillo = add(TEX_ANILLO, claro, 0, 0.8, 5);
  if (!app.activa) e.nube = add(TEX_NUBES[3], new THREE.Color(app.claro), 0.16, 2.4, 3);
  if (app.id === 'marginalia') {
    const N = 70, base = new Float32Array(N * 3), fase = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = rnd() * 2 - 1, a = rnd() * 6.2831, s = Math.sqrt(1 - u * u), rr = 0.25 + Math.pow(rnd(), 0.7) * 0.85;
      base[i * 3] = Math.cos(a) * s * rr; base[i * 3 + 1] = u * rr * 0.55; base[i * 3 + 2] = Math.sin(a) * s * rr;
      fase[i] = rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(fase, 1));
    const luc = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        uniform float uTime, uPix, uScale, uTw; attribute float aPhase; varying float vA;
        void main(){
          float t = uTime * mix(0.0, 1.0, uTw) + aPhase * 50.0;
          vec3 p = position + vec3(sin(t * 0.7 + aPhase * 6.0), sin(t * 0.9 + aPhase * 9.0) * 0.6, cos(t * 0.6 + aPhase * 4.0)) * 0.16;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          vA = mix(0.7, pow(max(0.0, sin(t * (0.8 + aPhase) + aPhase * 20.0)), 3.0), uTw);
          gl_PointSize = clamp(0.07 * uPix * uScale / max(-mv.z, 0.1), 1.0, 26.0 * uPix);
        }`,
      fragmentShader: /* glsl */`
        varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float f = exp(-d * d * 6.0);
          gl_FragColor = vec4(vec3(0.85, 1.0, 0.55) * 1.6, f * vA); }`,
    }));
    luc.frustumCulled = false; luc.renderOrder = 6;
    g.add(luc);
  }
  galaxia.add(g);
  return e;
});

/* ---------- postproceso: bloom suave + grano, viñeta y aberración leve ---------- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.8, 0.16);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const PELICULA = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uGrano: { value: quieto ? 0.03 : 0.05 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uGrano; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 dir = vUv - 0.5; float d = length(dir);
      vec4 c = texture2D(tDiffuse, vUv);
      c.r = texture2D(tDiffuse, vUv + dir * 0.006 * d).r;
      c.b = texture2D(tDiffuse, vUv - dir * 0.006 * d).b;
      float g = h(floor(vUv * uRes) + fract(uTime * 7.0) * 113.0) - 0.5;
      c.rgb += g * uGrano;
      c.rgb *= mix(0.5, 1.0, smoothstep(0.95, 0.28, d));
      gl_FragColor = c;
    }`,
};
const pelicula = new ShaderPass(PELICULA);
composer.addPass(pelicula);

/* ---------- cámara orbital con inercia ---------- */
const cam = {
  th: 0.35, ph: 1.02, zoom: 1,          // estado actual
  thT: 0.35, phT: 1.02, zoomT: 1,      // objetivo
  base: 15, mira: new THREE.Vector3(), paralaje: new THREE.Vector2(), paralajeT: new THREE.Vector2(),
};
let intro = quieto ? 1 : 0; // 0→1: la cámara llega desde lejos al cargar

function radioBase() {
  const a = innerWidth / innerHeight;
  return a >= 1 ? 17 : lerp(17, 25, clamp((1 - a) / 0.55, 0, 1));
}

function aplicarNivel() {
  const nv = NIVELES[nivel];
  geoGal.setDrawRange(0, nv.n);
  geoPolvo.setDrawRange(0, Math.round(MAX_POLVO * nv.n / MAX_P));
  U.uGain.value = 0.8 * Math.pow(MAX_P / nv.n, 0.8); // menos partículas → cada una un poco más brillante
  const dpr = Math.min(devicePixelRatio || 1, nv.dpr);
  renderer.setPixelRatio(dpr);
  composer.setPixelRatio(dpr);
  U.uPix.value = dpr;
  redimensionar();
}
function redimensionar() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  U.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  pelicula.uniforms.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
  cam.base = radioBase();
}
addEventListener('resize', redimensionar);

/* ---------- puntero: arrastrar, acercar, tocar ---------- */
const punteros = new Map();
let arrastre = null;      // {x, y, movido}
let pellizco = 0;
let interactuo = false;

function buscarEstrella(x, y) {
  let mejor = null, dmin = Infinity;
  for (const e of estrellas) {
    if (!e.pantalla.ok) continue;
    const d = Math.hypot(e.pantalla.x - x, e.pantalla.y - y);
    if (d < Math.max(e.pantalla.radio, tactil ? 40 : 30) && d < dmin) { dmin = d; mejor = e; }
  }
  return mejor;
}
function primeraInteraccion() {
  if (interactuo) return;
  interactuo = true;
  setTimeout(() => pista.classList.add('fuera'), 2500);
}

canvas.addEventListener('pointerdown', (e) => {
  if (entrando) return;
  primeraInteraccion();
  try { canvas.setPointerCapture(e.pointerId); } catch { /* algunos navegadores no capturan; seguimos igual */ }
  punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (punteros.size === 1) arrastre = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, movido: false, tipo: e.pointerType };
  if (punteros.size === 2) {
    const [a, b] = [...punteros.values()];
    pellizco = Math.hypot(a.x - b.x, a.y - b.y);
    if (arrastre) arrastre.movido = true;
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (entrando) return;
  if (e.pointerType === 'mouse') {
    cam.paralajeT.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  }
  if (punteros.has(e.pointerId)) punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (punteros.size === 2) {
    const [a, b] = [...punteros.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pellizco > 0) cam.zoomT = clamp(cam.zoomT * (pellizco / d), 0.5, 1.7);
    pellizco = d;
    return;
  }
  if (arrastre && punteros.has(e.pointerId)) {
    const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
    if (!arrastre.movido && Math.hypot(e.clientX - arrastre.x0, e.clientY - arrastre.y0) > 6) {
      arrastre.movido = true;
      canvas.classList.add('arrastre');
    }
    if (arrastre.movido) {
      cam.thT -= dx * 0.0055;
      cam.phT = clamp(cam.phT - dy * 0.0045, 0.3, 1.45);
    }
    arrastre.x = e.clientX; arrastre.y = e.clientY;
    return;
  }
  // ratón sin arrastrar: hover sobre estrellas
  if (e.pointerType === 'mouse') {
    const hit = buscarEstrella(e.clientX, e.clientY);
    canvas.classList.toggle('sobre', !!hit);
    if (hit) { clearTimeout(cierreT); if (actual !== hit.app) abrirTarjeta(hit.app); }
    else if (actual && !sobreTarjeta) programarCierre();
  }
});
function soltar(e) {
  if (!punteros.has(e.pointerId)) return;
  punteros.delete(e.pointerId);
  if (punteros.size < 2) pellizco = 0;
  if (punteros.size > 0) return;
  canvas.classList.remove('arrastre');
  const a = arrastre; arrastre = null;
  if (!a || a.movido || e.type === 'pointercancel' || entrando) return;
  // toque o clic sin arrastre
  const hit = buscarEstrella(e.clientX, e.clientY);
  if (!hit) { cerrarTarjeta(); return; }
  if (a.tipo === 'mouse') { if (hit.app.activa) entrar(hit.app); else abrirTarjeta(hit.app); }
  else if (actual === hit.app && hit.app.activa) entrar(hit.app);
  else abrirTarjeta(hit.app);
}
canvas.addEventListener('pointerup', soltar);
canvas.addEventListener('pointercancel', soltar);
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { cam.paralajeT.set(0, 0); if (actual && !sobreTarjeta) programarCierre(); } });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  primeraInteraccion();
  cam.zoomT = clamp(cam.zoomT * (1 + clamp(e.deltaY, -120, 120) * 0.0012), 0.5, 1.7);
}, { passive: false });

/* ---------- colocar la tarjeta junto a su estrella ---------- */
function colocarTarjeta(nueva) {
  if (!actual) return;
  const e = estrellas.find((s) => s.app === actual);
  const w = tarjeta.offsetWidth || 272, h = tarjeta.offsetHeight || 330;
  const vw = innerWidth, vh = innerHeight;
  let x, y;
  if (vw <= 640) { // móvil: abajo y centrada
    ancla.classList.add('abajo');
    x = (vw - w) / 2;
    y = vh - h - Math.max(22, 18 + (parseFloat(getComputedStyle(document.body).paddingBottom) || 0));
    if (nueva) { tarjeta.style.setProperty('--ox', '50%'); tarjeta.style.setProperty('--giro', '0deg'); tarjeta.style.setProperty('--rx', '-70deg'); }
  } else {
    ancla.classList.remove('abajo');
    const px = e.pantalla.ok ? e.pantalla.x : vw / 2, py = e.pantalla.ok ? e.pantalla.y : vh / 2;
    const derecha = px + 40 + w < vw - 16 || px < vw / 2;
    x = derecha ? px + 40 : px - 40 - w;
    y = clamp(py - h * 0.38, 16, vh - h - 16);
    x = clamp(x, 12, vw - w - 12);
    if (nueva) {
      tarjeta.style.setProperty('--ox', derecha ? '0%' : '100%');
      tarjeta.style.setProperty('--giro', derecha ? '-80deg' : '80deg');
      tarjeta.style.setProperty('--rx', '0deg');
    }
  }
  ancla.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
}

/* ---------- entrar a una app: la cámara vuela hacia la estrella ---------- */
const DUR_VUELO = quieto ? 0.25 : 1.25;
function entrar(app) {
  if (entrando || !app.activa || !app.url) return;
  const e = estrellas.find((s) => s.app === app);
  cerrarTarjeta();
  entrando = { app, e, t: 0, desde: camera.position.clone(), mira: cam.mira.clone() };
  destello.style.setProperty('--app', app.color);
  destello.style.setProperty('--app-claro', app.claro);
}
addEventListener('pageshow', (ev) => { // al volver con «atrás», el lanzador queda como estaba
  if (ev.persisted) { entrando = null; destello.style.opacity = '0'; bloom.strength = 0.6; cam.zoomT = 1; }
});

/* ---------- bucle ---------- */
let tPrev = performance.now();
let tGal = 40; // empieza con la galaxia ya girada un poco
let corriendo = true;
const medidor = { desde: 1.2, hasta: 3.7, cuadros: 0, t: 0, bajadas: 0 };
const vtmp = new THREE.Vector3(), vtmp2 = new THREE.Vector3();
const facil = (t) => 1 - Math.pow(1 - t, 3);
const facilEntrada = (t) => t * t * (3 - 2 * t);

function posEstrella(app, t, out) {
  const th = app.angulo + t * omega(app.radio);
  return out.set(Math.cos(th) * app.radio, app.altura, Math.sin(th) * app.radio);
}

// Pide el siguiente cuadro. Si el navegador no entrega requestAnimationFrame (vistas incrustadas,
// ventanas tapadas en algunos sistemas), un temporizador sigue dibujando para que la galaxia no quede en negro.
function pedirCuadro(fn) {
  let hecho = false, t = 0;
  const una = (ahora) => { if (hecho) return; hecho = true; clearTimeout(t); fn(ahora); };
  requestAnimationFrame(una);
  t = setTimeout(() => una(performance.now()), 50);
}

function cuadro(ahora) {
  if (!corriendo) return;
  pedirCuadro(cuadro);
  const dt = Math.min(0.05, (ahora - tPrev) / 1000);
  tPrev = ahora;
  if (!quieto) tGal += dt;
  U.uTime.value = tGal;
  pelicula.uniforms.uTime.value = ahora / 1000;

  // medir rendimiento al inicio y bajar calidad si hace falta
  medidor.t += dt;
  if (medidor.t > medidor.desde && medidor.t < medidor.hasta) medidor.cuadros++;
  else if (medidor.t >= medidor.hasta && medidor.cuadros >= 0) {
    const fps = medidor.cuadros / (medidor.hasta - medidor.desde);
    if (fps < 45 && nivel > 0 && medidor.bajadas < 2) {
      nivel--; medidor.bajadas++; aplicarNivel();
      medidor.t = 0; medidor.cuadros = 0;
    } else medidor.cuadros = -1; // listo, ya no mide
  }

  // nubes y estrellas-app siguen la rotación diferencial de los brazos
  for (const n of nubes) {
    const th = n.th + tGal * omega(n.r);
    n.sp.position.set(Math.cos(th) * n.r, n.y, Math.sin(th) * n.r);
  }
  for (const e of estrellas) {
    posEstrella(e.app, tGal, e.g.position);
    const objetivo = actual === e.app ? 1 : 0;
    e.foco = lerp(e.foco, objetivo, 1 - Math.exp(-dt * 8));
    const late = quieto ? 0.5 : 0.5 + 0.5 * Math.sin(ahora / 1000 * (e.app.activa ? 1.6 : 0.7));
    e.halo.material.opacity = (e.app.activa ? 0.75 + 0.25 * late : 0.35 + 0.2 * late) + e.foco * 0.25;
    const escN = (e.app.activa ? 0.8 : 0.4) * (1 + e.foco * 0.35);
    e.nucleo.scale.set(escN, escN, 1);
    // anillo de latido: se expande y se desvanece
    const fase = quieto ? 0.4 : ((ahora / 1000) * (e.app.activa ? 0.55 : 0.3) + e.app.radio) % 1;
    const escA = 0.6 + fase * (e.app.activa ? 2.2 : 1.2) + e.foco * 0.3;
    e.anillo.scale.set(escA, escA, 1);
    e.anillo.material.opacity = (1 - fase) * (e.app.activa ? 0.5 : 0.22) * (0.6 + e.foco * 0.6);
  }

  // cámara
  const k = 1 - Math.exp(-dt * 4);
  if (!quieto && !arrastre && !entrando) cam.thT += dt * 0.025; // deriva lenta
  cam.th = lerp(cam.th, cam.thT, k);
  cam.ph = lerp(cam.ph, cam.phT, k);
  cam.zoom = lerp(cam.zoom, cam.zoomT, k);
  cam.paralaje.lerp(cam.paralajeT, 1 - Math.exp(-dt * 2.5));
  if (intro < 1) intro = Math.min(1, intro + dt / 3.2);
  const lejos = lerp(2.3, 1, facil(intro));
  const r = cam.base * cam.zoom * lejos;
  const ph = cam.ph - (1 - facil(intro)) * 0.5;
  camera.position.set(Math.sin(ph) * Math.sin(cam.th) * r, Math.cos(ph) * r, Math.sin(ph) * Math.cos(cam.th) * r);
  cam.mira.set(cam.paralaje.x * 0.5, -cam.paralaje.y * 0.35, 0);
  if (quieto) cam.mira.set(0, 0, 0);

  if (entrando) {
    entrando.t = Math.min(1, entrando.t + dt / DUR_VUELO);
    const p = facilEntrada(entrando.t);
    entrando.e.g.getWorldPosition(vtmp);
    // destino: justo delante de la estrella, en la dirección desde la que la miramos
    vtmp2.copy(entrando.desde).sub(vtmp).normalize().multiplyScalar(0.35).add(vtmp);
    camera.position.lerpVectors(entrando.desde, vtmp2, p * p);
    cam.mira.lerpVectors(entrando.mira, vtmp, Math.min(1, p * 1.6));
    bloom.strength = 0.6 + p * 1.8;
    const sp = entrando.e.pantalla;
    destello.style.setProperty('--dx', `${sp.x}px`); destello.style.setProperty('--dy', `${sp.y}px`);
    destello.style.opacity = String(clamp((entrando.t - 0.55) / 0.4, 0, 1));
    if (entrando.t >= 1 && !entrando.ido) { entrando.ido = true; location.href = entrando.app.url; }
  }
  camera.lookAt(cam.mira);
  camera.updateMatrixWorld();

  // proyectar estrellas a pantalla (para hover y tarjeta)
  for (const e of estrellas) {
    e.g.getWorldPosition(vtmp);
    const dist = vtmp.distanceTo(camera.position);
    vtmp.project(camera);
    e.pantalla.ok = vtmp.z < 1 && Math.abs(vtmp.x) < 1.1 && Math.abs(vtmp.y) < 1.1;
    e.pantalla.x = (vtmp.x * 0.5 + 0.5) * innerWidth;
    e.pantalla.y = (-vtmp.y * 0.5 + 0.5) * innerHeight;
    e.pantalla.radio = clamp(0.35 * U.uScale.value / dist, 18, 60);
  }
  for (const e of estrellas) {
    const el = etiquetas.get(e.app.id);
    el.style.opacity = e.pantalla.ok && !entrando ? String((e.app.activa ? 0.9 : 0.7) * (1 - e.foco)) : '0';
    el.style.transform = `translate3d(${e.pantalla.x.toFixed(1)}px,${(e.pantalla.y + e.pantalla.radio * 0.7 + 8).toFixed(1)}px,0) translateX(-50%)`;
  }
  if (actual) colocarTarjeta(false);

  if (NIVELES[nivel].bloom || entrando) composer.render();
  else renderer.render(scene, camera);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) corriendo = false;
  else if (!corriendo) { corriendo = true; tPrev = performance.now(); pedirCuadro(cuadro); }
});

aplicarNivel();
pedirCuadro((t) => { tPrev = t; canvas.classList.add('listo'); cuadro(t); });
