// Sinopia — motor de pintura (Canvas 2D). Documento, capas, composición, pinceles, goma, cubeta,
// cuentagotas, selección y deshacer. No toca la interfaz: taller.js lo dibuja y le pasa la entrada.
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
// Mezcla en luz lineal (gamma ≈ 2,2): los colores mezclados no se oscurecen de más.
const LIN = Float32Array.from({ length: 256 }, (_, i) => Math.pow(i / 255, 2.2));
const lineal = (rgb) => rgb.map(v => LIN[v]);
// Mezcla de un canal: mitad promedio lineal, mitad promedio geométrico (como la absorción del pigmento).
// Así amarillo + azul tira a verde oliva en vez de a gris, y blanco + rojo sigue dando rosa.
const mezclar = (a, b, f) => {
  if (a === b || f <= 0) return a;
  const ar = a + (b - a) * f;
  const ge = Math.exp(Math.log(Math.max(a, 0.002)) * (1 - f) + Math.log(Math.max(b, 0.002)) * f);
  return (ar + ge) / 2;
};
const srgb = (v) => Math.round(Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2) * 255);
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

// Pinceles predefinidos (constantes). El usuario ajusta tamaño, opacidad, dureza, suavizado y presión
// de cada uno; la «física» (flujo, espaciado, grano…) es fija.
export const PINCELES = [
  { id: 'duro', nombre: 'Redondo duro', tamano: 12, opacidad: 1, dureza: 0.9, suavizado: 0.2, presionTamano: true, presionOpacidad: false,
    flujo: 1, espaciado: 0.08 },
  { id: 'suave', nombre: 'Redondo suave', tamano: 90, opacidad: 1, dureza: 0, suavizado: 0.2, presionTamano: false, presionOpacidad: true,
    flujo: 1, espaciado: 0.06 },
  { id: 'aerografo', nombre: 'Aerógrafo', tamano: 140, opacidad: 1, dureza: 0, suavizado: 0.3, presionTamano: false, presionOpacidad: true,
    flujo: 0.05, espaciado: 0.1, acumula: true },
  { id: 'lapiz', nombre: 'Lápiz', tamano: 5, opacidad: 1, dureza: 0.7, suavizado: 0.1, presionTamano: true, presionOpacidad: true,
    flujo: 1, espaciado: 0.12, textura: 0.6, curva: 0.5 },
  { id: 'tinta', nombre: 'Entintado', tamano: 10, opacidad: 1, dureza: 0.95, suavizado: 0.45, presionTamano: true, presionOpacidad: false,
    flujo: 1, espaciado: 0.05, curva: 1.6 },
  { id: 'carbon', nombre: 'Carboncillo', tamano: 34, opacidad: 1, dureza: 0.5, suavizado: 0.15, presionTamano: true, presionOpacidad: true,
    flujo: 0.35, espaciado: 0.14, textura: 0.85, dispersion: 0.12, giroAzar: true, forma: 'grano', curva: 0.7 },
  // punta cuadrada y brocha plana (el lado ancho va de través y gira con el trazo)
  { id: 'cuadrado', nombre: 'Cuadrado', tamano: 16, opacidad: 1, dureza: 0.95, suavizado: 0.2, presionTamano: true, presionOpacidad: false,
    flujo: 1, espaciado: 0.06, forma: 'cuadrado' },
  { id: 'brocha', nombre: 'Brocha plana', tamano: 40, opacidad: 1, dureza: 0.85, suavizado: 0.3, presionTamano: true, presionOpacidad: false,
    flujo: 1, espaciado: 0.03, forma: 'plano' },
  // óleo: cada pincelada toma el color de lo que hay debajo y lo mezcla con su carga (mezcla, carga)
  { id: 'oleo', nombre: 'Óleo', tamano: 40, opacidad: 1, dureza: 0.6, suavizado: 0.3, presionTamano: true, presionOpacidad: false,
    flujo: 1, espaciado: 0.06, mezcla: 0.5, carga: 0.6 },
  { id: 'oleoPlano', nombre: 'Óleo plano', tamano: 44, opacidad: 1, dureza: 0.8, suavizado: 0.3, presionTamano: true, presionOpacidad: false,
    flujo: 1, espaciado: 0.04, forma: 'plano', mezcla: 0.5, carga: 0.6 },
  { id: 'marcador', nombre: 'Marcador', tamano: 26, opacidad: 0.6, dureza: 0.85, suavizado: 0.25, presionTamano: false, presionOpacidad: false,
    flujo: 1, espaciado: 0.05 },
];
export const pincelPorId = (id) => PINCELES.find(p => p.id === id) || PINCELES[0];
export const TINTES_BOCETO = ['#1f2a44', '#c8452f'];

