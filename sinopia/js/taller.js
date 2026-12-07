// Sinopia — taller de pintura: interfaz (base Photoshop), gestos, atajos, selector de color y autoguardado.
// El motor (motor.js) guarda los píxeles; aquí solo se dibuja la vista y se traduce la entrada.
// Todo el DOM con createElement/textContent; los íconos son <use> de símbolos constantes del HTML.
import { obtener, leerPixeles, guardarPixeles } from './datos.js';
import { Documento, AREA_MAXIMA, hexARgb, rgbAHex } from './motor.js';

const $ = (id) => document.getElementById(id);
const SVGNS = 'http://www.w3.org/2000/svg';
const ZOOM_MIN = 0.05, ZOOM_MAX = 32;
const NOMBRES = { mano: 'Mano', pincel: 'Pincel', goma: 'Goma', cubeta: 'Cubeta', gotero: 'Cuentagotas' };
const HERRAMIENTAS = Object.keys(NOMBRES);
const CLAVE = 'sinopia-taller';
const esHex = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

// la captura puede fallar si el puntero ya no está activo: no debe cortar el gesto
function capturar(nodo, id) { try { nodo.setPointerCapture(id); } catch (e) { /* puntero inactivo */ } }
function el(tag, clase, texto) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto != null) e.textContent = texto;
  return e;
}
function icono(id) {
  const s = document.createElementNS(SVGNS, 'svg');
  const u = document.createElementNS(SVGNS, 'use');
  u.setAttribute('href', '#' + id);
  s.append(u);
  return s;
}
function botonIc(id, etiqueta) {
  const b = el('button', 'tl-ic');
  b.type = 'button';
  b.setAttribute('aria-label', etiqueta);
  b.title = etiqueta;
  b.append(icono(id));
  return b;
}

// ---------- preferencias del taller (localStorage, validadas) ----------
const PREF_DEF = {
  herr: 'pincel',
  pincel: { tamano: 12, opacidad: 1, dureza: 0.8, suavizado: 0.2 },
  goma: { tamano: 40, opacidad: 1, dureza: 0.8, suavizado: 0.2 },
  cubeta: { opacidad: 1, tolerancia: 32, todas: false },
  presionTamano: true, presionOpacidad: false,
  colores: ['#1d1d1f', '#ffffff'],
  recientes: [],
  capasAbiertas: true,
};
function leerPref() {
  const p = structuredClone(PREF_DEF);
  try {
    const o = JSON.parse(localStorage.getItem(CLAVE));
    if (!o || typeof o !== 'object') return p;
    if (HERRAMIENTAS.includes(o.herr)) p.herr = o.herr;
    for (const h of ['pincel', 'goma']) {
      const s = o[h] || {};
      if (Number.isFinite(s.tamano)) p[h].tamano = limitar(Math.round(s.tamano), 1, 500);
      if (Number.isFinite(s.opacidad)) p[h].opacidad = limitar(s.opacidad, 0.01, 1);
      if (Number.isFinite(s.dureza)) p[h].dureza = limitar(s.dureza, 0, 1);
      if (Number.isFinite(s.suavizado)) p[h].suavizado = limitar(s.suavizado, 0, 0.9);
    }
    const c = o.cubeta || {};
    if (Number.isFinite(c.opacidad)) p.cubeta.opacidad = limitar(c.opacidad, 0.01, 1);
    if (Number.isFinite(c.tolerancia)) p.cubeta.tolerancia = limitar(Math.round(c.tolerancia), 0, 255);
    if (typeof c.todas === 'boolean') p.cubeta.todas = c.todas;
    if (typeof o.presionTamano === 'boolean') p.presionTamano = o.presionTamano;
    if (typeof o.presionOpacidad === 'boolean') p.presionOpacidad = o.presionOpacidad;
    if (Array.isArray(o.colores) && o.colores.length === 2 && o.colores.every(esHex)) p.colores = o.colores.map(s => s.toLowerCase());
    if (Array.isArray(o.recientes)) p.recientes = o.recientes.filter(esHex).slice(0, 10).map(s => s.toLowerCase());
    if (typeof o.capasAbiertas === 'boolean') p.capasAbiertas = o.capasAbiertas;
  } catch (e) { /* preferencias dañadas: valores por defecto */ }
  return p;
}

// ---------- resorte (amortiguación + respuesta, como los de Apple) ----------
function resorte({ desde, hasta, v = 0, amort = 1, resp = 0.35, alCambiar, alTerminar }) {
  const w = (2 * Math.PI) / resp, k = w * w, c = 2 * amort * w;
  const rango = Math.max(1e-3, Math.abs(hasta - desde));
  let x = desde, vel = v, t0 = performance.now(), id = 0, vivo = true;
  const paso = (t) => {
    if (!vivo) return;
    const dt = Math.min(0.064, (t - t0) / 1000); t0 = t;
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) { const a = -k * (x - hasta) - c * vel; vel += a * h; x += vel * h; }
    if (Math.abs(x - hasta) < rango * 0.002 && Math.abs(vel) < rango * 0.02) {
      vivo = false; alCambiar(hasta); if (alTerminar) alTerminar(); return;
    }
    alCambiar(x);
    id = requestAnimationFrame(paso);
  };
  id = requestAnimationFrame(paso);
  return { parar() { vivo = false; cancelAnimationFrame(id); } };
}
// Proyección de inercia de Apple (desaceleración tipo scroll)
const proyectar = (v, d = 0.998) => (v / 1000) * d / (1 - d);

