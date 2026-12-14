# Sinopia: bloquear transparencia, cerrar huecos y pinceles nuevos

Fecha: 2026-12-14. Diseño corto (tres cambios acotados del taller). Orden acordado: 1 → 2 → 3, un commit por cada uno.

## Para qué

El usuario pinta en Sinopia y le faltan tres cosas que usa en otras apps:
pintar solo dentro de lo ya pintado, que la varita y la cubeta no se cuelen por huecos mínimos de la línea,
y más pinceles: de punta cuadrada y mojados, para mezclar colores como con óleo.

## Fuera de alcance

- «Seleccionar sujeto» con IA (modelo de decenas de MB y su motor en el repo). Queda como proyecto aparte,
  quizá compartido con la eliminación de fondos del futuro editor.
- Mezcla de pigmentos real (azul + amarillo = verde). La mezcla es en RGB. Mixbox no sirve: su licencia es no comercial.
- Arrastre con vetas (enfoque B) y «mezclar con todas las capas»: pueden llegar después.
- Cambios en el estudio, la intro o Teo.

## Restricciones (MARGINALIA-NO-TOCAR, sección 12)

- DOM solo con createElement/textContent; íconos como `<symbol>` constantes en index.html.
- Todo dato nuevo que se guarda se valida al leer (limpiarCapa en datos.js, leerPref en taller.js).
- La física de los pinceles son constantes en PINCELES; el usuario solo ajusta tamaño, opacidad, dureza, suavizado y presión.
- Probar a 412 px y 1280 px; lo que dependa del rendimiento queda pendiente de prueba en el teléfono real.

## 1. Bloquear transparencia

- La capa gana una propiedad booleana `alfa` (transparencia bloqueada), aparte de `bloqueada`.
  Se guarda en «pixeles» y limpiarCapa la acepta solo si es `true` (si no, `false`). Cambiarla entra en deshacer, igual que `bloqueada`.
- En el panel de capas, un segundo botón junto al candado (ícono nuevo de tablero de ajedrez con candado), con aria-pressed.
- Efecto con `alfa` activo:
  - Pincel y cubeta componen con `source-atop`: solo cambia lo que ya tiene pintura, y el alfa de cada píxel no cambia.
  - Goma y Mover: no actúan y avisan «La transparencia de la capa está bloqueada». *(Decisión mía: es lo más predecible.)*
- Atajo `/`, como en Photoshop, si no está ocupado. *(Decisión mía.)*

## 2. Cerrar huecos (varita y cubeta)

- Ajuste nuevo «Cerrar huecos», de 0 a 10 px (por defecto 0 = como hoy), en las opciones de la varita y en las de la cubeta,
  guardado por herramienta en las preferencias del taller (leerPref lo acota).
- Algoritmo, dentro de `_inundar`:
  1. Marca como «muro» todo píxel que no se parece al color de origen.
  2. Engorda el muro r px (transformada de distancia en dos pasadas, O(n)).
  3. Rellena desde el punto tocado sin cruzar el muro engordado. Si el punto cae dentro del muro engordado,
     usa el relleno normal (sin cerrar huecos).
  4. Devuelve r px al resultado, solo sobre píxeles parecidos, para que el relleno llegue hasta la línea y las esquinas.
- Funciona igual con «todas las capas».

## 3. Pinceles nuevos

Formas de sello nuevas en `_sello`:

- `cuadrado`: el sello es cuadrado y respeta la dureza.
- `plano`: rectángulo de unos 1 : 0,3 que gira según la dirección del trazo (suavizada, para que no tiemble en trazos lentos).

Mezcla (enfoque A, acordado):

- Constantes nuevas de pincel: `mezcla` (0–1, cuánto toma de lo que hay debajo) y `carga` (0–1, cuánto conserva el color del pincel en cada pincelada).
- En cada pincelada se lee el color promedio bajo el sello en la capa activa, con el trazo en curso incluido.
  Para leerlo se reduce la zona a un lienzo diminuto: drawImage escalado y getImageData de pocos píxeles.
  El promedio se pondera por el alfa, así que en una zona vacía el pincel no se ensucia.
- El color del pincel se acerca a lo leído según `mezcla`; la carga se gasta a lo largo del trazo y el color vuelve al elegido en cada trazo nuevo.
- Como cada pincelada depende de lo que pintó la anterior, el pincel de mezcla pinta directo en el lienzo de trabajo
  (no en el búfer del trazo), recortado por selección, grano y transparencia bloqueada en cada pincelada.
  La opacidad se aplica por pincelada. Deshacer sigue siendo un solo paso por trazo.

Pinceles que se suman a PINCELES:

| id | Nombre | Forma | Mezcla |
|----|--------|-------|--------|
| cuadrado | Cuadrado | cuadrado | no |
| brocha | Brocha plana | plano | no |
| oleo | Óleo | redondo | sí |
| oleoPlano | Óleo plano | plano | sí |

Los valores exactos (tamaño, espaciado, mezcla, carga) los decide quien implemente, probando cómo se siente el pincel.

## Enfoques considerados (mezcla)

- **A. Mezcla por pincelada** (elegido): un color promedio por pincelada; rápido, también con pinceles grandes en el móvil. No arrastra vetas.
- **B. Arrastre con vetas**: copia y arrastra el parche de debajo; más rico, varias veces más caro por pincelada.
- **C. Simulación de pintura por píxel**: descartado; demasiado pesado para el navegador del teléfono.

## Queda a criterio de quien implemente

Los valores de los pinceles, el dibujo del ícono de transparencia bloqueada, el texto exacto de las etiquetas
y la forma interna del código, siempre dentro de motor.js (píxeles) y taller.js (interfaz).
