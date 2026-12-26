/* SALIDAS · js/navegacion.js — Navegación principal: cambiarVista y vistas Inicio/Diseño/Administración */

/* ---------------- NAVEGACIÓN PRINCIPAL ---------------- */
function irAHoy() {
  ESTADO.fecha = hoyStr();
  ESTADO.anioMes = anioMesDe(ESTADO.fecha);
  ESTADO.colapsadas = new Set();
  cambiarVista('conteos');
}

/** Desde "Inicio": al pulsar el nombre de una agrupación en la tabla de
 *  "Estado del conteo de hoy/mañana", lleva directamente a Conteos
 *  Diarios en la fecha correspondiente y hace scroll hasta esa
 *  agrupación (mismo "ir a sección" que ya usa el resumen lateral de
 *  Conteos Diarios, ver irASeccion en conteos-resumen.js). */
function irAAgrupacionDesdeInicio_(fecha, nombreRuta) {
  if (!fecha || !nombreRuta) return;
  ESTADO.fecha = fecha;
  ESTADO.anioMes = anioMesDe(fecha);
  ESTADO.colapsadas = new Set();
  cambiarVista('conteos', nombreRuta);
}

/** Cambia entre las tres secciones de la app (Inicio / Conteos /
 *  Configuración), marcando la pestaña activa en la cabecera y
 *  renderizando el contenido correspondiente en <main>. Para
 *  "configuracion"/"administracion", `seccion` (opcional) indica qué
 *  página del desplegable se quiere abrir (p.ej. 'emails'); si no se
 *  indica, se mantiene/usa la última sección activa. Para "conteos",
 *  `seccion` (opcional) es el nombre de una agrupación a la que hacer
 *  scroll automáticamente en cuanto termine de cargar el día (ver
 *  irAAgrupacionDesdeInicio_, que es quien la usa desde "Inicio"). */
function cambiarVista(vista, seccion) {
  // Rutas y tiendas: si se está editando un día, se pregunta antes de salir.
  if (typeof plInterceptarSalida_ === 'function' &&
      plInterceptarSalida_(function () { cambiarVista(vista, seccion); }, vista, seccion)) return;
  quitarCargaInicio_(); // por si quedaba abierta la carga desde Inicio
  if (typeof cerrarSelectorNavesInicio_ === 'function') cerrarSelectorNavesInicio_();
  // Al salir de la Hoja de notas se suelta el bloqueo de edición (si lo había).
  if (ESTADO.vista === 'almacen' && typeof hnSalirEdicion_ === 'function') hnSalirEdicion_();
  ESTADO.vista = vista;
  document.querySelectorAll('.topbar-nav-item').forEach(function (btn) {
    btn.classList.toggle('activa', btn.dataset.vista === vista);
  });
  document.getElementById('topbar-fecha-wrap').style.display = (vista === 'conteos') ? '' : 'none';
  const elRefrescoConteo = document.getElementById('topbar-refresco-conteo');
  if (elRefrescoConteo) elRefrescoConteo.classList.toggle('visible', vista === 'conteos');
  // Franja del día (fecha, Hoy/Mañana, calendario, buscador...): solo en
  // Conteos Diarios. Cambia el alto de la cabecera, así que se vuelve a
  // medir para lo que va pegado debajo (ver ajustarAlturaTopbar_).
  document.body.classList.toggle('vista-conteos-activa', vista === 'conteos');
  if (vista !== 'conteos') limpiarSubbarraConteo_();
  ajustarAlturaTopbar_();
  document.getElementById('main').classList.toggle('main-sin-padding', vista === 'inicio');
  document.body.classList.toggle('vista-inicio-activa', vista === 'inicio');

  if (vista === 'configuracion' && seccion) ESTADO_CONFIG.seccionActiva = seccion;
  if (vista === 'administracion' && seccion) ESTADO_ADMIN.seccionActiva = seccion;
  if (vista === 'almacen' && seccion) ESTADO_ALMACEN.seccionActiva = seccion;
  marcarSeccionActivaEnDropdown();

  if (vista === 'inicio') {
    renderVistaInicio();
  } else if (vista === 'configuracion') {
    renderVistaConfiguracion();
  } else if (vista === 'administracion') {
    renderVistaAdministracion();
  } else if (vista === 'almacen') {
    renderVistaAlmacen();
  } else {
    if (!ESTADO.fecha) {
      ESTADO.fecha = hoyStr();
      ESTADO.anioMes = anioMesDe(ESTADO.fecha);
    }
    renderShellPrincipal();
    cargarCalendario();
    const promesaConteo = cargarConteoDia();
    if (seccion && promesaConteo && typeof promesaConteo.then === 'function') {
      promesaConteo.then(function () { irASeccion(seccion); });
    }
  }
}

/** INICIO: página principal tras entrar en la app. Dos tarjetas ("Estado
 *  del conteo de hoy" / "...de mañana"), pegadas arriba del todo, con una
 *  tabla ruta × 60/PTA/CART. donde cada casilla se marca en verde cuando
 *  esa columna está completa para esa ruta (naranja si está a medias),
 *  más una columna de estado por ruta (Pendiente / En progreso / Carga
 *  sin ajustar / Carga ajustada / Previsión enviada / Definitivo enviado).
 *  Todo sobre la foto de portada a página completa (ver
 *  body.vista-inicio-activa en styles.css). */

