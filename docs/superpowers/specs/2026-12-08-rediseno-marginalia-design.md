# Rediseño de Marginalia: el escritorio — diseño

Fecha: 2026-12-08 · Estado: borrador para aprobación

## 1. Intención

Marginalia pasó por muchas versiones y hoy cada pantalla tiene su propio estilo: estantería de madera, cartel
amarillo sobre corcho, estanque oscuro con nenúfares, paneles planos tipo panel de control, chips de colores. Se ve
como un popurrí. El objetivo es **un estilo fijo y muy bonito**, formal, entre artístico y simple: pergamino, cuero,
madera, hojas arrancadas, texturas de papel.

Además, la novela deja de ser un menú de pestañas y pasa a ser **un lugar**: un escritorio. Desde él se entra a
escribir, a revisar con Clara o a la pizarra, con movimientos de cámara cortos que hacen la navegación más inmersiva.

## 2. Metas, no-metas y anti-metas

**Metas**
- Un solo lenguaje visual en toda la app (paleta de pergamino, pocas fuentes, texturas y componentes comunes).
- Escena del escritorio al abrir un libro: libro de cuero en 3D, tres tarjetas (Escribir, Revisar, Pizarra), escritorio
  de madera y una pizarra de corcho detrás.
- Transiciones de «cámara» en CSS 3D al entrar a cada sección.
- Zona de escritura completamente despejada: sin movimiento y casi sin detalles.
- Biblioteca con más profundidad y un solo «Nueva novela».

**No-metas (proyectos aparte, después)**
- Rediseño visual del chat con Lira (Compañero). En este proyecto solo se le aplica la paleta base y se cambia su
  forma de entrada (desde el escritorio). La dirección del chat («diálogo de novela» u otra) se decide en su propio
  proyecto.
- Personalidad de Lira y Clara (prompts en `COMP.*.prompt`).
- Pendientes de la Pizarra listados en CLAUDE.md (skins de líneas, nodo culpable, etc.), salvo lo que toque el estilo.
- Lanzador (galaxia) y Sinopia: no se tocan.

**Anti-metas (sería un fracaso aunque funcione)**
- Que escribir tenga cualquier cosa que se mueva o distraiga.
- Que las transiciones cansen: si entrar a escribir por décima vez en el día se siente lento, está mal.
- Que el teléfono vaya a tirones o que el texto del editor se vea borroso.
- Perder funciones existentes (atajos, imágenes en el texto, fondos de hoja, buscador, PDF, respaldo).
- Romper alguna medida de `MARGINALIA-NO-TOCAR.txt`.

## 3. Restricciones

- HTML, CSS y JS planos, sin build ni npm. Sin librerías nuevas. Fuentes solo de Google Fonts.
- Todo lo de `MARGINALIA-NO-TOCAR.txt` (escape con `esc()`, `textContent` para datos del usuario, sin handlers inline,
  sin `eval`, listas blancas). Clases que salen de datos y deben conservar su nombre: `bt-*`, `sk-*`, `zd-*`, `al-*`,
  más `.pop` (menús flotantes) y `.enter` (animaciones del Compañero). `BOARD_CARD_W/H`, `BOARD_NOTE_SIZE` y
  `BOARD_MARK_GAP` deben seguir coincidiendo con el CSS de `.bnode`, `.bc` y `.bt-cinta`.
- Decoraciones en CSS y SVG en línea, constantes, sin datos del usuario. No embeber imágenes nuevas en base64 en
  `index.html`. Si alguna ilustración hiciera falta de verdad, va como archivo en `assets/` (WebP optimizado).
- Todo texto nuevo de interfaz en español e inglés (`tr()` / `applyLang`).
- Mobile-first. Probar en 412 px y 1280 px; lo que dependa del teléfono real queda marcado como pendiente.
- Respetar `prefers-reduced-motion` (cámara y libro pasan a fundidos).
- Un cambio lógico por commit, sin commit ni push sin que el usuario lo pida.

