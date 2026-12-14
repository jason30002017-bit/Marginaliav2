// Pruebas del motor de pintura de Sinopia. No las enlaza ninguna página: se corren en el navegador,
// con el servidor local, desde la consola o una herramienta:
//   (await import('/sinopia/pruebas/motor.pruebas.js?' + Date.now())).correr()
// Devuelve { ok, fallos }. Cada prueba arma documentos pequeños en memoria; no toca IndexedDB.
import { Documento, pincelPorId } from '../js/motor.js';

const pruebas = [];
const p = (nombre, fn) => pruebas.push({ nombre, fn });
function afirmar(cond, msj) { if (!cond) throw new Error(msj); }
const px = (doc, x, y, c = doc.capa) => Array.from(c.canvas.getContext('2d').getImageData(x, y, 1, 1).data);

async function nuevoDoc(ancho = 20, alto = 20) {
  const doc = new Documento({ ancho, alto, fondo: '#ffffff' });
  await doc.cargar(null);
  return doc;
}
function rect(doc, color, x, y, w, h) {
  const g = doc.capa.canvas.getContext('2d');
  g.fillStyle = color; g.fillRect(x, y, w, h);
}
function trazo(doc, id, color, puntos, extra = {}) {
  const op = { ...pincelPorId(id), herramienta: 'pincel', color, ...extra };
  const [x0, y0] = puntos[0];
  const r = doc.empezarTrazo(x0, y0, 1, op);
  if (r !== 'ok') return r;
  for (const [x, y] of puntos.slice(1)) doc.moverTrazo(x, y, 1);
  doc.terminarTrazo();
  return 'ok';
}
const linea = (x0, y0, x1, y1, n = 30) => Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]);

// ---------- Tarea 1: transparencia bloqueada ----------
async function docAlfa() {
  const doc = await nuevoDoc();
  rect(doc, '#ff0000', 0, 0, 10, 20);
  doc.propiedad(doc.capa.id, 'alfa', true);
  return doc;
}
p('alfa: pincel solo tiñe lo pintado', async () => {
  const doc = await docAlfa();
  trazo(doc, 'duro', '#0000ff', linea(0, 10, 19, 10), { tamano: 30, suavizado: 0 });
  const a = px(doc, 5, 10), b = px(doc, 15, 10);
  afirmar(a[2] > 200 && a[0] < 50 && a[3] === 255, `(5,10) debía ser azul opaco: ${a}`);
  afirmar(b[3] === 0, `(15,10) debía seguir transparente: ${b}`);
});
p('alfa: goma devuelve alfa', async () => {
  const doc = await docAlfa();
  const r = doc.empezarTrazo(5, 5, 1, { ...pincelPorId('duro'), herramienta: 'goma', color: '#000000' });
  afirmar(r === 'alfa', `devolvió ${r}`);
});
p('alfa: mover devuelve alfa', async () => {
  const doc = await docAlfa();
  const r = doc.empezarMover();
  afirmar(r === 'alfa', `devolvió ${r}`);
});
p('alfa: cubeta no crea pintura', async () => {
  const doc = await docAlfa();
  doc.rellenar(15, 10, '#00ff00');
  afirmar(px(doc, 15, 10)[3] === 0, `(15,10) debía seguir transparente: ${px(doc, 15, 10)}`);
  doc.rellenar(5, 10, '#00ff00', { tolerancia: 255 });
  const a = px(doc, 5, 10);
  afirmar(a[1] > 200 && a[0] < 50 && a[3] === 255, `(5,10) debía ser verde opaco: ${a}`);
});
p('alfa: deshacer', async () => {
  const doc = await nuevoDoc();
  doc.propiedad(doc.capa.id, 'alfa', true);
  afirmar(doc.capa.alfa === true, 'no se activó');
  doc.deshacer();
  afirmar(doc.capa.alfa === false, `tras deshacer: ${doc.capa.alfa}`);
});
p('alfa: se guarda', async () => {
  const doc = await docAlfa();
  const s = await doc.serializar();
  afirmar(s.capas[0].alfa === true, `serializado: ${s.capas[0].alfa}`);
  const otro = await nuevoDoc();
  await otro.cargar(s);
  afirmar(otro.capa.alfa === true, `al cargar: ${otro.capa.alfa}`);
});

