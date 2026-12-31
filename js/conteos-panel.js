/* SALIDAS · js/conteos-panel.js — Conteos diarios: agrupación (crearSeccionPanel) y autoguardado */

/* ---------------- SECCIÓN / AGRUPACIÓN ---------------- */

/**
 * Separa el nombre de la agrupación tal como viene de la hoja
 * (ej. "TXT NORTE (PTA 11:00)") en:
 *   titulo:    "TXT NORTE"
 *   ubicacion: "PTA 11:00"  (lo que va entre paréntesis, o null si no hay)
 */
function parsearNombreAgrupacion(nombre) {
  const m = String(nombre).match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (m) return { titulo: m[1].trim(), ubicacion: m[2].trim() };
  return { titulo: String(nombre).trim(), ubicacion: null };
}

/** Como parsearNombreAgrupacion, pero con la hora y el lugar de carga de ESE
 *  día si se han cambiado en Bloqueos y cambios (seccion.lugarDia = { lugar,
 *  por }). El nombre de la agrupación no cambia nunca: es su identificador en
 *  el servidor. partes.siempre = lo que pone normalmente (null si no ha cambiado). */
function partesSeccion_(seccion) {
  const p = parsearNombreAgrupacion((seccion && seccion.nombre) || '');
  p.siempre = null;
  if (seccion && seccion.lugarDia && seccion.lugarDia.lugar) {
    p.siempre = p.ubicacion || 'sin hora ni lugar';
    p.ubicacion = seccion.lugarDia.lugar;
  }
  return p;
}

/**
 * Muestra el indicador de sincronización durante el autoguardado.
 * Filosofía: silencio cuando todo va bien, solo se ve algo mientras se
 * está guardando (y desaparece solo, sin más aviso).
 *
 * Vive en un único sitio (la barra superior, junto a "Administrador"), no
 * repetido en cada cabecera de agrupación. Como puede haber varias
 * agrupaciones guardando a la vez (el autoguardado de cada una es
 * independiente), se lleva la cuenta con SYNC_GUARDANDO_CONTADOR_: el
 * indicador se mantiene visible mientras el contador sea > 0, y solo se
 * apaga cuando la última agrupación en vuelo termina de guardar.
 */
let SYNC_GUARDANDO_CONTADOR_ = 0;
function marcarGuardando(panel, activo) {
  const ind = document.getElementById('sync-indicator-global');
  if (!ind) return;
  SYNC_GUARDANDO_CONTADOR_ = Math.max(0, SYNC_GUARDANDO_CONTADOR_ + (activo ? 1 : -1));
  if (SYNC_GUARDANDO_CONTADOR_ > 0) {
    ind.classList.add('mostrando');
    ind.innerHTML = '<span class="sync-spinner"></span><span>Guardando…</span>';
  } else {
    ind.classList.remove('mostrando');
    ind.innerHTML = '';
  }
}

/**
 * Texto "hace X" para el aviso de último guardado junto al botón
 * "Guardar conteo" de cada agrupación. Cada agrupación registra aquí su
 * propia función de refresco (ver REFRESCADORES_ULTIMO_GUARDADO_) y un
 * único intervalo global las va llamando a todas cada 20s, para no tener
 * un setInterval por cada agrupación abierta en pantalla.
 */
function formatearTiempoRelativo_(fecha) {
  const segundos = Math.max(0, Math.round((Date.now() - fecha.getTime()) / 1000));
  if (segundos < 10) return 'justo ahora';
  if (segundos < 60) return 'hace ' + segundos + ' s';
  const minutos = Math.round(segundos / 60);
  if (minutos < 60) return 'hace ' + minutos + ' min';
  const horas = Math.round(minutos / 60);
  if (horas < 24) return 'hace ' + horas + ' h';
  return 'hace ' + Math.round(horas / 24) + ' d';
}
let REFRESCADORES_ULTIMO_GUARDADO_ = [];
setInterval(function () {
  // Al re-renderizar (cambio de fecha, recarga de sección…) las agrupaciones
  // viejas se sustituyen en el DOM, pero sus funciones seguirían aquí
  // apuntando a nodos ya desconectados: se limpian solas de paso para que
  // la lista no crezca sin límite en una sesión larga.
  REFRESCADORES_ULTIMO_GUARDADO_ = REFRESCADORES_ULTIMO_GUARDADO_.filter(function (fn) {
    return fn(); // cada función devuelve false si su nodo ya no está en el DOM
  });
}, 20000);

/* ---------------- SOBRE (envíos) + CANDADO (carga ajustada) ---------------- */

const SVG_SOBRE_ = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
const SVG_CANDADO_CARGA_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const SVG_CAMION_AJUSTANDO_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1" y="7" width="13" height="10" rx="1.5"/><path d="M14 10h4l3 3v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></svg>';

/* ---------------- AJUSTE DE CARGA EN CURSO ----------------
 * Mientras alguien tiene abierta la ventana de "Ajustar carga" de una
 * agrupación, el servidor no deja meter palets en ella a nadie más. Aquí se
 * mantiene vivo ese bloqueo ("latido" cada 30 s; si se pierde, el servidor
 * lo quita solo a los 2 min) y se suelta en cuanto se cierra la ventana. */
let AJUSTE_CARGA_ACTIVO_ = null;
function vigilarAjusteCarga_(dia, nombre, fecha) {
  pararAjusteCarga_();
  const a = { dia: dia, nombre: nombre, fecha: fecha };
  a.latido = setInterval(function () {
    llamarApi_('empezarAjusteCarga', [dia, nombre, fecha]).catch(function () {});
  }, 30000);
  // Se suelta al cerrarse la ventana (guardar, cancelar, X o Escape).
  a.vigia = setInterval(function () {
    const ov = document.getElementById('modal-overlay');
    if (!ov || ov.style.display === 'none') pararAjusteCarga_();
  }, 1000);
  AJUSTE_CARGA_ACTIVO_ = a;
}
function pararAjusteCarga_() {
  const a = AJUSTE_CARGA_ACTIVO_;
  if (!a) return;
  AJUSTE_CARGA_ACTIVO_ = null;
  clearInterval(a.latido);
  clearInterval(a.vigia);
  llamarApi_('terminarAjusteCarga', [a.dia, a.nombre, a.fecha]).catch(function () {});
}
/** Otra persona ya tiene abierta la ventana de ajustar esta carga.
 *  texto (opcional): mensaje completo en lugar del de siempre. */
function mostrarAvisoAjusteCargaOcupado_(nombreAgrupacion, res, texto) {
  const box = document.getElementById('modal-box');
  box.classList.remove('ancho', 'peligro', 'usuario-form', 'gestor-obs');
  box.classList.add('medio');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Ya están ajustando esta carga';
  document.getElementById('modal-text').style.display = 'block';
  document.getElementById('modal-text').textContent = texto || (nombreLegible_(res.por || 'Otra persona') + ' está ajustando la carga de ' +
    parsearNombreAgrupacion(nombreAgrupacion).titulo + (res.desde ? ' desde las ' + res.desde : '') + '. Cuando termine podrás abrirla tú.');
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'none';
  custom.innerHTML = '';
  document.getElementById('modal-actions').innerHTML = '<button class="modal-confirm" id="modal-confirm-btn">Entendido</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-confirm-btn').onclick = cerrarModal;
}

const SVG_MENU_PREVISION_ ='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/></svg>';
const SVG_MENU_DEFINITIVO_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>';
const SVG_MENU_INFORMATICA_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';
const SVG_MENU_CAMION_ = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h15v13H3z"/><path d="M18 8h3l3 3v5h-6"/><circle cx="7.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/></svg>';
const SVG_MENU_FACTURAR_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/><path d="M9 13h6M9 17h4"/></svg>';
const SVG_OJO_FACTURA_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const SVG_CHECK_FACTURA_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>';
const SVG_DESCARGA_ = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>';
// Hojita de color con el tipo (PDF / XLS / PDF+) para el menú de descargas.
function SVG_DOC_(color, texto, tam) {
  return '<svg width="16" height="18" viewBox="0 0 24 26" aria-hidden="true">' +
    '<path d="M4 2h11l6 6v15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="' + color + '"/>' +
    '<path d="M15 2v6h6" fill="#ffffff" opacity="0.32"/>' +
    '<text x="12" y="19" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="' + tam + '" font-weight="800" fill="#ffffff">' + texto + '</text></svg>';
}
const SVG_OJO_ = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';

// Pestaña elegida en cada agrupación con carga ajustada ("fecha|agrupación"
// -> true si se está viendo el conteo REAL). Vive aquí fuera para que el
// autorefresco, que rehace los paneles, no devuelva a nadie a la otra
// pestaña mientras mira una. Por defecto se ve la carga ajustada.
const VISTA_CONTEO_REAL_ = {};

// Menú del sobre abierto ahora mismo (solo uno a la vez). Mientras está
// abierto se saca a <body> con posición fija, para que no lo recorte el
// borde del panel (que tiene overflow:hidden); al cerrarlo vuelve a su
// sitio en la cabecera, así el resto del código lo sigue encontrando ahí.
let MENU_ENVIOS_ABIERTO_ = null; // { btn, menu, wrap }
function cerrarMenuEnvios_() {
  const m = MENU_ENVIOS_ABIERTO_;
  if (!m) return;
  MENU_ENVIOS_ABIERTO_ = null;
  m.menu.hidden = true;
  m.menu.classList.remove('abierto');
  m.menu.style.top = m.menu.style.left = '';
  m.btn.classList.remove('activo');
  m.btn.setAttribute('aria-expanded', 'false');
  if (m.wrap.isConnected) m.wrap.appendChild(m.menu);
  else m.menu.remove();
}
function abrirMenuEnvios_(btn, menu, wrap) {
  cerrarMenuEnvios_();
  document.body.appendChild(menu);
  menu.hidden = false;
  menu.classList.add('abierto');
  btn.classList.add('activo');
  btn.setAttribute('aria-expanded', 'true');
  const r = btn.getBoundingClientRect();
  const w = menu.offsetWidth, h = menu.offsetHeight;
  const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
  const top = (r.bottom + 6 + h > window.innerHeight && r.top - 6 - h > 0) ? r.top - 6 - h : r.bottom + 6;
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
  MENU_ENVIOS_ABIERTO_ = { btn: btn, menu: menu, wrap: wrap };
}
document.addEventListener('click', function (e) {
  const m = MENU_ENVIOS_ABIERTO_;
  if (m && !m.menu.contains(e.target) && !m.btn.contains(e.target)) cerrarMenuEnvios_();
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarMenuEnvios_(); });
window.addEventListener('resize', cerrarMenuEnvios_);
window.addEventListener('scroll', function (e) {
  const m = MENU_ENVIOS_ABIERTO_;
  if (m && !(e.target && e.target.nodeType === 1 && m.menu.contains(e.target))) cerrarMenuEnvios_();
}, true);

function htmlBotonDeshacerEnvio_() {
  return '<button type="button" class="btn-deshacer-envio" title="Deshacer envío (solo se puede el mismo día)">' +
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<polyline points="3 6 5 6 21 6"></polyline>' +
    '<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>' +
    '<path d="M10 11v6"></path><path d="M14 11v6"></path>' +
    '<path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>' +
    '</svg></button>';
}

