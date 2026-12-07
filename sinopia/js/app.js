// Sinopia — navegación, ajustes y arranque.
import { leerAjustes, guardarAjustes } from './datos.js';
import { iniciarEstudio } from './estudio.js';
import { iniciarTaller } from './taller.js';
import { ponerCuarzos } from './decoracion.js';

const $ = (id) => document.getElementById(id);
const PANTALLAS = ['intro', 'menu', 'estudio', 'ajustes', 'ayuda', 'taller'];
let actual = null;
let ajustes = leerAjustes();

// ---------- Transición entre pantallas ----------
// Del menú hacia adelante: una pincelada del color del botón cruza y «pinta» la vista nueva.
// Hacia atrás o con movimiento reducido: fundido corto. Siempre interrumpible.
const reducido = () => document.documentElement.dataset.movimiento === 'reducido';
let enCurso = [];
function cortar() { enCurso.forEach((a) => a.finish()); enCurso = []; }
function animar(nodo, frames, opts) {
  const a = nodo.animate(frames, { easing: 'cubic-bezier(.25,.8,.25,1)', ...opts });
  enCurso.push(a);
  a.finished.catch(() => {}).finally(() => { enCurso = enCurso.filter((x) => x !== a); });
  return a;
}
let pigmento = null;   // color del botón que se pulsó (para la pincelada)

function transicion(desde, hacia) {
  cortar();
  const directo = !desde || reducido();
  if (directo) {
    if (desde) desde.hidden = true;
    hacia.hidden = false;
    animar(hacia, [{ opacity: 0 }, { opacity: 1 }], { duration: desde ? 180 : 360 });
    if (hacia.id === 'menu' && !reducido()) entradaMenu();
    return;
  }
  const adelante = desde.id === 'menu' && hacia.id !== 'intro';
  if (adelante) {
    const b = document.createElement('div');
    b.className = 'barrido';
    if (pigmento) b.style.setProperty('--pig', pigmento);
    document.body.appendChild(b);
    const a = animar(b, [
      { transform: 'translateX(-105%) scaleY(.7) rotate(-6deg)', opacity: 1 },
      { transform: 'translateX(0) scaleY(1) rotate(-3deg)', opacity: 1, offset: 0.5 },
      { transform: 'translateX(105%) scaleY(.75) rotate(-1deg)', opacity: 0.85 },
    ], { duration: 640, easing: 'cubic-bezier(.6,.05,.3,1)' });
    const cambiar = () => { if (actual === hacia.id) { desde.hidden = true; hacia.hidden = false; } };
    setTimeout(cambiar, 300);
    let hecho = false;
    const fin = () => { if (hecho) return; hecho = true; b.remove(); cambiar(); };
    a.finished.catch(() => {}).finally(fin);
    setTimeout(fin, 900);   // respaldo si la pestaña está en segundo plano
    animar(hacia, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 0, offset: 0.45 }, { opacity: 1, transform: 'none' }], { duration: 760 });
  } else {
    desde.hidden = true;
    hacia.hidden = false;
    animar(hacia, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 340 });
    if (hacia.id === 'menu') entradaMenu();
  }
}

// El menú aparece pintándose: el lienzo se asienta en el caballete y cada pincelada se extiende.
// Solo se anima clip-path en los trazos: su leve giro vive en el CSS y no se pisa.
function entradaMenu() {
  if (reducido()) return;
  animar(document.querySelector('.lienzo-obra'), [
    { opacity: 0, transform: 'translateY(-18px) rotate(-1.5deg)' },
    { opacity: 1, transform: 'none' },
  ], { duration: 640, easing: 'cubic-bezier(.2,1.2,.35,1)' });
  animar(document.querySelector('.obra-titulo'), [
    { clipPath: 'inset(-20% 100% -20% 0)' },
    { clipPath: 'inset(-20% 0 -20% 0)' },
  ], { duration: 620, delay: 160, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'backwards' });
  document.querySelectorAll('.trazo').forEach((t, i) => {
    animar(t, [
      { clipPath: 'inset(-30% 100% -30% 0)' },
      { clipPath: 'inset(-30% 0 -30% 0)' },
    ], { duration: 560, delay: 320 + i * 110, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'backwards' });
  });
}

