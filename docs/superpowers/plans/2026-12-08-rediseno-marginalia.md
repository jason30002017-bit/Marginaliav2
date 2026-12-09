# Rediseño de Marginalia — plan de implementación

> **Para quien ejecute:** el usuario pidió que el trabajo visual lo haga Opus directamente (sin el subagente
> `programador`). Ejecutar con superpowers:executing-plans. Los pasos usan casillas (`- [ ]`).

**Objetivo:** un estilo único de pergamino, cuero y madera, y la novela como escritorio con transiciones de cámara en
CSS 3D.

**Arquitectura:** el CSS sale a `marginalia/estilos.css`. La paleta nueva se define con tokens semánticos y los nombres
viejos (`--verdin`, `--surface`…) pasan a ser alias, así toda la app cambia de piel de una vez. Después se migra
pantalla por pantalla. La escena del escritorio es una sección nueva (`#tab-desk`). La cámara es una capa
(`#camara`) que se anima y termina en un fundido hacia la sección real, que nunca queda transformada.

**Tecnología:** HTML, CSS y JS planos, sin build. Google Fonts. CSS 3D (`perspective`, `transform`) y WAAPI
(`el.animate`) con respaldo.

**Diseño:** `docs/superpowers/specs/2026-12-08-rediseno-marginalia-design.md`

## Restricciones globales

- Sin librerías nuevas ni CDN. Fuentes solo de Google Fonts.
- `MARGINALIA-NO-TOCAR.txt`: `esc()` en todo `innerHTML` con datos, nada de handlers inline, sin `eval`.
- Conservar las clases `bt-*`, `sk-*`, `zd-*`, `al-*`, `.pop` y `.enter`.
- `.bnode` 284×120, `.bc` 310 px y `.bt-cinta` 168×168, iguales a las constantes JS.
- Ilustraciones solo en CSS o SVG constante. Nada de base64 nuevo en `index.html`.
- Todo texto nuevo con `tr('es','en')`.
- Con `prefers-reduced-motion`, las transiciones de cámara pasan a un fundido de unos 150 ms.
- Pruebas en 412 px y 1280 px, en tema claro y oscuro, sin errores de consola.
- Sin commit ni push salvo que el usuario lo pida.

## Foco de revisión

1. **Editor tras la cámara:** después de entrar a Escribir, ningún ancestro de `#editor` tiene `transform` (el texto
   se ve nítido y el cursor funciona en Android).
2. **Modales y toasts:** se abren bien durante y después de una transición (no quedan dentro de un ancestro
   transformado).
3. **Tema oscuro:** cada pantalla re-estilizada se ve legible en oscuro (contraste del texto sobre el papel).
4. **412 px:** el escritorio cabe sin desplazar la página y sin desborde horizontal.
5. **Idioma EN:** al cambiar el idioma, los rótulos nuevos del escritorio cambian.

Cada punto se verifica en el paso de pruebas de la tarea que lo introduce.

---

### Tarea 0: extraer el CSS

**Archivos:** crear `marginalia/estilos.css`; modificar `marginalia/index.html:21-1479`.

- [ ] Mover el contenido entre `<style>` y `</style>` (líneas 22–1478) a `estilos.css`, sin tocarlo, y reemplazar el
  bloque por `<link rel="stylesheet" href="estilos.css">`.
- [ ] Comprobar con node que el texto de `estilos.css` es idéntico al bloque original.
- [ ] Abrir `http://localhost:8767/marginalia/` a 1280 y 412 px. Debe verse igual que antes y sin errores de consola.

### Tarea 1: sistema visual base

**Archivos:** `marginalia/estilos.css` (tokens, base y componentes) y `marginalia/index.html` (enlace de fuentes).

**Produce:** estos tokens y clases, que las tareas siguientes usan:
- Tokens: `--papel`, `--papel-2`, `--papel-3`, `--tinta`, `--tinta-2`, `--tinta-3`, `--filete`, `--cuero`,
  `--cuero-2`, `--madera`, `--madera-2`, `--laton`, `--lacre`, `--musgo`, `--sombra-1`, `--sombra-2`, `--tex-grano`,
  `--tex-fibra`, `--tex-madera`, `--tex-cuero`, `--f-titulo`, `--f-texto` y `--f-ui`.
