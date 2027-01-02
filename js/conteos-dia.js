/* SALIDAS · js/conteos-dia.js — Conteos diarios: contenido del día y autorefresco */

/* ---------------- CONTENIDO DEL DÍA ---------------- */
function cargarConteoDia() {
  const cont = document.getElementById('dia-contenido');
  cont.innerHTML = '<div class="loader"><span class="spinner-navy"></span><div>Cargando conteo…</div></div>';
  document.getElementById('resumen-body').innerHTML = '<div class="resumen-vacio cargando-linea"><span class="spinner-mini"></span>Cargando…</div>';
  // Se devuelve la promesa para que quien necesite hacer algo justo
  // después de que el contenido ya esté pintado (p.ej. irAAgrupacionDesdeInicio_,
  // que hace scroll hasta una agrupación concreta) pueda encadenarse con
  // .then() en vez de adivinar cuándo ha terminado de cargar.
  const promesa = llamarApi_('getConteoDia', [ESTADO.fecha])
    .then(renderContenidoDia)
    .catch(mostrarErrorServidor);
  iniciarAutorefrescoConteoDia_();
  return promesa;
}

/**
 * AUTORREFRESCO EN VIVO: varias personas pueden tener esta misma pantalla
 * abierta a la vez en ordenadores distintos, así que cada cierto tiempo
 * se vuelve a consultar el conteo del día en silencio, para que si otro
 * ordenador guarda o envía algo, aquí se vea sin tener que recargar la
 * página a mano.
 *
 * La regla de oro es que NUNCA debe notarse mientras se está trabajando:
 * - No se toca ninguna agrupación con cambios sin guardar, un guardado en
 *   curso, o el foco (el cursor escribiendo) dentro de ella — ver
 *   panel._enUso() en crearSeccionPanel. Esa agrupación se deja tal cual
 *   y se reintenta en el siguiente sondeo.
 * - Una agrupación "libre" solo se reconstruye si sus datos han cambiado
 *   de verdad (se compara con panel._firma); si no hay nada nuevo no se
 *   toca el DOM para no perder el scroll ni el estado colapsado/expandido.
 * - Nunca se mueve el scroll ni se muestra ningún loader/spinner: es un
 *   refresco silencioso, no una recarga.
 * - Se pausa solo cuando la ventana está oculta (minimizada, en otra
 *   pestaña o con otra app a pantalla completa encima) o cuando se sale de
 *   la pantalla de conteos, para no gastar peticiones ni cuota de logs de
 *   Supabase. Al volver a la ventana se refresca al momento y se reinicia
 *   la cuenta atrás, igual que en GIDT.
 * - Cada sondeo son 3 llamadas a Supabase (conteo, verificaciones y
 *   cambios tras verificar), por eso el intervalo es de 15 s y no menos.
 */
let CONTEO_REFRESCO_INTERVALO_ = null;
let CONTEO_REFRESCO_EN_VUELO_ = false;
const CONTEO_REFRESCO_MS_ = 30000;

// Temporizador visual (topbar, junto al reloj): puramente decorativo, no
// afecta en nada a cuándo se sondea de verdad — solo pinta la cuenta atrás
// hasta la próxima vez que el setInterval de arriba vaya a mirar. Ver
// actualizarTemporizadorRefrescoConteo_().
let CONTEO_REFRESCO_PROX_TS_ = null; // marca de tiempo (Date.now()) del próximo sondeo
let CONTEO_REFRESCO_TICK_INTERVALO_ = null; // repinta el número cada segundo

function iniciarAutorefrescoConteoDia_() {
  if (CONTEO_REFRESCO_INTERVALO_) clearInterval(CONTEO_REFRESCO_INTERVALO_);
  CONTEO_REFRESCO_PROX_TS_ = Date.now() + CONTEO_REFRESCO_MS_;
  CONTEO_REFRESCO_INTERVALO_ = setInterval(function () {
    CONTEO_REFRESCO_PROX_TS_ = Date.now() + CONTEO_REFRESCO_MS_;
    if (ESTADO.vista !== 'conteos') {
      clearInterval(CONTEO_REFRESCO_INTERVALO_);
      CONTEO_REFRESCO_INTERVALO_ = null;
      CONTEO_REFRESCO_PROX_TS_ = null;
      return;
    }
    if (document.hidden) return; // pestaña en segundo plano: no gastar peticiones de balde
    refrescarConteoDiaEnVivo_();
  }, CONTEO_REFRESCO_MS_);
  iniciarTicTacRefrescoConteo_();
}

