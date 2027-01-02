/* SALIDAS · js/festivos.js — Gestión de festivos */

/* ---------------- GESTIÓN FESTIVOS ----------------
 * Resumen de todas las notas y cierres de tienda guardados (pasados y
 * futuros), construido sin necesitar un endpoint nuevo: se recorre mes a
 * mes con getMesCalendario (que ya trae qué días tienen notas/cierres) y
 * solo se pide el detalle completo (getConteoDia) de los días marcados.
 *
 * Por defecto se muestra 1 mes (navegable con las flechas). Además hay
 * filtros por texto (tienda/agrupación/contenido), por tipo (cierre u
 * observación) y, opcionalmente, un rango de fechas personalizado que
 * sustituye a la navegación mensual mientras esté activo. Los filtros de
 * texto/tipo se aplican en el cliente sobre los datos ya cargados
 * (FESTIVOS_ESTADO.datosCache), sin volver a pedir nada al servidor; solo
 * cambiar de mes o de rango de fechas dispara una nueva carga.
 */
let FESTIVOS_ESTADO = {
  semanaInicio: null,    // 'YYYY-MM-DD' del lunes de la semana mostrada (navegación semanal por defecto)
  idSolicitud: 0,
  cargando: false,       // se están pidiendo los días de otra semana o rango (columnas ya pintadas, sin datos)
  rangoCargado: null,    // 'inicio|fin' de lo que hay en datosCache
  datosCache: [],        // conteo completo (getConteoDia) de los días del rango que sí tienen notas/cierres
  diasPendientes: {},    // fechas que se están pidiendo todavía: su columna sale con «Cargando…»
  diasActualizando: {},  // fechas que se vuelven a pedir tras guardar o borrar algo (columna atenuada)
  diasFallidos: {},      // fechas que no se han podido cargar: su columna lo dice y deja reintentar
  diasRango: [],         // TODAS las fechas del rango actual, en orden (aunque no tengan nada guardado)
  filtroTexto: '',
  filtroTipo: 'todos',   // 'todos' | 'cierre' | 'nota'
  filtroDesde: null,     // 'YYYY-MM-DD' -- si desde+hasta están definidos, sustituye la navegación semanal
  filtroHasta: null,
  fechasEspeciales: {}    // { 'YYYY-MM-DD': true } de las fechas con conteo especial
};

/** Suma (o resta) días a una fecha 'YYYY-MM-DD' y devuelve otra fecha en el mismo formato. */
function sumarDias_(fecha, delta) {
  const d = new Date(fecha + 'T12:00:00');
  d.setDate(d.getDate() + delta);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

/** Devuelve el lunes ('YYYY-MM-DD') de la semana a la que pertenece la fecha dada. */
function lunesDeSemana_(fecha) {
  const dow = new Date(fecha + 'T12:00:00').getDay(); // 0=domingo..6=sábado
  return sumarDias_(fecha, -((dow + 6) % 7));
}

/** Enumera todas las fechas ('YYYY-MM-DD') entre inicio y fin, ambos incluidos. */
function diasDeRango_(inicio, fin) {
  const out = [];
  let cursor = inicio, guard = 0;
  while (cursor <= fin && guard < 400) { out.push(cursor); cursor = sumarDias_(cursor, 1); guard++; }
  return out;
}

function sumarMeses_(anioMes, delta) {
  const partes = anioMes.split('-').map(Number);
  let anio = partes[0], mes = partes[1] - 1 + delta;
  anio += Math.floor(mes / 12);
  mes = ((mes % 12) + 12) % 12;
  return anio + '-' + pad2(mes + 1);
}

function mesesEnRango_(inicio, fin) {
  const out = [];
  let cursor = inicio, guard = 0;
  while (cursor <= fin && guard < 60) {
    out.push(cursor);
    cursor = sumarMeses_(cursor, 1);
    guard++;
  }
  return out;
}

function formatearFechaCorta_(fecha) {
  const d = new Date(fecha + 'T12:00:00');
  return d.getDate() + ' ' + MESES_ES[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear();
}

function renderAdminFestivos() {
  if (!FESTIVOS_ESTADO.semanaInicio) FESTIVOS_ESTADO.semanaInicio = lunesDeSemana_(hoyStr());
  FESTIVOS_ESTADO.filtroTexto = '';
  FESTIVOS_ESTADO.rangoCargado = null; // pantalla recién abierta: se pide todo de nuevo

  const cont = document.getElementById('admin-contenido');
  if (!cont) return;
  cont.innerHTML =
    '<div class="vista-card">' +
      '<div class="festivos-fijo">' +
        '<div class="vista-card-header">' +
          '<h2>Bloqueos y cambios</h2>' +
          '<div class="festivos-stats festivos-stats-mini" id="festivos-stats"></div>' +
          // Selector de semana: flechas y, al pulsar la fecha, un
          // calendario para ir directamente a cualquier semana.
          '<div class="festivos-semana-nav" id="festivos-semana-nav">' +
            '<div class="festivos-semana-caja">' +
              '<button type="button" class="nav" id="festivos-prev" aria-label="Semana anterior" title="Semana anterior">' +
                '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
              '<button type="button" class="rango" id="festivos-rango-btn" title="Elegir la semana en el calendario" aria-haspopup="true" aria-expanded="false">' +
                '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>' +
                '<span id="festivos-rango"></span></button>' +
              '<button type="button" class="nav" id="festivos-next" aria-label="Semana siguiente" title="Semana siguiente">' +
                '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button>' +
            '</div>' +
            '<div class="festivos-cal" id="festivos-cal" hidden></div>' +
          '</div>' +
          '<div class="vista-card-header-acciones">' +
            '<button type="button" class="btn-festivos-filtro" id="btn-festivos-filtro-toggle" title="Filtrar" aria-label="Filtrar" aria-haspopup="dialog" aria-expanded="false">' +
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/></svg>' +
              '<span class="badge-punto" id="festivos-filtro-badge" style="display:none;"></span>' +
            '</button>' +
            '<button type="button" class="btn-anadir-obs" id="btn-festivos-anadir">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>' +
              'Añadir bloqueo / observación</button>' +
            // Ventanita del filtro (se abre al pulsar su icono). Se aplica al
            // momento, sin cerrar, para ir viendo el resultado detrás.
            '<div class="festivos-filtros" id="festivos-filtros-panel" role="dialog" aria-label="Filtrar" hidden>' +
              '<div class="festivos-filtros-cab"><span>Filtrar</span>' +
                '<button type="button" id="festivos-limpiar-filtros" title="Quitar todos los filtros" aria-label="Quitar todos los filtros">' +
                  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>' +
                '<button type="button" id="festivos-cerrar-filtros" title="Cerrar" aria-label="Cerrar">' +
                  '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
              '</div>' +
              '<label class="festivos-filtros-tit" for="festivos-buscar">Buscar</label>' +
              '<div class="festivos-filtro-busqueda">' +
                '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>' +
                '<input type="text" id="festivos-buscar" autocomplete="off" placeholder="Tienda, agrupación o texto…">' +
              '</div>' +
              '<div class="festivos-filtros-tit">Qué se ve</div>' +
              '<div class="festivos-filtro-tipo" id="festivos-filtro-tipo">' +
                [['todos', 'Todos'], ['cierre', 'Bloqueos'], ['nota', 'Notas'], ['cambio', 'Cambios']].map(function (x) {
                  return '<button type="button"' + (FESTIVOS_ESTADO.filtroTipo === x[0] ? ' class="activo"' : '') + ' data-tipo="' + x[0] + '">' + x[1] + '</button>';
                }).join('') +
              '</div>' +
              '<div class="festivos-filtros-tit">Fechas <small>(en vez de la semana)</small></div>' +
              '<div class="festivos-filtro-fechas">' +
                '<label>Desde<input type="date" id="festivos-desde" value="' + (FESTIVOS_ESTADO.filtroDesde || '') + '"></label>' +
                '<label>Hasta<input type="date" id="festivos-hasta" value="' + (FESTIVOS_ESTADO.filtroHasta || '') + '"></label>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="festivos-lista"><div class="loader"><span class="spinner-navy"></span><div>Cargando…</div></div></div>' +
    '</div>';

  document.getElementById('btn-festivos-anadir').onclick = abrirGestorObservaciones;
  document.getElementById('btn-festivos-filtro-toggle').onclick = function () {
    abrirFiltroFestivos_(document.getElementById('festivos-filtros-panel').hidden);
  };
  document.getElementById('festivos-cerrar-filtros').onclick = function () { abrirFiltroFestivos_(false); };
  document.getElementById('festivos-prev').onclick = function () { desplazarSemanaFestivos_(-1); };
  document.getElementById('festivos-next').onclick = function () { desplazarSemanaFestivos_(1); };
  document.getElementById('festivos-rango-btn').onclick = function () {
    if (document.getElementById('festivos-cal').hidden) abrirCalendarioFestivos_(); else cerrarCalendarioFestivos_();
  };

  let temporizadorBusqueda = null;
  document.getElementById('festivos-buscar').addEventListener('input', function (e) {
    clearTimeout(temporizadorBusqueda);
    const valor = e.target.value;
    temporizadorBusqueda = setTimeout(function () {
      FESTIVOS_ESTADO.filtroTexto = valor.trim().toLowerCase();
      aplicarFiltrosFestivos_();
    }, 200);
  });

  document.querySelectorAll('#festivos-filtro-tipo button').forEach(function (btn) {
    btn.onclick = function () {
      FESTIVOS_ESTADO.filtroTipo = btn.getAttribute('data-tipo');
      document.querySelectorAll('#festivos-filtro-tipo button').forEach(function (b) { b.classList.toggle('activo', b === btn); });
      aplicarFiltrosFestivos_();
    };
  });

  document.getElementById('festivos-desde').onchange = actualizarFiltroFechas_;
  document.getElementById('festivos-hasta').onchange = actualizarFiltroFechas_;

  document.getElementById('festivos-limpiar-filtros').onclick = function () {
    FESTIVOS_ESTADO.filtroTexto = '';
    FESTIVOS_ESTADO.filtroTipo = 'todos';
    const habiaRango = !!(FESTIVOS_ESTADO.filtroDesde && FESTIVOS_ESTADO.filtroHasta);
    FESTIVOS_ESTADO.filtroDesde = null;
    FESTIVOS_ESTADO.filtroHasta = null;
    document.getElementById('festivos-buscar').value = '';
    document.getElementById('festivos-desde').value = '';
    document.getElementById('festivos-hasta').value = '';
    document.querySelectorAll('#festivos-filtro-tipo button').forEach(function (b) { b.classList.toggle('activo', b.getAttribute('data-tipo') === 'todos'); });
    // Los datos ya están: solo se vuelve a pedir si había un rango de fechas
    // que no incluye la semana.
    if (habiaRango) volverASemanaFestivos_(); else aplicarFiltrosFestivos_();
  };

  cargarFestivos();
  ajustarAlturaListaScrollable_('festivos-lista');
  window.addEventListener('resize', ajustarAlturasListasConfig_debounced_);
}

/** Va a la semana de esa fecha (quita el rango de fechas del filtro, si lo hay). */
function irASemanaFestivos_(fecha) {
  cerrarCalendarioFestivos_();
  const lunes = lunesDeSemana_(fecha);
  // Ya es la semana que se está viendo: no hay nada que cargar.
  if (lunes === FESTIVOS_ESTADO.semanaInicio && !(FESTIVOS_ESTADO.filtroDesde && FESTIVOS_ESTADO.filtroHasta)) return;
  FESTIVOS_ESTADO.semanaInicio = lunes;
  FESTIVOS_ESTADO.filtroDesde = null;
  FESTIVOS_ESTADO.filtroHasta = null;
  document.getElementById('festivos-desde').value = '';
  document.getElementById('festivos-hasta').value = '';
  volverASemanaFestivos_();
}

/* Calendario que se abre al pulsar la fecha: se elige cualquier día y se va
 * a su semana (la fila entera se marca). */
function abrirCalendarioFestivos_() {
  abrirFiltroFestivos_(false); // no caben los dos abiertos
  const inicio = FESTIVOS_ESTADO.filtroDesde && FESTIVOS_ESTADO.filtroHasta ? FESTIVOS_ESTADO.filtroDesde : FESTIVOS_ESTADO.semanaInicio;
  pintarCalendarioFestivos_(anioMesDe(sumarDias_(inicio, 3)));
  document.getElementById('festivos-cal').hidden = false;
  document.getElementById('festivos-rango-btn').setAttribute('aria-expanded', 'true');
  document.addEventListener('mousedown', fueraCalendarioFestivos_, true);
  document.addEventListener('keydown', teclaCalendarioFestivos_, true);
}
function cerrarCalendarioFestivos_() {
  const cal = document.getElementById('festivos-cal');
  if (cal) cal.hidden = true;
  const btn = document.getElementById('festivos-rango-btn');
  if (btn) btn.setAttribute('aria-expanded', 'false');
  document.removeEventListener('mousedown', fueraCalendarioFestivos_, true);
  document.removeEventListener('keydown', teclaCalendarioFestivos_, true);
}
function fueraCalendarioFestivos_(e) {
  if (!e.target.closest || !e.target.closest('#festivos-cal, #festivos-rango-btn')) cerrarCalendarioFestivos_();
}
function teclaCalendarioFestivos_(e) {
  if (e.key === 'Escape') { cerrarCalendarioFestivos_(); const b = document.getElementById('festivos-rango-btn'); if (b) b.focus(); }
}
function pintarCalendarioFestivos_(anioMes) {
  const cal = document.getElementById('festivos-cal');
  const hoy = hoyStr();
  const conRango = FESTIVOS_ESTADO.filtroDesde && FESTIVOS_ESTADO.filtroHasta;
  const partes = anioMes.split('-').map(Number);
  let lunes = lunesDeSemana_(anioMes + '-01');
  let filas = '';
  for (let s = 0; s < 6; s++) { // siempre 6 semanas: el calendario no cambia de alto
    let dias = '';
    for (let d = 0; d < 7; d++) {
      const f = sumarDias_(lunes, d);
      dias += '<button type="button" data-fecha="' + f + '" class="' + (anioMesDe(f) !== anioMes ? 'otro-mes ' : '') + (f === hoy ? 'hoy' : '') + '"' +
        ' aria-label="Semana del ' + formatearFechaCorta_(f) + '">' + Number(f.slice(8)) + '</button>';
    }
    filas += '<div class="festivos-cal-semana' + (!conRango && lunes === FESTIVOS_ESTADO.semanaInicio ? ' elegida' : '') + '">' + dias + '</div>';
    lunes = sumarDias_(lunes, 7);
  }
  const flecha = function (delta, texto, d) {
    return '<button type="button" class="nav" data-mes="' + delta + '" aria-label="' + texto + '" title="' + texto + '"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg></button>';
  };
  cal.innerHTML =
    '<div class="festivos-cal-cab">' + flecha(-1, 'Mes anterior', 'M15 18l-6-6 6-6') +
      '<span>' + MESES_ES[partes[1] - 1] + ' ' + partes[0] + '</span>' + flecha(1, 'Mes siguiente', 'M9 18l6-6-6-6') + '</div>' +
    '<div class="festivos-cal-dias">' + ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' + filas;
  cal.querySelectorAll('[data-mes]').forEach(function (b) {
    b.onclick = function () { pintarCalendarioFestivos_(sumarMeses_(anioMes, Number(b.getAttribute('data-mes')))); };
  });
  cal.querySelectorAll('[data-fecha]').forEach(function (b) {
    b.onclick = function () { irASemanaFestivos_(b.getAttribute('data-fecha')); };
  });
}

/** "21 — 27 dic 2026", "28 dic — 3 ene 2027": sin repetir mes ni año. */
function formatearRangoCorto_(inicio, fin) {
  const a = formatearFechaCorta_(inicio).split(' '), b = formatearFechaCorta_(fin);
  if (inicio === fin) return b;
  if (inicio.slice(0, 7) === fin.slice(0, 7)) return a[0] + ' — ' + b;
  return a[0] + ' ' + a[1] + ' — ' + b;
}

/** Abre o cierra la ventanita del filtro. Al pulsar fuera NO se cierra (a
 *  propósito): solo con la X, su icono, Escape o al abrir el calendario. */
function abrirFiltroFestivos_(abrir) {
  const panel = document.getElementById('festivos-filtros-panel');
  const btn = document.getElementById('btn-festivos-filtro-toggle');
  document.removeEventListener('keydown', teclaFiltroFestivos_, true);
  if (!panel || !btn) return;
  panel.hidden = !abrir;
  btn.classList.toggle('abierto', abrir);
  btn.setAttribute('aria-expanded', abrir ? 'true' : 'false');
  if (!abrir) return;
  document.addEventListener('keydown', teclaFiltroFestivos_, true);
  document.getElementById('festivos-buscar').focus();
}
function teclaFiltroFestivos_(e) {
  const modal = document.getElementById('modal-overlay');
  if (modal && modal.style.display === 'flex') return; // Escape es para la ventana de encima
  if (e.key === 'Escape') { abrirFiltroFestivos_(false); const b = document.getElementById('btn-festivos-filtro-toggle'); if (b) b.focus(); }
}

function desplazarSemanaFestivos_(delta) {
  if (FESTIVOS_ESTADO.filtroDesde && FESTIVOS_ESTADO.filtroHasta) return; // navegación deshabilitada con rango personalizado
  FESTIVOS_ESTADO.semanaInicio = sumarDias_(FESTIVOS_ESTADO.semanaInicio, delta * 7);
  cargarFestivos();
}

/** Pasa de un rango de fechas a la semana. Si sus días ya están cargados
 *  dentro de ese rango no se vuelve a pedir nada. */
function volverASemanaFestivos_() {
  const ini = FESTIVOS_ESTADO.semanaInicio, fin = sumarDias_(ini, 6);
  const cargado = (FESTIVOS_ESTADO.rangoCargado || '').split('|');
  if (FESTIVOS_ESTADO.cargando || cargado.length !== 2 || cargado[0] > ini || cargado[1] < fin) { cargarFestivos(); return; }
  FESTIVOS_ESTADO.idSolicitud++;
  FESTIVOS_ESTADO.diasRango = diasDeRango_(ini, fin);
  FESTIVOS_ESTADO.datosCache = FESTIVOS_ESTADO.datosCache.filter(function (d) { return d.fecha >= ini && d.fecha <= fin; });
  FESTIVOS_ESTADO.rangoCargado = ini + '|' + fin;
  pintarRangoFestivos_(ini, fin, false);
  aplicarFiltrosFestivos_();
}

/** Texto de la fecha y flechas (apagadas con un rango de fechas del filtro). */
function pintarRangoFestivos_(inicio, fin, rangoPersonalizado) {
  cerrarCalendarioFestivos_();
  document.getElementById('festivos-rango').textContent = formatearRangoCorto_(inicio, fin);
  ['festivos-prev', 'festivos-next'].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) el.disabled = rangoPersonalizado;
  });
}