// Las tres casillas de conteo reales (misma nomenclatura que el resto de
// la app: js/plantilla.js -> etiquetas = { c60: '60', pta: 'PTA', cart: 'CART.' }).
// Cada una viene de la API como 'vacio' | 'parcial' | 'completo'.
const INICIO_CAMPOS_ = [
  { clave: 'c60Estado', etiqueta: '60' },
  { clave: 'ptaEstado', etiqueta: 'PTA' },
  { clave: 'cartEstado', etiqueta: 'CART.' }
];
// Estado general de la ruta (get_resumen_inicio_v3 en el backend), de
// menos a más avanzado:
//   pendiente   -> no hay ningún dato escrito todavía
//   progreso    -> falta algún check en verde (60/PTA/CART.)
//   sin_ajustar -> los 3 checks en verde, carga todavía sin ajustar
//   ajustada    -> hay carga ajustada guardada
//   prevision   -> se ha enviado la previsión a la agencia
//   definitivo  -> se ha enviado el definitivo
// 'completado' se mantiene por si responde todavía la v2.
const INICIO_ESTADO_TXT_ = {
  pendiente: 'Pendiente',
  progreso: 'En progreso',
  sin_ajustar: 'Carga sin ajustar',
  ajustada: 'Carga ajustada',
  prevision: 'Previsión enviada',
  definitivo: 'Definitivo enviado',
  completado: 'Completado'
};

// Filtro de cada tarjeta de Inicio (estado pulsado en sus contadores; null
// = todas) y la última respuesta de resumenInicio, para repintar al
// filtrar sin volver a pedir nada al servidor. Al entrar en Inicio se
// vuelve a «todas».
let INICIO_FILTRO_ = { hoy: null, manana: null };
let INICIO_ULTIMO_RESUMEN_ = null;
// Orden y texto corto de los contadores de la cabecera de cada tarjeta.
const INICIO_ESTADOS_ORDEN_ = ['pendiente', 'progreso', 'sin_ajustar', 'ajustada', 'prevision', 'definitivo', 'completado'];
const INICIO_ESTADO_CORTO_ = {
  pendiente: 'Pendiente',
  progreso: 'En progreso',
  sin_ajustar: 'Sin ajustar',
  ajustada: 'Ajustada',
  prevision: 'Previsión',
  definitivo: 'Definitivo',
  completado: 'Completado'
};

function renderVistaInicio() {
  INICIO_FILTRO_ = { hoy: null, manana: null };
  const main = document.getElementById('main');
  main.innerHTML =
    htmlBannerInstalacion_() +
    '<div class="version-badge">' + (APP_VERSION_ACTUAL ? 'v' + escapeHtml(APP_VERSION_ACTUAL) : '') + '</div>' +
    '<div class="inicio-cols2" id="inicio-cols2">' +
      htmlTarjetaInicioCargando_('Estado del conteo de hoy', 'hoy') +
      htmlTarjetaInicioCargando_('Estado del conteo de mañana', 'manana') +
    '</div>';
  vincularBotonInstalar_();

  Promise.all([llamarApi_('resumenInicio', []), cargarNavesInicio_()])
    .then(function (res) {
      const resumen = res[0];
      const cont = document.getElementById('inicio-cols2');
      if (!cont) return; // el usuario ya ha cambiado de vista
      if (!INICIO_CONFIGURADO_) { INICIO_ULTIMO_RESUMEN_ = resumen; pintarBienvenidaInicio_(cont); return; }
      pintarTarjetasInicio_(cont, resumen);
    })
    .catch(function (err) {
      const cont = document.getElementById('inicio-cols2');
      if (cont) {
        cont.innerHTML =
          htmlTarjetaInicioError_('Estado del conteo de hoy') +
          htmlTarjetaInicioError_('Estado del conteo de mañana');
      }
      mostrarErrorServidor(err);
    });
}

/** Pinta las dos tarjetas con la respuesta de resumenInicio y engancha
 *  los clics: el nombre lleva a Conteos Diarios y las pastillas «Carga
 *  ajustada» / «Carga sin ajustar» abren la carga del camión aquí mismo. */
function pintarTarjetasInicio_(cont, resumen) {
  resumen = resumen || {};
  INICIO_ULTIMO_RESUMEN_ = resumen;
  cont.innerHTML =
    htmlTarjetaInicio_('Estado del conteo de hoy', resumen.hoy, 'hoy') +
    htmlTarjetaInicio_('Estado del conteo de mañana', resumen.manana, 'manana');
  cont.querySelectorAll('[data-ir-agrupacion]').forEach(function (btn) {
    btn.onclick = function () {
      irAAgrupacionDesdeInicio_(btn.getAttribute('data-fecha'), btn.getAttribute('data-ruta'));
    };
  });
  cont.querySelectorAll('[data-abrir-carga]').forEach(function (btn) {
    btn.onclick = function () {
      abrirCargaDesdeInicio_(btn.getAttribute('data-fecha'), btn.getAttribute('data-ruta'));
    };
  });
  cont.querySelectorAll('[data-config-naves]').forEach(function (btn) {
    btn.onclick = function (ev) { ev.stopPropagation(); abrirSelectorNavesInicio_(btn); };
  });
  // Contadores de la cabecera: pulsar uno deja solo esas rutas; pulsar el
  // que ya está elegido (o su ✕) vuelve a todas.
  cont.querySelectorAll('[data-filtro-inicio]').forEach(function (btn) {
    btn.onclick = function () {
      const tipo = btn.getAttribute('data-tipo');
      const estado = btn.getAttribute('data-filtro-inicio');
      INICIO_FILTRO_[tipo] = INICIO_FILTRO_[tipo] === estado ? null : estado;
      pintarTarjetasInicio_(cont, INICIO_ULTIMO_RESUMEN_);
    };
  });
  ajustarCabecerasInicio_();
}

