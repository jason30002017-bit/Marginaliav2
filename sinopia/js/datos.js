// Sinopia — datos: lienzos en IndexedDB y ajustes en localStorage.
// v2: almacén «pixeles» con las capas de cada lienzo (Blobs PNG), validado al leer.

const DB_NOMBRE = 'sinopia';
const DB_VERSION = 2;
const STORE = 'lienzos';
const PIX = 'pixeles';
export const MAX_CAPAS = 10;
export const MODOS = ['source-over', 'multiply', 'screen', 'overlay'];
export const TIPOS_CAPA = ['normal', 'boceto'];
export const MAX_REFS = 6;
const TIPOS_IMAGEN = ['image/png', 'image/webp', 'image/jpeg'];
const esHexColor = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

let _db = null;
function abrirDb() {
  if (_db) return _db;
  _db = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NOMBRE, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(PIX)) db.createObjectStore(PIX, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { _db = null; reject(req.error); };
  });
  return _db;
}

async function tx(modo, fn, stores = STORE) {
  const db = await abrirDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, modo);
    const st = Array.isArray(stores) ? stores.map(n => t.objectStore(n)) : t.objectStore(stores);
    let res;
    const r = fn(st);
    if (r) r.onsuccess = () => { res = r.result; };
    t.oncomplete = () => resolve(res);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

function nuevoId() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'l-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function limpiarNombre(n) {
  const s = typeof n === 'string' ? n.trim().slice(0, 80) : '';
  return s || 'Lienzo sin título';
}
function limpiarMedida(v, def) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return def;
  return Math.min(8192, Math.max(16, n));
}
function limpiarFondo(f) {
  return typeof f === 'string' && /^#[0-9a-f]{6}$/i.test(f) ? f.toLowerCase() : '#ffffff';
}

export async function listar() {
  const todos = await tx('readonly', st => st.getAll());
  return todos || [];
}
export async function obtener(id) {
  return (await tx('readonly', st => st.get(id))) || null;
}
export async function crear({ nombre, ancho, alto, fondo } = {}) {
  const ahora = Date.now();
  const reg = {
    id: nuevoId(),
    nombre: limpiarNombre(nombre),
    ancho: limpiarMedida(ancho, 2048),
    alto: limpiarMedida(alto, 2048),
    fondo: limpiarFondo(fondo),
    creado: ahora,
    editado: ahora,
  };
  await tx('readwrite', st => st.put(reg));
  return reg;
}
export async function renombrar(id, nombre) {
  const reg = await obtener(id);
  if (!reg) return null;
  reg.nombre = limpiarNombre(nombre);
  reg.editado = Date.now();
  await tx('readwrite', st => st.put(reg));
  return reg;
}
export async function duplicar(id) {
  const reg = await obtener(id);
  if (!reg) return null;
  const ahora = Date.now();
  const copia = { ...reg, id: nuevoId(), nombre: limpiarNombre(reg.nombre + ' (copia)'), creado: ahora, editado: ahora };
  const pix = await tx('readonly', st => st.get(id), PIX);
  await tx('readwrite', ([sl, sp]) => {
    sl.put(copia);
    if (pix) sp.put({ ...pix, id: copia.id });
  }, [STORE, PIX]);
  return copia;
}
export async function eliminar(id) {
  await tx('readwrite', ([sl, sp]) => { sl.delete(id); sp.delete(id); }, [STORE, PIX]);
}