export function iniciarTaller({ aviso, reducido, alSalir }) {
  const raiz = $('taller');
  const vistaC = $('tlVista');
  const gv = vistaC.getContext('2d');
  const cursor = $('tlCursor');
  const pref = leerPref();
  let doc = null, reg = null;
  let dpr = 1, ancho = 0, alto = 0;           // tamaño de la vista en px CSS
  const vista = { cx: 0, cy: 0, escala: 1, giro: 0 };
  let ajustada = true;                         // la vista sigue «ajustada a pantalla» hasta que el usuario la mueva
  let raf = 0;
  let anim = null;                             // animación de vista en curso (interrumpible)
  let espacio = false, alt = false, lapizVisto = false;

  const guardarPref = () => { try { localStorage.setItem(CLAVE, JSON.stringify(pref)); } catch (e) { /* sin almacenamiento */ } };

  // ---------- geometría de la vista ----------
  function aDoc(sx, sy) {
    const px = sx - vista.cx, py = sy - vista.cy;
    const c = Math.cos(vista.giro), s = Math.sin(vista.giro);
    return { x: (px * c + py * s) / vista.escala + doc.ancho / 2, y: (-px * s + py * c) / vista.escala + doc.alto / 2 };
  }
  function aPantalla(dx, dy) {
    const x = (dx - doc.ancho / 2) * vista.escala, y = (dy - doc.alto / 2) * vista.escala;
    const c = Math.cos(vista.giro), s = Math.sin(vista.giro);
    return { x: x * c - y * s + vista.cx, y: x * s + y * c + vista.cy };
  }
  // Fija la vista para que el punto del documento `d` quede en el punto de pantalla `p`.
  function anclar(d, p) {
    const q = aPantalla(d.x, d.y);
    vista.cx += p.x - q.x; vista.cy += p.y - q.y;
  }
  function areaUtil() {
    const arriba = raiz.querySelector('.tl-opciones').getBoundingClientRect().bottom || 90;
    const izq = raiz.querySelector('.tl-herr').getBoundingClientRect().right || 60;
    const capas = $('tlCapas');
    const der = (!capas.hidden && ancho > 700) ? capas.getBoundingClientRect().width + 16 : 0;
    return { x: izq + 12, y: arriba + 12, w: Math.max(80, ancho - izq - der - 24), h: Math.max(80, alto - arriba - 24) };
  }
  function vistaAjustada() {
    const a = areaUtil();
    const e = limitar(Math.min(a.w / doc.ancho, a.h / doc.alto), ZOOM_MIN, ZOOM_MAX);
    return { cx: a.x + a.w / 2, cy: a.y + a.h / 2, escala: e, giro: 0 };
  }
  function irA(dest, { animar = true } = {}) {
    pararAnim();
    if (!animar || reducido()) { Object.assign(vista, dest); return pedir(); }
    const o = { ...vista };
    // el giro va por el camino corto
    let dg = dest.giro - o.giro;
    dg = Math.atan2(Math.sin(dg), Math.cos(dg));
    const le0 = Math.log(o.escala), le1 = Math.log(dest.escala);
    anim = resorte({ desde: 0, hasta: 1, amort: 1, resp: 0.38, alCambiar: (t) => {
      vista.cx = o.cx + (dest.cx - o.cx) * t; vista.cy = o.cy + (dest.cy - o.cy) * t;
      vista.escala = Math.exp(le0 + (le1 - le0) * t); vista.giro = o.giro + dg * t;
      pedir();
    }, alTerminar: () => { anim = null; } });
  }
  function pararAnim() { if (anim) { anim.parar(); anim = null; } }
  function ajustar(animar = true) { if (!doc) return; ajustada = true; irA(vistaAjustada(), { animar }); }
  function zoomEn(factor, p, animar = false) {
    const a = areaUtil();
    p = p || { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    const d = aDoc(p.x, p.y);
    const e = limitar(vista.escala * factor, ZOOM_MIN, ZOOM_MAX);
    ajustada = false;
    if (!animar || reducido()) { vista.escala = e; anclar(d, p); return pedir(); }
    const v0 = { ...vista };
    vista.escala = e; anclar(d, p);
    const dest = { ...vista };
    Object.assign(vista, v0);
    irA(dest);
  }
  function tamanoReal() {
    const a = areaUtil();
    const p = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    const d = aDoc(p.x, p.y);
    const v0 = { ...vista };
    vista.escala = 1; anclar(d, p);
    const dest = { ...vista };
    Object.assign(vista, v0);
    ajustada = false;
    irA(dest);
  }
  function quitarGiro() {
    const a = areaUtil();
    const p = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    const d = aDoc(p.x, p.y);
    const v0 = { ...vista };
    vista.giro = 0; anclar(d, p);
    const dest = { ...vista };
    Object.assign(vista, v0);
    irA(dest);
  }

  // ---------- dibujo ----------
  let patron = null;
  function cuadriculaTransparencia() {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d');
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, 8, 8); g.fillRect(8, 8, 8, 8);
    return gv.createPattern(c, 'repeat');
  }
  function pedir() { if (!raf) raf = requestAnimationFrame(cuadro); }
  function cuadro() {
    raf = 0;
    if (!doc) return;
    const g = gv;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#1e1e1f';
    g.fillRect(0, 0, vistaC.width, vistaC.height);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.translate(vista.cx, vista.cy);
    g.rotate(vista.giro);
    g.scale(vista.escala, vista.escala);
    g.translate(-doc.ancho / 2, -doc.alto / 2);
    // sombra del papel
    g.save();
    g.shadowColor = 'rgba(0,0,0,.5)';
    g.shadowBlur = 18 * dpr;
    g.shadowOffsetY = 4 * dpr;
    if (doc.fondo.visible) g.fillStyle = doc.fondo.color;
    else {
      if (!patron) patron = cuadriculaTransparencia();
      patron.setTransform(new DOMMatrix().scale(1 / vista.escala));
      g.fillStyle = patron;
    }
    g.fillRect(0, 0, doc.ancho, doc.alto);
    g.restore();
    g.imageSmoothingEnabled = vista.escala < 2;
    g.imageSmoothingQuality = 'medium';
    if (doc.enTrazo()) doc.actualizarTrazo();
    doc.pintarEn(g);
  }
  function medir() {
    const r = vistaC.getBoundingClientRect();
    ancho = r.width; alto = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    vistaC.width = Math.round(ancho * dpr);
    vistaC.height = Math.round(alto * dpr);
    const barra = raiz.querySelector('.tl-barra').getBoundingClientRect().height;
    const op = raiz.querySelector('.tl-opciones').getBoundingClientRect().height;
    raiz.style.setProperty('--tl-alto-barra', barra + 'px');
    raiz.style.setProperty('--tl-alto-op', op + 'px');
    if (doc) { if (ajustada) ajustar(false); else pedir(); }
  }
  new ResizeObserver(() => { if (!raiz.hidden) medir(); }).observe(vistaC);

  // ---------- guardado ----------
  let sucio = false, guardando = null, tGuardar = 0;
  const estado = $('tlEstado');
  function marcar() {
    sucio = true;
    estado.textContent = 'Sin guardar';
    clearTimeout(tGuardar);
    tGuardar = setTimeout(guardar, 1500);
  }
  async function guardar() {
    clearTimeout(tGuardar);
    if (!doc || !reg) return;
    if (guardando) { await guardando; if (!sucio) return; }
    if (!sucio) return;
    if (doc.enTrazo()) { tGuardar = setTimeout(guardar, 600); return; }
    const d = doc, id = reg.id;
    sucio = false;
    estado.textContent = 'Guardando…';
    guardando = (async () => {
      try {
        const datos = await d.serializar();
        const mini = await d.miniatura();
        await guardarPixeles(id, datos, mini);
        if (doc === d && !sucio) estado.textContent = 'Guardado';
      } catch (e) {
        sucio = true;
        estado.textContent = 'Sin guardar';
        aviso('No se pudo guardar el lienzo. Revisa el espacio del navegador.');
      }
    })();
    await guardando;
    guardando = null;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && doc) guardar(); });
  window.addEventListener('pagehide', () => { if (doc) guardar(); });

  // ---------- abrir / cerrar ----------
  async function abrir(id) {
    if (doc) await cerrar();
    reg = await obtener(id);
    if (!reg) { aviso('No se encontró el lienzo'); return false; }
    if (reg.ancho * reg.alto > AREA_MAXIMA) {
      aviso('Este lienzo es demasiado grande para pintarlo en este dispositivo (máx. 16,7 MP)');
      reg = null; return false;
    }
    $('tlNombre').textContent = reg.nombre;
    estado.textContent = 'Abriendo…';
    const d = new Documento(reg);
    let pix = null;
    try { pix = await leerPixeles(id); } catch (e) { aviso('No se pudieron leer las capas guardadas'); }
    await d.cargar(pix);
    if (!reg) { d.destruir(); return false; }   // se cerró mientras cargaba
    doc = d;
    doc.alCambiar = (tipo) => {
      if (tipo === 'pixeles' || tipo === 'capas') { marcar(); pintarCapas(); }
      botonesHistoria();
      pedir();
    };
    sucio = false;
    estado.textContent = pix ? 'Guardado' : 'Nuevo';
    lapizVisto = false;
    elegirHerr(pref.herr);
    medir();
    mostrarCapas(pref.capasAbiertas && ancho > 700, false);
    ajustar(false);
    pintarCapas();
    botonesHistoria();
    pintarColores();
    return true;
  }
  async function cerrar() {
    cerrarPops();
    if (!doc) { reg = null; return; }
    if (doc.enTrazo()) doc.terminarTrazo();
    await guardar();
    const d = doc;
    doc = null; reg = null;
    pararAnim();
    d.destruir();
    miniCache.clear();
    raiz.classList.remove('limpia');
  }

  // ---------- herramientas y opciones ----------
  const herrBotones = [...raiz.querySelectorAll('[data-herr]')];
  function elegirHerr(h) {
    if (!HERRAMIENTAS.includes(h)) return;
    pref.herr = h;
    raiz.dataset.herr = h;
    herrBotones.forEach(b => { const on = b.dataset.herr === h; b.classList.toggle('activa', on); b.setAttribute('aria-pressed', String(on)); });
    $('tlOpHerr').textContent = NOMBRES[h];
    raiz.querySelectorAll('.tl-opciones [data-para]').forEach(n => { n.hidden = !n.dataset.para.split(' ').includes(h); });
    pintarOpciones();
    guardarPref();
    ocultarCursor();
  }
  herrBotones.forEach(b => b.addEventListener('click', () => elegirHerr(b.dataset.herr)));

  // tamaño en escala logarítmica: los tamaños chicos tienen más recorrido
  const LN = Math.log(500);
  const tamADesl = (t) => Math.round(Math.log(t) / LN * 1000);
  const deslATam = (v) => Math.max(1, Math.round(Math.exp(v / 1000 * LN)));
  $('opTamano').min = 0; $('opTamano').max = 1000;
  function opActual() { return pref[pref.herr === 'goma' ? 'goma' : pref.herr === 'cubeta' ? 'cubeta' : 'pincel']; }
  function pintarOpciones() {
    const o = opActual();
    if (o.tamano != null) { $('opTamano').value = tamADesl(o.tamano); $('opTamanoV').textContent = o.tamano + ' px'; }
    $('opOpacidad').value = Math.round(o.opacidad * 100); $('opOpacidadV').textContent = Math.round(o.opacidad * 100) + ' %';
    if (o.dureza != null) { $('opDureza').value = Math.round(o.dureza * 100); $('opDurezaV').textContent = Math.round(o.dureza * 100) + ' %'; }
    if (o.suavizado != null) { $('opSuavizado').value = Math.round(o.suavizado * 100); $('opSuavizadoV').textContent = Math.round(o.suavizado * 100) + ' %'; }
    $('opPresTam').checked = pref.presionTamano;
    $('opPresOp').checked = pref.presionOpacidad;
    $('opTolerancia').value = pref.cubeta.tolerancia; $('opToleranciaV').textContent = pref.cubeta.tolerancia;
    $('opTodas').checked = pref.cubeta.todas;
  }
  function cambiarOp(clave, valor) { opActual()[clave] = valor; pintarOpciones(); guardarPref(); }
  $('opTamano').addEventListener('input', (e) => cambiarOp('tamano', deslATam(+e.target.value)));
  $('opOpacidad').addEventListener('input', (e) => cambiarOp('opacidad', Math.max(1, +e.target.value) / 100));
  $('opDureza').addEventListener('input', (e) => cambiarOp('dureza', +e.target.value / 100));
  $('opSuavizado').addEventListener('input', (e) => cambiarOp('suavizado', +e.target.value / 100));
  $('opPresTam').addEventListener('change', (e) => { pref.presionTamano = e.target.checked; guardarPref(); });
  $('opPresOp').addEventListener('change', (e) => { pref.presionOpacidad = e.target.checked; guardarPref(); });
  $('opTolerancia').addEventListener('input', (e) => { pref.cubeta.tolerancia = +e.target.value; pintarOpciones(); guardarPref(); });
  $('opTodas').addEventListener('change', (e) => { pref.cubeta.todas = e.target.checked; guardarPref(); });

  function opcionesTrazo(h) {
    const o = pref[h];
    return { herramienta: h, color: pref.colores[0], tamano: o.tamano, opacidad: o.opacidad, dureza: o.dureza,
      suavizado: o.suavizado, presionTamano: pref.presionTamano, presionOpacidad: h === 'pincel' && pref.presionOpacidad };
  }

  // ---------- colores ----------
  function pintarColores() {
    $('tlColor1').style.background = pref.colores[0];
    $('tlColor2').style.background = pref.colores[1];
    $('tlColor1').title = 'Color principal ' + pref.colores[0].toUpperCase();
    $('tlColor2').title = 'Color secundario ' + pref.colores[1].toUpperCase();
  }
  function ponerColor(hex, i = 0) {
    if (!esHex(hex)) return;
    pref.colores[i] = hex.toLowerCase();
    pintarColores();
    if (!$('tlSelector').hidden && selIndice === i) cargarSelector();
    guardarPref();
  }
  function usarReciente(hex) {
    pref.recientes = [hex, ...pref.recientes.filter(c => c !== hex)].slice(0, 10);
    guardarPref();
    if (!$('tlSelector').hidden) pintarRecientes();
  }
  function intercambiar() { pref.colores.reverse(); pintarColores(); if (!$('tlSelector').hidden) cargarSelector(); guardarPref(); }
  $('tlCambiar').addEventListener('click', intercambiar);

  // selector HSV
  let selIndice = 0, hsv = [0, 0, 0];
  function rgbAHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
  }
  function hsvAHex(h, s, v) {
    const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return rgbAHex(f(5) * 255, f(3) * 255, f(1) * 255);
  }
  function cargarSelector() {
    const [r, g, b] = hexARgb(pref.colores[selIndice]);
    const n = rgbAHsv(r, g, b);
    if (n[1] === 0 || n[2] === 0) n[0] = hsv[0];   // conserva el tono en grises
    hsv = n;
    pintarSelector();
  }
  function pintarSelector() {
    const s = $('tlSelector');
    s.style.setProperty('--h', hsv[0]);
    $('selPunto').style.left = hsv[1] * 100 + '%';
    $('selPunto').style.top = (1 - hsv[2]) * 100 + '%';
    $('selTirador').style.left = hsv[0] / 360 * 100 + '%';
    const hex = pref.colores[selIndice];
    $('selMuestra').style.background = hex;
    if (document.activeElement !== $('selHex')) $('selHex').value = hex.slice(1).toUpperCase();
    pintarRecientes();
  }
  function pintarRecientes() {
    const caja = $('selRecientes');
    caja.replaceChildren(...pref.recientes.map(c => {
      const b = el('button');
      b.type = 'button';
      b.style.background = c;
      b.setAttribute('aria-label', 'Usar ' + c.toUpperCase());
      b.addEventListener('click', () => { ponerColor(c, selIndice); });
      return b;
    }));
  }
  function desdeHsv() {
    pref.colores[selIndice] = hsvAHex(...hsv);
    pintarColores(); pintarSelector(); guardarPref();
  }
  function arrastre(nodo, fn) {
    nodo.addEventListener('pointerdown', (e) => {
      capturar(nodo, e.pointerId);
      const mover = (ev) => { const r = nodo.getBoundingClientRect(); fn(limitar((ev.clientX - r.left) / r.width, 0, 1), limitar((ev.clientY - r.top) / r.height, 0, 1)); };
      mover(e);
      const fin = () => { nodo.removeEventListener('pointermove', mover); nodo.removeEventListener('pointerup', fin); nodo.removeEventListener('pointercancel', fin); };
      nodo.addEventListener('pointermove', mover);
      nodo.addEventListener('pointerup', fin);
      nodo.addEventListener('pointercancel', fin);
    });
  }
  arrastre($('selSV'), (x, y) => { hsv[1] = x; hsv[2] = 1 - y; desdeHsv(); });
  arrastre($('selTono'), (x) => { hsv[0] = Math.min(359.9, x * 360); desdeHsv(); });
  $('selHex').addEventListener('input', (e) => {
    const v = e.target.value.replace(/[^0-9a-f]/gi, '').slice(0, 6);
    if (v !== e.target.value) e.target.value = v;
    if (v.length === 6) { pref.colores[selIndice] = '#' + v.toLowerCase(); pintarColores(); cargarSelector(); guardarPref(); }
  });
  $('selHex').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  function abrirSelector(i) {
    const s = $('tlSelector');
    if (!s.hidden && selIndice === i) return cerrarPops();
    cerrarPops();
    selIndice = i;
    cargarSelector();
    s.hidden = false;
    const r = $(i ? 'tlColor2' : 'tlColor1').getBoundingClientRect();
    const h = s.getBoundingClientRect().height;
    s.style.top = limitar(r.bottom - h, 8, alto - h - 8) + 'px';
    abrirPop(s);
    $(i ? 'tlColor2' : 'tlColor1').setAttribute('aria-expanded', 'true');
  }
  $('tlColor1').addEventListener('click', () => abrirSelector(0));
  $('tlColor2').addEventListener('click', () => abrirSelector(1));

  // ---------- popovers ----------
  function abrirPop(n) {
    if (reducido()) return;
    n.classList.remove('abriendo'); void n.offsetWidth; n.classList.add('abriendo');
  }
  function cerrarPops() {
    $('tlSelector').hidden = true;
    $('tlMenu').hidden = true;
    $('tlMas').setAttribute('aria-expanded', 'false');
    $('tlColor1').setAttribute('aria-expanded', 'false');
  }
  function popAbierto() { return !$('tlSelector').hidden || !$('tlMenu').hidden; }
  raiz.addEventListener('pointerdown', (e) => {
    if (!popAbierto()) return;
    if (e.target.closest('.tl-pop, #tlMas, .tl-c')) return;
    cerrarPops();
  }, true);
  $('tlMas').addEventListener('click', () => {
    const m = $('tlMenu');
    if (!m.hidden) return cerrarPops();
    cerrarPops();
    m.hidden = false;
    abrirPop(m);
    $('tlMas').setAttribute('aria-expanded', 'true');
  });
  $('tlMenu').addEventListener('click', (e) => {
    const b = e.target.closest('[data-accion]');
    if (!b) return;
    cerrarPops();
    ({ exportar, ajustar, real: tamanoReal, giro: quitarGiro, limpia: alternarLimpia })[b.dataset.accion]();
  });
  function alternarLimpia() { raiz.classList.toggle('limpia'); }

  async function exportar() {
    if (!doc) return;
    aviso('Preparando PNG…');
    try {
      const blob = await doc.exportarPNG();
      const url = URL.createObjectURL(blob);
      const a = el('a');
      a.href = url;
      a.download = (reg.nombre.replace(/[\\/:*?"<>|]+/g, '').trim() || 'lienzo') + '.png';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) { aviso('No se pudo exportar'); }
  }

  // ---------- historia ----------
  function botonesHistoria() {
    $('tlDeshacer').disabled = !doc || !doc.puedeDeshacer();
    $('tlRehacer').disabled = !doc || !doc.puedeRehacer();
  }
  const deshacer = () => { if (doc && doc.deshacer()) botonesHistoria(); };
  const rehacer = () => { if (doc && doc.rehacer()) botonesHistoria(); };
  $('tlDeshacer').addEventListener('click', deshacer);
  $('tlRehacer').addEventListener('click', rehacer);
  $('tlVolver').addEventListener('click', () => alSalir());

  // ---------- panel de capas ----------
  const panel = $('tlCapas');
  const lista = $('tlLista');
  const miniCache = new Map();    // id → {canvas, version}
  let hoja = null;                // animación de la hoja (teléfono)
  const esTelefono = () => ancho <= 700;
  function mostrarCapas(si, animar = true) {
    if (hoja) { hoja.parar(); hoja = null; }
    $('tlCapasBtn').setAttribute('aria-pressed', String(si));
    if (si) {
      panel.hidden = false;
      if (esTelefono() && animar && !reducido()) {
        const w = panel.getBoundingClientRect().width;
        hoja = resorte({ desde: w, hasta: 0, amort: 1, resp: 0.32, alCambiar: (x) => { panel.style.transform = `translateX(${x}px)`; },
          alTerminar: () => { panel.style.transform = ''; hoja = null; } });
      } else { panel.style.transform = ''; if (animar && !esTelefono()) abrirPop(panel); }
    } else if (!panel.hidden) {
      if (esTelefono() && animar && !reducido()) cerrarHoja(0, 0);
      else panel.hidden = true;
    }
    if (!esTelefono()) { pref.capasAbiertas = si; guardarPref(); if (ajustada && doc && animar) ajustar(); }
  }
  function cerrarHoja(desde, v) {
    const w = panel.getBoundingClientRect().width;
    hoja = resorte({ desde, hasta: w, v, amort: 1, resp: 0.28, alCambiar: (x) => { panel.style.transform = `translateX(${x}px)`; },
      alTerminar: () => { panel.hidden = true; panel.style.transform = ''; hoja = null; } });
  }
  $('tlCapasBtn').addEventListener('click', () => mostrarCapas(panel.hidden));
  $('tlCapasCerrar').addEventListener('click', () => mostrarCapas(false));
  // en el teléfono la hoja se arrastra hacia la derecha para cerrarla (sigue al dedo, proyecta la inercia)
  panel.querySelector('.tl-capas-cab').addEventListener('pointerdown', (e) => {
    if (!esTelefono() || e.target.closest('button')) return;
    if (hoja) { hoja.parar(); hoja = null; }
    const cab = e.currentTarget;
    capturar(cab, e.pointerId);
    const w = panel.getBoundingClientRect().width;
    const m = new DOMMatrix(getComputedStyle(panel).transform);
    const x0 = e.clientX - m.m41;
    let ult = [{ x: e.clientX, t: e.timeStamp }];
    const mover = (ev) => {
      let x = ev.clientX - x0;
      if (x < 0) x = -Math.sqrt(-x) * 2;   // resistencia hacia la izquierda
      panel.style.transform = `translateX(${x}px)`;
      ult.push({ x: ev.clientX, t: ev.timeStamp });
      if (ult.length > 5) ult.shift();
    };
    const fin = (ev) => {
      cab.removeEventListener('pointermove', mover); cab.removeEventListener('pointerup', fin); cab.removeEventListener('pointercancel', fin);
      const a = ult[0], b = ult[ult.length - 1];
      const v = b.t > a.t ? (b.x - a.x) / (b.t - a.t) * 1000 : 0;
      const x = new DOMMatrix(getComputedStyle(panel).transform).m41;
      if (x + proyectar(v) > w / 2) { cerrarHoja(x, v); $('tlCapasBtn').setAttribute('aria-pressed', 'false'); }
      else hoja = resorte({ desde: x, hasta: 0, v, amort: 0.8, resp: 0.3, alCambiar: (xx) => { panel.style.transform = `translateX(${xx}px)`; },
        alTerminar: () => { panel.style.transform = ''; hoja = null; } });
    };
    cab.addEventListener('pointermove', mover);
    cab.addEventListener('pointerup', fin);
    cab.addEventListener('pointercancel', fin);
  });

  function miniatura(capa) {
    let m = miniCache.get(capa.id);
    if (!m) {
      const c = el('canvas');
      const e = Math.min(1, 104 / Math.max(doc.ancho, doc.alto));
      c.width = Math.max(1, Math.round(doc.ancho * e)); c.height = Math.max(1, Math.round(doc.alto * e));
      m = { canvas: c, version: -1 };
      miniCache.set(capa.id, m);
    }
    if (m.version !== capa.version && !doc.enTrazo()) {
      const g = m.canvas.getContext('2d');
      g.clearRect(0, 0, m.canvas.width, m.canvas.height);
      g.drawImage(capa.canvas, 0, 0, m.canvas.width, m.canvas.height);
      m.version = capa.version;
    }
    return m.canvas;
  }

  let editando = null;   // id de la capa que se está renombrando
  function pintarCapas() {
    if (!doc) return;
    const filas = [];
    for (let i = doc.capas.length - 1; i >= 0; i--) filas.push(filaCapa(doc.capas[i], i));
    filas.push(filaFondo());
    lista.replaceChildren(...filas);
    const c = doc.capa;
    $('tlModo').value = c.modo;
    if (!arrastrandoOp) { $('tlCapaOp').value = Math.round(c.opacidad * 100); $('tlCapaOpV').textContent = Math.round(c.opacidad * 100) + ' %'; }
    const lleno = !doc.puedeAgregar();
    $('tlCapaNueva').disabled = lleno;
    $('tlCapaDup').disabled = lleno;
    $('tlCapaComb').disabled = doc.activa === 0;
    $('tlCapaElim').disabled = doc.capas.length <= 1;
    const nota = $('tlCapasNota');
    nota.hidden = !lleno;
    nota.textContent = doc.maxCapas < 10 ? `Máximo de capas para este tamaño: ${doc.maxCapas}` : 'Máximo 10 capas';
  }
  function filaCapa(c, i) {
    const li = el('li', 'tl-fila' + (i === doc.activa ? ' activa' : ''));
    li.dataset.i = i;
    li.setAttribute('aria-selected', String(i === doc.activa));
    const ojo = botonIc(c.visible ? 'i-ojo' : 'i-ojo-no', c.visible ? 'Ocultar capa' : 'Mostrar capa');
    if (!c.visible) ojo.classList.add('apagado');
    ojo.addEventListener('click', (e) => { e.stopPropagation(); doc.propiedad(c.id, 'visible', !c.visible); });
    const mini = el('span', 'tl-mini');
    mini.append(miniatura(c));
    const nombre = el('span', 'tl-fila-nombre');
    if (editando === c.id) {
      const inp = el('input');
      inp.value = c.nombre; inp.maxLength = 40;
      inp.setAttribute('aria-label', 'Nombre de la capa');
      const fin = (ok) => { if (editando !== c.id) return; editando = null; if (ok) doc.propiedad(c.id, 'nombre', inp.value); else pintarCapas(); };
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') fin(true); if (e.key === 'Escape') { e.preventDefault(); fin(false); } });
      inp.addEventListener('blur', () => fin(true));
      nombre.append(inp);
      requestAnimationFrame(() => { inp.focus(); inp.select(); });
    } else nombre.textContent = c.nombre;
    const candado = botonIc('i-candado', c.bloqueada ? 'Desbloquear capa' : 'Bloquear capa');
    candado.classList.add('tl-candado');
    if (!c.bloqueada) candado.classList.add('apagado');
    candado.setAttribute('aria-pressed', String(c.bloqueada));
    candado.addEventListener('click', (e) => { e.stopPropagation(); doc.propiedad(c.id, 'bloqueada', !c.bloqueada); });
    li.append(ojo, mini, nombre, candado);
    li.addEventListener('click', () => doc.elegir(doc.indiceDe(c.id)));
    li.addEventListener('dblclick', (e) => { if (e.target.closest('button')) return; editando = c.id; pintarCapas(); });
    li.addEventListener('pointerdown', (e) => iniciarReordenar(e, li, i));
    return li;
  }
  function filaFondo() {
    const li = el('li', 'tl-fila fondo');
    const f = doc.fondo;
    const ojo = botonIc(f.visible ? 'i-ojo' : 'i-ojo-no', f.visible ? 'Ocultar fondo' : 'Mostrar fondo');
    if (!f.visible) ojo.classList.add('apagado');
    ojo.addEventListener('click', () => doc.propiedadFondo('visible', !f.visible));
    const mini = el('button', 'tl-mini');
    mini.type = 'button';
    mini.style.background = f.color;
    mini.setAttribute('aria-label', 'Pintar el fondo con el color principal');
    mini.title = 'Usar el color principal como fondo';
    mini.addEventListener('click', () => doc.propiedadFondo('color', pref.colores[0]));
    li.append(ojo, mini, el('span', 'tl-fila-nombre', 'Fondo'));
    return li;
  }
  // Reordenar: con mouse se arrastra la fila; en pantallas táctiles, manteniendo presionado 0,35 s.
  function iniciarReordenar(e, li, i) {
    if (e.target.closest('button, input') || doc.capas.length < 2) return;
    const y0 = e.clientY;
    const alto = li.getBoundingClientRect().height;
    let activo = false, tLargo = 0;
    const filas = [...lista.querySelectorAll('.tl-fila:not(.fondo)')];
    const visual = doc.capas.length - 1 - i;    // posición en la lista (0 = arriba)
    let destino = visual;
    const activar = () => {
      activo = true;
      capturar(li, e.pointerId);
      li.classList.add('levantada');
      li.style.touchAction = 'none';
      filas.forEach(f => { if (f !== li) f.style.transition = 'transform .18s cubic-bezier(.25,.8,.25,1)'; });
    };
    if (e.pointerType !== 'mouse') tLargo = setTimeout(activar, 350);
    const mover = (ev) => {
      const dy = ev.clientY - y0;
      if (!activo) {
        if (Math.abs(dy) > 6) { if (e.pointerType === 'mouse') activar(); else return limpiar(); }
        else return;
      }
      ev.preventDefault();
      li.style.transform = `translateY(${dy}px)`;
      destino = limitar(Math.round(visual + dy / alto), 0, filas.length - 1);
      filas.forEach((f, k) => {
        if (f === li) return;
        let s = 0;
        if (k > visual && k <= destino) s = -alto;
        if (k < visual && k >= destino) s = alto;
        f.style.transform = s ? `translateY(${s}px)` : '';
      });
    };
    const limpiar = () => {
      clearTimeout(tLargo);
      li.removeEventListener('pointermove', mover); li.removeEventListener('pointerup', soltar); li.removeEventListener('pointercancel', soltar);
    };
    const soltar = () => {
      limpiar();
      if (!activo) return;
      const nuevo = doc.capas.length - 1 - destino;
      if (nuevo !== i) doc.moverCapa(i, nuevo); else pintarCapas();
      // evita que el click de soltar cambie la capa activa
      li.addEventListener('click', (ev) => ev.stopImmediatePropagation(), { once: true, capture: true });
    };
    li.addEventListener('pointermove', mover);
    li.addEventListener('pointerup', soltar);
    li.addEventListener('pointercancel', soltar);
  }

  $('tlModo').addEventListener('change', (e) => doc && doc.propiedad(doc.capa.id, 'modo', e.target.value));
  let arrastrandoOp = false, opAntes = 1;
  $('tlCapaOp').addEventListener('input', (e) => {
    if (!doc) return;
    if (!arrastrandoOp) { arrastrandoOp = true; opAntes = doc.capa.opacidad; }
    $('tlCapaOpV').textContent = e.target.value + ' %';
    doc.propiedad(doc.capa.id, 'opacidad', +e.target.value / 100, { registrar: false });
  });
  $('tlCapaOp').addEventListener('change', (e) => {
    if (!doc) return;
    arrastrandoOp = false;
    doc.propiedad(doc.capa.id, 'opacidad', +e.target.value / 100, { antes: opAntes });
  });
  const avisoLleno = () => aviso(doc.maxCapas < 10 ? `Este tamaño de lienzo admite ${doc.maxCapas} capas en este dispositivo` : 'Máximo 10 capas');
  $('tlCapaNueva').addEventListener('click', () => { if (doc && !doc.nuevaCapa()) avisoLleno(); });
  $('tlCapaDup').addEventListener('click', () => { if (doc && !doc.duplicarCapa()) avisoLleno(); });
  $('tlCapaComb').addEventListener('click', () => doc && doc.combinarAbajo());
  $('tlCapaElim').addEventListener('click', () => doc && doc.eliminarCapa());

  // ---------- cursor del pincel ----------
  function moverCursor(x, y) {
    const h = pref.herr;
    if (!doc || espacio || (h !== 'pincel' && h !== 'goma')) return ocultarCursor();
    const d = pref[h].tamano * vista.escala;
    if (d < 4) return ocultarCursor();
    cursor.hidden = false;
    cursor.style.width = cursor.style.height = d + 'px';
    cursor.style.transform = `translate(${x - d / 2}px, ${y - d / 2}px)`;
    raiz.classList.add('con-cursor');
  }
  function ocultarCursor() { cursor.hidden = true; raiz.classList.remove('con-cursor'); }
  vistaC.addEventListener('pointerleave', ocultarCursor);

  // ---------- entrada sobre el lienzo ----------
  const punteros = new Map();
  let modo = null;        // 'trazo' | 'mano' | 'gesto' | 'gotero' | 'cubeta' | 'espera'
  let trazoId = null, trazoT = 0, trazoMovido = false;
  let mano = null, gesto = null, toque = null, inercia = 0;
  const presion = (e) => e.pointerType === 'pen' ? Math.max(0.02, e.pressure || 0.5) : 1;
  const local = (e) => ({ x: e.clientX, y: e.clientY });

  function tomarColor(e) {
    const p = local(e), d = aDoc(p.x, p.y);
    const hex = doc.muestra(d.x, d.y);
    if (hex) ponerColor(hex, 0);
  }
  function empezarMano(e) {
    modo = 'mano';
    raiz.classList.add('arrastrando');
    mano = { x: e.clientX, y: e.clientY, hist: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
  }
  function empezarGesto() {
    const [a, b] = [...punteros.values()].filter(p => p.tipo === 'touch');
    if (!b) return;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    gesto = { a0: Math.atan2(b.y - a.y, b.x - a.x), d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, e0: vista.escala, g0: vista.giro,
      doc: aDoc(mid.x, mid.y), hist: [{ ...mid, t: performance.now() }] };
    ajustada = false;
  }
  function moverGesto() {
    const t = [...punteros.values()].filter(p => p.tipo === 'touch');
    if (t.length < 2 || !gesto) return;
    const [a, b] = t;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let e = gesto.e0 * d / gesto.d0;
    // resistencia más allá de los límites (en escala logarítmica)
    if (e > ZOOM_MAX) e = ZOOM_MAX * Math.exp(Math.log(e / ZOOM_MAX) * 0.3);
    if (e < ZOOM_MIN) e = ZOOM_MIN * Math.exp(Math.log(e / ZOOM_MIN) * 0.3);
    vista.escala = e;
    vista.giro = gesto.g0 + Math.atan2(b.y - a.y, b.x - a.x) - gesto.a0;
    anclar(gesto.doc, mid);
    gesto.hist.push({ ...mid, t: performance.now() });
    if (gesto.hist.length > 5) gesto.hist.shift();
    pedir();
  }
  function terminarGesto() {
    if (!gesto) return;
    const h = gesto.hist, a = h[0], b = h[h.length - 1];
    const dt = Math.max(1, b.t - a.t);
    gesto = null;
    // encaja: zoom dentro de los límites y giro a 0° si quedó cerca
    const g = Math.atan2(Math.sin(vista.giro), Math.cos(vista.giro));
    const fueraZoom = vista.escala > ZOOM_MAX || vista.escala < ZOOM_MIN;
    const cerca0 = Math.abs(g) < 6 * Math.PI / 180 && g !== 0;
    if (fueraZoom || cerca0) {
      const p = { x: b.x, y: b.y };
      const d = aDoc(p.x, p.y);
      const v0 = { ...vista };
      vista.escala = limitar(vista.escala, ZOOM_MIN, ZOOM_MAX);
      if (cerca0) vista.giro = 0;
      anclar(d, p);
      const dest = { ...vista };
      Object.assign(vista, v0);
      irA(dest);
    } else lanzar((b.x - a.x) / dt * 1000, (b.y - a.y) / dt * 1000);
  }
  // inercia al soltar la vista: sigue a la velocidad del dedo y desacelera como el scroll
  function lanzar(vx, vy) {
    if (reducido() || Math.hypot(vx, vy) < 250) return;
    cancelAnimationFrame(inercia);
    let t0 = performance.now();
    const paso = (t) => {
      const dt = t - t0; t0 = t;
      const f = Math.pow(0.998, dt);
      vista.cx += vx * dt / 1000; vista.cy += vy * dt / 1000;
      vx *= f; vy *= f;
      pedir();
      if (Math.hypot(vx, vy) > 20) inercia = requestAnimationFrame(paso);
    };
    inercia = requestAnimationFrame(paso);
  }

  vistaC.addEventListener('pointerdown', (e) => {
    if (!doc) return;
    pararAnim(); cancelAnimationFrame(inercia);
    if (popAbierto()) { cerrarPops(); return; }
    capturar(vistaC, e.pointerId);
    if (e.pointerType === 'pen') lapizVisto = true;
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, tipo: e.pointerType });
    if (e.pointerType === 'touch') {
      const n = [...punteros.values()].filter(p => p.tipo === 'touch').length;
      if (!toque) toque = { t: performance.now(), max: 0, movido: false };
      toque.max = Math.max(toque.max, n);
      if (n >= 2) {
        // un segundo dedo convierte el inicio de trazo en gesto de vista
        if (modo === 'trazo') {
          if (performance.now() - trazoT < 300 || !trazoMovido) doc.cancelarTrazo(); else doc.terminarTrazo();
          trazoId = null;
        }
        raiz.classList.remove('arrastrando');
        modo = 'gesto';
        empezarGesto();
        return;
      }
      if (lapizVisto) { empezarMano(e); return; }   // rechazo de palma: con lápiz, el dedo solo mueve
    }
    if (modo) return;
    ocultarCursor();
    if (e.button === 1 || espacio || pref.herr === 'mano') { e.preventDefault(); empezarMano(e); return; }
    if (e.button !== 0) return;
    const d = aDoc(e.clientX, e.clientY);
    const h = (alt && pref.herr === 'pincel') ? 'gotero' : pref.herr;
    if (h === 'pincel' || h === 'goma') {
      const r = doc.empezarTrazo(d.x, d.y, presion(e), opcionesTrazo(h));
      if (r !== 'ok') { aviso(r === 'oculta' ? 'La capa está oculta' : 'La capa está bloqueada'); return; }
      modo = 'trazo'; trazoId = e.pointerId; trazoT = performance.now(); trazoMovido = false;
      pedir();
    } else if (h === 'gotero') { modo = 'gotero'; tomarColor(e); }
    else if (h === 'cubeta') { modo = 'cubeta'; }
  });

  vistaC.addEventListener('pointermove', (e) => {
    if (!doc) return;
    const p = punteros.get(e.pointerId);
    if (!p) {
      if (e.pointerType !== 'touch') moverCursor(e.clientX, e.clientY);
      return;
    }
    p.x = e.clientX; p.y = e.clientY;
    if (toque && Math.hypot(p.x - p.x0, p.y - p.y0) > 10) toque.movido = true;
    if (modo === 'trazo' && e.pointerId === trazoId) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of (evs.length ? evs : [e])) {
        const d = aDoc(ev.clientX, ev.clientY);
        doc.moverTrazo(d.x, d.y, presion(ev));
      }
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > 3) trazoMovido = true;
      if (e.pointerType !== 'touch') moverCursor(e.clientX, e.clientY);
      pedir();
    } else if (modo === 'mano' && mano) {
      vista.cx += e.clientX - mano.x; vista.cy += e.clientY - mano.y;
      mano.x = e.clientX; mano.y = e.clientY;
      mano.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
      if (mano.hist.length > 5) mano.hist.shift();
      ajustada = false;
      pedir();
    } else if (modo === 'gesto') moverGesto();
    else if (modo === 'gotero') tomarColor(e);
  });

  function soltar(e, cancelado) {
    const p = punteros.get(e.pointerId);
    if (!p) return;
    punteros.delete(e.pointerId);
    if (modo === 'trazo' && e.pointerId === trazoId) {
      doc.terminarTrazo();
      usarReciente(pref.colores[0]);
      trazoId = null; modo = null;
    } else if (modo === 'gotero') {
      if (!cancelado) usarReciente(pref.colores[0]);
      modo = null;
    } else if (modo === 'cubeta') {
      modo = null;
      if (!cancelado && Math.hypot(p.x - p.x0, p.y - p.y0) < 10) {
        const d = aDoc(p.x, p.y);
        const r = doc.rellenar(d.x, d.y, pref.colores[0], { tolerancia: pref.cubeta.tolerancia, todas: pref.cubeta.todas, opacidad: pref.cubeta.opacidad });
        if (r === 'oculta') aviso('La capa está oculta');
        else if (r === 'bloqueada') aviso('La capa está bloqueada');
        else if (r === 'ok') usarReciente(pref.colores[0]);
      }
    } else if (modo === 'mano') {
      raiz.classList.remove('arrastrando');
      const h = mano.hist, a = h[0], b = h[h.length - 1];
      const dt = Math.max(1, b.t - a.t);
      mano = null; modo = null;
      if (performance.now() - b.t < 80) lanzar((b.x - a.x) / dt * 1000, (b.y - a.y) / dt * 1000);
    } else if (modo === 'gesto') {
      const quedan = [...punteros.values()].filter(q => q.tipo === 'touch').length;
      if (quedan < 2) { terminarGesto(); modo = quedan ? 'espera' : null; }
    }
    if (!punteros.size) {
      if (modo === 'espera') modo = null;
      // toques rápidos sin mover: 2 dedos deshace, 3 rehace, 4 pantalla limpia
      if (toque && !toque.movido && performance.now() - toque.t < 320 && !cancelado) {
        if (toque.max === 2) deshacer();
        else if (toque.max === 3) rehacer();
        else if (toque.max >= 4) alternarLimpia();
      }
      toque = null;
    }
  }
  vistaC.addEventListener('pointerup', (e) => soltar(e, false));
  vistaC.addEventListener('pointercancel', (e) => soltar(e, true));
  vistaC.addEventListener('contextmenu', (e) => e.preventDefault());

  vistaC.addEventListener('wheel', (e) => {
    if (!doc) return;
    e.preventDefault();
    pararAnim(); cancelAnimationFrame(inercia);
    const p = local(e);
    if (e.ctrlKey || e.altKey || !e.shiftKey) {
      // rueda: zoom hacia el cursor (los pellizcos del touchpad llegan con ctrlKey)
      const k = e.ctrlKey ? 0.01 : 0.0018;
      zoomEn(Math.exp(-e.deltaY * k), p);
    } else {
      vista.cx -= e.deltaY; ajustada = false; pedir();
    }
  }, { passive: false });

  // ---------- teclado (atajos de Photoshop) ----------
  const activo = () => doc && !raiz.hidden;
  document.addEventListener('keydown', (e) => {
    if (!activo()) return;
    if (e.target.closest && e.target.closest('input, select, textarea') && e.key !== 'Escape') return;
    if (document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    alt = e.altKey;
    if (ctrl) {
      if (k === 'z' && e.shiftKey) { e.preventDefault(); rehacer(); }
      else if (k === 'z') { e.preventDefault(); deshacer(); }
      else if (k === 'y') { e.preventDefault(); rehacer(); }
      else if (k === '0') { e.preventDefault(); ajustar(); }
      else if (k === '1') { e.preventDefault(); tamanoReal(); }
      else if (k === '=' || k === '+') { e.preventDefault(); zoomEn(1.25, null, true); }
      else if (k === '-') { e.preventDefault(); zoomEn(0.8, null, true); }
      else if (k === 'n' && e.shiftKey) { e.preventDefault(); if (!doc.nuevaCapa()) avisoLleno(); }
      else if (k === 'j') { e.preventDefault(); if (!doc.duplicarCapa()) avisoLleno(); }
      else if (k === 'e') { e.preventDefault(); doc.combinarAbajo(); }
      else if (k === 's') { e.preventDefault(); guardar(); }
      return;
    }
    if (e.key === 'Escape') {
      if (popAbierto()) { e.preventDefault(); cerrarPops(); }
      else if (doc.enTrazo()) { e.preventDefault(); doc.cancelarTrazo(); modo = null; trazoId = null; }
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      if (!espacio) { espacio = true; raiz.dataset.herr = 'mano'; ocultarCursor(); }
      return;
    }
    if (e.key === 'Tab') { e.preventDefault(); alternarLimpia(); return; }
    if (e.key === 'F7') { e.preventDefault(); mostrarCapas(panel.hidden); return; }
    const mapa = { b: 'pincel', e: 'goma', g: 'cubeta', i: 'gotero', h: 'mano' };
    if (mapa[k]) { elegirHerr(mapa[k]); return; }
    if (k === 'x') { intercambiar(); return; }
    if (k === 'd') { pref.colores = ['#000000', '#ffffff']; pintarColores(); guardarPref(); return; }
    const o = opActual();
    if ((k === '[' || k === ']') && o.tamano != null) {
      const t = o.tamano, paso = t < 10 ? 1 : t < 50 ? 5 : t < 100 ? 10 : 25;
      cambiarOp('tamano', limitar(t + (k === ']' ? paso : -paso), 1, 500));
      return;
    }
    if (/^[0-9]$/.test(k) && o.opacidad != null) { cambiarOp('opacidad', k === '0' ? 1 : +k / 10); return; }
  });
  document.addEventListener('keyup', (e) => {
    alt = e.altKey;
    if (e.key === ' ' && espacio) { espacio = false; if (doc) raiz.dataset.herr = pref.herr; }
  });
  window.addEventListener('blur', () => { alt = false; if (espacio) { espacio = false; raiz.dataset.herr = pref.herr; } });

  return { abrir, cerrar, guardar, abierto: () => !!doc, idActual: () => reg && reg.id };
}