/** Días con conteo especial: si con «ESPECIAL» la línea del título se queda
 *  justa, primero se compacta (sin icono y la fecha sin el año) y, si aun así
 *  no cabe, pasa a dos líneas para que no se corte nada. */
function ajustarCabecerasInicio_() {
  document.querySelectorAll('.inicio-card-header.con-especial').forEach(function (h) {
    const fecha = h.querySelector('.inicio-card-fecha');
    const noCabe = function () {
      return h.scrollWidth > h.clientWidth + 1 || (fecha && fecha.scrollWidth > fecha.clientWidth + 1);
    };
    h.classList.remove('compacta', 'apretada');
    if (noCabe()) h.classList.add('compacta');
    if (noCabe()) h.classList.add('apretada');
  });
}
window.addEventListener('resize', ajustarCabecerasInicio_);

/** Vuelve a pedir el resumen y repinta las tarjetas sin "Cargando…"
 *  (tras cerrar la ventana de la carga, por si ha cambiado el estado). */
function refrescarInicioEnSilencio_() {
  if (ESTADO.vista !== 'inicio') return;
  llamarApi_('resumenInicio', [])
    .then(function (resumen) {
      const cont = document.getElementById('inicio-cols2');
      if (!cont || ESTADO.vista !== 'inicio' || !INICIO_CONFIGURADO_) return;
      pintarTarjetasInicio_(cont, resumen);
    })
    .catch(function () { /* si falla, se queda lo que había */ });
}

/* ---------------- CARGA DEL CAMIÓN DESDE INICIO ----------------
 * Al pulsar «Carga ajustada» o «Carga sin ajustar» se abre la MISMA
 * ventana del camioncito de Conteos Diarios, sin salir de Inicio. Para no
 * duplicar nada (permisos, ajustar, matrículas, bloqueo mientras se
 * ajusta, guardar…), se trae el conteo de ese día, se monta la agrupación
 * igual que en Conteos Diarios pero invisible (fuera de la pantalla) y se
 * pulsa su camioncito. Al cerrarse la ventana se quita esa copia invisible
 * y se refrescan las tarjetas de Inicio. */
let INICIO_CARGA_ABIERTA_ = null; // { host, vigia }
function quitarCargaInicio_() {
  const a = INICIO_CARGA_ABIERTA_;
  if (!a) return;
  INICIO_CARGA_ABIERTA_ = null;
  clearInterval(a.vigia);
  if (a.host && a.host.parentNode) a.host.parentNode.removeChild(a.host);
}
function hayVentanaCargaAbierta_() {
  const ov = document.getElementById('modal-overlay');
  if (ov && ov.style.display !== 'none') return true;
  if (document.getElementById('aviso-sin-ajustar-overlay')) return true;
  return typeof AJUSTE_CARGA_ACTIVO_ !== 'undefined' && !!AJUSTE_CARGA_ACTIVO_;
}
function abrirCargaDesdeInicio_(fecha, nombreRuta) {
  if (!fecha || !nombreRuta) return;
  quitarCargaInicio_();
  mostrarModalCargando('Abriendo la carga…');
  llamarApi_('getConteoDia', [fecha])
    .then(function (data) {
      const sec = data && !data.bloqueada && data.dia && (data.secciones || []).find(function (s) { return s.nombre === nombreRuta; });
      if (!sec) {
        cerrarModal();
        mostrarToast('No se ha encontrado esta agrupación en el conteo de ese día', true);
        return;
      }
      const host = document.createElement('div');
      host.id = 'inicio-carga-oculta';
      host.hidden = true;
      host.setAttribute('aria-hidden', 'true');
      const panel = crearSeccionPanel(sec, data.dia, data.fecha, data.esHoy);
      host.appendChild(panel);
      document.body.appendChild(host);
      const btn = panel.querySelector('.btn-lista-carga');
      if (!btn) {
        host.remove();
        cerrarModal();
        mostrarToast('Esta agrupación todavía no tiene carga', true);
        return;
      }
      btn.click(); // abre la ventana de la carga (sustituye a "Abriendo la carga…")
      // Vigila cuándo se cierra todo (lista de carga, ajustar, matrícula…)
      // para quitar la copia invisible y refrescar Inicio. Se esperan dos
      // comprobaciones seguidas "cerrado" por si una ventana da paso a otra.
      let cerradas = 0;
      const a = { host: host };
      a.vigia = setInterval(function () {
        if (hayVentanaCargaAbierta_()) { cerradas = 0; return; }
        if (++cerradas < 2) return;
        quitarCargaInicio_();
        refrescarInicioEnSilencio_();
      }, 600);
      INICIO_CARGA_ABIERTA_ = a;
    })
    .catch(function (err) {
      cerrarModal();
      mostrarErrorServidor(err);
    });
}

function htmlTarjetaInicioCargando_(titulo, tipo) {
  return (
    '<div class="inicio-card inicio-card-' + tipo + '">' +
      '<div class="inicio-card-header"><h2>' + escapeHtml(titulo) + '</h2></div>' +
      '<div class="inicio-card-vacio cargando-linea"><span class="spinner-mini"></span>Cargando…</div>' +
    '</div>'
  );
}

