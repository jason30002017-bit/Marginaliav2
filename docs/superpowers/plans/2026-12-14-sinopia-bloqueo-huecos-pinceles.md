# Sinopia: bloquear transparencia, cerrar huecos y pinceles nuevos — plan

> **Para agentes:** SUB-SKILL REQUERIDA: superpowers:subagent-driven-development o superpowers:executing-plans, tarea por tarea. Los pasos usan casillas (`- [ ]`).

**Objetivo:** con este cambio Sinopia gana tres cosas: bloquear la transparencia de una capa, un ajuste «Cerrar huecos» en la varita y la cubeta, y cuatro pinceles nuevos (dos de ellos mezclan color como el óleo).

**Arquitectura:** los píxeles viven en `sinopia/js/motor.js` (clase `Documento`), la interfaz en `sinopia/js/taller.js` y la validación de lo guardado en `sinopia/js/datos.js`. Las tres piezas extienden puntos que ya existen: la composición del trazo (`_volcar`), la inundación (`_inundar`) y los sellos (`_sello` / `_dab`).

**Tecnología:** JS plano en módulos ES, Canvas 2D, sin build ni librerías nuevas.

**Spec:** `docs/superpowers/specs/2026-12-14-sinopia-bloqueo-huecos-pinceles-design.md`

## Restricciones globales

- DOM solo con createElement/textContent. Sin innerHTML con datos, sin eval y sin handlers inline (MARGINALIA-NO-TOCAR 12.3).
- Los íconos son `<symbol>` constantes en `sinopia/index.html`; taller.js solo usa `<use href="#i-...">`.
- Todo dato nuevo que se guarda se valida al leer: `limpiarCapa` en datos.js y `leerPref` en taller.js.
- La física de cada pincel son constantes en `PINCELES`; el usuario solo ajusta tamaño, opacidad, dureza, suavizado y presión.
- Respetar `html[data-movimiento="reducido"]` en cualquier animación nueva (no se prevé ninguna).
- Textos de interfaz y comentarios en español.
- **Sin commit ni push sin pedirlo** (CLAUDE.md). Cada tarea termina proponiendo su commit; solo se hace con el sí del usuario.
- Interfaz probada a 412 px y 1280 px.

## Cómo se prueba

No hay framework de pruebas. Se crea `sinopia/pruebas/motor.pruebas.js`, un módulo que exporta `async function correr()`. Arma documentos pequeños con `new Documento({ ancho, alto, fondo })` y devuelve `{ ok: number, fallos: string[] }`. Ninguna página lo enlaza.

Para ejecutarlo:

1. `preview_start` con `{ name: "ecosistema" }` y navegar a `http://localhost:8767/sinopia/`.
2. Correr con `javascript_tool`: `(await import('/sinopia/pruebas/motor.pruebas.js?' + Date.now())).correr()`.

Cada prueba es una función `p(nombre, fn)` que lanza un error si falla. Para leer píxeles: `capa.canvas.getContext('2d').getImageData(x, y, 1, 1).data`.

## Foco de revisión

1. **Transparencia bloqueada y deshacer:** activar y desactivar `alfa` se deshace como un paso, y la capa conserva el estado al cerrar y reabrir el lienzo.
2. **Pintar con bloqueo sobre una capa vacía:** no aparece nada y no se registra un paso de deshacer con píxeles iguales; como mucho un paso vacío, nunca un error.
3. **Cerrar huecos tocando sobre la línea misma o junto a ella:** cae al relleno normal, no a un relleno vacío ni a uno de todo el lienzo.
4. **Mezcla sobre zona vacía o semitransparente:** el pincel no se ensucia hacia el negro (el promedio va ponderado por alfa).
5. **Lienzo grande (4096²) con «Cerrar huecos» en 10:** la varita responde en menos de unos 1,5 s en la PC. Si no llega, queda anotado para probar en el teléfono.

---

### Tarea 1: Bloquear transparencia

**Archivos:**
- Crear: `sinopia/pruebas/motor.pruebas.js`
- Modificar: `sinopia/js/motor.js`, `sinopia/js/datos.js`, `sinopia/js/taller.js`, `sinopia/index.html` (nuevo `<symbol id="i-alfa">`), `sinopia/css/sinopia.css` (si el botón lo necesita), `MARGINALIA-NO-TOCAR.txt` (12.2: campo `alfa`)