function actualizarFiltroFechas_() {
  const habiaRango = !!(FESTIVOS_ESTADO.filtroDesde && FESTIVOS_ESTADO.filtroHasta);
  const desde = document.getElementById('festivos-desde').value || null;
  const hasta = document.getElementById('festivos-hasta').value || null;
  FESTIVOS_ESTADO.filtroDesde = desde;
  FESTIVOS_ESTADO.filtroHasta = hasta;
  if (desde && hasta) cargarFestivos(); // rango completo: hace falta volver a pedir los meses que cubre
  else if (habiaRango) volverASemanaFestivos_(); // se ha quitado una de las dos: vuelve la semana
  else aplicarFiltrosFestivos_();       // rango incompleto: no cambia lo que hay que cargar, solo se ignora como filtro
}

function cargarFestivos() {
  if (ESTADO.vista !== 'administracion' || ESTADO_ADMIN.seccionActiva !== 'festivos') return;
  const rangoEl = document.getElementById('festivos-rango');
  const listaEl = document.getElementById('festivos-lista');
  if (!rangoEl || !listaEl) return;

  const rangoPersonalizado = !!(FESTIVOS_ESTADO.filtroDesde && FESTIVOS_ESTADO.filtroHasta);
  const inicio = rangoPersonalizado ? FESTIVOS_ESTADO.filtroDesde : FESTIVOS_ESTADO.semanaInicio;
  const fin = rangoPersonalizado ? FESTIVOS_ESTADO.filtroHasta : sumarDias_(FESTIVOS_ESTADO.semanaInicio, 6);

  pintarRangoFestivos_(inicio, fin, rangoPersonalizado);

  const idSolicitud = ++FESTIVOS_ESTADO.idSolicitud;
  FESTIVOS_ESTADO.diasPendientes = {};
  FESTIVOS_ESTADO.diasFallidos = {};
  if (FESTIVOS_ESTADO.rangoCargado === inicio + '|' + fin) {
    // Los mismos días (se ha añadido, cambiado o borrado algo): se deja lo
    // que hay, atenuado, hasta que lleguen los datos nuevos.
    listaEl.classList.add('festivos-actualizando');
  } else {
    // Otra semana: la pantalla se queda igual y solo se vacían los datos.
    FESTIVOS_ESTADO.cargando = true;
    FESTIVOS_ESTADO.rangoCargado = null;
    FESTIVOS_ESTADO.diasRango = diasDeRango_(inicio, fin);
    FESTIVOS_ESTADO.datosCache = [];
    listaEl.classList.remove('festivos-actualizando');
    aplicarFiltrosFestivos_();
  }

  const esRefresco = !FESTIVOS_ESTADO.cargando;

  const meses = mesesEnRango_(anioMesDe(inicio), anioMesDe(fin));
  const cancelacionPrevia = consultaCanceladaEn;
  const vigente = function () { return idSolicitud === FESTIVOS_ESTADO.idSolicitud; };
  const cancelada = function () { return consultaCanceladaEn !== cancelacionPrevia; };

  // Ventana «Cargando…» de toda la app (js/carga-global.js): solo hasta que
  // se ve el primer día; los demás van saliendo en su columna según llegan.
  if (FESTIVOS_ESTADO.quitarVentana) FESTIVOS_ESTADO.quitarVentana(); // la de la semana anterior, si seguía
  let quitarVentana = null;
  conCargaGlobal(new Promise(function (r) { quitarVentana = r; }));
  FESTIVOS_ESTADO.quitarVentana = quitarVentana;

  Promise.all(meses.map(function (m) { return llamarApi_('getMesCalendario', [m]).catch(function () { return []; }); }))
    .then(function (resultadosMeses) {
      if (!vigente() || cancelada()) return null;
      // Nos quedamos con la info (fecha, si tiene notas/cierres) de cada día
      // del rango exacto pedido, aunque no tenga nada guardado: así se puede
      // pintar la lista completa día a día (lunes a domingo) más abajo.
      const infoPorFecha = {};
      resultadosMeses.forEach(function (dias) {
        (dias || []).forEach(function (info) { infoPorFecha[info.fecha] = info; });
      });
      // Fechas con conteo especial: en su columna sale "Conteo especial"
      // en vez del nombre del día de la semana.
      // (Se recuerdan las de otros meses, para que al volver salgan ya.)
      Object.keys(infoPorFecha).forEach(function (f) {
        if (infoPorFecha[f].diaEspecial) FESTIVOS_ESTADO.fechasEspeciales[f] = true;
        else delete FESTIVOS_ESTADO.fechasEspeciales[f];
      });
      FESTIVOS_ESTADO.diasRango = diasDeRango_(inicio, fin);
      // Primero hoy y los días que vienen; después los que ya han pasado.
      const hoy = hoyStr();
      const conContenido = FESTIVOS_ESTADO.diasRango.filter(function (fecha) {
        const info = infoPorFecha[fecha];
        return info && (info.tieneNotas || info.tieneCierres || info.tieneExcepciones);
      });
      const cola = conContenido.filter(function (f) { return f >= hoy; }).concat(conContenido.filter(function (f) { return f < hoy; }));
      const nuevos = []; // refresco de lo mismo: se cambia todo junto al final
      if (!esRefresco) cola.forEach(function (f) { FESTIVOS_ESTADO.diasPendientes[f] = true; });

      // Los días se piden DE DOS EN DOS (no todos a la vez): cada conteo
      // completo pesa bastante y, lanzados todos en paralelo, Supabase los
      // corta por tiempo (statement timeout).
      function siguiente_() {
        if (!cola.length || !vigente() || cancelada()) return Promise.resolve();
        const fecha = cola.shift();
        return pedirDiaFestivos_(fecha)
          .then(function (data) {
            if (!vigente()) return;
            if (esRefresco) { nuevos.push(data); return; }
            delete FESTIVOS_ESTADO.diasPendientes[fecha];
            ponerDiaEnCacheFestivos_(fecha, data);
          }, function () {
            if (!vigente()) return;
            delete FESTIVOS_ESTADO.diasPendientes[fecha];
            FESTIVOS_ESTADO.diasFallidos[fecha] = true;
          })
          .then(function () {
            if (vigente() && !esRefresco && !cancelada()) {
              FESTIVOS_ESTADO.cargando = false; // ya hay algo que enseñar
              aplicarFiltrosFestivos_();
              quitarVentana();
            }
            return siguiente_();
          });
      }
      return Promise.all([siguiente_(), siguiente_()]).then(function () { return nuevos; });
    })
    .then(function (nuevos) {
      if (!vigente()) return; // ya no es la petición vigente
      listaEl.classList.remove('festivos-actualizando');
      if (cancelada()) {
        // Se ha pulsado «Cancelar consulta»: lo que ha llegado está a medias.
        if (esRefresco) { FESTIVOS_ESTADO.diasFallidos = {}; return; } // se queda lo que había
        if (FESTIVOS_ESTADO.cargando) {
          FESTIVOS_ESTADO.cargando = false;
          listaEl.classList.remove('festivos-con-columnas');
          listaEl.style.height = '';
          listaEl.innerHTML = '<div class="festivos-vacio">Consulta cancelada. Cambia de semana para volver a cargar.</div>';
          return;
        }
        Object.keys(FESTIVOS_ESTADO.diasPendientes).forEach(function (f) { FESTIVOS_ESTADO.diasFallidos[f] = true; });
      }
      if (esRefresco) FESTIVOS_ESTADO.datosCache = nuevos;
      FESTIVOS_ESTADO.diasPendientes = {};
      FESTIVOS_ESTADO.cargando = false;
      FESTIVOS_ESTADO.rangoCargado = inicio + '|' + fin;
      aplicarFiltrosFestivos_();
      const fallidas = Object.keys(FESTIVOS_ESTADO.diasFallidos).sort();
      if (fallidas.length && !cancelada()) {
        mostrarErrorServidor(new Error('No se han podido cargar las anotaciones de: ' +
          fallidas.map(formatearFechaCorta_).join(', ') + '. Pulsa «Reintentar» en ese día.'));
      }
    })
    .catch(function (err) {
      if (!vigente()) return;
      FESTIVOS_ESTADO.cargando = false;
      FESTIVOS_ESTADO.diasPendientes = {};
      FESTIVOS_ESTADO.rangoCargado = null;
      listaEl.classList.remove('festivos-actualizando', 'festivos-con-columnas');
      listaEl.style.height = '';
      listaEl.innerHTML = '<div class="festivos-vacio">No se ha podido cargar la información.</div>';
      mostrarErrorServidor(err);
    })
    .then(quitarVentana);
}

