// Sinopia — motor de pintura (Canvas 2D). Documento, capas, composición, pincel, goma, cubeta,
// cuentagotas y deshacer. No toca la interfaz: taller.js lo dibuja y le pasa la entrada.
import { MAX_CAPAS, MODOS, limpiarNombreCapa } from './datos.js';

const nuevoId = () => (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID()
  : 'c-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function lienzo(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function ctx2d(c, leer = false) {
  return c.getContext('2d', leer ? { willReadFrequently: true } : undefined);
}
export function hexARgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbAHex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}
const porBloque = (c) => new Promise((res) => c.toBlob(res, 'image/png'));

// Presupuesto de memoria para capas (bytes). Móvil con poca RAM: menos capas grandes.
export function capasPosibles(ancho, alto) {
  const ram = navigator.deviceMemory || 4;
  const movil = matchMedia('(pointer: coarse)').matches;
  const presupuesto = (movil || ram <= 4 ? 160 : 300) * 1024 * 1024;
  return Math.max(1, Math.min(MAX_CAPAS, Math.floor(presupuesto / (ancho * alto * 4))));
}
export const AREA_MAXIMA = 16_777_216;   // límite habitual de canvas en Android (4096²)

const LIMITE_PASOS = 40;
const LIMITE_BYTES = 150 * 1024 * 1024;

export class Documento {
  constructor({ ancho, alto, fondo }) {
    this.ancho = ancho; this.alto = alto;
    this.fondo = { color: fondo || '#ffffff', visible: true };
    this.capas = [];          // de abajo hacia arriba
    this.activa = 0;
    this.maxCapas = capasPosibles(ancho, alto);
    this.deshacerPila = []; this.rehacerPila = [];
    this.alCambiar = () => {};   // (tipo) => void — la interfaz se entera de cambios
    this._abajo = lienzo(ancho, alto);
    this._abajoOk = false;
    this._trazo = lienzo(ancho, alto);       // trazo en curso
    this._trabajo = lienzo(ancho, alto);     // capa activa + trazo, mientras se pinta
    this._enTrazo = null;
  }

  // ---------- capas ----------
  _crearCapa(nombre, canvas) {
    const c = canvas || lienzo(this.ancho, this.alto);
    return { id: nuevoId(), nombre, canvas: c, ctx: ctx2d(c), opacidad: 1, visible: true, bloqueada: false,
      modo: 'source-over', png: null, version: 1 };
  }
  get capa() { return this.capas[this.activa]; }
  indiceDe(id) { return this.capas.findIndex(c => c.id === id); }
  _siguienteNombre() {
    let n = this.capas.length + 1;
    while (this.capas.some(c => c.nombre === `Capa ${n}`)) n++;
    return `Capa ${n}`;
  }
  puedeAgregar() { return this.capas.length < this.maxCapas; }

  async cargar(datos) {
    this.capas = [];
    if (datos && datos.capas.length) {
      // nunca descartar capas ya guardadas aunque este dispositivo admita menos
      this.maxCapas = Math.max(this.maxCapas, datos.capas.length);
      for (const d of datos.capas.slice(0, this.maxCapas)) {
        const c = this._crearCapa(d.nombre);
        Object.assign(c, { id: d.id, opacidad: d.opacidad, visible: d.visible, bloqueada: d.bloqueada,
          modo: d.modo, png: d.png, version: 0, _guardada: 0 });
        try {
          const bmp = await createImageBitmap(d.png);
          c.ctx.drawImage(bmp, 0, 0);
          bmp.close && bmp.close();
        } catch (e) { c.png = null; c.version = 1; }
        this.capas.push(c);
      }
      this.activa = Math.max(0, this.indiceDe(datos.activa));
      if (typeof datos.fondoVisible === 'boolean') this.fondo.visible = datos.fondoVisible;
    }
    if (!this.capas.length) this.capas.push(this._crearCapa('Capa 1'));
    this.activa = Math.min(this.activa, this.capas.length - 1);
    this._abajoOk = false;
  }