## 4. Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
|---|---|---|---|
| **A. 2.5D con CSS 3D** (elegido) | Capas dibujadas con CSS/SVG en un «mundo» con perspectiva; la cámara es una transformación del mundo; el libro se abre con `rotateY` real | Liviano en Android, botones reales y accesibles, reutiliza lo que ya existe (libro en la mano, Almanaque, corcho) | No es fotorrealista: ilustrado con textura |
| B. 3D real con Three.js | Escena WebGL con cámara, luces y modelos | Profundidad y luz reales | Modelar y texturizar todo, más pesado en el teléfono, la Pizarra y los menús HTML tendrían que convivir encima del 3D |

El usuario eligió **A**. Además aprobó sacar el CSS a `marginalia/estilos.css`.

## 5. Diseño

### 5.1 Sistema visual base

- **Paleta pergamino**, cerrada, en variables de `:root`:
  - papel (varios tonos de pergamino), tinta sepia oscura, cuero (burdeos o marrón), madera, latón u oro viejo y un
    rojo de corrección (el lápiz de Clara).
  - El verde actual deja de ser el color principal. Puede quedar como acento discreto de Lira o de la rana.
  - Estados (éxito, aviso, peligro) dentro de la misma gama, menos saturados.
  - Ningún color escrito a mano fuera de las variables, salvo dentro de ilustraciones SVG constantes.
- **Tema oscuro**: «el escritorio de noche», con la misma paleta bajo luz de lámpara (papel más tenue, madera oscura y
  sombras cálidas), no un azul frío.
- **Fuentes de interfaz**: EB Garamond para títulos y rótulos (con versalitas donde quede formal), Literata para el
  texto, y Manrope solo para cifras pequeñas y controles densos.
  - Las opciones de letra del manuscrito (`fontPick`: Literata, Lora, Garamond, Manrope, Mono) se mantienen porque son
    elección del autor.
  - Archivo se queda solo en el cartel de la Pizarra.
- **Texturas** en CSS y SVG: grano de papel, fibras, bordes rasgados (máscaras o `clip-path` irregulares), manchas de
  tinta muy suaves, cuero y vetas de madera. Como fondos estáticos, nunca con `filter:` animado.
- **Componentes comunes**: botón, botón principal, campo, selector, tarjeta, hoja (papel con borde rasgado), etiqueta y
  modal. Mismos radios, sombras y ritmo de espacios en toda la app.
- **Muestra para aprobar**: antes de aplicar el sistema en todas partes, se arma con él una pantalla real (el
  escritorio, aunque sea sin animaciones) y se le muestra al usuario en 412 y 1280 px.

### 5.2 Biblioteca (inicio)

- Se mantiene la estantería, con más profundidad:
  - un cuarto detrás: pared con textura y luz cálida de lámpara;
  - sombras de los estantes y de los libros;
  - el título «Tu biblioteca» como placa o rótulo.
- **Un solo «Nueva novela»**: el libro en blanco dentro de la estantería. Se quita el botón verde de la cabecera.
- Búsqueda y orden más discretos, con el estilo de la placa o del papel.
- Práctica y Almanaque siguen en el estante de abajo. La nota «Estanque de escritura» y la tarjeta de Clara se
  re-estilizan con el sistema.
- Tocar un libro sigue mostrando el «libro en la mano» (portada, renombrar, PDF, eliminar). «Seguir escribiendo» ya no
  abre la pestaña Escribir, sino **el escritorio**.

### 5.3 El escritorio (escena nueva de cada novela)

```
 ┌──────────────── pared ─────────────────┐
 │   [ corcho de la pizarra, colgado ]     │
 ├──────────── escritorio de madera ──────┤
 │  ┌─────────┐      ┌ ESCRIBIR ────────┐  │   ← collage de recortes de periódico
 │  │  libro  │      └──────────────────┘  │
 │  │ de cuero│      ┌ Revisar   (gafas)┐  │   ← gafas de Clara al lado
 │  │  (3D)   │      └──────────────────┘  │
 │  └─────────┘      ┌ Pizarra  (chinche)┐  │   ← trozo de corcho con hilo rojo
 │     [Lira]        └──────────────────┘  │
 └─────────────────────────────────────────┘
```