function crearSeccionPanel(seccion, dia, fecha, esHoy) {
  // El backend calcula seccion.editable teniendo en cuenta la fecha (solo
  // lectura si han pasado más de 2 días) y si ya se envió a la agencia
  // (una vez enviado, ya no se puede modificar). Si por lo que sea no
  // viniera ese campo, se asume editable (compatibilidad hacia atrás).
  let editable = seccion.editable !== false && seccion.estado !== 'enviado';

  const panel = document.createElement('div');
  panel.className = 'seccion-panel estado-' + seccion.estado + (editable ? '' : ' no-editable');
  panel.setAttribute('data-seccion-key', seccion.nombre);
  if (ESTADO.colapsadas.has(seccion.nombre)) panel.classList.add('colapsada');

  const partes = partesSeccion_(seccion);
  const iniciales = partes.titulo.replace(/[^A-ZÁÉÍÓÚÑ ]/gi, '').trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase() || '·';

  const badgeUbicacion = partes.ubicacion
    ? '<span class="badge-ubicacion' + (partes.siempre ? ' cambiada" title="' + escapeAttr('Solo este día. Normalmente: ' + partes.siempre) : '') + '">' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>' +
      escapeHtml(partes.ubicacion) + '</span>'
    : '';

  // Botones de envío: ya no van sueltos en la cabecera, sino dentro del
  // menú del sobre (al lado del camioncito). Son los MISMOS botones de
  // siempre (misma clase, mismos permisos, mismo flujo), solo cambia dónde
  // se ven.
  const htmlBotonesEnvio_ =
    (editable && seccion.estado !== 'enviado' && !seccion.previsionEnviada
      ? '<button type="button" class="btn-header-prevision" title="Enviar previsión por email (no bloquea el conteo, se puede volver a enviar)">' + SVG_MENU_PREVISION_ + '<span>Enviar previsión</span></button>'
      : '') +
    (editable && seccion.estado !== 'enviado'
      ? '<button type="button" class="btn-header-definitivo" title="Enviar definitivo por email (bloquea el conteo, lo archiva y vacía las casillas)">' + SVG_MENU_DEFINITIVO_ + '<span>Enviar definitivo</span></button>'
      : '') +
    // "Enviar a informática" es un aviso interno: sigue disponible aunque
    // ya se haya enviado el Definitivo (solo depende de la fecha, que el
    // backend manda en seccion.puedeInformatica).
    ((seccion.puedeInformatica !== undefined ? seccion.puedeInformatica : seccion.editable) !== false
      ? '<button type="button" class="btn-header-informatica" title="Enviar la previsión de carga solo a transporte@primor.eu (no bloquea el conteo, se puede volver a enviar)">' + SVG_MENU_INFORMATICA_ + '<span>Enviar a informática</span></button>'
      : '');
  // «Facturar» (email aparte a contabilidad): solo en las rutas con FACTURAR
  // activo en Rutas y tiendas (o si ya se envió). Se envía una sola vez:
  // después sale con el check verde y un ojo para ver lo que se mandó.
  const fact = seccion.facturacion || null;
  const htmlFacturar_ = !fact ? '' : (
    '<div class="menu-envios-sep"></div>' +
    (fact.enviada
      ? '<div class="menu-facturar-fila">' +
          '<span class="btn-header-facturar enviada" title="Facturación enviada a contabilidad">' + SVG_CHECK_FACTURA_ +
            '<span class="txt"><span>Facturar</span><small>Enviada · ' + escapeHtml([nombreLegible_(fact.enviada.usuario || fact.enviada.por), fact.enviada.hora].filter(Boolean).join(' · ')) + '</small></span></span>' +
          '<button type="button" class="btn-ver-facturacion" title="Ver lo que se envió a contabilidad" aria-label="Ver lo que se envió">' + SVG_OJO_FACTURA_ + '</button>' +
        '</div>'
      : '<button type="button" class="btn-header-facturar' + (fact.ajustada ? '' : ' sin-ajustar') + '" title="' + (fact.ajustada ? 'Enviar la facturación a contabilidad (palets por tienda, se puede repartir en fechas)' : 'Para facturar, primero hay que ajustar la carga') + '">' + SVG_MENU_FACTURAR_ +
          '<span class="txt"><span>Facturar</span>' + (fact.ajustada ? '' : '<small>Primero ajusta la carga</small>') + '</span></button>')
  );
  // El sobre también enseña lo que ya se ha enviado (previsión en azul,
  // definitivo en verde, con una marca ✓ y el detalle arriba del menú),
  // así que se pinta aunque ya no quede ningún envío por hacer.
  const htmlMenuEnvios_ = (htmlBotonesEnvio_ || htmlFacturar_ || seccion.previsionEnviada || seccion.estado === 'enviado')
    ? '<span class="envios-wrap">' +
        '<button type="button" class="btn-menu-envios btn-menu-email" title="Enviar por email" aria-label="Enviar por email" aria-haspopup="true" aria-expanded="false">' + SVG_SOBRE_ + '<span class="sobre-marca" hidden>✓</span></button>' +
        '<div class="menu-envios" role="menu" hidden>' +
          '<div class="menu-envios-estado" hidden></div>' +
          htmlBotonesEnvio_ +
          '<div class="menu-envios-aviso" hidden>Guardando el conteo…</div>' +
          htmlFacturar_ +
        '</div>' +
      '</span>'
    : '';

  // Botón de descarga (al lado del sobre): menú con PDF, Excel y, en las
  // rutas que lo tienen, PDF especial. Son los mismos botones de antes.
  const htmlMenuDescargas_ =
    '<span class="envios-wrap descargas-wrap">' +
      '<button type="button" class="btn-menu-envios btn-menu-descargas" title="Descargar PDF o Excel" aria-label="Descargar PDF o Excel" aria-haspopup="true" aria-expanded="false">' + SVG_DESCARGA_ + '</button>' +
      '<div class="menu-envios menu-descargas" role="menu" hidden>' +
        '<button type="button" class="btn-pdf-seccion menu-item" title="Generar PDF de esta agrupación">' + SVG_DOC_('#e0342a', 'PDF', 7.5) + '<span>PDF</span></button>' +
        '<button type="button" class="btn-excel-seccion menu-item" title="Exportar a Excel esta agrupación">' + SVG_DOC_('#1d6f42', 'XLS', 7.5) + '<span>Excel</span></button>' +
        (seccion.tienePdfEspecial
          ? '<button type="button" class="btn-pdf-especial-seccion menu-item" title="Generar el PDF Control responsables (reparto en camión) de esta agrupación">' + SVG_DOC_('var(--prevision)', 'PDF+', 6) + '<span>PDF Control responsables</span></button>'
          : '') +
      '</div>' +
    '</span>';

  const header = document.createElement('div');
  header.className = 'seccion-header';
  header.innerHTML =
    '<div class="seccion-header-top">' +
    '<div class="icono-agrup">' + iniciales + '</div>' +
    // Cabecera en dos columnas, igual en todas las agrupaciones (sea el
    // nombre largo o corto):
    //   NOMBRE              | ubicación · tiendas · estado
    //   chips de verificado | pestañas Carga ajustada / Ver conteo real
    '<div class="info"><div class="name-row">' +
    '<span class="name">' + escapeHtml(partes.titulo) + '</span>' +
    '<div class="name-row-datos">' + badgeUbicacion +
    // Agrupación puntual: añadida solo para este día desde Bloqueos y cambios.
    (seccion.puntual ? '<span class="badge-agr-puntual" title="Agrupación puntual: solo sale este día (se añadió desde Bloqueos y cambios)">SOLO ESTE DÍA</span>' : '') +
    '<span class="count">' + seccion.tiendas.filter(function (t) { return !t.salePorExcepcion; }).length + ' tienda(s)</span>' +
    badgeEstadoCabecera_(seccion) +
    '</div>' +
    '<span class="verif-pastillas"></span>' +
    '<div class="vista-carga-tabs" role="tablist" hidden>' +
      '<button type="button" class="vista-carga-tab" data-vista="ajustada" role="tab">' + SVG_MENU_CAMION_ + '<span class="vista-carga-etiqueta">Carga ajustada</span><span class="vista-carga-num"></span></button>' +
      '<button type="button" class="vista-carga-tab" data-vista="real" role="tab">' + SVG_OJO_ + '<span>Conteo real</span><span class="vista-carga-num"></span></button>' +
    '</div>' +
    '<span class="aviso-carga-no-ajustada" hidden title="Las naves están verificadas, pero un responsable todavía no ha ajustado la carga del camión">' +
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>' +
      'CARGA NO AJUSTADA POR UN RESPONSABLE</span>' +
    '</div></div>' +
    // Bloque de la derecha: arriba los botones y debajo los contadores
    // (Viernes, Domingo, palets), cada fila en su propio bloque para que el
    // bloque mida solo lo que ocupan (en el móvil van todos en una fila, ver
    // .seccion-header-contadores / -botones en styles.css).
    '<div class="seccion-header-controles">' +
    '<span class="seccion-header-contadores">' +
    (seccion.tieneViernes ? '<span class="badge-total-viernes" title="Palets de VIERNES: suman al TOTAL de cada tienda, pero no al total de palets de la carga">Viernes:&nbsp;<span class="total-viernes-valor">0</span></span>' : '') +
    (seccion.tieneCasillaDomingo ? '<span class="badge-total-domingo" title="Palets de DOMINGO: suman al TOTAL de cada tienda, pero no al total de palets de la carga">Domingo:&nbsp;<span class="total-domingo-valor">0</span></span>' : '') +
    '<span class="badge-total-palets"><span class="total-palets-valor">0</span>&nbsp;palets</span>' +
    '</span>' +
    '<span class="seccion-header-botones">' +
    htmlBotonListaCarga_(seccion) +
    htmlMenuEnvios_ +
    htmlMenuDescargas_ +
    // VERIFICAR CONTEO (icono de check): administradores (eligen la nave
    // en un modal) y operarios con nave (solo la suya).
    (editable && seccion.estado !== 'enviado' && (esAdmin() || restringidoANave_())
      ? '<span class="verif-wrap"></span>'
      : '') +
    '<button type="button" class="btn-candado-carga" hidden aria-label="Conteo bloqueado">' + SVG_CANDADO_CARGA_ + '</button>' +
    '</span>' +
    '</div>' +
    '<button type="button" class="btn-toggle-colapsar" title="Contraer / expandir">' +
    '<svg class="chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>' +
    '</div>' +
    '<div class="seccion-header-meta">' +
    '<div class="seccion-header-badges">' +
    // "Previsión enviada" ya no va aquí: se ve en el sobre (ver pintarEstadoSobre_).
    // La papelera "Deshacer envío" ya no se muestra tras el definitivo.
    (!editable && seccion.estado !== 'enviado' ? '<span class="badge badge-solo-lectura">Solo lectura</span>' : '') +
    '</div>' +
    '</div>';
  panel.appendChild(header);

  header.addEventListener('click', function (e) {
    if (!e.target.closest('.btn-toggle-colapsar')) return;
    panel.classList.toggle('colapsada');
    if (panel.classList.contains('colapsada')) ESTADO.colapsadas.add(seccion.nombre);
    else ESTADO.colapsadas.delete(seccion.nombre);
  });

  // Camioncito junto a los palets. Con el servidor nuevo (seccion.carga
  // definida) abre la carga del camión: para ajustarla/verificarla si se
  // tiene el permiso "Ajustar carga", o para verla en solo lectura. Con el
  // servidor antiguo (seccion.carga sin definir), como antes: la lista
  // guardada con el último envío (ver htmlBotonListaCarga_ / mostrarModalListaCarga).
  function bindBotonListaCarga_() {
    const btn = header.querySelector('.btn-lista-carga');
    if (!btn) return;
    btn.onclick = function (e) {
      e.stopPropagation();
      if (seccion.carga !== undefined) { abrirCarga_(); return; }
      btn.disabled = true;
      google.script.run
        .withSuccessHandler(function (info) {
          btn.disabled = false;
          if (!info) { mostrarToast('Todavía no hay ningún envío para esta agrupación', true); return; }
          mostrarModalListaCarga(info, parsearNombreAgrupacion(seccion.nombre).titulo, formatearFechaLarga(fecha));
        })
        .withFailureHandler(function (err) {
          btn.disabled = false;
          mostrarErrorServidor(err);
        })
        .getListaCarga(dia, seccion.nombre, fecha);
    };
  }
  // El camioncito cambia de color sin recargar la página: tras un envío,
  // tras guardar la carga, o al cambiar el conteo de una tienda ajustada.
  let claseBotonCarga_ = null;
  function actualizarBotonListaCarga_(revisar) {
    if (revisar === undefined) revisar = Object.keys(tiendasARevisar_()).length > 0;
    const wrapTmp = document.createElement('div');
    wrapTmp.innerHTML = htmlBotonListaCarga_(seccion, revisar);
    const nuevo = wrapTmp.firstElementChild;
    const viejo = header.querySelector('.btn-lista-carga');
    const claseNueva = nuevo ? nuevo.className : '';
    if (viejo && claseNueva === claseBotonCarga_) return; // ya está como debe: no tocar el DOM
    claseBotonCarga_ = claseNueva;
    if (viejo) viejo.remove();
    // El camioncito va el primero de la fila de botones.
    const botones = header.querySelector('.seccion-header-botones');
    if (nuevo && botones) botones.insertBefore(nuevo, botones.firstChild);
    bindBotonListaCarga_();
  }
  bindBotonListaCarga_();

  // Sobre: abre/cierra el menú con los tres envíos. Al pulsar una opción
  // el menú se cierra ANTES (fase de captura) de que el botón haga lo suyo,
  // así vuelve a su sitio en la cabecera.
  const btnMenuEnvios = header.querySelector('.btn-menu-envios');
  const menuEnvios = header.querySelector('.menu-envios');
  const enviosWrap = header.querySelector('.envios-wrap');
  if (btnMenuEnvios && menuEnvios) {
    btnMenuEnvios.onclick = function (e) {
      e.stopPropagation();
      if (MENU_ENVIOS_ABIERTO_ && MENU_ENVIOS_ABIERTO_.menu === menuEnvios) cerrarMenuEnvios_();
      else abrirMenuEnvios_(btnMenuEnvios, menuEnvios, enviosWrap);
    };
    menuEnvios.addEventListener('click', function (e) {
      if (e.target.closest('button')) cerrarMenuEnvios_();
    }, true);
  }
  const btnMenuDescargas = header.querySelector('.btn-menu-descargas');
  const menuDescargas = header.querySelector('.menu-descargas');
  const descargasWrap = header.querySelector('.descargas-wrap');
  if (btnMenuDescargas && menuDescargas) {
    btnMenuDescargas.onclick = function (e) {
      e.stopPropagation();
      if (MENU_ENVIOS_ABIERTO_ && MENU_ENVIOS_ABIERTO_.menu === menuDescargas) cerrarMenuEnvios_();
      else abrirMenuEnvios_(btnMenuDescargas, menuDescargas, descargasWrap);
    };
    menuDescargas.addEventListener('click', function (e) {
      if (e.target.closest('button')) cerrarMenuEnvios_();
    }, true);
  }
  // Candado (bloqueo por carga ajustada).
  const btnCandado = header.querySelector('.btn-candado-carga');
  if (btnCandado) btnCandado.onclick = function (e) { e.stopPropagation(); pulsarCandado_(); };
  // Pestañas "Carga ajustada" / "Ver conteo real sin ajustar".
  header.querySelectorAll('.vista-carga-tab').forEach(function (t) {
    t.onclick = function (e) {
      e.stopPropagation();
      const clave = fecha + '|' + seccion.nombre;
      VISTA_CONTEO_REAL_[clave] = t.getAttribute('data-vista') === 'real';
      pintarEstadoBloqueo_();
    };
  });

  /* ---------------- CARGA DEL CAMIÓN ----------------
   * seccion.carga = { origen: 'ajuste'|'prevision'|'definitivo', fecha ('DD/MM'), hora, por,
   *   lista: [{tienda, contados, cargar, cerrada}] } o null.
   * "contados" es el TOTAL que tenía la tienda cuando se fijó la carga.
   * Una tienda está "ajustada" si se fijó con cargar ≠ contados; si después
   * cambia su conteo, la carga NO se recalcula: queda "a revisar" hasta que
   * alguien con permiso "Ajustar carga" la verifique. Las tiendas no
   * ajustadas cargan siempre lo contado. */
  function puedeAjustarCarga_() {
    return editable && seccion.estado !== 'enviado' && tienePermiso('ajustar_carga');
  }
  // Grupo de palets de una fila (o null), para la ventana de ajustar carga.
  function grupoDeFila_(tr) {
    const gid = tr.getAttribute('data-nota-grupo');
    if (!gid) return null;
    const cab = tableWrap.querySelector('tr[data-nota-grupo-header="' + gid + '"] .grupo-header-chip');
    const lim = parseFloat(tr.getAttribute('data-nota-limite'));
    return {
      id: gid,
      texto: cab ? (cab.getAttribute('data-nota-base') || '') : '',
      limite: isNaN(lim) ? null : lim,
      total: tr.getAttribute('data-nota-grupo-tipo') === 'total'
    };
  }
  // Agrupaciones con las que comparte los palets (las enlaza el servidor).
  function vinculadaDeFila_(tr) {
    const row = tr.getAttribute('data-row');
    const t = seccion.tiendas.find(function (x) { return String(x.row) === row; });
    return (t && t.vinculada) || null;
  }
  const hayVinculadas_ = seccion.tiendas.some(function (t) { return t.vinculada && t.vinculada.length; });
  // { 'TIENDA (2ª)': 'TIENDA' } de las repetidas en esta misma agrupación.
  function repetidasDeAqui_() {
    const res = {};
    filasCargaActuales_().forEach(function (f) { if (f.repetidaDe) res[f.nombre] = f.repetidaDe; });
    return res;
  }
  // Lista de carga con lo contado de las repetidas repartido según lo que
  // carga cada fila (lo que sobra se queda en la principal).
  function listaRepartida_(lista) {
    const rep = repetidasDeAqui_();
    if (!Array.isArray(lista) || !Object.keys(rep).length) return lista;
    const res = lista.map(function (t) { return Object.assign({}, t); });
    const por = {};
    res.forEach(function (t) { por[t.tienda] = t; });
    res.forEach(function (t) {
      const p = por[rep[t.tienda]];
      if (!p || t.cerrada || p.cerrada || Number(t.contados)) return;
      const n = Math.min(Number(t.cargar) || 0, Math.max(0, (Number(p.contados) || 0) - (Number(p.cargar) || 0)));
      t.contados = n;
      p.contados = (Number(p.contados) || 0) - n;
    });
    return res;
  }
  // Tiendas de la tabla con lo contado AHORA (TOTAL en pantalla), su límite
  // y VIERNES + DOMINGO (cuentan para el límite, no van en la carga).
  function filasCargaActuales_() {
    const filas = [];
    tableWrap.querySelectorAll('table.conteo tbody tr').forEach(function (tr) {
      if (tr.classList.contains('fila-grupo-header') || tr.classList.contains('fila-sale-excepcion')) return;
      const nombre = tr.getAttribute('data-nombre') || '';
      if (!nombre) return;
      if (tr.classList.contains('fila-cerrada')) { filas.push({ nombre: nombre, cerrada: true }); return; }
      // Repetida en esta misma agrupación: son los palets de la fila
      // principal, así que aquí no cuenta nada (al ajustar la carga se
      // reparten entre las dos).
      if (tr.hasAttribute('data-repetida-de')) {
        const principal = tableWrap.querySelector('tr[data-row="' + tr.getAttribute('data-repetida-de') + '"]:not([data-repetida-de])');
        filas.push({ nombre: nombre, contados: 0, limite: parseFloat(tr.getAttribute('data-limite')), otros: 0, sobrestock: 0, sobrestockTexto: '',
          naves: { c60: 0, pta: 0, cart: 0 }, navesSob: { c60: 0, pta: 0, cart: 0 }, grupo: grupoDeFila_(tr),
          repetidaDe: principal ? principal.getAttribute('data-nombre') : '' });
        return;
      }
      const totalInput = tr.querySelector('input[data-campo="total"]');
      const valor = totalInput ? parseFloat(totalInput.value) : NaN;
      const viernesInput = tr.querySelector('input[data-campo="viernes"]');
      const domingoInput = tr.querySelector('input[data-campo="casillaDomingo"]');
      const vie = viernesInput && viernesInput.value !== '' ? (parseFloat(viernesInput.value) || 0) : 0;
      const dom = domingoInput && domingoInput.value !== '' ? (parseFloat(domingoInput.value) || 0) : 0;
      let sobrestock = 0;
      const sobPartes = [];
      const NOMBRE_NAVE_ = { c60: 'GAITE', pta: 'PTA', cart: 'CARTAMA' };
      CAMPOS_SOBRESTOCK_.forEach(function (x) {
        const inp = tr.querySelector('input[data-campo="' + x.campo + '"]');
        if (!inp || inp.classList.contains('celda-otra-agencia')) return;
        const n = parseFloat(inp.value) || 0;
        sobrestock += n;
        if (n) sobPartes.push(NOMBRE_NAVE_[x.nave] + ' (' + n + ')');
      });
      // Palets de cada nave (con su sobrestock), solo de las casillas de
      // esta agrupación: para elegir de qué nave son los palets que salen
      // por otra agrupación.
      const naves = { c60: 0, pta: 0, cart: 0 };
      ['c60', 'pta', 'cart'].forEach(function (campo) {
        const inp = tr.querySelector('input[data-campo="' + campo + '"]');
        if (inp && !inp.classList.contains('celda-otra-agencia')) naves[campo] += parseFloat(inp.value) || 0;
      });
      const navesSob = { c60: 0, pta: 0, cart: 0 };
      CAMPOS_SOBRESTOCK_.forEach(function (x) {
        const inp = tr.querySelector('input[data-campo="' + x.campo + '"]');
        if (inp && !inp.classList.contains('celda-otra-agencia')) {
          naves[x.nave] += parseFloat(inp.value) || 0;
          navesSob[x.nave] += parseFloat(inp.value) || 0;
        }
      });
      // Grupo de palets de la tienda (si lo tiene): para pintarlo en la
      // ventana de ajustar carga con su límite.
      const grupo = grupoDeFila_(tr);
      filas.push({
        nombre: nombre,
        contados: isNaN(valor) ? 0 : valor,
        limite: parseFloat(tr.getAttribute('data-limite')),
        otros: vie + dom,
        sobrestock: sobrestock,
        sobrestockTexto: sobPartes.join(', ').replace(/, ([^,]*)$/, ' y $1'),
        naves: naves,
        navesSob: navesSob,
        grupo: grupo,
        vinculada: vinculadaDeFila_(tr)
      });
    });
    return filas;
  }
  // Palets de SOBRESTOCK que se decidió quitar de una tienda al ajustar la
  // carga (0 si no se eligió o la carga es de antes de esto).
  function quitarSobrestockCarga_(nombre) {
    const c = seccion.carga;
    if (!c || !Array.isArray(c.lista)) return 0;
    const t = c.lista.find(function (x) { return x.tienda === nombre; });
    return t && typeof t.quitarSobrestock === 'number' ? t.quitarSobrestock : 0;
  }
  // Qué se quita de cada casilla de una tienda cuando se cargan `quitar`
  // palets menos de los contados: [{campo, palets}], en orden. Primero el
  // SOBRESTOCK que se eligiera quitar al ajustar y luego las casillas
  // normales (PTA → CART. → 60); si no llega, el resto del sobrestock. Lo
  // usan la vista «Carga ajustada» y «Palets a cargar por nave».
  function repartoQuitados_(tr, nombre, quitar) {
    const ordenNaves = ['pta', 'cart', 'c60'];
    const ordenSob = ordenNaves.map(function (n) { return CAMPOS_SOBRESTOCK_.find(function (x) { return x.nave === n; }).campo; });
    const queda = {};
    const pasos = [];
    function quitarDe(campos, maximo) {
      let resto = Math.min(maximo, quitar);
      campos.forEach(function (campo) {
        if (resto <= 0) return;
        const inp = tr.querySelector('input[data-campo="' + campo + '"]');
        if (!inp || inp.classList.contains('celda-no') || inp.classList.contains('celda-otra-agencia')) return;
        const v = queda[campo] !== undefined ? queda[campo] : (parseFloat(inp.value) || 0);
        const q = Math.min(v, resto);
        if (q <= 0) return;
        queda[campo] = v - q;
        pasos.push({ campo: campo, palets: q });
        resto -= q;
        quitar -= q;
      });
    }
    quitarDe(ordenSob, quitarSobrestockCarga_(nombre));
    quitarDe(ordenNaves, Infinity);
    quitarDe(ordenSob, Infinity);
    return pasos;
  }
  // Palets que se cargan de cada nave (con su sobrestock) para la lista de
  // carga: { cargar, quitados } por nave, u { cambiado: true } si lo contado
  // ya no es lo de esa lista (cambió después del envío) y no se puede saber.
  function navesDeLista_(lista) {
    if (!Array.isArray(lista)) return null;
    const cargar = { c60: 0, pta: 0, cart: 0 };
    const quitados = { c60: 0, pta: 0, cart: 0 };
    const deLista = {};
    lista.forEach(function (t) { if (!t.cerrada) deLista[t.tienda] = t; });
    const filaDe = {};
    tableWrap.querySelectorAll('table.conteo tbody tr').forEach(function (tr) {
      if (tr.classList.contains('fila-grupo-header') || tr.classList.contains('fila-sale-excepcion') || tr.classList.contains('fila-cerrada')) return;
      filaDe[tr.getAttribute('data-nombre') || ''] = tr;
    });
    const ahora = {};
    filasCargaActuales_().forEach(function (f) { if (!f.cerrada) ahora[f.nombre] = f; });
    let cambiado = false;
    const rep = repetidasDeAqui_();
    const enRepetidas = {};
    Object.keys(rep).forEach(function (n) { if (deLista[n]) enRepetidas[rep[n]] = (enRepetidas[rep[n]] || 0) + (Number(deLista[n].cargar) || 0); });
    Object.keys(deLista).forEach(function (nombre) {
      const t = deLista[nombre], f = ahora[nombre];
      const contados = Number(t.contados) || 0;
      if (!f || f.contados !== contados) { if (contados || f) cambiado = true; return; }
      Object.keys(cargar).forEach(function (n) { cargar[n] += f.naves[n]; });
      // Con la tienda repetida, lo que se carga es lo de todas sus filas.
      const aCargar = (t.cargar === null || t.cargar === undefined ? contados : Number(t.cargar)) + (enRepetidas[nombre] || 0);
      if (aCargar >= contados) return;
      repartoQuitados_(filaDe[nombre], nombre, contados - aCargar).forEach(function (p) {
        const sob = CAMPOS_SOBRESTOCK_.find(function (x) { return x.campo === p.campo; });
        const nave = sob ? sob.nave : p.campo;
        cargar[nave] -= p.palets;
        quitados[nave] += p.palets;
      });
    });
    return cambiado ? { cambiado: true } : { cargar: cargar, quitados: quitados };
  }
  function cargaEditable_() {
    const c = seccion.carga;
    return !!(c && c.origen !== 'definitivo' && seccion.estado !== 'enviado' && Array.isArray(c.lista));
  }
  // { 'NOMBRE TIENDA': true } de las tiendas repartidas entre varios camiones
  // («Dividir…»). Su carga queda fijada como si se hubiera ajustado a mano:
  // si cambia su conteo, hay que revisar el reparto.
  function tiendasDivididas_() {
    const res = {};
    const c = seccion.carga;
    if (!c || !Array.isArray(c.camiones) || c.camiones.length < 2) return res;
    c.camiones.forEach(function (cam) {
      if (cam && cam.parciales) Object.keys(cam.parciales).forEach(function (t) { res[t] = true; });
    });
    return res;
  }
  // { 'NOMBRE TIENDA': palets } de las tiendas ajustadas a mano (o divididas) que siguen en la tabla.
  function ajustesGuardados_() {
    const res = {};
    if (!cargaEditable_()) return res;
    const abiertas = {};
    const divididas = tiendasDivididas_();
    filasCargaActuales_().forEach(function (f) { if (!f.cerrada) abiertas[f.nombre] = true; });
    seccion.carga.lista.forEach(function (t) {
      if (t.cerrada || t.cargar === null || t.cargar === undefined || !abiertas[t.tienda]) return;
      if (Number(t.cargar) !== Number(t.contados) || divididas[t.tienda]) res[t.tienda] = Number(t.cargar);
    });
    return res;
  }
  // { 'NOMBRE TIENDA': {antes, ahora} } de las tiendas ajustadas cuyo conteo ha cambiado.
  function tiendasARevisar_() {
    const res = {};
    if (!cargaEditable_()) return res;
    const guardadas = {};
    const divididas = tiendasDivididas_();
    seccion.carga.lista.forEach(function (t) { guardadas[t.tienda] = t; });
    filasCargaActuales_().forEach(function (f) {
      const g = guardadas[f.nombre];
      if (f.cerrada || !g || g.cerrada) return;
      const antes = Number(g.contados) || 0;
      if ((Number(g.cargar) !== antes || divididas[f.nombre]) && f.contados !== antes) res[f.nombre] = { antes: antes, ahora: f.contados };
    });
    return res;
  }
  // Carga que saldría ahora en el email: la ajustada donde la hay, lo contado en el resto.
  function listaCargaEfectiva_() {
    const ajustes = ajustesGuardados_();
    return filasCargaActuales_().map(function (f) {
      if (f.cerrada) return { tienda: f.nombre, cerrada: true };
      return { tienda: f.nombre, contados: f.contados, cargar: Object.prototype.hasOwnProperty.call(ajustes, f.nombre) ? ajustes[f.nombre] : f.contados, cerrada: false };
    });
  }
  // Camioncito + pastilla "Carga a revisar" de la cabecera.
  function actualizarEstadoCarga_() {
    if (seccion.carga === undefined) return;
    const revisar = Object.keys(tiendasARevisar_()).length > 0;
    actualizarBotonListaCarga_(revisar);
    const fila = header.querySelector('.name-row-datos');
    let badge = header.querySelector('.badge-carga-revisar');
    if (revisar && !badge && fila) {
      badge = document.createElement('span');
      badge.className = 'badge badge-carga-revisar';
      badge.title = 'El conteo ha cambiado después de ajustar la carga';
      badge.innerHTML = '<span class="badge-dot"></span>Carga a revisar';
      fila.appendChild(badge);
    } else if (!revisar && badge) {
      badge.remove();
    }
    pintarEstadoBloqueo_();
  }

  // Línea de badges de previsión / solo lectura: se oculta si no tiene
  // nada, para no dejar hueco. (Las pestañas de carga ya van en la
  // cabecera, debajo de la ubicación.)
  function actualizarFilaMeta_() {
    const meta = header.querySelector('.seccion-header-meta');
    if (!meta) return;
    const badges = header.querySelector('.seccion-header-badges');
    meta.hidden = !(badges && badges.children.length);
  }

  /* ---------------- CARGA AJUSTADA = CONTEO BLOQUEADO ----------------
   * En cuanto hay una carga ajustada (alguna tienda con cargar ≠ contados,
   * o repartida entre camiones), el conteo queda bloqueado para todos
   * (también administradores), y la app enseña por defecto la carga
   * ajustada (con la pestaña "Ver conteo real sin ajustar" para ver lo
   * contado). Solo un administrador o quien tenga «Ajustar carga» puede
   * desbloquearlo con el candado, y hasta entonces tampoco escribe:
   * al desbloquear se borra el ajuste (la carga vuelve a ser lo contado).
   * No hace falta guardar nada nuevo en la base de datos: "bloqueado" es
   * simplemente "hay carga ajustada", así que todos los ordenadores lo ven
   * igual con el autorefresco. */
  // Bloqueado = hay carga guardada (ajustada a mano o de la previsión
  // enviada) y un administrador no la ha desbloqueado después. El
  // servidor lo dice en seccion.carga.desbloqueada (se vuelve a bloquear
  // solo si se ajusta la carga o se envía la previsión otra vez).
  function hayCargaAjustada_() {
    return cargaEditable_() && !seccion.carga.desbloqueada;
  }
  // "un responsable ha ajustado la carga" / "se ha enviado la previsión".
  function motivoBloqueo_() {
    return (seccion.carga && seccion.carga.origen === 'prevision') ? 'se ha enviado la previsión' : 'un responsable ha ajustado la carga';
  }
  // Ficha del modal: motivo, quién y hora del bloqueo.
  function fichaBloqueo_() {
    const c = seccion.carga || {};
    return [['Motivo', tituloBloqueo_()], ['Por', nombreLegible_(c.por)], ['Hora', cuandoBloqueo_()]];
  }
  // Día y hora del bloqueo: "14/12 - 13:25h" (el conteo se puede ajustar un
  // día y mirarse otro). Si el servidor no manda la fecha, solo la hora.
  function cuandoBloqueo_() {
    const c = seccion.carga || {};
    if (!c.hora) return '';
    return (c.fecha ? c.fecha + ' - ' : '') + c.hora + 'h';
  }
  function tituloBloqueo_() {
    return (seccion.carga && seccion.carga.origen === 'prevision') ? 'Previsión enviada' : 'Carga ajustada';
  }
  // Quitar el candado de la carga: administradores y usuarios con el
  // permiso «Ajustar carga» (el servidor lo comprueba igual). Para ellos el
  // candado funciona como para un administrador.
  function puedeDesbloquearCarga_() {
    return tienePermiso('ajustar_carga');
  }
  // Casillas apagadas: con la carga ajustada (o la previsión enviada) lo
  // están para TODOS, también para administradores: para cambiar un número
  // hay que quitar antes el candado (decidido el 28/12/2026).
  function bloqueadoParaMi_() {
    return editable && (hayCargaAjustada_() || ajusteAjeno_());
  }
  // Verificar no cambia los palets (solo pone a 0 las vacías), así que quien
  // puede quitar el candado puede seguir verificando sin desbloquear.
  function verificarBloqueado_() {
    return editable && ((!puedeDesbloquearCarga_() && hayCargaAjustada_()) || ajusteAjeno_());
  }
  // Otra persona tiene ahora abierta la ventana de "Ajustar carga" de esta
  // agrupación: nadie más puede meter palets (el servidor también lo
  // rechaza) hasta que la guarde o la cancele.
  function ajusteAjeno_() {
    return !!(seccion.ajusteEnCurso && !seccion.ajusteEnCurso.mio);
  }
  function quienAjusto_() {
    const c = seccion.carga || {};
    return [c.por, cuandoBloqueo_()].filter(Boolean).join(' · ');
  }
  // Tiendas cuya carga (ajustada, de la previsión o del definitivo ya
  // enviado) no coincide con lo contado: { 'NOMBRE TIENDA': palets }.
  // Es lo que enseñan las pestañas "Carga ajustada / enviada" y "Ver
  // conteo real sin ajustar". Mientras la carga se puede tocar es lo mismo
  // que ajustesGuardados_(); con el definitivo enviado se lee de la carga
  // que se mandó (ahí ya no hay candado: el conteo está archivado).
  function ajustesParaVista_() {
    if (cargaEditable_()) return ajustesGuardados_();
    const res = {};
    const c = seccion.carga;
    if (!c || !Array.isArray(c.lista)) return res;
    const abiertas = {};
    const divididas = tiendasDivididas_();
    filasCargaActuales_().forEach(function (f) { if (!f.cerrada) abiertas[f.nombre] = true; });
    c.lista.forEach(function (t) {
      if (t.cerrada || t.cargar === null || t.cargar === undefined || !abiertas[t.tienda]) return;
      if (Number(t.cargar) !== Number(t.contados) || divididas[t.tienda]) res[t.tienda] = Number(t.cargar);
    });
    return res;
  }
  function esCargaEnviada_() {
    return seccion.estado === 'enviado' || !!(seccion.carga && seccion.carga.origen === 'definitivo');
  }
  function totalCargaAjustada_() {
    const ajustes = ajustesParaVista_();
    return filasCargaActuales_().reduce(function (s, f) {
      if (f.cerrada) return s;
      return s + (Object.prototype.hasOwnProperty.call(ajustes, f.nombre) ? ajustes[f.nombre] : (Number(f.contados) || 0));
    }, 0);
  }
  function totalContadoAhora_() {
    return filasCargaActuales_().reduce(function (s, f) { return s + (f.cerrada ? 0 : (Number(f.contados) || 0)); }, 0);
  }
  let bloqueoPintado_ = null; // último estado de bloqueo aplicado (null = todavía ninguno)
  function pintarEstadoBloqueo_() {
    const hay = hayCargaAjustada_();             // carga ajustada que aún se puede tocar -> candado
    const hayVista = Object.keys(ajustesParaVista_()).length > 0; // lo cargado ≠ lo contado -> pestañas
    const bloqueado = bloqueadoParaMi_();
    // Pestaña: la que haya elegido el usuario; si no ha elegido, la carga
    // (o el conteo real si un administrador lo ha desbloqueado).
    const eleccion = VISTA_CONTEO_REAL_[fecha + '|' + seccion.nombre];
    const verReal = !hayVista || (eleccion !== undefined ? eleccion : !!(seccion.carga && seccion.carga.desbloqueada));

    // Casillas de la tabla real: se apagan solo las que estaban
    // encendidas (y se marcan), para no encender al desbloquear las que
    // estuvieran apagadas por otro motivo (otra nave, doble salida…).
    if (bloqueado) {
      tableWrap.querySelectorAll('input.celda, .btn-cerrar-tienda, .btn-reabrir').forEach(function (el) {
        if (!el.disabled) { el.disabled = true; el.classList.add('bloq-carga'); }
      });
    } else {
      tableWrap.querySelectorAll('.bloq-carga').forEach(function (el) { el.disabled = false; el.classList.remove('bloq-carga'); });
    }
    panel.classList.toggle('carga-bloqueada', bloqueado);
    // Candado en "Acceso rápido a agrupación".
    actualizarMenuRapidoItem_(seccion);

    // Candado de la cabecera (solo si la agrupación aún se puede tocar).
    const candado = header.querySelector('.btn-candado-carga');
    if (candado) {
      const defHoy = definitivoDesbloqueable_();
      candado.hidden = !((hay && editable) || defHoy);
      const quien = quienAjusto_();
      if (defHoy) candado.title = puedeDesbloquearCarga_()
        ? 'Definitivo enviado. Pulsa para desbloquearlo (deshace el envío; solo el mismo día).'
        : 'Definitivo enviado: si hay que cambiar algo, avisa a un responsable.';
      else candado.title = puedeDesbloquearCarga_()
        ? 'Conteo bloqueado: ' + motivoBloqueo_() + (quien ? ' (' + quien + ')' : '') + '. Pulsa para desbloquearlo.'
        : 'Conteo bloqueado: ' + motivoBloqueo_() + (quien ? ' (' + quien + ')' : '') + '.';
    }

    // Aviso encima de la tabla.
    if (editable && ajusteAjeno_()) {
      const aj = seccion.ajusteEnCurso;
      avisoBloqueo.hidden = false;
      avisoBloqueo.classList.add('ajustando');
      avisoBloqueo.innerHTML = SVG_CAMION_AJUSTANDO_ +
        '<span class="aviso-carga-texto"><b>Conteo bloqueado</b> · ' + escapeHtml(nombreLegible_(aj.por || '')) +
        ' está ajustando la carga' + (aj.desde ? ' (desde las ' + escapeHtml(aj.desde) + ')' : '') + '. No se pueden meter palets.</span>' +
        '<span class="aviso-carga-accion">Avisa a un responsable</span>';
    } else if (hay && editable) {
      avisoBloqueo.classList.remove('ajustando');
      const quien = quienAjusto_();
      avisoBloqueo.hidden = false;
      const c = seccion.carga || {};
      avisoBloqueo.innerHTML = SVG_CANDADO_CARGA_ +
        '<span class="aviso-carga-texto"><b>Conteo bloqueado</b> · ' + escapeHtml(tituloBloqueo_()) +
        (c.por ? ' por ' + escapeHtml(nombreLegible_(c.por)) : '') + (c.hora ? ' · ' + escapeHtml(cuandoBloqueo_()) : '') + '</span>' +
        '<span class="aviso-carga-accion">' + (puedeDesbloquearCarga_() ? 'Pulsa el candado para desbloquearlo' : 'Avisa a un responsable') + '</span>';
    } else {
      avisoBloqueo.classList.remove('ajustando');
      avisoBloqueo.hidden = true;
      avisoBloqueo.innerHTML = '';
    }

    // Pestañas "Carga ajustada" / "Ver conteo real sin ajustar".
    const tabs = header.querySelector('.vista-carga-tabs');
    if (tabs) {
      tabs.hidden = !hayVista;
      const etiqueta = tabs.querySelector('[data-vista="ajustada"] .vista-carga-etiqueta');
      // Siempre "Carga ajustada" (antes ponía "Carga enviada" tras enviar la previsión o el definitivo).
      if (etiqueta) etiqueta.textContent = 'Carga ajustada';
      tabs.querySelectorAll('.vista-carga-tab').forEach(function (t) {
        const activa = (t.getAttribute('data-vista') === 'real') === verReal;
        t.classList.toggle('activa', activa);
        t.setAttribute('aria-selected', activa ? 'true' : 'false');
      });
      if (hayVista) {
        tabs.querySelector('[data-vista="ajustada"] .vista-carga-num').textContent = totalCargaAjustada_();
        tabs.querySelector('[data-vista="real"] .vista-carga-num').textContent = totalContadoAhora_();
      }
    }

    // Qué tabla se ve, y el total de palets de la cabecera.
    tableWrap.hidden = !verReal;
    vistaAjustadaWrap.hidden = verReal;
    const badgePalets = header.querySelector('.badge-total-palets');
    if (verReal) {
      vistaAjustadaWrap.innerHTML = '';
      if (badgePalets) { badgePalets.classList.remove('es-ajustada'); badgePalets.removeAttribute('title'); }
      actualizarTotalPalets();
    } else {
      pintarVistaAjustada_();
      const el = header.querySelector('.total-palets-valor');
      if (el) el.textContent = totalCargaAjustada_();
      if (badgePalets) { badgePalets.classList.add('es-ajustada'); badgePalets.title = 'Palets de la carga ' + (esCargaEnviada_() ? 'enviada' : 'ajustada') + ' (contados: ' + totalContadoAhora_() + ')'; }
    }

    actualizarFilaMeta_();

    // Si el bloqueo ha cambiado, el botón VERIFICAR CONTEO también.
    if (bloqueoPintado_ !== null && bloqueoPintado_ !== bloqueado) pintarVerificaciones_();
    bloqueoPintado_ = bloqueado;
    pintarAvisoCargaNoAjustada_();
  }

  // Aviso en rojo "CARGA NO AJUSTADA POR UN RESPONSABLE" (en el sitio de
  // las pestañas de carga): sale cuando TODAS las naves están verificadas
  // pero nadie ha guardado la carga del camión (ni ajuste ni previsión),
  // y aún no se ha enviado el definitivo. Si un administrador desbloqueó
  // la carga, cuenta como no ajustada.
  function pintarAvisoCargaNoAjustada_() {
    const aviso = header.querySelector('.aviso-carga-no-ajustada');
    if (!aviso) return;
    const v = seccion.verificaciones || {};
    const todasVerificadas = NAVES_CONTEO.every(function (n) { return !!v[n.campo]; });
    const c = seccion.carga;
    const hayCarga = !!(c && !c.desbloqueada);
    aviso.hidden = !(todasVerificadas && !hayCarga && seccion.estado !== 'enviado' && !seccion.previsionEnviada);
  }

  // Copia de solo lectura de la tabla real con los números de la carga
  // ajustada. Lo que se quita en cada tienda se reparte en el orden de
  // siempre: primero PTA, luego CART. y por último 60. Si al ajustar se
  // eligió quitar palets de SOBRESTOCK (carga.lista[].quitarSobrestock),
  // esos salen antes de las casillas de sobrestock (mismo orden) y el
  // resto de las normales; si no quedan normales, del sobrestock que
  // quede. Las casillas que cambian salen en azul (con lo contado al
  // pasar el ratón).
  // Globo rojo en la esquina de la casilla ajustada con los palets que se
  // quitan de esa nave ("−2"). Va montado encima de la esquina (no ocupa
  // sitio): la casilla y la fila se quedan donde estaban. Si una misma
  // casilla se toca dos veces (normales y luego sobrestock), se suma.
  function marcarQuitados_(inp, q) {
    let wrap = inp.parentNode;
    if (!wrap.classList || !wrap.classList.contains('celda-ajuste-wrap')) {
      wrap = document.createElement('span');
      wrap.className = 'celda-ajuste-wrap';
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(inp);
    }
    let globo = wrap.querySelector('.celda-quitado');
    if (!globo) {
      globo = document.createElement('span');
      globo.className = 'celda-quitado';
      globo.setAttribute('data-quitados', '0');
      wrap.appendChild(globo);
    }
    const total = (parseFloat(globo.getAttribute('data-quitados')) || 0) + q;
    globo.setAttribute('data-quitados', total);
    globo.textContent = '\u2212' + total;
    globo.title = total === 1 ? 'Se quita 1 palet' : 'Se quitan ' + total + ' palets';
  }

  function pintarVistaAjustada_() {
    const ajustes = ajustesParaVista_();
    const original = tableWrap.querySelector('table.conteo');
    if (!original) return;
    const tabla = original.cloneNode(true);
    tabla.classList.add('conteo-ajustado');
    // cloneNode no siempre copia lo escrito/calculado en las casillas
    // (solo lo que venía en el HTML): se copia a mano, casilla a casilla.
    const inputsOriginal = original.querySelectorAll('input');
    tabla.querySelectorAll('input').forEach(function (inp, i) { if (inputsOriginal[i]) inp.value = inputsOriginal[i].value; });
    tabla.querySelectorAll('input, button').forEach(function (el) { el.disabled = true; el.tabIndex = -1; });
    // Repetidas: la principal enseña lo suyo y las demás, los palets que se
    // le quitan a ella (en el mismo orden) hasta completar su carga.
    const quitadosDe = {};
    tabla.querySelectorAll('tbody tr').forEach(function (tr) {
      const nombre = tr.getAttribute('data-nombre');
      if (tr.hasAttribute('data-repetida-de')) return;
      if (!nombre || tr.classList.contains('fila-cerrada') || !Object.prototype.hasOwnProperty.call(ajustes, nombre)) return;
      const totalIn = tr.querySelector('input[data-campo="total"]');
      if (!totalIn) return;
      const contados = parseFloat(totalIn.value) || 0;
      const cargar = Number(ajustes[nombre]) || 0;
      const pasosQuitar = repartoQuitados_(tr, nombre, contados - cargar);
      quitadosDe[tr.getAttribute('data-row')] = pasosQuitar.map(function (p) { return { campo: p.campo, palets: p.palets }; });
      pasosQuitar.forEach(function (p) {
        const inp = tr.querySelector('input[data-campo="' + p.campo + '"]');
        const v = parseFloat(inp.value) || 0;
        const q = p.palets;
        inp.value = v - q;
        inp.classList.add('celda-ajustada');
        inp.title = 'Contado: ' + v + ' · se quita' + (q === 1 ? ' 1 palet' : 'n ' + q + ' palets');
        marcarQuitados_(inp, q);
      });
      totalIn.value = cargar;
      const vis = tr.querySelector('input[data-campo="totalVisual"]');
      let totalVisto = cargar;
      if (vis) {
        const antes = vis.value === '' ? contados : (parseFloat(vis.value) || 0);
        totalVisto = antes - (contados - cargar);
        vis.value = totalVisto;
        vis.classList.add('celda-ajustada');
        vis.title = 'Contado: ' + antes + ' · carga ajustada: ' + totalVisto;
      }
      // PESO automático: con los palets que de verdad se cargan.
      const pesoIn = tr.querySelector('input[data-campo="peso"]');
      if (pesoIn && !pesoIn.classList.contains('celda-otra-agencia') && typeof PESO_PALET_KG !== 'undefined') {
        const n = function (c) { const i = tr.querySelector('input[data-campo="' + c + '"]'); return i ? (parseFloat(i.value) || 0) : 0; };
        const kg = (n('c60') + sobrestockDeNave_(tr, 'c60')) * PESO_PALET_KG.c60 +
          (n('pta') + sobrestockDeNave_(tr, 'pta')) * PESO_PALET_KG.pta +
          (n('cart') + sobrestockDeNave_(tr, 'cart')) * PESO_PALET_KG.cart;
        pesoIn.value = kg || '';
      }
      tr.classList.add('fila-ajustada');
    });
    tabla.querySelectorAll('tbody tr[data-repetida-de]').forEach(function (tr) {
      const cargar = Number(ajustes[tr.getAttribute('data-nombre')]) || 0;
      const pasos = quitadosDe[tr.getAttribute('data-repetida-de')] || [];
      tr.querySelectorAll('input[data-campo]').forEach(function (inp) {
        if (!inp.classList.contains('celda-no') && !inp.classList.contains('celda-otra-agencia')) inp.value = '';
      });
      const pone = {};
      let resto = cargar;
      pasos.forEach(function (p) {
        const n = Math.min(resto, p.palets);
        p.palets -= n; resto -= n;
        if (n > 0) pone[p.campo] = (pone[p.campo] || 0) + n;
      });
      ['c60', 'pta', 'cart'].concat(Object.keys(pone)).forEach(function (campo) {
        const inp = tr.querySelector('input[data-campo="' + campo + '"]');
        if (!inp || inp.classList.contains('celda-no') || inp.classList.contains('celda-otra-agencia')) return;
        inp.value = pone[campo] || 0;
        if (pone[campo]) inp.classList.add('celda-ajustada');
      });
      ['total', 'totalVisual'].forEach(function (campo) {
        const inp = tr.querySelector('input[data-campo="' + campo + '"]');
        if (inp) inp.value = cargar;
      });
      if (cargar) tr.classList.add('fila-ajustada');
    });
    // La vista de la carga va "a pelo": sin avisos de límite ni notas
    // debajo del TOTAL (eso se ve en "Ver conteo real sin ajustar").
    tabla.querySelectorAll('tbody tr').forEach(function (tr) { tr.classList.remove('fila-aviso', 'fila-alerta'); });
    tabla.querySelectorAll('.diff-nota').forEach(function (n) { n.textContent = ''; n.className = 'diff-nota'; });
    vistaAjustadaWrap.innerHTML = '';
    vistaAjustadaWrap.appendChild(tabla);
    // Las cabeceras de ruta ("8P MAX. POR RUTA ... — 10/8") venían copiadas
    // de la tabla real, con la suma de lo contado. Se recalculan aquí con
    // los TOTAL ya ajustados, para que el chip diga lo que de verdad se
    // carga en esa ruta (y su color: rojo solo si la carga ajustada se pasa).
    attachValidacionGrupos(vistaAjustadaWrap);
    // Tiendas de otra agrupación que van en este camión.
    const panelVista = vistaAjustadaWrap.closest('.seccion-panel');
    if (panelVista) pintarFilasOtraAgrupacion_(panelVista, vistaAjustadaWrap);
  }

  // Candado: el administrador o quien tenga «Ajustar carga» desbloquea (con
  // confirmación); el resto solo ve quién lo bloqueó.
  // Con el definitivo ya enviado HOY, el mismo candado sirve para
  // desbloquearlo (lo que antes hacía la papelera "Deshacer envío"):
  // se quita la marca de enviado y se recuperan los datos para editar.
  function definitivoDesbloqueable_() {
    return seccion.estado === 'enviado' && !!esHoy;
  }
  function desbloquearDefinitivo_() {
    const titulo = parsearNombreAgrupacion(seccion.nombre).titulo;
    if (!puedeDesbloquearCarga_()) {
      mostrarModalCandado_({
        titulo: 'Conteo bloqueado', agrupacion: titulo, fechaTexto: formatearFechaLarga(fecha),
        ficha: [['Motivo', 'Definitivo enviado'], ['Por', nombreLegible_(seccion.enviadoPor)], ['Hora', seccion.horaEnvio]],
        nota: 'Si hay que cambiar algo, avisa a un responsable.'
      });
      return;
    }
    mostrarModalCandado_({
      abierto: true, titulo: '¿Desbloquear el definitivo?', agrupacion: titulo, fechaTexto: formatearFechaLarga(fecha),
      ficha: [['Motivo', 'Definitivo enviado'], ['Por', nombreLegible_(seccion.enviadoPor)], ['Hora', seccion.horaEnvio]],
      puntos: [
        'Se deshace el envío del definitivo y se recuperan los números para poder corregirlos.',
        'El email que ya recibió la agencia no se puede recuperar.',
        'Si había carga ajustada, se borra, y los operarios podrán volver a tocar el conteo.'
      ],
      nota: 'Solo se puede hacer el mismo día en que se envió.',
      onConfirmar: function () {
        const candado = header.querySelector('.btn-candado-carga');
        if (candado) candado.disabled = true;
        mostrarModalCargando('Desbloqueando el definitivo…');
        llamarApi_('deshacerEnvioSeccion', [dia, seccion.nombre, fecha])
          .then(function () {
            // Sin el definitivo, quedaría bloqueado por la previsión o la
            // carga ajustada: se desbloquea también.
            return llamarApi_('desbloquearCarga', [dia, seccion.nombre, fecha]).catch(function () { return null; });
          })
          .then(function () {
            if (candado) candado.disabled = false;
            delete VISTA_CONTEO_REAL_[fecha + '|' + seccion.nombre];
            cerrarModal();
            mostrarToast('Definitivo desbloqueado');
            cargarConteoDia();
            cargarCalendario();
          })
          .catch(function (err) {
            if (candado) candado.disabled = false;
            cerrarModal();
            mostrarErrorServidor(err);
          });
      }
    });
  }
  function pulsarCandado_() {
    if (definitivoDesbloqueable_()) { desbloquearDefinitivo_(); return; }
    if (!hayCargaAjustada_()) return;
    const titulo = parsearNombreAgrupacion(seccion.nombre).titulo;
    const quien = quienAjusto_();
    if (!puedeDesbloquearCarga_()) {
      mostrarModalCandado_({
        titulo: 'Conteo bloqueado', agrupacion: titulo, fechaTexto: formatearFechaLarga(fecha),
        ficha: fichaBloqueo_(),
        nota: 'Si hay que cambiar algo, avisa a un responsable.'
      });
      return;
    }
    const esPrevision = seccion.carga && seccion.carga.origen === 'prevision';
    mostrarModalCandado_({
      abierto: true, titulo: '¿Desbloquear el conteo?', agrupacion: titulo, fechaTexto: formatearFechaLarga(fecha),
      ficha: fichaBloqueo_(),
      puntos: [
        'Se podrá volver a corregir el conteo.',
        esPrevision
          ? 'La previsión ya enviada no se deshace: el email ya salió. Si había carga ajustada, se borra.'
          : 'Se borra la carga ajustada, con sus camiones y matrículas, y se vuelve a ver el conteo real (' + totalContadoAhora_() + ' palets).',
        'Si se vuelve a ajustar la carga o a enviar la previsión, se bloquea otra vez.'
      ],
      onConfirmar: desbloquearCarga_
    });
  }
  // Desbloquear (administradores o permiso «Ajustar carga»; el servidor lo comprueba): borra la
  // carga ajustada si la hay y apunta el desbloqueo. Todos los ordenadores
  // lo ven con el autorefresco (seccion.carga.desbloqueada).
  function desbloquearCarga_() {
    mostrarModalCargando('Desbloqueando el conteo…');
    llamarApi_('desbloquearCarga', [dia, seccion.nombre, fecha])
      .then(function (carga) {
        seccion.carga = carga || null;
        delete VISTA_CONTEO_REAL_[fecha + '|' + seccion.nombre];
        actualizarEstadoCarga_();
        refrescarFacturacion_();
        if (hayVinculadas_) refrescarConteoDiaTrasEnvio_();
        cerrarModal();
        mostrarToast('Conteo desbloqueado: ya se ve el conteo real');
      })
      .catch(function (err) {
        cerrarModal();
        mostrarErrorServidor(err);
      });
  }
  function infoCargaParaModal_() {
    const c = seccion.carga;
    return c ? { tipo: c.origen, hora: c.hora, enviadoPor: c.por, lista: c.lista, camiones: c.camiones || null } : null;
  }
  // Camiones (matrícula, remolque y tiendas) de la carga vigente, si la hay.
  // Sin carga todavía: la matrícula puesta sin ajustar (seccion.matriculas).
  function camionesCarga_() {
    const c = seccion.carga;
    if (c) return Array.isArray(c.camiones) ? c.camiones : null;
    return Array.isArray(seccion.matriculas) ? seccion.matriculas : null;
  }
  // Click en el camioncito (servidor nuevo). sinAviso: no sacar la ventanita
  // de "¿ajustar ahora?" (al volver de poner la matrícula).
  function abrirCarga_(sinAviso) {
    const titulo = parsearNombreAgrupacion(seccion.nombre).titulo;
    const fechaTexto = formatearFechaLarga(fecha);
    const c = seccion.carga;
    const revisar = tiendasARevisar_();
    const hayRevisar = Object.keys(revisar).length > 0;
    const puede = puedeAjustarCarga_();
    // A revisar: se abre directamente en edición para verificarla.
    if (puede && hayRevisar) {
      abrirAjustarCarga_(null, null);
      return;
    }
    // Siempre se abre como la ven los flejadores (solo lectura). Con el
    // permiso "Ajustar carga" sale además el lápiz al lado de la X para
    // pasar a editarla y guardarla.
    // Carga ajustada sin enviar: se enseña con lo contado AHORA (la que
    // saldría en el email). Previsión/Definitivo: lo que se mandó.
    let info = infoCargaParaModal_();
    if (info && info.tipo === 'ajuste' && seccion.estado !== 'enviado') info.lista = listaCargaEfectiva_();
    // Nadie la ha ajustado todavía: se enseña lo contado (con o sin permiso),
    // con la etiqueta "CARGA SIN AJUSTAR POR UN RESPONSABLE".
    if (!info && seccion.estado !== 'enviado') info = { tipo: 'contado', lista: listaCargaEfectiva_(), camiones: camionesCarga_() };
    const onEditar = puede ? function () { abrirAjustarCarga_(null, null, true); } : null;
    // Con el permiso "Ajustar carga" se puede poner o cambiar la
    // matrícula/remolque en cualquier momento (sin ajustar la carga, sin
    // tocar palets y sin bloquear el conteo), también con el definitivo enviado.
    const onMatriculas = (info && tienePermiso('ajustar_carga') && ((c && c.origen === 'definitivo') || puede))
      ? function (camiones) { abrirMatriculas_(camiones, info.tipo); } : null;
    // Límite de palets de cada tienda (ya resuelto: el de ese día o el general).
    const limites = {};
    filasCargaActuales_().forEach(function (f) { if (!f.cerrada) limites[f.nombre] = f.limite; });
    const navesInfo = info ? navesDeLista_(info.lista) : null;
    if (info) info.lista = listaRepartida_(info.lista);
    mostrarModalListaCarga(info, titulo, fechaTexto, {
      revisar: revisar,
      limites: limites,
      naves: navesInfo,
      // Tiendas de otra agrupación que van en este camión.
      otras: otrasAgrupacionDia_(fecha).filter(function (o) { return o.destino === seccion.nombre; }),
      soloLectura: !puede && !(c && c.origen === 'definitivo') && seccion.estado !== 'enviado',
      onEditar: onEditar,
      onMatriculas: onMatriculas
    });
    // Sin ajustar todavía y con permiso: ventanita encima preguntando si
    // se quiere ajustar (solo se quita con sus botones o con Escape).
    if (puede && info && info.tipo === 'contado' && !sinAviso) mostrarAvisoCargaSinAjustar(onEditar);
  }
  // Matrícula/remolque sin ajustar la carga (o con el definitivo ya
  // enviado). Al guardar o cancelar se vuelve a la lista de carga.
  function abrirMatriculas_(camiones, tipo) {
    // Mientras otra persona ajusta la carga no se tocan las matrículas: al
    // guardar su ajuste se quedarían las que tenía ella y se perderían
    // estas. El servidor también lo comprueba al guardar.
    if (ajusteAjeno_()) {
      const aj = seccion.ajusteEnCurso;
      mostrarAvisoAjusteCargaOcupado_(seccion.nombre, aj, nombreLegible_(aj.por || 'Otra persona') + ' está ajustando la carga de ' +
        parsearNombreAgrupacion(seccion.nombre).titulo + (aj.desde ? ' desde las ' + aj.desde : '') +
        '. No se pueden poner ni cambiar matrículas hasta que termine.');
      return;
    }
    mostrarModalMatriculasDefinitivo({
      titulo: parsearNombreAgrupacion(seccion.nombre).titulo,
      fechaTexto: formatearFechaLarga(fecha),
      camiones: camiones,
      tipo: tipo,
      onCancelar: function () { abrirCarga_(true); },
      onGuardar: function (lista) {
        mostrarModalCargando('Guardando la matrícula…');
        llamarApi_('guardarMatriculasCarga', [dia, seccion.nombre, fecha, lista])
          .then(function (res) {
            if (res) {
              seccion.carga = res.carga || null;
              seccion.matriculas = res.matriculas || null;
            }
            panel._firma = '';
            actualizarEstadoCarga_();
            mostrarToast('Matrícula guardada');
            abrirCarga_(true);
          })
          .catch(function (err) {
            cerrarModal();
            const msg = (err && err.message) || '';
            if (/permiso/i.test(msg)) mostrarModalSinPermiso();
            else if (/está ajustando la carga/i.test(msg)) mostrarAvisoAjusteCargaOcupado_(seccion.nombre, {}, msg);
            else mostrarErrorServidor(err);
          });
      }
    });
  }
  // Modal editable. tipoEnvio: 'prevision'|'definitivo' si se abre en mitad
  // de un envío (entonces alTerminar sigue con el envío tras guardar).
  // desdeLapiz: se ha entrado con el lápiz de la vista de solo lectura;
  // al guardar o cancelar se vuelve a esa vista.
  // Antes de abrir la ventana de ajustar: se "coge" la agrupación en el
  // servidor (mientras esté abierta nadie más puede meter palets) y se
  // traen los números actuales del servidor para que la carga salga con
  // todo lo contado. Si otra persona ya la está ajustando, se avisa.
  function abrirAjustarCarga_(tipoEnvio, alTerminar, desdeLapiz) {
    mostrarModalCargando('Preparando la carga…');
    llamarApi_('empezarAjusteCarga', [dia, seccion.nombre, fecha])
      .then(function (res) {
        if (res && res.ocupado) { mostrarAvisoAjusteCargaOcupado_(seccion.nombre, res); return; }
        vigilarAjusteCarga_(dia, seccion.nombre, fecha);
        // Lo que tenga sin guardar quien ajusta se guarda primero.
        autoguardarSeccion(function (ok) {
          if (!ok) { pararAjusteCarga_(); return; }
          llamarApi_('getConteoDia', [fecha])
            .then(function (data) {
              const sec = data && data.secciones && data.secciones.find(function (x) { return x.nombre === seccion.nombre; });
              if (sec) actualizarCasillasDesdeServidor_(sec);
            })
            .catch(function () { /* si falla, se ajusta con lo que hay en pantalla */ })
            .then(function () { abrirAjustarCargaDirecto_(tipoEnvio, alTerminar, desdeLapiz); });
        });
      })
      .catch(function (err) {
        cerrarModal();
        if (err && /permiso/i.test(err.message || '')) mostrarModalSinPermiso();
        else mostrarErrorServidor(err);
      });
  }
  // Pone en la tabla los números que tiene ahora el servidor (lo que hayan
  // metido otros mientras esta pantalla no se refrescaba).
  function actualizarCasillasDesdeServidor_(sec) {
    (sec.tiendas || []).forEach(function (t) {
      const tr = tableWrap.querySelector('tr[data-row="' + t.row + '"]');
      if (!tr) return;
      ['c60', 'pta', 'cart', 'viernes', 'casillaDomingo'].concat(CAMPOS_SOBRESTOCK_.map(function (x) { return x.campo; })).forEach(function (campo) {
        const input = tr.querySelector('input[data-campo="' + campo + '"]');
        if (!input || input.getAttribute('data-forzado') === '1') return;
        const v = t[campo] === null || t[campo] === undefined ? '' : String(t[campo]);
        if (v === 'NO' || input.value === 'NO') return;
        input.setAttribute('data-original', v); // es lo que hay en el servidor
        if (input.value === v) return;
        input.value = v;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
  }
  function abrirAjustarCargaDirecto_(tipoEnvio, alTerminar, desdeLapiz) {
    const ajustes = ajustesGuardados_();
    const revisar = tiendasARevisar_();
    const filas = filasCargaActuales_().map(function (f) {
      if (f.cerrada) return f;
      return Object.assign({}, f, {
        cargar: Object.prototype.hasOwnProperty.call(ajustes, f.nombre) ? ajustes[f.nombre] : f.contados,
        quitarSobrestock: Object.prototype.hasOwnProperty.call(ajustes, f.nombre) ? quitarSobrestockCarga_(f.nombre) : 0,
        cambio: revisar[f.nombre] || null
      });
    });
    mostrarModalAjustarCarga({
      titulo: parsearNombreAgrupacion(seccion.nombre).titulo,
      tituloCompleto: seccion.nombre,
      fechaTexto: formatearFechaLarga(fecha),
      filas: filas,
      // «↪ Otra agrupación»: a qué agrupaciones del día se pueden mandar
      // palets y lo que ya se mandaba desde esta.
      agrupacionesDestino: destinosOtraAgrupacion_(seccion.nombre, fecha),
      otrasGuardadas: otrasAgrupacionDia_(fecha).filter(function (o) { return o.origen === seccion.nombre; }),
      carga: seccion.carga,
      camiones: camionesCarga_(),
      tipoEnvio: tipoEnvio,
      desdeLapiz: !!desdeLapiz,
      onCancelar: desdeLapiz ? abrirCarga_ : null,
      onGuardar: function (cargas, camiones, quitarSobrestock, otras) {
        // Palets de sobrestock que se quitan de cada tienda: viajan en la
        // misma llamada (guardar_carga_ajustada_v2 los apunta en la lista).
        if (quitarSobrestock && Object.keys(quitarSobrestock).length) cargas = Object.assign({}, cargas, { __quitarSobrestock: quitarSobrestock });
        guardarCarga_(cargas, camiones, function (ok) {
          if (!ok) return;
          // Después de la carga, lo que sale por otra agrupación.
          guardarOtrasAgrupacion_(otras || [], function (ok2) {
            if (!ok2) return;
            if (alTerminar) { alTerminar(); return; }
            cerrarModal();
            if (desdeLapiz) abrirCarga_();
            mostrarToast('Carga guardada');
          });
        });
      }
    });
  }
  // Guarda lo que esta agrupación manda por otras (sustituye lo de antes).
  // Si el servidor aún no tiene esta opción, o no hay nada ni había nada,
  // no se llama.
  function guardarOtrasAgrupacion_(otras, done) {
    const data = ESTADO.datosDiaActual;
    const hayFuncion = data && data.fecha === fecha && Array.isArray(data.otrasAgrupacion);
    const habia = otrasAgrupacionDia_(fecha).some(function (o) { return o.origen === seccion.nombre; });
    if (!hayFuncion || (!otras.length && !habia)) { done(true); return; }
    llamarApi_('guardarPaletsOtraAgrupacion', [dia, seccion.nombre, fecha, otras])
      .then(function (lista) {
        if (ESTADO.datosDiaActual && ESTADO.datosDiaActual.fecha === fecha) ESTADO.datosDiaActual.otrasAgrupacion = Array.isArray(lista) ? lista : [];
        pintarPastillasOtraAgrupacion_();
        done(true);
      })
      .catch(function (err) {
        cerrarModal();
        mostrarErrorServidor(err);
        done(false);
      });
  }
  // Guarda primero el conteo (para que el servidor vea lo mismo que hay en
  // pantalla) y después la carga, con sus camiones (matrícula, remolque y
  // tiendas de cada uno; [] = sin camiones).
  function guardarCarga_(cargas, camiones, done) {
    mostrarModalCargando('Guardando la carga del camión…');
    // Las naves (60 / PTA / CART.) que todavía no están verificadas quedan
    // verificadas por quien ajusta la carga: como al verificar a mano, sus
    // casillas vacías se ponen a 0 (se guardan con el conteo, justo antes
    // de la carga). Las ya verificadas no se tocan: ni sus números ni
    // quién las verificó.
    const navesSinVerificar = NAVES_CONTEO.filter(function (n) { return !(seccion.verificaciones || {})[n.campo]; });
    try {
      navesSinVerificar.forEach(function (n) {
        vaciasDeCampo_(n.campo).inputs.forEach(function (input) {
          input.value = '0';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
      });
    } catch (err) {
      console.error(err);
    }
    autoguardarSeccion(function (ok) {
      if (!ok) { cerrarModal(); done(false); return; }
      llamarApi_('guardarCargaAjustada', [dia, seccion.nombre, fecha, cargas, camiones || []])
        .then(function (carga) {
          seccion.carga = carga || null;
          // La matrícula puesta sin ajustar ya va dentro de la carga.
          seccion.matriculas = null;
          // Carga recién guardada: se vuelve a ver la carga ajustada (si la hay).
          delete VISTA_CONTEO_REAL_[fecha + '|' + seccion.nombre];
          // Al ajustar la carga, el servidor deja verificadas por quien la
          // ajusta las naves que faltaban (las que ya lo estaban conservan
          // a quien las verificó) y cierra los avisos de "cambiado tras
          // verificar". Se refleja ya en pantalla sin esperar al
          // autorefresco.
          const ahoraVerif = new Date();
          const horaVerif = pad2(ahoraVerif.getHours()) + ':' + pad2(ahoraVerif.getMinutes());
          seccion.verificaciones = seccion.verificaciones || {};
          NAVES_CONTEO.forEach(function (n) {
            if (seccion.verificaciones[n.campo]) return;
            seccion.verificaciones[n.campo] = { usuario: SESSION_USUARIO || '', nombre: SESSION_NOMBRE || SESSION_USUARIO || '', hora: horaVerif };
          });
          seccion.cambiosVerif = {};
          panel._firma = '';
          pintarVerificaciones_();
          actualizarEstadoCarga_();
          // «Facturar» depende de que haya carga ajustada: se refresca ya,
          // sin tener que recargar el cuadrante.
          refrescarFacturacion_();
          // Lo que carga esta se descuenta de las otras agrupaciones.
          if (hayVinculadas_) refrescarConteoDiaTrasEnvio_();
          done(true);
        })
        .catch(function (err) {
          cerrarModal();
          if (err && /permiso/i.test(err.message || '')) mostrarModalSinPermiso();
          else mostrarErrorServidor(err);
          done(false);
        });
    });
  }

  // Notas/instrucciones de carga escritas en la propia hoja de Excel
  // (ej. "1 CAMIÓN 33 P. + ... TODOS LOS LUNES"). De solo lectura.
  if (seccion.notasCarga && seccion.notasCarga.length) {
    const cargaWrap = document.createElement('div');
    cargaWrap.className = 'seccion-notas-carga';
    seccion.notasCarga.forEach(function (texto) {
      cargaWrap.appendChild(crearNotaCargaChip(texto));
    });
    panel.appendChild(cargaWrap);
  }

  // Observaciones manuales guardadas para esta agrupación (hoja Observaciones), sí se pueden borrar.
  if (seccion.notas && seccion.notas.length) {
    const notasWrap = document.createElement('div');
    notasWrap.className = 'seccion-notas';
    seccion.notas.forEach(function (n) { notasWrap.appendChild(crearNotaChip(n)); });
    panel.appendChild(notasWrap);
  }

  const body = document.createElement('div');
  body.className = 'seccion-body';

  // Columna lateral: solo se muestra si hay una lista de "quitar en este
  // orden" que mostrar; ya no aloja botones (Guardar / Enviar), que ahora
  // viven en la cabecera.
  let acciones = null;
  if (seccion.ordenRetirada && seccion.ordenRetirada.length) {
    acciones = document.createElement('div');
    acciones.className = 'seccion-acciones';
    const ordenWrap = document.createElement('div');
    ordenWrap.className = 'orden-retirada';
    ordenWrap.innerHTML =
      '<div class="orden-retirada-titulo">Quitar en este orden</div>' +
      '<ol>' + seccion.ordenRetirada.map(function (o) { return '<li>' + escapeHtml(quitarCodigoTienda(quitarMarcadorNombre(o))) + '</li>'; }).join('') + '</ol>';
    acciones.appendChild(ordenWrap);
    body.appendChild(acciones);
  }

  const tablaCol = document.createElement('div');
  tablaCol.className = 'seccion-tabla-col';
  const tableWrap = document.createElement('div');
  tableWrap.className = 'table-wrap';
  // Nombres de las tiendas de cada grupo (para mostrarlos juntos una sola
  // vez en la fila-cabecera, en vez de repetir la nota en cada tienda).
  const nombresPorGrupo = {};
  seccion.tiendas.forEach(function (t) {
    if (!t.notaGrupoId) return;
    if (!nombresPorGrupo[t.notaGrupoId]) nombresPorGrupo[t.notaGrupoId] = [];
    nombresPorGrupo[t.notaGrupoId].push(t.nombre);
  });

  // Las tiendas de un mismo grupo de palets se pintan juntas (ver
  // juntarGruposDePalets en conteos-badges.js), aunque en la plantilla haya
  // otras tiendas en medio.
  const tiendasEnOrden = juntarGruposDePalets(seccion.tiendas);
  const filasHtml = tiendasEnOrden.map(function (t, i) {
    const anterior = tiendasEnOrden[i - 1];
    const siguiente = tiendasEnOrden[i + 1];
    const esPrimeraDeGrupo = !!t.notaGrupoId && (!anterior || anterior.notaGrupoId !== t.notaGrupoId);
    const esUltimaDeGrupo = !!t.notaGrupoId && (!siguiente || siguiente.notaGrupoId !== t.notaGrupoId);
    const headerHtml = esPrimeraDeGrupo ? filaGrupoHeaderHtml(t, nombresPorGrupo[t.notaGrupoId], seccion.tienePeso, seccion.tieneCExpress, seccion.tieneSobrestock, seccion.tieneViernes, seccion.tieneCasillaDomingo) : '';
    return headerHtml + filaHtml(t, esPrimeraDeGrupo, esUltimaDeGrupo, seccion.tienePeso, seccion.tieneCExpress, seccion.tieneSobrestock, seccion.tieneViernes, seccion.tieneCasillaDomingo);
  }).join('');
  // Con SOBRESTOCK, la cabecera va en dos líneas: "SOBRESTOCK" encima de
  // sus tres casillas (60 / PTA / CART.) y el resto de columnas ocupan las
  // dos líneas (rowspan).
  const rs = seccion.tieneSobrestock ? ' rowspan="2"' : '';
  const thRs = function (html) { return rs ? html.replace(/^<th/, '<th' + rs) : html; };
  tableWrap.innerHTML =
    '<table class="conteo"><thead><tr>' +
    '<th class="th-nombre"' + rs + '>Tienda</th><th' + rs + '>Límite</th>' +
    (seccion.tieneViernes ? '<th class="th-viernes"' + rs + '>VIERNES</th>' : '') +
    (seccion.tieneCasillaDomingo ? '<th class="th-domingo"' + rs + '>DOMINGO</th>' : '') +
    NAVES_CONTEO.map(function (n) { return thRs(thCampoNave_(n.campo, n.etiqueta)); }).join('') +
    (seccion.tienePeso ? '<th' + rs + '>PESO</th>' : '') +
    (seccion.tieneCExpress ? '<th' + rs + '>C.EXPRESS</th>' : '') +
    (seccion.tieneSobrestock ? '<th class="th-sobrestock" colspan="3">SOBRESTOCK</th>' : '') +
    // PDTE y TOTAL, a la derecha del todo (TOTAL el último).
    '<th' + rs + '>PDTE</th><th class="th-total"' + rs + '>TOTAL</th>' +
    '<th' + rs + '></th>' +
    '</tr>' +
    (seccion.tieneSobrestock
      ? '<tr>' + CAMPOS_SOBRESTOCK_.map(function (x) {
          const bloqueada = !puedeEditarCampoConteo_(x.nave);
          return '<th class="th-sobrestock th-sobrestock-nave' + (bloqueada ? ' th-nave-bloqueada' : '') + '"' +
            (bloqueada ? ' title="Solo lectura: sobrestock de otra nave"' : '') + '>' + escapeHtml(x.etiqueta) + '</th>';
        }).join('') + '</tr>'
      : '') +
    '</thead><tbody>' + filasHtml + '</tbody></table>';
  if (!editable) {
    // Fecha demasiado antigua (2+ días atrás) o ya enviada: se puede
    // consultar, pero no modificar nada de esta agrupación.
    tableWrap.querySelectorAll('input.celda, input.celda-total').forEach(function (input) { input.disabled = true; });
    tableWrap.querySelectorAll('.btn-cerrar-tienda, .btn-reabrir, input.celda-no').forEach(function (btn) { btn.disabled = true; });
  }
  if (editable && restringidoANave_()) {
    // Operario con nave: las columnas de las otras naves se ven, pero no
    // se pueden tocar (tampoco forzar un "NO" de otra nave). El backend
    // (guardar_conteo) conserva además lo guardado en esas columnas
    // aunque llegara otra cosa.
    NAVES_CONTEO.forEach(function (n) {
      if (puedeEditarCampoConteo_(n.campo)) return;
      tableWrap.querySelectorAll('tbody input[data-campo="' + n.campo + '"]').forEach(function (input) {
        input.disabled = true;
        input.classList.add('celda-bloqueada-nave');
        input.title = 'Solo lectura: columna de la nave ' + n.nave;
      });
      const sob = CAMPOS_SOBRESTOCK_.find(function (x) { return x.nave === n.campo; });
      if (sob) tableWrap.querySelectorAll('tbody input[data-campo="' + sob.campo + '"]').forEach(function (input) {
        input.disabled = true;
        input.classList.add('celda-bloqueada-nave');
        input.title = 'Solo lectura: sobrestock de la nave ' + n.nave;
      });
    });
  }
  // Aviso "conteo bloqueado" y tabla de la CARGA AJUSTADA (solo lectura,
  // copia de la tabla real con los números de la carga). La tabla real
  // (tableWrap) sigue siempre en el DOM aunque esté oculta: es la que se
  // guarda, la que leen los envíos, el PDF y el Excel.
  const avisoBloqueo = document.createElement('div');
  avisoBloqueo.className = 'aviso-carga-bloqueada';
  avisoBloqueo.hidden = true;
  const vistaAjustadaWrap = document.createElement('div');
  vistaAjustadaWrap.className = 'table-wrap tabla-ajustada-wrap';
  vistaAjustadaWrap.hidden = true;
  tablaCol.appendChild(avisoBloqueo);
  tablaCol.appendChild(vistaAjustadaWrap);
  tablaCol.appendChild(tableWrap);
  body.appendChild(tablaCol);

  panel.appendChild(body);

  // Total de palets de la agrupación: suma en vivo del TOTAL de cada tienda
  // (no cuenta las tiendas cerradas, que no tienen input de TOTAL). El
  // VIERNES NO entra aquí (no va en la carga): se suma aparte en su propia
  // etiqueta "Viernes: N" de la cabecera. Lo mismo con DOMINGO.
  function actualizarTotalPalets() {
    let suma = 0;
    tableWrap.querySelectorAll('input.celda-total').forEach(function (inp) {
      const v = parseFloat(inp.value);
      if (!isNaN(v)) suma += v;
    });
    const el = header.querySelector('.total-palets-valor');
    if (el) el.textContent = suma;
    const elV = header.querySelector('.total-viernes-valor');
    if (elV) {
      let sumaV = 0;
      tableWrap.querySelectorAll('tr:not([data-repetida-de]) input[data-campo="viernes"]').forEach(function (inp) {
        const v = parseFloat(inp.value);
        if (!isNaN(v)) sumaV += v;
      });
      elV.textContent = sumaV;
    }
    const elD = header.querySelector('.total-domingo-valor');
    if (elD) {
      let sumaD = 0;
      tableWrap.querySelectorAll('tr:not([data-repetida-de]) input[data-campo="casillaDomingo"]').forEach(function (inp) {
        const v = parseFloat(inp.value);
        if (!isNaN(v)) sumaD += v;
      });
      elD.textContent = sumaD;
    }
    return suma;
  }
  const sumaInicialPalets = actualizarTotalPalets();

  // GUARDADO MANUAL: ya no se guarda solo mientras se escribe. En su
  // lugar, cualquier cambio en un input marca la agrupación como "con
  // cambios sin guardar" (botón "Guardar conteo" destacado y con pulso).
  // Los botones "Enviar Previsión" / "Enviar Definitivo" se activan si ya
  // hay algún total guardado para esta agrupación (venga de esta sesión o
  // de una anterior: si al recargar la página ya trae datos, no tiene
  // sentido pedir pulsar "Guardar conteo" otra vez solo para desbloquear
  // el envío). Si después se edita algo, se apagan otra vez hasta el
  // siguiente guardado.
  const btnGuardarConteo = header.querySelector('.btn-header-guardar');
  const spanUltimoGuardado = header.querySelector('.ultimo-guardado');
  let hayCambiosSinGuardar = false;
  let guardandoAhora_ = false; // guardado en vuelo (antes lo indicaba el botón "Guardar conteo" deshabilitado)
  let haGuardadoAlMenosUnaVez = sumaInicialPalets > 0;
  let ultimoGuardadoEn = null; // Date del último guardado con éxito (esta sesión)
  let timerAutoguardadoInactividad_ = null; // ver marcarCambiosSinGuardar_ / RESPALDO POR INACTIVIDAD más abajo
  function refrescarTextoUltimoGuardado_() {
    if (!spanUltimoGuardado || !spanUltimoGuardado.isConnected) return false;
    if (ultimoGuardadoEn) {
      spanUltimoGuardado.textContent = 'Guardado ' + formatearTiempoRelativo_(ultimoGuardadoEn);
      spanUltimoGuardado.title = 'Guardado a las ' + ultimoGuardadoEn.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    }
    return true;
  }
  REFRESCADORES_ULTIMO_GUARDADO_.push(refrescarTextoUltimoGuardado_);
  function actualizarBotonesEnvio_() {
    const bloquear = !haGuardadoAlMenosUnaVez || hayCambiosSinGuardar;
    [header.querySelector('.btn-header-prevision'), header.querySelector('.btn-header-definitivo'), header.querySelector('.btn-header-informatica')].forEach(function (btn) {
      if (!btn) return;
      // Con el Definitivo ya enviado no hay nada que guardar: "Enviar a
      // informática" se puede pulsar directamente.
      if (seccion.estado === 'enviado' && btn.classList.contains('btn-header-informatica')) { btn.disabled = false; return; }
      if (!btn.hasAttribute('data-title-original')) btn.setAttribute('data-title-original', btn.title);
      btn.disabled = bloquear;
      btn.title = bloquear ? (hayCambiosSinGuardar ? 'Guardando el conteo…' : 'Todavía no hay conteo guardado') : btn.getAttribute('data-title-original');
    });
    actualizarMenuEnvios_();
  }
  // Menú del sobre: aviso "Pulsa antes Guardar conteo" si hay alguna
  // opción apagada, y el sobre desaparece si ya no queda ninguna opción.
  function actualizarMenuEnvios_() {
    const menu = header.querySelector('.menu-envios') || (MENU_ENVIOS_ABIERTO_ && MENU_ENVIOS_ABIERTO_.wrap.closest('.seccion-header') === header ? MENU_ENVIOS_ABIERTO_.menu : null);
    const wrap = header.querySelector('.envios-wrap');
    if (!menu || !wrap) return;
    const botones = menu.querySelectorAll('.btn-header-prevision, .btn-header-definitivo, .btn-header-informatica');
    const aviso = menu.querySelector('.menu-envios-aviso');
    if (aviso) {
      aviso.hidden = !Array.prototype.some.call(botones, function (b) { return b.disabled; });
      aviso.textContent = hayCambiosSinGuardar ? 'Guardando el conteo…' : 'Todavía no hay conteo guardado';
    }
    const hayEnviado = !!(seccion.previsionEnviada || seccion.estado === 'enviado');
    wrap.hidden = botones.length === 0 && !hayEnviado && !menu.querySelector('.btn-header-facturar');
    if (wrap.hidden && MENU_ENVIOS_ABIERTO_ && MENU_ENVIOS_ABIERTO_.menu === menu) cerrarMenuEnvios_();
    pintarEstadoSobre_(menu);
  }
  // Estado de los envíos en el sobre: azul si se envió la previsión, verde
  // si se envió el definitivo (manda sobre la previsión), con la marca ✓;
  // quién y cuándo, en el título (al pasar el ratón) y arriba del menú.
  function pintarEstadoSobre_(menu) {
    const btn = header.querySelector('.btn-menu-email');
    if (!btn) return;
    const marca = btn.querySelector('.sobre-marca');
    const caja = menu ? menu.querySelector('.menu-envios-estado') : null;
    const c = seccion.carga;
    const porPrev = (c && c.origen === 'prevision' && c.por) ? nombreLegible_(c.por) : (seccion.previsionEnviadaPor || '');
    const lineas = [];
    if (seccion.estado === 'enviado') {
      lineas.push({ clase: 'definitivo', titulo: 'Definitivo enviado', detalle: [seccion.enviadoPor, seccion.horaEnvio].filter(Boolean).join(' · ') });
    }
    if (seccion.previsionEnviada) {
      lineas.push({ clase: 'prevision', titulo: 'Previsión enviada', detalle: [porPrev, seccion.previsionEnviada].filter(Boolean).join(' · ') });
    }
    btn.classList.remove('sobre-prevision', 'sobre-definitivo');
    if (!lineas.length) {
      if (marca) marca.hidden = true;
      if (caja) { caja.hidden = true; caja.innerHTML = ''; }
      btn.title = 'Enviar por email';
      return;
    }
    btn.classList.add('sobre-' + lineas[0].clase);
    if (marca) marca.hidden = false;
    btn.title = lineas.map(function (l) { return l.titulo + (l.detalle ? ' por ' + l.detalle : ''); }).join('\n');
    if (caja) {
      caja.hidden = false;
      caja.innerHTML = lineas.map(function (l) {
        return '<div class="menu-envios-estado-linea ' + l.clase + '"><strong>' + escapeHtml(l.titulo) + '</strong>' +
          (l.detalle ? '<span>por ' + escapeHtml(l.detalle) + '</span>' : '') + '</div>';
      }).join('');
    }
  }
  function marcarCambiosSinGuardar_() {
    hayCambiosSinGuardar = true;
    if (btnGuardarConteo) {
      btnGuardarConteo.classList.remove('sin-cambios');
      btnGuardarConteo.classList.add('con-cambios');
      btnGuardarConteo.textContent = 'Guardar conteo';
    }
    actualizarBotonesEnvio_();
    // RESPALDO POR INACTIVIDAD: además de guardar al pulsar "Guardar
    // conteo" o al salir de la tabla (ver "focusout" más abajo), si el
    // usuario se queda 3 segundos sin tocar nada (ni escribe, ni hace
    // clic en otro sitio) se guarda solo, por si se queda a medias sin
    // hacer ninguna de las dos cosas. Cada pulsación reinicia el
    // temporizador (debounce), así que mientras se sigue escribiendo no
    // se dispara ningún guardado de más.
    clearTimeout(timerAutoguardadoInactividad_);
    timerAutoguardadoInactividad_ = setTimeout(function () {
      if (!hayCambiosSinGuardar) return; // ya se guardó por otra vía mientras tanto
      autoguardarSeccion();
    }, 3000);
  }
  function marcarTodoGuardado_() {
    hayCambiosSinGuardar = false;
    haGuardadoAlMenosUnaVez = true;
    clearTimeout(timerAutoguardadoInactividad_); // ya no hace falta el respaldo por inactividad: no queda nada pendiente
    if (btnGuardarConteo) {
      btnGuardarConteo.classList.remove('con-cambios');
      btnGuardarConteo.classList.add('sin-cambios');
      btnGuardarConteo.textContent = 'Guardado';
    }
    actualizarBotonesEnvio_();
  }
  // Se llama solo cuando de verdad ha habido una vuelta al servidor con
  // éxito (no en el caso de "Guardar conteo" pulsado sin cambios), para
  // que el "hace X min" refleje guardados reales.
  function marcarGuardadoAhora_() {
    ultimoGuardadoEn = new Date();
    refrescarTextoUltimoGuardado_();
  }
  // "Guardar conteo" siempre se puede pulsar (mientras sea editable),
  // haya o no cambios: si no hay nada nuevo que guardar, no llama al
  // servidor (evita una petición de red innecesaria), pero igualmente
  // deja constancia de que se ha "confirmado" el guardado en esta
  // sesión, que es lo que activa los botones de envío.
  function autoguardarSeccion(onDone) {
    if (!editable) { if (onDone) onDone(false); return; } // por si acaso: no se guarda nada de una agrupación no editable
    if (!hayCambiosSinGuardar) { marcarTodoGuardado_(); if (onDone) onDone(true); return; }
    const tituloAgr_ = parsearNombreAgrupacion(seccion.nombre).titulo;
    const claveAviso_ = 'conteo|' + fecha + '|' + seccion.nombre;
    const avisarNoGuardado_ = function (err) {
      const msg = textoDeError_(err);
      if (msg === '') return; // sesión caducada: ya se avisa al volver al login
      mostrarErrorFijo({
        clave: claveAviso_,
        accion: { texto: 'Guardar ahora', textoHaciendo: 'Guardando…', hacer: reintentarGuardado_ },
        titulo: 'No se ha guardado el conteo',
        donde: tituloAgr_ + ' · ' + formatearFechaLarga(fecha),
        queHaPasado: 'Los números que has escrito siguen en pantalla, pero NO están guardados.',
        pasos: [
          'Pulsa «Guardar ahora» para intentarlo otra vez.',
          'Si vuelve a fallar, no recargues ni cierres la página: perderías lo escrito.',
          'Avisa a un responsable.'
        ],
        error: err
      });
    };
    let filas;
    try {
      filas = recogerFilas(tableWrap);
    } catch (err) {
      // Fallo del programa al leer la tabla: se avisa en vez de no hacer nada.
      console.error(err);
      marcarCambiosSinGuardar_();
      avisarNoGuardado_(err);
      if (onDone) onDone(false);
      return;
    }
    marcarGuardando(panel, true);
    guardandoAhora_ = true;
    if (btnGuardarConteo) btnGuardarConteo.disabled = true;
    llamarApi_('guardarConteo', [dia, filas, fecha, seccion.nombre, hayVinculadas_])
      .then(function (res) {
        confirmarOriginalesConteo_(filas);
        if (res && res.conflictos && res.conflictos.length) avisarConflictosConteo_(res.conflictos);
        marcarGuardando(panel, false);
        guardandoAhora_ = false;
        if (btnGuardarConteo) btnGuardarConteo.disabled = false;
        marcarTodoGuardado_();
        marcarGuardadoAhora_();
        // Si seguía abierto el aviso de "No se ha guardado", ya no vale.
        if (cerrarErrorFijo(claveAviso_)) mostrarToast('Conteo guardado: ' + tituloAgr_);
        // Tiendas que salen también por otra agrupación: se pinta allí ya.
        if (res && res.vinculadas) refrescarConteoDiaTrasEnvio_();
        if (onDone) onDone(true);
      })
      .catch(function (err) {
        marcarGuardando(panel, false);
        guardandoAhora_ = false;
        if (btnGuardarConteo) btnGuardarConteo.disabled = false;
        // El servidor lo rechaza porque la carga está ajustada (o con la
        // previsión enviada) y esta pantalla no se había enterado: se avisa
        // y se pone el día al día con lo guardado, sin dejarlo pendiente.
        if (textoDeError_(err).indexOf('Conteo bloqueado') === 0) {
          marcarTodoGuardado_();
          mostrarErrorFijo({
            titulo: 'Conteo bloqueado',
            donde: tituloAgr_ + ' · ' + formatearFechaLarga(fecha),
            queHaPasado: 'Lo que has escrito NO se ha guardado: la carga de esta agrupación ya está ajustada.',
            pasos: [
              'La pantalla se ha puesto al día con lo que hay guardado.',
              'Si hay que cambiar algo, avisa a un responsable para que lo desbloquee.'
            ],
            error: err
          });
          cargarConteoDia();
          if (onDone) onDone(false);
          return;
        }
        marcarCambiosSinGuardar_(); // el guardado falló: sigue habiendo cambios sin guardar
        avisarNoGuardado_(err);
        if (onDone) onDone(false);
      });
  }
  // Botón "Guardar ahora" del aviso de "No se ha guardado el conteo". Si
  // justo se está reintentando solo (cada 3 s), se espera a ese guardado
  // en vez de mandar otro a la vez.
  function reintentarGuardado_(fin) {
    if (guardandoAhora_) { setTimeout(function () { reintentarGuardado_(fin); }, 200); return; }
    autoguardarSeccion(fin);
  }
  // Alguien había cambiado la misma casilla mientras esta pantalla estaba
  // abierta: se ha guardado lo de aquí, pero se enseña lo que había para
  // poder dejar lo suyo si era lo bueno. Si hay otra ventana abierta
  // (carga, envío…), se espera a que se cierre.
  function avisarConflictosConteo_(conflictos) {
    const ov = document.getElementById('modal-overlay');
    if (ov && getComputedStyle(ov).display !== 'none') {
      setTimeout(function () { avisarConflictosConteo_(conflictos); }, 1000);
      return;
    }
    const box = document.getElementById('modal-box');
    box.classList.remove('ancho', 'peligro', 'usuario-form', 'gestor-obs');
    box.classList.add('medio');
    document.getElementById('modal-title').style.display = '';
    document.getElementById('modal-title').textContent = 'Alguien había cambiado lo mismo que tú';
    document.getElementById('modal-text').style.display = 'block';
    document.getElementById('modal-text').textContent = 'Mientras tenías la pantalla abierta, otra persona cambió estas casillas en ' +
      parsearNombreAgrupacion(seccion.nombre).titulo + '. Se ha guardado lo tuyo. Revisa cuál es el número bueno.';
    document.getElementById('modal-textarea').style.display = 'none';
    const custom = document.getElementById('modal-custom');
    custom.style.display = 'block';
    custom.innerHTML = '<table class="conflictos-conteo"><thead><tr>' +
        '<th>Tienda</th><th>Casilla</th><th>Había puesto</th><th>Tú has puesto</th><th></th></tr></thead><tbody>' +
      conflictos.map(function (c, i) {
        const etiqueta = (naveDeCampo_(c.campo) || {}).etiqueta || c.campo;
        const habia = c.habia === '' ? 'vacío' : c.habia;
        return '<tr>' +
          '<td class="cc-tienda">' + escapeHtml(c.tienda || '') + '</td>' +
          '<td>' + escapeHtml(etiqueta) + '</td>' +
          '<td><b class="cc-num">' + escapeHtml(habia) + '</b><div class="cc-quien">' +
            escapeHtml([c.por ? nombreLegible_(c.por) : '', c.hora || ''].filter(Boolean).join(' · ')) + '</div></td>' +
          '<td><b class="cc-num cc-tuyo">' + escapeHtml(c.puesto === '' ? 'vacío' : c.puesto) + '</b><div class="cc-quien">guardado ahora</div></td>' +
          '<td class="cc-accion"><button type="button" class="cc-dejar" data-i="' + i + '">Dejar ' + (c.habia === '' ? 'vacío' : 'el ' + escapeHtml(c.habia)) + '</button></td>' +
        '</tr>';
      }).join('') + '</tbody></table>';
    document.getElementById('modal-actions').innerHTML = '<button class="modal-confirm" id="modal-confirm-btn">Lo mío está bien</button>';
    ov.style.display = 'flex';
    document.getElementById('modal-confirm-btn').onclick = cerrarModal;
    custom.querySelectorAll('.cc-dejar').forEach(function (btn) {
      btn.onclick = function () {
        const c = conflictos[Number(btn.getAttribute('data-i'))];
        const fila = { row: c.row, c60: '', pta: '', cart: '', cambiados: [c.campo] };
        fila[c.campo] = c.habia;
        btn.disabled = true;
        btn.textContent = 'Guardando…';
        llamarApi_('guardarConteo', [dia, [fila], fecha, seccion.nombre, hayVinculadas_])
          .then(function () {
            const input = tableWrap.querySelector('tr[data-row="' + c.row + '"] input[data-campo="' + c.campo + '"]');
            if (input) {
              input.setAttribute('data-original', c.habia);
              input.value = c.habia;
              input.dispatchEvent(new Event('input', { bubbles: true })); // recalcula totales
            }
            btn.textContent = 'Hecho ✓';
          })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = 'Dejar ' + (c.habia === '' ? 'vacío' : 'el ' + c.habia);
            mostrarErrorServidor(err);
          });
      };
    });
  }
  if (btnGuardarConteo) {
    btnGuardarConteo.onclick = function (e) {
      e.stopPropagation();
      autoguardarSeccion();
    };
  }

  // GUARDADO AUTOMÁTICO AL PERDER EL FOCO: si el usuario termina de tocar
  // una casilla de esta tabla y el foco se va fuera de ella (a otra
  // agrupación, a un botón, o fuera de la página), se guarda solo, sin
  // esperar a que pulse "Guardar conteo" a mano. Si el foco simplemente
  // salta a otra casilla DENTRO de la misma tabla (lo normal al usar
  // Tab o ir campo a campo), no se hace nada todavía: se espera a que de
  // verdad termine con esta agrupación. El botón sigue ahí como respaldo
  // manual y como indicador visual de si queda algo sin guardar.
  tableWrap.addEventListener('focusout', function () {
    if (!editable) return;
    // No nos fiamos solo de e.relatedTarget (en algunos navegadores llega
    // null al hacer clic fuera de la ventana o en un elemento no
    // enfocable), así que se revisa en el siguiente tick dónde ha
    // quedado realmente el foco.
    setTimeout(function () {
      const focoActual = document.activeElement;
      const siguetocandoEstaTabla = focoActual && tableWrap.contains(focoActual);
      if (siguetocandoEstaTabla) return; // saltó a otra casilla de la misma tabla: no hacer nada aún
      if (!hayCambiosSinGuardar) return; // nada pendiente
      autoguardarSeccion();
    }, 0);
  }, true);

  actualizarBotonesEnvio_(); // estado inicial: envío apagado hasta el primer "Guardar conteo" de esta sesión
  marcarOriginalesConteo_(tableWrap); // lo que hay ahora es lo guardado en el servidor
  actualizarEstadoCarga_(); // estado inicial del camioncito (ya con la tabla pintada)

  /** Recalcula EN VIVO (sin esperar a guardar ni a recargar) si esta
   *  agrupación "tiene datos" (pendiente -> en progreso), para que el
   *  borde de la cabecera y el punto de "Acceso rápido a agrupación" se
   *  pongan en naranja nada más empezar a escribir, en vez de solo tras
   *  guardar/enviar o recargar la página. Nunca toca una agrupación ya
   *  enviada (candado). */
  function actualizarEstadoLocalSeccion_() {
    if (seccion.estado === 'enviado') return;
    let tieneDatos = false;
    tableWrap.querySelectorAll('table.conteo tbody tr').forEach(function (tr) {
      if (tr.classList.contains('fila-grupo-header') || tr.classList.contains('fila-cerrada') || tr.classList.contains('fila-sale-excepcion')) return;
      tr.querySelectorAll('input.celda').forEach(function (inp) {
        const v = String(inp.value || '').trim();
        if (v !== '' && v.toUpperCase() !== 'NO') tieneDatos = true;
      });
    });
    const nuevoEstado = tieneDatos ? 'progreso' : 'pendiente';
    if (seccion.estado === nuevoEstado) return;
    seccion.estado = nuevoEstado;
    panel.classList.remove('estado-pendiente', 'estado-progreso');
    panel.classList.add('estado-' + nuevoEstado);
    actualizarMenuRapidoItem_(seccion);
  }

  tableWrap.querySelectorAll('table.conteo tbody tr').forEach(function (tr) {
    if (tr.classList.contains('fila-grupo-header')) {
      return; // fila-resumen del grupo: no es una tienda, no lleva inputs
    }
    if (tr.classList.contains('fila-sale-excepcion')) {
      return; // tienda que hoy sale por otra agrupación: solo un td-colspan informativo, sin inputs
    }
    if (tr.classList.contains('fila-cerrada')) {
      const btnReabrir = tr.querySelector('.btn-reabrir');
      if (btnReabrir) {
        btnReabrir.onclick = function () {
          if (!editable) return;
          const cierreId = tr.getAttribute('data-cierre-id');
          appConfirm('Desbloquear tienda', '¿Quieres desbloquear esta tienda para este día?', function () {
            eliminarObservacionYRecargar(cierreId);
          });
        };
      }
    } else {
      attachCalculoYValidacion(tr);
      attachForzarNo(tr);
      tr.querySelectorAll('input.celda:not(.celda-total):not(.celda-total-visual)').forEach(function (input) {
        input.addEventListener('input', function () {
          marcarCambiosSinGuardar_();
          actualizarTotalPalets();
          actualizarEstadoCarga_();
          actualizarEstadoLocalSeccion_();
          quitarVerificacionLocal_(input.getAttribute('data-campo'));
        });
      });
      const btnCerrar = tr.querySelector('.btn-cerrar-tienda');
      if (btnCerrar) {
        btnCerrar.onclick = function () {
          if (!editable) return;
          const nombreTienda = tr.getAttribute('data-nombre');
          appPrompt('Bloquear tienda', 'Observación que saldrá en el conteo (ej. "TIENDA CERRADA POR INVENTARIO")…', function (texto) {
            guardarObservacionYRecargar({ fecha: fecha, dia: dia, agrupacion: seccion.nombre, tienda: nombreTienda, tipo: 'cierre', texto: texto });
          });
        };
      }
    }
  });

  attachRepetidas(tableWrap);
  attachValidacionGrupos(tableWrap);

  /* ---------- VERIFICAR CONTEO (por nave) ---------- */
  if (!seccion.verificaciones) seccion.verificaciones = {};
  if (!seccion.cambiosVerif) seccion.cambiosVerif = {};

  /** Tiendas de esta agrupación que tienen VACÍA la columna `campo` (sin
   *  contar cerradas, las que hoy salen por otra agrupación ni las
   *  casillas "NO" sin forzar): son las que se pondrán a 0 al verificar. */
  function vaciasDeCampo_(campo) {
    const inputs = [];
    const nombres = [];
    tableWrap.querySelectorAll('table.conteo tbody tr').forEach(function (tr) {
      if (tr.classList.contains('fila-grupo-header') || tr.classList.contains('fila-cerrada') || tr.classList.contains('fila-sale-excepcion')) return;
      const input = tr.querySelector('input[data-campo="' + campo + '"]');
      // "NO" sin forzar y columnas que hoy rellena otra agrupación (doble
      // salida): no se tocan al verificar.
      if (!input || input.classList.contains('celda-no') || input.classList.contains('celda-otra-agencia')) return;
      if (String(input.value).trim() === '') {
        inputs.push(input);
        nombres.push(tr.getAttribute('data-nombre') || '');
      }
    });
    return { inputs: inputs, nombres: nombres };
  }

  /** Si se cambia a mano un número de una columna ya verificada, la
   *  verificación deja de valer (el backend la borra al guardar). Aquí se
   *  quita ya en pantalla, y se marca el panel para que el siguiente
   *  autorefresco lo repinte con lo que diga el servidor. */
  function quitarVerificacionLocal_(campo) {
    if (!campo || !seccion.verificaciones[campo]) return;
    const ver = seccion.verificaciones[campo];
    // Hasta que llegue el detalle real del servidor (siguiente
    // autorefresco), se marca ya como "cambiado tras verificar".
    if (!seccion.cambiosVerif[campo]) {
      seccion.cambiosVerif[campo] = { verificadoPor: ver.nombre || ver.usuario || '', verificadoHora: ver.hora || '', modificadoPor: SESSION_USUARIO || '', hora: '', cambios: [] };
    }
    delete seccion.verificaciones[campo];
    panel._firma = '';
    pintarVerificaciones_();
  }

  /** Pastillas 60 / PTA / CART. junto al nombre, cabeceras de la tabla y
   *  botón VERIFICAR CONTEO, según seccion.verificaciones. */
  function pintarVerificaciones_() {
    const v = seccion.verificaciones || {};
    const pastillas = header.querySelector('.verif-pastillas');
    if (pastillas) {
      pastillas.innerHTML = NAVES_CONTEO.map(function (n) {
        const ver = v[n.campo];
        const cam = !ver && seccion.cambiosVerif[n.campo];
        if (ver) return '<span class="verif-pastilla ok" title="' + escapeAttr(n.nave + ' verificado por ' + (ver.nombre || ver.usuario || '') + ' a las ' + (ver.hora || '')) + '">' + SVG_CHECK_VERIF_ + escapeHtml(n.etiqueta) + '</span>';
        if (cam) return '<button type="button" class="verif-pastilla modificada" data-campo="' + escapeAttr(n.campo) + '" title="' + escapeAttr(n.etiqueta + ': cambiado después de verificar. Pulsa para ver los cambios') + '">' + SVG_AVISO_VERIF_ + escapeHtml(n.etiqueta) + '<span class="ojo-cambios" aria-hidden="true">' + SVG_OJO_ + '</span></button>';
        return '<span class="verif-pastilla" title="' + escapeAttr(n.nave + ': sin verificar') + '">' + escapeHtml(n.etiqueta) + '</span>';
      }).join('');
    }
    // Pastilla naranja (cambiado después de verificar): al pulsarla se abre
    // una ventana con el detalle de lo cambiado. Ya no sale el recuadro
    // amarillo debajo de la cabecera (si quedara uno de antes, se quita).
    if (pastillas) {
      pastillas.querySelectorAll('.verif-pastilla.modificada').forEach(function (btn) {
        btn.onclick = function (e) {
          e.stopPropagation();
          const campo = btn.getAttribute('data-campo');
          const cam = seccion.cambiosVerif[campo];
          if (!cam) return;
          mostrarModalCambiosVerif_(naveDeCampo_(campo), cam, parsearNombreAgrupacion(seccion.nombre).titulo, formatearFechaLarga(fecha));
        };
      });
    }
    const caja = panel.querySelector('.verif-cambios-caja');
    if (caja) caja.remove();
    tableWrap.querySelectorAll('thead th[data-campo]').forEach(function (th) {
      th.classList.toggle('th-verificada', !!v[th.getAttribute('data-campo')]);
    });
    pintarAvisoCargaNoAjustada_();

    const wrap = header.querySelector('.verif-wrap');
    if (!wrap) return;
    // VERIFICAR CONTEO como icono de check (el detalle ya lo dan las
    // pastillas 60 / PTA / CART. junto al nombre). Colores:
    //   normal = falta verificar · ok = verificado · aviso = cambiado tras
    //   verificar · bloqueado = conteo bloqueado por la carga.
    const icono = function (etiqueta, clase, titulo) {
      return '<' + etiqueta + (etiqueta === 'button' ? ' type="button"' : '') +
        ' class="btn-header-verificar btn-verif-icono' + (clase ? ' ' + clase : '') + '" title="' + escapeAttr(titulo) + '" aria-label="' + escapeAttr(titulo) + '">' +
        SVG_CHECK_VERIF_ + '</' + etiqueta + '>';
    };
    if (esAdmin()) {
      const todas = NAVES_CONTEO.every(function (n) { return v[n.campo]; });
      const cambiada = NAVES_CONTEO.some(function (n) { return !v[n.campo] && seccion.cambiosVerif[n.campo]; });
      wrap.innerHTML = icono('button', todas ? 'ok' : (cambiada ? 'aviso' : ''),
        todas ? 'Conteo verificado en las 3 naves (pulsa para volver a verificar o anular)'
          : (cambiada ? 'Hay que volver a verificar: se cambió después de verificar' : 'Verificar conteo (elegir nave)'));
      wrap.querySelector('button').onclick = function (e) { e.stopPropagation(); abrirModalVerificarAdmin_(); };
      return;
    }
    const campo = campoNaveSesion_();
    const n = naveDeCampo_(campo);
    const ver = v[campo];
    if (ver) {
      wrap.innerHTML = icono('span', 'ok', n.etiqueta + ' verificado por ' + (ver.nombre || ver.usuario || '') + (ver.hora ? ' a las ' + ver.hora : ''));
      return;
    }
    // Conteo bloqueado por la carga: no se puede verificar (eso pone
    // casillas a 0 y guarda).
    if (verificarBloqueado_()) {
      wrap.innerHTML = icono('span', 'bloqueado', 'Conteo bloqueado: no se puede verificar');
      return;
    }
    wrap.innerHTML = icono('button', seccion.cambiosVerif[campo] ? 'aviso' : '',
      (seccion.cambiosVerif[campo] ? 'Volver a verificar ' : 'Verificar ') + 'la columna ' + n.etiqueta + ' (' + n.nave + ')');
    wrap.querySelector('button').onclick = function (e) {
      e.stopPropagation();
      const vacias = vaciasDeCampo_(campo);
      mostrarModalConfirmarVerificacion_(seccion, fecha, n, vacias.nombres, function () { ejecutarVerificacion_(campo); });
    };
  }

  /** Pone a 0 las tiendas vacías de esa columna, guarda y deja constancia
   *  de la verificación en el servidor. */
  function ejecutarVerificacion_(campo) {
    if (!editable || verificarBloqueado_()) return;
    const n = naveDeCampo_(campo);
    const btn = header.querySelector('.btn-header-verificar');
    // Por si algo falla por el camino: el botón vuelve a estar disponible
    // y se avisa de que la verificación no se ha hecho.
    const fallo_ = function (err) {
      if (btn) btn.disabled = false;
      const msg = textoDeError_(err);
      if (msg === '') return; // sesión caducada: ya se avisa al volver al login
      mostrarErrorFijo({
        titulo: 'No se ha verificado ' + n.etiqueta + ' (' + n.nave + ')',
        donde: parsearNombreAgrupacion(seccion.nombre).titulo + ' · ' + formatearFechaLarga(fecha),
        queHaPasado: 'La columna ' + n.etiqueta + ' sigue sin verificar.',
        pasos: [
          'Vuelve a pulsar el botón de verificar.',
          'Si vuelve a fallar, avisa a un responsable.'
        ],
        error: err
      });
    };
    if (btn) btn.disabled = true;
    try {
      vaciasDeCampo_(campo).inputs.forEach(function (input) {
        input.value = '0';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    } catch (err) {
      console.error(err);
      fallo_(err);
      return;
    }
    autoguardarSeccion(function (ok) {
      // Si no se ha podido guardar, el aviso de "no se ha guardado" ya ha
      // salido: solo se libera el botón.
      if (!ok) { if (btn) btn.disabled = false; return; }
      llamarApi_('verificarConteo', [dia, seccion.nombre, fecha, campo])
        .then(function (res) {
          seccion.verificaciones[campo] = res || { nombre: SESSION_NOMBRE || SESSION_USUARIO, hora: '' };
          delete seccion.cambiosVerif[campo];
          panel._firma = '';
          pintarVerificaciones_();
          mostrarToast(n.etiqueta + ' verificado en ' + parsearNombreAgrupacion(seccion.nombre).titulo);
        })
        .catch(fallo_);
    });
  }

  function anularVerificacion_(campo) {
    const n = naveDeCampo_(campo);
    appConfirm('Anular verificación',
      'Se quitará la verificación de ' + n.etiqueta + ' (' + n.nave + ') en ' + parsearNombreAgrupacion(seccion.nombre).titulo + '. No se borra ningún número. En Inicio el check de ' + n.etiqueta + ' dejará de estar en verde. ¿Continuar?',
      function () {
        llamarApi_('anularVerificacionConteo', [dia, seccion.nombre, fecha, campo])
          .then(function () {
            delete seccion.verificaciones[campo];
            panel._firma = '';
            pintarVerificaciones_();
            mostrarToast('Verificación de ' + n.etiqueta + ' anulada');
          })
          .catch(mostrarErrorServidor);
      }, true);
    // appConfirm con peligro pone "Eliminar" en el botón: aquí se lee mejor "Anular".
    const btnOk = document.getElementById('modal-confirm-btn');
    if (btnOk) btnOk.textContent = 'Anular';
  }

  /** Modal del administrador: elegir qué nave verificar (o anular / volver
   *  a verificar una ya verificada). */
  function abrirModalVerificarAdmin_() {
    const v = seccion.verificaciones || {};
    let elegido = null;
    const opciones = NAVES_CONTEO.map(function (n) {
      const ver = v[n.campo];
      const vacias = vaciasDeCampo_(n.campo).nombres.length;
      const cam = !ver && seccion.cambiosVerif[n.campo];
      const detalle = ver
        ? 'Verificado por ' + (ver.nombre || ver.usuario || '') + ' a las ' + (ver.hora || '') + ' · elegir para volver a verificar'
        : (cam ? 'Cambiado después de verificar' + (cam.modificadoPor ? ' (' + cam.modificadoPor + ')' : '') + '. ' : '') +
          (vacias ? vacias + (vacias === 1 ? ' tienda vacía se pondrá a 0' : ' tiendas vacías se pondrán a 0') : 'Todas las tiendas tienen dato');
      return '<div class="verif-opcion' + (ver ? ' es-verificada' : '') + '" data-campo="' + n.campo + '" role="button" tabindex="0">' +
          '<span class="verif-radio"></span>' +
          '<span class="verif-opcion-textos"><span class="verif-opcion-titulo">' + escapeHtml(n.nave) + ' · columna ' + escapeHtml(n.etiqueta) + '</span>' +
          '<span class="verif-opcion-detalle' + (!ver && vacias ? ' con-vacias' : '') + '">' + escapeHtml(detalle) + '</span></span>' +
          (ver
            ? '<span class="verif-estado ok">' + SVG_CHECK_VERIF_ + 'Verificado</span><button type="button" class="verif-btn-anular" data-anular="' + n.campo + '">Anular</button>'
            : (cam ? '<span class="verif-estado modificada">' + SVG_AVISO_VERIF_ + 'Cambiado</span>' : '<span class="verif-estado">Pendiente</span>')) +
        '</div>';
    }).join('');

    prepararModalCustom_('medio');
    const custom = document.getElementById('modal-custom');
    custom.innerHTML =
      '<div class="verif-modal">' +
        '<div class="verif-modal-titulo">¿Qué nave quieres verificar?</div>' +
        '<div class="verif-modal-sub">' + escapeHtml(parsearNombreAgrupacion(seccion.nombre).titulo) + ' · ' + escapeHtml(formatearFechaLarga(fecha)) + '</div>' +
        '<div class="verif-opciones">' + opciones + '</div>' +
        '<div class="verif-modal-nota">Queda registrado a tu nombre. Las tiendas vacías de esa columna se ponen a 0 y en Inicio el check de esa nave se pone en verde.</div>' +
      '</div>';
    const actions = document.getElementById('modal-actions');
    actions.innerHTML =
      '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
      '<button class="modal-confirm verif-confirmar" id="modal-confirm-btn" disabled>Elige una nave</button>';
    document.getElementById('modal-overlay').style.display = 'flex';
    document.getElementById('modal-cancel-btn').onclick = cerrarModal;
    const btnOk = document.getElementById('modal-confirm-btn');

    custom.querySelectorAll('.verif-opcion').forEach(function (op) {
      const elegir = function () {
        custom.querySelectorAll('.verif-opcion').forEach(function (o) { o.classList.remove('elegida'); });
        op.classList.add('elegida');
        elegido = op.getAttribute('data-campo');
        const n = naveDeCampo_(elegido);
        btnOk.disabled = false;
        btnOk.textContent = (v[elegido] ? 'Volver a verificar ' : 'Verificar ') + n.etiqueta;
      };
      op.addEventListener('click', function (e) { if (e.target.closest('.verif-btn-anular')) return; elegir(); });
      op.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(); } });
    });
    custom.querySelectorAll('.verif-btn-anular').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        cerrarModal();
        anularVerificacion_(b.getAttribute('data-anular'));
      };
    });
    btnOk.onclick = function () {
      if (!elegido) return;
      cerrarModal();
      ejecutarVerificacion_(elegido);
    };
  }

  pintarVerificaciones_();

  const btnHeaderPrevision = header.querySelector('.btn-header-prevision');
  if (btnHeaderPrevision) {
    btnHeaderPrevision.onclick = function (e) {
      e.stopPropagation();
      // El botón se ve siempre, pero enviar requiere el permiso "Enviar previsión"
      // (el backend lo vuelve a comprobar en enviar_prevision_agencia).
      if (!tienePermiso('enviar_prevision')) { mostrarModalSinPermiso(); return; }
      abrirEnvioConLimite_('prevision');
    };
  }

  // Facturar: email aparte a contabilidad con los palets de la carga
  // ajustada por tienda, repartidos (si se quiere) en varias fechas.
  // El botón se pinta con los datos que llegaron al abrir el cuadrante; al
  // ajustar o desbloquear la carga se vuelven a pedir al servidor
  // (get_facturacion_dia) y se repinta aquí, sin recargar.
  function pintarBotonFacturar_() {
    const btn = header.querySelector('button.btn-header-facturar');
    if (!btn) return;
    const f = seccion.facturacion || {};
    btn.classList.toggle('sin-ajustar', !f.ajustada);
    btn.title = f.ajustada ? 'Enviar la facturación a contabilidad (palets por tienda, se puede repartir en fechas)' : 'Para facturar, primero hay que ajustar la carga';
    const txt = btn.querySelector('.txt');
    if (!txt) return;
    let small = txt.querySelector('small');
    if (f.ajustada) { if (small) small.remove(); }
    else if (!small) { small = document.createElement('small'); small.textContent = 'Primero ajusta la carga'; txt.appendChild(small); }
  }
  function refrescarFacturacion_(done) {
    if (!seccion.facturacion) { if (done) done(false); return; }
    llamarApi_('getFacturacionDia', [fecha])
      .then(function (res) {
        if (res && Object.prototype.hasOwnProperty.call(res, seccion.nombre)) seccion.facturacion = res[seccion.nombre] || null;
        pintarBotonFacturar_();
        if (done) done(true);
      })
      .catch(function (err) {
        console.error(err);
        if (done) done(false);
      });
  }

  const btnHeaderFacturar = header.querySelector('button.btn-header-facturar');
  if (btnHeaderFacturar) {
    btnHeaderFacturar.onclick = function (e) {
      e.stopPropagation();
      if (!tienePermiso('enviar_facturacion')) { mostrarModalSinPermiso(); return; }
      // Antes de decidir, se piden los datos al servidor: así vale lo que
      // haya ahora (carga recién ajustada aquí o en otro ordenador) y los
      // palets de la carga son los de verdad.
      mostrarModalCargando('Cargando…');
      refrescarFacturacion_(function () {
        cerrarModal();
        abrirFacturar_();
      });
    };
  }
  function abrirFacturar_() {
    const f = seccion.facturacion || {};
    if (f.enviada) {
      mostrarModalSinPermiso('La facturación de esta agrupación ya se ha enviado a contabilidad.');
      document.getElementById('modal-title').textContent = 'Facturación ya enviada';
      refrescarConteoDiaTrasEnvio_();
      return;
    }
    if (!f.ajustada) {
      mostrarModalSinPermiso('Para enviar la facturación primero hay que ajustar la carga (camioncito de la cabecera).');
      document.getElementById('modal-title').textContent = 'Falta ajustar la carga';
      return;
    }
    if (!f.emails || !f.emails.length) {
      mostrarModalSinPermiso('Esta agrupación no tiene ningún email de facturación. Añádelo en Diseño › Configuración agencias (campo «Emails Facturación»).');
      document.getElementById('modal-title').textContent = 'Falta el email de facturación';
      return;
    }
    mostrarModalFacturacion({
      nombre: parsearNombreAgrupacion(seccion.nombre).titulo,
      fechaTexto: formatearFechaLarga(fecha),
      fecha: fecha,
      emails: f.emails,
      lista: (f.lista || []).filter(function (t) { return !t.cerrada; })
    }, function (fechas, lineas, callback) {
      llamarApi_('enviarFacturacion', [dia, seccion.nombre, fecha, fechas, lineas])
        .then(function () { callback(true, 'Facturación enviada a contabilidad'); refrescarConteoDiaTrasEnvio_(); })
        .catch(function (err) { callback(false, (err && err.message) || String(err)); });
    });
  }
  const btnVerFacturacion = header.querySelector('.btn-ver-facturacion');
  if (btnVerFacturacion) {
    btnVerFacturacion.onclick = function (e) {
      e.stopPropagation();
      const f = seccion.facturacion || {};
      if (f.enviada) mostrarModalVerFacturacion(parsearNombreAgrupacion(seccion.nombre).titulo, f.enviada);
    };
  }

  const btnHeaderDefinitivo = header.querySelector('.btn-header-definitivo');
  if (btnHeaderDefinitivo) {
    btnHeaderDefinitivo.onclick = function (e) {
      e.stopPropagation();
      // Igual que la previsión: requiere el permiso "Enviar definitivo"
      // (el backend lo vuelve a comprobar en enviar_definitivo_agencia).
      if (!tienePermiso('enviar_definitivo')) { mostrarModalSinPermiso(); return; }
      abrirEnvioConLimite_('definitivo');
    };
  }

  /**
   * Previsión / Definitivo: si alguna tienda (con datos en el TOTAL) está por
   * encima de su límite, primero se pide confirmar cuántos palets se cargan
   * en el camión (mostrarModalConfirmarPalets); esos números sustituyen al
   * TOTAL de esas tiendas en el email. Si no hay ninguna pasada, se va
   * directo al resumen de siempre.
   */
  function abrirEnvioConLimite_(tipo) {
    // Hay carga guardada (ajustada a mano o de la previsión): antes de nada
    // se pregunta si es correcta, o se pide verificarla si cambió el conteo.
    if (cargaEditable_()) {
      const titulo = parsearNombreAgrupacion(seccion.nombre).titulo;
      const fechaTexto = formatearFechaLarga(fecha);
      const revisar = tiendasARevisar_();
      if (Object.keys(revisar).length) {
        if (puedeAjustarCarga_()) abrirAjustarCarga_(tipo, function () { continuarEnvio_(tipo); });
        else mostrarModalCargaPendiente({ titulo: titulo, fechaTexto: fechaTexto, tipo: tipo, lista: listaCargaEfectiva_(), revisar: revisar, camiones: camionesCarga_() });
        return;
      }
      mostrarModalCargaCorrecta({
        titulo: titulo,
        fechaTexto: fechaTexto,
        tipo: tipo,
        carga: seccion.carga,
        lista: listaCargaEfectiva_(),
        onSi: function () { continuarEnvio_(tipo); },
        onModificar: puedeAjustarCarga_() ? function () { abrirAjustarCarga_(tipo, function () { continuarEnvio_(tipo); }); } : null
      });
      return;
    }
    continuarEnvio_(tipo);
  }

  // Envío de siempre. Las tiendas con carga ya ajustada no vuelven a salir
  // en el modal de límite: su número ya está decidido.
  function continuarEnvio_(tipo) {
    const resumen = calcularResumenEnvio();
    const guardados = ajustesGuardados_();
    const contadosAhora = {};
    filasCargaActuales_().forEach(function (f) { if (!f.cerrada) contadosAhora[f.nombre] = f.contados; });
    Object.keys(guardados).forEach(function (nombre) {
      resumen.totalPalets += guardados[nombre] - (contadosAhora[nombre] || 0);
    });
    resumen.excedidas = resumen.excedidas.map(function (e) {
      if (!Object.prototype.hasOwnProperty.call(guardados, e.nombre)) return e;
      return Object.assign({}, e, { carga: guardados[e.nombre], total: guardados[e.nombre] + e.otros, yaDecidida: true });
    }).filter(function (e) { return e.total > e.limite; });
    const aConfirmar = resumen.excedidas.filter(function (e) { return e.carga > 0 && !e.yaDecidida; });
    const seguir = function (ajustes) {
      if (ajustes) {
        resumen.excedidas.forEach(function (e) {
          if (Object.prototype.hasOwnProperty.call(ajustes, e.nombre)) {
            resumen.totalPalets += ajustes[e.nombre] - e.carga;
          }
        });
        // En el resumen solo siguen como "por encima del límite" las que
        // se hayan confirmado aun así por encima.
        resumen.excedidas = resumen.excedidas.filter(function (e) {
          const cargar = Object.prototype.hasOwnProperty.call(ajustes, e.nombre) ? ajustes[e.nombre] : e.carga;
          return cargar + e.otros > e.limite;
        }).map(function (e) {
          const cargar = Object.prototype.hasOwnProperty.call(ajustes, e.nombre) ? ajustes[e.nombre] : e.carga;
          return Object.assign({}, e, { total: cargar + e.otros });
        });
      }
      // Lo que va en el email: la carga ya ajustada + lo confirmado ahora.
      const todos = Object.assign({}, guardados, ajustes || {});
      mostrarModalEnviarAgencia(resumen, function (callback) {
        enviarSeccion(tipo, callback, Object.keys(todos).length ? todos : null);
      }, tipo);
    };
    if (aConfirmar.length) {
      mostrarModalConfirmarPalets(resumen, aConfirmar, tipo, seguir);
    } else {
      seguir(null);
    }
  }

  const btnHeaderInformatica = header.querySelector('.btn-header-informatica');
  if (btnHeaderInformatica) {
    btnHeaderInformatica.onclick = function (e) {
      e.stopPropagation();
      // Requiere el permiso "Enviar a informática"
      // (el backend lo vuelve a comprobar en enviar_informatica_agencia).
      if (!tienePermiso('enviar_informatica')) { mostrarModalSinPermiso(); return; }
      // El email a informática lleva la carga ajustada (el servidor la toma
      // de la carga vigente), así que el total del modal también.
      const resumenInf = calcularResumenEnvio();
      const guardadosInf = ajustesGuardados_();
      const contadosInf = {};
      filasCargaActuales_().forEach(function (f) { if (!f.cerrada) contadosInf[f.nombre] = f.contados; });
      Object.keys(guardadosInf).forEach(function (nombre) {
        resumenInf.totalPalets += guardadosInf[nombre] - (contadosInf[nombre] || 0);
      });
      resumenInf.excedidas = (resumenInf.excedidas || []).map(function (ex) {
        if (!Object.prototype.hasOwnProperty.call(guardadosInf, ex.nombre)) return ex;
        return Object.assign({}, ex, { carga: guardadosInf[ex.nombre], total: guardadosInf[ex.nombre] + ex.otros });
      }).filter(function (ex) { return ex.total > ex.limite; });
      mostrarModalEnviarAgencia(resumenInf, function (callback) {
        enviarSeccion('informatica', callback);
      }, 'informatica');
    };
  }

  // Enlaza el click de "Deshacer envío" sobre el botón que se le pase: sirve
  // tanto para el que ya viniera en el HTML inicial del panel (si la página
  // se carga con la agrupación ya enviada hoy) como para el que se añade
  // dinámicamente justo después de un envío definitivo (ver
  // aplicarResultadoEnvio_ más abajo), sin duplicar esta lógica.
  function bindBotonDeshacerEnvio_(btnDeshacerEnvio) {
    if (!btnDeshacerEnvio) return;
    btnDeshacerEnvio.onclick = function (e) {
      e.stopPropagation();
      appConfirm(
        'Deshacer envío',
        'Vas a deshacer el envío de "' + seccion.nombre + '". Se quitará la marca de enviado y se recuperarán los datos para poder seguir editándolos. Solo puedes hacer esto el mismo día en que se envió. ¿Seguro que quieres continuar?',
        function () {
          btnDeshacerEnvio.disabled = true;
          google.script.run
            .withSuccessHandler(function () {
              btnDeshacerEnvio.disabled = false;
              cargarConteoDia();
              cargarCalendario();
            })
            .withFailureHandler(function (err) {
              btnDeshacerEnvio.disabled = false;
              mostrarErrorServidor(err);
            })
            .deshacerEnvioSeccion(dia, seccion.nombre, fecha);
        },
        true
      );
    };
  }
  bindBotonDeshacerEnvio_(header.querySelector('.btn-deshacer-envio'));

  // PDF y Excel descargan lo que se está viendo, igual que el PDF Control
  // responsables: con la pestaña "Carga ajustada" abierta sale la carga
  // con sus números ajustados (y el documento lo dice bien claro); con
  // "Ver conteo real sin ajustar", lo contado. Devuelve null si toca el
  // conteo real, o { cargar, contados } si toca la carga ajustada.
  function ajusteParaDescarga_() {
    const conAjuste = !vistaAjustadaWrap.hidden && !!vistaAjustadaWrap.querySelector('table.conteo');
    return conAjuste ? { cargar: totalCargaAjustada_(), contados: totalContadoAhora_() } : null;
  }

  const btnPdf = header.querySelector('.btn-pdf-seccion');
  if (btnPdf) {
    btnPdf.onclick = function (e) {
      e.stopPropagation();
      const aj = ajusteParaDescarga_();
      generarPdfSeccion(seccion, dia, fecha, aj ? vistaAjustadaWrap : tableWrap, aj);
    };
  }

  const btnExcel = header.querySelector('.btn-excel-seccion');
  if (btnExcel) {
    btnExcel.onclick = function (e) {
      e.stopPropagation();
      const aj = ajusteParaDescarga_();
      generarExcelSeccion(seccion, dia, fecha, aj ? vistaAjustadaWrap : tableWrap, btnExcel, aj);
    };
  }

  const btnPdfEspecial = header.querySelector('.btn-pdf-especial-seccion');
  if (btnPdfEspecial) {
    btnPdfEspecial.onclick = function (e) {
      e.stopPropagation();
      // Se exporta lo que se está viendo: si está abierta la pestaña
      // "Carga ajustada" (o "Carga enviada"), sale la carga con sus
      // números ajustados; si está "Ver conteo real sin ajustar", lo contado.
      const conAjuste = !vistaAjustadaWrap.hidden && !!vistaAjustadaWrap.querySelector('table.conteo');
      generarPdfEspecialSeccion(seccion, dia, fecha, conAjuste ? vistaAjustadaWrap : tableWrap);
    };
  }

  /** Recopila, en vivo desde los inputs actuales, los datos para el modal de envío. */
  function calcularResumenEnvio() {
    let totalTiendas = 0;
    let tiendasConDatos = 0;
    const pendientes = [];
    const excedidas = [];
    const pesoFaltante = [];
    tableWrap.querySelectorAll('table.conteo tbody tr').forEach(function (tr) {
      if (tr.classList.contains('fila-grupo-header') || tr.classList.contains('fila-cerrada') || tr.classList.contains('fila-sale-excepcion')) return;
      if (tr.hasAttribute('data-repetida-de')) return; // mismos palets que su fila principal
      totalTiendas++;
      const totalInput = tr.querySelector('input[data-campo="total"]');
      const valor = totalInput ? parseFloat(totalInput.value) : NaN;
      if (!isNaN(valor) && valor > 0) tiendasConDatos++;
      else pendientes.push(tr.getAttribute('data-nombre') || '');
      const limite = parseFloat(tr.getAttribute('data-limite'));
      // El VIERNES cuenta para el límite de la tienda (igual que el aviso
      // de la fila), aunque no vaya en la carga.
      const viernesInput = tr.querySelector('input[data-campo="viernes"]');
      const vie = viernesInput && viernesInput.value !== '' ? (parseFloat(viernesInput.value) || 0) : 0;
      // Y lo mismo con el DOMINGO.
      const domingoInput = tr.querySelector('input[data-campo="casillaDomingo"]');
      const dom = domingoInput && domingoInput.value !== '' ? (parseFloat(domingoInput.value) || 0) : 0;
      const valorConViernes = (isNaN(valor) ? 0 : valor) + vie + dom;
      if (valorConViernes > 0 && !isNaN(limite) && limite > 0 && valorConViernes > limite) {
        const carga = isNaN(valor) ? 0 : valor;
        const otros = vie + dom;
        excedidas.push({
          nombre: tr.getAttribute('data-nombre') || '',
          total: valorConViernes,
          limite: limite,
          exceso: valorConViernes - limite,
          // Para el modal "Confirma el número de palets a cargar": carga es
          // el TOTAL que va en el email; VIERNES + DOMINGO cuentan para el
          // límite pero no van en el email, así que se descuentan del valor
          // propuesto.
          carga: carga,
          otros: otros,
          sugerido: Math.max(0, Math.min(carga, limite - otros))
        });
      }
      if (seccion.tienePeso && !isNaN(valor) && valor > 0) {
        const pesoInput = tr.querySelector('input[data-campo="peso"]');
        const peso = pesoInput ? parseFloat(pesoInput.value) : NaN;
        // Doble salida: el PESO lo pone la agrupación de origen, no esta.
        const pesoDeOtra = pesoInput && pesoInput.classList.contains('celda-otra-agencia');
        if (!pesoDeOtra && (isNaN(peso) || peso <= 0)) pesoFaltante.push(tr.getAttribute('data-nombre') || '');
      }
    });
    let totalPalets = 0;
    tableWrap.querySelectorAll('input.celda-total').forEach(function (inp) {
      const v = parseFloat(inp.value);
      if (!isNaN(v)) totalPalets += v;
    });
    return {
      nombre: seccion.nombre,
      fechaTexto: formatearFechaLarga(fecha),
      totalTiendas: totalTiendas,
      tiendasConDatos: tiendasConDatos,
      pendientes: pendientes,
      totalPalets: totalPalets,
      excedidas: excedidas,
      pesoFaltante: pesoFaltante
    };
  }

  // ajustes (opcional): { 'NOMBRE TIENDA': palets } confirmados en el modal
  // de límite; sustituyen al TOTAL de esas tiendas en el email.
  function enviarSeccion(tipo, callback, ajustes) {
    // "Enviar a informática" con el Definitivo ya enviado: no hay nada que
    // guardar (el conteo está archivado), se manda directamente.
    if (tipo === 'informatica' && seccion.estado === 'enviado') {
      const btnInf = header.querySelector('.btn-header-informatica');
      if (btnInf) btnInf.disabled = true;
      google.script.run
        .withSuccessHandler(function () {
          if (btnInf) btnInf.disabled = false;
          if (callback) callback(true, 'Informática avisada correctamente');
        })
        .withFailureHandler(function (err) {
          if (btnInf) btnInf.disabled = false;
          if (callback) callback(false, (err && err.message) ? err.message : String(err));
        })
        .enviarInformaticaAgencia(dia, seccion.nombre, fecha);
      return;
    }
    if (!editable) { if (callback) callback(false, 'Esta agrupación ya no se puede modificar.'); return; }
    const btnPrevision = header.querySelector('.btn-header-prevision');
    const btnDefinitivo = header.querySelector('.btn-header-definitivo');
    const btnInformatica = header.querySelector('.btn-header-informatica');
    if (btnPrevision) btnPrevision.disabled = true;
    if (btnDefinitivo) btnDefinitivo.disabled = true;
    if (btnInformatica) btnInformatica.disabled = true;
    const metodo = tipo === 'definitivo' ? 'enviarDefinitivoAgencia'
      : (tipo === 'informatica' ? 'enviarInformaticaAgencia' : 'enviarPrevisionAgencia');
    // Guarda inmediatamente (sin esperar el debounce) y, si todo va bien, envía.
    autoguardarSeccion(function (ok) {
      if (!ok) {
        if (btnPrevision) btnPrevision.disabled = false;
        if (btnDefinitivo) btnDefinitivo.disabled = false;
        if (btnInformatica) btnInformatica.disabled = false;
        if (callback) callback(false, 'No se han podido guardar los datos. Inténtalo de nuevo.');
        return;
      }
      google.script.run
        .withSuccessHandler(function (res) {
          if (btnPrevision) btnPrevision.disabled = false;
          if (btnDefinitivo) btnDefinitivo.disabled = false;
          if (btnInformatica) btnInformatica.disabled = false;
          // "Enviar a informática" no cambia nada en el panel (ni badges ni
          // bloqueos): solo manda el email a transporte@primor.eu.
          if (tipo === 'informatica') {
            if (callback) callback(true, 'Informática avisada correctamente');
            return;
          }
          aplicarResultadoEnvio_(tipo, res);
          // Y se vuelve a pedir el día al servidor (acceso rápido,
          // contadores de la franja…), descartando cualquier sondeo que
          // se hubiera pedido antes del envío.
          refrescarConteoDiaTrasEnvio_();
          // El cuadrante (este panel) ya se ha actualizado en vivo, sin
          // recargar nada; solo se refresca el calendario mensual (ligero,
          // sin loader de página) para que la celda del día refleje el
          // nuevo estado (pendiente/parcial/enviado).
          cargarCalendario();
          const mensaje = tipo === 'definitivo' 
          ? 'Definitivo enviado correctamente' 
          : 'Previsión enviada correctamente';

if (callback) callback(true, mensaje);
        })
        .withFailureHandler(function (err) {
          if (btnPrevision) btnPrevision.disabled = false;
          if (btnDefinitivo) btnDefinitivo.disabled = false;
          if (btnInformatica) btnInformatica.disabled = false;
          if (callback) callback(false, (err && err.message) ? err.message : String(err));
        })
        [metodo](dia, seccion.nombre, fecha, (tipo === 'informatica') ? null : (ajustes || null));
    });
  }

  // Tras un envío, la carga vigente pasa a ser la que se acaba de mandar
  // (el siguiente sondeo trae la misma desde el servidor).
  function cargaTrasEnvio_(tipo, resultado) {
    if (seccion.carga === undefined) return; // servidor antiguo
    const ahora = new Date();
    seccion.carga = {
      origen: tipo,
      fecha: ('0' + ahora.getDate()).slice(-2) + '/' + ('0' + (ahora.getMonth() + 1)).slice(-2),
      hora: ('0' + ahora.getHours()).slice(-2) + ':' + ('0' + ahora.getMinutes()).slice(-2),
      por: SESSION_NOMBRE || (resultado && resultado.enviadoPor) || '',
      lista: (resultado && Array.isArray(resultado.listaCarga)) ? resultado.listaCarga : (seccion.carga ? seccion.carga.lista : null),
      // Los camiones que salieron en el email (el servidor los toma de la carga vigente).
      camiones: (resultado && resultado.camiones !== undefined) ? resultado.camiones : camionesCarga_()
    };
    // La matrícula puesta sin ajustar ya va dentro del envío.
    seccion.matriculas = null;
  }

  /**
   * Aplica el resultado de un envío de previsión/definitivo directamente
   * sobre el panel ya pintado en pantalla, sin volver a pedir todo el
   * cuadrante al servidor (mismo espíritu que quitarDeCacheFestivos_ en
   * "Gestión festivos": actualizar en vivo el estado local + el DOM).
   *
   *  - 'prevision': no bloquea nada; solo se añade/actualiza el badge
   *    "Previsión enviada" y se oculta el botón de "Enviar Previsión".
   *  - 'definitivo': la agrupación pasa a "enviado": se bloquean los
   *    inputs de la tabla, se ocultan los botones de envío, se actualiza
   *    el badge de estado y, si es hoy, aparece "Deshacer envío".
   */
  function aplicarResultadoEnvio_(tipo, resultado) {
    if (tipo === 'prevision') {
      seccion.previsionEnviada = (resultado && resultado.previsionEnviada) || seccion.previsionEnviada || '';
      seccion.previsionEnviadaPor = (resultado && resultado.enviadoPor) || seccion.previsionEnviadaPor || '';

      // El aviso de "Previsión enviada" se pinta en el sobre
      // (actualizarMenuEnvios_ -> pintarEstadoSobre_).

      const btnPrevisionEl = header.querySelector('.btn-header-prevision');
      if (btnPrevisionEl) btnPrevisionEl.remove();
      actualizarMenuEnvios_();
      actualizarFilaMeta_();
      actualizarMenuRapidoItem_(seccion);
      cargaTrasEnvio_('prevision', resultado);
      actualizarEstadoCarga_();
      actualizarBotonListaCarga_();
      return;
    }

    // tipo === 'definitivo'
    seccion.estado = 'enviado';
    seccion.horaEnvio = (resultado && resultado.horaEnvio) || seccion.horaEnvio || '';
    seccion.enviadoPor = (resultado && resultado.enviadoPor) || seccion.enviadoPor || '';
    // OJO: seccion.previsionEnviada NO se limpia aquí a propósito: el
    // backend (Estado_Previsiones) tampoco se borra al enviar el
    // definitivo, así que si se había mandado antes una previsión, su
    // badge se sigue viendo junto al de "Definitivo enviado" -- igual que
    // pasaría si recargases la página. Si aquí lo ocultáramos, quedaría
    // una diferencia entre "recién enviado, en esta sesión" y "recargado
    // desde cero", que es justo lo que queremos evitar.
    editable = false;

    panel.classList.remove('estado-pendiente', 'estado-progreso');
    panel.classList.add('estado-enviado', 'no-editable');

    const badgeEstadoExistente = header.querySelector('.badge-enviado, .badge-progreso');
    if (badgeEstadoExistente) badgeEstadoExistente.remove();

    const wrapTmp = document.createElement('div');
    wrapTmp.innerHTML = badgeEstadoCabecera_(seccion);
    const nuevoBadgeEstado = wrapTmp.firstElementChild;
    const countEl = header.querySelector('.name-row .count');
    if (nuevoBadgeEstado && countEl) countEl.insertAdjacentElement('afterend', nuevoBadgeEstado);

    const btnPrevisionEl = header.querySelector('.btn-header-prevision');
    if (btnPrevisionEl) btnPrevisionEl.remove();
    const btnDefinitivoEl = header.querySelector('.btn-header-definitivo');
    if (btnDefinitivoEl) btnDefinitivoEl.remove();
    // "Enviar a informática" NO se quita: sigue disponible tras el definitivo.
    actualizarBotonesEnvio_();
    cargaTrasEnvio_('definitivo', resultado);
    const badgeRevisar = header.querySelector('.badge-carga-revisar');
    if (badgeRevisar) badgeRevisar.remove();
    actualizarBotonListaCarga_();
    pintarEstadoBloqueo_();

    if (false && esHoy && !header.querySelector('.btn-deshacer-envio')) { // papelera "Deshacer envío" quitada
      const wrapBtn = document.createElement('div');
      wrapBtn.innerHTML = htmlBotonDeshacerEnvio_();
      const nuevoBtn = wrapBtn.firstElementChild;
      const badges = header.querySelector('.seccion-header-badges');
      const badgePrev = badges && badges.querySelector('.badge-prevision');
      if (badgePrev) badgePrev.insertAdjacentElement('afterend', nuevoBtn);
      else if (badges) badges.insertBefore(nuevoBtn, badges.firstChild);
      else header.appendChild(nuevoBtn);
      bindBotonDeshacerEnvio_(nuevoBtn);
    }

    tableWrap.querySelectorAll('input.celda, input.celda-total').forEach(function (input) { input.disabled = true; });
    tableWrap.querySelectorAll('.btn-cerrar-tienda, .btn-reabrir, input.celda-no').forEach(function (btn) { btn.disabled = true; });
    actualizarMenuRapidoItem_(seccion);
  }

  // AUTOREFRESCO EN VIVO (varios ordenadores a la vez): antes de devolver
  // el panel se le cuelgan dos cosas para que refrescarConteoDiaEnVivo_()
  // sepa si puede sustituirlo sin molestar:
  //  - _firma: "foto" de los datos con los que se pintó, para no
  //    reconstruir nada si el próximo sondeo trae exactamente lo mismo.
  //  - _enUso: si hay cambios sin guardar, un guardado en curso, o el
  //    foco está dentro de este panel, se considera que el usuario está
  //    trabajando aquí y el refresco automático no debe tocarlo todavía
  //    (se reintentará en el siguiente sondeo).
  // La columna TOTAL de la tabla real se calcula al enlazar cada fila (más
  // arriba), después del primer pintado: se repinta la vista ajustada ya
  // con todos los totales.
  if (seccion.carga !== undefined) pintarEstadoBloqueo_();
  actualizarFilaMeta_();

  panel._firma = JSON.stringify([seccion, dia, esHoy]);
  panel._enUso = function () {
    // OJO: document.activeElement es por documento, no por ventana. Si el
    // usuario hizo clic en una casilla de esta agrupación y luego cambió de
    // ventana/pestaña SIN volver a tocar nada en esta página, el navegador
    // no dispara "focusout" (el foco no se ha movido a otro elemento del
    // DOM) y esa casilla se queda como activeElement para siempre, aunque
    // la ventana ya no esté activa. Sin el "document.hasFocus() &&" de abajo,
    // eso bloquearía el autorefresco de esta agrupación indefinidamente. Por
    // eso el "cursor puesto en un campo" solo cuenta como "en uso" si la
    // ventana realmente tiene el foco en este instante; los cambios sin
    // guardar o un guardado en curso sí protegen siempre, foco o no.
    if (MENU_ENVIOS_ABIERTO_ && (MENU_ENVIOS_ABIERTO_.menu === menuEnvios || MENU_ENVIOS_ABIERTO_.menu === menuDescargas)) return true;
    // Se está ajustando la carga de esta agrupación desde aquí: no rehacer
    // el panel mientras la ventana está abierta.
    if (AJUSTE_CARGA_ACTIVO_ && AJUSTE_CARGA_ACTIVO_.nombre === seccion.nombre && AJUSTE_CARGA_ACTIVO_.fecha === fecha) return true;
    return hayCambiosSinGuardar || guardandoAhora_ || (document.hasFocus() && panel.contains(document.activeElement));
  };

  return panel;
}

