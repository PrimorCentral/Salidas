/* SALIDAS · js/cola-avisos.js — Administración: Cola de avisos a tiendas */

/* ---------------- ADMINISTRACIÓN: "Cola de avisos a tiendas" ----------------
 * Los avisos de palets a tiendas (barrido del día, ver "Aviso a tiendas"
 * en Configuración) ya NO se envían al momento: enviar_avisos_tiendas()
 * los deja encolados en la tabla cola_emails_tiendas y un job de
 * pg_cron (procesar_cola_emails_tiendas, cada minuto) los va mandando de
 * verdad a un ritmo máximo de 30/min, para no saturar el SMTP.
 * Esta página es solo de consulta/control de esa cola: contadores por
 * estado, filtro por fecha y reintento manual de los que hayan quedado
 * en error (tras 5 intentos automáticos fallidos).
 */
let ADMIN_COLA_EMAILS_ESTADO = { datos: null, fecha: hoyStr(), refrescoAuto: null, filtroEstado: 'encola', buscado: false };

function renderAdminColaEmails() {
  const cont = document.getElementById('admin-contenido');
  if (!cont) return;

  ADMIN_COLA_EMAILS_ESTADO.filtroEstado = 'encola';

  // Mismo estilo que las listas de Gestor Flota (js/listas.js).
  cont.innerHTML =
    '<div class="lst-pagina">' +
      '<div class="lst-filtros">' +
        '<label>Fecha (vacío = todas)<input type="date" id="cola-emails-fecha" value="' + escapeAttr(ADMIN_COLA_EMAILS_ESTADO.fecha) + '"></label>' +
        lstBotonesFiltroHtml('btn-cola-emails-buscar', 'btn-cola-emails-limpiar') +
      '</div>' +
      '<div class="lst-caja">' +
        lstBarraHtml({
          titulo: 'Cola de avisos a tiendas',
          cuentasId: 'cola-emails-cuentas',
          botones: [
            { id: 'btn-cola-emails-reintentar-todos', txt: 'Reintentar todos los errores' },
            { id: 'btn-cola-emails-refrescar', txt: 'Refrescar', title: 'Volver a consultar la cola ahora mismo' }
          ],
          totalId: 'cola-emails-total'
        }) +
        '<div class="lst-nota">Los avisos se envían solos, como mucho 30 por minuto, para no saturar el correo. La lista se refresca sola cada 10 segundos.</div>' +
        '<div class="lst-tabla" id="cola-emails-resultado"><div class="loader"><span class="spinner-navy"></span><div>Cargando…</div></div></div>' +
      '</div>' +
    '</div>';

  const st = ADMIN_COLA_EMAILS_ESTADO;
  // Como en Gestor Flota: no se busca sola al entrar, hasta pulsar «Buscar».
  // Una vez buscada, se refresca sola cada 10 s mientras esté abierta.
  const buscarCola = function () {
    st.fecha = document.getElementById('cola-emails-fecha').value || '';
    st.buscado = true;
    st.datos = null;
    cargarColaEmailsAdmin_();
  };
  document.getElementById('btn-cola-emails-buscar').onclick = buscarCola;
  document.getElementById('btn-cola-emails-limpiar').onclick = function () {
    st.fecha = hoyStr(); st.buscado = false; st.datos = null; st.filtroEstado = 'encola';
    document.getElementById('cola-emails-fecha').value = st.fecha;
    pintarColaEmails_();
  };
  document.getElementById('btn-cola-emails-refrescar').onclick = function () { if (st.buscado) cargarColaEmailsAdmin_(true); else buscarCola(); };
  document.getElementById('btn-cola-emails-reintentar-todos').onclick = function () { reintentarTodosErroresColaEmails_(); };

  if (st.buscado) cargarColaEmailsAdmin_();
  else pintarColaEmails_();

  if (st.refrescoAuto) clearInterval(st.refrescoAuto);
  st.refrescoAuto = setInterval(function () {
    if (ESTADO.vista !== 'administracion' || ESTADO_ADMIN.seccionActiva !== 'cola-emails') {
      clearInterval(st.refrescoAuto);
      st.refrescoAuto = null;
      return;
    }
    if (!st.buscado) return; // hasta que no se busque, nada
    if (document.hidden) return; // ventana oculta: no gastar peticiones de balde
    if (typeof LST_MENU_ !== 'undefined' && LST_MENU_) return; // con el menú de una fila abierto, se espera
    cargarColaEmailsAdmin_();
  }, 10000);
}