/** Conteo completo de un día. Si falla se reintenta una vez. */
function pedirDiaFestivos_(fecha) {
  return llamarApi_('getConteoDia', [fecha]).catch(function () {
    return new Promise(function (r) { setTimeout(r, 600); })
      .then(function () { return llamarApi_('getConteoDia', [fecha]); });
  });
}

/** Pone en el caché el conteo de un día, en lugar del que hubiera. */
function ponerDiaEnCacheFestivos_(fecha, data) {
  FESTIVOS_ESTADO.datosCache = (FESTIVOS_ESTADO.datosCache || [])
    .filter(function (d) { return d && d.fecha !== fecha; })
    .concat(data ? [data] : [])
    .sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
}

/** Tras guardar o borrar algo de un día: se vuelve a pedir SOLO ese día (los
 *  demás no cambian). Mientras, su columna se queda atenuada. */
function recargarDiaFestivos_(fecha) {
  if (ESTADO.vista !== 'administracion' || ESTADO_ADMIN.seccionActiva !== 'festivos') return;
  // Sin la fecha, o con la semana todavía cargándose: se pide todo.
  if (!fecha || !FESTIVOS_ESTADO.rangoCargado) { cargarFestivos(); return; }
  if (FESTIVOS_ESTADO.diasRango.indexOf(fecha) === -1) return; // ese día no se está viendo
  const turno = (FESTIVOS_ESTADO.diasActualizando[fecha] || 0) + 1;
  FESTIVOS_ESTADO.diasActualizando[fecha] = turno;
  aplicarFiltrosFestivos_();
  pedirDiaFestivos_(fecha)
    .then(function (data) { return { data: data }; }, function (err) { return { err: err }; })
    .then(function (r) {
      // Se ha vuelto a pedir el mismo día después: vale esa otra respuesta.
      if (FESTIVOS_ESTADO.diasActualizando[fecha] !== turno) return;
      delete FESTIVOS_ESTADO.diasActualizando[fecha];
      // Otra semana, o la misma cargándose de nuevo: ya no hace falta.
      if (!FESTIVOS_ESTADO.rangoCargado || FESTIVOS_ESTADO.diasRango.indexOf(fecha) === -1) return;
      if (r.data) {
        delete FESTIVOS_ESTADO.diasFallidos[fecha];
        ponerDiaEnCacheFestivos_(fecha, r.data);
      }
      aplicarFiltrosFestivos_();
      if (r.err) mostrarErrorServidor(r.err);
    });
}

/* Convierte el resultado crudo de getConteoDia en una lista plana de
 * anotaciones individuales {fecha, tag, tipo, texto, id}, sin agrupar
 * todavía: agrupar y filtrar se hace después, en aplicarFiltrosFestivos_,
 * así los filtros de texto/tipo no necesitan volver a tocar el servidor. */
function aplanarDatosFestivos_(datosDias) {
  const lista = [];
  (datosDias || []).forEach(function (data) {
    if (!data) return;
    // Las notas que crea solo un cambio puntual (excepcionId) no se enseñan
    // aparte: ya las representa la tarjeta del propio cambio puntual.
    (data.notasGenerales || []).forEach(function (n) {
      if (n.excepcionId) return;
      lista.push({ fecha: data.fecha, tag: 'Nota del día', tipo: n.tipo, texto: n.texto, id: n.id, agrupacion: '', automatica: !!n.excepcionId });
    });
    (data.secciones || []).forEach(function (seccion) {
      // Agrupación puntual: añadida solo para este día. Cuenta como un
      // cambio (filtro «Cambios») y se quita entera desde su tarjeta.
      if (seccion.puntual) {
        const nT = (seccion.tiendas || []).filter(function (t) { return !t.salePorExcepcion; }).length;
        const pP = parsearNombreAgrupacion(seccion.nombre);
        // Otra salida de una agrupación que ya está ese día: con su nave y hora.
        const otraSalida = (data.secciones || []).some(function (s) { return !s.puntual && parsearNombreAgrupacion(s.nombre).titulo === pP.titulo; });
        lista.push({ fecha: data.fecha, tag: 'Agrupación puntual', tipo: 'cambio', puntual: true, agrPuntual: true,
          agrupacion: seccion.nombre, id: 'agrp:' + seccion.nombre,
          texto: (otraSalida ? 'Otra salida de ' + pP.titulo + ' en ' + partesSeccion_(seccion).ubicacion + ', solo este día (' : pP.titulo + ' sale solo este día (') + nT + (nT === 1 ? ' tienda)' : ' tiendas)') });
      }
      // Grupos de palets cambiados solo para este día (sin tocar la plantilla).
      if (seccion.gruposPuntuales) {
        const grupos = [];
        const vistos = {};
        (seccion.tiendas || []).forEach(function (t) {
          if (!t.notaGrupoId || t.salePorExcepcion) return;
          if (!vistos[t.notaGrupoId]) {
            vistos[t.notaGrupoId] = { texto: t.nota || '', limite: t.notaLimite, posicion: t.notaGrupoPos, n: 0 };
            grupos.push(vistos[t.notaGrupoId]);
          }
          vistos[t.notaGrupoId].n++;
        });
        lista.push({ fecha: data.fecha, tag: 'Grupos de palets · ' + parsearNombreAgrupacion(seccion.nombre).titulo, tipo: 'cambio', puntual: true,
          gruposPuntuales: true, agrupacion: seccion.nombre, id: 'gp:' + seccion.nombre,
          texto: grupos.length
            ? 'Solo este día: ' + ordenarGruposPorPosicion_(grupos).map(function (g) {
                return g.texto + (g.limite != null && g.limite !== '' ? ' (' + g.limite + 'P)' : '') + ' · ' + g.n + (g.n === 1 ? ' tienda' : ' tiendas');
              }).join(' / ')
            : 'Solo este día: sin grupos de palets' });
      }
      // Hora y lugar de carga cambiados solo para este día.
      if (seccion.lugarDia) {
        lista.push({ fecha: data.fecha, tag: 'Hora y lugar · ' + parsearNombreAgrupacion(seccion.nombre).titulo, tipo: 'cambio', puntual: true,
          lugarDia: true, agrupacion: seccion.nombre, id: 'lugar:' + seccion.nombre,
          texto: 'Carga en ' + seccion.lugarDia.lugar + ' (normalmente ' + (parsearNombreAgrupacion(seccion.nombre).ubicacion || 'sin hora') + ')' });
      }
      // Límite de palets de algunas tiendas cambiado solo para este día.
      const conLimite = (seccion.tiendas || []).filter(function (t) { return t.limiteDia && !t.salePorExcepcion; });
      if (conLimite.length) {
        lista.push({ fecha: data.fecha, tag: 'Límite de palets · ' + parsearNombreAgrupacion(seccion.nombre).titulo, tipo: 'cambio', puntual: true,
          limitesDia: true, agrupacion: seccion.nombre, id: 'lim:' + seccion.nombre,
          texto: 'Solo este día: ' + conLimite.map(function (t) {
            return quitarCodigoTienda(t.nombre) + ' ' + (t.limiteDia.limite == null ? 'SIN LÍMITE' : t.limiteDia.limite + 'P');
          }).join(' / ') });
      }
      (seccion.notas || []).forEach(function (n) {
        if (n.excepcionId) return;
        lista.push({ fecha: data.fecha, tag: parsearNombreAgrupacion(seccion.nombre).titulo, tipo: n.tipo, texto: n.texto, id: n.id, agrupacion: seccion.nombre, automatica: !!n.excepcionId });
      });
      // Agrupación bloqueada entera: sus bloqueos con el mismo motivo salen
      // juntos en una sola tarjeta (con lápiz y papelera para todos).
      const enBloque = {};
      const propias = tiendasPropiasAgrupacion_(seccion);
      if (propias.length > 1 && propias.every(function (t) { return t.cerrada; })) {
        const porMotivo = {};
        propias.forEach(function (t) { const m = t.motivoCierre || ''; (porMotivo[m] = porMotivo[m] || []).push(t); });
        Object.keys(porMotivo).forEach(function (m) {
          const l = porMotivo[m];
          if (l.length < 2) return;
          l.forEach(function (t) { enBloque[t.cierreId] = true; });
          lista.push({ fecha: data.fecha, tag: 'Agrupación bloqueada · ' + parsearNombreAgrupacion(seccion.nombre).titulo + ' (' + l.length + ' tiendas)',
            tipo: 'cierre', texto: m || 'CONTEO BLOQUEADO', agrupacion: seccion.nombre, id: l[0].cierreId,
            idsBloque: l.map(function (t) { return t.cierreId; }), tiendasBloque: l.map(function (t) { return t.nombre; }) });
        });
      }
      (seccion.tiendas || []).forEach(function (t) {
        if (t.cerrada && !enBloque[t.cierreId]) lista.push({ fecha: data.fecha, tag: t.nombre, tipo: 'cierre', texto: t.motivoCierre || 'CONTEO BLOQUEADO', id: t.cierreId });
        // Tienda puntual: sale solo ese día por esta agrupación. Cuenta
        // como un cambio (filtro «Cambios»), pero con su propia tarjeta.
        if (t.tiendaPuntual && t.excepcionId) {
          lista.push({ fecha: data.fecha, tag: 'Tienda puntual · ' + parsearNombreAgrupacion(seccion.nombre).titulo, tipo: 'cambio', puntual: true,
            tiendaPuntual: true, agrupacion: seccion.nombre, tienda: t.nombre, limite: t.limite, grupoId: t.notaGrupoId || '',
            texto: t.nombre + ' sale solo este día por ' + parsearNombreAgrupacion(seccion.nombre).titulo, id: t.excepcionId });
        }
      });
      (seccion.excepcionesSalida || []).forEach(function (e) {
        lista.push({ fecha: data.fecha, tag: parsearNombreAgrupacion(seccion.nombre).titulo, tipo: 'cambio', texto: e.texto, id: e.id,
          cambioEdit: datosCambioPuntualFestivos_(data, seccion.nombre, e.id) });
      });
    });
  });
  return lista;
}

