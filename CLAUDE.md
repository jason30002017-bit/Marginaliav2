# CLAUDE.md — Marginalia

## Qué es

Marginalia es una app web de escritura y arte para artistas, publicada en GitHub Pages. Es un hobby personal, sin usuarios ni backend. Todo corre en el navegador.

Visión: un entorno completo para artistas. Áreas actuales y previstas:

- **Escritura** (base): editor de libros, con alineación de párrafos, portadas y exportación.
- **Pizarra**: nodos de personajes, relaciones, escenarios y cronología. Tipos fijos: Novela, Capítulos y Cronología.
- **Práctica**: ejercicios de escritura de un capítulo con tema aleatorio y registro de fallos (en diseño).
- **Dibujo — Sinopia** (`sinopia/`): app hermana, de día y colorida, con el Director Cookie (águila pintor) como mascota y Teo (hermano de Lira) en camino. Hoy: intro, menú, estudio de lienzos y ajustes; el pintado llega después. Incluirá «dibujar portada» para los libros.
- **Editor tipo Canva**: imágenes, texto y capas. Eliminación de fondos (en diseño).
- **Guías**: tutorial de la pizarra y guías de escritura (para más adelante).

Todas las áreas deben poder complementarse entre sí.

## Reglas de seguridad (obligatorio)

Antes de cambiar código, leer `MARGINALIA-NO-TOCAR.txt` en la raíz del repo. Ahí están las medidas que deben permanecer (escape de contenido con `esc()`, lista blanca de `role`, validación de respaldos, clave de API, PDF.js fijado, etc.) y los hallazgos abiertos.

- Si una tarea pide cambiar algo de esa lista: **detenerse, explicar el conflicto y esperar confirmación.** No hacerlo en silencio.
- Los hallazgos abiertos de la sección 3 del archivo no están resueltos. Corregirlos solo si el usuario lo pide.
- Al terminar un cambio, revisar la lista de verificación de la sección 5.

## Restricciones técnicas

- **Ecosistema por carpetas, sin build:** Marginalia pasa a ser un ecosistema de apps en el mismo repo (mismo origen, así comparten IndexedDB). Hoy: la raíz es el lanzador (`index.html` + `galaxia.js`, galaxia 3D que abre las apps), `marginalia/` (escritura), `sinopia/` (dibujo), `assets/` y `comun/` (compartidos). Más adelante llega el editor de imágenes. Ojo: `marginalia/index.html` (unos 4,6 MB) es el archivo grande. No hay build, ni bundler, ni npm en tiempo de ejecución: HTML y JS planos.
- **Librerías:** solo copiadas al repo en `comun/vendor/<nombre>-<versión>/`, con versión fijada y licencia. Nunca desde CDN. Hoy: Three.js 0.187.0 (usado por el lanzador).
- **Probar con servidor local**, no con `file://`: los módulos ES y el import map no cargan desde el disco. `.claude/launch.json` tiene «ecosistema» (8767, sirve la raíz del repo: `/`, `/marginalia/`, `/sinopia/`).
- **Imágenes de Sinopia:** los originales grandes quedan en `assets/`; la web usa copias WebP optimizadas en `sinopia/assets/`.
- **Sin claves de API en el código público.** Cualquier función con modelo externo debe usar una clave que el usuario ingresa y que queda solo en su navegador, o un proxy.
- **Almacenamiento local con IndexedDB.** No hay sincronización entre dispositivos. Exportar e importar proyectos es la vía prevista.
- **Personalización por datos** (pinceles, fuentes, paletas, plantillas), no por plugins JS de terceros.
- **Imágenes:** la idea es moverlas a `assets/` en vez de embeberlas en base64. El archivo pesa unos 4,6 MB, así que evitar agregar más contenido embebido.

## Idioma y estilo