- Clases: `.hoja-rasgada`.

- [ ] Fuentes: cambiar el enlace de Google Fonts (agregar versalitas a EB Garamond, mantener Literata, Manrope y las
  del manuscrito).
- [ ] Definir los tokens nuevos en `:root`, en `[data-theme="dark"]` («escritorio de noche») y como alias de los
  viejos (`--verdin`, `--surface`, `--paper`, `--ink`, etc.).
- [ ] Texturas como SVG en `data:` dentro del CSS (grano, fibra, madera, cuero): estáticas, sin `filter` animado.
- [ ] Re-estilizar los componentes base: `.btn` y sus variantes, `.chip`, `.seg`, campos, `#topbar`, `.modal`,
  `.toast` y `.panel`.
- [ ] Probar en 412 y 1280 px, claro y oscuro: biblioteca, Escribir, un modal y Ajustes.

### Tarea 2: escritorio (muestra estática y luego navegación)

**Archivos:** `index.html` (sección `#tab-desk`, JS de navegación) y `estilos.css` (sección «escritorio»).

**Produce:**
- `setTab('desk')`.
- `deskGo(target)`, con `target` igual a `'write'`, `'review'`, `'board'`, `'history'` o `'companion'`.
- `deskBack()`.
- `body.at-desk`.

- [ ] Muestra estática: pared, corcho, escritorio, libro de cuero (construcción `.hb`), tres tarjetas y Lira.
  `openNovel` lleva al escritorio.
- [ ] **Mostrar la muestra al usuario y esperar su aprobación del aspecto.**
- [ ] Navegación: quitar `#dock`, poner Ajustes en `#topbar`, mover las insignias (notas a la carta de Lira, punto de
  Historia al libro), «←» de un nivel, Esc e historial (`pushState`/`popstate`).
- [ ] Cámara: `#camara` con `perspective`; acercarse al objeto pulsado (450–650 ms); fundido a la sección; limpiar
  los `transform`.
- [ ] Probar los puntos 1, 2, 4 y 5 del foco de revisión.

### Tarea 3: Escribir despejado

- [ ] Quitar `#sheetBar` y `#modeSeg` de Escribir. Botón «Revisar» y contador de palabras discretos.
- [ ] Botón pluma con una bandeja (negrita, cursiva, raya, &, imagen, buscar). Se cierra al escribir.
- [ ] Cinta marcapáginas con `#chSidebar` adentro. En 412 px se abre como hoja a lo ancho.
- [ ] Paneo directo Escribir ↔ Revisar.
- [ ] Probar el punto 1 del foco de revisión, Ctrl+B/I/F/S y que las imágenes se insertan.

### Tarea 4: Revisar en el escritorio de Clara

- [ ] Escena con lámpara, lápiz rojo y gafas. Papel de prueba de imprenta con márgenes anchos. Marcas con la paleta.
- [ ] Interruptor Leer, botones Personalizar y PDF, y botón «Escribir».

### Tarea 5: Pizarra

- [ ] Cámara que sube al corcho y menú de hojas. Al arrancar una hoja, paneo lateral (reemplaza `bw-in`).
- [ ] Tablero con la paleta: fuentes del sistema y tamaños fijos intactos.

### Tarea 6: Biblioteca

- [ ] Cuarto (pared, lámpara, sombras), placa del título. Quitar `#btnNewNovel` de la cabecera: el hueco de la
  estantería es el único «Nueva novela».

### Tarea 7: resto de pantallas

- [ ] Historia como páginas del libro. Ajustes, Práctica, Almanaque, tour, inicio y Compañero con la paleta.
- [ ] Actualizar `TOUR_STEPS` y `applyLang`.
- [ ] Repasar la lista de la sección 5 de `MARGINALIA-NO-TOCAR.txt` y pedir al usuario que corra
  `marginalia-security-regressions.js`.