/** Datos de un cambio puntual (o doble salida) para poder modificarlo con
 *  el lápiz: tienda, agrupación de siempre (origen), agrupación destino,
 *  modo y naves. Se sacan de las filas de getConteoDia: la fila que entra
 *  en la agrupación destino (entraPorExcepcion, con su excepcionId) y la
 *  de la agrupación de siempre. Si no se encuentran, devuelve null y la
 *  tarjeta se queda sin lápiz (como antes). */
function datosCambioPuntualFestivos_(data, origen, id) {
  if (!data || !id) return null;
  const secciones = data.secciones || [];
  const NAVES = ['c60', 'pta', 'cart'];
  let filaDestino = null, destino = null, filaOrigen = null;
  secciones.forEach(function (s) {
    (s.tiendas || []).forEach(function (t) {
      if (filaDestino || t.tiendaPuntual) return;
      if (t.excepcionId === id && t.entraPorExcepcion && s.nombre !== origen) { filaDestino = t; destino = s.nombre; }
    });
  });
  const secOrigen = secciones.filter(function (s) { return s.nombre === origen; })[0];
  if (secOrigen) {
    filaOrigen = (secOrigen.tiendas || []).filter(function (t) {
      return filaDestino ? t.nombre === filaDestino.nombre : t.excepcionId === id;
    })[0] || null;
  }
  if (!filaDestino && filaOrigen) {
    destino = filaOrigen.excepcionAgrupacionDestino || filaOrigen.dobleOtraAgrupacion || null;
    const secDestino = secciones.filter(function (s) { return s.nombre === destino; })[0];
    if (secDestino) {
      filaDestino = (secDestino.tiendas || []).filter(function (t) { return t.nombre === filaOrigen.nombre && t.entraPorExcepcion; })[0] || null;
    }
  }
  const fila = filaDestino || filaOrigen;
  if (!fila || !destino) return null;
  const doble = !!fila.dobleSalida;
  const compartidos = (fila.camposCompartidos || []).filter(function (c) { return NAVES.indexOf(c) !== -1; });
  let campos = [];
  if (doble) {
    if (filaDestino) {
      // En la fila de la destino, camposFuera son las columnas que NO rellena.
      const fuera = filaDestino.camposFuera || [];
      campos = NAVES.filter(function (c) { return fuera.indexOf(c) === -1; });
    } else {
      // En la de siempre, camposFuera son las que rellena la destino (las
      // compartidas las rellenan las dos, así que no salen como fuera).
      const fueraO = filaOrigen.camposFuera || [];
      campos = NAVES.filter(function (c) { return fueraO.indexOf(c) !== -1 || compartidos.indexOf(c) !== -1; });
    }
  }
  // Plazo: si en la destino sale con otro plazo distinto del de la tienda,
  // es que se puso un plazo solo para este envío.
  const trO = filaOrigen && filaOrigen.transito != null ? Number(filaOrigen.transito) : null;
  const trD = filaDestino && filaDestino.transito != null ? Number(filaDestino.transito) : null;
  return {
    id: id,
    fecha: data.fecha,
    dia: data.dia || '',
    tienda: fila.nombre,
    origen: origen,
    destino: destino,
    modo: doble ? 'doble' : 'mover',
    campos: campos,
    compartidos: compartidos.filter(function (c) { return campos.indexOf(c) !== -1; }),
    // Casillas especiales de la doble salida ({ sobrestock_60: 'destino', ... });
    // null si se guardó antes de existir esta opción.
    extras: (doble && fila.camposExtra) ? Object.assign({}, fila.camposExtra) : null,
    transito: trO,
    transitoOverride: (trO != null && trD != null && trO !== trD) ? trD : null
  };
}

function aplicarFiltrosFestivos_() {
  const listaEl = document.getElementById('festivos-lista');
  const statsEl = document.getElementById('festivos-stats');
  if (!listaEl) return;

  let items = aplanarDatosFestivos_(FESTIVOS_ESTADO.datosCache);

  if (FESTIVOS_ESTADO.filtroDesde && FESTIVOS_ESTADO.filtroHasta) {
    items = items.filter(function (it) { return it.fecha >= FESTIVOS_ESTADO.filtroDesde && it.fecha <= FESTIVOS_ESTADO.filtroHasta; });
  }
  if (FESTIVOS_ESTADO.filtroTipo !== 'todos') {
    items = items.filter(function (it) { return it.tipo === FESTIVOS_ESTADO.filtroTipo; });
  }
  if (FESTIVOS_ESTADO.filtroTexto) {
    const q = FESTIVOS_ESTADO.filtroTexto;
    items = items.filter(function (it) {
      return it.tag.toLowerCase().indexOf(q) !== -1 || it.texto.toLowerCase().indexOf(q) !== -1 ||
        (it.tiendasBloque || []).some(function (n) { return n.toLowerCase().indexOf(q) !== -1; });
    });
  }

  const porFecha = {};
  items.forEach(function (it) { (porFecha[it.fecha] = porFecha[it.fecha] || []).push(it); });

  const hayFiltrosDeContenido = !!FESTIVOS_ESTADO.filtroTexto || FESTIVOS_ESTADO.filtroTipo !== 'todos';
  const hayFiltrosActivos = hayFiltrosDeContenido || !!(FESTIVOS_ESTADO.filtroDesde && FESTIVOS_ESTADO.filtroHasta);
  const badgeEl = document.getElementById('festivos-filtro-badge');
  if (badgeEl) badgeEl.style.display = hayFiltrosActivos ? 'block' : 'none';

  // Con un filtro de texto o tipo activo solo tiene sentido mostrar los días
  // que de verdad tienen algo que coincida. Sin ese filtro (vista normal),
  // se listan TODOS los días del rango, aunque algunos no tengan nada
  // guardado (se marcan como "Sin ninguna anotación").
  const grupos = hayFiltrosDeContenido
    ? Object.keys(porFecha).sort().map(function (fecha) { return { fecha: fecha, items: porFecha[fecha] }; })
    : (FESTIVOS_ESTADO.diasRango || []).map(function (fecha) { return { fecha: fecha, items: porFecha[fecha] || [] }; });

  if (FESTIVOS_ESTADO.cargando) {
    renderStatsFestivos_(statsEl, null);
    // Con texto o tipo filtrado no se sabe qué días saldrán: hueco en blanco.
    if (hayFiltrosDeContenido) listaEl.innerHTML = '';
    else renderListaFestivos_(listaEl, grupos, false);
    ajustarAlturaListaScrollable_('festivos-lista');
    return;
  }

  // Con días todavía por llegar, los contadores esperan a que estén todos.
  const faltanDias = Object.keys(FESTIVOS_ESTADO.diasPendientes).length > 0;
  renderStatsFestivos_(statsEl, faltanDias ? null : grupos);
  if (faltanDias && !grupos.length) { listaEl.innerHTML = ''; return; } // filtrando: aún no se sabe si habrá algo
  renderListaFestivos_(listaEl, grupos, hayFiltrosDeContenido);
  ajustarAlturaListaScrollable_('festivos-lista');
}

/** Contadores. grupos = null mientras se carga: se quedan las cajas y solo
 *  se borra el número. */
function renderStatsFestivos_(statsEl, grupos) {
  if (!statsEl) return;
  const total = { dia: 0, bloqueo: 0, nota: 0, cambio: 0 };
  (grupos || []).forEach(function (g) {
    if (g.items.length) total.dia++;
    g.items.forEach(function (it) {
      if (it.tipo === 'cierre') total.bloqueo += it.idsBloque ? it.idsBloque.length : 1;
      else if (it.tipo === 'cambio') total.cambio++;
      else total.nota++;
    });
  });
  if (!statsEl.children.length) {
    const icoDia = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
    statsEl.innerHTML = [['dia', '', icoDia], ['bloqueo', 'cierre', ICONO_CIERRE_], ['nota', 'nota', ICONO_NOTA_], ['cambio', 'cambio', ICONO_CAMBIO_]].map(function (x) {
      return '<div class="festivos-stat ' + x[1] + '" data-stat="' + x[0] + '"><span class="icono">' + x[2] + '</span>' +
        '<span class="txt"><span class="valor"></span><span class="etiqueta"></span></span></div>';
    }).join('');
  }
  const nombres = { dia: 'día', bloqueo: 'bloqueo', nota: 'nota', cambio: 'cambio' };
  statsEl.querySelectorAll('[data-stat]').forEach(function (caja) {
    const k = caja.getAttribute('data-stat');
    caja.querySelector('.valor').textContent = grupos ? total[k] : '\u00a0';
    caja.querySelector('.etiqueta').textContent = nombres[k] + (grupos && total[k] === 1 ? '' : 's');
  });
}

