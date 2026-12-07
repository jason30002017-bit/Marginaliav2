// Sinopia — imágenes de referencia: recuadros flotantes sobre la mesa, fuera de la hoja.
// No son parte del dibujo. Se mueven, se escalan, se cierran y el cuentagotas puede tomar color de ellas.
// Posición en fracciones de la vista (0–1) para que funcionen igual en el teléfono y en la PC.
const nuevoId = () => (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID()
  : 'r-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const LADO_MAX = 1600;   // las referencias se recodifican a este lado como máximo

// Recodifica cualquier imagen a WebP (o PNG si el navegador no sabe): nunca se guarda el archivo original.
export async function recodificar(fuente, lado = LADO_MAX) {
  const e = Math.min(1, lado / Math.max(fuente.width, fuente.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(fuente.width * e));
  c.height = Math.max(1, Math.round(fuente.height * e));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(fuente, 0, 0, c.width, c.height);
  let b = await new Promise((res) => c.toBlob(res, 'image/webp', 0.88));
  if (!b || b.type !== 'image/webp') b = await new Promise((res) => c.toBlob(res, 'image/png'));
  return b;
}

export function crearReferencias({ capa, herramienta, alTomarColor, alCambiar, arriba = () => 0 }) {
  let refs = [];          // {id, img: Blob, x, y, w, min, nodo, lienzo}
  let marco = true;
  let esperando = false;
  const vista = () => capa.getBoundingClientRect();

  function colocar(r) {
    const v = vista();
    if (v.width < 50 || v.height < 50) {   // aún oculto: se reintenta cuando la vista tenga tamaño
      if (!esperando) { esperando = true; requestAnimationFrame(() => { esperando = false; if (capa.isConnected) recolocar(); }); }
      return;
    }
    const w = r.w * v.width;
    const ratio = r.lienzo.height / r.lienzo.width || 1;
    const h = w * ratio;
    r.x = limitar(r.x, 0, Math.max(0, 1 - 40 / v.width));
    r.y = limitar(r.y, Math.min(0.5, arriba() / v.height), Math.max(0, 1 - 40 / v.height));   // nunca bajo las barras
    r.nodo.style.width = w + 'px';
    r.nodo.style.transform = `translate(${r.x * v.width}px, ${r.y * v.height}px)`;
    r.nodo.querySelector('.tl-ref-img').style.height = h + 'px';
  }
  function recolocar() { refs.forEach(colocar); }
  if (globalThis.ResizeObserver) new ResizeObserver(recolocar).observe(capa);

  async function crearNodo(r) {
    const nodo = document.createElement('div');
    nodo.className = 'tl-ref' + (marco ? ' marco' : '');
    nodo.setAttribute('role', 'figure');
    nodo.setAttribute('aria-label', 'Imagen de referencia');
    const lienzo = document.createElement('canvas');
    lienzo.className = 'tl-ref-img';
    const bmp = await createImageBitmap(r.img);
    lienzo.width = bmp.width; lienzo.height = bmp.height;
    lienzo.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0);
    bmp.close && bmp.close();
    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.className = 'tl-ref-cerrar';
    cerrar.setAttribute('aria-label', 'Quitar referencia');
    cerrar.textContent = '×';
    const tam = document.createElement('span');
    tam.className = 'tl-ref-tam';
    tam.setAttribute('aria-hidden', 'true');
    const repisa = document.createElement('span');
    repisa.className = 'tl-ref-repisa';
    repisa.setAttribute('aria-hidden', 'true');
    nodo.append(lienzo, repisa, cerrar, tam);
    r.nodo = nodo; r.lienzo = lienzo;
    cerrar.addEventListener('click', (e) => { e.stopPropagation(); quitar(r.id); });
    nodo.addEventListener('pointerdown', (e) => arrastrar(e, r));
    capa.append(nodo);
    colocar(r);
  }

  // Arrastrar mueve; desde la esquina escala. Con el cuentagotas, tocar la imagen toma su color.
  function arrastrar(e, r) {
    if (e.target.closest('.tl-ref-cerrar')) return;
    e.stopPropagation();
    const v = vista();
    if (herramienta() === 'gotero' && e.target === r.lienzo) {
      tomar(e, r);
      const mover = (ev) => tomar(ev, r);
      const fin = () => { r.nodo.removeEventListener('pointermove', mover); r.nodo.removeEventListener('pointerup', fin); };
      try { r.nodo.setPointerCapture(e.pointerId); } catch (er) { /* puntero inactivo */ }
      r.nodo.addEventListener('pointermove', mover);
      r.nodo.addEventListener('pointerup', fin);
      return;
    }
    const escalar = e.target.classList.contains('tl-ref-tam');
    const x0 = e.clientX, y0 = e.clientY, rx = r.x, ry = r.y, rw = r.w;
    try { r.nodo.setPointerCapture(e.pointerId); } catch (er) { /* puntero inactivo */ }
    r.nodo.classList.add('activa');
    capa.append(r.nodo);   // la que se toca queda encima
    const mover = (ev) => {
      if (escalar) r.w = limitar(rw + (ev.clientX - x0) / v.width, 0.08, 0.9);
      else { r.x = rx + (ev.clientX - x0) / v.width; r.y = ry + (ev.clientY - y0) / v.height; }
      colocar(r);
    };
    const fin = () => {
      r.nodo.classList.remove('activa');
      r.nodo.removeEventListener('pointermove', mover);
      r.nodo.removeEventListener('pointerup', fin);
      r.nodo.removeEventListener('pointercancel', fin);
      alCambiar();
    };
    r.nodo.addEventListener('pointermove', mover);
    r.nodo.addEventListener('pointerup', fin);
    r.nodo.addEventListener('pointercancel', fin);
  }
  function tomar(e, r) {
    const b = r.lienzo.getBoundingClientRect();
    const x = Math.floor((e.clientX - b.left) / b.width * r.lienzo.width);
    const y = Math.floor((e.clientY - b.top) / b.height * r.lienzo.height);
    if (x < 0 || y < 0 || x >= r.lienzo.width || y >= r.lienzo.height) return;
    const d = r.lienzo.getContext('2d', { willReadFrequently: true }).getImageData(x, y, 1, 1).data;
    if (d[3]) alTomarColor('#' + [d[0], d[1], d[2]].map(n => n.toString(16).padStart(2, '0')).join(''));
  }

  function quitar(id) {
    const r = refs.find(x => x.id === id);
    if (!r) return;
    r.nodo.remove();
    r.lienzo.width = r.lienzo.height = 0;
    refs = refs.filter(x => x !== r);
    alCambiar(true);
  }
  async function agregar(img, pos) {
    const r = { id: nuevoId(), img, x: pos.x, y: pos.y, w: pos.w, min: false };
    await crearNodo(r);
    refs.push(r);
    alCambiar(true);
    return r;
  }
  async function cargar(lista) {
    limpiar();
    for (const d of lista || []) {
      const r = { ...d };
      try { await crearNodo(r); refs.push(r); } catch (e) { /* imagen dañada: se omite */ }
    }
  }
  function limpiar() {
    refs.forEach(r => { r.nodo.remove(); r.lienzo.width = r.lienzo.height = 0; });
    refs = [];
  }
  function ponerMarco(si) {
    marco = si;
    refs.forEach(r => r.nodo.classList.toggle('marco', si));
  }
  return {
    agregar, cargar, limpiar, recolocar, ponerMarco,
    cantidad: () => refs.length,
    lista: () => refs.map(({ id, img, x, y, w, min }) => ({ id, img, x, y, w, min })),
    rects: () => refs.map(r => r.nodo.getBoundingClientRect()),
  };
}