// ---------- Píxeles (capas) ----------
export function limpiarNombreCapa(n, def = 'Capa') {
  const s = typeof n === 'string' ? n.replace(/[\x00-\x1f]/g, '').trim().slice(0, 40) : '';
  return s || def;
}
function limpiarCapa(c, i) {
  if (!c || typeof c !== 'object') return null;
  if (!(c.png instanceof Blob) || c.png.type !== 'image/png') return null;
  const op = Number(c.opacidad);
  return {
    id: typeof c.id === 'string' && c.id.length <= 64 ? c.id : nuevoId(),
    nombre: limpiarNombreCapa(c.nombre, `Capa ${i + 1}`),
    opacidad: Number.isFinite(op) ? Math.min(1, Math.max(0, op)) : 1,
    visible: c.visible !== false,
    bloqueada: c.bloqueada === true,
    alfa: c.alfa === true,
    modo: MODOS.includes(c.modo) ? c.modo : 'source-over',
    tipo: TIPOS_CAPA.includes(c.tipo) ? c.tipo : 'normal',
    tinte: esHexColor(c.tinte) ? c.tinte.toLowerCase() : null,
    png: c.png,
  };
}
// Referencias: imagen recodificada + posición relativa a la vista (fracciones 0–1).
function limpiarRef(r) {
  if (!r || typeof r !== 'object') return null;
  if (!(r.img instanceof Blob) || !TIPOS_IMAGEN.includes(r.img.type) || r.img.size > 12 * 1024 * 1024) return null;
  const f = (v, def, a = 0, b = 1) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def;
  return {
    id: typeof r.id === 'string' && r.id.length <= 64 ? r.id : nuevoId(),
    img: r.img,
    x: f(r.x, 0.6), y: f(r.y, 0.15), w: f(r.w, 0.3, 0.08, 1),
    min: r.min === true,
  };
}
// Devuelve {capas, activa} validado, o null si el lienzo aún no tiene píxeles.
// Una capa dañada se descarta sola; no se pierde el lienzo entero.
export async function leerPixeles(id) {
  const r = await tx('readonly', st => st.get(id), PIX);
  if (!r || !Array.isArray(r.capas)) return null;
  const capas = r.capas.slice(0, MAX_CAPAS).map(limpiarCapa).filter(Boolean);
  if (!capas.length) return null;
  const activa = capas.some(c => c.id === r.activa) ? r.activa : capas[capas.length - 1].id;
  const refs = Array.isArray(r.refs) ? r.refs.slice(0, MAX_REFS).map(limpiarRef).filter(Boolean) : [];
  return { capas, activa, fondoVisible: r.fondoVisible !== false, refs };
}
// Guarda capas + miniatura y actualiza la fecha de edición, en una sola transacción.
export async function guardarPixeles(id, { capas, activa, fondo, fondoVisible, refs = [] }, mini) {
  const limpias = capas.slice(0, MAX_CAPAS).map(limpiarCapa).filter(Boolean);
  const refsLimpias = refs.slice(0, MAX_REFS).map(limpiarRef).filter(Boolean);
  const reg = await obtener(id);
  if (!reg) return null;
  reg.editado = Date.now();
  if (mini instanceof Blob) reg.mini = mini;
  if (fondo) reg.fondo = limpiarFondo(fondo);
  await tx('readwrite', ([sl, sp]) => {
    sl.put(reg);
    sp.put({ id, capas: limpias, activa: typeof activa === 'string' ? activa : null, fondoVisible: fondoVisible !== false, refs: refsLimpias });
  }, [STORE, PIX]);
  return reg;
}

// ---------- Ajustes (localStorage) ----------
const CLAVE_AJUSTES = 'sinopia-ajustes';
export const AJUSTES_DEF = { introVista: false, teoVisto: false, saltarIntro: false, movimiento: 'auto', efectos: true, texto: 'normal' };
const VALIDOS = {
  movimiento: ['auto', 'reducido', 'completo'],
  texto: ['pequeno', 'normal', 'grande'],
};

export function leerAjustes() {
  const a = { ...AJUSTES_DEF };
  try {
    const o = JSON.parse(localStorage.getItem(CLAVE_AJUSTES));
    if (o && typeof o === 'object') {
      for (const k of Object.keys(AJUSTES_DEF)) {
        const v = o[k];
        if (typeof AJUSTES_DEF[k] === 'boolean') { if (typeof v === 'boolean') a[k] = v; }
        else if (VALIDOS[k] && VALIDOS[k].includes(v)) a[k] = v;
      }
    }
  } catch (e) { /* ajustes dañados: valores por defecto */ }
  return a;
}
export function guardarAjustes(obj) {
  const a = { ...leerAjustes(), ...(obj && typeof obj === 'object' ? obj : {}) };
  const limpio = { ...AJUSTES_DEF };
  for (const k of Object.keys(AJUSTES_DEF)) {
    if (typeof AJUSTES_DEF[k] === 'boolean') { if (typeof a[k] === 'boolean') limpio[k] = a[k]; }
    else if (VALIDOS[k].includes(a[k])) limpio[k] = a[k];
  }
  try { localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(limpio)); } catch (e) { /* sin almacenamiento */ }
  return limpio;
}