/* ---------------- VERIFICAR CONTEO: helpers compartidos ---------------- */

const SVG_CHECK_VERIF_ = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
const SVG_AVISO_VERIF_ = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>';

/** Número de conteo para los textos de cambios ("vacío" si no hay). */
function numCambioVerif_(v) { return (v === null || v === undefined || v === '') ? 'vacío' : String(v); }

/** Texto de un "cambio después de verificar" de una columna:
 *  "60 verificado por jlopez (10:42). Después cambiado por admin2 (11:18):
 *  MELILLA 3 → 5 · PARQUE CEUTA 0 → 2". */
function textoCambiosVerif_(nave, cam) {
  const lista = (cam.cambios || []).map(function (c) {
    return quitarCodigoTienda(quitarMarcadorNombre(c.tienda || '')) + ' ' + numCambioVerif_(c.antes) + ' → ' + numCambioVerif_(c.despues);
  });
  return nave.etiqueta + ' estaba verificado' + (cam.verificadoPor ? ' por ' + cam.verificadoPor : '') + (cam.verificadoHora ? ' (' + cam.verificadoHora + ')' : '') +
    '. Después lo cambió ' + (cam.modificadoPor || 'alguien') + (cam.hora ? ' (' + cam.hora + ')' : '') +
    (lista.length ? ': ' + lista.join(' · ') : '') + '. Hay que volver a verificar.';
}