  elegir(i) {
    if (i < 0 || i >= this.capas.length || i === this.activa) return;
    this.activa = i; this._abajoOk = false; this.alCambiar('capas');
  }
  nuevaCapa() {
    if (!this.puedeAgregar()) return false;
    const c = this._crearCapa(this._siguienteNombre());
    const i = this.activa + 1;
    this.capas.splice(i, 0, c);
    this.activa = i;
    this._registrar({ t: 'insertar', capa: c, i, bytes: this._bytesCapa() });
    this._invalidar('capas');
    return true;
  }
  duplicarCapa() {
    if (!this.puedeAgregar()) return false;
    const o = this.capa;
    const c = this._crearCapa(limpiarNombreCapa(o.nombre + ' copia'));
    c.ctx.drawImage(o.canvas, 0, 0);
    Object.assign(c, { opacidad: o.opacidad, visible: o.visible, modo: o.modo });
    const i = this.activa + 1;
    this.capas.splice(i, 0, c);
    this.activa = i;
    this._registrar({ t: 'insertar', capa: c, i, bytes: this._bytesCapa() });
    this._invalidar('capas');
    return true;
  }
  eliminarCapa() {
    if (this.capas.length <= 1) return false;
    const i = this.activa;
    const [c] = this.capas.splice(i, 1);
    this.activa = Math.max(0, i - 1);
    this._registrar({ t: 'quitar', capa: c, i, bytes: this._bytesCapa() });
    this._invalidar('capas');
    return true;
  }
  moverCapa(de, a) {
    a = Math.max(0, Math.min(this.capas.length - 1, a));
    if (de === a) return;
    const id = this.capa.id;
    const [c] = this.capas.splice(de, 1);
    this.capas.splice(a, 0, c);
    this.activa = this.indiceDe(id);
    this._registrar({ t: 'mover', de, a, bytes: 64 });
    this._invalidar('capas');
  }
  combinarAbajo() {
    const i = this.activa;
    if (i <= 0) return false;
    const sup = this.capas[i], inf = this.capas[i - 1];
    const copia = lienzo(this.ancho, this.alto);
    ctx2d(copia).drawImage(inf.canvas, 0, 0);
    if (sup.visible) {
      inf.ctx.save();
      inf.ctx.globalAlpha = sup.opacidad;
      inf.ctx.globalCompositeOperation = sup.modo;
      inf.ctx.drawImage(sup.canvas, 0, 0);
      inf.ctx.restore();
    }
    inf.version++;
    this.capas.splice(i, 1);
    this.activa = i - 1;
    this._registrar({ t: 'combinar', sup, inf, copia, i, bytes: this._bytesCapa() * 2 });
    this._invalidar('capas');
    return true;
  }
  // Propiedades: opacidad, modo, visible, bloqueada, nombre. `registrar` = false mientras se arrastra un deslizador.
  propiedad(id, clave, valor, { registrar = true, antes } = {}) {
    const c = this.capas[this.indiceDe(id)];
    if (!c) return;
    if (clave === 'nombre') valor = limpiarNombreCapa(valor, c.nombre);
    if (clave === 'modo' && !MODOS.includes(valor)) return;
    if (clave === 'opacidad') valor = Math.min(1, Math.max(0, Number(valor) || 0));
    const previo = antes !== undefined ? antes : c[clave];
    c[clave] = valor;
    if (registrar && previo !== valor) this._registrar({ t: 'prop', id, clave, antes: previo, despues: valor, bytes: 64 });
    this._invalidar('capas');
  }
  propiedadFondo(clave, valor) {
    const previo = this.fondo[clave];
    if (previo === valor) return;
    this.fondo[clave] = valor;
    this._registrar({ t: 'fondo', clave, antes: previo, despues: valor, bytes: 64 });
    this._invalidar('capas');
  }

  _bytesCapa() { return this.ancho * this.alto * 4; }
  _invalidar(tipo) { this._abajoOk = false; this.alCambiar(tipo); }