// ---------- Tarea 2: cerrar huecos ----------
// Anillo negro de 2 px (5..34) con un hueco de 2 px en el lado derecho (filas 19–20).
async function docAnillo() {
  const doc = await nuevoDoc(40, 40);
  const g = doc.capa.canvas.getContext('2d');
  g.fillStyle = '#000000'; g.fillRect(5, 5, 30, 30);
  g.clearRect(7, 7, 26, 26);
  g.clearRect(33, 19, 2, 2);
  return doc;
}
function rojos(doc) {
  const d = doc.capa.canvas.getContext('2d').getImageData(0, 0, doc.ancho, doc.alto).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 3] > 200) n++;
  return n;
}
p('huecos: sin cierre se cuela', async () => {
  const doc = await docAnillo();
  doc.rellenar(20, 20, '#ff0000');
  afirmar(px(doc, 38, 20)[0] === 255, `(38,20) debía pintarse: ${px(doc, 38, 20)}`);
});
p('huecos: con 2 no se cuela', async () => {
  const doc = await docAnillo();
  doc.rellenar(20, 20, '#ff0000', { huecos: 2 });
  afirmar(px(doc, 38, 20)[3] === 0, `(38,20) debía seguir vacío: ${px(doc, 38, 20)}`);
  afirmar(px(doc, 20, 20)[0] === 255, `(20,20) debía ser rojo: ${px(doc, 20, 20)}`);
  afirmar(px(doc, 8, 8)[0] === 255 && px(doc, 8, 8)[3] === 255, `esquina (8,8) debía ser roja: ${px(doc, 8, 8)}`);
  afirmar(px(doc, 7, 7)[0] === 255, `borde (7,7) debía ser rojo: ${px(doc, 7, 7)}`);
});
p('huecos: sobre la línea', async () => {
  const a = await docAnillo(), b = await docAnillo();
  a.rellenar(5, 20, '#ff0000');
  b.rellenar(5, 20, '#ff0000', { huecos: 2 });
  afirmar(rojos(a) > 0 && rojos(a) === rojos(b), `sin huecos ${rojos(a)}, con huecos ${rojos(b)}`);
});
p('huecos: varita', async () => {
  const doc = await docAnillo();
  doc.seleccionar('varita', { x: 20, y: 20, tolerancia: 32, todas: false, huecos: 2 });
  const m = doc.sel.mascara.getContext('2d');
  const fuera = m.getImageData(38, 20, 1, 1).data[3], dentro = m.getImageData(20, 20, 1, 1).data[3];
  afirmar(fuera === 0 && dentro > 0, `fuera ${fuera}, dentro ${dentro}`);
});

// ---------- Tarea 3: pinceles cuadrado, brocha plana y óleo ----------
const alfaEn = (doc, x, y) => px(doc, x, y)[3];
function extension(doc, fijo, eje) {
  // cuántos píxeles pintados (alfa > 128) hay en la columna x = fijo (eje 'y') o en la fila y = fijo (eje 'x')
  let n = 0;
  for (let i = 0; i < doc.alto; i++) if ((eje === 'y' ? alfaEn(doc, fijo, i) : alfaEn(doc, i, fijo)) > 128) n++;
  return n;
}
p('cuadrado: esquinas llenas', async () => {
  const doc = await nuevoDoc();
  trazo(doc, 'cuadrado', '#000000', [[10, 10]], { tamano: 10, dureza: 1 });
  afirmar(alfaEn(doc, 6, 6) > 200, `(6,6) debía estar pintado: ${px(doc, 6, 6)}`);
  afirmar(alfaEn(doc, 3, 3) === 0, `(3,3) debía quedar fuera: ${px(doc, 3, 3)}`);
});
p('plano: el lado ancho va de través', async () => {
  const h = await nuevoDoc(40, 40);
  trazo(h, 'brocha', '#000000', linea(5, 20, 35, 20), { tamano: 20, suavizado: 0, dureza: 1 });
  afirmar(extension(h, 20, 'y') >= 16, `alto del trazo horizontal: ${extension(h, 20, 'y')}`);
  afirmar(alfaEn(h, 1, 20) === 0, `antes del inicio debía estar vacío: ${px(h, 1, 20)}`);
  const v = await nuevoDoc(40, 40);
  trazo(v, 'brocha', '#000000', linea(20, 5, 20, 35), { tamano: 20, suavizado: 0, dureza: 1 });
  afirmar(extension(v, 20, 'x') >= 16, `ancho del trazo vertical: ${extension(v, 20, 'x')}`);
  afirmar(alfaEn(v, 20, 1) === 0, `antes del inicio debía estar vacío: ${px(v, 20, 1)}`);
});
p('oleo: mezcla', async () => {
  const doc = await nuevoDoc(40, 40);
  rect(doc, '#0000ff', 0, 0, 40, 40);
  trazo(doc, 'oleo', '#ff0000', linea(5, 20, 35, 20), { tamano: 12, suavizado: 0 });
  const c = px(doc, 30, 20);
  afirmar(c[0] > 40 && c[2] > 40, `(30,20) debía mezclar rojo y azul: ${c}`);
});
p('oleo: vacío no ensucia', async () => {
  const doc = await nuevoDoc(40, 40);
  trazo(doc, 'oleo', '#ff0000', linea(5, 20, 35, 20), { tamano: 12, suavizado: 0 });
  const c = px(doc, 30, 20);
  afirmar(c[0] > 230 && c[1] < 25 && c[2] < 25 && c[3] > 200, `(30,20) debía ser rojo: ${c}`);
});
p('oleo: respeta alfa', async () => {
  const doc = await docAlfa();
  trazo(doc, 'oleo', '#0000ff', linea(0, 10, 19, 10), { tamano: 12, suavizado: 0 });
  afirmar(alfaEn(doc, 15, 10) === 0, `(15,10) debía seguir transparente: ${px(doc, 15, 10)}`);
  afirmar(px(doc, 5, 10)[2] > 40, `(5,10) debía teñirse: ${px(doc, 5, 10)}`);
});
p('oleo: respeta selección', async () => {
  const doc = await nuevoDoc(40, 40);
  doc.seleccionar('rect', { x: 0, y: 0, w: 20, h: 40 });
  trazo(doc, 'oleo', '#ff0000', linea(5, 20, 35, 20), { tamano: 12, suavizado: 0 });
  afirmar(alfaEn(doc, 10, 20) > 200 && alfaEn(doc, 30, 20) === 0, `dentro ${alfaEn(doc, 10, 20)}, fuera ${alfaEn(doc, 30, 20)}`);
});