function cargarColaEmailsAdmin_(esRefrescoManual) {
  if (ESTADO.vista !== 'administracion' || ESTADO_ADMIN.seccionActiva !== 'cola-emails') return;
  const resultadoEl = document.getElementById('cola-emails-resultado');
  const btnRefrescar = document.getElementById('btn-cola-emails-refrescar');
  if (esRefrescoManual && btnRefrescar) { btnRefrescar.classList.add('girando'); btnRefrescar.disabled = true; }
  if (!esRefrescoManual && !ADMIN_COLA_EMAILS_ESTADO.datos && resultadoEl) resultadoEl.innerHTML = '<div class="loader"><span class="spinner-navy"></span><div>Cargando…</div></div>';

  llamarApi_('getColaEmailsTiendas', [ADMIN_COLA_EMAILS_ESTADO.fecha || null])
    .then(function (datos) {
      if (ESTADO.vista !== 'administracion' || ESTADO_ADMIN.seccionActiva !== 'cola-emails') return;
      if (btnRefrescar) { btnRefrescar.classList.remove('girando'); btnRefrescar.disabled = false; }
      ADMIN_COLA_EMAILS_ESTADO.datos = datos;
      pintarColaEmails_();
    })
    .catch(function (err) {
      if (btnRefrescar) { btnRefrescar.classList.remove('girando'); btnRefrescar.disabled = false; }
      mostrarErrorServidor(err);
      if (resultadoEl) resultadoEl.innerHTML = '<div class="emails-config-vacio">No se ha podido cargar la cola de emails.</div>';
    });
}

/** Etiquetas (en plural, tal cual se ven en los badges) para cada estado,
 *  usadas tanto para pintar los chips como para el mensaje de "no hay
 *  nada" cuando el filtro activo no tiene filas. */
const COLA_EMAILS_ETIQUETAS_FILTRO_ = {
  pendiente: 'pendientes',
  enviando: 'enviándose',
  enviado: 'enviados',
  error: 'con error'
};
/** Igual que COLA_EMAILS_ETIQUETAS_FILTRO_ pero en singular, para el
 *  mensaje "No hay ningún correo ___" cuando el filtro activo está vacío. */
const COLA_EMAILS_ETIQUETAS_FILTRO_SINGULAR_ = {
  pendiente: 'pendiente',
  enviando: 'enviándose',
  enviado: 'enviado',
  error: 'con error',
  encola: 'en cola'
};

function pintarColaEmails_() {
  const cont = document.getElementById('cola-emails-resultado');
  if (!cont) return;
  if (!ADMIN_COLA_EMAILS_ESTADO.buscado) {
    const c = document.getElementById('cola-emails-cuentas'); if (c) c.innerHTML = '';
    const t = document.getElementById('cola-emails-total'); if (t) t.innerHTML = '';
    cont.innerHTML = '<table><thead><tr><th class="lst-m"><span class="sr-only">Menú</span></th><th>Tienda</th><th>Email</th><th class="lst-num">Palets</th><th>Conteo</th><th>Fecha envío</th><th>Fecha llegada palets</th><th>Estado</th><th class="lst-num">Intentos</th></tr></thead><tbody>' +
      lstFilaVaciaHtml(9, 'Elige la fecha y pulsa «Buscar».') + '</tbody></table>';
    return;
  }
  const datos = ADMIN_COLA_EMAILS_ESTADO.datos;
  const resumen = (datos && datos.resumen) || { pendiente: 0, enviando: 0, enviado: 0, error: 0 };
  const todasLasFilas = (datos && datos.filas) || [];
  const filtroEfectivo = ADMIN_COLA_EMAILS_ESTADO.filtroEstado;

  const filas = !filtroEfectivo ? todasLasFilas
    : (filtroEfectivo === 'encola'
      ? todasLasFilas.filter(function (f) { return f.estado === 'pendiente' || f.estado === 'enviando'; })
      : todasLasFilas.filter(function (f) { return f.estado === filtroEfectivo; }));

  // Cuentas de la barra: al pulsarlas filtran (como antes los chips).
  const cuentasEl = document.getElementById('cola-emails-cuentas');
  if (cuentasEl) {
    const cuenta = function (estado, n, texto, tipo, activo) {
      return '<button type="button" class="lst-cuenta' + (activo ? ' activo' : '') + '" data-filtro-estado="' + estado + '">' +
        '<span class="lst-p ' + tipo + '">' + n + ' ' + texto + '</span></button>';
    };
    cuentasEl.innerHTML =
      cuenta('pendiente', resumen.pendiente, 'pendientes', 'aviso', filtroEfectivo === 'pendiente' || filtroEfectivo === 'encola') +
      cuenta('enviando', resumen.enviando, 'enviándose', 'info', filtroEfectivo === 'enviando' || filtroEfectivo === 'encola') +
      cuenta('enviado', resumen.enviado, 'enviados', 'ok', filtroEfectivo === 'enviado') +
      cuenta('error', resumen.error, 'con error', 'mal', filtroEfectivo === 'error');
    cuentasEl.querySelectorAll('[data-filtro-estado]').forEach(function (chip) {
      chip.onclick = function () {
        const estado = chip.getAttribute('data-filtro-estado');
        ADMIN_COLA_EMAILS_ESTADO.filtroEstado = (ADMIN_COLA_EMAILS_ESTADO.filtroEstado === estado) ? null : estado;
        pintarColaEmails_();
      };
    });
  }
  const totalEl = document.getElementById('cola-emails-total');
  if (totalEl) totalEl.innerHTML = lstTotalHtml(filas.length, 'correo', 'correos');

  const cab = '<thead><tr><th class="lst-m"><span class="sr-only">Menú</span></th><th>Tienda</th><th>Email</th><th class="lst-num">Palets</th><th>Conteo</th><th>Fecha envío</th><th>Fecha llegada palets</th><th>Estado</th><th class="lst-num">Intentos</th></tr></thead>';
  let html;
  if (!todasLasFilas.length) {
    html = '<table>' + cab + '<tbody>' + lstFilaVaciaHtml(9, 'No hay correos en la cola' + (ADMIN_COLA_EMAILS_ESTADO.fecha ? ' para esta fecha.' : ' todavía.')) + '</tbody></table>';
  } else if (!filas.length) {
    html = '<table>' + cab + '<tbody>' + lstFilaVaciaHtml(9, 'No hay ningún correo ' + COLA_EMAILS_ETIQUETAS_FILTRO_SINGULAR_[filtroEfectivo] + (ADMIN_COLA_EMAILS_ESTADO.fecha ? ' para esta fecha.' : '.')) + '</tbody></table>';
  } else {
    html = '<table class="cola-emails-tabla">' + cab + '<tbody>' + filas.map(pintarFilaColaEmail_).join('') + '</tbody></table>';
  }

  // Se conserva el scroll al refrescarse sola cada 10 s.
  const scroll = cont.scrollTop;
  cont.innerHTML = html;
  cont.scrollTop = scroll;
  lstAjustarAltura('cola-emails-resultado');

  cont.querySelectorAll('[data-cola-id]').forEach(function (btn) {
    btn.onclick = function () {
      const id = btn.getAttribute('data-cola-id');
      const f = todasLasFilas.find(function (x) { return String(x.id) === id; });
      if (!f) return;
      lstAbrirMenuFila(btn, [
        f.estado === 'error'
          ? { txt: 'Reintentar envío', icono: 'reintentar', hacer: function () { reintentarEmailCola_(id); } }
          : { txt: 'Solo se pueden reintentar los que tienen error', icono: 'reintentar', desactivado: true }
      ]);
    };
  });
}