// Al volver a la ventana tras tenerla oculta, refrescar al momento (para no
// ver datos de hace rato) y reiniciar el ciclo para que el siguiente sondeo
// sea dentro de 15 s y no se solape con este.
document.addEventListener('visibilitychange', function () {
  if (document.hidden || ESTADO.vista !== 'conteos' || !CONTEO_REFRESCO_INTERVALO_) return;
  iniciarAutorefrescoConteoDia_();
  refrescarConteoDiaEnVivo_();
});

/** Arranca (si no estaba ya en marcha) el repintado cada segundo del
 *  numerito de cuenta atrás del topbar. Se para solo en cuanto se sale de
 *  la vista de conteos (ver actualizarTemporizadorRefrescoConteo_), así que
 *  no hace falta pararlo a mano al cambiar de pantalla. */
function iniciarTicTacRefrescoConteo_() {
  if (CONTEO_REFRESCO_TICK_INTERVALO_) return; // ya en marcha, no duplicar
  actualizarTemporizadorRefrescoConteo_();
  CONTEO_REFRESCO_TICK_INTERVALO_ = setInterval(actualizarTemporizadorRefrescoConteo_, 1000);
}

function actualizarTemporizadorRefrescoConteo_() {
  const el = document.getElementById('topbar-refresco-conteo');
  if (!el) return;
  if (ESTADO.vista !== 'conteos') {
    el.textContent = '';
    if (CONTEO_REFRESCO_TICK_INTERVALO_) { clearInterval(CONTEO_REFRESCO_TICK_INTERVALO_); CONTEO_REFRESCO_TICK_INTERVALO_ = null; }
    return;
  }
  if (CONTEO_REFRESCO_PROX_TS_ === null) { el.textContent = ''; return; }
  const segundos = Math.max(0, Math.round((CONTEO_REFRESCO_PROX_TS_ - Date.now()) / 1000));
  el.innerHTML = '<span class="punto-refresco"></span>' + segundos + 's';
}

/** Pequeño destello del puntito (se pone del color ámbar un instante) cada
 *  vez que de verdad se ha completado un sondeo, para poder confirmar de
 *  un vistazo que el autorefresco sigue vivo sin tener que fijarse en el
 *  número. Puramente visual: no cambia ningún dato ni ningún temporizador. */
function marcarRefrescoConteoRealizado_() {
  const el = document.getElementById('topbar-refresco-conteo');
  if (!el) return;
  el.classList.add('recien-refrescado');
  setTimeout(function () { el.classList.remove('recien-refrescado'); }, 900);
}

// Cada vez que desde esta pantalla se envía algo (previsión o definitivo)
// sube este contador: un sondeo que se pidió ANTES trae datos de antes del
// envío y, si llegara después, volvería a pintar el acceso rápido y la
// agrupación como estaban. Ese sondeo se descarta y se pide otro.
let CONTEO_REFRESCO_SERIE_ = 0;
let CONTEO_REFRESCO_PENDIENTE_ = false;

function refrescarConteoDiaEnVivo_() {
  if (CONTEO_REFRESCO_EN_VUELO_) return; // ya hay un sondeo en curso, no solapar
  const fechaDelSondeo = ESTADO.fecha;
  const serieDelSondeo = CONTEO_REFRESCO_SERIE_;
  CONTEO_REFRESCO_EN_VUELO_ = true;
  llamarApi_('getConteoDia', [fechaDelSondeo])
    .then(function (data) {
      // Si mientras tanto el usuario cambió de fecha o de pantalla, esta
      // respuesta ya no vale: se descarta en silencio.
      if (ESTADO.vista !== 'conteos' || ESTADO.fecha !== fechaDelSondeo) return;
      // Se pidió antes de un envío hecho aquí: trae datos viejos.
      if (serieDelSondeo !== CONTEO_REFRESCO_SERIE_) { CONTEO_REFRESCO_PENDIENTE_ = true; return; }
      marcarRefrescoConteoRealizado_();
      aplicarRefrescoConteoDiaEnVivo_(data);
    })
    .catch(function () {
      // Un fallo puntual del sondeo en segundo plano no debe interrumpir
      // a nadie con un error: se reintenta solo en el siguiente ciclo.
    })
    .finally(function () {
      CONTEO_REFRESCO_EN_VUELO_ = false;
      if (CONTEO_REFRESCO_PENDIENTE_) {
        CONTEO_REFRESCO_PENDIENTE_ = false;
        if (ESTADO.vista === 'conteos') refrescarConteoDiaEnVivo_();
      }
    });
}