/** Ventana con lo cambiado en una columna después de verificarla (se abre
 *  al pulsar la pastilla naranja 60 / PTA / CART. de la cabecera): quién
 *  verificó y quién cambió, con su hora, y una tabla Tienda / Antes / Ahora. */
function mostrarModalCambiosVerif_(nave, cam, agrupacion, fechaTexto) {
  prepararModalCustom_('medio');
  const custom = document.getElementById('modal-custom');
  const unir = function (a, b) { return [a ? nombreLegible_(a) : '', b].filter(Boolean).join(' · '); };
  const ficha = [['Verificó', unir(cam.verificadoPor, cam.verificadoHora)], ['Cambió', unir(cam.modificadoPor || 'alguien', cam.hora)]]
    .filter(function (f) { return f[1]; });
  const cambios = cam.cambios || [];
  custom.innerHTML =
    '<div class="candado-modal">' +
      '<div class="candado-modal-cab">' +
        '<span class="candado-modal-icono aviso">' + SVG_AVISO_VERIF_ + '</span>' +
        '<span><span class="candado-modal-titulo">' + escapeHtml(nave.etiqueta) + ' cambiado después de verificar</span>' +
        '<span class="candado-modal-sub">' + escapeHtml(agrupacion) + (fechaTexto ? ' · ' + escapeHtml(fechaTexto) : '') + '</span></span>' +
      '</div>' +
      (ficha.length
        ? '<div class="candado-modal-ficha">' + ficha.map(function (f) {
            return '<div class="candado-modal-fila"><span class="candado-modal-etq">' + escapeHtml(f[0]) + '</span><span class="candado-modal-val">' + escapeHtml(f[1]) + '</span></div>';
          }).join('') + '</div>'
        : '') +
      (cambios.length
        ? '<div class="cambios-verif-scroll"><table class="cambios-verif-tabla">' +
            '<thead><tr><th>Tienda</th><th class="n">Antes</th><th></th><th class="n">Ahora</th></tr></thead><tbody>' +
            cambios.map(function (c) {
              return '<tr><td>' + escapeHtml(quitarCodigoTienda(quitarMarcadorNombre(c.tienda || ''))) + '</td>' +
                '<td class="n antes">' + escapeHtml(numCambioVerif_(c.antes)) + '</td><td class="flecha">&#8594;</td>' +
                '<td class="n ahora">' + escapeHtml(numCambioVerif_(c.despues)) + '</td></tr>';
            }).join('') +
          '</tbody></table></div>'
        : '<div class="candado-modal-nota">El detalle de las tiendas cambiadas saldrá en cuanto se guarde el conteo.</div>') +
      '<div class="candado-modal-nota">Hay que volver a verificar la columna ' + escapeHtml(nave.etiqueta) + '.</div>' +
    '</div>';
  const actions = document.getElementById('modal-actions');
  actions.innerHTML = '<button class="modal-confirm" id="modal-confirm-btn">Entendido</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-confirm-btn').onclick = cerrarModal;
}