**Interfaces:**
- Produce:
  - Propiedad de capa `alfa: boolean`, por defecto `false`. `doc.propiedad(id, 'alfa', bool)` la cambia y la registra en deshacer.
  - Nuevo código de resultado `'alfa'`, que devuelven `empezarTrazo` (solo con la goma) y `empezarMover`.
  - Las tareas 2 y 3 se apoyan en esta prueba: `esAlfa = this.capa.alfa === true`.

- [ ] **Paso 1: escribir las pruebas que fallan** en `motor.pruebas.js`:
  - `alfa: pincel solo tiñe lo pintado`. En una capa 20×20 se pinta un rect rojo opaco en (0,0,10,20). Con `alfa` activo se hace un trazo azul `duro` de tamaño 30 a lo ancho, de (0,10) a (19,10). Debe quedar: el píxel (5,10) azul con alfa 255, y el píxel (15,10) con alfa 0.
  - `alfa: goma devuelve 'alfa'`. `empezarTrazo(...)` con `herramienta: 'goma'` devuelve `'alfa'`.
  - `alfa: mover devuelve 'alfa'`. `empezarMover()` devuelve `'alfa'`.
  - `alfa: cubeta no crea pintura`. En la capa del primer caso con `alfa` activo, `rellenar(15, 10, '#00ff00')` deja (15,10) con alfa 0. `rellenar(5, 10, '#00ff00', { tolerancia: 255 })` deja (5,10) verde con alfa 255.
  - `alfa: deshacer`. Después de `propiedad(id, 'alfa', true)` y `deshacer()`, `capa.alfa === false`.
  - `alfa: se guarda`. `serializar()` incluye `alfa: true` (usar el nombre real del método de la línea ~970 de motor.js).
- [ ] **Paso 2: correrlas.** Lo esperado es que fallen las 6.
- [ ] **Paso 3: implementar en motor.js.**
  - `_crearCapa` agrega `alfa: false`.
  - `cargar` y el serializador copian `alfa`.
  - `propiedad` convierte `alfa` a booleano.
  - `empezarTrazo`: si la herramienta es `'goma'` y `c.alfa`, devuelve `'alfa'`.
  - `empezarMover`: si `c.alfa`, devuelve `'alfa'`.
  - `_volcar`: con un pincel y `capa.alfa`, usa `'source-atop'` en lugar de `'source-over'`.
  - `rellenar`: con `alfa`, salta los píxeles con `d[j+3] === 0` y mezcla solo el color: `d = d + (RGB − d) · A`, con el alfa sin cambios.
- [ ] **Paso 4: datos.js.** `limpiarCapa` agrega `alfa: c.alfa === true`.
- [ ] **Paso 5: taller.js e index.html.**
  - Agregar `<symbol id="i-alfa">`: un tablero de 2×2 con un candado pequeño, con el mismo trazo que `i-candado`.
  - En la fila de capa, antes del candado, va un botón `botonIc('i-alfa', c.alfa ? 'Desbloquear transparencia' : 'Bloquear transparencia')` con clase `tl-alfa`, `apagado` cuando no está activo y `aria-pressed`.
  - Atajo `/`: alterna `alfa` en la capa activa.
  - Avisos: el código `'alfa'` muestra «La transparencia de la capa está bloqueada». Se agrega al mapa de la línea ~587 y a los avisos de trazo (~1221) y de mover.
- [ ] **Paso 6: correr las pruebas.** Lo esperado es `fallos: []`.
- [ ] **Paso 7: probar a 412 px y 1280 px.** La fila de capa no se desborda con el botón nuevo; pintar con el bloqueo puesto funciona; al cerrar y reabrir el lienzo el bloqueo sigue. Tomar capturas.
- [ ] **Paso 8:** anotar `alfa` en `MARGINALIA-NO-TOCAR.txt` 12.2 y repasar la lista de la sección 5.
- [ ] **Paso 9:** proponer el commit «Sinopia: bloquear transparencia de la capa».

### Tarea 2: Cerrar huecos (varita y cubeta)

**Archivos:**
- Modificar: `sinopia/js/motor.js`, `sinopia/js/taller.js`, `sinopia/index.html`, `sinopia/pruebas/motor.pruebas.js`

**Interfaces:**
- Consume: nada de la tarea 1, salvo que `rellenar` ya respeta `alfa`.
- Produce:
  - `_inundar(x, y, tolerancia, todas, huecos = 0)`.
  - `rellenar(x, y, color, { tolerancia, todas, opacidad, huecos = 0 })`.
  - `seleccionar('varita', { x, y, tolerancia, todas, huecos })`.
  - Preferencias `pref.cubeta.huecos` y `pref.sel.huecos`: enteros de 0 a 10, por defecto 0.