- La interfaz, los textos, los comentarios de código y los mensajes de commit van en **español**.
- Nombres de variables y funciones en inglés o español, pero consistentes con el código existente.
- Mobile-first: la escritura debe quedar **casi totalmente despejada**. Las demás secciones pueden tener colores, decoraciones y animaciones sutiles.
- Atajos de teclado en la versión web: se usan y se valoran; no quitarlos sin preguntar.
- Degradados y animaciones sutiles están bien; evitar animaciones que distraigan mientras se escribe.

## Pruebas obligatorias

Cada cambio de interfaz se prueba en dos anchos antes de darlo por terminado:

- **412 px** (teléfono Android)
- **1280 px** (PC)

Revisar especialmente: plantillas, grupos, conexiones de la pizarra, barras de herramientas y la barra inferior. Si se puede, adjuntar capturas.

El usuario prueba en su teléfono real. Lo que se ve bien en el navegador simulado no siempre se ve igual en el móvil: ante la duda, dejarlo indicado como pendiente de prueba en el móvil.

## Cómo trabajar

- **Planear antes de tocar código** en cambios que afecten a más de una parte de la app (usar modo plan).
- **Un cambio lógico por commit.** Mensajes en español, cortos y claros.
- **No hacer commit ni push sin pedirlo.** El usuario revisa antes de que llegue a GitHub Pages.
- **No refactorizar** partes que no estén en la tarea, salvo que se pida.
- **Leer por rangos:** el archivo es grande. Usar búsqueda (`grep`) y leer solo las líneas necesarias.

## Pendientes conocidos

Pendientes de la pizarra (en curso):

- Barra de herramientas de escritura minimizada, con botón pequeño para desplegarla.
- Barra inferior: horizontal, abajo (hecho); se oculta en pantalla completa.
- «Ayuda» pasa a «Biblioteca», al inicio.
- Tipo de línea vacío (guion), para no tener que elegir «otro».
- Skins de líneas (rosada, morada, pentagramas, etc.). Línea simple con color como opción minimalista.
- Línea del secuestrador: gris, diseño por definir.
- Nodo «culpable»: gris sin etiqueta; adopta el diseño de asesino con «muerto» o de secuestrador con «desaparecido».
- Escenarios con decoraciones: hojas (bosque), nieve o hielo, cintas policiales.
- Bug: al agregar un personaje, la vista baja sola. No mover la vista al crear un nodo; si queda fuera de pantalla, mostrar un botón «ir al último».
- Reacomodar nodos antiguos («Mitad y mitad» y escenarios como zonas grandes).
- Prueba en teléfono real (Android) y PC.

Pendientes de la app (más adelante):

- Rediseño de la hoja de Pizarras: el rasgado de la hoja sigue hacia abajo.
- Error 404 de `sw.js`: el archivo no existe en el repo.
- Efectos de sonido e imágenes decorativas en `assets/` (solo discutido).

## Equipo de agentes

### Rol del agente principal

Eres el arquitecto y coordinador del proyecto. Tu modelo principal es Opus.

### Delegación de tareas

- Para escribir, modificar o implementar código, utiliza preferentemente el subagente `programador` (Sonnet).
- No implementes directamente tareas de programación que pueda realizar el subagente.
- Antes de delegar, analiza el problema y proporciona instrucciones claras.
- Para tareas pequeñas, permite que Sonnet implemente y compruebe sus propios cambios.
- Para tareas complejas, revisa personalmente la arquitectura y los cambios realizados.
- Si encuentras errores, devuelve instrucciones concretas al subagente para corregirlos.

### Responsabilidades de Opus

- Comprender las necesidades del usuario.
- Tomar decisiones arquitectónicas.
- Planificar las implementaciones.
- Coordinar los subagentes.
- Revisar los resultados.
- Evitar delegaciones innecesarias.

## Contexto de la sesión

Las notas de decisiones del proyecto viven fuera del repo. Antes de trabajar en un área, revisar esas notas para respetar lo ya decidido. Si una decisión aquí contradice lo que pide el usuario en el momento, preguntar antes de cambiar.