const SVG_CANDADO_NAVE_ = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

/** <th> de 60 / PTA / CART.: con candado si el usuario no puede tocar esa
 *  columna, y resaltado si es la de su nave. */
function thCampoNave_(campo, etiqueta) {
  const propia = restringidoANave_() && campo === campoNaveSesion_();
  const bloqueada = !puedeEditarCampoConteo_(campo);
  return '<th data-campo="' + campo + '" class="th-campo-nave' + (propia ? ' th-nave-propia' : '') + (bloqueada ? ' th-nave-bloqueada' : '') + '"' +
    (bloqueada ? ' title="Solo lectura: columna de otra nave"' : '') + '>' +
    (bloqueada ? SVG_CANDADO_NAVE_ : '') + escapeHtml(etiqueta) + '</th>';
}

/** Deja el modal genérico (#modal-box) listo para contenido propio en
 *  #modal-custom, con el tamaño indicado ('medio' | 'ancho' | ''). */
function prepararModalCustom_(tamano) {
  const box = document.getElementById('modal-box');
  box.classList.remove('ancho', 'medio', 'usuario-form', 'peligro');
  if (tamano) box.classList.add(tamano);
  document.getElementById('modal-title').style.display = 'none';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML = '';
}

/* ---------------- MODAL DEL CANDADO ---------------- */