function htmlTarjetaInicioError_(titulo) {
  return (
    '<div class="inicio-card">' +
      '<div class="inicio-card-header"><h2>' + escapeHtml(titulo) + '</h2></div>' +
      '<div class="inicio-card-vacio">No se ha podido cargar. Vuelve a intentarlo más tarde.</div>' +
    '</div>'
  );
}

/** Construye una tarjeta completa a partir de la respuesta de
 *  get_resumen_inicio para "hoy" o "manana": { fecha, dia, rutas,
 *  totalRutas, enviadas, enProgreso, pendientes }. */
function htmlTarjetaInicio_(titulo, datos, tipo) {
  datos = datos || {};
  // Solo las rutas de las naves que este usuario ha elegido ver (los
  // contadores de arriba cuentan también solo esas).
  const todas = (datos.rutas || []).filter(function (r) { return naveVisibleInicio_(naveDeRutaInicio_(r)); });
  const subtitulo = datos.fecha ? formatearFechaLarga(datos.fecha) : '';
  // Contadores por estado (solo los que hay ese día).
  const cuenta = {};
  todas.forEach(function (r) { const e = r.estado || 'pendiente'; cuenta[e] = (cuenta[e] || 0) + 1; });
  // Si el estado filtrado ya no tiene rutas (p. ej. tras refrescar), se
  // vuelve a todas.
  if (INICIO_FILTRO_[tipo] && !cuenta[INICIO_FILTRO_[tipo]]) INICIO_FILTRO_[tipo] = null;
  const filtro = INICIO_FILTRO_[tipo];
  const rutas = filtro ? todas.filter(function (r) { return (r.estado || 'pendiente') === filtro; }) : todas;
  const estadosDia = INICIO_ESTADOS_ORDEN_.filter(function (e) { return cuenta[e]; })
    .concat(Object.keys(cuenta).filter(function (e) { return INICIO_ESTADOS_ORDEN_.indexOf(e) === -1; }));
  const contadores = estadosDia.length
    ? '<div class="inicio-contadores">' +
        estadosDia.map(function (e) {
          const activo = filtro === e;
          return '<button type="button" class="inicio-contador inicio-pill-' + escapeAttr(e) + (activo ? ' activo' : '') + '"' +
            ' data-filtro-inicio="' + escapeAttr(e) + '" data-tipo="' + escapeAttr(tipo) + '"' +
            ' title="' + (activo ? 'Ver todas las rutas' : 'Ver solo las rutas «' + escapeAttr(INICIO_ESTADO_TXT_[e] || e) + '»') + '">' +
            '<b>' + cuenta[e] + '</b>' + escapeHtml(INICIO_ESTADO_CORTO_[e] || INICIO_ESTADO_TXT_[e] || e) +
            (activo ? '<span class="inicio-contador-x" aria-hidden="true">✕</span>' : '') +
          '</button>';
        }).join('') +
      '</div>'
    : '';
  const cuerpo = rutas.length
    ? htmlRutasPorNaveInicio_(rutas, datos.fecha)
    : '<div class="inicio-card-vacio">No hay rutas para este día.</div>';
  return (
    '<div class="inicio-card inicio-card-' + tipo + '">' +
      '<div class="inicio-card-header' + (datos.diaEspecial ? ' con-especial' : '') + '">' +
        '<h2>' + escapeHtml(titulo) + '</h2>' +
        contadores +
        (datos.diaEspecial
          ? '<span class="inicio-especial" title="Conteo especial: este día no usa la plantilla normal">' +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>' +
              '<b>ESPECIAL</b></span>'
          : '') +
        (subtitulo ? '<span class="inicio-card-fecha" title="' + escapeAttr(subtitulo) + '">' + escapeHtml(fechaCortaInicio_(datos.fecha)).replace(/(\/\d{4})$/, '<span class="inicio-fecha-anio">$1</span>') + '</span>' : '') +
        htmlBotonNavesInicio_() +
      '</div>' +
      cuerpo +
    '</div>'
  );
}