  // ---------- deshacer ----------
  _registrar(paso) {
    this.deshacerPila.push(paso);
    this.rehacerPila = [];
    let total = this.deshacerPila.reduce((s, p) => s + p.bytes, 0);
    while (this.deshacerPila.length > LIMITE_PASOS || (total > LIMITE_BYTES && this.deshacerPila.length > 1)) {
      total -= this.deshacerPila.shift().bytes;
    }
  }
  puedeDeshacer() { return this.deshacerPila.length > 0; }
  puedeRehacer() { return this.rehacerPila.length > 0; }
  deshacer() { return this._aplicar(this.deshacerPila, this.rehacerPila, true); }
  rehacer() { return this._aplicar(this.rehacerPila, this.deshacerPila, false); }
  _aplicar(de, hacia, atras) {
    if (this._enTrazo) return false;
    const p = de.pop();
    if (!p) return false;
    const enfocar = (id) => { const i = this.indiceDe(id); if (i >= 0) this.activa = i; };
    switch (p.t) {
      case 'pix': {
        const i = this.indiceDe(p.id);
        if (i >= 0) {
          const c = this.capas[i];
          c.ctx.putImageData(atras ? p.antes : p.despues, p.x, p.y);
          c.version++;
          this.activa = i;
        }
        break;
      }
      case 'insertar':
        if (atras) { this.capas.splice(p.i, 1); this.activa = Math.max(0, p.i - 1); }
        else { this.capas.splice(p.i, 0, p.capa); this.activa = p.i; }
        break;
      case 'quitar':
        if (atras) { this.capas.splice(p.i, 0, p.capa); this.activa = p.i; }
        else { this.capas.splice(p.i, 1); this.activa = Math.max(0, p.i - 1); }
        break;
      case 'mover': {
        const [d, a] = atras ? [p.a, p.de] : [p.de, p.a];
        const [c] = this.capas.splice(d, 1);
        this.capas.splice(a, 0, c);
        this.activa = a;
        break;
      }
      case 'combinar': {
        const { sup, inf, copia, i } = p;
        if (atras) {
          // guarda el resultado combinado para rehacer y restaura el original
          const hecho = lienzo(this.ancho, this.alto);
          ctx2d(hecho).drawImage(inf.canvas, 0, 0);
          inf.ctx.clearRect(0, 0, this.ancho, this.alto);
          inf.ctx.drawImage(copia, 0, 0);
          p.copia = hecho;
          this.capas.splice(i, 0, sup);
          this.activa = i;
        } else {
          const orig = lienzo(this.ancho, this.alto);
          ctx2d(orig).drawImage(inf.canvas, 0, 0);
          inf.ctx.clearRect(0, 0, this.ancho, this.alto);
          inf.ctx.drawImage(copia, 0, 0);
          p.copia = orig;
          this.capas.splice(i, 1);
          this.activa = i - 1;
        }
        inf.version++;
        break;
      }
      case 'prop': {
        const c = this.capas[this.indiceDe(p.id)];
        if (c) { c[p.clave] = atras ? p.antes : p.despues; enfocar(p.id); }
        break;
      }
      case 'fondo':
        this.fondo[p.clave] = atras ? p.antes : p.despues;
        break;
    }
    hacia.push(p);
    this._invalidar('capas');
    return true;
  }