// Onda de pintura al presionar (en pointerdown: respuesta inmediata)
document.addEventListener('pointerdown', (e) => {
  const t = e.target.closest('.trazo');
  if (!t) return;
  pigmento = getComputedStyle(t).getPropertyValue('--pig').trim() || null;
  if (reducido()) return;
  const r = t.getBoundingClientRect();
  const o = document.createElement('span');
  o.className = 'onda';
  o.style.left = (e.clientX - r.left) + 'px';
  o.style.top = (e.clientY - r.top) + 'px';
  t.appendChild(o);
  o.animate([{ transform: 'scale(1)', opacity: 0.9 }, { transform: `scale(${Math.max(r.width, r.height) / 6})`, opacity: 0 }],
    { duration: 650, easing: 'cubic-bezier(.2,.8,.3,1)' }).finished.then(() => o.remove(), () => o.remove());
});
document.addEventListener('keydown', (e) => {
  const t = e.target.closest && e.target.closest('.trazo');
  if (t && (e.key === 'Enter' || e.key === ' ')) pigmento = getComputedStyle(t).getPropertyValue('--pig').trim() || null;
});

export function mostrar(id, { historial = true, lienzo = null } = {}) {
  if (!PANTALLAS.includes(id) || id === actual) return;
  const hacia = $(id);
  const desde = actual ? $(actual) : null;
  // al salir del taller se guarda y, ya guardado, el estudio muestra la miniatura nueva
  if (actual === 'taller') taller.cerrar().then(() => { if (actual === 'estudio') estudio.refrescar(); });
  transicion(desde, hacia);
  actual = id;
  document.documentElement.dataset.pantalla = id;
  const estado = id === 'taller' ? { p: id, id: lienzo } : { p: id };
  if (historial === 'reemplazar') history.replaceState(estado, '');
  else if (historial && id !== 'intro') history.pushState(estado, '');
  if (id === 'taller') return;
  if (id === 'estudio') {
    estudio.refrescar();
    if (!ajustes.teoVisto) setTimeout(arrancarSueno, desde ? 520 : 60);
  } else if (sueno) sueno.saltar();
  const h = hacia.querySelector('h1, h2');
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}

// ---------- Ajustes ----------
const mqMov = matchMedia('(prefers-reduced-motion: reduce)');
export function aplicarAjustes() {
  const r = document.documentElement;
  const reducido = ajustes.movimiento === 'reducido' || (ajustes.movimiento === 'auto' && mqMov.matches);
  if (reducido) r.dataset.movimiento = 'reducido'; else delete r.dataset.movimiento;
  if (!ajustes.efectos) r.dataset.efectos = 'no'; else delete r.dataset.efectos;
  r.dataset.texto = ajustes.texto;
}
mqMov.addEventListener('change', aplicarAjustes);

function guardar(parcial) {
  ajustes = guardarAjustes({ ...ajustes, ...parcial });
  aplicarAjustes();
  pintarAjustes();
}

function pintarAjustes() {
  $('ajSaltarIntro').checked = ajustes.saltarIntro;
  $('ajEfectos').checked = ajustes.efectos;
  document.querySelectorAll('input[name="ajMovimiento"]').forEach(i => { i.checked = i.value === ajustes.movimiento; });
  document.querySelectorAll('input[name="ajTexto"]').forEach(i => { i.checked = i.value === ajustes.texto; });
}

function iniciarAjustes() {
  $('ajSaltarIntro').addEventListener('change', e => guardar({ saltarIntro: e.target.checked }));
  $('ajEfectos').addEventListener('change', e => guardar({ efectos: e.target.checked }));
  document.querySelectorAll('input[name="ajMovimiento"]').forEach(i =>
    i.addEventListener('change', () => { if (i.checked) guardar({ movimiento: i.value }); }));
  document.querySelectorAll('input[name="ajTexto"]').forEach(i =>
    i.addEventListener('change', () => { if (i.checked) guardar({ texto: i.value }); }));
  $('ajVerTeo').addEventListener('click', () => {
    guardar({ teoVisto: false });
    mostrar('estudio');
  });
  $('ajVerIntro').addEventListener('click', () => {
    guardar({ introVista: false, saltarIntro: false });
    arrancarIntro();
  });
}

// ---------- Intro ----------
async function arrancarIntro() {
  mostrar('intro', { historial: false });
  try {
    const { iniciarIntro } = await import('./intro.js');
    iniciarIntro({
      breve: ajustes.introVista,
      alTerminar: () => { guardar({ introVista: true }); mostrar('menu', { historial: 'reemplazar' }); },
    });
  } catch (e) {
    mostrar('menu', { historial: 'reemplazar' });
  }
}