- [ ] **Paso 1: escribir las pruebas que fallan.**
  - `huecos: sin cierre se cuela`. Lienzo 40×40 con fondo transparente en la capa. Se dibuja un anillo negro de 2 px (rect 5..34) con un hueco de 2 px en el lado derecho. `rellenar(20, 20, '#ff0000')` pinta el píxel (38,20).
  - `huecos: con 2 no se cuela`. Lo mismo con `huecos: 2`: (38,20) queda con alfa 0 y (20,20) queda rojo. La esquina interior (8,8) también queda roja, porque el resultado se devuelve hasta la línea.
  - `huecos: sobre la línea`. `rellenar(5, 20, '#ff0000', { huecos: 2 })` da el mismo resultado que con `huecos: 0`. Se comparan las cuentas de píxeles rojos.
  - `huecos: varita`. `seleccionar('varita', { x: 20, y: 20, tolerancia: 32, todas: false, huecos: 2 })` deja `doc.sel.mascara` con alfa 0 en (38,20) y mayor que 0 en (20,20).
- [ ] **Paso 2: correrlas.** Lo esperado es que fallen las de `huecos: 2` y la de la varita.
- [ ] **Paso 3: implementar en `_inundar`** el algoritmo del spec cuando `huecos > 0`:

```
muro[i] = !parecido(i)
dist   = transformada de distancia chaflán 3-4 a muro (dos pasadas, Uint16Array; d/3 ≈ px)
bloq[i] = dist[i] < huecos*3 + 1        // muro engordado
si bloq[semilla]: caer al relleno normal (sin huecos)
inundar por barrido como hoy, pero tratando bloq como no parecido → marca
devolver: segunda transformada de distancia hacia marca; añadir a marca los píxeles con parecido(i) y distMarca ≤ huecos*3+1
recalcular minX..maxY sobre la marca final
```

  - El caso `huecos = 0` debe quedar idéntico al código actual: es el mismo camino.
- [ ] **Paso 4: pasar `huecos`** de `rellenar` y `seleccionar('varita')` a `_inundar`.
- [ ] **Paso 5: taller.js.**
  - `PREF_DEF.cubeta.huecos = 0` y `PREF_DEF.sel.huecos = 0`. `leerPref` los acota con `limitar(Math.round(v), 0, 10)`.
  - Las llamadas de las líneas ~1298 y ~1329 pasan `huecos`.
  - En index.html van dos deslizadores, con el mismo patrón que la tolerancia: `opHuecos`/`opHuecosV` (`data-para="cubeta"`) y `opSelHuecos`/`opSelHuecosV` (`data-para="seleccion"`, visible solo con la varita, igual que `opSelTolCaja`). Etiqueta «Cerrar huecos», rango 0–10 y salida «N px».
- [ ] **Paso 6: correr todas las pruebas.** Lo esperado es `fallos: []`.
- [ ] **Paso 7: probar el rendimiento.** Medir con `performance.now()` en un lienzo de 4096×4096 con huecos en 10. Anotar el tiempo; si pasa de unos 1,5 s, decírselo al usuario y dejarlo para probar en el móvil.
- [ ] **Paso 8: probar a 412 px y 1280 px** que las opciones de la varita y la cubeta caben. Tomar capturas.
- [ ] **Paso 9:** proponer el commit «Sinopia: cerrar huecos en varita y cubeta».

### Tarea 3: Pinceles Cuadrado, Brocha plana, Óleo y Óleo plano

**Archivos:**
- Modificar: `sinopia/js/motor.js`, `sinopia/pruebas/motor.pruebas.js`. También `taller.js` si la lista de pinceles necesita espacio; hoy la arma `PINCELES.map`.

**Interfaces:**
- Consume: `capa.alfa` de la tarea 1, para recortar las pinceladas directas.
- Produce:
  - Formas de sello `'cuadrado'` y `'plano'`.
  - Constantes de pincel `mezcla` (0–1) y `carga` (0–1), con 0 por defecto en `empezarTrazo`.
  - Ids nuevos en `PINCELES`: `cuadrado`, `brocha`, `oleo`, `oleoPlano`.