  // ---------- composición ----------
  _rehacerAbajo() {
    const g = ctx2d(this._abajo);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, this.ancho, this.alto);
    if (this.fondo.visible) { g.fillStyle = this.fondo.color; g.fillRect(0, 0, this.ancho, this.alto); }
    for (let i = 0; i < this.activa; i++) this._componer(g, this.capas[i], this.capas[i].canvas);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    this._abajoOk = true;
  }
  _componer(g, c, fuente) {
    if (!c.visible) return;
    g.globalAlpha = c.opacidad;
    g.globalCompositeOperation = c.modo;
    g.drawImage(fuente, 0, 0);
  }
  // Dibuja el documento en `g`, cuyo transform ya lleva documento → pantalla.
  pintarEn(g) {
    if (!this._abajoOk) this._rehacerAbajo();
    g.save();
    g.drawImage(this._abajo, 0, 0);
    const act = this.capa;
    this._componer(g, act, this._enTrazo ? this._trabajo : act.canvas);
    for (let i = this.activa + 1; i < this.capas.length; i++) this._componer(g, this.capas[i], this.capas[i].canvas);
    g.restore();
  }
  // Imagen plana a resolución completa (exportar, cubeta «todas», miniatura).
  aplanar(escala = 1, conFondo = true) {
    const w = Math.max(1, Math.round(this.ancho * escala)), h = Math.max(1, Math.round(this.alto * escala));
    const c = lienzo(w, h), g = ctx2d(c);
    g.imageSmoothingQuality = 'high';
    if (conFondo && this.fondo.visible) { g.fillStyle = this.fondo.color; g.fillRect(0, 0, w, h); }
    g.scale(escala, escala);
    for (const capa of this.capas) this._componer(g, capa, capa.canvas);
    return c;
  }
  muestra(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.ancho || y >= this.alto) return null;
    const c = lienzo(1, 1), g = ctx2d(c, true);
    if (this.fondo.visible) { g.fillStyle = this.fondo.color; g.fillRect(0, 0, 1, 1); }
    for (const capa of this.capas) {
      if (!capa.visible) continue;
      g.globalAlpha = capa.opacidad; g.globalCompositeOperation = capa.modo;
      g.drawImage(capa.canvas, x, y, 1, 1, 0, 0, 1, 1);
    }
    const d = g.getImageData(0, 0, 1, 1).data;
    if (d[3] === 0) return null;
    return rgbAHex(d[0], d[1], d[2]);
  }

  // ---------- trazos ----------
  // opciones: {herramienta:'pincel'|'goma', color, tamano, opacidad, dureza, suavizado, presionTamano, presionOpacidad}
  empezarTrazo(x, y, presion, op) {
    const c = this.capa;
    if (!c.visible) return 'oculta';
    if (c.bloqueada) return 'bloqueada';
    const g = ctx2d(this._trazo);
    g.clearRect(0, 0, this.ancho, this.alto);
    const tw = ctx2d(this._trabajo);
    tw.globalCompositeOperation = 'source-over'; tw.globalAlpha = 1;
    tw.clearRect(0, 0, this.ancho, this.alto);
    tw.drawImage(c.canvas, 0, 0);
    this._enTrazo = {
      op, g, x, y, sx: x, sy: y, rx: x, ry: y, p: presion, resto: 0,
      caja: [Infinity, Infinity, -Infinity, -Infinity],
      sucio: [Infinity, Infinity, -Infinity, -Infinity],
      sello: this._sello(op.herramienta === 'goma' ? '#000000' : op.color, op.dureza, op.tamano),
    };
    this._dab(x, y, presion);
    this._volcar();
    return 'ok';
  }
  moverTrazo(x, y, presion) {
    const t = this._enTrazo;
    if (!t) return;
    const s = t.op.suavizado;   // 0..0.9: seguimiento perezoso
    t.rx = x; t.ry = y;
    t.sx += (x - t.sx) * (1 - s);
    t.sy += (y - t.sy) * (1 - s);
    this._linea(t.sx, t.sy, presion);
  }
  _linea(nx, ny, np) {
    const t = this._enTrazo;
    const dx = nx - t.x, dy = ny - t.y;
    const dist = Math.hypot(dx, dy);
    const paso = Math.max(0.5, this._diam(Math.max(t.p, np)) * 0.08);
    let d = paso - t.resto;
    while (d <= dist) {
      const f = d / dist;
      this._dab(t.x + dx * f, t.y + dy * f, t.p + (np - t.p) * f);
      d += paso;
    }
    t.resto = dist - (d - paso);
    t.x = nx; t.y = ny; t.p = np;
  }
  _diam(p) {
    const op = this._enTrazo.op;
    return Math.max(1, op.tamano * (op.presionTamano ? Math.max(0.05, p) : 1));
  }
  _dab(x, y, p) {
    const t = this._enTrazo, op = t.op;
    const d = this._diam(p);
    // con presión en opacidad: el alfa de cada sello compensa la superposición (≈ 1/0,08 sellos)
    let a = 1;
    if (op.presionOpacidad) a = 1 - Math.pow(1 - Math.min(1, Math.max(0.02, p)), 0.08);
    t.g.globalAlpha = a;
    const r = d / 2;
    t.g.drawImage(t.sello, x - r, y - r, d, d);
    const k = t.sucio, c = t.caja;
    const x0 = x - r - 1, y0 = y - r - 1, x1 = x + r + 1, y1 = y + r + 1;
    if (x0 < k[0]) k[0] = x0; if (y0 < k[1]) k[1] = y0; if (x1 > k[2]) k[2] = x1; if (y1 > k[3]) k[3] = y1;
    if (x0 < c[0]) c[0] = x0; if (y0 < c[1]) c[1] = y0; if (x1 > c[2]) c[2] = x1; if (y1 > c[3]) c[3] = y1;
  }
  _sello(color, dureza, tamano) {
    const lado = Math.min(512, Math.max(8, Math.ceil(tamano)));
    const c = lienzo(lado, lado), g = ctx2d(c);
    const r = lado / 2;
    if (dureza >= 0.99) {
      g.fillStyle = color;
      g.beginPath(); g.arc(r, r, r, 0, Math.PI * 2); g.fill();
    } else {
      const [R, G, B] = hexARgb(color);
      const gr = g.createRadialGradient(r, r, 0, r, r, r);
      gr.addColorStop(0, `rgba(${R},${G},${B},1)`);
      gr.addColorStop(Math.max(0, Math.min(0.98, dureza)), `rgba(${R},${G},${B},1)`);
      gr.addColorStop(1, `rgba(${R},${G},${B},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, lado, lado);
    }
    return c;
  }
  // Pasa al lienzo de trabajo solo la zona que cambió desde el último cuadro.
  _volcar() {
    const t = this._enTrazo;
    if (!t) return;
    const k = t.sucio;
    if (k[0] === Infinity) return;
    const x = Math.max(0, Math.floor(k[0])), y = Math.max(0, Math.floor(k[1]));
    const w = Math.min(this.ancho, Math.ceil(k[2])) - x, h = Math.min(this.alto, Math.ceil(k[3])) - y;
    t.sucio = [Infinity, Infinity, -Infinity, -Infinity];
    if (w <= 0 || h <= 0) return;
    const g = ctx2d(this._trabajo);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(x, y, w, h);
    g.drawImage(this.capa.canvas, x, y, w, h, x, y, w, h);
    g.globalAlpha = t.op.opacidad;
    g.globalCompositeOperation = t.op.herramienta === 'goma' ? 'destination-out' : 'source-over';
    g.drawImage(this._trazo, x, y, w, h, x, y, w, h);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  enTrazo() { return !!this._enTrazo; }
  // Se llama una vez por cuadro mientras se pinta.
  actualizarTrazo() { this._volcar(); }
  terminarTrazo() {
    const t = this._enTrazo;
    if (!t) return;
    this._linea(t.rx, t.ry, t.p);   // el suavizado alcanza el último punto real
    this._volcar();
    const c = this.capa, k = t.caja;
    const x = Math.max(0, Math.floor(k[0])), y = Math.max(0, Math.floor(k[1]));
    const w = Math.min(this.ancho, Math.ceil(k[2])) - x, h = Math.min(this.alto, Math.ceil(k[3])) - y;
    this._enTrazo = null;
    if (w <= 0 || h <= 0) { this.alCambiar('vista'); return; }
    const lc = ctx2d(c.canvas, true);
    const antes = lc.getImageData(x, y, w, h);
    lc.clearRect(x, y, w, h);
    lc.drawImage(this._trabajo, x, y, w, h, x, y, w, h);
    const despues = lc.getImageData(x, y, w, h);
    c.version++;
    this._registrar({ t: 'pix', id: c.id, x, y, antes, despues, bytes: w * h * 8 });
    this.alCambiar('pixeles');
  }
  cancelarTrazo() {
    if (!this._enTrazo) return;
    this._enTrazo = null;
    this.alCambiar('vista');
  }

  // ---------- cubeta ----------
  // Relleno por líneas de barrido con tolerancia (0–255). `todas`: toma los bordes de la imagen combinada.
  rellenar(x, y, color, { tolerancia = 32, todas = false, opacidad = 1 } = {}) {
    const c = this.capa;
    if (!c.visible) return 'oculta';
    if (c.bloqueada) return 'bloqueada';
    x = Math.floor(x); y = Math.floor(y);
    const W = this.ancho, H = this.alto;
    if (x < 0 || y < 0 || x >= W || y >= H) return 'fuera';
    const fuente = todas ? ctx2d(this.aplanar(1, false), true) : ctx2d(c.canvas, true);
    const src = fuente.getImageData(0, 0, W, H).data;
    const i0 = (y * W + x) * 4;
    const r0 = src[i0], g0 = src[i0 + 1], b0 = src[i0 + 2], a0 = src[i0 + 3];
    const tol = tolerancia;
    const parecido = (i) => Math.abs(src[i] - r0) <= tol && Math.abs(src[i + 1] - g0) <= tol &&
      Math.abs(src[i + 2] - b0) <= tol && Math.abs(src[i + 3] - a0) <= tol;
    const marca = new Uint8Array(W * H);
    const pila = [x, y];
    let minX = x, maxX = x, minY = y, maxY = y;
    while (pila.length) {
      const py = pila.pop(), px = pila.pop();
      let l = px;
      while (l >= 0 && !marca[py * W + l] && parecido((py * W + l) * 4)) l--;
      l++;
      let r = px;
      while (r < W && !marca[py * W + r] && parecido((py * W + r) * 4)) r++;
      r--;
      if (l > r) continue;
      for (let i = l; i <= r; i++) marca[py * W + i] = 1;
      if (l < minX) minX = l; if (r > maxX) maxX = r; if (py < minY) minY = py; if (py > maxY) maxY = py;
      for (const ny of [py - 1, py + 1]) {
        if (ny < 0 || ny >= H) continue;
        let i = l;
        while (i <= r) {
          while (i <= r && (marca[ny * W + i] || !parecido((ny * W + i) * 4))) i++;
          if (i > r) break;
          pila.push(i, ny);
          while (i <= r && !marca[ny * W + i] && parecido((ny * W + i) * 4)) i++;
        }
      }
    }
    // 1 px extra para cubrir el borde suavizado de las líneas
    minX = Math.max(0, minX - 1); minY = Math.max(0, minY - 1);
    maxX = Math.min(W - 1, maxX + 1); maxY = Math.min(H - 1, maxY + 1);
    const w = maxX - minX + 1, h = maxY - minY + 1;
    const lc = ctx2d(c.canvas, true);
    const antes = lc.getImageData(minX, minY, w, h);
    const out = new ImageData(new Uint8ClampedArray(antes.data), w, h);
    const d = out.data;
    const [R, G, B] = hexARgb(color);
    const A = opacidad;
    for (let yy = 0; yy < h; yy++) {
      const gy = yy + minY;
      for (let xx = 0; xx < w; xx++) {
        const gx = xx + minX;
        const m = marca[gy * W + gx] ||
          (gx > 0 && marca[gy * W + gx - 1]) || (gx < W - 1 && marca[gy * W + gx + 1]) ||
          (gy > 0 && marca[(gy - 1) * W + gx]) || (gy < H - 1 && marca[(gy + 1) * W + gx]);
        if (!m) continue;
        const j = (yy * w + xx) * 4;
        const da = d[j + 3] / 255;
        const oa = A + da * (1 - A);
        if (oa <= 0) continue;
        d[j] = (R * A + d[j] * da * (1 - A)) / oa;
        d[j + 1] = (G * A + d[j + 1] * da * (1 - A)) / oa;
        d[j + 2] = (B * A + d[j + 2] * da * (1 - A)) / oa;
        d[j + 3] = oa * 255;
      }
    }
    lc.putImageData(out, minX, minY);
    c.version++;
    this._registrar({ t: 'pix', id: c.id, x: minX, y: minY, antes, despues: out, bytes: w * h * 8 });
    this._invalidar('pixeles');
    return 'ok';
  }

  // ---------- guardar ----------
  // Recodifica a PNG solo las capas cambiadas desde el último guardado.
  async serializar() {
    const capas = [];
    for (const c of this.capas) {
      if (!c.png || c.version !== c._guardada) {
        const v = c.version;
        const b = await porBloque(c.canvas);
        if (b) { c.png = b; c._guardada = v; }
      }
      if (c.png) capas.push({ id: c.id, nombre: c.nombre, opacidad: c.opacidad, visible: c.visible,
        bloqueada: c.bloqueada, modo: c.modo, png: c.png });
    }
    return { capas, activa: this.capa.id, fondo: this.fondo.color, fondoVisible: this.fondo.visible };
  }
  miniatura(lado = 256) {
    const e = Math.min(1, lado / Math.max(this.ancho, this.alto));
    const c = this.aplanar(e);
    return new Promise((res) => c.toBlob(res, 'image/webp', 0.8));
  }
  exportarPNG() { return porBloque(this.aplanar(1)); }
  destruir() {
    for (const c of [this._abajo, this._trazo, this._trabajo, ...this.capas.map(x => x.canvas)]) { c.width = c.height = 0; }
    this.capas = []; this.deshacerPila = []; this.rehacerPila = [];
  }
}