// Inicio en 3 columnas, una por nave (GAITE | PTA | CARTAMA). La nave sale
// de la ubicación de carga entre paréntesis del nombre (p. ej. "NIEVES
// (GAITE 8:00)" -> GAITE). Las de AMBAS NAVES (y cualquier otra ubicación)
// van debajo, a todo el ancho.
const INICIO_NAVES_ = [
  { clave: 'GAITE', etiqueta: 'GAITE' },
  { clave: 'PTA', etiqueta: 'PTA' },
  { clave: 'CARTAMA', etiqueta: 'CARTAMA' }
];
function naveDeRutaInicio_(ruta) {
  const ub = (partesSeccion_(ruta).ubicacion || '').toUpperCase().trim();
  if (ub.indexOf('AMBAS') === 0) return 'AMBAS';
  if (ub.indexOf('GAITE') === 0) return 'GAITE';
  if (ub.indexOf('PTA') === 0) return 'PTA';
  if (ub.indexOf('CART') === 0) return 'CARTAMA';
  return 'OTRAS';
}
function htmlTotalNaveInicio_(n) {
  return '<span class="inicio-nave-total"><b>' + n + '</b> ' + (n === 1 ? 'ruta' : 'rutas') + '</span>';
}
function htmlCabColumnasInicio_() {
  return '<div class="inicio-nf-linea inicio-nf-cab"><div>Ruta / hora</div><div>60</div><div>PTA</div><div>CART.</div><div>Estado</div></div>';
}
function htmlRutasPorNaveInicio_(rutas, fecha) {
  const g = {};
  rutas.forEach(function (r) { const n = naveDeRutaInicio_(r); (g[n] = g[n] || []).push(r); });
  const visibles = INICIO_NAVES_.filter(function (n) { return naveVisibleInicio_(n.clave); });
  const cols = visibles.map(function (n) {
    const lista = g[n.clave] || [];
    return (
      '<div class="inicio-nave-col inicio-nave-' + n.clave.toLowerCase() + '">' +
        '<div class="inicio-nave-titulo"><span class="inicio-nave-nombre">' + n.etiqueta + '</span>' + htmlTotalNaveInicio_(lista.length) + '</div>' +
        htmlCabColumnasInicio_() +
        // Lista con su propio scroll: si una nave tiene muchas rutas, se
        // hace scroll dentro de su columna sin mover las otras.
        '<div class="inicio-nave-lista">' +
          (lista.length
            ? lista.map(function (r) { return htmlFilaNaveInicio_(r, fecha); }).join('')
            : '<div class="inicio-nave-vacia">Sin rutas</div>') +
        '</div>' +
      '</div>'
    );
  }).join('');
  const resto = naveVisibleInicio_('AMBAS') ? (g.AMBAS || []).concat(g.OTRAS || []) : [];
  const ambas = resto.length
    ? '<div class="inicio-nave-col inicio-nave-ambas inicio-nave-ancha">' +
        '<div class="inicio-nave-titulo"><span class="inicio-nave-nombre">AMBAS NAVES</span>' + htmlTotalNaveInicio_(resto.length) + '</div>' +
        '<div class="inicio-nave-ancha-filas inicio-nave-ancha-cab">' +
          htmlCabColumnasInicio_() + htmlCabColumnasInicio_() + htmlCabColumnasInicio_() +
        '</div>' +
        '<div class="inicio-nave-ancha-filas inicio-nave-lista">' +
          resto.map(function (r) { return htmlFilaNaveInicio_(r, fecha); }).join('') +
        '</div>' +
      '</div>'
    : '';
  return '<div class="inicio-tabla-conteo inicio-tabla-naves' + (visibles.length ? '' : ' solo-ambas') + '">' +
    (visibles.length ? '<div class="inicio-naves3" style="--naves-cols:' + visibles.length + '">' + cols + '</div>' : '') +
    ambas + '</div>';
}
/** "2026-12-10" -> "Jueves, 10/12/2026" (corta, para que quepa el botón
 *  de naves en la línea del título; la larga sale al pasar el ratón). */
function fechaCortaInicio_(fecha) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha || '');
  if (!m) return fecha || '';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const dia = DIAS_SEMANA_ES[d.getDay()];
  return dia.charAt(0).toUpperCase() + dia.slice(1) + ', ' + m[3] + '/' + m[2] + '/' + m[1];
}

/* ---------------- NAVES QUE VE CADA USUARIO EN INICIO ----------------
 * Cada usuario elige con el botón «Naves» qué naves ve en Inicio. Se
 * guarda en su usuario (Supabase: usuarios.inicio_naves), así le sale
 * igual en cualquier PC o móvil. null = todas (lo de siempre). Si el
 * servidor todavía no tiene la función, se ven todas y ya está. */