function renderListaFestivos_(listaEl, grupos, hayFiltrosDeContenido) {
  // En la vista de columnas el scroll va dentro de cada día (ver
  // .festivos-con-columnas en styles.css), no en toda la lista.
  listaEl.classList.toggle('festivos-con-columnas', !!grupos.length);
  if (!grupos.length) listaEl.style.height = '';
  if (!grupos.length) {
    listaEl.innerHTML = hayFiltrosDeContenido
      ? '<div class="festivos-vacio">' +
          '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>' +
          '<span>Ningún resultado coincide con los filtros aplicados.</span>' +
        '</div>'
      : '<div class="festivos-vacio">' +
          '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>' +
          '<span>Sin bloqueos ni anotaciones guardados en este rango.</span>' +
        '</div>';
    return;
  }

  // Cada día tiene su propio scroll: al repintar se deja como estaba.
  const scrolls = {};
  listaEl.querySelectorAll('.festivos-dia-col').forEach(function (c) { scrolls[c.dataset.fecha] = c.querySelector('.festivos-dia-col-items').scrollTop; });
  const scrollLista = { arriba: listaEl.scrollTop, izq: listaEl.scrollLeft };

  const hoy = hoyStr();
  const semana = document.createElement('div');
  semana.className = 'festivos-semana';

  grupos.forEach(function (g) {
    const esHoy = g.fecha === hoy;
    const esEspecial = !!(FESTIVOS_ESTADO.fechasEspeciales && FESTIVOS_ESTADO.fechasEspeciales[g.fecha]);
    const d = new Date(g.fecha + 'T12:00:00');
    const col = document.createElement('div');
    col.className = 'festivos-dia-col' + (esHoy ? ' es-hoy' : '') + (g.items.length ? '' : ' vacio') +
      (FESTIVOS_ESTADO.diasActualizando[g.fecha] ? ' actualizando' : '');
    col.dataset.fecha = g.fecha;
    const itemsHtml = g.items.length
      ? itemsDiaFestivosHtml_(g)
      : FESTIVOS_ESTADO.diasPendientes[g.fecha]
        ? '<div class="festivos-item-vacio festivos-dia-cargando"><span class="spinner-mini"></span>Cargando…</div>'
      : FESTIVOS_ESTADO.diasFallidos[g.fecha]
        ? '<div class="festivos-item-vacio">No se ha podido cargar.<br><button type="button" class="modal-link-btn" data-reintentar-dia="' + g.fecha + '">Reintentar</button></div>'
      : '<div class="festivos-item-vacio">' + (FESTIVOS_ESTADO.cargando ? '&nbsp;' : 'Sin ninguna anotación') + '</div>';
    col.innerHTML =
      '<div class="festivos-dia-col-header">' +
        '<button type="button" class="festivos-dia-col-add" data-fecha="' + g.fecha + '" title="Añadir bloqueo / observación para este día">' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>' +
        '</button>' +
        '<div class="festivos-dia-col-badge"><span class="dia">' + d.getDate() + '</span><span class="mes">' + MESES_ES[d.getMonth()].slice(0, 3) + '</span></div>' +
        '<div class="festivos-dia-col-nombre' + (esEspecial ? ' especial' : '') + '"' + (esEspecial ? ' title="Este día usa una plantilla especial (Rutas y tiendas)"' : '') + '>' +
          escapeHtml(esEspecial ? 'Conteo especial' : DIAS_SEMANA_ES[d.getDay()]) +
          (esHoy ? '<span class="festivos-chip-hoy">Hoy</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="festivos-dia-col-items">' + itemsHtml + '</div>';
    semana.appendChild(col);
  });

  listaEl.innerHTML = '';
  listaEl.appendChild(semana);
  if (typeof ajustarAlturaListaScrollable_ === 'function') ajustarAlturaListaScrollable_('festivos-lista');
  listaEl.scrollTop = scrollLista.arriba;
  listaEl.scrollLeft = scrollLista.izq;
  listaEl.querySelectorAll('.festivos-dia-col').forEach(function (c) {
    if (scrolls[c.dataset.fecha]) c.querySelector('.festivos-dia-col-items').scrollTop = scrolls[c.dataset.fecha];
  });
  listaEl.querySelectorAll('[data-reintentar-dia]').forEach(function (b) {
    b.onclick = function () { recargarDiaFestivos_(b.getAttribute('data-reintentar-dia')); };
  });

  listaEl.querySelectorAll('.fg-grupo > .fg-cab').forEach(function (cab) {
    cab.onclick = function () {
      const grupo = cab.parentNode;
      const id = grupo.getAttribute('data-grupo');
      const abrir = !grupo.classList.contains('abierto');
      grupo.classList.toggle('abierto', abrir);
      cab.setAttribute('aria-expanded', abrir ? 'true' : 'false');
      if (abrir) FESTIVOS_GRUPOS_ABIERTOS_[id] = true; else delete FESTIVOS_GRUPOS_ABIERTOS_[id];
    };
  });

  listaEl.querySelectorAll('.festivos-dia-col-add').forEach(function (btn) {
    btn.onclick = function (e) {
      e.stopPropagation();
      abrirGestorObservaciones(btn.getAttribute('data-fecha'));
    };
  });

  listaEl.querySelectorAll('.festivos-mover-agrp').forEach(function (btn) {
    btn.onclick = function () { moverAgrupacionPuntualDesdeFestivos_(btn.getAttribute('data-fecha'), btn.getAttribute('data-agrp')); };
  });

  listaEl.querySelectorAll('.festivos-edit-puntual').forEach(function (btn) {
    btn.onclick = function () {
      if (btn.getAttribute('data-tipo-puntual') === 'agrupacion') {
        abrirEditarAgrupacionPuntual(btn.getAttribute('data-fecha'), btn.getAttribute('data-agrupacion'));
      } else if (btn.getAttribute('data-tipo-puntual') === 'grupos') {
        abrirEditarGruposPuntuales(btn.getAttribute('data-fecha'), btn.getAttribute('data-agrupacion'));
      } else if (btn.getAttribute('data-tipo-puntual') === 'lugar') {
        abrirEditarLugarDia(btn.getAttribute('data-fecha'), btn.getAttribute('data-agrupacion'));
      } else if (btn.getAttribute('data-tipo-puntual') === 'limites') {
        abrirEditarLimitesDia(btn.getAttribute('data-fecha'), btn.getAttribute('data-agrupacion'));
      } else {
        editarTiendaPuntualDesdeFestivos_({
          id: btn.getAttribute('data-id'),
          fecha: btn.getAttribute('data-fecha'),
          agrupacion: btn.getAttribute('data-agrupacion'),
          tienda: btn.getAttribute('data-tienda'),
          limite: btn.getAttribute('data-limite'),
          grupoId: btn.getAttribute('data-grupo')
        });
      }
    };
  });

  listaEl.querySelectorAll('.festivos-edit-cambio').forEach(function (btn) {
    btn.onclick = function () {
      const info = FESTIVOS_CAMBIOS_EDIT_[btn.getAttribute('data-id')];
      if (info) abrirEditarCambioPuntual(info);
    };
  });

  listaEl.querySelectorAll('.festivos-edit:not(.festivos-mover-agrp):not(.festivos-edit-puntual):not(.festivos-edit-cambio)').forEach(function (btn) {
    btn.onclick = function () {
      const cont = btn.closest('.festivos-item');
      const actual = cont ? cont.querySelector('.festivos-item-texto').textContent : '';
      // Las notas se editan con la ventana que deja cambiar el tipo (del
      // día / de agrupación); los bloqueos, solo el texto como siempre.
      if (btn.getAttribute('data-tipo') === 'nota') {
        editarNotaDesdeFestivos_(btn.getAttribute('data-id'), actual, btn.getAttribute('data-agrupacion'), btn.getAttribute('data-fecha'));
      } else {
        editarObservacionDesdeFestivos_(btn.getAttribute('data-id'), actual, btn.getAttribute('data-ids'));
      }
    };
  });

  listaEl.querySelectorAll('.festivos-del').forEach(function (btn) {
    btn.onclick = function () {
      if (btn.hasAttribute('data-agrp')) {
        eliminarAgrupacionPuntualDesdeFestivos_(btn.getAttribute('data-fecha'), btn.getAttribute('data-agrp'));
        return;
      }
      if (btn.hasAttribute('data-gp')) {
        quitarGruposPuntualesDesdeFestivos_(btn.getAttribute('data-fecha'), btn.getAttribute('data-gp'));
        return;
      }
      if (btn.hasAttribute('data-ids')) {
        desbloquearAgrupacionDesdeFestivos_(btn.getAttribute('data-ids').split(','), btn.getAttribute('data-bloque'), btn.getAttribute('data-fecha'));
        return;
      }
      if (btn.hasAttribute('data-lugar')) {
        quitarLugarDiaDesdeFestivos_(btn.getAttribute('data-fecha'), btn.getAttribute('data-lugar'));
        return;
      }
      if (btn.hasAttribute('data-lim')) {
        quitarLimitesDiaDesdeFestivos_(btn.getAttribute('data-fecha'), btn.getAttribute('data-lim'));
        return;
      }
      eliminarObservacionDesdeFestivos_(btn.getAttribute('data-id'), btn.getAttribute('data-tipo'), btn.getAttribute('data-puntual') === '1');
    };
  });
}

/* Botones (mover, lápiz, papelera) de una anotación de Bloqueos y cambios:
 * los mismos en la tarjeta normal y en la fila compacta de un grupo. */
function botonesItemFestivos_(it) {
  const delBtn = it.id
    ? '<button type="button" class="festivos-del" data-id="' + escapeAttr(it.id) + '" data-tipo="' + escapeAttr(it.tipo) + '"' + (it.puntual ? ' data-puntual="1"' : '') + (it.agrPuntual ? ' data-agrp="' + escapeAttr(it.agrupacion) + '" data-fecha="' + escapeAttr(it.fecha) + '"' : '') + (it.gruposPuntuales ? ' data-gp="' + escapeAttr(it.agrupacion) + '" data-fecha="' + escapeAttr(it.fecha) + '"' : '') + (it.idsBloque ? ' data-ids="' + escapeAttr(it.idsBloque.join(',')) + '" data-bloque="' + escapeAttr(it.agrupacion) + '" data-fecha="' + escapeAttr(it.fecha) + '"' : '') + (it.lugarDia ? ' data-lugar="' + escapeAttr(it.agrupacion) + '" data-fecha="' + escapeAttr(it.fecha) + '"' : '') + (it.limitesDia ? ' data-lim="' + escapeAttr(it.agrupacion) + '" data-fecha="' + escapeAttr(it.fecha) + '"' : '') + ' title="' + (it.gruposPuntuales ? 'Volver a los grupos de siempre' : (it.limitesDia ? 'Volver a los límites de siempre' : (it.lugarDia ? 'Volver a su hora y lugar de siempre' : (it.idsBloque ? 'Desbloquear la agrupación' : 'Eliminar')))) + '">' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>'
    : '';
  // Agrupación puntual: botón para cambiarla de sitio en el conteo.
  const moverBtn = it.agrPuntual
    ? '<button type="button" class="festivos-edit festivos-mover-agrp" data-agrp="' + escapeAttr(it.agrupacion) + '" data-fecha="' + escapeAttr(it.fecha) + '" title="Cambiar de sitio en el conteo">' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg></button>'
    : '';
  // Lápiz para modificar una tienda puntual o una agrupación puntual.
  const editPuntualBtn = (it.agrPuntual || it.tiendaPuntual || it.gruposPuntuales || it.limitesDia || it.lugarDia)
    ? '<button type="button" class="festivos-edit festivos-edit-puntual" data-id="' + escapeAttr(it.id || '') + '" data-fecha="' + escapeAttr(it.fecha) + '"' +
      ' data-agrupacion="' + escapeAttr(it.agrupacion || '') + '" data-tipo-puntual="' + (it.agrPuntual ? 'agrupacion' : (it.gruposPuntuales ? 'grupos' : (it.limitesDia ? 'limites' : (it.lugarDia ? 'lugar' : 'tienda')))) + '"' +
      (it.tiendaPuntual ? ' data-tienda="' + escapeAttr(it.tienda || '') + '" data-limite="' + escapeAttr(it.limite != null ? it.limite : '') + '" data-grupo="' + escapeAttr(it.grupoId || '') + '"' : '') +
      ' title="Modificar">' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>'
    : '';
  // Lápiz de un cambio puntual / doble salida: abre la ventana de
  // Cambio puntual con todo ya puesto para cambiar destino, modo o naves.
  const editCambioBtn = (it.cambioEdit && !it.puntual)
    ? '<button type="button" class="festivos-edit festivos-edit-cambio" data-id="' + escapeAttr(it.id) + '" title="Modificar">' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>'
    : '';
  if (editCambioBtn) FESTIVOS_CAMBIOS_EDIT_[it.id] = it.cambioEdit;
  // Lápiz para editar el texto: solo notas y bloqueos (el texto de
  // los cambios puntuales es automático).
  const editBtn = (it.id && it.tipo !== 'cambio')
    ? '<button type="button" class="festivos-edit" data-id="' + escapeAttr(it.id) + '" data-tipo="' + escapeAttr(it.tipo || '') + '" data-fecha="' + escapeAttr(it.fecha) + '" data-agrupacion="' + escapeAttr(it.agrupacion || '') + '"' + (it.idsBloque ? ' data-ids="' + escapeAttr(it.idsBloque.join(',')) + '"' : '') + ' title="' + (it.tipo === 'cierre' ? 'Editar texto' : 'Editar nota') + '">' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>'
    : '';
  return moverBtn + editPuntualBtn + editCambioBtn + editBtn + delBtn;
}

/** Tarjeta normal de una anotación. */
function tarjetaFestivosHtml_(it) {
  const clase = it.tipo === 'cierre' ? 'festivos-item cierre' : (it.tipo === 'cambio' ? 'festivos-item cambio' + (it.puntual ? ' puntual' : '') : 'festivos-item');
  const icono = it.lugarDia ? ICONO_LUGAR_ : it.limitesDia ? ICONO_LIMITE_ : it.gruposPuntuales ? ICONO_GRUPOS_ : (it.tipo === 'cierre' ? ICONO_CIERRE_ : (it.tipo === 'cambio' ? (it.puntual ? ICONO_PUNTUAL_ : ICONO_CAMBIO_) : ICONO_NOTA_));
  return '<div class="' + clase + '"' + (it.tiendasBloque ? ' title="' + escapeAttr(it.tiendasBloque.join(', ')) + '"' : '') + '>' +
    '<span class="festivos-item-icon">' + icono + '</span>' +
    '<div class="festivos-item-body">' +
      '<span class="festivos-item-tag">' + escapeHtml(it.tag) + '</span>' +
      '<span class="festivos-item-texto">' + escapeHtml(it.texto) + '</span>' +
    '</div>' + botonesItemFestivos_(it) + '</div>';
}

/* ---------- Agrupar por tipo (opción B) ----------
 * Con 2 o más del mismo tipo en un día (cambios puntuales, dobles salidas,
 * tiendas puntuales, agrupaciones puntuales, grupos de palets) se juntan en
 * una tarjeta plegable «Dobles salidas 11» con las agencias a las que van.
 * Al desplegarla, una línea corta por tienda, ordenadas por agencia de
 * destino, con su lápiz y su papelera. Las notas y los bloqueos salen
 * siempre sueltos. Al entrar sale todo plegado. */
const FESTIVOS_TIPOS_GRUPO_ = {
  agrp: { nombre: 'Agrupaciones puntuales', puntual: true },
  tpunt: { nombre: 'Tiendas puntuales', puntual: true },
  cambio: { nombre: 'Cambios puntuales', puntual: false },
  doble: { nombre: 'Dobles salidas', puntual: false },
  gp: { nombre: 'Grupos de palets', puntual: true },
  lim: { nombre: 'Límites de palets', puntual: true },
  lugar: { nombre: 'Hora y lugar de carga', puntual: true }
};
const FESTIVOS_ORDEN_TIPOS_ = ['cierre', 'nota', 'lugar', 'agrp', 'tpunt', 'cambio', 'doble', 'gp', 'lim'];
// Grupos desplegados ("fecha|tipo"): se recuerdan al repintar (p.ej. tras borrar).
const FESTIVOS_GRUPOS_ABIERTOS_ = {};

function tipoItemFestivos_(it) {
  if (it.tipo === 'cierre') return 'cierre';
  if (it.tipo !== 'cambio') return 'nota';
  if (it.agrPuntual) return 'agrp';
  if (it.tiendaPuntual) return 'tpunt';
  if (it.gruposPuntuales) return 'gp';
  if (it.limitesDia) return 'lim';
  if (it.lugarDia) return 'lugar';
  return (it.cambioEdit && it.cambioEdit.modo === 'doble') ? 'doble' : 'cambio';
}

/** Subgrupo (agencia de destino) y textos de la fila compacta. */
function filaGrupoFestivos_(it, tipo) {
  const ce = it.cambioEdit;
  if (tipo === 'doble' || tipo === 'cambio') {
    const destino = ce ? ce.destino : '';
    const tienda = ce ? ce.tienda : it.texto.split(/ (también )?sale por /)[0];
    let detalle = '';
    if (ce && it.texto.indexOf(destino) !== -1) {
      detalle = it.texto.slice(it.texto.indexOf(destino) + destino.length).trim();
    }
    if (tipo === 'doble') {
      // "(60) · en destino: SOBR. 60" -> "60 · en destino: SOBR. 60"
      detalle = detalle.replace(/^\(([^)]*)\)/, '$1');
    } else {
      detalle = detalle.replace(/^por excepción\s*/, '');
    }
    detalle = detalle.replace(/CARTAMA/g, 'CART.').trim();
    // "60, PTA, CART. · 60, PTA, CART. en las dos" -> "60, PTA, CART. en las dos"
    const partes = detalle.split(' · ');
    if (partes.length > 1 && partes[1] === partes[0] + ' en las dos') partes.shift();
    detalle = partes.join(' · ');
    return {
      clave: destino ? parsearNombreAgrupacion(destino).titulo : (it.tag || ''),
      titulo: tienda,
      sub: 'de ' + (ce ? parsearNombreAgrupacion(ce.origen).titulo : it.tag) + (detalle ? ' · ' + detalle : '')
    };
  }
  if (tipo === 'tpunt') {
    return { clave: parsearNombreAgrupacion(it.agrupacion).titulo, titulo: it.tienda || it.texto, sub: 'solo este día' };
  }
  if (tipo === 'gp' || tipo === 'lim' || tipo === 'lugar') {
    return { clave: '', titulo: parsearNombreAgrupacion(it.agrupacion).titulo, sub: it.texto };
  }
  return { clave: '', titulo: parsearNombreAgrupacion(it.agrupacion).titulo, sub: it.texto.replace(/^.*? sale solo este día /, 'solo este día ') };
}