- [ ] **Paso 1: escribir las pruebas que fallan.**
  - `cuadrado: esquinas llenas`. Un solo toque (`empezarTrazo` + `terminarTrazo`) con `cuadrado`, tamaño 10 y dureza 1 en (10,10). El píxel (6,6) tiene alfa mayor que 200 (un sello redondo lo dejaría en 0).
  - `plano: sigue la dirección`. Un trazo horizontal con `brocha`, tamaño 20, de (5,20) a (35,20). El alto pintado en x=20 queda por debajo de 10 px. En un trazo vertical, el ancho pintado en y=20 queda por debajo de 10 px.
  - `oleo: mezcla`. La capa está llena de `#0000ff`. Un trazo `oleo` con color `#ff0000` de (5,20) a (35,20). En (30,20) el canal B es mayor que 40 y el R es mayor que 40: hay mezcla, no rojo puro.
  - `oleo: vacío no ensucia`. En una capa vacía, el mismo trazo deja (30,20) con R mayor que 230, G menor que 25 y B menor que 25.
  - `oleo: respeta alfa`. Con la capa de prueba de la tarea 1 y `alfa` activo, el trazo `oleo` deja (15,10) con alfa 0.
- [ ] **Paso 2: correrlas.** Lo esperado es que fallen.
- [ ] **Paso 3: escribir `_sello(color, dureza, tamano, forma)`** con las formas nuevas. Recorrer un ImageData de `lado × lado` con `semiX = r` y `semiY = r` (en el plano, `semiY = r * 0.3`). La distancia normalizada es `q = max(|dx|/semiX, |dy|/semiY)`. El alfa vale 1 si `q ≤ dureza`, baja con smoothstep hasta 0 en `q = 1`, y vale 0 fuera.
- [ ] **Paso 4: dirección del plano.**
  - En `_linea`, si `dist > 0.5`, se actualiza `t.ang` con interpolación angular: `t.ang += difAng(atan2(dy,dx), t.ang) * 0.35`. El valor inicial es `t.ang = 0`.
  - En `_dab`, la forma `'plano'` se dibuja girada `t.ang`, por el mismo camino que `giroAzar`.
- [ ] **Paso 5: pintado directo con mezcla.** Cuando `op.mezcla > 0`, `empezarTrazo` marca `t.directo = true`. El sello se crea en blanco, porque se tiñe en cada pincelada. También guarda `t.mix = hexARgb(op.color)` (en lineal, ver abajo) y `t.res = 1`. En cada pincelada, `_dab`:

```
lin(v) = (v/255)^2.2 ; vuelta con ^(1/2.2)
abajo = promedio ponderado por alfa de _trabajo en la caja del sello,
        reducida a ≤ 8×8 con drawImage (imageSmoothingQuality 'high') + getImageData;
        Ab = alfa medio (0–1); si suma de alfa = 0 → Ab = 0
t.mix = lerp(t.mix, lin(abajo), op.mezcla * Ab)
color = lerp(t.mix, lin(op.color), op.carga * t.res);  t.res *= 0.985
teñir el sello en un lienzo auxiliar pequeño (fill color + destination-in sello, con giro si es plano),
recortarlo con grano y con sel.mascara (destination-in, con desplazamiento),
dibujarlo en _trabajo con globalAlpha = a * op.opacidad y 'source-atop' si capa.alfa, si no 'source-over'
```

  - Con `t.directo`, `_volcar` no hace nada (lo que se pintó ya está en `_trabajo`). `terminarTrazo` copia `_trabajo` a la capa como hoy.
  - Con `t.directo` y `goma`: no aplica, porque ningún pincel de goma tiene mezcla.
- [ ] **Paso 6: sumar a `PINCELES`** los cuatro pinceles del spec:
  - `cuadrado`: forma `cuadrado`, dureza 0.95.
  - `brocha`: forma `plano`, con presión de tamaño.
  - `oleo`: redondo, con `mezcla` alrededor de 0.5 y `carga` alrededor de 0.6.
  - `oleoPlano`: forma `plano`, con la mezcla del óleo.
  - Los valores finales se ajustan pintando.
- [ ] **Paso 7: correr todas las pruebas.** Lo esperado es `fallos: []`.
- [ ] **Paso 8: probar a mano a 412 px y 1280 px.** La lista de pinceles muestra los 11 pinceles sin desbordarse. Medir el rendimiento de Óleo con tamaño 200 en la PC; si se nota lento, anotarlo como pendiente de prueba en el teléfono. Tomar capturas.
- [ ] **Paso 9:** actualizar `MARGINALIA-NO-TOCAR.txt` 12.1 (formas `cuadrado`/`plano`, `mezcla`/`carga`, pintado directo) y proponer el commit «Sinopia: pinceles cuadrado, brocha plana y óleo con mezcla».