const INICIO_NAVES_TODAS_ = ['GAITE', 'PTA', 'CARTAMA', 'AMBAS'];
const INICIO_NAVES_ETIQUETA_ = { GAITE: 'GAITE', PTA: 'PTA', CARTAMA: 'CARTAMA', AMBAS: 'AMBAS NAVES' };
let INICIO_NAVES_VISIBLES_ = null;   // null = todas
let INICIO_NAVES_DE_USUARIO_ = null; // usuario al que pertenece lo cargado
let INICIO_CONFIGURADO_ = true;      // false = primera vez: sale la bienvenida
function cargarNavesInicio_() {
  if (INICIO_NAVES_DE_USUARIO_ === SESSION_USUARIO) return Promise.resolve();
  return llamarApi_('getNavesInicio', [])
    .then(function (r) {
      const n = r && Array.isArray(r.naves) ? r.naves.filter(function (x) { return INICIO_NAVES_TODAS_.indexOf(x) !== -1; }) : null;
      INICIO_NAVES_VISIBLES_ = n && n.length ? n : null;
      INICIO_CONFIGURADO_ = !(r && r.configurado === false);
      INICIO_NAVES_DE_USUARIO_ = SESSION_USUARIO;
    })
    // Si falla (o el servidor aún no tiene la función): todas las naves y
    // sin bienvenida, como siempre.
    .catch(function () { INICIO_NAVES_VISIBLES_ = null; INICIO_CONFIGURADO_ = true; });
}
function naveVisibleInicio_(clave) {
  if (!INICIO_NAVES_VISIBLES_) return true;
  if (clave === 'OTRAS') clave = 'AMBAS';
  return INICIO_NAVES_VISIBLES_.indexOf(clave) !== -1;
}
function htmlBotonNavesInicio_() {
  const n = INICIO_NAVES_VISIBLES_ ? INICIO_NAVES_VISIBLES_.length : INICIO_NAVES_TODAS_.length;
  const personalizada = !!INICIO_NAVES_VISIBLES_;
  return '<button type="button" class="inicio-btn-naves' + (personalizada ? ' personalizada' : '') + '" data-config-naves title="Elegir qué naves ver en Inicio" aria-label="Elegir naves">' +
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">' +
      '<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>' +
      '<circle cx="9" cy="6" r="2.2" fill="currentColor"/><circle cx="15" cy="12" r="2.2" fill="currentColor"/><circle cx="7" cy="18" r="2.2" fill="currentColor"/></svg>' +
    (personalizada ? '<b>' + n + '/4</b>' : '') +
  '</button>';
}
function cerrarSelectorNavesInicio_() {
  const p = document.getElementById('inicio-selector-naves');
  if (p) p.remove();
  document.removeEventListener('mousedown', cerrarSelectorNavesFuera_, true);
}
function cerrarSelectorNavesFuera_(ev) {
  const p = document.getElementById('inicio-selector-naves');
  if (p && !p.contains(ev.target) && !ev.target.closest('[data-config-naves]')) cerrarSelectorNavesInicio_();
}
function abrirSelectorNavesInicio_(btn) {
  if (document.getElementById('inicio-selector-naves')) { cerrarSelectorNavesInicio_(); return; }
  const marcadas = INICIO_NAVES_VISIBLES_ || INICIO_NAVES_TODAS_.slice();
  const p = document.createElement('div');
  p.id = 'inicio-selector-naves';
  p.className = 'inicio-selector-naves';
  p.innerHTML =
    '<div class="isn-titulo">Naves que quieres ver</div>' +
    INICIO_NAVES_TODAS_.map(function (c) {
      return '<label class="isn-op isn-' + c.toLowerCase() + '"><input type="checkbox" value="' + c + '"' + (marcadas.indexOf(c) !== -1 ? ' checked' : '') + '>' +
        '<span class="isn-punto"></span>' + INICIO_NAVES_ETIQUETA_[c] + '</label>';
    }).join('') +
    '<div class="isn-pie">Se guarda en tu usuario</div>';
  document.body.appendChild(p);
  const r = btn.getBoundingClientRect();
  p.style.top = (r.bottom + window.scrollY + 6) + 'px';
  p.style.left = Math.max(8, Math.min(r.right - p.offsetWidth, window.innerWidth - p.offsetWidth - 8)) + 'px';
  p.querySelectorAll('input').forEach(function (inp) {
    inp.onchange = function () {
      const sel = Array.prototype.filter.call(p.querySelectorAll('input'), function (i) { return i.checked; }).map(function (i) { return i.value; });
      if (!sel.length) { inp.checked = true; mostrarToast('Tienes que dejar al menos una nave marcada', true); return; }
      const anterior = INICIO_NAVES_VISIBLES_;
      INICIO_NAVES_VISIBLES_ = sel.length === INICIO_NAVES_TODAS_.length ? null : sel;
      const cont = document.getElementById('inicio-cols2');
      if (cont && INICIO_ULTIMO_RESUMEN_) pintarTarjetasInicio_(cont, INICIO_ULTIMO_RESUMEN_);
      llamarApi_('guardarNavesInicio', [sel]).catch(function (err) {
        INICIO_NAVES_VISIBLES_ = anterior;
        if (cont && INICIO_ULTIMO_RESUMEN_) pintarTarjetasInicio_(cont, INICIO_ULTIMO_RESUMEN_);
        cerrarSelectorNavesInicio_();
        mostrarErrorServidor(err);
      });
    };
  });
  setTimeout(function () { document.addEventListener('mousedown', cerrarSelectorNavesFuera_, true); }, 0);
}

/* ---------------- BIENVENIDA (PRIMERA VEZ EN INICIO) ----------------
 * La primera vez que un usuario entra en Inicio, en vez de las tarjetas
 * sale una bienvenida: «Usar la pantalla por defecto» (todas las naves) o
 * «Personalizar» (elegir qué naves ver). Al elegir se guarda en su usuario
 * y ya no vuelve a salir; luego se puede cambiar con el botón de naves. */
function nombreBonitoInicio_() {
  const n = String(SESSION_NOMBRE || '').trim().toLowerCase();
  return n ? n.replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }) : '';
}
const INICIO_SVG_PANEL_ =
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/>' +
  '<rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>';
