// Intro de Sinopia: el Director Cookie se dibuja como una sinopia (boceto en ocre),
// se llena de color, habla en una burbuja y sale volando. Todo el texto es constante.
// No se usa innerHTML con datos: el único SVG inline es una plantilla fija.

const NS = 'http://www.w3.org/2000/svg';
const ANCHO = 1614, ALTO = 1000;          // proporción del Director con alas abiertas
const PIGMENTOS = ['#2a4fd8', '#e0337a', '#f7b500', '#18b3a8', '#ff6b4a', '#8b5cf6'];

// Guion: pose + frase. La última pregunta es la que pidió el diseño.
const GUION = [
  { pose: 'alas', texto: '¡Ah, por fin llegas! Bienvenido a Sinopia, el estudio donde los colores pierden la vergüenza.' },
  { pose: 'cerca', texto: 'Soy el Director Cookie. Yo dirijo este taller: los pinceles, los lienzos… y, sobre todo, el talento.' },
  { pose: 'sonriendo', texto: 'Aquí no se viene a trabajar en silencio, ¡se viene a mancharse! Toda gran obra empieza como un boceto: una sinopia.' },
  { pose: 'cuerpo', texto: 'Quería presentarte a mi asistente, un muchacho con muchísimo talento… aunque con poca puntualidad.' },
  { pose: 'cuerpo', texto: '¿Dónde se metió Teo?', busca: true },
];

const POSES = {
  alas: 'assets/director-alas.webp',
  cerca: 'assets/director-cerca.webp',
  sonriendo: 'assets/director-sonriendo.webp',
  cuerpo: 'assets/director-cuerpo.webp',
};

// Pinceladas que «descubren» el boceto (coordenadas del viewBox 1614×1000).
const PINCELADAS = [
  { d: 'M740 250 C 820 200 900 260 880 380 C 860 470 760 470 740 400', w: 190, t: 520 },
  { d: 'M800 430 C 790 560 840 700 810 860', w: 300, t: 520 },
  { d: 'M760 420 C 580 380 330 230 30 60', w: 250, t: 640 },
  { d: 'M720 620 C 520 640 330 520 120 380', w: 260, t: 560 },
  { d: 'M860 420 C 1040 380 1290 230 1590 60', w: 250, t: 640 },
  { d: 'M900 620 C 1100 640 1290 520 1500 380', w: 260, t: 560 },
  { d: 'M600 900 C 700 1000 900 1000 1040 880', w: 230, t: 460 },
];

// Manchas de color que llenan al Director (centros en el viewBox).
const MANCHAS_COLOR = [
  [810, 520, 330], [820, 300, 200], [380, 360, 360], [1240, 360, 360], [130, 200, 230],
  [1490, 200, 230], [810, 880, 260], [560, 640, 250], [1060, 640, 250],
];

// ---------- utilidades ----------
const rnd = (a, b) => a + Math.random() * (b - a);
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const sv = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