// ---------- El sueño de Teo y Teo como guía ----------
let sueno = null;
async function arrancarSueno() {
  if (sueno || actual !== 'estudio' || ajustes.teoVisto) return;
  sueno = { saltar() {} };
  const fin = () => { sueno = null; guardar({ teoVisto: true }); pintarGuia(); };
  try {
    const { iniciarSueno } = await import('./sueno.js');
    if (actual !== 'estudio') { sueno = null; return; }
    sueno = iniciarSueno({ alTerminar: fin });
  } catch (e) {
    fin();
  }
}

// Consejos de Teo (texto constante)
const CONSEJOS = [
  'Toca «Nuevo lienzo» para empezar. Yo te espero aquí… despierto, lo prometo.',
  'Cada lienzo tiene su menú: puedes renombrarlo, duplicarlo o borrarlo.',
  'Los pinceles llegan pronto. Mientras tanto, ve pensando qué vas a pintar.',
  'Lira dice que hay que ordenar los lienzos por nombre. Yo los dejo por «recientes».',
  'Si quieres volver a verme dormir, está en Ajustes. No se lo digas al Director.',
];
let consejo = 0, consejoT = 0;
function pintarGuia() { $('teoGuia').hidden = !ajustes.teoVisto; }
function cerrarConsejo() { $('teoConsejo').hidden = true; $('teoGuia').setAttribute('aria-expanded', 'false'); }
$('teoGuia').addEventListener('click', () => {
  const caja = $('teoConsejo');
  if (!caja.hidden) return cerrarConsejo();
  $('teoConsejoTexto').textContent = CONSEJOS[consejo++ % CONSEJOS.length];
  caja.hidden = false;
  $('teoGuia').setAttribute('aria-expanded', 'true');
  clearTimeout(consejoT);
  consejoT = setTimeout(cerrarConsejo, 7000);
});
document.addEventListener('click', (e) => { if (!e.target.closest('#teoGuia, #teoConsejo')) cerrarConsejo(); });

// ---------- Taller de pintura ----------
async function abrirLienzo(id, { historial = true } = {}) {
  mostrar('taller', { historial, lienzo: id });
  let ok = false;
  try { ok = await taller.abrir(id); } catch (e) { aviso('No se pudo abrir el lienzo'); }
  if (!ok && actual === 'taller') salirTaller();
}
function salirTaller() {
  if (history.state && history.state.p === 'taller' && history.length > 1) history.back();
  else mostrar('estudio', { historial: 'reemplazar' });
}

// ---------- Arranque ----------
const estudio = iniciarEstudio({ aviso, abrirLienzo });
const taller = iniciarTaller({ aviso, reducido, alSalir: salirTaller });

let tostadaT = 0;
function aviso(texto) {
  const t = $('toast');
  t.textContent = texto;
  t.hidden = false;
  clearTimeout(tostadaT);
  tostadaT = setTimeout(() => { t.hidden = true; }, 3000);
}

document.querySelectorAll('[data-ir]').forEach(b =>
  b.addEventListener('click', () => mostrar(b.dataset.ir)));
// Volver: si llegamos desde el menú, retrocede en el historial (así el botón atrás del teléfono no se duplica)
document.querySelectorAll('[data-volver]').forEach(b =>
  b.addEventListener('click', () => {
    if (history.state && history.state.p && history.state.p !== 'menu' && history.length > 1) history.back();
    else mostrar('menu', { historial: 'reemplazar' });
  }));

window.addEventListener('popstate', (e) => {
  const p = e.state && e.state.p;
  if (p === 'taller') {
    if (typeof e.state.id === 'string' && actual !== 'taller') abrirLienzo(e.state.id, { historial: false });
    return;
  }
  mostrar(PANTALLAS.includes(p) && p !== 'intro' ? p : 'menu', { historial: false });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  if (document.querySelector('dialog[open]')) return;
  if (['estudio', 'ajustes', 'ayuda'].includes(actual)) mostrar('menu');
});

aplicarAjustes();
ponerCuarzos();
iniciarAjustes();
pintarAjustes();
pintarGuia();
if (ajustes.saltarIntro) mostrar('menu', { historial: 'reemplazar' });
else arrancarIntro();

// Hook para el diseño visual / transiciones
window.sinopia = { mostrar, ajustes: () => ({ ...ajustes }), aplicarAjustes, transicion, abrirLienzo };