function pintarBienvenidaInicio_(cont, paso) {
  const nombre = nombreBonitoInicio_();
  let html;
  if (paso !== 'personalizar') {
    html =
      '<div class="inicio-bienvenida-icono">' + INICIO_SVG_PANEL_ + '</div>' +
      '<h2>¡Bienvenido' + (nombre ? ', ' + escapeHtml(nombre) : '') + '!</h2>' +
      '<p>Esta es tu pantalla de Inicio: el estado del conteo de hoy y de mañana, con las rutas separadas por nave.<br>' +
      '¿Quieres verla tal cual o prefieres elegir qué naves ver?</p>' +
      '<div class="inicio-bienvenida-botones">' +
        '<button type="button" class="ib-btn ib-btn-primario" data-ib="defecto">' +
          '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' +
          'Usar la pantalla por defecto</button>' +
        '<button type="button" class="ib-btn" data-ib="personalizar">' +
          '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>' +
          'Personalizar</button>' +
      '</div>';
  } else {
    const marcadas = INICIO_NAVES_VISIBLES_ || INICIO_NAVES_TODAS_;
    html =
      '<div class="inicio-bienvenida-icono">' + INICIO_SVG_PANEL_ + '</div>' +
      '<h2>¿Qué naves quieres ver?</h2>' +
      '<p>Marca las naves que te interesan. Podrás cambiarlo cuando quieras con el botón de naves de cada tarjeta.</p>' +
      '<div class="ib-naves">' +
        INICIO_NAVES_TODAS_.map(function (c) {
          return '<label class="ib-nave isn-' + c.toLowerCase() + '"><input type="checkbox" value="' + c + '"' + (marcadas.indexOf(c) !== -1 ? ' checked' : '') + '>' +
            '<span class="isn-punto"></span>' + INICIO_NAVES_ETIQUETA_[c] + '</label>';
        }).join('') +
      '</div>' +
      '<div class="inicio-bienvenida-botones">' +
        '<button type="button" class="ib-btn" data-ib="volver">Volver</button>' +
        '<button type="button" class="ib-btn ib-btn-primario" data-ib="guardar">' +
          '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' +
          'Guardar y empezar</button>' +
      '</div>';
  }
  cont.innerHTML = '<div class="inicio-bienvenida">' + html + '</div>';
  const guardar = function (sel, btn) {
    btn.disabled = true;
    llamarApi_('guardarNavesInicio', [sel])
      .then(function () {
        INICIO_NAVES_VISIBLES_ = sel.length === INICIO_NAVES_TODAS_.length ? null : sel;
        INICIO_CONFIGURADO_ = true;
        if (document.getElementById('inicio-cols2') === cont) pintarTarjetasInicio_(cont, INICIO_ULTIMO_RESUMEN_);
      })
      .catch(function (err) { btn.disabled = false; mostrarErrorServidor(err); });
  };
  cont.querySelectorAll('[data-ib]').forEach(function (btn) {
    btn.onclick = function () {
      const accion = btn.getAttribute('data-ib');
      if (accion === 'personalizar') return pintarBienvenidaInicio_(cont, 'personalizar');
      if (accion === 'volver') return pintarBienvenidaInicio_(cont);
      if (accion === 'defecto') return guardar(INICIO_NAVES_TODAS_.slice(), btn);
      const sel = Array.prototype.filter.call(cont.querySelectorAll('.ib-naves input'), function (i) { return i.checked; }).map(function (i) { return i.value; });
      if (!sel.length) { mostrarToast('Tienes que dejar al menos una nave marcada', true); return; }
      guardar(sel, btn);
    };
  });
}

/** Fila compacta para las columnas de nave: el nombre (con la hora debajo,
 *  sin repetir la nave), los 3 checks y la pastilla de estado corta. */
function htmlFilaNaveInicio_(ruta, fecha) {
  const estado = ruta.estado || 'pendiente';
  const partes = partesSeccion_(ruta);
  const hora = (partes.ubicacion || '').replace(/^\s*(AMBAS NAVES|GAITE|PTA|CARTAMA|CART\.?)\s*-?\s*/i, '').trim();
  const corto = escapeHtml(INICIO_ESTADO_CORTO_[estado] || estado);
  const pill = INICIO_ESTADOS_CON_CARGA_[estado]
    ? '<button type="button" class="inicio-pill inicio-pill-btn inicio-pill-' + estado + '" data-abrir-carga data-fecha="' + escapeAttr(fecha || '') + '" data-ruta="' + escapeAttr(ruta.nombre || '') + '" title="' + escapeAttr(INICIO_ESTADO_TXT_[estado] || estado) + '">' + corto + '</button>'
    : '<span class="inicio-pill inicio-pill-' + estado + '" title="' + escapeAttr(INICIO_ESTADO_TXT_[estado] || estado) + '">' + corto + '</span>';
  return (
    '<div class="inicio-nf">' +
      '<button type="button" class="inicio-nf-nombre" data-ir-agrupacion data-fecha="' + escapeAttr(fecha || '') + '" data-ruta="' + escapeAttr(ruta.nombre || '') + '" title="' + escapeAttr(ruta.nombre || '') + '">' +
        escapeHtml(partes.titulo) +
      '</button>' +
      '<div class="inicio-nf-linea">' +
        '<span class="inicio-nf-hora' + (partes.siempre ? ' cambiada" title="' + escapeAttr('Solo este día. Normalmente: ' + partes.siempre) : '') + '">' + escapeHtml(hora) + '</span>' +
        INICIO_CAMPOS_.map(function (c) { return '<div class="inicio-tc-col">' + htmlCheckCircleInicio_(ruta[c.clave]) + '</div>'; }).join('') +
        '<div class="inicio-nf-estado">' + pill + '</div>' +
      '</div>' +
    '</div>'
  );
}

// Icono de ubicación (mismo pin que .badge-ubicacion en las secciones de
// Conteos Diarios, ver js/conteos-panel.js) para el badge de
// ubicación/hora de carga entre paréntesis en el nombre de la ruta.
const INICIO_SVG_UBICACION_ =
  '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';

function htmlFilaRutaInicio_(ruta, fecha) {
  const estado = ruta.estado || 'pendiente';
  // El nombre de la ruta trae la ubicación/hora de carga entre
  // paréntesis (p.ej. "NIEVES (GAITE 8:00)"); parsearNombreAgrupacion
  // (js/conteos-panel.js) es el mismo parser que ya usa Conteos Diarios.
  const partes = parsearNombreAgrupacion(ruta.nombre || '');
  const badgeUbicacion = partes.ubicacion
    ? '<span class="inicio-badge-ubicacion">' + INICIO_SVG_UBICACION_ + escapeHtml(partes.ubicacion) + '</span>'
    : '';
  // El nombre es clicable: lleva directamente a esa agrupación en Conteos
  // Diarios (ver irAAgrupacionDesdeInicio_ e "IR A AGRUPACIÓN..." en
  // renderVistaInicio, que engancha el onclick tras pintar la tarjeta).
  return (
    '<div class="inicio-tc-fila">' +
      '<button type="button" class="inicio-tc-nombre-col inicio-tc-nombre-col-link" data-ir-agrupacion data-fecha="' + escapeAttr(fecha || '') + '" data-ruta="' + escapeAttr(ruta.nombre || '') + '" title="Ir a esta agrupación en Conteos Diarios">' +
        '<span class="inicio-tc-nombre-txt">' + escapeHtml(partes.titulo) + '</span>' +
        badgeUbicacion +
      '</button>' +
      INICIO_CAMPOS_.map(function (c) {
        return '<div class="inicio-tc-col">' + htmlCheckCircleInicio_(ruta[c.clave]) + '</div>';
      }).join('') +
      '<div class="inicio-tc-pill-col">' + htmlPastillaEstadoInicio_(estado, ruta, fecha) + '</div>' +
    '</div>'
  );
}