- **Libro**: cuero con título y autor grabados, en 3D, que reutiliza la construcción de `.hb` / Almanaque. Tocar el
  libro (no la tarjeta) lo abre en sus primeras páginas: **Historia** (reglas del mundo, personajes, resúmenes por
  capítulo).
- **Tres tarjetas**:
  - **Escribir**: hojas en collage, como recortes de periódico detrás de la palabra.
  - **Revisar**: las gafas de Clara al lado.
  - **Pizarra**: trozo de corcho con chincheta e hilo rojo.
- **Lira** aparece en el escritorio, asomada o con una carta. Al tocarla se abre la conversación (Compañero). Si hay
  notas nuevas, la carta lo indica (reemplaza la insignia `#dockNotes`).
- **Ajustes**: ícono pequeño en la barra superior, también disponible desde la biblioteca, porque son ajustes
  globales y no de cada libro.
- **La barra inferior (`#dock`) desaparece**: el escritorio es el menú. El aviso de `#dockHistDot` pasa al libro, como
  una marca en el cuero.
- **Teléfono (412 px)**: en vertical, el corcho asoma arriba como franja, el libro queda en el centro (más chico) y
  las tarjetas van abajo, a lo ancho. Todo cabe sin desplazar la página.
- **Barra superior**: «← Biblioteca», título de la novela, estado de guardado, idioma, guía, tema y ajustes.

### 5.4 Cámara y transiciones

- **Regla técnica clave**: las secciones reales (editor, Revisar, Pizarra, etc.) **no viven dentro del mundo
  transformado**.
  - La cámara es una capa de escena que se anima (acercamiento o paneo hacia el objeto) y termina en un fundido a la
    sección real, que queda sin `transform` en ningún ancestro.
  - Así se evitan el texto borroso del editor, los problemas del cursor en Android y los `position:fixed` rotos
    (modales, toasts, barras).
- **Tiempos**: entrar 450–650 ms, volver más rápido. Se puede tocar o pulsar Esc para saltar la animación en curso.
  Con movimiento reducido es un fundido de unos 150 ms.
- **Escribir**: el libro se acerca, la tapa gira y se abre, y el fundido deja la página de escritura en pantalla.
- **Revisar**: la cámara se desliza hacia un lado del escritorio, al de Clara (ver 5.6).
- **Pizarra**: la cámara sube hacia el corcho de la pared y aparece el menú de hojas (`#boardHoja`) tal como hoy. Al
  arrancar una pestaña, la cámara se desplaza en paralelo sobre el mismo corcho hacia el lado del tablero de nodos.
  Ese paneo reemplaza la entrada actual `bw-in`.
- **Volver**: «←» o Esc retroceden un nivel (sección → escritorio → biblioteca) con la animación inversa.
- **Botón Atrás de Android**: cada escena entra al historial con `history.pushState`, así el gesto de volver retrocede
  un nivel en vez de cerrar la app. *(Mi propuesta: hoy la app no usa el historial.)*

### 5.5 Escribir

- Solo la página y el texto, sin nada alrededor que se mueva. Los fondos de hoja que eligió el autor se siguen
  aplicando.
- **Capítulos**: una cinta marcapáginas en el borde que despliega el índice (añadir, filtrar, seleccionar, PDF,
  borrar). Reemplaza la barra lateral y el cajón.
- **Visible siempre**, discreto: contador de palabras, botón «Revisar» (lleva al escritorio de Clara) y pantalla
  completa.
- **Bajo demanda**: buscador (Ctrl+F), negrita, cursiva y raya (`#wfBar` actual) e **insertar imagen**, para quien
  quiera ponerlas.
- **Se mueve a Revisar**: Escribir/Revisar/Leer (`#modeSeg`), tipografía, alineación, fondo de hoja, galería y
  «Consultar al compañero». Ya hoy viven casi todos en «Personalizar», dentro de Revisar.
- Se conservan los atajos actuales.

