/* SALIDAS · js/modal-scroll.js — Bloquea el scroll del fondo con un modal abierto y desactiva el clic derecho */
// Cada modal de la app abre/cierra poniendo display:flex/none en
// #modal-overlay directamente (no hay una única función "abrirModal").
// Para no tener que tocar cada punto donde se abre un modal, se
// observa ese cambio de estilo aquí y se bloquea el scroll del
// fondo (body) mientras cualquier modal esté visible.
(function () {
  const overlay = document.getElementById('modal-overlay');
  function sincronizar() {
    const visible = getComputedStyle(overlay).display !== 'none';
    document.body.classList.toggle('modal-abierto', visible);
  }
  new MutationObserver(sincronizar).observe(overlay, { attributes: true, attributeFilter: ['style', 'class'] });
  sincronizar();
})();
// El menú contextual del navegador (clic derecho) tampoco debería
// aparecer dentro de la app: se desactiva en toda la página.
document.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

// Con una ventana abierta, la rueda del ratón (o el dedo en el móvil) no
// debe mover la pantalla de detrás. El bloqueo del body no basta en las
// pantallas que tienen su propia caja con scroll (p. ej. la lista de Rutas
// y tiendas): si dentro de la ventana no hay nada que se pueda desplazar en
// esa dirección, se anula el movimiento.
(function () {
  function puedeDesplazar_(el, dy, tope) {
    while (el && el !== tope.parentElement) {
      if (el.nodeType === 1) {
        const oy = getComputedStyle(el).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
          if (dy < 0 && el.scrollTop > 0) return true;
          if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
        }
      }
      if (el === tope) break;
      el = el.parentElement;
    }
    return false;
  }
  function capaAbierta_(ev) {
    const encima = document.getElementById('modal-encima');
    if (encima) return encima;
    const overlay = document.getElementById('modal-overlay');
    if (overlay && getComputedStyle(overlay).display !== 'none') return overlay;
    return null;
  }
  document.addEventListener('wheel', function (ev) {
    const capa = capaAbierta_(ev);
    if (!capa) return;
    if (!capa.contains(ev.target) || !puedeDesplazar_(ev.target, ev.deltaY, capa)) ev.preventDefault();
  }, { passive: false, capture: true });
  let yInicio = 0;
  document.addEventListener('touchstart', function (ev) {
    if (ev.touches && ev.touches[0]) yInicio = ev.touches[0].clientY;
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', function (ev) {
    const capa = capaAbierta_(ev);
    if (!capa || !ev.touches || !ev.touches[0]) return;
    const dy = yInicio - ev.touches[0].clientY;
    if (!capa.contains(ev.target) || !puedeDesplazar_(ev.target, dy, capa)) ev.preventDefault();
  }, { passive: false, capture: true });
})();
