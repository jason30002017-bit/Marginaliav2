// Sinopia — pantalla «Tu estudio»: lista de lienzos. Todo el DOM con createElement/textContent.
import { listar, crear, renombrar, duplicar, eliminar } from './datos.js';

const $ = (id) => document.getElementById(id);

const TAMANOS = [
  { id: 'cuadrado', nombre: 'Cuadrado', ancho: 2048, alto: 2048 },
  { id: 'a4', nombre: 'A4 vertical', ancho: 2480, alto: 3508 },
  { id: 'portada', nombre: 'Portada de libro', ancho: 1600, alto: 2560 },
  { id: 'movil', nombre: 'Fondo de móvil', ancho: 1080, alto: 2340 },
  { id: 'custom', nombre: 'Personalizado' },
];

function el(tag, clase, texto) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto != null) e.textContent = texto;
  return e;
}

function fechaRelativa(ms) {
  const d = Date.now() - ms;
  const min = Math.floor(d / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const dias = Math.floor(h / 24);
  if (dias < 30) return dias === 1 ? 'ayer' : `hace ${dias} días`;
  return new Date(ms).toLocaleDateString('es');
}

export function iniciarEstudio({ aviso, abrirLienzo }) {
  let lienzos = [];
  let orden = 'recientes';
  let filtro = '';
  let idAccion = null; // lienzo sobre el que actúa el diálogo abierto

  const lista = $('estLista');
  const vacio = $('estVacio');
  const sub = $('estSub');

  async function refrescar() {
    try { lienzos = await listar(); }
    catch (e) { lienzos = []; aviso('No se pudo leer el almacenamiento del navegador'); }
    pintar();
  }

  let urls = [];   // URLs de miniaturas: se liberan en cada repintado
  function pintar() {
    urls.forEach(u => URL.revokeObjectURL(u));
    urls = [];
    sub.textContent = lienzos.length === 1 ? '1 lienzo' : `${lienzos.length} lienzos`;
    const q = filtro.trim().toLowerCase();
    let v = lienzos.filter(l => !q || l.nombre.toLowerCase().includes(q));
    v.sort(orden === 'nombre'
      ? (a, b) => a.nombre.localeCompare(b.nombre, 'es')
      : (a, b) => b.editado - a.editado);
    lista.replaceChildren(...v.map(tarjeta));
    vacio.hidden = lienzos.length > 0;
    $('estControles').hidden = lienzos.length === 0;
    lista.hidden = lienzos.length === 0;
    $('estNuevo').hidden = lienzos.length === 0;   // vacío: solo el botón grande del centro
  }

  function tarjeta(l, i = 0) {
    const li = el('li', 'lienzo');
    li.style.setProperty('--i', Math.min(i, 12));   // entrada escalonada (CSS)
    li.dataset.id = l.id;
    const abrir = el('button', 'lienzo-abrir');
    abrir.type = 'button';
    abrir.setAttribute('aria-label', `Abrir ${l.nombre}`);
    // Miniatura: la vista previa guardada por el taller o, si aún no se pintó, el color de fondo
    const marco = el('span', 'lienzo-marco');
    const mini = el('span', 'lienzo-mini');
    mini.style.aspectRatio = `${l.ancho} / ${l.alto}`;
    mini.style.background = l.fondo;
    if (l.mini instanceof Blob) {
      const img = el('img');
      img.alt = '';
      img.src = URL.createObjectURL(l.mini);
      urls.push(img.src);
      mini.append(img);
    }
    marco.append(mini);
    abrir.append(marco, el('span', 'lienzo-nombre', l.nombre),
      el('span', 'lienzo-meta', `${l.ancho} × ${l.alto} px · ${fechaRelativa(l.editado)}`));
    abrir.addEventListener('click', () => abrirLienzo(l.id));

    const mb = el('button', 'lienzo-menu-btn', '⋯');
    mb.type = 'button';
    mb.setAttribute('aria-label', `Opciones de ${l.nombre}`);
    mb.setAttribute('aria-haspopup', 'true');
    mb.setAttribute('aria-expanded', 'false');
    const menu = el('div', 'lienzo-menu');
    menu.hidden = true;
    const opciones = [
      ['Renombrar', () => abrirRenombrar(l)],
      ['Duplicar', async () => { await duplicar(l.id); await refrescar(); }],
      ['Eliminar', () => abrirEliminar(l)],
    ];
    for (const [t, fn] of opciones) {
      const b = el('button', null, t);
      b.type = 'button';
      b.addEventListener('click', () => { cerrarMenus(); fn(); });
      menu.append(b);
    }
    mb.addEventListener('click', (e) => {
      e.stopPropagation();
      const abierto = !menu.hidden;
      cerrarMenus();
      if (!abierto) { menu.hidden = false; mb.setAttribute('aria-expanded', 'true'); }
    });
    li.append(abrir, mb, menu);
    return li;
  }

  function cerrarMenus() {
    lista.querySelectorAll('.lienzo-menu').forEach(m => { m.hidden = true; });
    lista.querySelectorAll('.lienzo-menu-btn').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  document.addEventListener('click', cerrarMenus);

  // ---------- Diálogo nuevo ----------
  const dNuevo = $('dlgNuevo');
  const selTam = $('nvTamano');
  const personal = $('nvPersonal');
  selTam.replaceChildren(...TAMANOS.map(t => {
    const o = el('option', null, t.ancho ? `${t.nombre} · ${t.ancho}×${t.alto}` : t.nombre);
    o.value = t.id;
    return o;
  }));
  selTam.addEventListener('change', () => { personal.hidden = selTam.value !== 'custom'; });

  function abrirNuevo() {
    $('nvNombre').value = '';
    selTam.value = 'cuadrado';
    personal.hidden = true;
    $('nvAncho').value = 2048;
    $('nvAlto').value = 2048;
    $('nvFondo').value = '#ffffff';
    dNuevo.showModal();
    $('nvNombre').focus();
  }
  $('estNuevo').addEventListener('click', abrirNuevo);
  $('estNuevoVacio').addEventListener('click', abrirNuevo);
  $('nvCancelar').addEventListener('click', () => dNuevo.close());
  $('nvForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = TAMANOS.find(x => x.id === selTam.value) || TAMANOS[0];
    const ancho = t.ancho || Number($('nvAncho').value);
    const alto = t.alto || Number($('nvAlto').value);
    try {
      await crear({ nombre: $('nvNombre').value, ancho, alto, fondo: $('nvFondo').value });
      dNuevo.close();
      await refrescar();
    } catch (err) { aviso('No se pudo crear el lienzo'); }
  });

  // ---------- Renombrar ----------
  const dRen = $('dlgRenombrar');
  function abrirRenombrar(l) {
    idAccion = l.id;
    $('rnNombre').value = l.nombre;
    dRen.showModal();
    $('rnNombre').select();
  }
  $('rnCancelar').addEventListener('click', () => dRen.close());
  $('rnForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await renombrar(idAccion, $('rnNombre').value); dRen.close(); await refrescar(); }
    catch (err) { aviso('No se pudo renombrar'); }
  });

  // ---------- Eliminar ----------
  const dEli = $('dlgEliminar');
  function abrirEliminar(l) {
    idAccion = l.id;
    $('elNombre').textContent = l.nombre;
    dEli.showModal();
  }
  $('elCancelar').addEventListener('click', () => dEli.close());
  $('elConfirmar').addEventListener('click', async () => {
    try { await eliminar(idAccion); dEli.close(); await refrescar(); }
    catch (err) { aviso('No se pudo eliminar'); }
  });

  // ---------- Búsqueda y orden ----------
  $('estBuscar').addEventListener('input', (e) => { filtro = e.target.value; pintar(); });
  $('estOrden').addEventListener('change', (e) => { orden = e.target.value; pintar(); });

  return { refrescar };
}
