/* SALIDAS · js/palets-forzados.js — Administración: Palets forzados */

/* ---------------- ADMINISTRACIÓN: "Palets forzados" ----------------
 * Pantalla de solo lectura sobre la hoja Palets_Forzados: cada vez que
 * alguien confirma dar palets en una casilla que traía "NO" (ver
 * escribirCeldaConteo_ / registrarPaletForzado_ en el backend), queda un
 * registro ahí. Hasta ahora solo se podía consultar abriendo la Google
 * Sheet a mano; esta pantalla lo trae a la app con filtro por fechas y
 * búsqueda de tienda.
 *
 * Requiere la función de backend getPaletsForzadosAdmin(fechaIni, fechaFin)
 * (SOLO ADMIN) -- ver nota al final de este bloque para añadirla a
 * Codigo.gs si todavía no existe.
 */
let ADMIN_PALETS_ESTADO = { fechaIni: null, fechaFin: null, filtroTexto: '', datos: null };

/** 'yyyy-MM-dd' de hace "dias" días, calculado en el propio navegador. */
function fechaHaceDiasJs_(dias) {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function renderAdminPaletsForzados() {
  const cont = document.getElementById('admin-contenido');
  if (!cont) return;

  // Por defecto, últimos 30 días: es la ventana más útil para revisar
  // incidencias recientes sin cargar todo el histórico de golpe.
  if (!ADMIN_PALETS_ESTADO.fechaIni) ADMIN_PALETS_ESTADO.fechaIni = fechaHaceDiasJs_(30);
  if (!ADMIN_PALETS_ESTADO.fechaFin) ADMIN_PALETS_ESTADO.fechaFin = hoyStr();
  ADMIN_PALETS_ESTADO.filtroTexto = '';

  // Mismo estilo que las listas de Gestor Flota (js/listas.js).
  cont.innerHTML =
    '<div class="lst-pagina">' +
      '<div class="lst-filtros">' +
        '<label>Desde<input type="date" id="admin-palets-desde" value="' + ADMIN_PALETS_ESTADO.fechaIni + '"></label>' +
        '<label>Hasta<input type="date" id="admin-palets-hasta" value="' + ADMIN_PALETS_ESTADO.fechaFin + '"></label>' +
        lstBotonesFiltroHtml('btn-admin-palets-buscar', 'btn-admin-palets-limpiar') +
      '</div>' +
      '<div class="lst-caja">' +
        lstBarraHtml({
          titulo: 'Palets forzados',
          botones: [{ id: 'btn-admin-palets-refrescar', txt: 'Refrescar', title: 'Volver a pedir los datos con las fechas actuales' }],
          buscador: { id: 'admin-palets-buscar', placeholder: 'Buscar tienda…' },
          totalId: 'admin-palets-total'
        }) +
        '<div class="lst-nota">Cada vez que se han dado palets en una casilla que traía «NO» (avisos confirmados a mano en el conteo del día). Solo lectura.</div>' +
        '<div class="lst-tabla" id="admin-palets-resultado"></div>' +
      '</div>' +
    '</div>';

  document.getElementById('btn-admin-palets-refrescar').onclick = function () { cargarPaletsForzadosAdmin_(true); };
  document.getElementById('btn-admin-palets-buscar').onclick = function () { cargarPaletsForzadosAdmin_(); };
  document.getElementById('btn-admin-palets-limpiar').onclick = function () {
    ADMIN_PALETS_ESTADO.fechaIni = fechaHaceDiasJs_(30);
    ADMIN_PALETS_ESTADO.fechaFin = hoyStr();
    ADMIN_PALETS_ESTADO.datos = null;
    ADMIN_PALETS_ESTADO.filtroTexto = '';
    document.getElementById('admin-palets-desde').value = ADMIN_PALETS_ESTADO.fechaIni;
    document.getElementById('admin-palets-hasta').value = ADMIN_PALETS_ESTADO.fechaFin;
    document.getElementById('admin-palets-buscar').value = '';
    mostrarPromptBusquedaPalets_();
  };

  document.getElementById('admin-palets-desde').addEventListener('change', function (e) {
    if (!e.target.value) return;
    ADMIN_PALETS_ESTADO.fechaIni = e.target.value;
  });
  document.getElementById('admin-palets-hasta').addEventListener('change', function (e) {
    if (!e.target.value) return;
    ADMIN_PALETS_ESTADO.fechaFin = e.target.value;
  });

  let temporizadorBusquedaPalets = null;
  document.getElementById('admin-palets-buscar').addEventListener('input', function (e) {
    clearTimeout(temporizadorBusquedaPalets);
    const valor = e.target.value;
    temporizadorBusquedaPalets = setTimeout(function () {
      ADMIN_PALETS_ESTADO.filtroTexto = valor.trim().toLowerCase();
      pintarTablaPaletsForzados_();
    }, 200);
  });

  // Ya no se busca sola al entrar: si ya había resultados de una búsqueda
  // anterior en esta misma sesión se muestran tal cual (sin volver a pedirlos
  // al servidor); si no, se espera a que el usuario pulse "Buscar".
  if (ADMIN_PALETS_ESTADO.datos) {
    pintarTablaPaletsForzados_();
  } else {
    mostrarPromptBusquedaPalets_();
  }
}

function mostrarPromptBusquedaPalets_() {
  const cont = document.getElementById('admin-palets-resultado');
  if (!cont) return;
  cont.innerHTML = '<table>' + CABECERA_PALETS_FORZADOS_ + '<tbody>' +
    lstFilaVaciaHtml(7, 'Elige las fechas y pulsa «Buscar».') + '</tbody></table>';
  const totalEl = document.getElementById('admin-palets-total');
  if (totalEl) totalEl.innerHTML = '';
  lstAjustarAltura('admin-palets-resultado');
}

function cargarPaletsForzadosAdmin_(esRefrescoManual) {
  if (ESTADO.vista !== 'administracion' || ESTADO_ADMIN.seccionActiva !== 'palets-forzados') return;
  const resultadoEl = document.getElementById('admin-palets-resultado');
  const btnRefrescar = document.getElementById('btn-admin-palets-refrescar');
  if (esRefrescoManual && btnRefrescar) { btnRefrescar.classList.add('girando'); btnRefrescar.disabled = true; }
  if (!esRefrescoManual && resultadoEl) resultadoEl.innerHTML = '<div class="loader"><span class="spinner-navy"></span><div>Cargando…</div></div>';

  llamarApi_('getPaletsForzadosAdmin', [ADMIN_PALETS_ESTADO.fechaIni, ADMIN_PALETS_ESTADO.fechaFin])
    .then(function (datos) {
      if (ESTADO.vista !== 'administracion' || ESTADO_ADMIN.seccionActiva !== 'palets-forzados') return;
      if (btnRefrescar) { btnRefrescar.classList.remove('girando'); btnRefrescar.disabled = false; }
      ADMIN_PALETS_ESTADO.datos = datos || [];
      pintarTablaPaletsForzados_();
    })
    .catch(function (err) {
      if (btnRefrescar) { btnRefrescar.classList.remove('girando'); btnRefrescar.disabled = false; }
      mostrarErrorServidor(err);
      if (resultadoEl) resultadoEl.innerHTML = '<div class="emails-config-vacio">No se ha podido cargar el registro.</div>';
    });
}

const CABECERA_PALETS_FORZADOS_ = '<thead><tr><th>Fecha</th><th>Día</th><th>Tienda</th><th>Columna</th><th class="lst-num">Palets</th><th>Usuario</th><th>Registrado</th></tr></thead>';

function pintarTablaPaletsForzados_() {
  const cont = document.getElementById('admin-palets-resultado');
  if (!cont) return;
  const datos = ADMIN_PALETS_ESTADO.datos || [];

  const filtro = ADMIN_PALETS_ESTADO.filtroTexto;
  const items = datos.filter(function (it) { return !filtro || it.tienda.toLowerCase().indexOf(filtro) !== -1; });
  const totalEl = document.getElementById('admin-palets-total');
  if (totalEl) totalEl.innerHTML = lstTotalHtml(items.length, 'registro', 'registros');

  if (!items.length) {
    cont.innerHTML = '<table>' + CABECERA_PALETS_FORZADOS_ + '<tbody>' +
      lstFilaVaciaHtml(7, datos.length ? 'Ninguna coincide con la búsqueda.' : 'No hay palets forzados registrados en ese rango de fechas.') + '</tbody></table>';
    lstAjustarAltura('admin-palets-resultado');
    return;
  }

  // Solo lectura: sin menú en las filas.
  cont.innerHTML =
    '<table>' + CABECERA_PALETS_FORZADOS_ +
      '<tbody>' + items.map(function (it) {
        return '<tr>' +
          '<td>' + escapeHtml(formatearFechaCorta_(it.fecha)) + '</td>' +
          '<td>' + escapeHtml(it.dia) + '</td>' +
          '<td class="lst-nom lst-fuerte" title="' + escapeAttr(it.tienda) + '">' + escapeHtml(it.tienda) + '</td>' +
          '<td>' + escapeHtml(it.columna) + '</td>' +
          '<td class="lst-num lst-fuerte">' + escapeHtml(String(it.palets)) + '</td>' +
          '<td>' + escapeHtml(it.usuario || '—') + '</td>' +
          '<td>' + escapeHtml(it.fechaHora) + '</td>' +
        '</tr>';
      }).join('') +
      '</tbody>' +
    '</table>';
  lstAjustarAltura('admin-palets-resultado');
}