### 5.6 Revisar: el escritorio de Clara

- Decoración permitida (aquí no hace falta tanta concentración): lámpara de trabajo, lápiz rojo, sus gafas y Clara al
  costado (su panel actual, re-estilizado).
- El capítulo se ve como **prueba de imprenta**: papel con márgenes anchos, marcas de corrección en rojo y en el
  margen, con los colores de las reglas en la paleta del sistema en vez del arcoíris actual.
- Aquí viven **Leer**, **Personalizar** (tipografía, alineación, fondo de hoja, galería), **PDF** y la ventana de
  repeticiones.
- Internamente sigue siendo `setMode('review' | 'read')`. Lo que cambia es la escena y la presentación.

### 5.7 Pizarra

- El menú de hojas (cartel amarillo con pestañas) **se conserva** como está, salvo ajustes de paleta del corcho para
  que combine con el escritorio.
- El tablero de nodos se re-estiliza con el sistema (tarjetas, barras de herramientas y menús) sin cambiar tamaños
  fijos ni nombres de clase de datos.
- La pantalla completa (`board-full`) sigue igual.

### 5.8 Resto de pantallas (solo estilo, misma función)

- Re-estilizar con el sistema: Historia (como páginas del libro), Ajustes, Práctica, Almanaque, modales, toasts, tour
  de Lira, bienvenida y animación de inicio.
- Compañero: hoy la conversación usa burbujas tipo chat y el estanque de nenúfares. En este proyecto solo recibe la
  paleta y se entra desde Lira en el escritorio. Su rediseño de fondo es el proyecto siguiente.

### 5.9 Arquitectura

- `marginalia/estilos.css`: todo el CSS sale del `<style>` de `index.html` y se enlaza con `<link>`. Va como primer
  paso, sin ningún cambio visual.
- Navegación:
  - Se mantiene `setTab(t)` como API, porque hay llamadas desde otras partes.
  - Se agrega la escena `escritorio` (sección `#tab-desk` o vista propia) y una función de transición que hace la
    animación de cámara y después llama a `setTab` o `setMode`.
  - `showLibrary` / `openNovel` llevan al escritorio en vez de a Escribir.
- Los textos del tour (`TOUR_STEPS`) y de `applyLang` que nombran el dock o las pestañas se actualizan.

### 5.10 Detalles resueltos tras la revisión

- **Ajustes**:
  - Siguen siendo una sección completa (`#tab-settings`). Se abren desde el ícono de la barra superior con un fundido,
    sin cámara.
  - «←» vuelve a donde estabas (escritorio o biblioteca). Desde la biblioteca funcionan sin novela abierta.
  - Entran al historial como un nivel más.
- **Escribir ↔ Revisar**:
  - Las dos escenas están en el mismo escritorio, así que el paso es **directo**: un paneo lateral corto, sin volver al
    escritorio.
  - En Revisar hay un botón «Escribir» que hace el paneo inverso.
  - Leer es un interruptor dentro de Revisar, sin cámara.
  - La navegación queda en tres niveles (biblioteca → escritorio → sección), más ese atajo lateral entre Escribir y
    Revisar.
- **Herramientas bajo demanda en Escribir**:
  - Un solo botón pequeño con forma de pluma, en una esquina y sin animación, abre una bandeja con negrita, cursiva,
    raya, separador, insertar imagen y buscar.
  - En PC siguen además los atajos (Ctrl+B, Ctrl+I, Ctrl+F, Ctrl+S).
  - La bandeja se cierra sola al seguir escribiendo.
- **Capítulos**:
  - La cinta marcapáginas lleva todas las acciones actuales (añadir, filtrar, seleccionar, PDF, borrar, reordenar,
    renombrar).
  - En 412 px se abre como hoja desde el borde, a lo ancho.
  - No hay atajos de capítulos hoy, así que no se pierde ninguno. No se quita ningún atajo existente.
- **Muestra de la fase 1**: el escritorio, más una página de Escribir con texto largo, un modal y un trozo del
  formulario de Ajustes, en claro y oscuro, a 412 y 1280 px.