const SVG_CANDADO_ABIERTO_ = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';

/** "MARIA DOLORES AGUERA HURTADO" -> "Maria Dolores Aguera Hurtado" (los
 *  números de usuario, como "43848", se quedan igual). */
function nombreLegible_(texto) {
  return String(texto || '').toLowerCase().replace(/(^|[\s\-·])(\S)/g, function (m, a, b) { return a + b.toUpperCase(); });
}

/** Modal del candado: título, agrupación y fecha, una ficha con motivo /
 *  quién / hora, y lo que pasa en puntos. Con onConfirmar sale Cancelar +
 *  el botón (rojo); sin él, solo "Entendido".
 *  opts = { abierto, titulo, agrupacion, fechaTexto, ficha: [[etiqueta, valor]],
 *           puntos: [texto], nota, textoBoton, onConfirmar } */
function mostrarModalCandado_(opts) {
  prepararModalCustom_('medio');
  const custom = document.getElementById('modal-custom');
  const ficha = (opts.ficha || []).filter(function (f) { return f[1]; });
  custom.innerHTML =
    '<div class="candado-modal">' +
      '<div class="candado-modal-cab">' +
        '<span class="candado-modal-icono' + (opts.abierto ? ' abierto' : '') + '">' + (opts.abierto ? SVG_CANDADO_ABIERTO_ : SVG_CANDADO_CARGA_) + '</span>' +
        '<span><span class="candado-modal-titulo">' + escapeHtml(opts.titulo) + '</span>' +
        '<span class="candado-modal-sub">' + escapeHtml(opts.agrupacion) + (opts.fechaTexto ? ' · ' + escapeHtml(opts.fechaTexto) : '') + '</span></span>' +
      '</div>' +
      (ficha.length
        ? '<div class="candado-modal-ficha">' + ficha.map(function (f) {
            return '<div class="candado-modal-fila"><span class="candado-modal-etq">' + escapeHtml(f[0]) + '</span><span class="candado-modal-val">' + escapeHtml(f[1]) + '</span></div>';
          }).join('') + '</div>'
        : '') +
      (opts.puntos && opts.puntos.length
        ? '<ul class="candado-modal-puntos">' + opts.puntos.map(function (t) { return '<li>' + escapeHtml(t) + '</li>'; }).join('') + '</ul>'
        : '') +
      (opts.nota ? '<div class="candado-modal-nota">' + escapeHtml(opts.nota) + '</div>' : '') +
    '</div>';
  const actions = document.getElementById('modal-actions');
  if (!opts.onConfirmar) {
    actions.innerHTML = '<button class="modal-confirm" id="modal-confirm-btn">Entendido</button>';
    document.getElementById('modal-overlay').style.display = 'flex';
    document.getElementById('modal-confirm-btn').onclick = cerrarModal;
    return;
  }
  // Por seguridad, desbloquear no es un botón: hay que ARRASTRAR el
  // candado hasta el final de la barra. Si se suelta antes, vuelve.
  actions.innerHTML =
    '<div class="desliza-fila">' +
      '<div class="desliza" role="slider" aria-label="' + escapeAttr(opts.textoBoton || 'Desliza para desbloquear') + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
        '<span class="desliza-relleno"></span>' +
        '<span class="desliza-texto">' + escapeHtml(opts.textoBoton || 'Desliza para desbloquear') + ' &#8594;</span>' +
        '<span class="desliza-mando" tabindex="0" title="Arrastra hasta el final para desbloquear">' + SVG_CANDADO_CARGA_ + '</span>' +
      '</div>' +
      '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '</div>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  activarDeslizador_(actions.querySelector('.desliza'), function () {
    cerrarModal();
    opts.onConfirmar();
  });
}