/** Justo después de enviar una previsión o un definitivo: vuelve a pedir el
 *  día al servidor para que el acceso rápido, los contadores de la franja
 *  y el resto de agrupaciones queden al día sin esperar al siguiente
 *  sondeo ni tener que volver a entrar en Conteos Diarios. */
function refrescarConteoDiaTrasEnvio_() {
  CONTEO_REFRESCO_SERIE_++;
  if (ESTADO.vista !== 'conteos') return;
  if (CONTEO_REFRESCO_EN_VUELO_) { CONTEO_REFRESCO_PENDIENTE_ = true; return; }
  refrescarConteoDiaEnVivo_();
}

function aplicarRefrescoConteoDiaEnVivo_(data) {
  ESTADO.datosDiaActual = data;
  // El resumen del día y el acceso rápido no tienen inputs ni foco que
  // proteger, así que se repintan siempre enteros: es barato y mantiene
  // esos contadores/puntos de estado siempre al día.
  renderResumenDia(data);
  renderMenuRapido(data);
  pintarSubbarraConteo_(data);

  if (data.bloqueada || !data.dia || !data.secciones || !data.secciones.length) return;

  const cont = document.getElementById('dia-contenido');
  if (!cont) return;
  const panelesActuales = cont.querySelectorAll('.seccion-panel[data-seccion-key]');
  const panelesPorClave = {};
  panelesActuales.forEach(function (p) { panelesPorClave[p.getAttribute('data-seccion-key')] = p; });

  // Ha cambiado la lista de agrupaciones del día (al cambiar la ubicación u
  // hora de carga de una ruta cambia su nombre; o se ha creado, borrado o
  // reordenado alguna): los paneles ya no se pueden emparejar por nombre,
  // así que se vuelve a pintar el día entero. Si alguien está escribiendo
  // en alguna agrupación, se espera al siguiente sondeo para no perder nada.
  const nombresPantalla = Array.prototype.map.call(panelesActuales, function (p) { return p.getAttribute('data-seccion-key'); });
  const nombresServidor = data.secciones.map(function (s) { return s.nombre; });
  if (nombresPantalla.join('\n') !== nombresServidor.join('\n')) {
    const enUso = Array.prototype.some.call(panelesActuales, function (p) { return p._enUso && p._enUso(); });
    if (enUso) return;
    const scrollY = window.scrollY;
    renderContenidoDia(data);
    window.scrollTo(0, scrollY);
    return;
  }

  data.secciones.forEach(function (seccion) {
    const panelViejo = panelesPorClave[seccion.nombre];
    if (!panelViejo) return; // no debería pasar: la lista ya se ha comparado arriba
    if (panelViejo._enUso && panelViejo._enUso()) return; // el usuario está trabajando aquí: no tocar
    const firmaNueva = JSON.stringify([seccion, data.dia, data.esHoy]);
    if (panelViejo._firma === firmaNueva) return; // sin cambios de verdad: no reconstruir el DOM para nada
    const panelNuevo = crearSeccionPanel(seccion, data.dia, data.fecha, data.esHoy);
    panelViejo.replaceWith(panelNuevo);
  });
  // «+N otra agrupación» / «−N a otra agrupación» en las cabeceras.
  pintarPastillasOtraAgrupacion_();
}