- **Rendimiento**:
  - Referencia: un Android de gama media.
  - La cámara solo anima `transform` y `opacity`.
  - Como mucho unas 6 capas con textura en la escena, con texturas estáticas (sin `filter` ni `clip-path` animados) y
    `will-change` solo durante la transición.
  - Si el primer movimiento va lento (medido con `requestAnimationFrame`, como hace el lanzador), los siguientes pasan
    a fundido.
  - La fluidez en el teléfono real queda como pendiente de prueba.
- **Pruebas de seguridad**: `marginalia-security-regressions.js` no está en el repo, lo corre el usuario. Lee
  funciones JS por texto (`validateBackup`, `idbReplace`), que no se tocan. Aun así, se le pide al usuario que lo
  corra después de la fase 0.
- **Tipografía de la Pizarra**: los nodos y barras pasan a las fuentes del sistema (Literata y Manrope reducida) con
  los **mismos tamaños fijos** de tarjeta. Si un texto ya no cabe, se recorta con elipsis, sin cambiar
  `BOARD_CARD_W/H`. El cartel del menú de hojas conserva Archivo.

## 6. Fases (cada una es entregable y se prueba en 412 y 1280 px)

0. Extraer el CSS a `estilos.css` (cero cambios visuales).
1. Sistema visual base (variables, fuentes, texturas y componentes) y **muestra para aprobar**.
2. Escena del escritorio y navegación. Se quita el dock y se agregan Ajustes en la barra superior y Lira en el
   escritorio.
3. Escribir despejado (cinta de capítulos, botón Revisar, herramientas bajo demanda).
4. Revisar en el escritorio de Clara (prueba de imprenta, Leer, Personalizar).
5. Pizarra: cámara al corcho y paneo al rasgar.
6. Biblioteca (cuarto con profundidad, un solo «Nueva novela»).
7. Resto de pantallas con el sistema (Historia, Ajustes, Práctica, Almanaque, modales, tour, inicio, Compañero solo
   en paleta).

## 7. Decisiones del usuario

- Mantener la esencia: Lira, Clara, la rana, la estantería y el menú de la Pizarra.
- Estilo formal entre artístico y simple, con pergamino, cuero, madera, hojas arrancadas y textura.
- Zona de escritura sin movimiento ni detalles.
- Escritorio con libro 3D de cuero y tres tarjetas (Escribir con collage, Revisar con gafas, Pizarra).
- «Configuración» se reemplaza por «Pizarra».
- Cámara que se mueve a Revisar y a la Pizarra, y paneo lateral al arrancar una hoja.
- Las opciones de modificar van en Revisar. En Escribir, solo poder poner imágenes.
- Un solo «Nueva novela» y una biblioteca menos plana.
- CSS 3D (enfoque A) y CSS en archivo aparte.

## 8. Decisiones mías (para revisar)

- Revisar como el escritorio de Clara (en vez del taller de Lira), con estética de prueba de imprenta.
- Historia como las primeras páginas del libro; Lira en el escritorio para abrir el Compañero; Ajustes como ícono en
  la barra superior; se quita el dock.
- Tema oscuro como «escritorio de noche».
- Fuentes de interfaz: EB Garamond, Literata y Manrope reducida.
- Capítulos en una cinta marcapáginas.
- Atrás de Android con el historial del navegador.
- Las secciones reales fuera del mundo transformado (la cámara es una capa que termina en un fundido).
- Todo lo de 5.10: Ajustes con fundido, paso directo Escribir ↔ Revisar, botón pluma para las herramientas, cinta de
  capítulos con todas las acciones, alcance de la muestra, presupuesto de rendimiento y fuentes de la Pizarra.

## 9. Lo que queda al constructor

- Forma y detalle exactos de las ilustraciones CSS y SVG, siempre dentro del sistema y validados en la muestra de la
  fase 1.
- Curvas y duraciones dentro de los rangos dados.
- Organización interna de `estilos.css` (por secciones, en el orden actual).
