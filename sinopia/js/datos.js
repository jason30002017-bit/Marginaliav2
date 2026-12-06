// Sinopia — datos: lienzos en IndexedDB y ajustes en localStorage.
// Próxima etapa: cada lienzo tendrá `capas` (aún no existe).

const DB_NOMBRE = 'sinopia';
const DB_VERSION = 1;
const STORE = 'lienzos';

let _db = null;
function abrirDb() {
  if (_db) return _db;
  _db = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NOMBRE, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { _db = null; reject(req.error); };
  });
  return _db;
}

async function tx(modo, fn) {
  const db = await abrirDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, modo);
    const st = t.objectStore(STORE);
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
  await tx('readwrite', st => st.put(copia));
  return copia;
}
export async function eliminar(id) {
  await tx('readwrite', st => st.delete(id));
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