function pintarFilaColaEmail_(f) {
  const etiquetas = { pendiente: 'Pendiente', enviando: 'Enviando…', enviado: 'Enviado', error: 'Error' };
  const tipos = { pendiente: 'aviso', enviando: 'info', enviado: 'ok', error: 'mal' };
  return (
    '<tr>' +
      '<td class="lst-m">' + lstBotonMenuHtml(' data-cola-id="' + escapeAttr(String(f.id)) + '"') + '</td>' +
      '<td class="lst-nom lst-fuerte" title="' + escapeAttr(f.tienda) + '">' + escapeHtml(f.tienda) + '</td>' +
      '<td class="lst-largo" title="' + escapeAttr(f.email) + '">' + escapeHtml(f.email) + '</td>' +
      '<td class="lst-num">' + escapeHtml(String(f.totalPalets)) + '</td>' +
      '<td>' + escapeHtml(fechaDDMMYYYY_(f.fecha)) + '</td>' +
      '<td>' + (f.enviadoEn ? escapeHtml(fechaHoraDDMMYYYY_(f.enviadoEn)) : '<span class="lst-gris">—</span>') + '</td>' +
      '<td>' + escapeHtml(fechaDDMMYYYY_(f.fechaEntrega)) + '</td>' +
      '<td' + (f.estado === 'error' && f.error ? ' title="' + escapeAttr(f.error) + '"' : '') + '>' + lstPuntoHtml(etiquetas[f.estado] || f.estado, tipos[f.estado]) +
        (f.estado === 'error' && f.error ? '<div class="lst-sub lst-mal" style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(f.error) + '</div>' : '') +
      '</td>' +
      '<td class="lst-num">' + escapeHtml(String(f.intentos)) + '</td>' +
    '</tr>'
  );
}

function reintentarEmailCola_(id) {
  llamarApi_('reintentarEmailCola', [Number(id)])
    .then(function () {
      mostrarToast('Correo puesto de nuevo en la cola, se enviará en el próximo minuto.');
      cargarColaEmailsAdmin_();
    })
    .catch(function (err) { mostrarErrorServidor(err); });
}

function reintentarTodosErroresColaEmails_() {
  llamarApi_('reintentarTodosErroresCola', [ADMIN_COLA_EMAILS_ESTADO.fecha || null])
    .then(function (n) {
      mostrarToast(n > 0 ? (n + ' correo(s) puesto(s) de nuevo en la cola.') : 'No había ningún correo en error.');
      cargarColaEmailsAdmin_();
    })
    .catch(function (err) { mostrarErrorServidor(err); });
}
