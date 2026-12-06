// Respaldo del lanzador (script clásico, no módulo): si la galaxia no arranca, muestra un menú simple
// y explica el motivo más común. Texto constante: no hay datos del usuario.
(function () {
  var APPS = [
    { nombre: 'Marginalia', rol: 'Escritura', url: 'marginalia/' },
    { nombre: 'Sinopia', rol: 'Dibujo', url: 'sinopia/' },
  ];
  var desdeArchivo = location.protocol === 'file:';

  function respaldo(motivo) {
    var nav = document.getElementById('apps');
    if (!nav || nav.childElementCount) return;          // la galaxia ya creó sus botones
    document.body.classList.add('sin-webgl');
    APPS.forEach(function (app) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = app.nombre + ' · ' + app.rol;
      b.addEventListener('click', function () { location.href = app.url + (desdeArchivo ? 'index.html' : ''); });
      nav.appendChild(b);
    });
    var p = document.getElementById('pista');
    if (p && motivo) {
      p.textContent = motivo;
      p.style.display = 'block';
      p.style.opacity = '1';
      p.style.animation = 'none';
    }
  }

  function revisar() {
    var cielo = document.getElementById('cielo');
    if (cielo && cielo.classList.contains('listo')) return;
    respaldo(desdeArchivo
      ? 'La galaxia necesita un servidor local: abrir el archivo con doble clic no carga sus módulos.'
      : 'La galaxia no pudo cargar. Prueba recargar con Ctrl+Shift+R.');
  }

  if (desdeArchivo) document.addEventListener('DOMContentLoaded', function () { setTimeout(revisar, 300); });
  else setTimeout(revisar, 4000);
})();