// ---------- Revisión final ----------
p('revision: huecos no cruza una diagonal fina', async () => {
  const doc = await nuevoDoc(40, 40);
  const g = doc.capa.canvas.getContext('2d');
  g.fillStyle = '#000000';
  for (let i = 0; i < 40; i++) g.fillRect(i, i, 1, 1);   // diagonal de 1 px que parte el lienzo en dos
  doc.rellenar(30, 5, '#ff0000', { huecos: 8 });
  let cruzados = 0;
  for (let y = 0; y < 40; y++) for (let x = 0; x < y; x++) if (px(doc, x, y)[3] > 0) cruzados++;
  afirmar(cruzados === 0, `${cruzados} píxeles pintados al otro lado de la diagonal`);
  afirmar(px(doc, 30, 5)[0] === 255, 'el lado tocado debía pintarse');
});
p('revision: brocha plana gira con pasos pequeños', async () => {
  const v = await nuevoDoc(40, 40);
  const pts = Array.from({ length: 101 }, (_, i) => [20, 5 + i * 0.3]);
  trazo(v, 'brocha', '#000000', pts, { tamano: 20, suavizado: 0, dureza: 1 });
  afirmar(extension(v, 20, 'x') >= 16, `ancho del trazo vertical lento: ${extension(v, 20, 'x')}`);
});
p('revision: borrar selección respeta alfa', async () => {
  const doc = await docAlfa();
  doc.seleccionarTodo();
  const r = doc.borrarSel();
  afirmar(r === 'alfa', `devolvió ${r}`);
  afirmar(px(doc, 5, 10)[3] === 255, 'no debía borrar');
});
p('revision: rellenar selección respeta alfa', async () => {
  const doc = await docAlfa();
  doc.seleccionarTodo();
  doc.rellenarSel('#00ff00');
  afirmar(px(doc, 15, 10)[3] === 0, `(15,10) debía seguir transparente: ${px(doc, 15, 10)}`);
  afirmar(px(doc, 5, 10)[1] > 200, `(5,10) debía teñirse: ${px(doc, 5, 10)}`);
});
p('revision: óleo respeta el borde suave de la selección', async () => {
  const doc = await nuevoDoc(60, 40);
  doc.seleccionar('rect', { x: 0, y: 0, w: 30, h: 40 }, { calado: 8 });
  trazo(doc, 'oleo', '#ff0000', linea(2, 20, 58, 20, 60), { tamano: 16, suavizado: 0 });
  const m = doc.sel.mascara.getContext('2d');
  let revisados = 0;
  for (let x = 20; x < 45; x++) {
    const ma = m.getImageData(x, 20, 1, 1).data[3];
    if (ma < 40 || ma > 200) continue;
    revisados++;
    const a = alfaEn(doc, x, 20);
    afirmar(a <= ma + 30, `x=${x}: máscara ${ma}, pintado ${a}`);
  }
  afirmar(revisados > 0, 'no hubo borde suave que revisar');
});

export async function correr(filtro = '') {
  let ok = 0;
  const fallos = [];
  for (const t of pruebas) {
    if (filtro && !t.nombre.startsWith(filtro)) continue;
    try { await t.fn(); ok++; } catch (e) { fallos.push(`${t.nombre}: ${e.message}`); }
  }
  return { ok, fallos };
}