// Grano de papel: ruido fijo en el espacio del documento (no gira con el trazo). Alfa = cuánto pigmento agarra.
const granos = new Map();
function patronGrano(g, fuerza) {
  const k = Math.round(fuerza * 20) / 20;
  let c = granos.get(k);
  if (!c) {
    const L = 192;
    c = lienzo(L, L);
    const gc = ctx2d(c);
    const img = gc.createImageData(L, L);
    const base = new Float32Array(L * L).map(() => Math.random());
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
      // mezcla de ruido fino con uno suavizado (3×3) para que parezca fibra de papel
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m += base[((y + dy + L) % L) * L + (x + dx + L) % L];
      const n = 0.55 * base[y * L + x] + 0.45 * (m / 9);
      const i = (y * L + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.max(0, Math.min(255, 255 * (1 - k * Math.pow(n, 0.7) * 1.25)));
    }
    gc.putImageData(img, 0, 0);
    granos.set(k, c);
  }
  return g.createPattern(c, 'repeat');
}
let velo = null;
function patronVelo(g) {
  if (!velo) {
    velo = lienzo(10, 10);
    const gv = ctx2d(velo);
    gv.fillStyle = 'rgba(14,18,34,.26)';
    gv.fillRect(0, 0, 10, 10);
    gv.strokeStyle = 'rgba(255,255,255,.16)';
    gv.lineWidth = 1.5;
    gv.beginPath(); gv.moveTo(-2, 12); gv.lineTo(12, -2); gv.stroke();
  }
  return g.createPattern(velo, 'repeat');
}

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
    this._aux = lienzo(ancho, alto);         // trazo recortado por grano/selección
    this._enTrazo = null;
    this._mov = null;
    this.sel = null;
  }

  // ---------- capas ----------
  _crearCapa(nombre, canvas) {
    const c = canvas || lienzo(this.ancho, this.alto);
    return { id: nuevoId(), nombre, canvas: c, ctx: ctx2d(c), opacidad: 1, visible: true, bloqueada: false, alfa: false,
      modo: 'source-over', tipo: 'normal', tinte: null, png: null, version: 1 };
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
        Object.assign(c, { id: d.id, opacidad: d.opacidad, visible: d.visible, bloqueada: d.bloqueada, alfa: d.alfa === true,
          modo: d.modo, tipo: d.tipo || 'normal', tinte: d.tinte || null, png: d.png, version: 0, _guardada: 0 });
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
  // Boceto: capa rápida de un solo color (el lápiz pinta con su tinte). 1.º negro azulado, 2.º rojo más claro, luego negro.
  nuevaCapa(tipo = 'normal') {
    if (!this.puedeAgregar()) return false;
    let c;
    if (tipo === 'boceto') {
      const n = this.capas.filter(x => x.tipo === 'boceto').length;
      let k = n + 1;
      while (this.capas.some(x => x.nombre === `Boceto ${k}`)) k++;
      c = this._crearCapa(`Boceto ${k}`);
      c.tipo = 'boceto';
      c.tinte = TINTES_BOCETO[n] || '#000000';
      c.opacidad = n === 0 ? 0.6 : 0.5;
    } else c = this._crearCapa(this._siguienteNombre());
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
    Object.assign(c, { opacidad: o.opacidad, visible: o.visible, modo: o.modo, tipo: o.tipo, tinte: o.tinte });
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
  // Propiedades: opacidad, modo, visible, bloqueada, alfa (transparencia bloqueada), nombre. `registrar` = false mientras se arrastra un deslizador.
  propiedad(id, clave, valor, { registrar = true, antes } = {}) {
    const c = this.capas[this.indiceDe(id)];
    if (!c) return;
    if (clave === 'nombre') valor = limpiarNombreCapa(valor, c.nombre);
    if (clave === 'modo' && !MODOS.includes(valor)) return;
    if (clave === 'opacidad') valor = Math.min(1, Math.max(0, Number(valor) || 0));
    if (clave === 'alfa') valor = valor === true;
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
    if (this._enTrazo || this._mov) return false;
    const p = de.pop();
    if (!p) return false;
    const enfocar = (id) => { const i = this.indiceDe(id); if (i >= 0) this.activa = i; };
    if (p.t === 'sel') {
      this.sel = atras ? p.antes : p.despues;
      hacia.push(p);
      this.alCambiar('sel');
      return true;
    }
    switch (p.t) {
      case 'pix': {
        const i = this.indiceDe(p.id);
        if (i >= 0) {
          const c = this.capas[i];
          c.ctx.putImageData(atras ? p.antes : p.despues, p.x, p.y);
          c.version++;
          this.activa = i;
        }
        // mover lo seleccionado también mueve la selección
        if ('selAntes' in p) { this.sel = atras ? p.selAntes : p.selDespues; this.alCambiar('sel'); }
        break;
      }
      case 'tinte': {
        const c = this.capas[this.indiceDe(p.id)];
        if (c) { this._tenir(c, atras ? p.antes : p.despues); enfocar(p.id); }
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
    this._componer(g, act, (this._enTrazo || this._mov) ? this._trabajo : act.canvas);
    for (let i = this.activa + 1; i < this.capas.length; i++) this._componer(g, this.capas[i], this.capas[i].canvas);
    g.restore();
  }
  // Imagen plana a resolución completa (exportar, cubeta «todas», miniatura).
  aplanar(escala = 1, conFondo = true, { sinBocetos = false } = {}) {
    const w = Math.max(1, Math.round(this.ancho * escala)), h = Math.max(1, Math.round(this.alto * escala));
    const c = lienzo(w, h), g = ctx2d(c);
    g.imageSmoothingQuality = 'high';
    if (conFondo && this.fondo.visible) { g.fillStyle = this.fondo.color; g.fillRect(0, 0, w, h); }
    g.scale(escala, escala);
    for (const capa of this.capas) if (!(sinBocetos && capa.tipo === 'boceto')) this._componer(g, capa, capa.canvas);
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
  // op: {herramienta:'pincel'|'goma', color, tamano, opacidad, dureza, suavizado, presionTamano, presionOpacidad,
  //      y la física del pincel: flujo, espaciado, textura, dispersion, giroAzar, forma, acumula, curva, mezcla, carga}
  // forma: 'redondo' | 'grano' | 'cuadrado' | 'plano'. Con mezcla > 0 el trazo pinta directo en _trabajo (cada pincelada
  // lee lo que pintó la anterior) y no pasa por el búfer _trazo.
  empezarTrazo(x, y, presion, op) {
    const c = this.capa;
    if (!c.visible) return 'oculta';
    if (c.bloqueada) return 'bloqueada';
    if (c.alfa && op.herramienta === 'goma') return 'alfa';
    op = { flujo: 1, espaciado: 0.08, textura: 0, dispersion: 0, giroAzar: false, forma: 'redondo', acumula: false, curva: 1,
      mezcla: 0, carga: 1, ...op };
    const directo = op.mezcla > 0 && op.herramienta !== 'goma';
    const g = ctx2d(this._trazo);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, this.ancho, this.alto);
    // pincel de mezcla: _trazo es una copia de la capa donde se pinta sin máscara; la selección se aplica al volcar
    if (directo) g.drawImage(c.canvas, 0, 0);
    const tw = ctx2d(this._trabajo);
    tw.globalCompositeOperation = 'source-over'; tw.globalAlpha = 1;
    tw.clearRect(0, 0, this.ancho, this.alto);
    tw.drawImage(c.canvas, 0, 0);
    this._enTrazo = {
      op, g, x, y, sx: x, sy: y, rx: x, ry: y, p: presion, resto: 0,
      caja: [Infinity, Infinity, -Infinity, -Infinity],
      sucio: [Infinity, Infinity, -Infinity, -Infinity],
      sello: this._sello(op.herramienta === 'goma' ? '#000000' : directo ? '#ffffff' : op.color, op.dureza, op.tamano, op.forma),
      grano: op.textura > 0 ? patronGrano(ctx2d(this._aux), op.textura) : null,
      directo, ang: 0, pendiente: null, angOk: false, ax: x, ay: y,
      pintura: directo ? lineal(hexARgb(op.color)) : null, mix: directo ? lineal(hexARgb(op.color)) : null, res: 1,
    };
    // la brocha plana espera a saber hacia dónde va el trazo antes de su primera pincelada
    if (op.forma === 'plano') this._enTrazo.pendiente = [x, y, presion];
    else this._dab(x, y, presion);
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
  // Aerógrafo: con el puntero quieto sigue soltando pintura (como en Photoshop).
  acumular(ms) {
    const t = this._enTrazo;
    if (!t || !t.op.acumula) return false;
    t.acum = (t.acum || 0) + ms;
    while (t.acum >= 16) { t.acum -= 16; this._dab(t.x, t.y, t.p); }
    return true;
  }
  _linea(nx, ny, np) {
    const t = this._enTrazo;
    const dx = nx - t.x, dy = ny - t.y;
    const dist = Math.hypot(dx, dy);
    if (t.op.forma === 'plano') {
      // dirección desde un ancla: con eventos muy seguidos cada tramo mide menos de un píxel, así que se espera
      // a recorrer una distancia mínima. La brocha es simétrica a media vuelta: el giro se mide módulo π.
      const vx = nx - t.ax, vy = ny - t.ay;
      if (Math.hypot(vx, vy) > Math.max(1, this._diam(np) * 0.1)) {
        const a = Math.atan2(vy, vx);
        if (!t.angOk) { t.ang = a; t.angOk = true; }
        else { let df = a - t.ang; df -= Math.PI * Math.round(df / Math.PI); t.ang += df * 0.5; }
        t.ax = nx; t.ay = ny;
      }
    }
    // sin dirección todavía no se pinta nada (t.x/t.y quedan en el inicio y el tramo se recorre después)
    if (t.pendiente && !t.angOk && !this._cerrando) return;
    if (t.pendiente && (t.angOk || this._cerrando)) { const [px0, py0, pp0] = t.pendiente; t.pendiente = null; this._dab(px0, py0, pp0); }
    const paso = Math.max(0.5, this._diam(Math.max(t.p, np)) * t.op.espaciado);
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
    return Math.max(1, op.tamano * (op.presionTamano ? Math.max(0.05, Math.pow(p, op.curva)) : 1));
  }
  _dab(x, y, p) {
    const t = this._enTrazo, op = t.op;
    const d = this._diam(p);
    // Flujo: alfa de cada sello. Con flujo pleno y presión en opacidad, el alfa compensa la superposición
    // de sellos (≈ 1/espaciado) para que el trazo llegue a la opacidad que pide la presión.
    const pp = Math.min(1, Math.max(0.02, p));
    let a;
    if (op.flujo >= 1) a = op.presionOpacidad ? 1 - Math.pow(1 - pp, op.espaciado) : 1;
    else a = op.flujo * (op.presionOpacidad ? pp : 1);
    if (op.dispersion) {
      const ang = Math.random() * Math.PI * 2, rr = Math.random() * op.dispersion * d;
      x += Math.cos(ang) * rr; y += Math.sin(ang) * rr;
    }
    const r = d / 2;
    const giro = op.giroAzar ? Math.random() * Math.PI * 2 : op.forma === 'plano' ? t.ang + Math.PI / 2 : null;
    if (t.directo) this._dabDirecto(x, y, d, a, giro);
    else {
      t.g.globalAlpha = a;
      if (giro !== null) {
        t.g.save();
        t.g.translate(x, y);
        t.g.rotate(giro);
        t.g.drawImage(t.sello, -r, -r, d, d);
        t.g.restore();
      } else t.g.drawImage(t.sello, x - r, y - r, d, d);
    }
    const k = t.sucio, c = t.caja;
    const rb = (op.forma === 'plano' ? r * 1.05 : r) + 1;   // el rectángulo girado asoma un poco del cuadrado del sello
    const x0 = x - rb, y0 = y - rb, x1 = x + rb, y1 = y + rb;
    if (x0 < k[0]) k[0] = x0; if (y0 < k[1]) k[1] = y0; if (x1 > k[2]) k[2] = x1; if (y1 > k[3]) k[3] = y1;
    if (x0 < c[0]) c[0] = x0; if (y0 < c[1]) c[1] = y0; if (x1 > c[2]) c[2] = x1; if (y1 > c[3]) c[3] = y1;
  }
  _sello(color, dureza, tamano, forma = 'redondo') {
    const lado = Math.min(512, Math.max(8, Math.ceil(tamano)));
    const c = lienzo(lado, lado), g = ctx2d(c);
    const r = lado / 2;
    if (forma === 'cuadrado' || forma === 'plano') {
      // q = distancia «cuadrada» normalizada (0 en el centro, 1 en el borde); la dureza decide dónde empieza a difuminarse
      const [R, G, B] = hexARgb(color);
      const img = g.createImageData(lado, lado), d = img.data;
      const ry = forma === 'plano' ? r * 0.3 : r, h = Math.min(1, Math.max(0, dureza));
      for (let y = 0; y < lado; y++) {
        for (let x = 0; x < lado; x++) {
          const q = Math.max(Math.abs(x + 0.5 - r) / r, Math.abs(y + 0.5 - r) / ry);
          let a;
          if (q <= h) a = 1;
          else if (q >= 1) a = 0;
          else { const u = 1 - (q - h) / (1 - h); a = u * u * (3 - 2 * u); }
          const i = (y * lado + x) * 4;
          d[i] = R; d[i + 1] = G; d[i + 2] = B; d[i + 3] = Math.round(a * 255);
        }
      }
      g.putImageData(img, 0, 0);
      return c;
    }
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
    if (forma === 'grano') {
      // sello de carboncillo: el disco se rompe en motas irregulares
      g.globalCompositeOperation = 'destination-out';
      const n = Math.round(lado * lado / 9);
      for (let i = 0; i < n; i++) {
        g.globalAlpha = 0.35 + Math.random() * 0.65;
        const s = 0.6 + Math.random() * lado / 28;
        g.fillRect(Math.random() * lado, Math.random() * lado, s, s);
      }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    return c;
  }
  // Color promedio (lineal, ponderado por alfa) bajo el sello, en la capa tal como estaba al empezar el trazo.
  // Se lee por bloques de 256 px (una sola vez por trazo y bloque) para no pedirle píxeles a la GPU en cada pincelada;
  // lo que el mismo trazo arrastra lo lleva t.mix. Devuelve [R,G,B,A] 0–1 o null si está vacío.
  _muestra(x, y, r) {
    const t = this._enTrazo, W = this.ancho, H = this.alto, T = 256;
    if (!t.bloques) t.bloques = new Map();
    let R = 0, G = 0, B = 0, A = 0, n = 0;
    const N = 6;
    for (let j = 0; j < N; j++) {
      const sy = Math.floor(y - r + (j + 0.5) * 2 * r / N);
      if (sy < 0 || sy >= H) continue;
      for (let i = 0; i < N; i++) {
        const sx = Math.floor(x - r + (i + 0.5) * 2 * r / N);
        if (sx < 0 || sx >= W) continue;
        n++;
        const bx = (sx / T) | 0, by = (sy / T) | 0, clave = by * 65536 + bx;
        let b = t.bloques.get(clave);
        if (!b) {
          const w = Math.min(T, W - bx * T), h = Math.min(T, H - by * T);
          b = { w, d: this.capa.ctx.getImageData(bx * T, by * T, w, h).data };
          t.bloques.set(clave, b);
        }
        const k = ((sy - by * T) * b.w + (sx - bx * T)) * 4, a = b.d[k + 3] / 255;
        if (!a) continue;
        R += LIN[b.d[k]] * a; G += LIN[b.d[k + 1]] * a; B += LIN[b.d[k + 2]] * a; A += a;
      }
    }
    return A ? [R / A, G / A, B / A, A / n] : null;
  }
  // Pincelada del pincel de mezcla: toma color de abajo, lo mezcla con la carga y la pinta en _trazo (copia de la capa),
  // recortada por grano y transparencia bloqueada. La selección se aplica una sola vez al volcar, para no endurecer su borde suave.
  _dabDirecto(x, y, d, a, giro) {
    const t = this._enTrazo, op = t.op, r = d / 2;
    const abajo = this._muestra(x, y, r);
    if (abajo) {
      const f = op.mezcla * abajo[3];
      for (let i = 0; i < 3; i++) t.mix[i] = mezclar(t.mix[i], abajo[i], f);
    }
    const k = op.carga * t.res;
    t.res *= 0.985;   // la carga se gasta a lo largo del trazo
    const col = t.mix.map((v, i) => mezclar(v, t.pintura[i], k));
    const L = Math.ceil(d * 1.5) + 2, ox = Math.round(x - L / 2), oy = Math.round(y - L / 2);
    if (!this._dabC || this._dabC.width < L) this._dabC = lienzo(Math.max(L, 64), Math.max(L, 64));
    const g = ctx2d(this._dabC);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, L, L);
    g.save();
    g.translate(x - ox, y - oy);
    if (giro !== null) g.rotate(giro);
    g.drawImage(t.sello, -r, -r, d, d);
    g.restore();
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = rgbAHex(...col.map(srgb));
    g.fillRect(0, 0, L, L);
    g.globalCompositeOperation = 'destination-in';
    if (t.grano) { g.save(); g.translate(-ox, -oy); g.fillStyle = t.grano; g.fillRect(ox, oy, L, L); g.restore(); }
    g.globalCompositeOperation = 'source-over';
    const tw = t.g;
    tw.globalAlpha = a * op.opacidad;
    tw.globalCompositeOperation = this.capa.alfa ? 'source-atop' : 'source-over';
    tw.drawImage(this._dabC, 0, 0, L, L, ox, oy, L, L);
    tw.globalAlpha = 1; tw.globalCompositeOperation = 'source-over';
  }
  // El trazo en curso, recortado por el grano del papel y por la selección, en la zona (x,y,w,h) de _aux.
  _trazoFinal(x, y, w, h) {
    const t = this._enTrazo;
    if (!t.grano && !this.sel) return this._trazo;
    const g = ctx2d(this._aux);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(x, y, w, h);
    g.drawImage(this._trazo, x, y, w, h, x, y, w, h);
    g.globalCompositeOperation = 'destination-in';
    if (t.grano) { g.fillStyle = t.grano; g.fillRect(x, y, w, h); }
    if (this.sel) g.drawImage(this.sel.mascara, x, y, w, h, x, y, w, h);
    g.globalCompositeOperation = 'source-over';
    return this._aux;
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
    if (t.directo) return this._volcarDirecto(x, y, w, h);
    const fuente = this._trazoFinal(x, y, w, h);
    const g = ctx2d(this._trabajo);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(x, y, w, h);
    g.drawImage(this.capa.canvas, x, y, w, h, x, y, w, h);
    g.globalAlpha = t.op.opacidad;
    // transparencia bloqueada: el pincel solo tiñe lo que ya tiene pintura (el alfa no cambia)
    g.globalCompositeOperation = t.op.herramienta === 'goma' ? 'destination-out' : this.capa.alfa ? 'source-atop' : 'source-over';
    g.drawImage(fuente, x, y, w, h, x, y, w, h);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  // Pincel de mezcla: _trabajo = capa·(1−m) + pintado·m en la zona, con m la máscara de selección (o todo, sin selección).
  _volcarDirecto(x, y, w, h) {
    const g = ctx2d(this._trabajo);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(x, y, w, h);
    if (!this.sel) { g.drawImage(this._trazo, x, y, w, h, x, y, w, h); return; }
    g.drawImage(this.capa.canvas, x, y, w, h, x, y, w, h);
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(this.sel.mascara, x, y, w, h, x, y, w, h);
    const a = ctx2d(this._aux);
    a.setTransform(1, 0, 0, 1, 0, 0);
    a.globalAlpha = 1; a.globalCompositeOperation = 'source-over';
    a.clearRect(x, y, w, h);
    a.drawImage(this._trazo, x, y, w, h, x, y, w, h);
    a.globalCompositeOperation = 'destination-in';
    a.drawImage(this.sel.mascara, x, y, w, h, x, y, w, h);
    a.globalCompositeOperation = 'source-over';
    g.globalCompositeOperation = 'lighter';
    g.drawImage(this._aux, x, y, w, h, x, y, w, h);
    g.globalCompositeOperation = 'source-over';
  }
  enTrazo() { return !!this._enTrazo; }
  trazoAcumula() { return !!(this._enTrazo && this._enTrazo.op.acumula); }
  // Se llama una vez por cuadro mientras se pinta.
  actualizarTrazo() { this._volcar(); }
  terminarTrazo() {
    const t = this._enTrazo;
    if (!t) return;
    this._cerrando = true;
    this._linea(t.rx, t.ry, t.p);   // el suavizado alcanza el último punto real
    this._cerrando = false;
    this._volcar();
    const c = this.capa, k = t.caja;
    const x = Math.max(0, Math.floor(k[0])), y = Math.max(0, Math.floor(k[1]));
    const w = Math.min(this.ancho, Math.ceil(k[2])) - x, h = Math.min(this.alto, Math.ceil(k[3])) - y;
    this._enTrazo = null;
    if (w <= 0 || h <= 0) { this.alCambiar('vista'); return; }
    this._cambiarPixeles(c, x, y, w, h, (lc) => {
      lc.clearRect(x, y, w, h);
      lc.drawImage(this._trabajo, x, y, w, h, x, y, w, h);
    });
    this.alCambiar('pixeles');
  }
  cancelarTrazo() {
    if (!this._enTrazo) return;
    this._enTrazo = null;
    this.alCambiar('vista');
  }
  // Cambia una zona de la capa y registra el antes/después para deshacer.
  _cambiarPixeles(c, x, y, w, h, fn) {
    const lc = ctx2d(c.canvas, true);
    const antes = lc.getImageData(x, y, w, h);
    lc.save();
    fn(lc);
    lc.restore();
    const despues = lc.getImageData(x, y, w, h);
    c.version++;
    this._registrar({ t: 'pix', id: c.id, x, y, antes, despues, bytes: w * h * 8 });
  }

  // ---------- inundación (cubeta y varita) ----------
  // Marca los píxeles conectados a (x,y) de color parecido. Devuelve {marca, minX, minY, maxX, maxY}.
  // `huecos` (0–10 px): antes de rellenar engorda las líneas ese radio para tapar huecos pequeños,
  // y al final devuelve ese margen sobre los píxeles parecidos, para que el relleno llegue a la línea.
  _inundar(x, y, tolerancia, todas, huecos = 0) {
    const W = this.ancho, H = this.alto;
    const fuente = todas ? ctx2d(this.aplanar(1, false), true) : ctx2d(this.capa.canvas, true);
    const src = fuente.getImageData(0, 0, W, H).data;
    const i0 = (y * W + x) * 4;
    const r0 = src[i0], g0 = src[i0 + 1], b0 = src[i0 + 2], a0 = src[i0 + 3];
    const tol = tolerancia;
    const parecido0 = (i) => Math.abs(src[i] - r0) <= tol && Math.abs(src[i + 1] - g0) <= tol &&
      Math.abs(src[i + 2] - b0) <= tol && Math.abs(src[i + 3] - a0) <= tol;
    huecos = Math.max(0, Math.min(10, Math.round(huecos) || 0));
    const lim = huecos * 3 + 1;   // distancia chaflán 3-4 (3 ≈ 1 px)
    let dist = null;
    if (huecos) {
      dist = this._distancia(W, H, (j) => !parecido0(j * 4));
      if (dist[y * W + x] < lim) { dist = null; huecos = 0; }   // tocó sobre la línea o pegado a ella: relleno normal
    }
    const parecido = dist ? (i) => dist[i >> 2] >= lim && parecido0(i) : parecido0;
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
    if (dist) {
      // devolver el margen: crecer desde lo rellenado solo por píxeles parecidos y vecinos en cruz (4 vecinos),
      // así nunca salta una línea, ni siquiera una diagonal de 1 px. 1,5·huecos pasos cubren también las esquinas.
      const pasos = Math.ceil(huecos * 1.5) + 1;
      const libre = (j) => !marca[j] && parecido0(j * 4);
      let frente = [];
      for (let j = 0; j < W * H; j++) {
        if (!marca[j]) continue;
        const jx = j % W;
        if ((jx > 0 && libre(j - 1)) || (jx < W - 1 && libre(j + 1)) || (j >= W && libre(j - W)) || (j < W * (H - 1) && libre(j + W))) frente.push(j);
      }
      for (let paso = 0; paso < pasos && frente.length; paso++) {
        const sig = [];
        for (const j of frente) {
          const jx = j % W;
          for (const n of [jx > 0 ? j - 1 : -1, jx < W - 1 ? j + 1 : -1, j - W, j + W]) {
            if (n < 0 || n >= W * H || !libre(n)) continue;
            marca[n] = 1;
            sig.push(n);
            const nx = n % W, ny = (n - nx) / W;
            if (nx < minX) minX = nx; if (nx > maxX) maxX = nx; if (ny < minY) minY = ny; if (ny > maxY) maxY = ny;
          }
        }
        frente = sig;
      }
    }
    // 1 px extra para cubrir el borde suavizado de las líneas
    return { marca, minX: Math.max(0, minX - 1), minY: Math.max(0, minY - 1), maxX: Math.min(W - 1, maxX + 1), maxY: Math.min(H - 1, maxY + 1) };
  }
  // Transformada de distancia chaflán 3-4 (dos pasadas, O(n)) hasta los píxeles donde `es(j)` es verdadero.
  _distancia(W, H, es) {
    const MAX = 65535, d = new Uint16Array(W * H);
    for (let j = 0; j < W * H; j++) d[j] = es(j) ? 0 : MAX;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const j = y * W + x;
        let v = d[j];
        if (!v) continue;
        if (x > 0 && d[j - 1] + 3 < v) v = d[j - 1] + 3;
        if (y > 0) {
          const k = j - W;
          if (d[k] + 3 < v) v = d[k] + 3;
          if (x > 0 && d[k - 1] + 4 < v) v = d[k - 1] + 4;
          if (x < W - 1 && d[k + 1] + 4 < v) v = d[k + 1] + 4;
        }
        d[j] = v;
      }
    }
    for (let y = H - 1; y >= 0; y--) {
      for (let x = W - 1; x >= 0; x--) {
        const j = y * W + x;
        let v = d[j];
        if (!v) continue;
        if (x < W - 1 && d[j + 1] + 3 < v) v = d[j + 1] + 3;
        if (y < H - 1) {
          const k = j + W;
          if (d[k] + 3 < v) v = d[k] + 3;
          if (x < W - 1 && d[k + 1] + 4 < v) v = d[k + 1] + 4;
          if (x > 0 && d[k - 1] + 4 < v) v = d[k - 1] + 4;
        }
        d[j] = v;
      }
    }
    return d;
  }
  _marcado(marca, gx, gy) {
    const W = this.ancho, H = this.alto;
    return marca[gy * W + gx] ||
      (gx > 0 && marca[gy * W + gx - 1]) || (gx < W - 1 && marca[gy * W + gx + 1]) ||
      (gy > 0 && marca[(gy - 1) * W + gx]) || (gy < H - 1 && marca[(gy + 1) * W + gx]);
  }

  // ---------- cubeta ----------
  // Relleno por líneas de barrido con tolerancia (0–255). `todas`: toma los bordes de la imagen combinada.
  // Con selección, el relleno se recorta a la zona (respetando el borde suavizado).
  rellenar(x, y, color, { tolerancia = 32, todas = false, opacidad = 1, huecos = 0 } = {}) {
    const c = this.capa;
    if (!c.visible) return 'oculta';
    if (c.bloqueada) return 'bloqueada';
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.ancho || y >= this.alto) return 'fuera';
    if (this.sel && this._alfaSel(x, y) === 0) return 'fuera-sel';
    const { marca, minX, minY, maxX, maxY } = this._inundar(x, y, tolerancia, todas, huecos);
    const w = maxX - minX + 1, h = maxY - minY + 1;
    const ms = this.sel ? ctx2d(this.sel.mascara, true).getImageData(minX, minY, w, h).data : null;
    const [R, G, B] = hexARgb(color);
    const alfa = c.alfa === true;
    this._cambiarPixeles(c, minX, minY, w, h, (lc) => {
      const out = lc.getImageData(minX, minY, w, h);
      const d = out.data;
      for (let yy = 0; yy < h; yy++) {
        for (let xx = 0; xx < w; xx++) {
          if (!this._marcado(marca, xx + minX, yy + minY)) continue;
          const j = (yy * w + xx) * 4;
          const A = ms ? opacidad * ms[j + 3] / 255 : opacidad;
          if (A <= 0) continue;
          const da = d[j + 3] / 255;
          if (alfa) {
            // transparencia bloqueada: solo cambia el color de lo ya pintado
            if (!da) continue;
            d[j] += (R - d[j]) * A; d[j + 1] += (G - d[j + 1]) * A; d[j + 2] += (B - d[j + 2]) * A;
            continue;
          }
          const oa = A + da * (1 - A);
          d[j] = (R * A + d[j] * da * (1 - A)) / oa;
          d[j + 1] = (G * A + d[j + 1] * da * (1 - A)) / oa;
          d[j + 2] = (B * A + d[j + 2] * da * (1 - A)) / oa;
          d[j + 3] = oa * 255;
        }
      }
      lc.putImageData(out, minX, minY);
    });
    this._invalidar('pixeles');
    return 'ok';
  }

  // ---------- selección ----------
  // this.sel = null | {mascara: canvas (alfa = cuánto está seleccionado), contornos: [[x,y,...]], caja:[x,y,w,h], fuera: canvas}
  // Cada selección es inmutable: deshacer solo cambia cuál está vigente.
  _alfaSel(x, y) {
    return ctx2d(this.sel.mascara, true).getImageData(x, y, 1, 1).data[3];
  }
  seleccionar(forma, datos, { modo = 'nueva', calado = 0 } = {}) {
    const W = this.ancho, H = this.alto;
    const forma1 = lienzo(W, H), g = ctx2d(forma1);
    let contorno = null;
    if (forma === 'rect') {
      let { x, y, w, h } = datos;
      if (w < 0) { x += w; w = -w; }
      if (h < 0) { y += h; h = -h; }
      if (w < 1 || h < 1) return false;
      contorno = [x, y, x + w, y, x + w, y + h, x, y + h];
    } else if (forma === 'lazo') {
      if (!datos || datos.length < 6) return false;
      contorno = datos.slice();
    } else if (forma === 'varita') {
      const x = Math.floor(datos.x), y = Math.floor(datos.y);
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const { marca, minX, minY, maxX, maxY } = this._inundar(x, y, datos.tolerancia, datos.todas, datos.huecos);
      const w = maxX - minX + 1, h = maxY - minY + 1;
      const img = g.createImageData(w, h);
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        if (this._marcado(marca, xx + minX, yy + minY)) img.data[(yy * w + xx) * 4 + 3] = 255;
      }
      g.putImageData(img, minX, minY);
    } else return false;
    if (contorno) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(contorno[0], contorno[1]);
      for (let i = 2; i < contorno.length; i += 2) g.lineTo(contorno[i], contorno[i + 1]);
      g.closePath();
      g.fill();
    }
    let nueva = forma1;
    if (calado > 0 && 'filter' in g) {
      nueva = lienzo(W, H);
      const gn = ctx2d(nueva);
      gn.filter = `blur(${Math.min(100, calado) / 2}px)`;
      gn.drawImage(forma1, 0, 0);
      gn.filter = 'none';
    }
    const previa = this.sel;
    let contornos = contorno ? [contorno] : [];
    if (previa && modo !== 'nueva') {
      const comb = lienzo(W, H), gc = ctx2d(comb);
      gc.drawImage(previa.mascara, 0, 0);
      gc.globalCompositeOperation = modo === 'restar' ? 'destination-out' : 'source-over';
      gc.drawImage(nueva, 0, 0);
      nueva = comb;
      contornos = previa.contornos.concat(contornos);
    }
    return this._ponerSel(this._armarSel(nueva, contornos));
  }
  seleccionarTodo() { return this.seleccionar('rect', { x: 0, y: 0, w: this.ancho, h: this.alto }); }
  deseleccionar() { return this.sel ? this._ponerSel(null) : false; }
  invertirSel() {
    if (!this.sel) return this.seleccionarTodo();
    const m = lienzo(this.ancho, this.alto), g = ctx2d(m);
    g.fillStyle = '#fff'; g.fillRect(0, 0, this.ancho, this.alto);
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(this.sel.mascara, 0, 0);
    return this._ponerSel(this._armarSel(m, this.sel.contornos));
  }
  // Calcula la caja de la zona; si quedó vacía devuelve null (sin selección).
  _armarSel(mascara, contornos) {
    const W = this.ancho, H = this.alto;
    const d = ctx2d(mascara, true).getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) {
      const fila = y * W * 4;
      for (let x = 0; x < W; x++) {
        if (d[fila + x * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
    }
    if (x1 < 0) return null;
    // lo no seleccionado se cubre con un velo rayado (se ve también con la varita y alejado)
    const fuera = lienzo(W, H), gf = ctx2d(fuera);
    gf.fillStyle = patronVelo(gf);
    gf.fillRect(0, 0, W, H);
    gf.globalCompositeOperation = 'destination-out';
    gf.drawImage(mascara, 0, 0);
    return { mascara, contornos, caja: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], fuera };
  }
  _ponerSel(nueva) {
    const antes = this.sel;
    if (antes === nueva) return false;
    this.sel = nueva;
    this._registrar({ t: 'sel', antes, despues: nueva, bytes: this.ancho * this.alto * 8 });
    this.alCambiar('sel');
    return true;
  }
  // Acciones sobre la zona en la capa activa.
  _puedeEditar() {
    const c = this.capa;
    if (!this.sel) return 'sin-sel';
    if (!c.visible) return 'oculta';
    if (c.bloqueada) return 'bloqueada';
    return 'ok';
  }
  borrarSel() {
    const r = this._puedeEditar();
    if (r !== 'ok') return r;
    if (this.capa.alfa) return 'alfa';
    const [x, y, w, h] = this.sel.caja;
    this._cambiarPixeles(this.capa, x, y, w, h, (lc) => {
      lc.globalCompositeOperation = 'destination-out';
      lc.drawImage(this.sel.mascara, x, y, w, h, x, y, w, h);
    });
    this._invalidar('pixeles');
    return 'ok';
  }
  rellenarSel(color, opacidad = 1) {
    const r = this._puedeEditar();
    if (r !== 'ok') return r;
    const [x, y, w, h] = this.sel.caja;
    const g = ctx2d(this._aux);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(x, y, w, h);
    g.fillStyle = color; g.fillRect(x, y, w, h);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(this.sel.mascara, x, y, w, h, x, y, w, h);
    g.globalCompositeOperation = 'source-over';
    this._cambiarPixeles(this.capa, x, y, w, h, (lc) => {
      lc.globalAlpha = opacidad;
      if (this.capa.alfa) lc.globalCompositeOperation = 'source-atop';   // transparencia bloqueada
      lc.drawImage(this._aux, x, y, w, h, x, y, w, h);
    });
    this._invalidar('pixeles');
    return 'ok';
  }
  copiarSelACapa() {
    if (!this.sel) return 'sin-sel';
    if (!this.puedeAgregar()) return 'lleno';
    const o = this.capa;
    const c = this._crearCapa(limpiarNombreCapa(o.nombre + ' (zona)'));
    c.ctx.drawImage(o.canvas, 0, 0);
    c.ctx.globalCompositeOperation = 'destination-in';
    c.ctx.drawImage(this.sel.mascara, 0, 0);
    c.ctx.globalCompositeOperation = 'source-over';
    const i = this.activa + 1;
    this.capas.splice(i, 0, c);
    this.activa = i;
    this._registrar({ t: 'insertar', capa: c, i, bytes: this._bytesCapa() });
    this._invalidar('capas');
    return 'ok';
  }

  // ---------- bocetos ----------
  // El boceto es de un solo color: recolorear es pintar todo lo opaco con el tinte nuevo (sin pérdida).
  _tenir(c, color) {
    c.tinte = color;
    c.ctx.save();
    c.ctx.globalCompositeOperation = 'source-in';
    c.ctx.fillStyle = color;
    c.ctx.fillRect(0, 0, this.ancho, this.alto);
    c.ctx.restore();
    c.version++;
  }
  tenirBoceto(id, color) {
    const c = this.capas[this.indiceDe(id)];
    if (!c || c.tipo !== 'boceto' || !/^#[0-9a-f]{6}$/i.test(color) || c.tinte === color) return false;
    const antes = c.tinte;
    this._tenir(c, color.toLowerCase());
    this._registrar({ t: 'tinte', id, antes, despues: c.tinte, bytes: 64 });
    this._invalidar('pixeles');
    return true;
  }

  // ---------- importar imagen como capa ----------
  importarImagen(fuente, nombre = 'Imagen') {
    if (!this.puedeAgregar()) return 'lleno';
    const c = this._crearCapa(limpiarNombreCapa(nombre, 'Imagen'));
    const iw = fuente.width, ih = fuente.height;
    const e = Math.min(1, this.ancho / iw, this.alto / ih);
    const w = iw * e, h = ih * e;
    c.ctx.imageSmoothingQuality = 'high';
    c.ctx.drawImage(fuente, (this.ancho - w) / 2, (this.alto - h) / 2, w, h);
    const i = this.activa + 1;
    this.capas.splice(i, 0, c);
    this.activa = i;
    this._registrar({ t: 'insertar', capa: c, i, bytes: this._bytesCapa() });
    this._invalidar('capas');
    return 'ok';
  }

  // ---------- mover / escalar ----------
  // Mueve lo seleccionado (o toda la capa). Vista previa en _trabajo; al soltar queda un solo paso de deshacer.
  _cajaAlfa(canvas) {
    const W = this.ancho, H = this.alto;
    const d = ctx2d(canvas, true).getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) {
      const f = y * W * 4;
      for (let x = 0; x < W; x++) if (d[f + x * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
  }
  empezarMover() {
    const c = this.capa;
    if (!c.visible) return 'oculta';
    if (c.bloqueada) return 'bloqueada';
    if (c.alfa) return 'alfa';
    const W = this.ancho, H = this.alto;
    const origen = lienzo(W, H), go = ctx2d(origen);
    go.drawImage(c.canvas, 0, 0);
    const resto = lienzo(W, H), gr = ctx2d(resto);
    if (this.sel) {
      go.globalCompositeOperation = 'destination-in';
      go.drawImage(this.sel.mascara, 0, 0);
      gr.drawImage(c.canvas, 0, 0);
      gr.globalCompositeOperation = 'destination-out';
      gr.drawImage(this.sel.mascara, 0, 0);
    }
    const caja = this._cajaAlfa(origen);
    if (!caja) { origen.width = resto.width = 0; return 'vacia'; }
    this._mov = { capa: c, origen, resto, caja, tx: 0, ty: 0, s: 1, ax: caja[0], ay: caja[1] };
    this._recomponerMov();
    return 'ok';
  }
  enMovimiento() { return !!this._mov; }
  // Caja actual (transformada) de lo que se mueve: [x, y, w, h] en el documento.
  cajaMov() {
    const m = this._mov;
    if (!m) return null;
    const [x, y, w, h] = m.caja;
    return [m.ax + (x - m.ax) * m.s + m.tx, m.ay + (y - m.ay) * m.s + m.ty, w * m.s, h * m.s];
  }
  // tx/ty: desplazamiento; s: escala respecto del ancla (ax, ay).
  moverA({ tx, ty, s, ax, ay }) {
    const m = this._mov;
    if (!m) return;
    if (ax != null) { m.ax = ax; m.ay = ay; }
    m.tx = tx; m.ty = ty; m.s = Math.max(0.02, Math.min(20, s));
    this._recomponerMov();
    this.alCambiar('vista');
  }
  _matrizMov() {
    const m = this._mov;
    return [m.s, 0, 0, m.s, m.ax - m.ax * m.s + m.tx, m.ay - m.ay * m.s + m.ty];
  }
  _recomponerMov() {
    const m = this._mov;
    const g = ctx2d(this._trabajo);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, this.ancho, this.alto);
    g.drawImage(m.resto, 0, 0);
    g.setTransform(...this._matrizMov());
    g.imageSmoothingQuality = 'high';
    g.drawImage(m.origen, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  terminarMover() {
    const m = this._mov;
    if (!m) return false;
    this._mov = null;
    if (!m.tx && !m.ty && m.s === 1) { m.origen.width = m.resto.width = 0; this.alCambiar('vista'); return false; }
    const W = this.ancho, H = this.alto;
    const [ox, oy, ow, oh] = m.caja;
    const [nx, ny, nw, nh] = this.cajaMov.call({ _mov: m });
    const x = Math.max(0, Math.floor(Math.min(ox, nx)) - 1), y = Math.max(0, Math.floor(Math.min(oy, ny)) - 1);
    const x1 = Math.min(W, Math.ceil(Math.max(ox + ow, nx + nw)) + 1), y1 = Math.min(H, Math.ceil(Math.max(oy + oh, ny + nh)) + 1);
    if (x1 <= x || y1 <= y) { this.alCambiar('vista'); return false; }
    this._cambiarPixeles(m.capa, x, y, x1 - x, y1 - y, (lc) => {
      lc.clearRect(x, y, x1 - x, y1 - y);
      lc.drawImage(this._trabajo, x, y, x1 - x, y1 - y, x, y, x1 - x, y1 - y);
    });
    if (this.sel) {
      const [a, , , d, e, f] = this._matrizMov.call({ _mov: m });
      const masc = lienzo(W, H), gm = ctx2d(masc);
      gm.setTransform(a, 0, 0, d, e, f);
      gm.drawImage(this.sel.mascara, 0, 0);
      const contornos = this.sel.contornos.map(c => c.map((v, i) => i % 2 ? v * d + f : v * a + e));
      const paso = this.deshacerPila[this.deshacerPila.length - 1];
      paso.selAntes = this.sel;
      this.sel = this._armarSel(masc, contornos);
      paso.selDespues = this.sel;
      paso.bytes += W * H * 8;
      this.alCambiar('sel');
    }
    m.origen.width = m.resto.width = 0;
    this._invalidar('pixeles');
    return true;
  }
  cancelarMover() {
    if (!this._mov) return;
    this._mov.origen.width = this._mov.resto.width = 0;
    this._mov = null;
    this.alCambiar('vista');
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
        bloqueada: c.bloqueada, alfa: c.alfa, modo: c.modo, tipo: c.tipo, tinte: c.tinte, png: c.png });
    }
    return { capas, activa: this.capa.id, fondo: this.fondo.color, fondoVisible: this.fondo.visible };
  }
  miniatura(lado = 256) {
    const e = Math.min(1, lado / Math.max(this.ancho, this.alto));
    const c = this.aplanar(e);
    return new Promise((res) => c.toBlob(res, 'image/webp', 0.8));
  }
  // Los bocetos no salen en la imagen exportada.
  exportarPNG() { return porBloque(this.aplanar(1, true, { sinBocetos: true })); }
  destruir() {
    for (const c of [this._abajo, this._trazo, this._trabajo, this._aux, this._dabC, ...this.capas.map(x => x.canvas)]) { if (c) c.width = c.height = 0; }
    this.sel = null;
    this.capas = []; this.deshacerPila = []; this.rehacerPila = [];
  }
}