const ICONO_CHEV_GRUPO_ = '<svg class="fg-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';

/** Contenido de la columna de un día: notas y bloqueos sueltos; el resto,
 *  agrupado por tipo cuando hay 2 o más. */
function itemsDiaFestivosHtml_(g) {
  const porTipo = {};
  g.items.forEach(function (it) {
    const t = tipoItemFestivos_(it);
    (porTipo[t] = porTipo[t] || []).push(it);
  });
  return FESTIVOS_ORDEN_TIPOS_.map(function (t) {
    const lista = porTipo[t];
    if (!lista) return '';
    if (!FESTIVOS_TIPOS_GRUPO_[t] || lista.length < 2) return lista.map(tarjetaFestivosHtml_).join('');
    const info = FESTIVOS_TIPOS_GRUPO_[t];
    // Subgrupos por agencia de destino, en el orden en que aparecen.
    const claves = [];
    const filas = {};
    lista.forEach(function (it) {
      const f = filaGrupoFestivos_(it, t);
      if (!filas[f.clave]) { filas[f.clave] = []; claves.push(f.clave); }
      filas[f.clave].push({ it: it, f: f });
    });
    const conSub = claves.some(function (c) { return c; });
    const resumen = conSub
      ? claves.map(function (c) { return '→ ' + escapeHtml(c) + ' (' + filas[c].length + ')'; }).join('<br>')
      : lista.map(function (it) { return escapeHtml(parsearNombreAgrupacion(it.agrupacion || '').titulo); }).join(' · ');
    const idGrupo = g.fecha + '|' + t;
    const abierto = !!FESTIVOS_GRUPOS_ABIERTOS_[idGrupo];
    const icono = t === 'lugar' ? ICONO_LUGAR_ : t === 'lim' ? ICONO_LIMITE_ : t === 'gp' ? ICONO_GRUPOS_ : (info.puntual ? ICONO_PUNTUAL_ : ICONO_CAMBIO_);
    const cuerpo = claves.map(function (c) {
      return (conSub ? '<div class="fg-sub">→ ' + escapeHtml(c) + ' <span>' + filas[c].length + '</span></div>' : '') +
        filas[c].map(function (x) {
          return '<div class="fg-fila">' +
            '<div class="fg-fila-txt"><b>' + escapeHtml(x.f.titulo) + '</b>' +
              (x.f.sub ? '<small>' + escapeHtml(x.f.sub) + '</small>' : '') + '</div>' +
            botonesItemFestivos_(x.it) +
          '</div>';
        }).join('');
    }).join('');
    return '<div class="fg-grupo' + (info.puntual ? ' puntual' : '') + (abierto ? ' abierto' : '') + '" data-grupo="' + escapeAttr(idGrupo) + '">' +
      '<button type="button" class="fg-cab" aria-expanded="' + (abierto ? 'true' : 'false') + '">' +
        '<span class="fg-ic">' + icono + '</span>' +
        '<span class="fg-tit">' + info.nombre + '<small>' + resumen + '</small></span>' +
        '<span class="fg-num">' + lista.length + '</span>' + ICONO_CHEV_GRUPO_ +
      '</button>' +
      '<div class="fg-cuerpo">' + cuerpo + '</div>' +
    '</div>';
  }).join('');
}

// Datos de cada cambio puntual con lápiz (por id), para abrir su edición.
const FESTIVOS_CAMBIOS_EDIT_ = {};

const ICONO_NOTA_ = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></svg>';
const ICONO_CIERRE_ = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="10" width="18" height="11" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3"/></svg>';
const ICONO_PUNTUAL_ = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1.6-5h14.8L21 9"/><path d="M3 9h18"/><path d="M4.5 9v11h15V9"/><path d="M9.5 20v-6h5v6"/></svg>';
const ICONO_GRUPOS_ = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="7" rx="1.5"/><rect x="3" y="14" width="18" height="7" rx="1.5"/></svg>';
const ICONO_LUGAR_ = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>';
const ICONO_LIMITE_ = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21h16M6 17h12M8 13h8"/><path d="M12 9V2M9 5l3-3 3 3"/></svg>';
const ICONO_CAMBIO_ = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>';

// Quita del caché local (FESTIVOS_ESTADO.datosCache) el elemento con el id
// indicado, sin tocar el servidor: permite repintar al instante tras borrar,
// en vez de tener que volver a pedir todo el rango (con su loader y espera).
function quitarDeCacheFestivos_(id) {
  (FESTIVOS_ESTADO.datosCache || []).forEach(function (data) {
    if (!data) return;
    if (data.notasGenerales) {
      // También la nota automática del día ligada a un cambio puntual: en el
      // servidor se borra junto con el cambio, así que aquí también.
      data.notasGenerales = data.notasGenerales.filter(function (n) { return n.id !== id && n.excepcionId !== id; });
    }
    (data.secciones || []).forEach(function (seccion) {
      if (seccion.notas) {
        seccion.notas = seccion.notas.filter(function (n) { return n.id !== id && n.excepcionId !== id; });
      }
      (seccion.tiendas || []).forEach(function (t) {
        if (t.cerrada && t.cierreId === id) {
          t.cerrada = false;
          t.motivoCierre = '';
          t.cierreId = null;
        }
        if (t.excepcionId === id) {
          t.entraPorExcepcion = false;
          t.tiendaPuntual = false;
          t.excepcionId = null;
        }
      });
      if (seccion.excepcionesSalida) {
        seccion.excepcionesSalida = seccion.excepcionesSalida.filter(function (e) { return e.id !== id; });
      }
    });
  });
}

/** Lápiz de una nota o bloqueo: abre el mismo cuadro de texto de siempre
 *  (en MAYÚSCULAS) con el texto actual, lo guarda con editarObservacion y
 *  lo cambia al momento en el caché, sin recargar todo el rango. */
/** ids: los de todas las tiendas de una agrupación bloqueada (separados por comas). */
function editarObservacionDesdeFestivos_(id, textoActual, ids) {
  appPrompt('Editar observación', 'Escribe el nuevo texto…', function (texto) {
    const nuevo = String(texto).trim().toUpperCase();
    if (!nuevo || nuevo === textoActual) return;
    const todos = ids ? ids.split(',') : [id];
    todos.reduce(function (cadena, uno) {
      return cadena.then(function () { return llamarApi_('editarObservacion', [uno, nuevo]); })
        .then(function () { cambiarTextoEnCacheFestivos_(uno, nuevo); });
    }, Promise.resolve())
      .then(function () {
        aplicarFiltrosFestivos_();
        mostrarToast('Observación actualizada');
        if (document.getElementById('calendar-body')) cargarCalendario();
      })
      .catch(mostrarErrorServidor);
  });
  const area = document.getElementById('modal-textarea');
  if (area) {
    area.value = textoActual || '';
    setTimeout(function () { area.focus(); area.setSelectionRange(area.value.length, area.value.length); }, 60);
  }
}

/** Datos (de getConteoDia) de una fecha del caché de Bloqueos y cambios. */
function datosDiaCacheFestivos_(fecha) {
  return (FESTIVOS_ESTADO.datosCache || []).find(function (d) { return d && d.fecha === fecha; }) || null;
}

/** Agrupación de ese día cuyo nombre aparece en el texto de la nota (la
 *  más larga que coincida, para no quedarse con "TXT" si pone "TXT NORTE").
 *  Si no aparece ninguna, devuelve ''. */