function renderContenidoDia(data) {
  ESTADO.datosDiaActual = data;
  const cont = document.getElementById('dia-contenido');
  const wrap = document.createElement('div');

  const fechaLarga = formatearFechaLarga(data.fecha);
  const topbarFecha = document.getElementById('topbar-fecha');
  if (topbarFecha) topbarFecha.textContent = fechaLarga;
  pintarEtiquetaConteoEspecial_(data);
  pintarSubbarraConteo_(data);

  if (data.bloqueada) {
    const msg = document.createElement('div');
    msg.className = 'sin-conteo-msg';
    msg.textContent = 'Esta fecha todavía no está disponible: solo se puede consultar/editar el conteo de hoy y de mañana.';
    wrap.appendChild(msg);
    cont.innerHTML = '';
    cont.appendChild(wrap);
    document.getElementById('resumen-body').innerHTML = '<div class="resumen-vacio">Fecha no disponible todavía.</div>';
    const menuRapido = document.getElementById('menu-rapido-body');
    if (menuRapido) menuRapido.innerHTML = '<div class="menu-rapido-vacio">Fecha no disponible todavía.</div>';
    return;
  }

  // Conteo especial: ya no sale como franja aquí, sino como etiqueta
  // naranja "CONTEO ESPECIAL" en la barra azul, junto a la fecha (ver
  // pintarEtiquetaConteoEspecial_).

  if (!data.dia) {
    const msg = document.createElement('div');
    msg.className = 'sin-conteo-msg';
    msg.textContent = 'Este día de la semana no tiene hoja de conteo. Puedes añadir una nota si necesitas dejar constancia de algo.';
    wrap.appendChild(msg);
  } else if (!data.secciones.length) {
    const msg = document.createElement('div');
    msg.className = 'sin-conteo-msg';
    msg.textContent = 'Esta hoja ("' + data.dia + '") todavía no tiene ninguna ruta configurada.';
    wrap.appendChild(msg);
  } else {
    // Datos antiguos sin cerrar (se mandó previsión pero nunca el
    // definitivo, y ha llegado otra semana): el backend ya los ha vaciado
    // solo con leer el conteo (ver getConteoDia/limpiarDatosAntiguosSiProcede_
    // en el backend); aquí solo se avisa de que ha pasado, para que no
    // parezca que el conteo aparece "vacío" de la nada sin explicación.
    const avisos = data.secciones
      .filter(function (s) { return s.datosAntiguosLimpiados; })
      .map(function (s) { return { titulo: parsearNombreAgrupacion(s.nombre).titulo, fecha: s.datosAntiguosLimpiados }; });
    if (avisos.length) {
      const aviso = document.createElement('div');
      aviso.className = 'aviso-datos-antiguos';
      aviso.innerHTML =
        '<strong>Aviso:</strong> se han vaciado datos sin cerrar de una fecha anterior (nunca se envió el definitivo) en: ' +
        avisos.map(function (a) { return escapeHtml(a.titulo) + ' (' + escapeHtml(a.fecha) + ')'; }).join(', ') + '.';
      wrap.appendChild(aviso);
    }

    data.secciones.forEach(function (seccion) {
      wrap.appendChild(crearSeccionPanel(seccion, data.dia, data.fecha, data.esHoy));
    });
  }

  cont.innerHTML = '';
  cont.appendChild(wrap);

  // «+» de Observaciones importantes: añadir una observación (del día o de agrupación).
  document.getElementById('btn-nota-dia').onclick = function () {
    abrirModalAnadirObservacionDia_(data);
  };

  renderResumenDia(data);
  renderMenuRapido(data);
  // «+N otra agrupación» / «−N a otra agrupación» en las cabeceras.
  pintarPastillasOtraAgrupacion_();
}

/**
 * Lista de acceso rápido (sidebar izquierdo, debajo de la leyenda) con todas
 * las agrupaciones del día. Al pulsar una, se hace scroll y se expande esa
 * sección en el contenido principal (reutiliza irASeccion, la misma función
 * que usa el resumen del día).
 */
/** Estado a mostrar (color del punto) en "Acceso rápido a agrupación" para
 *  una sección. seccion.estado ('pendiente' | 'progreso' | 'enviado') y
 *  seccion.previsionEnviada son datos independientes (se puede enviar una
 *  previsión sin que eso cambie seccion.estado), así que aquí se combinan
 *  con una prioridad clara: definitivo enviado > previsión enviada > en
 *  progreso > pendiente. Se usa tanto al pintar el menú por primera vez
 *  como al actualizarlo en vivo tras enviar previsión/definitivo. */
function claseEstadoMenuRapido_(seccion) {
  if (seccion.estado === 'enviado') return 'estado-enviado';
  if (seccion.previsionEnviada) return 'estado-prevision';
  if (seccion.estado === 'progreso') return 'estado-progreso';
  return 'estado-pendiente';
}

/** Texto del tooltip (title) del punto de "Acceso rápido a agrupación",
 *  a juego con claseEstadoMenuRapido_. */
function tituloEstadoMenuRapido_(seccion) {
  switch (claseEstadoMenuRapido_(seccion)) {
    case 'estado-enviado': return 'Definitivo enviado';
    case 'estado-prevision': return 'Previsión enviada';
    case 'estado-progreso': return 'En progreso';
    default: return 'Sin empezar';
  }
}