// Estados cuya pastilla abre la carga del camión sin salir de Inicio.
const INICIO_ESTADOS_CON_CARGA_ = { ajustada: true, sin_ajustar: true };
function htmlPastillaEstadoInicio_(estado, ruta, fecha) {
  const texto = escapeHtml(INICIO_ESTADO_TXT_[estado] || estado);
  if (!INICIO_ESTADOS_CON_CARGA_[estado]) {
    return '<span class="inicio-pill inicio-pill-' + estado + '">' + texto + '</span>';
  }
  return '<button type="button" class="inicio-pill inicio-pill-btn inicio-pill-' + estado + '" data-abrir-carga' +
    ' data-fecha="' + escapeAttr(fecha || '') + '" data-ruta="' + escapeAttr(ruta.nombre || '') + '"' +
    ' title="' + (estado === 'ajustada' ? 'Ver la carga ajustada' : 'Ver o ajustar la carga') + '">' + texto + '</button>';
}

/** estado: 'vacio' (gris, nada rellenado) | 'parcial' (naranja, alguna
 *  casilla rellenada) | 'completo' (verde, todas rellenadas -- con
 *  check). */
// Con get_resumen_inicio_v2: 'completo' = esa nave ha VERIFICADO su
// columna (o ya se envió el Definitivo); 'parcial' = hay datos pero sin
// verificar; 'vacio' = sin datos.
// 'modificado' = se cambió después de verificar y falta volver a verificar
// (naranja con "!").
const INICIO_CHECK_TITULO_ = { completo: 'Verificado por la nave', parcial: 'Con datos, sin verificar', vacio: 'Sin datos', modificado: 'Cambiado después de verificar: hay que volver a verificar' };
function htmlCheckCircleInicio_(estado) {
  estado = estado || 'vacio';
  return (
    '<span class="inicio-check-circle inicio-check-circle-' + estado + '" title="' + (INICIO_CHECK_TITULO_[estado] || '') + '">' +
      (estado === 'completo'
        ? '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
        : (estado === 'modificado' ? '!' : '')) +
    '</span>'
  );
}

/** CONFIGURACIÓN: ya no tiene submenú lateral dentro de la página (la
 *  elección de sección se hace desde el desplegable de la cabecera); aquí
 *  solo se renderiza el contenido de la sección activa, a todo el ancho. */
function renderVistaConfiguracion() {
  const main = document.getElementById('main');
  main.innerHTML = '<div class="config-contenido" id="config-contenido"></div>';
  renderSeccionConfigActiva();
}

function renderSeccionConfigActiva() {
  if (ESTADO_CONFIG.seccionActiva === 'emails') renderConfigEmails();
  else if (ESTADO_CONFIG.seccionActiva === 'plantilla') renderConfigPlantilla();
  else if (ESTADO_CONFIG.seccionActiva === 'config-hora-aviso-tiendas') renderConfigHoraAvisoTiendas();
  else if (ESTADO_CONFIG.seccionActiva === 'tiendas') renderConfigTiendas();
}

/** ADMINISTRACIÓN: mismo patrón que renderVistaConfiguracion, pero con su
 *  propio contenedor ("admin-contenido") para no compartir estado con
 *  Configuración por accidente. */
/** ALMACÉN: mismo patrón que Configuración/Administración, con su propio
 *  contenedor ("almacen-contenido"). */
function renderVistaAlmacen() {
  const main = document.getElementById('main');
  main.innerHTML = '<div class="config-contenido" id="almacen-contenido"></div>';
  if (ESTADO_ALMACEN.seccionActiva === 'hoja-notas') renderAlmacenHojaNotas();
}

function renderVistaAdministracion() {
  const main = document.getElementById('main');
  main.innerHTML = '<div class="config-contenido" id="admin-contenido"></div>';
  renderSeccionAdminActiva();
}

function renderSeccionAdminActiva() {
  if (ESTADO_ADMIN.seccionActiva === 'festivos') renderAdminFestivos();
  else if (ESTADO_ADMIN.seccionActiva === 'palets-forzados') renderAdminPaletsForzados();
  else if (ESTADO_ADMIN.seccionActiva === 'usuarios') renderAdminUsuarios();
  else if (ESTADO_ADMIN.seccionActiva === 'servidores') renderAdminServidores();
  else if (ESTADO_ADMIN.seccionActiva === 'cola-emails') renderAdminColaEmails();
  else if (ESTADO_ADMIN.seccionActiva === 'simulacion-aviso-tiendas') renderSimulacionAvisoTiendas();
  else if (ESTADO_ADMIN.seccionActiva === 'registro-actividad') renderAdminRegistroActividad();
}