/** Barra "desliza para desbloquear": arrastrar el mando (ratón o dedo)
 *  hasta el final llama a onCompleto. iconoCompleto (opcional): icono del
 *  mando al terminar (por defecto, el candado abierto). puedeCompletar
 *  (opcional): si devuelve false al llegar al final, el mando vuelve. Sin animaciones (en algunos PCs no
 *  se ven): el mando sigue al puntero y, si se suelta antes, vuelve. Con
 *  teclado: flecha derecha avanza a pasos, flecha izquierda retrocede. */
function activarDeslizador_(barra, onCompleto, iconoCompleto, puedeCompletar) {
  const mando = barra.querySelector('.desliza-mando');
  const relleno = barra.querySelector('.desliza-relleno');
  const texto = barra.querySelector('.desliza-texto');
  let max = 0, x = 0, inicio = null, hecho = false;
  function medir() { max = Math.max(0, barra.clientWidth - mando.offsetWidth - 8); }
  function poner(v) {
    x = Math.max(0, Math.min(max, v));
    mando.style.transform = 'translateX(' + x + 'px)';
    relleno.style.width = (x + mando.offsetWidth + 4) + 'px';
    texto.style.opacity = max ? String(Math.max(0, 1 - x / (max * 0.6))) : '1';
    barra.setAttribute('aria-valuenow', String(max ? Math.round(x / max * 100) : 0));
  }
  function completar() {
    if (hecho) return;
    hecho = true;
    poner(max);
    barra.classList.add('completo');
    mando.innerHTML = iconoCompleto || SVG_CANDADO_ABIERTO_;
    setTimeout(onCompleto, 120);
  }
  function soltar() {
    if (inicio === null || hecho) return;
    inicio = null;
    barra.classList.remove('arrastrando');
    if (x >= max * 0.95 && (!puedeCompletar || puedeCompletar())) completar(); else poner(0);
  }
  mando.addEventListener('pointerdown', function (e) {
    if (hecho) return;
    // Barra bloqueada (p. ej. falta elegir una opción): no se puede arrastrar.
    if (barra.classList.contains('bloqueada')) { e.preventDefault(); if (puedeCompletar) puedeCompletar(); return; }
    e.preventDefault();
    medir();
    inicio = e.clientX - x;
    barra.classList.add('arrastrando');
    try { mando.setPointerCapture(e.pointerId); } catch (err) { /* navegadores antiguos */ }
  });
  mando.addEventListener('pointermove', function (e) {
    if (inicio === null || hecho) return;
    poner(e.clientX - inicio);
  });
  mando.addEventListener('pointerup', soltar);
  mando.addEventListener('pointercancel', soltar);
  mando.addEventListener('lostpointercapture', soltar);
  mando.addEventListener('keydown', function (e) {
    if (hecho || barra.classList.contains('bloqueada')) return;
    medir();
    if (e.key === 'ArrowRight') {
      e.preventDefault(); poner(x + max / 5);
      if (x >= max) { if (!puedeCompletar || puedeCompletar()) completar(); else poner(0); }
    }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); poner(x - max / 5); }
  });
  medir();
  poner(0);
}