/** Conteo bloqueado por la carga (carga ajustada o previsión enviada que
 *  un administrador no ha desbloqueado): misma regla que el candado de la
 *  cabecera de la agrupación (hayCargaAjustada_ en conteos-panel.js). */
function cargaBloqueadaMenuRapido_(seccion) {
  const c = seccion.carga;
  return !!(c && c.origen !== 'definitivo' && seccion.estado !== 'enviado' && Array.isArray(c.lista) && !c.desbloqueada);
}

const SVG_CANDADO_MENU_RAPIDO_ = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

/** Punto de estado de "Acceso rápido a agrupación": con el conteo
 *  bloqueado pasa a ser un candado, del mismo color que tendría el punto. */
function pintarPuntoMenuRapido_(item, seccion) {
  const dot = item.querySelector('.dot');
  if (!dot) return;
  const bloqueada = cargaBloqueadaMenuRapido_(seccion);
  if (dot.classList.contains('candado') !== bloqueada) {
    dot.classList.toggle('candado', bloqueada);
    dot.innerHTML = bloqueada ? SVG_CANDADO_MENU_RAPIDO_ : '';
  }
  dot.title = tituloEstadoMenuRapido_(seccion) +
    (bloqueada ? ' · Conteo bloqueado (' + (seccion.carga.origen === 'prevision' ? 'previsión enviada' : 'carga ajustada') + ')' : '');
}

let MENU_RAPIDO_ESTADO = { secciones: [], filtro: '', texto: '' };

function renderMenuRapido(data) {
  MENU_RAPIDO_ESTADO.secciones = data.secciones || [];
  // Si se cambia de día y el input de búsqueda sigue en pantalla (el panel
  // no se destruye al recargar el conteo), respetamos lo que haya escrito;
  // el propio input conserva su valor porque el shell no se vuelve a pintar.
  pintarMenuRapido_();
}

/** Repinta "Acceso rápido a agrupación" aplicando MENU_RAPIDO_ESTADO.filtro
 *  (ya normalizado sin acentos/mayúsculas). Una agrupación se muestra si su
 *  propio nombre coincide, o si coincide el nombre de alguna tienda dentro
 *  de ella (en ese caso se sigue abriendo la agrupación entera al pulsar,
 *  igual que el resto de accesos rápidos). */
function pintarMenuRapido_() {
  const body = document.getElementById('menu-rapido-body');
  if (!body) return;

  const secciones = MENU_RAPIDO_ESTADO.secciones;
  if (!secciones.length) {
    body.innerHTML = '<div class="menu-rapido-vacio">Sin agrupaciones para este día.</div>';
    return;
  }

  const filtro = MENU_RAPIDO_ESTADO.filtro;
  const secccionesFiltradas = !filtro ? secciones : secciones.filter(function (seccion) {
    const titulo = parsearNombreAgrupacion(seccion.nombre).titulo;
    if (normalizarBusquedaPlantilla_(titulo).indexOf(filtro) !== -1) return true;
    // Una tienda que ese día sale por otra agrupación (cambio puntual) solo
    // cuenta en la agrupación por la que sale, no en la de siempre.
    return (seccion.tiendas || []).some(function (t) { return !t.salePorExcepcion && normalizarBusquedaPlantilla_(t.nombre).indexOf(filtro) !== -1; });
  });

  if (!secccionesFiltradas.length) {
    body.innerHTML = '<div class="menu-rapido-sin-resultados">Ninguna agrupación ni tienda coincide con la búsqueda.</div>';
    return;
  }

  body.innerHTML = '';
  secccionesFiltradas.forEach(function (seccion) {
    const titulo = parsearNombreAgrupacion(seccion.nombre).titulo;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'menu-rapido-item ' + claseEstadoMenuRapido_(seccion);
    btn.setAttribute('data-seccion-key', seccion.nombre);
    btn.innerHTML =
      '<span class="dot"></span>' +
      '<span class="titulo">' + escapeHtml(titulo) + '</span>' +
      '<span class="count">' + seccion.tiendas.filter(function (t) { return !t.salePorExcepcion; }).length + '</span>';
    pintarPuntoMenuRapido_(btn, seccion);
    btn.onclick = function () { irASeccion(seccion.nombre); };
    body.appendChild(btn);
  });
}