// Mancha orgánica: polígono radial irregular suavizado con curvas (Catmull-Rom → Bézier).
export function caminoMancha(cx, cy, r, puntas = 9, irregular = 0.32, semilla = Math.random) {
  const pts = [];
  for (let i = 0; i < puntas; i++) {
    const a = (i / puntas) * Math.PI * 2 + (semilla() - 0.5) * 0.4;
    const rr = r * (1 - irregular / 2 + semilla() * irregular);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < puntas; i++) {
    const p0 = pts[(i - 1 + puntas) % puntas], p1 = pts[i], p2 = pts[(i + 1) % puntas], p3 = pts[(i + 2) % puntas];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + 'Z';
}

export function iniciarIntro({ breve = false, alTerminar } = {}) {
  const escena = document.getElementById('introEscena');
  const btnSaltar = document.getElementById('introSaltar');
  const reducido = document.documentElement.dataset.movimiento === 'reducido';
  const vivas = new Set();          // animaciones activas, para poder terminarlas al saltar
  let cancelada = false, terminada = false;

  // anima y devuelve una promesa que se resuelve al terminar (o al cancelar)
  const anim = (nodo, frames, opts) => {
    if (cancelada) return Promise.resolve();
    const a = nodo.animate(frames, { fill: 'forwards', easing: 'cubic-bezier(.3,.7,.2,1)', ...opts });
    vivas.add(a);
    // al terminar, el estado final queda como estilo en línea y la animación se libera
    // (así las animaciones CSS de reposo pueden volver a actuar sobre el nodo)
    // respaldo: si el navegador no entrega `finished` (pestaña en segundo plano), se termina por tiempo
    const tope = new Promise((res) => setTimeout(res, (opts.duration || 0) + (opts.delay || 0) + 150));
    return Promise.race([a.finished, tope])
      .then(() => { try { a.finish(); a.commitStyles(); } catch (e) {} a.cancel(); }, () => {})
      .finally(() => vivas.delete(a));
  };
  // Chrome no avanza las animaciones WAAPI de nodos dentro de <mask>, así que las máscaras
  // se animan a mano con requestAnimationFrame. Al saltar, cada interpolación va a su final.
  const interp = new Set();
  const suaveIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const suaveO = (t) => 1 - Math.pow(1 - t, 3);
  const tween = (dur, fn, { retraso = 0, curva = suaveO } = {}) => new Promise((res) => {
    if (cancelada) { fn(1); return res(); }
    const t0 = performance.now() + retraso;
    const yo = { fin: () => { fn(1); res(); } };
    interp.add(yo);
    // cuadro a cuadro con requestAnimationFrame; si el navegador lo congela, un temporizador sigue
    const siguiente = () => {
      let hecho = false;
      const una = () => { if (hecho) return; hecho = true; paso(performance.now()); };
      requestAnimationFrame(una);
      setTimeout(una, 120);
    };
    const paso = (ahora) => {
      if (!interp.has(yo)) return;
      const p = Math.min(1, Math.max(0, (ahora - t0) / dur));
      if (ahora >= t0) fn(curva(p));
      if (p < 1) siguiente(); else { interp.delete(yo); res(); }
    };
    siguiente();
  });
  const espera = (ms) => new Promise((res) => { if (cancelada) return res(); const t = setTimeout(res, ms); esperas.push([t, res]); });
  const esperas = [];

  escena.getAnimations().forEach((a) => a.cancel());
  escena.replaceChildren();
  escena.classList.toggle('breve', breve);

  // ---------- escenario ----------
  const tablado = el('div', 'tablado');
  const figura = el('div', 'figura');            // el Director: boceto + color
  const svg = sv('svg', { viewBox: `0 0 ${ANCHO} ${ALTO}`, class: 'fig-svg', 'aria-hidden': 'true' });
  const uid = 'i' + Math.random().toString(36).slice(2, 7);

  const defs = sv('defs');
  // máscara del boceto: pinceladas gruesas que avanzan
  const mBoceto = sv('mask', { id: uid + 'b', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: ANCHO, height: ALTO });
  const trazos = PINCELADAS.map((p) => {
    const t = sv('path', { d: p.d, fill: 'none', stroke: '#fff', 'stroke-width': p.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 });
    mBoceto.appendChild(t); return t;
  });
  const llenoBoceto = sv('rect', { width: ANCHO, height: ALTO, fill: '#fff', opacity: 0 });
  mBoceto.appendChild(llenoBoceto);

  // máscara del color: manchas que crecen, con borde de acuarela (turbulencia)
  const filtro = sv('filter', { id: uid + 'f', x: '-20%', y: '-20%', width: '140%', height: '140%' });
  filtro.append(
    sv('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.012', numOctaves: 3, seed: 7, result: 'r' }),
    sv('feDisplacementMap', { in: 'SourceGraphic', in2: 'r', scale: 90, xChannelSelector: 'R', yChannelSelector: 'G' }),
  );
  const mColor = sv('mask', { id: uid + 'c', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: ANCHO, height: ALTO });
  const gColor = sv('g', { filter: `url(#${uid}f)` });
  const escalar = (m, s) => m.setAttribute('transform', `translate(${m._x} ${m._y}) scale(${Math.max(0.0001, s)}) translate(${-m._x} ${-m._y})`);
  const manchas = MANCHAS_COLOR.map(([x, y, r]) => {
    const m = sv('path', { d: caminoMancha(x, y, r, 10, 0.35), fill: '#fff' });
    m._x = x; m._y = y; escalar(m, 0);
    gColor.appendChild(m); return m;
  });
  const llenoColor = sv('rect', { width: ANCHO, height: ALTO, fill: '#fff', opacity: 0 });
  mColor.append(gColor, llenoColor);
  // el vector es una silueta: el filtro la convierte en contorno + lavado tenue, como un boceto
  const fLinea = sv('filter', { id: uid + 'l', x: '-2%', y: '-2%', width: '104%', height: '104%' });
  const lavado = sv('feComponentTransfer', { in: 'SourceGraphic', result: 'lavado' });
  lavado.appendChild(sv('feFuncA', { type: 'linear', slope: 0.2 }));
  const fusion = sv('feMerge');
  fusion.append(sv('feMergeNode', { in: 'lavado' }), sv('feMergeNode', { in: 'linea' }));
  fLinea.append(
    sv('feMorphology', { in: 'SourceAlpha', operator: 'erode', radius: 4, result: 'e' }),
    sv('feComposite', { in: 'SourceGraphic', in2: 'e', operator: 'out', result: 'linea' }),
    lavado, fusion,
  );
  defs.append(mBoceto, filtro, mColor, fLinea);

  const boceto = sv('image', { href: 'assets/director-trazo.svg', width: ANCHO, height: ALTO, mask: `url(#${uid}b)`, filter: `url(#${uid}l)`, class: 'fig-boceto', preserveAspectRatio: 'none' });
  const color = sv('image', { href: POSES.alas, width: ANCHO, height: ALTO, mask: `url(#${uid}c)`, class: 'fig-color', preserveAspectRatio: 'none' });
  svg.append(defs, color, boceto);
  figura.appendChild(svg);

  // poses de retrato (se cruzan con la figura durante el diálogo)
  const retratos = {};
  for (const k of ['cerca', 'sonriendo', 'cuerpo']) {
    const img = el('img', 'retrato'); img.src = POSES[k]; img.alt = ''; img.decoding = 'async'; img.dataset.pose = k;
    retratos[k] = img; tablado.appendChild(img);
  }
  const salpicaduras = el('div', 'salpicaduras');
  tablado.prepend(salpicaduras);
  tablado.appendChild(figura);

  // ---------- burbuja de diálogo ----------
  const burbuja = el('div', 'burbuja');
  burbuja.setAttribute('role', 'button');
  burbuja.tabIndex = 0;
  burbuja.setAttribute('aria-label', 'Continuar el diálogo');
  // manchas de pintura en los bordes de la burbuja: [left %, top %, tamaño px, color]
  const manchasB = el('div', 'burbuja-manchas');
  manchasB.setAttribute('aria-hidden', 'true');
  [[-1.5, -6, 30, 0], [97.5, 84, 34, 1], [90, -4, 14, 2], [6, 92, 11, 3], [52, -3, 8, 4], [99, 30, 9, 2]].forEach(([x, y, t, c], i) => {
    const s = sv('svg', { viewBox: '0 0 100 100' });
    s.appendChild(sv('path', { d: caminoMancha(50, 50, 38, 9, 0.42), fill: PIGMENTOS[c] }));
    if (t > 20) s.appendChild(sv('circle', { cx: i ? 8 : 94, cy: i ? 14 : 88, r: 6, fill: PIGMENTOS[c] }));
    s.style.cssText = `left:${x}%;top:${y}%;width:${t}px;height:${t}px;margin:${-t / 2}px 0 0 ${-t / 2}px`;
    manchasB.appendChild(s);
  });
  const nombre = el('div', 'burbuja-nombre'); nombre.textContent = 'Director Cookie';
  const texto = el('p', 'burbuja-texto'); texto.setAttribute('aria-hidden', 'true');
  const vivo = el('p', 'solo-lector'); vivo.setAttribute('aria-live', 'polite');
  const sigue = el('span', 'burbuja-sigue'); sigue.setAttribute('aria-hidden', 'true');
  burbuja.append(manchasB, nombre, texto, vivo, sigue);

  escena.append(tablado, burbuja);

  // ---------- piezas de animación ----------
  function salpicar(n, fuerte = 1) {
    if (document.documentElement.dataset.efectos === 'no') return;
    const caja = tablado.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const s = sv('svg', { class: 'gota', viewBox: '0 0 100 100', 'aria-hidden': 'true' });
      s.appendChild(sv('path', { d: caminoMancha(50, 50, 34, 9, 0.5), fill: PIGMENTOS[i % PIGMENTOS.length] }));
      // gotitas satélite
      for (let k = 0; k < 3; k++) s.appendChild(sv('circle', { cx: rnd(8, 92), cy: rnd(8, 92), r: rnd(2, 5), fill: PIGMENTOS[(i + k + 1) % PIGMENTOS.length] }));
      const tam = rnd(16, 50) * fuerte * Math.min(1.2, caja.width / 600);
      const ang = rnd(0, Math.PI * 2), dist = rnd(0.36, 0.56);
      s.style.width = s.style.height = tam + 'px';
      s.style.left = `calc(50% + ${Math.cos(ang) * dist * caja.width}px - ${tam / 2}px)`;
      s.style.top = `calc(50% + ${Math.sin(ang) * dist * caja.height * 0.9}px - ${tam / 2}px)`;
      salpicaduras.appendChild(s);
      const giro = rnd(-40, 40);
      anim(s, [
        { transform: `scale(0) rotate(${giro}deg)`, opacity: 1 },
        { transform: `scale(1.15) rotate(${giro}deg)`, opacity: 1, offset: 0.55 },
        { transform: `scale(1) rotate(${giro}deg)`, opacity: 0.72 },
      ], { duration: reducido ? 1 : rnd(380, 620), delay: reducido ? 0 : i * 70, easing: 'cubic-bezier(.2,1.4,.4,1)' });
    }
  }

  async function dibujarBoceto() {
    if (reducido) {
      llenoBoceto.setAttribute('opacity', 1);
      await anim(boceto, [{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
      return;
    }
    const total = breve ? 0.55 : 1;
    let retraso = 0;
    const promesas = trazos.map((t, i) => {
      const dur = PINCELADAS[i].t * total;
      const p = tween(dur, (k) => t.setAttribute('stroke-dashoffset', 1 - k), { retraso, curva: suaveIO });
      retraso += dur * 0.62;
      return p;
    });
    await Promise.all(promesas);
    await tween(220, (k) => llenoBoceto.setAttribute('opacity', k));
  }

  async function llenarDeColor() {
    salpicar(breve ? 6 : 10);
    if (reducido) {
      llenoColor.setAttribute('opacity', 1);
      await anim(color, [{ opacity: 0 }, { opacity: 1 }], { duration: 600 });
    } else {
      const proms = manchas.map((m, i) => tween(breve ? 520 : 900, (k) => escalar(m, k * 1.25), { retraso: i * (breve ? 40 : 75) }));
      await Promise.all(proms);
      await tween(260, (k) => llenoColor.setAttribute('opacity', k));
    }
    // la sinopia queda cubierta por el fresco
    anim(boceto, [{ opacity: 1 }, { opacity: 0 }], { duration: 700 });
    figura.classList.add('viva');   // batido de alas en reposo (CSS)
  }

  let poseActual = 'alas';
  async function cambiarPose(pose) {
    if (pose === poseActual) return;
    const antes = poseActual === 'alas' ? figura : retratos[poseActual];
    const despues = pose === 'alas' ? figura : retratos[pose];
    poseActual = pose;
    const d = reducido ? 220 : 420;
    anim(antes, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: reducido ? 'none' : 'scale(.96)' }], { duration: d });
    despues.classList.add('visible');
    await anim(despues, [{ opacity: 0, transform: reducido ? 'none' : 'scale(.94) translateY(10px)' }, { opacity: 1, transform: 'none' }],
      { duration: d + 120, easing: 'cubic-bezier(.2,1.2,.35,1)' });
  }

  // escribe la línea letra por letra; un toque la completa
  let completar = null;
  function escribir(linea) {
    vivo.textContent = linea;
    sigue.classList.remove('lista');
    return new Promise((res) => {
      if (reducido || cancelada) { texto.textContent = linea; sigue.classList.add('lista'); return res(); }
      let i = 0, t;
      const paso = () => {
        i++;
        texto.textContent = linea.slice(0, i);
        if (i >= linea.length) { completar = null; sigue.classList.add('lista'); return res(); }
        const c = linea[i - 1];
        t = setTimeout(paso, /[.,…!?:]/.test(c) ? 190 : 26);
      };
      completar = () => { clearTimeout(t); texto.textContent = linea; completar = null; sigue.classList.add('lista'); res(); };
      paso();
    });
  }
  // espera a que la persona avance (toque, clic, Enter o Espacio)
  let avanzar = null;
  const esperarToque = () => new Promise((res) => { if (cancelada) return res(); avanzar = res; });
  function alPulsar(e) {
    if (e.type === 'keydown') {
      if (!['Enter', ' ', 'ArrowRight'].includes(e.key) || (e.target.closest && e.target.closest('#introSaltar'))) return;
      e.preventDefault();
    }
    if (completar) return completar();
    if (avanzar) { const r = avanzar; avanzar = null; r(); }
  }
  escena.addEventListener('click', alPulsar);
  document.addEventListener('keydown', alPulsar);

  async function salirVolando() {
    burbuja.classList.remove('abierta');
    await cambiarPose('alas');
    figura.classList.remove('viva');
    salpicar(8, 0.8);
    if (reducido) { await anim(tablado, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 }); return; }
    // toma impulso hacia abajo y sale disparado hacia arriba a la derecha
    await anim(figura, [{ transform: 'none' }, { transform: 'translateY(4%) scale(1.03,.95)' }], { duration: 260, easing: 'cubic-bezier(.4,0,.6,1)' });
    await Promise.all([
      anim(figura, [
        { transform: 'translateY(4%) scale(1.03,.95)', opacity: 1 },
        { transform: 'translate(30%,-90%) scale(.55) rotate(-8deg)', opacity: 1, offset: 0.6 },
        { transform: 'translate(70%,-180%) scale(.25) rotate(-14deg)', opacity: 0 },
      ], { duration: 1000, easing: 'cubic-bezier(.5,0,.75,.4)' }),
      anim(salpicaduras, [{ opacity: 1 }, { opacity: 0 }], { duration: 900, delay: 200 }),
    ]);
  }

  // ---------- guion ----------
  async function correr() {
    await espera(reducido ? 50 : 300);
    await dibujarBoceto();
    if (!breve) await espera(250);
    await llenarDeColor();
    if (breve) { await espera(700); await salirVolando(); return; }
    await espera(450);
    burbuja.classList.add('abierta');
    await espera(reducido ? 0 : 280);
    for (const linea of GUION) {
      if (cancelada) return;
      await cambiarPose(linea.pose);
      tablado.classList.toggle('buscando', !!linea.busca);
      texto.classList.toggle('enfasis', !!linea.busca);
      await escribir(linea.texto);
      await esperarToque();
    }
    tablado.classList.remove('buscando');
    await salirVolando();
  }

  function cerrar() {
    if (terminada) return;
    terminada = true;
    document.removeEventListener('keydown', alPulsar);
    escena.removeEventListener('click', alPulsar);
    btnSaltar.removeEventListener('click', saltar);
    escena.parentElement?.classList.remove('activa');
    if (typeof alTerminar === 'function') alTerminar();
  }
  function saltar() {
    if (cancelada) return;
    cancelada = true;
    for (const a of vivas) a.finish();
    for (const t of [...interp]) { interp.delete(t); t.fin(); }
    for (const [t, res] of esperas) { clearTimeout(t); res(); }
    if (avanzar) avanzar();
    if (completar) completar();
    escena.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.then(cerrar, cerrar);
  }
  btnSaltar.addEventListener('click', saltar);
  escena.parentElement?.classList.add('activa');

  // espera a que las imágenes estén listas para que nada aparezca a medias
  const precarga = [POSES.alas, 'assets/director-trazo.svg'].map((src) => { const i = new Image(); i.src = src; return i.decode().catch(() => {}); });
  Promise.all(precarga).then(correr).then(() => { if (!cancelada) cerrar(); });
}