function agrupacionDesdeTextoFestivos_(texto, secciones) {
  const norm = function (x) { return String(x || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); };
  const t = norm(texto);
  let mejor = '', largo = 0;
  (secciones || []).forEach(function (s) {
    const completo = norm(s.nombre);
    const titulo = norm(parsearNombreAgrupacion(s.nombre).titulo);
    const coincide = (completo && t.indexOf(completo) !== -1) ? completo.length
      : (titulo && titulo.length >= 3 && t.indexOf(titulo) !== -1 ? titulo.length : 0);
    if (coincide > largo) { largo = coincide; mejor = s.nombre; }
  });
  return mejor;
}

/** Lápiz de una NOTA en Bloqueos y cambios: deja cambiar el texto y
 *  también el tipo (nota del día ↔ nota de agrupación, o pasarla a otra
 *  agrupación). Al pasar a "de agrupación", si en el texto aparece el
 *  nombre de una agrupación de ese día, viene ya elegida (se puede cambiar). */
function editarNotaDesdeFestivos_(id, textoActual, agrupacionActual, fecha) {
  const datos = datosDiaCacheFestivos_(fecha);
  const secciones = (datos && datos.secciones) || [];
  const dia = (datos && datos.dia) || '';
  let tipo = agrupacionActual ? 'agrupacion' : 'dia';
  let agrupacion = agrupacionActual || '';
  const fechaTxt = fechaCortaConDiaFestivos_(fecha);

  const box = document.getElementById('modal-box');
  ['ancho', 'usuario-form', 'peligro', 'gestor-obs'].forEach(function (c) { box.classList.remove(c); });
  box.classList.add('medio');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Editar observación';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="gestor-form">' +
      '<div class="gestor-campo">' +
        '<label>Tipo</label>' +
        '<div class="gestor-tipo-pills gestor-pills-2">' +
          '<button type="button" class="gestor-tipo-pill" data-edit-tipo="dia">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></svg>' +
            'Nota del día</button>' +
          '<button type="button" class="gestor-tipo-pill" data-edit-tipo="agrupacion"' + (secciones.length ? '' : ' disabled title="Ese día no tiene agrupaciones"') + '>' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>' +
            'Nota de agrupación</button>' +
        '</div>' +
        '<div class="gestor-campo-ayuda" id="edit-nota-ayuda" style="margin-top:6px;"></div>' +
      '</div>' +
      '<div class="gestor-campo modal-campo" id="edit-nota-agr-campo">' +
        '<label for="edit-nota-agr">Agrupación</label>' +
        '<select id="edit-nota-agr"><option value="">Selecciona una agrupación…</option>' +
          secciones.map(function (s) {
            return '<option value="' + escapeAttr(s.nombre) + '">' + escapeHtml(s.nombre) + '</option>';
          }).join('') +
        '</select>' +
        '<div class="gestor-campo-ayuda" id="edit-nota-agr-ayuda" style="margin-top:6px;"></div>' +
      '</div>' +
      '<div class="gestor-campo">' +
        '<label for="edit-nota-texto">Nota</label>' +
        '<textarea id="edit-nota-texto"></textarea>' +
      '</div>' +
    '</div>';

  const area = document.getElementById('edit-nota-texto');
  area.value = textoActual || '';
  area.oninput = function (e) {
    const el = e.target, ini = el.selectionStart, fin = el.selectionEnd;
    el.value = el.value.toUpperCase();
    el.setSelectionRange(ini, fin);
    refrescar();
  };
  const select = document.getElementById('edit-nota-agr');
  select.value = agrupacion; // la agrupación actual de la nota (o ninguna)

  // La agrupación elegida es SIEMPRE la que enseña el desplegable (antes se
  // guardaba aparte y, si no se enteraba del cambio, se veía una agrupación
  // elegida con «Guardar» apagado).
  function agrupacionElegida() { return tipo === 'agrupacion' ? (select.value || '') : ''; }

  function refrescar() {
    agrupacion = agrupacionElegida();
    custom.querySelectorAll('[data-edit-tipo]').forEach(function (b) { b.classList.toggle('activa', b.getAttribute('data-edit-tipo') === tipo); });
    document.getElementById('edit-nota-agr-campo').style.display = tipo === 'agrupacion' ? '' : 'none';
    document.getElementById('edit-nota-ayuda').textContent = tipo === 'agrupacion'
      ? 'Solo sale en la agrupación que elijas, en el conteo del ' + fechaTxt + '.'
      : 'Sale en todas las agrupaciones del conteo del ' + fechaTxt + '.';
    const btn = document.getElementById('modal-confirm-btn');
    if (btn) {
      const ok = area.value.trim() && (tipo === 'dia' || agrupacion);
      btn.disabled = !ok;
      btn.title = ok ? '' : (tipo === 'agrupacion' && !agrupacion ? 'Elige la agrupación' : 'Escribe la nota');
    }
  }

  custom.querySelectorAll('[data-edit-tipo]').forEach(function (b) {
    b.onclick = function () {
      if (b.disabled) return;
      tipo = b.getAttribute('data-edit-tipo');
      const ayudaAgr = document.getElementById('edit-nota-agr-ayuda');
      ayudaAgr.textContent = '';
      if (tipo === 'agrupacion' && !select.value) {
        // Opción A: si el texto nombra una agrupación de ese día, se elige
        // sola (se puede cambiar en el desplegable).
        const sugerida = agrupacionDesdeTextoFestivos_(area.value, secciones);
        if (sugerida) {
          select.value = sugerida;
          if (select.value) ayudaAgr.textContent = 'Elegida porque aparece en el texto de la nota. Puedes cambiarla.';
        }
      }
      if (tipo === 'dia') select.value = '';
      refrescar();
    };
  });
  // 'change' e 'input': según el navegador o si se elige con el teclado,
  // llega uno u otro; con cualquiera de los dos se vuelve a mirar.
  function alElegirAgrupacion() {
    document.getElementById('edit-nota-agr-ayuda').textContent = '';
    refrescar();
  }
  select.addEventListener('change', alElegirAgrupacion);
  select.addEventListener('input', alElegirAgrupacion);
  select.addEventListener('blur', refrescar);
  select.addEventListener('keyup', refrescar);
  // En algunos equipos el desplegable no avisa al elegir (y «Guardar» no se
  // encendía hasta pinchar fuera). Mientras la ventana está abierta se mira
  // cada poco si ha cambiado lo elegido; se para sola al cerrarla.
  let ultimoValor = select.value;
  const vigiaAgr = setInterval(function () {
    if (!select.isConnected || document.getElementById('modal-overlay').style.display === 'none') { clearInterval(vigiaAgr); return; }
    if (select.value !== ultimoValor) { ultimoValor = select.value; alElegirAgrupacion(); }
  }, 150);

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    sup: fechaTxt,
    listo: function () {
      return area.value.trim().toUpperCase() !== (textoActual || '') || agrupacionElegida() !== (agrupacionActual || '') || 'No hay cambios que guardar';
    }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    agrupacion = agrupacionElegida();
    const nuevo = area.value.trim().toUpperCase();
    if (!nuevo || (tipo === 'agrupacion' && !agrupacion)) return;
    const agrFinal = tipo === 'agrupacion' ? agrupacion : '';
    if (nuevo === textoActual && agrFinal === (agrupacionActual || '')) { cerrarModal(); return; }
    const btn = document.getElementById('modal-confirm-btn');
    btn.disabled = true; btn.textContent = 'Guardando…';
    const llamada = agrFinal === (agrupacionActual || '')
      ? llamarApi_('editarObservacion', [id, nuevo])
      : llamarApi_('editarNotaObservacion', [id, nuevo, agrFinal, dia]);
    llamada
      .then(function () {
        cerrarModal();
        moverNotaEnCacheFestivos_(id, nuevo, agrFinal, fecha);
        aplicarFiltrosFestivos_();
        mostrarToast('Observación actualizada');
        if (document.getElementById('calendar-body')) cargarCalendario();
        if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
      })
      .catch(function (err) {
        btn.disabled = false; btn.textContent = 'Guardar';
        mostrarErrorServidor(err);
      });
  };

  refrescar();
  setTimeout(function () { area.focus(); area.setSelectionRange(area.value.length, area.value.length); }, 60);
}

/** 'jue 29/10' */
function fechaCortaConDiaFestivos_(fecha) {
  const d = new Date(fecha + 'T12:00:00');
  return ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d.getDay()] + ' ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
}

/** En el caché: pone el texto nuevo y mueve la nota a "notas del día" o a
 *  las notas de la agrupación indicada. */
function moverNotaEnCacheFestivos_(id, texto, agrupacion, fecha) {
  const data = datosDiaCacheFestivos_(fecha);
  if (!data) { cambiarTextoEnCacheFestivos_(id, texto); return; }
  let nota = null;
  data.notasGenerales = (data.notasGenerales || []).filter(function (n) { if (n.id === id) { nota = n; return false; } return true; });
  (data.secciones || []).forEach(function (s) {
    s.notas = (s.notas || []).filter(function (n) { if (n.id === id) { nota = n; return false; } return true; });
  });
  if (!nota) return;
  nota.texto = texto;
  if (!agrupacion) { data.notasGenerales.push(nota); return; }
  const destino = (data.secciones || []).find(function (s) { return s.nombre === agrupacion; });
  if (destino) (destino.notas = destino.notas || []).push(nota);
}

/** Cambia en el caché local el texto de la nota/bloqueo con ese id. */
function cambiarTextoEnCacheFestivos_(id, texto) {
  (FESTIVOS_ESTADO.datosCache || []).forEach(function (data) {
    if (!data) return;
    (data.notasGenerales || []).forEach(function (n) { if (n.id === id) n.texto = texto; });
    (data.secciones || []).forEach(function (seccion) {
      (seccion.notas || []).forEach(function (n) { if (n.id === id) n.texto = texto; });
      (seccion.tiendas || []).forEach(function (t) { if (t.cierreId === id) t.motivoCierre = texto; });
    });
  });
}

/** Modificar una tienda puntual: agrupación por la que sale, límite y
 *  grupo de palets (en vez de borrarla y volver a crearla). */