/** Actualiza en vivo el color del punto de una agrupación en "Acceso rápido
 *  a agrupación" (p.ej. de pendiente/progreso a previsión enviada, o a
 *  definitivo enviado), sin repintar todo el menú. Se usa desde
 *  aplicarResultadoEnvio_ para que el menú lateral quede sincronizado con
 *  el panel aunque ya no se recargue todo el cuadrante al enviar. Recibe
 *  la sección completa (no solo el estado) porque el color depende de la
 *  combinación estado + previsionEnviada (ver claseEstadoMenuRapido_). */
function actualizarMenuRapidoItem_(seccion) {
  const item = document.querySelector('.menu-rapido-item[data-seccion-key="' + CSS.escape(seccion.nombre) + '"]');
  if (!item) return;
  item.classList.remove('estado-pendiente', 'estado-progreso', 'estado-prevision', 'estado-enviado');
  item.classList.add(claseEstadoMenuRapido_(seccion));
  pintarPuntoMenuRapido_(item, seccion);
}

function crearNotaChip(n) {
  const div = document.createElement('div');
  div.className = 'nota-chip' + (n.tipo === 'cierre' ? ' tipo-cierre' : '');
  const span = document.createElement('span');
  span.className = 'txt';
  span.textContent = n.texto;
  const del = document.createElement('button');
  del.className = 'del';
  del.type = 'button';
  del.innerHTML = '&times;';
  del.onclick = function () {
    appConfirm('Eliminar nota', '¿Seguro que quieres eliminar esta nota?', function () {
      eliminarObservacionYRecargar(n.id);
    });
  };
  div.appendChild(span);
  div.appendChild(del);
  return div;
}

/**
 * Chip de solo lectura para una nota/instrucción de carga que viene escrita
 * en la propia hoja de Excel de ese día (ej. "1 CAMIÓN 33 P. + ... TODOS LOS
 * LUNES"). No tiene botón de borrar porque no vive en la hoja
 * "Observaciones": para cambiarla hay que editar la celda en la hoja del día.
 */
function crearNotaCargaChip(texto) {
  const div = document.createElement('div');
  div.className = 'nota-carga-chip';
  div.innerHTML =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13"/><path d="M16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>' +
    '<span>' + escapeHtml(texto) + '</span>';
  return div;
}


/** Etiqueta naranja "CONTEO ESPECIAL" en la barra azul, a la derecha de la
 *  fecha y del botón de imprimir: solo los días con conteo especial (esa
 *  fecha usa una plantilla propia de "Rutas y tiendas" en vez de la del día
 *  de la semana). El detalle sale al pasar el ratón. */
function pintarEtiquetaConteoEspecial_(data) {
  const fechaWrap = document.getElementById('topbar-fecha-wrap');
  if (!fechaWrap) return;
  let etiqueta = document.getElementById('topbar-conteo-especial');
  if (!etiqueta) {
    etiqueta = document.createElement('span');
    etiqueta.id = 'topbar-conteo-especial';
    etiqueta.className = 'topbar-conteo-especial';
    etiqueta.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>' +
      '<span>CONTEO ESPECIAL</span>';
    fechaWrap.appendChild(etiqueta);
  }
  const esEspecial = !!(data && data.diaEspecial && !data.bloqueada);
  etiqueta.hidden = !esEspecial;
  etiqueta.title = esEspecial
    ? 'Este día no usa la plantilla normal del ' + DIAS_SEMANA_ES[new Date(data.fecha + 'T12:00:00').getDay()] + ': las rutas y tiendas son las configuradas para esta fecha.'
    : '';
}

/**
 * Botón "Añadir" de "Observaciones importantes" (sidebar derecho del
 * conteo diario). Antes guardaba directamente una nota general del día;
 * ahora pregunta primero dónde va la observación:
 *  - "Observación del día": la nota general de siempre (agrupacion vacía).
 *  - "Observación de agrupación": la misma nota de ese día pero ligada a
 *    una agrupación (igual que la "Nota de agrupación" del Gestor de
 *    observaciones), con un desplegable de las agrupaciones del día.
 * No hay ninguna opción marcada al abrir: hay que elegir una para guardar.
 * Ambas se guardan solo para la fecha que se está viendo.
 */
