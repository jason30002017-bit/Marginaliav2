// Cuarzos decorativos de Sinopia (el equivalente a los nenúfares de Marginalia).
// SVG fijo generado en código: no hay datos del usuario aquí.

const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

// Paletas de facetas: [arriba-izq, arriba-centro, arriba-der, lado-izq, centro (grad a→b), lado-der, abajo-izq, abajo-centro, abajo-der]
const PALETAS = {
  amanecer: ['#ffb45e', '#fff7ea', '#c9a2ff', '#ff8a3d', ['#ff9f4a', '#a46bff'], '#6f7dff', '#ff6a3a', '#ffd7a0', '#8b5cf6'],
  rosa:     ['#ff9ac2', '#fff4f8', '#d9a6ff', '#ff5f9a', ['#ff7fb0', '#9a6bff'], '#7d6bff', '#e0337a', '#ffc6dc', '#a46bff'],
  laguna:   ['#8ff0e4', '#f2fffd', '#9ec4ff', '#2fc6b8', ['#5fe0d2', '#5b8cff'], '#3f6cf0', '#18b3a8', '#c7fff6', '#2a4fd8'],
};

// Geometría: prisma hexagonal alargado, como el cristal del logo (100×160)
const P = { A: [50, 0], B: [92, 36], C: [92, 124], D: [50, 160], E: [8, 124], F: [8, 36], G: [33, 48], H: [67, 48], I: [33, 112], J: [67, 112] };
const CARAS = [['A', 'F', 'G'], ['A', 'G', 'H'], ['A', 'H', 'B'], ['F', 'G', 'I', 'E'], ['G', 'H', 'J', 'I'], ['H', 'B', 'C', 'J'], ['E', 'I', 'D'], ['I', 'J', 'D'], ['J', 'C', 'D']];
const pts = (cara) => cara.map((k) => P[k].join(',')).join(' ');

let n = 0;
function cristal(paleta) {
  const c = PALETAS[paleta];
  const id = 'cz' + (n++);
  const svg = sv('svg', { viewBox: '-4 -4 108 168', 'aria-hidden': 'true' });
  const defs = sv('defs');
  const g = sv('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 1 });
  g.append(sv('stop', { offset: 0, 'stop-color': c[4][0] }), sv('stop', { offset: 1, 'stop-color': c[4][1] }));
  defs.appendChild(g);
  svg.appendChild(defs);
  // halo cálido detrás
  svg.appendChild(sv('ellipse', { cx: 50, cy: 84, rx: 58, ry: 80, fill: c[0], opacity: 0.16 }));
  CARAS.forEach((cara, i) => {
    svg.appendChild(sv('polygon', {
      points: pts(cara), fill: i === 4 ? `url(#${id})` : c[i], opacity: i === 1 ? 0.95 : 0.88,
      stroke: 'rgba(255,255,255,.65)', 'stroke-width': 1.1, 'stroke-linejoin': 'round',
    }));
  });
  // destello que cruza la cara central
  svg.appendChild(sv('polygon', { class: 'brillo', points: '36,52 50,52 40,108 33,108', fill: '#fff', opacity: 0 }));
  svg.appendChild(sv('polygon', { points: pts(['A', 'B', 'C', 'D', 'E', 'F']), fill: 'none', stroke: 'rgba(120,50,30,.35)', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
  return svg;
}

// Posiciones en las esquinas: [paleta, tamaño (vmin, px mínimo), estilo de posición, giro, retraso]
const UBICACIONES = [
  ['amanecer', [13, 64], { left: '-2.5vmin', bottom: '-5vmin' }, -16, 0],
  ['rosa', [8.5, 44], { left: '7.5vmin', bottom: '-3vmin' }, 14, 1.4],
  ['laguna', [5, 28], { left: '3vmin', bottom: '10vmin' }, -34, 2.6],
  ['laguna', [10, 52], { right: '-3vmin', top: '-4vmin' }, 168, 0.8],
  ['amanecer', [5.5, 30], { right: '6.5vmin', top: '-1.5vmin' }, 196, 2.1],
  ['rosa', [6, 32], { right: '-1.5vmin', bottom: '9vmin' }, -12, 3.2],
];

export function ponerCuarzos(contenedor = document.getElementById('decoracion')) {
  if (!contenedor || contenedor.childElementCount) return;
  for (const [paleta, [vmin, min], pos, giro, retraso] of UBICACIONES) {
    const d = document.createElement('div');
    d.className = 'cuarzo';
    d.style.width = `max(${min}px, ${vmin}vmin)`;
    Object.assign(d.style, pos);
    d.style.setProperty('--r', giro + 'deg');
    d.style.setProperty('--d', `-${retraso}s`);
    d.appendChild(cristal(paleta));
    contenedor.appendChild(d);
  }
}