function editarTiendaPuntualDesdeFestivos_(it) {
  const datos = (FESTIVOS_ESTADO.datosCache || []).filter(function (d) { return d && d.fecha === it.fecha; })[0] || {};
  const secciones = (datos.secciones || []).filter(function (s) { return s.estado !== 'enviado' || s.nombre === it.agrupacion; });

  const caja = document.getElementById('modal-box');
  caja.classList.remove('ancho', 'medio', 'peligro', 'usuario-form', 'gestor-obs', 'gestor-ancho');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Modificar tienda puntual';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<p class="confirm-puntual-intro"><b>' + escapeHtml(it.tienda) + '</b> · ' + escapeHtml(formatearFechaLarga(it.fecha)) + '</p>' +
    '<div class="modal-campo">' +
      '<label for="modal-tp-agr">Agrupación por la que sale</label>' +
      '<select id="modal-tp-agr">' + secciones.map(function (s) {
        return '<option value="' + escapeAttr(s.nombre) + '"' + (s.nombre === it.agrupacion ? ' selected' : '') + '>' + escapeHtml(s.nombre) + '</option>';
      }).join('') + '</select>' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label for="modal-tp-lim">Límite de palets</label>' +
      '<input type="text" id="modal-tp-lim" inputmode="numeric" value="' + escapeAttr(it.limite || '') + '" placeholder="Vacío = el general de la tienda (GIDT)">' +
      '<span class="modal-campo-ayuda">Vacío = el límite general de la tienda. Si la tienda tiene en GIDT un límite especial para ese día, manda ese.</span>' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label for="modal-tp-grupo">Grupo de palets</label>' +
      '<select id="modal-tp-grupo"></select>' +
    '</div>' +
    '<div class="plantilla-anadir-colocar" id="modal-tp-gn" style="display:none;">' +
      '<div class="modal-campo"><label for="modal-tp-gn-texto">Nombre del grupo nuevo</label><input type="text" id="modal-tp-gn-texto" autocomplete="off"></div>' +
      '<div class="modal-campo"><label for="modal-tp-gn-limite">Límite de palets del grupo</label><input type="text" id="modal-tp-gn-limite" inputmode="numeric" autocomplete="off"></div>' +
    '</div>';
  document.getElementById('modal-actions').innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar cambios</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;

  const selAgr = document.getElementById('modal-tp-agr');
  const selGrupo = document.getElementById('modal-tp-grupo');
  const cajaNuevo = document.getElementById('modal-tp-gn');
  // Grupos de palets que tiene ese día la agrupación elegida.
  function pintarGrupos() {
    const s = secciones.filter(function (x) { return x.nombre === selAgr.value; })[0];
    const vistos = {};
    const grupos = [];
    ((s && s.tiendas) || []).forEach(function (t) {
      if (!t.notaGrupoId || vistos[t.notaGrupoId]) return;
      vistos[t.notaGrupoId] = true;
      grupos.push({ id: t.notaGrupoId, texto: t.nota || 'Grupo', limite: t.notaLimite });
    });
    const mismo = selAgr.value === it.agrupacion;
    selGrupo.innerHTML = '<option value="__ninguno__">Sin grupo</option>' +
      grupos.map(function (g) {
        return '<option value="' + escapeAttr(g.id) + '">' + escapeHtml(g.texto) + (g.limite != null ? ' (' + escapeHtml(String(g.limite)) + ' palets)' : '') + '</option>';
      }).join('') +
      '<option value="__nuevo__">+ Crear grupo nuevo solo para este día…</option>';
    selGrupo.value = (mismo && it.grupoId && selGrupo.querySelector('option[value="' + CSS.escape(it.grupoId) + '"]')) ? it.grupoId : '__ninguno__';
    cajaNuevo.style.display = 'none';
  }
  pintarGrupos();
  selAgr.onchange = pintarGrupos;
  selGrupo.onchange = function () { cajaNuevo.style.display = selGrupo.value === '__nuevo__' ? '' : 'none'; };
  document.getElementById('modal-tp-gn-texto').oninput = function (e) { e.target.value = e.target.value.toUpperCase(); };
  document.getElementById('modal-tp-gn-limite').oninput = function (e) { e.target.value = e.target.value.replace(/[^0-9]/g, ''); };
  document.getElementById('modal-tp-lim').oninput = function (e) { e.target.value = e.target.value.replace(/[^0-9.,]/g, ''); };

  const firmaPuntual = firmaCampos_(custom);
  ventanaConCabecera_({
    sup: fechaCortaConDiaFestivos_(it.fecha),
    listo: function () {
      if (selGrupo.value === '__nuevo__' && (!document.getElementById('modal-tp-gn-texto').value.trim() ||
          Number(document.getElementById('modal-tp-gn-limite').value) < 1)) return 'Pon el nombre y el límite de palets del grupo nuevo';
      return firmaCampos_(custom) !== firmaPuntual || 'No hay cambios que guardar';
    }
  });
  const btn = document.getElementById('modal-confirm-btn');
  btn.onclick = function () {
    const grupo = selGrupo.value;
    const gnTexto = document.getElementById('modal-tp-gn-texto').value.trim();
    const gnLimite = document.getElementById('modal-tp-gn-limite').value.trim();
    if (grupo === '__nuevo__' && (!gnTexto || !/^\d+$/.test(gnLimite) || Number(gnLimite) < 1)) {
      mostrarToast('Pon el nombre y el límite de palets del grupo nuevo', true);
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Guardando…';
    llamarApi_('editarTiendaPuntual', [{
      id: it.id,
      agrupacion: selAgr.value,
      // Solo se manda si se ha cambiado (el que se ve puede ser el general
      // o un límite especial de GIDT).
      limite: document.getElementById('modal-tp-lim').value.trim() === String(it.limite || '') ? null : document.getElementById('modal-tp-lim').value.trim(),
      grupo: grupo,
      grupoNuevoTexto: gnTexto,
      grupoNuevoLimite: gnLimite
    }])
      .then(function () {
        cerrarModal();
        mostrarToast('Tienda puntual modificada');
        recargarDiaFestivos_(it.fecha);
        if (it.fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
      })
      .catch(function (err) {
        btn.disabled = false;
        btn.textContent = 'Guardar cambios';
        mostrarErrorServidor(err);
      });
  };
}

/** Cambia de sitio una agrupación puntual en el conteo de ese día. */
function moverAgrupacionPuntualDesdeFestivos_(fecha, agrupacion) {
  const datos = (FESTIVOS_ESTADO.datosCache || []).filter(function (d) { return d && d.fecha === fecha; })[0] || {};
  const secciones = datos.secciones || [];
  // Posición actual: debajo de la agrupación que tiene justo encima.
  const i = secciones.map(function (s) { return s.nombre; }).indexOf(agrupacion);
  let actual = '';
  if (i === 0) actual = '__inicio__';
  else if (i > 0 && i < secciones.length - 1) {
    for (let k = i - 1; k >= 0; k--) { if (!secciones[k].puntual) { actual = secciones[k].nombre; break; } }
  }

  const caja = document.getElementById('modal-box');
  caja.classList.remove('ancho', 'medio', 'peligro', 'usuario-form', 'gestor-obs', 'gestor-ancho');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Cambiar de sitio';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<p class="confirm-puntual-intro"><b>' + escapeHtml(agrupacion) + '</b> · ' + escapeHtml(formatearFechaLarga(fecha)) + '</p>' +
    '<div class="modal-campo">' +
      '<label for="modal-agrp-pos">Posición en el conteo</label>' +
      '<select id="modal-agrp-pos">' + opcionesPosicionAgrupacionHtml_(secciones, agrupacion, actual) + '</select>' +
    '</div>';
  document.getElementById('modal-actions').innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Mover</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  const posInicial = document.getElementById('modal-agrp-pos').value;
  ventanaConCabecera_({
    sup: fechaCortaConDiaFestivos_(fecha),
    listo: function () { return document.getElementById('modal-agrp-pos').value !== posInicial || 'Elige otra posición'; }
  });
  const btn = document.getElementById('modal-confirm-btn');
  btn.onclick = function () {
    btn.disabled = true;
    btn.textContent = 'Moviendo…';
    llamarApi_('moverAgrupacionPuntual', [fecha, agrupacion, document.getElementById('modal-agrp-pos').value])
      .then(function () {
        cerrarModal();
        mostrarToast('Agrupación movida');
        recargarDiaFestivos_(fecha);
        if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
      })
      .catch(function (err) {
        btn.disabled = false;
        btn.textContent = 'Mover';
        mostrarErrorServidor(err);
      });
  };
}

/** Quita una agrupación puntual entera (sus tiendas y sus notas). Las
 *  tiendas que entraron por cambio puntual vuelven a su agrupación. */
function eliminarAgrupacionPuntualDesdeFestivos_(fecha, agrupacion) {
  appConfirm(
    'Quitar agrupación puntual',
    '¿Seguro que quieres quitar ' + parsearNombreAgrupacion(agrupacion).titulo + ' del ' + formatearFechaLarga(fecha) + '? ' +
      'Se quitan sus tiendas y sus notas de ese día, y las tiendas que salían por ella por un cambio puntual vuelven a su agrupación de siempre. ' +
      'Si ya tiene palets contados, envíos o la carga ajustada, no se podrá quitar.',
    function () {
      llamarApi_('eliminarAgrupacionPuntual', [fecha, agrupacion])
        .then(function () {
          mostrarToast('Agrupación puntual quitada');
          recargarDiaFestivos_(fecha);
          if (document.getElementById('calendar-body')) cargarCalendario();
          if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
        })
        .catch(mostrarErrorServidor);
    },
    true,
    'Quitar'
  );
}

/** Grupos de palets puntuales: vuelve a los grupos de siempre ese día. */
function quitarGruposPuntualesDesdeFestivos_(fecha, agrupacion) {
  appConfirm(
    'Volver a los grupos de siempre',
    '¿Quitar los grupos de palets puntuales de ' + parsearNombreAgrupacion(agrupacion).titulo + ' del ' + formatearFechaLarga(fecha) + '? ' +
      'Ese día vuelve a tener los grupos de siempre (los de Rutas y tiendas). Las tiendas puntuales y los cambios puntuales vuelven al grupo del que salió su grupo puntual (o sin grupo si era nuevo).',
    function () {
      llamarApi_('quitarGruposPuntuales', [fecha, agrupacion])
        .then(function () {
          mostrarToast('Vuelve a los grupos de siempre');
          recargarDiaFestivos_(fecha);
          if (document.getElementById('calendar-body')) cargarCalendario();
          if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
        })
        .catch(mostrarErrorServidor);
    },
    true,
    'Quitar'
  );
}

function quitarLugarDiaDesdeFestivos_(fecha, agrupacion) {
  const p = parsearNombreAgrupacion(agrupacion);
  appConfirm(
    'Volver a la hora y el lugar de siempre',
    p.titulo + ' volverá a cargar en ' + (p.ubicacion || 'su sitio de siempre') + ' el ' + formatearFechaLarga(fecha) + '.',
    function () {
      llamarApi_('guardarLugarDia', [fecha, agrupacion, ''])
        .then(function () {
          mostrarToast('Vuelve a su hora y lugar de siempre');
          recargarDiaFestivos_(fecha);
          if (document.getElementById('calendar-body')) cargarCalendario();
          if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
        })
        .catch(mostrarErrorServidor);
    },
    true,
    'Quitar'
  );
}

function quitarLimitesDiaDesdeFestivos_(fecha, agrupacion) {
  appConfirm(
    'Volver a los límites de siempre',
    '¿Quitar los límites de palets de ' + parsearNombreAgrupacion(agrupacion).titulo + ' del ' + formatearFechaLarga(fecha) + '? Ese día sus tiendas vuelven a tener el límite de siempre.',
    function () {
      llamarApi_('guardarLimitesDia', [fecha, agrupacion, []])
        .then(function () {
          mostrarToast('Vuelve a los límites de siempre');
          recargarDiaFestivos_(fecha);
          if (document.getElementById('calendar-body')) cargarCalendario();
          if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
        })
        .catch(mostrarErrorServidor);
    },
    true,
    'Quitar'
  );
}

/** Quita de una vez los bloqueos de todas las tiendas de una agrupación. */
function desbloquearAgrupacionDesdeFestivos_(ids, agrupacion, fecha) {
  appConfirm(
    'Desbloquear agrupación',
    'Se desbloquean las ' + ids.length + ' tiendas de ' + parsearNombreAgrupacion(agrupacion).titulo + ' el ' + formatearFechaLarga(fecha) + '. Volverán a contarse.',
    function () {
      mostrarToast('Desbloqueando…');
      ids.reduce(function (cadena, id) {
        return cadena.then(function () { return llamarApi_('eliminarObservacion', [id]); })
          .then(function () { quitarDeCacheFestivos_(id); });
      }, Promise.resolve())
        .then(function () { mostrarToast('Agrupación desbloqueada'); })
        .catch(mostrarErrorServidor)
        .then(function () {
          aplicarFiltrosFestivos_();
          if (document.getElementById('calendar-body')) cargarCalendario();
          if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
        });
    },
    true,
    'Desbloquear'
  );
}

function eliminarObservacionDesdeFestivos_(id, tipo, esPuntual) {
  appConfirm(
    esPuntual ? 'Quitar tienda puntual' : 'Eliminar registro',
    esPuntual
      ? '¿Seguro que quieres quitar esta tienda puntual? Ese día deja de salir por esa agrupación y, si ya tenía palets contados, se borran. Esta acción no se puede deshacer.'
      : '¿Seguro que quieres eliminar este registro? Esta acción no se puede deshacer.',
    function () {
      // Guardamos una copia del caché para poder revertir si el servidor falla.
      const copiaCache = JSON.parse(JSON.stringify(FESTIVOS_ESTADO.datosCache || []));
      quitarDeCacheFestivos_(id);
      aplicarFiltrosFestivos_();
      mostrarToast('Eliminado');
      const accion = tipo === 'cambio' ? 'eliminarExcepcionTienda' : 'eliminarObservacion';
      llamarApi_(accion, [id])
        .catch(function (err) {
          // Se ponen los días como estaban; los que hayan llegado entretanto se quedan.
          copiaCache.forEach(function (d) { if (d) ponerDiaEnCacheFestivos_(d.fecha, d); });
          aplicarFiltrosFestivos_();
          mostrarErrorServidor(err);
        });
    },
    true
  );
}