function abrirModalAnadirObservacionDia_(data) {
  const secciones = (data && data.secciones) || [];
  let tipo = null;

  const box = document.getElementById('modal-box');
  ['ancho', 'medio', 'peligro', 'usuario-form', 'gestor-obs'].forEach(function (c) { box.classList.remove(c); });
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Añadir observación importante';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const opcionesAgrupacion = secciones.map(function (s) {
    return '<option value="' + escapeAttr(s.nombre) + '">' + escapeHtml(parsearNombreAgrupacion(s.nombre).titulo) + '</option>';
  }).join('');

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="gestor-form">' +
      '<div class="gestor-campo">' +
        '<label>¿Dónde quieres añadirla?</label>' +
        '<div class="gestor-tipo-pills gestor-pills-2">' +
          '<button type="button" class="gestor-tipo-pill" data-tipo-obs="dia">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>' +
            'Observación del día</button>' +
          '<button type="button" class="gestor-tipo-pill" data-tipo-obs="agrupacion"' + (secciones.length ? '' : ' disabled title="No hay agrupaciones este día"') + '>' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>' +
            'Observación de agrupación</button>' +
        '</div>' +
        '<div class="gestor-campo-ayuda" id="obs-dia-tipo-error" style="display:none;color:#b42318;margin-top:6px;">Elige si es del día o de agrupación.</div>' +
      '</div>' +
      '<div class="gestor-campo modal-campo" id="obs-dia-agrupacion-campo" style="display:none;">' +
        '<label for="obs-dia-agrupacion">Agrupación</label>' +
        '<select id="obs-dia-agrupacion"><option value="">Selecciona una agrupación…</option>' + opcionesAgrupacion + '</select>' +
        '<div class="gestor-campo-ayuda" id="obs-dia-agrupacion-error" style="display:none;color:#b42318;margin-top:6px;">Selecciona una agrupación.</div>' +
      '</div>' +
      '<div class="gestor-campo">' +
        '<label for="obs-dia-texto">Observación</label>' +
        '<textarea id="obs-dia-texto" placeholder="Escribe la observación…"></textarea>' +
      '</div>' +
    '</div>';

  const textarea = document.getElementById('obs-dia-texto');
  textarea.oninput = function (e) {
    const el = e.target;
    const inicio = el.selectionStart, fin = el.selectionEnd;
    el.value = el.value.toUpperCase();
    el.setSelectionRange(inicio, fin);
  };

  const pills = custom.querySelectorAll('[data-tipo-obs]');
  pills.forEach(function (pill) {
    pill.onclick = function () {
      tipo = pill.getAttribute('data-tipo-obs');
      pills.forEach(function (p) { p.classList.toggle('activa', p === pill); });
      document.getElementById('obs-dia-tipo-error').style.display = 'none';
      document.getElementById('obs-dia-agrupacion-campo').style.display = tipo === 'agrupacion' ? '' : 'none';
      textarea.placeholder = tipo === 'agrupacion'
        ? 'Escribe la observación para esta agrupación…'
        : 'Escribe una observación general para este día…';
      if (tipo === 'agrupacion') document.getElementById('obs-dia-agrupacion').focus();
      else textarea.focus();
    };
  });
  document.getElementById('obs-dia-agrupacion').onchange = function () {
    document.getElementById('obs-dia-agrupacion-error').style.display = 'none';
  };

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    titulo: 'Añadir observación',
    sup: data && data.dia ? data.dia : 'Conteo diario',
    listo: function () {
      if (!tipo) return 'Elige si es del día o de agrupación';
      if (tipo === 'agrupacion' && !document.getElementById('obs-dia-agrupacion').value) return 'Elige la agrupación';
      return !!textarea.value.trim() || 'Escribe la observación';
    }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    if (!tipo) { document.getElementById('obs-dia-tipo-error').style.display = ''; return; }
    let agrupacion = '';
    if (tipo === 'agrupacion') {
      agrupacion = document.getElementById('obs-dia-agrupacion').value;
      if (!agrupacion) {
        document.getElementById('obs-dia-agrupacion-error').style.display = '';
        document.getElementById('obs-dia-agrupacion').focus();
        return;
      }
    }
    const texto = textarea.value.trim();
    if (!texto) { textarea.focus(); return; }
    cerrarModal();
    guardarObservacionYRecargar({ fecha: ESTADO.fecha, dia: data.dia || '', agrupacion: agrupacion, tienda: '', tipo: 'nota', texto: texto });
  };
}