/** Confirmación del operario antes de verificar su columna: dice qué
 *  tiendas vacías se van a poner a 0. */
function mostrarModalConfirmarVerificacion_(seccion, fecha, nave, nombresVacias, onConfirmar) {
  prepararModalCustom_('medio');
  const custom = document.getElementById('modal-custom');
  custom.innerHTML =
    '<div class="verif-modal">' +
      '<div class="verif-modal-titulo">' + SVG_CHECK_VERIF_ + 'Verificar conteo · ' + escapeHtml(nave.etiqueta) + ' (' + escapeHtml(nave.nave) + ')</div>' +
      '<div class="verif-modal-sub">' + escapeHtml(parsearNombreAgrupacion(seccion.nombre).titulo) + ' · ' + escapeHtml(formatearFechaLarga(fecha)) + '</div>' +
      (nombresVacias.length
        ? '<div class="verif-vacias">' +
            '<div class="verif-vacias-titulo">' + nombresVacias.length + (nombresVacias.length === 1 ? ' tienda sin dato en ' : ' tiendas sin dato en ') + escapeHtml(nave.etiqueta) + ' se pondrá' + (nombresVacias.length === 1 ? '' : 'n') + ' a 0:</div>' +
            '<div class="modal-envio-chips">' + nombresVacias.map(function (t) { return '<span class="modal-envio-chip">' + escapeHtml(quitarCodigoTienda(quitarMarcadorNombre(t))) + '</span>'; }).join('') + '</div>' +
          '</div>'
        : '<div class="modal-envio-ok">' + SVG_CHECK_VERIF_ + '<span>Todas las tiendas tienen dato en ' + escapeHtml(nave.etiqueta) + '</span></div>') +
      '<div class="verif-aviso-real" role="alert">VERIFICA SOLO SI ESTÁS SEGURO DE QUE ES UN CONTEO REAL. <br>SI ES UNA PREVISIÓN, NO.</div>' +
      '<div class="verif-modal-nota">Se guarda el conteo y en Inicio se marcará en verde el check de ' + escapeHtml(nave.etiqueta) + '. Las columnas de las otras naves no se tocan. Si después cambias algún número de ' + escapeHtml(nave.etiqueta) + ', habrá que volver a verificar.</div>' +
    '</div>';
  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm verif-confirmar" id="modal-confirm-btn">Sí, verificar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () { cerrarModal(); onConfirmar(); };
}


/** Badge de estado de la cabecera de la agrupación: "En progreso" como
 *  siempre; "Definitivo enviado" ya no sale aquí, se ve en el sobre del
 *  email (en verde, con quién y cuándo). */
function badgeEstadoCabecera_(seccion) {
  return seccion.estado === 'enviado' ? '' : badgeEstado(seccion);
}


/* ---------------- PALETS POR OTRA AGRUPACIÓN ----------------
 * Al ajustar la carga, los palets que no se cargan en una tienda pueden
 * salir ese día por otra agrupación («↪ Otra agrupación» en la ventana de
 * Ajustar carga). Vienen del servidor en ESTADO.datosDiaActual.otrasAgrupacion
 * = [{ origen, destino, tienda, palets, naves: {c60, pta, cart}, por, hora }].
 * En la cabecera de cada agrupación:
 *  - destino: «+N otra agrupación» (NO se suma a los palets de la agrupación)
 *  - origen:  «−N a otra agrupación»
 * Al pulsarlas se ve de qué/a qué agrupación y qué tiendas. */
function otrasAgrupacionDia_(fecha) {
  const d = ESTADO.datosDiaActual;
  return (d && d.fecha === fecha && Array.isArray(d.otrasAgrupacion)) ? d.otrasAgrupacion : [];
}
/** Agrupaciones del día a las que se pueden mandar palets desde "origen"
 *  (todas menos ella y las que ya enviaron el definitivo). [] si el
 *  servidor todavía no tiene esta opción. */
function destinosOtraAgrupacion_(origen, fecha) {
  const d = ESTADO.datosDiaActual;
  if (!d || d.fecha !== fecha || !Array.isArray(d.otrasAgrupacion) || !Array.isArray(d.secciones)) return [];
  return d.secciones
    .filter(function (s) { return s.nombre !== origen && s.estado !== 'enviado'; })
    .map(function (s) { return s.nombre; });
}
function textoNavesOtraAgr_(n) {
  n = n || {};
  return [['c60', '60'], ['pta', 'PTA'], ['cart', 'CART.']]
    .filter(function (x) { return Number(n[x[0]]) > 0; })
    .map(function (x) { return x[1] + ': ' + n[x[0]]; }).join(' · ');
}
function cerrarPopOtraAgrupacion_() {
  const pop = document.getElementById('otra-agr-pop');
  if (pop) pop.remove();
  document.querySelectorAll('.badge-otra-agr.abierto').forEach(function (b) { b.classList.remove('abierto'); });
}
function pintarPastillasOtraAgrupacion_() {
  const d = ESTADO.datosDiaActual;
  const lista = d && Array.isArray(d.otrasAgrupacion) ? d.otrasAgrupacion : [];
  const abierta = document.querySelector('.badge-otra-agr.abierto');
  const clave = abierta ? abierta.getAttribute('data-oa-clave') : null;
  cerrarPopOtraAgrupacion_();
  document.querySelectorAll('#dia-contenido .seccion-panel[data-seccion-key]').forEach(function (panel) {
    const nombre = panel.getAttribute('data-seccion-key');
    const cont = panel.querySelector('.seccion-header-contadores');
    if (!cont) return;
    cont.querySelectorAll('.badge-otra-agr').forEach(function (b) { b.remove(); });
    const entran = lista.filter(function (o) { return o.destino === nombre; });
    const salen = lista.filter(function (o) { return o.origen === nombre; });
    const suma = function (l) { return l.reduce(function (t, o) { return t + (Number(o.palets) || 0); }, 0); };
    if (entran.length) {
      const valEl = panel.querySelector('.total-palets-valor');
      const propios = valEl ? (parseFloat(valEl.textContent) || 0) : 0;
      cont.insertAdjacentHTML('beforeend', '<button type="button" class="badge-otra-agr entra" data-oa-tipo="entra" data-oa-clave="entra|' + escapeHtml(nombre) + '" ' +
        'title="Palets de otra agrupación que van en este camión (no se suman a los palets de esta agrupación)">+' + suma(entran) + ' otra agrupación' +
        '<span class="otra-agr-camion">= ' + (propios + suma(entran)) + ' en el camión</span></button>');
    }
    if (salen.length) {
      cont.insertAdjacentHTML('beforeend', '<button type="button" class="badge-otra-agr sale" data-oa-tipo="sale" data-oa-clave="sale|' + escapeHtml(nombre) + '" ' +
        'title="Palets de esta agrupación que salen por otra">−' + suma(salen) + ' a otra agrupación</button>');
    }
    pintarFilasOtraAgrupacion_(panel);
    cont.querySelectorAll('.badge-otra-agr').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        const yaAbierta = b.classList.contains('abierto');
        cerrarPopOtraAgrupacion_();
        if (!yaAbierta) abrirPopOtraAgrupacion_(b, panel, nombre, b.getAttribute('data-oa-tipo') === 'entra' ? entran : salen, b.getAttribute('data-oa-tipo'));
      };
      if (clave && b.getAttribute('data-oa-clave') === clave) b.click();
    });
  });
}
function abrirPopOtraAgrupacion_(btn, panel, nombre, items, tipo) {
  const entra = tipo === 'entra';
  const total = items.reduce(function (t, o) { return t + (Number(o.palets) || 0); }, 0);
  // Agrupado por la otra agrupación (de dónde vienen / a dónde van).
  const grupos = {};
  const orden = [];
  items.forEach(function (o) {
    const k = entra ? o.origen : o.destino;
    if (!grupos[k]) { grupos[k] = []; orden.push(k); }
    grupos[k].push(o);
  });
  const valEl = panel.querySelector('.total-palets-valor');
  const propios = valEl ? (parseFloat(valEl.textContent) || 0) : 0;
  const titulo = parsearNombreAgrupacion(nombre).titulo;
  const pop = document.createElement('div');
  pop.id = 'otra-agr-pop';
  pop.className = 'otra-agr-pop';
  pop.innerHTML =
    '<h4>' + (entra ? '+' + total + ' palets que vienen de otra agrupación' : '−' + total + ' palets salen por otra agrupación') + '</h4>' +
    '<div class="sub">' + (entra
      ? 'Van en este camión, pero no se suman a los ' + propios + ' de ' + escapeHtml(titulo) + '.'
      : 'No van en este camión: los carga la otra agrupación.') + '</div>' +
    orden.map(function (k) {
      const g = grupos[k];
      const sub = g.reduce(function (t, o) { return t + (Number(o.palets) || 0); }, 0);
      const por = g[0] && g[0].por ? 'Puesto por ' + nombreLegible_(g[0].por) + (g[0].hora ? ' a las ' + g[0].hora : '') : '';
      return '<div class="otra-agr-grupo"><div class="t"><span>' + (entra ? 'De ' : 'Por ') + escapeHtml(k) + '</span><span>' + sub + '</span></div>' +
        '<ul>' + g.map(function (o) {
          const nv = textoNavesOtraAgr_(o.naves);
          return '<li><span>' + escapeHtml(quitarCodigoTienda(o.tienda)) + (nv ? '<small>' + escapeHtml(nv) + '</small>' : '') + '</span><b>' + o.palets + '</b></li>';
        }).join('') + '</ul>' +
        (por ? '<div class="por">' + escapeHtml(por) + '</div>' : '') +
        '<button type="button" class="ir" data-ir="' + escapeHtml(k) + '">Ir a esa agrupación →</button></div>';
    }).join('') +
    (entra ? '<div class="total"><span>Total en el camión</span><b>' + propios + ' + ' + total + ' = ' + (propios + total) + ' palets</b></div>' : '');
  document.body.appendChild(pop);
  btn.classList.add('abierto');
  // Debajo de la pastilla, sin salirse de la pantalla.
  const r = btn.getBoundingClientRect();
  const ancho = pop.offsetWidth;
  pop.style.top = Math.min(r.bottom + 8, window.innerHeight - pop.offsetHeight - 8) + 'px';
  pop.style.left = Math.max(8, Math.min(r.right - ancho, window.innerWidth - ancho - 8)) + 'px';
  pop.querySelectorAll('[data-ir]').forEach(function (b) {
    b.onclick = function () { const k = b.getAttribute('data-ir'); cerrarPopOtraAgrupacion_(); irASeccion(k); };
  });
  pop.addEventListener('click', function (e) { e.stopPropagation(); });
}
document.addEventListener('click', function (e) {
  if (!e.target.closest || (!e.target.closest('#otra-agr-pop') && !e.target.closest('.badge-otra-agr'))) cerrarPopOtraAgrupacion_();
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarPopOtraAgrupacion_(); });
window.addEventListener('scroll', function () { cerrarPopOtraAgrupacion_(); }, true);


/** Filas de solo lectura, al final de la tabla del conteo (la real y la de
 *  «Carga ajustada»), con las tiendas de otra agrupación que van en este
 *  camión: sus palets de cada nave y su total. No tienen casillas, así que
 *  no se guardan ni cuentan en los palets de esta agrupación. Si la
 *  agrupación tiene un solo grupo de palets (un camión), suman en su chip
 *  («GRUPO 1 — 27 + 6 = 33/33»). Al pulsar una fila se va a la agrupación
 *  de origen, que es donde se cambian. */
function pintarFilasOtraAgrupacion_(panel, raiz) {
  if (!panel) return;
  const d = ESTADO.datosDiaActual;
  const nombre = panel.getAttribute('data-seccion-key');
  const entran = (d && Array.isArray(d.otrasAgrupacion) ? d.otrasAgrupacion : []).filter(function (o) { return o.destino === nombre; });
  const totalOtra = entran.reduce(function (t, o) { return t + (Number(o.palets) || 0); }, 0);
  (raiz || panel).querySelectorAll('table.conteo').forEach(function (tabla) {
    // Van en un <tfoot> aparte para que nada de lo que recorre las filas
    // de tiendas (tbody tr: guardar, totales, PDF...) las tenga en cuenta.
    tabla.querySelectorAll('tfoot.tfoot-otra-agr').forEach(function (t) { t.remove(); });
    const tbody = tabla.querySelector('tbody');
    if (!tbody) return;
    // Un solo grupo de palets: los de otra agrupación suman en su chip.
    const cabeceras = tbody.querySelectorAll('tr.fila-grupo-header[data-nota-grupo-header]');
    cabeceras.forEach(function (h) {
      const antes = h.getAttribute('data-otra-agr');
      if (cabeceras.length === 1 && totalOtra) h.setAttribute('data-otra-agr', totalOtra); else h.removeAttribute('data-otra-agr');
      if (antes !== h.getAttribute('data-otra-agr') && h._recalcGrupo) h._recalcGrupo();
    });
    if (!entran.length) return;
    // Columnas: las mismas que una fila normal de tienda.
    const ref = Array.prototype.find.call(tbody.querySelectorAll('tr[data-nombre]'), function (tr) {
      return !tr.classList.contains('fila-cerrada') && !tr.classList.contains('fila-sale-excepcion');
    });
    if (!ref) return;
    const celdas = Array.prototype.map.call(ref.children, function (td) {
      const inp = td.querySelector('input[data-campo]');
      return inp ? inp.getAttribute('data-campo') : (td.classList.contains('nombre') ? 'nombre' : '');
    });
    const grupos = {};
    const orden = [];
    entran.forEach(function (o) {
      if (!grupos[o.origen]) { grupos[o.origen] = []; orden.push(o.origen); }
      grupos[o.origen].push(o);
    });
    let html = '';
    orden.forEach(function (origen) {
      const g = grupos[origen];
      const sub = g.reduce(function (t, o) { return t + (Number(o.palets) || 0); }, 0);
      const por = g[0] && g[0].por ? ' · puesto por ' + nombreLegible_(g[0].por) + (g[0].hora ? ' a las ' + g[0].hora : '') : '';
      html += '<tr class="fila-otra-agr-cab"><td colspan="' + celdas.length + '"><div class="otra-agr-cab">' +
        '<span class="flecha">↪</span><span class="t">DE ' + escapeHtml(parsearNombreAgrupacion(origen).titulo) + '</span>' +
        '<span class="por">Van en este camión' + escapeHtml(por) + '</span>' +
        '<span class="chip">' + sub + (sub === 1 ? ' palet' : ' palets') + '</span></div></td></tr>';
      g.forEach(function (o, i) {
        const n = o.naves || {};
        html += '<tr class="fila-otra-agr' + (i === g.length - 1 ? ' ultima' : '') + '" data-ir-origen="' + escapeHtml(origen) + '" title="Se cambia desde ' + escapeHtml(parsearNombreAgrupacion(origen).titulo) + '">' +
          celdas.map(function (c) {
            if (c === 'nombre') return '<td class="nombre"><div class="otra-agr-nombre">' + escapeHtml(o.tienda) + '</div><div class="otra-agr-sub">Otra agrupación</div></td>';
            if (c === 'c60' || c === 'pta' || c === 'cart') {
              const v = Number(n[c]) || 0;
              return '<td><span class="otra-agr-celda' + (v ? '' : ' cero') + '">' + (v || '') + '</span></td>';
            }
            if (c === 'total') return '<td><span class="otra-agr-celda total">' + (Number(o.palets) || 0) + '</span></td>';
            return '<td></td>';
          }).join('') + '</tr>';
      });
    });
    tabla.insertAdjacentHTML('beforeend', '<tfoot class="tfoot-otra-agr">' + html + '</tfoot>');
    tabla.querySelectorAll('tfoot.tfoot-otra-agr tr.fila-otra-agr[data-ir-origen]').forEach(function (tr) {
      tr.onclick = function () { irASeccion(tr.getAttribute('data-ir-origen')); };
    });
  });
}
