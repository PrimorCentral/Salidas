/* SALIDAS · js/tiendas.js — Configuración: tiendas y aviso a tiendas */

/* ---------------- CONFIGURACIÓN: "Configuración tiendas" y "Aviso a tiendas" ----------------
 * Dos páginas relacionadas pero separadas:
 * - "Configuración tiendas" (renderConfigTiendas): igual patrón que "Emails
 *   agencias" (Config_Agrupaciones), pero sobre Config_Tiendas: email de
 *   cada tienda para el aviso de "barrido de día" y días de la semana en
 *   que recibe entrega (L M X J V S D, usado para calcular la fecha
 *   prevista del aviso).
 * - "Configuración hora aviso tiendas" (renderConfigHoraAvisoTiendas, dentro
 *   de Configuración): solo para admin, la config de horas del barrido
 *   automático por día de la semana.
 * - "Simulación envío tiendas" (renderSimulacionAvisoTiendas, dentro de
 *   Administración): solo para admin, el panel para lanzar el barrido a
 *   mano: envía a cada tienda con palets asignados ese día un correo con el
 *   total y la fecha de entrega calculada (24H/48H/72H según el marcador
 *   "*"/"^" de su nombre — ver detectarPlazoTienda_ en el backend).
 * Requiere en Code.gs: getTiendasConfig, guardarEmailTienda,
 * eliminarTiendaConfig, sincronizarTiendas y enviarAvisosTiendas.
 */
let TIENDAS_CONFIG_ESTADO = { datos: [], filtroTexto: '', soloSinUso: false, soloNueva: false, soloSinEmail: false };
let BARRIDO_TIENDAS_ESTADO = { fecha: null, resultado: null, resultadoFecha: null, simulado: false };
// Días de la semana para la config del barrido automático, numerados en
// ISO (1=lunes ... 7=domingo, igual que extract(isodow from fecha) en
// Postgres) para que casen directo con dia_semana en config_aviso_tiendas_dias.
const DIAS_SEMANA_AVISO = [
  { num: 1, nombre: 'Lunes' },
  { num: 2, nombre: 'Martes' },
  { num: 3, nombre: 'Miércoles' },
  { num: 4, nombre: 'Jueves' },
  { num: 5, nombre: 'Viernes' },
  { num: 6, nombre: 'Sábado' },
  { num: 7, nombre: 'Domingo' }
];
// Horas entre las que se intenta el envío automático del aviso a
// tiendas, UNA config independiente por día de la semana (ver
// getConfigAvisoTiendas/guardarHoraAvisoTiendas en el backend).
// dias[n] = { hora, horaLimite } para el día ISO n (1=lunes..7=domingo).
//   hora        -> primer barrido (obligatoria para que el automático esté activo ese día)
//   horaLimite  -> último barrido de seguridad (opcional):
//                    - vacía: el automático dispara UNA sola vez ese día, en cuanto
//                      se alcanza "hora". Conteos que se pongan después ese día ya no
//                      se avisan solos, hay que usar los botones de abajo.
//                    - rellena: el automático se repite cada ~15 min mientras
//                      "hora" <= ahora <= "horaLimite", avisando a las tiendas
//                      que se van poniendo listas en esa ventana. Pasada
//                      "horaLimite" no se envía nada más automáticamente ese día.
let HORA_AVISO_TIENDAS_ESTADO = { dias: {}, cargando: false };
// NOTA: antes había aquí un intento de calcular "ya avisadas hoy" por
// diferencia (total de tiendas activas menos la suma de los bloques del
// resultado), asumiendo que toda tienda activa aparece siempre en algún
// bloque. Esa suposición era falsa (hay tiendas activas que ese día ni
// siquiera tienen ruta en el cuadrante -- se filtran por día de la semana
// en enviar_avisos_tiendas -- así que tampoco aparecen en ningún bloque
// sin haber sido avisadas) y daba un número incorrecto. Se sustituyó por
// get_avisos_enviados_tiendas(p_fecha, p_token), un RPC nuevo en Supabase
// que consulta directamente la tabla avisos_enviados_tiendas (la misma
// que usa enviar_avisos_tiendas para saber a quién saltarse), así que el
// dato es exacto.
function cargarAvisosEnviadosTiendas_(fecha) {
  return llamarApi_('getAvisosEnviadosTiendas', [fecha]).catch(function () {
    return null; // si falla, sencillamente no se muestra el dato extra
  });
}

function htmlConfigHoraAvisoTiendasCard_() {
  return (
    '<div class="vista-card" id="config-hora-aviso-tiendas-card" style="margin-bottom:16px;">' +
      '<div class="vista-card-header"><h2>Configuración hora aviso tiendas</h2></div>' +
      '<p>Configura, para cada día de la semana, a partir de qué hora se intenta el envío automático del aviso a tiendas (barrido del día) y, opcionalmente, hasta qué hora se sigue reintentando. La vista previa y el envío manual están en <b>Simulación envío tiendas</b>.</p>' +
      '<div class="barrido-dias-tabla-wrap" id="barrido-hora-automatica-fila">' +
        '<table class="barrido-dias-tabla">' +
          '<thead><tr><th>Día</th><th>Primer barrido a partir de</th><th>Último barrido de seguridad (opcional)</th><th></th><th></th></tr></thead>' +
          '<tbody>' +
            DIAS_SEMANA_AVISO.map(function (d) {
              const cfg = HORA_AVISO_TIENDAS_ESTADO.dias[d.num] || {};
              const esSabado = d.num === 6;
              const adelantaDomingo = !!cfg.offsetDias;
              return (
                '<tr data-dia="' + d.num + '">' +
                  '<td class="barrido-dia-nombre">' + d.nombre + '</td>' +
                  '<td><input type="time" id="barrido-hora-automatica-' + d.num + '" value="' + escapeAttr(cfg.hora || '') + '"></td>' +
                  '<td><input type="time" id="barrido-hora-limite-' + d.num + '" value="' + escapeAttr(cfg.horaLimite || '') + '"></td>' +
                  '<td>' + (esSabado ?
                    '<button type="button" class="barrido-sabado-domingo-toggle' + (adelantaDomingo ? ' activo' : '') + '" id="barrido-sabado-avisa-domingo" data-activo="' + (adelantaDomingo ? '1' : '0') + '" title="Si lo activas, el barrido automático del sábado avisa también de las rutas de domingo (además de las del propio sábado, si las hubiera), porque el domingo la tienda está cerrada y no vería el email hasta el lunes.">Avisar también del Domingo</button>'
                    : '') +
                  '</td>' +
                  '<td><button type="button" class="barrido-dia-quitar" data-dia="' + d.num + '" title="Borra las horas de ' + d.nombre + ' (deja ese día en solo manual, no afecta a los demás días)">Borrar horas</button></td>' +
                '</tr>'
              );
            }).join('') +
          '</tbody>' +
        '</table>' +
      '</div>' +
      '<div class="admin-filtros">' +
        '<button type="button" class="btn-admin-buscar" id="btn-guardar-hora-aviso">Guardar horas</button>' +
      '</div>' +
      '<div class="barrido-hora-nota">' +
        '<p><b>Cómo funciona el barrido automático</b></p>' +
        '<ul>' +
          '<li>Cada 15 min la app comprueba las horas configuradas para el día de la semana en curso.</li>' +
          '<li>Si dejas vacío el <b>último barrido de seguridad</b> de un día, el envío se dispara <b>una sola vez</b> en cuanto se alcanza el <b>primer barrido</b>: los conteos que se pongan después ese día ya no se avisan solos (hace falta el botón manual de <b>Simulación envío tiendas</b>).</li>' +
          '<li>Si rellenas también el <b>último barrido</b>, la comprobación se repite cada ~15 min entre esas dos horas, avisando a las tiendas que se van poniendo listas según se guardan más conteos durante esa ventana. Pasado el último barrido, ese día no se envía nada más en automático.</li>' +
          '<li>Cada tienda solo recibe su aviso una vez al día, se mande por el camino que se mande.</li>' +
          '<li>Deja ambos campos de un día en blanco (o pulsa <b>Borrar horas</b>) para que ese día el envío sea siempre manual.</li>' +
        '</ul>' +
        '<p><b>Por qué existe «Avisar también del Domingo» en la fila de Sábado</b></p>' +
        '<ul>' +
          '<li>Las rutas de domingo son operativamente de domingo: el conteo, los envíos a la agencia y el histórico se manejan con fecha de domingo.</li>' +
          '<li>Pero ese día la tienda está cerrada, así que un aviso enviado en domingo no lo verían hasta el lunes.</li>' +
          '<li>Con el toggle activado en la fila de <b>Sábado</b>, el barrido automático del sábado avisa por adelantado de esas rutas de domingo (con el conteo que haya hasta ese momento), además de las rutas propias del sábado si algún día las hubiera.</li>' +
          '<li>El barrido del propio <b>Domingo</b> se sigue lanzando igual y sirve de repaso de seguridad: como es idempotente, solo avisa a las tiendas que se quedaron sin aviso el sábado (conteo puesto tarde, sábado en solo-manual, etc.), sin duplicar avisos a las que ya se avisaron.</li>' +
        '</ul>' +
      '</div>' +
    '</div>'
  );
}

function vincularConfigHoraAvisoTiendas_() {
  const btnGuardarHora = document.getElementById('btn-guardar-hora-aviso');
  if (btnGuardarHora) btnGuardarHora.onclick = function () { guardarHoraAvisoTiendas_(); };
  // Un botón "Quitar" por fila de día: limpia solo los dos inputs de ese
  // día y guarda ya (mismo RPC que "Guardar horas", que siempre manda la
  // config de los 7 días juntos).
  document.querySelectorAll('.barrido-dia-quitar').forEach(function (btn) {
    btn.onclick = function () {
      const dia = btn.getAttribute('data-dia');
      const input = document.getElementById('barrido-hora-automatica-' + dia);
      const inputLimite = document.getElementById('barrido-hora-limite-' + dia);
      if (input) input.value = '';
      if (inputLimite) inputLimite.value = '';
      guardarHoraAvisoTiendas_();
    };
  });
  // Toggle "Avisar también del Domingo" (solo fila Sábado):
  // cambia su estado visual y guarda ya, igual que "Quitar".
  const btnSabadoDomingo = document.getElementById('barrido-sabado-avisa-domingo');
  if (btnSabadoDomingo) {
    btnSabadoDomingo.onclick = function () {
      const activo = btnSabadoDomingo.getAttribute('data-activo') === '1';
      const nuevoActivo = !activo;
      btnSabadoDomingo.setAttribute('data-activo', nuevoActivo ? '1' : '0');
      btnSabadoDomingo.classList.toggle('activo', nuevoActivo);
      guardarHoraAvisoTiendas_(
        nuevoActivo
          ? 'Activado: el barrido del sábado avisará también de las rutas de domingo'
          : 'Desactivado: el barrido del sábado ya no avisa de las rutas de domingo'
      );
    };
  }
  cargarHoraAvisoTiendas_();
}

/** Trae de Supabase las horas configuradas para el aviso automático a
 *  tiendas (una config por día de la semana) y rellena los inputs (solo
 *  los que el admin no ha tocado ya a mano mientras se cargaba). */
function cargarHoraAvisoTiendas_() {
  if (HORA_AVISO_TIENDAS_ESTADO.cargando) return;
  HORA_AVISO_TIENDAS_ESTADO.cargando = true;
  llamarApi_('getConfigAvisoTiendas', [])
    .then(function (dias) {
      HORA_AVISO_TIENDAS_ESTADO.cargando = false;
      const nuevoDias = {};
      (dias || []).forEach(function (d) {
        nuevoDias[d.dia] = {
          hora: d.horaAutomatica || '',
          horaLimite: d.horaLimite || '',
          offsetDias: d.offsetDias || 0
        };
      });
      HORA_AVISO_TIENDAS_ESTADO.dias = nuevoDias;
      DIAS_SEMANA_AVISO.forEach(function (d) {
        const cfg = nuevoDias[d.num] || { hora: '', horaLimite: '', offsetDias: 0 };
        const input = document.getElementById('barrido-hora-automatica-' + d.num);
        if (input && document.activeElement !== input) input.value = cfg.hora;
        const inputLimite = document.getElementById('barrido-hora-limite-' + d.num);
        if (inputLimite && document.activeElement !== inputLimite) inputLimite.value = cfg.horaLimite;
      });
      const btnSabadoDomingo = document.getElementById('barrido-sabado-avisa-domingo');
      if (btnSabadoDomingo) {
        const adelantaDomingo = !!(nuevoDias[6] && nuevoDias[6].offsetDias);
        btnSabadoDomingo.setAttribute('data-activo', adelantaDomingo ? '1' : '0');
        btnSabadoDomingo.classList.toggle('activo', adelantaDomingo);
      }
    })
    .catch(function (err) {
      HORA_AVISO_TIENDAS_ESTADO.cargando = false;
      mostrarErrorServidor(err);
    });
}

/** Guarda de golpe las horas de los 7 días (o las borra en el día que se
 *  haya dejado vacío, dejando el envío automático desactivado solo ese
 *  día). */
function guardarHoraAvisoTiendas_(mensajePersonalizado) {
  const btn = document.getElementById('btn-guardar-hora-aviso');
  const btnSabadoDomingo = document.getElementById('barrido-sabado-avisa-domingo');
  const dias = DIAS_SEMANA_AVISO.map(function (d) {
    const input = document.getElementById('barrido-hora-automatica-' + d.num);
    const inputLimite = document.getElementById('barrido-hora-limite-' + d.num);
    return {
      dia: d.num,
      horaAutomatica: input ? input.value : '',
      horaLimite: inputLimite ? inputLimite.value : '',
      offsetDias: (d.num === 6 && !!btnSabadoDomingo && btnSabadoDomingo.getAttribute('data-activo') === '1') ? 1 : 0
    };
  });
  if (btn) btn.disabled = true;
  llamarApi_('guardarHoraAvisoTiendas', [dias])
    .then(function () {
      if (btn) btn.disabled = false;
      const nuevoDias = {};
      let diasActivos = 0;
      dias.forEach(function (d) {
        nuevoDias[d.dia] = { hora: d.horaAutomatica, horaLimite: d.horaLimite, offsetDias: d.offsetDias };
        if (d.horaAutomatica) diasActivos++;
      });
      HORA_AVISO_TIENDAS_ESTADO.dias = nuevoDias;
      mostrarToast(
        mensajePersonalizado ||
        (diasActivos === 0
          ? 'Envío automático desactivado (solo manual todos los días)'
          : 'Horas guardadas: ' + diasActivos + (diasActivos === 1 ? ' día con' : ' días con') + ' barrido automático')
      );
    })
    .catch(function (err) {
      if (btn) btn.disabled = false;
      mostrarErrorServidor(err);
    });
}

function htmlSimulacionAvisoTiendasCard_() {
  return (
    '<div class="vista-card" id="barrido-tiendas-card" style="margin-bottom:16px;">' +
      '<div class="vista-card-header"><h2>Simulación envío tiendas</h2></div>' +
      '<p>Envía a cada tienda un correo (texto simple) con los palets que va a recibir, calculando la fecha de entrega según su plazo (24H / 48H / 72H, detectado por el nombre de la tienda). Solo se avisa a las tiendas con palets asignados, sin el conteo bloqueado y con el conteo ya puesto (algún dato guardado en su fila, se haya enviado o no la previsión/definitivo a la agencia), con email configurado en Configuración tiendas. La vista previa de abajo se calcula sola al entrar aquí (y al cambiar de fecha), sin necesidad de pulsar nada. Los envíos reales (manuales o automáticos, ver Configuración hora aviso tiendas) no se mandan al instante: se encolan y se van enviando solos a un ritmo máximo de 30/min (ver Cola de avisos a tiendas).</p>' +
      '<div class="admin-filtros">' +
        '<div class="admin-filtro-campo"><label>Fecha del conteo</label><input type="date" id="barrido-fecha" value="' + BARRIDO_TIENDAS_ESTADO.fecha + '"></div>' +
        '<button type="button" class="btn-admin-buscar" id="btn-barrido-preview">Vista previa</button>' +
        '<button type="button" class="btn-sincronizar-agrupaciones" id="btn-barrido-enviar">Enviar avisos reales</button>' +
      '</div>' +
      '<div id="barrido-resultado"></div>' +
    '</div>'
  );
}

function vincularSimulacionAvisoTiendas_() {
  const fechaInput = document.getElementById('barrido-fecha');
  if (fechaInput) {
    fechaInput.addEventListener('change', function (e) {
      if (!e.target.value) return;
      BARRIDO_TIENDAS_ESTADO.fecha = e.target.value;
      ejecutarBarridoTiendas_(true, true); // vista previa automática al cambiar de fecha, sin toast
    });
  }
  const btnPreview = document.getElementById('btn-barrido-preview');
  if (btnPreview) btnPreview.onclick = function () { ejecutarBarridoTiendas_(true); };
  const btnEnviar = document.getElementById('btn-barrido-enviar');
  if (btnEnviar) {
    btnEnviar.onclick = function () {
      appConfirm(
        'Enviar avisos reales',
        'Vas a encolar un correo real para cada tienda con palets asignados el ' + formatearFechaLarga(BARRIDO_TIENDAS_ESTADO.fecha) + '. Se irán enviando solos en los próximos minutos (máx. 30/min) y no se puede deshacer. ¿Seguro que quieres continuar?',
        function () { ejecutarBarridoTiendas_(false); }
      );
    };
  }
  // Al abrir la página, vista previa automática: así se ve de un vistazo si
  // hay tiendas ya avisadas hoy en un envío anterior, sin tener que pulsar
  // nada. Si ya había un resultado en memoria para esta misma fecha (por
  // ejemplo, al volver de otra pestaña de Configuración), se reutiliza en
  // vez de repetir la llamada.
  if (BARRIDO_TIENDAS_ESTADO.resultado && BARRIDO_TIENDAS_ESTADO.resultadoFecha === BARRIDO_TIENDAS_ESTADO.fecha) {
    pintarResultadoBarridoTiendas_();
  } else {
    ejecutarBarridoTiendas_(true, true);
  }
}

function ejecutarBarridoTiendas_(simulacion, silencioso) {
  const resEl = document.getElementById('barrido-resultado');
  const btnPreview = document.getElementById('btn-barrido-preview');
  const btnEnviar = document.getElementById('btn-barrido-enviar');
  if (btnPreview) btnPreview.disabled = true;
  if (btnEnviar) btnEnviar.disabled = true;
  if (resEl) resEl.innerHTML = '<div class="loader">' + (simulacion ? 'Calculando vista previa…' : 'Encolando correos…') + '</div>';

  const fechaSolicitada = BARRIDO_TIENDAS_ESTADO.fecha;
  llamarApi_('enviarAvisosTiendas', [fechaSolicitada, simulacion])
    .then(function (resultado) {
      if (btnPreview) btnPreview.disabled = false;
      if (btnEnviar) btnEnviar.disabled = false;
      BARRIDO_TIENDAS_ESTADO.resultado = resultado;
      BARRIDO_TIENDAS_ESTADO.resultadoFecha = fechaSolicitada;
      BARRIDO_TIENDAS_ESTADO.simulado = simulacion;
      pintarResultadoBarridoTiendas_();
      if (!silencioso) {
        mostrarToast(simulacion
          ? 'Vista previa: ' + resultado.enviados.length + ' se enviarían'
          : resultado.enviados.length + ' correo(s) encolado(s), se irán enviando a un ritmo máx. de 30/min');
      }
    })
    .catch(function (err) {
      if (btnPreview) btnPreview.disabled = false;
      if (btnEnviar) btnEnviar.disabled = false;
      if (resEl) resEl.innerHTML = '';
      mostrarErrorServidor(err);
    });
}

function pintarResultadoBarridoTiendas_() {
  const resEl = document.getElementById('barrido-resultado');
  if (!resEl) return;
  const r = BARRIDO_TIENDAS_ESTADO.resultado;
  if (!r) { resEl.innerHTML = ''; return; }
  const fecha = BARRIDO_TIENDAS_ESTADO.resultadoFecha;

  function listaColapsable(titulo, items, render) {
    if (!items.length) return '';
    return (
      '<details class="barrido-detalle">' +
        '<summary>' + titulo + ' (' + items.length + ')</summary>' +
        '<ul>' + items.map(render).join('') + '</ul>' +
      '</details>'
    );
  }

  cargarAvisosEnviadosTiendas_(fecha).then(function (yaAvisadas) {
    // El resultado puede haber cambiado (otra fecha, otro clic) mientras se
    // cargaba: si ya no es el que estamos pintando, no lo sobrescribas.
    if (BARRIDO_TIENDAS_ESTADO.resultado !== r) return;

    resEl.innerHTML =
      '<div class="barrido-resumen">' +
        '<div class="barrido-chip ok">' + r.enviados.length + (BARRIDO_TIENDAS_ESTADO.simulado ? ' se enviarían' : ' enviados') + '</div>' +
        (yaAvisadas ? '<div class="barrido-chip' + (yaAvisadas.length ? ' info' : '') + '" title="Tiendas que ya recibieron su aviso real hoy en un envío anterior (dato real de la tabla avisos_enviados_tiendas).">' + yaAvisadas.length + ' ya avisadas hoy</div>' : '') +
        '<div class="barrido-chip">' + (r.pendientesDeOtrasRutas ? r.pendientesDeOtrasRutas.length : 0) + ' sin conteo guardado</div>' +
        '<div class="barrido-chip">' + r.sinEmail.length + ' sin email</div>' +
        '<div class="barrido-chip">' + r.sinPalets.length + ' sin palets</div>' +
        '<div class="barrido-chip">' + r.cerradas.length + ' bloqueadas</div>' +
        (r.errores.length ? '<div class="barrido-chip error">' + r.errores.length + ' con error</div>' : '') +
      '</div>' +
      listaColapsable(BARRIDO_TIENDAS_ESTADO.simulado ? 'Se enviarían' : 'Encolados (se enviarán a 30/min)', r.enviados, function (it) {
        return '<li>' + escapeHtml(it.tienda) + ' — ' + it.total + ' palet(s) — entrega ' + formatearFechaLarga(it.fechaEntrega) + ' — ' + escapeHtml(it.email) + '</li>';
      }) +
      listaColapsable('Ya avisadas hoy (envío anterior)', yaAvisadas || [], function (it) {
        return '<li>' + escapeHtml(it.tienda) + ' — ' + it.total + ' palet(s) — enviado a las ' + formatearHoraCorta_(it.enviadoEn) + ' — ' + escapeHtml(it.email) + '</li>';
      }) +
      listaColapsable('Sin conteo guardado', r.pendientesDeOtrasRutas || [], function (t) { return '<li>' + escapeHtml(t) + '</li>'; }) +
      listaColapsable('Sin email configurado', r.sinEmail, function (t) { return '<li>' + escapeHtml(t) + '</li>'; }) +
      listaColapsable('Sin palets ese día', r.sinPalets, function (t) { return '<li>' + escapeHtml(t) + '</li>'; }) +
      listaColapsable('Con el conteo bloqueado ese día', r.cerradas, function (t) { return '<li>' + escapeHtml(t) + '</li>'; }) +
      listaColapsable('Errores de envío', r.errores, function (it) { return '<li>' + escapeHtml(it.tienda) + ' — ' + escapeHtml(it.error) + '</li>'; });

    ajustarAlturaListaScrollable_('barrido-resultado');
  });
}

/** Formatea un timestamp ISO (con hora) a "HH:MM" en hora local del
 *  navegador. Usado solo para el listado de "Ya avisadas hoy". */
function formatearHoraCorta_(isoTimestamp) {
  if (!isoTimestamp) return '—';
  const d = new Date(isoTimestamp);
  if (isNaN(d.getTime())) return '—';
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

/** Página "Configuración hora aviso tiendas": solo la tabla de horas por
 *  día de la semana del barrido automático, separada de "Simulación envío
 *  tiendas" para que cada pantalla se vea más despejada. Solo admin puede
 *  tocarlo; para quien no lo sea, se muestra un aviso de solo lectura. */
function renderConfigHoraAvisoTiendas() {
  const cont = document.getElementById('config-contenido');
  if (!cont) return;

  cont.innerHTML = tienePermiso('config_hora_aviso_tiendas')
    ? htmlConfigHoraAvisoTiendasCard_()
    : (
      '<div class="vista-card">' +
        '<div class="vista-card-header"><h2>Configuración hora aviso tiendas</h2></div>' +
        '<div class="emails-config-solo-lectura">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>' +
          'Solo lectura: entra con la contraseña de administrador para poder configurar las horas del barrido.' +
        '</div>' +
      '</div>'
    );

  if (tienePermiso('config_hora_aviso_tiendas')) vincularConfigHoraAvisoTiendas_();
}

/** Página "Simulación envío tiendas": el panel del barrido del día (vista
 *  previa y envío real del correo con los palets que recibe cada tienda).
 *  Solo admin puede lanzarlo; para quien no lo sea, se muestra un aviso de
 *  solo lectura. */
function renderSimulacionAvisoTiendas() {
  const cont = document.getElementById('admin-contenido');
  if (!cont) return;
  if (!BARRIDO_TIENDAS_ESTADO.fecha) BARRIDO_TIENDAS_ESTADO.fecha = hoyStr();

  cont.innerHTML = tienePermiso('aviso_tiendas')
    ? htmlSimulacionAvisoTiendasCard_()
    : (
      '<div class="vista-card">' +
        '<div class="vista-card-header"><h2>Simulación envío tiendas</h2></div>' +
        '<div class="emails-config-solo-lectura">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>' +
          'Solo lectura: entra con la contraseña de administrador para poder lanzar el barrido y enviar avisos.' +
        '</div>' +
      '</div>'
    );

  if (tienePermiso('aviso_tiendas')) vincularSimulacionAvisoTiendas_();
  ajustarAlturaListaScrollable_('barrido-resultado');
  window.addEventListener('resize', ajustarAlturasListasConfig_debounced_);
}

function renderConfigTiendas() {
  const cont = document.getElementById('config-contenido');
  if (!cont) return;

  TIENDAS_CONFIG_ESTADO.soloSinUso = false;
  TIENDAS_CONFIG_ESTADO.soloNueva = false;
  TIENDAS_CONFIG_ESTADO.soloSinEmail = false;
  TIENDAS_CONFIG_ESTADO.filtroTexto = '';

  // Mismo estilo que las listas de Gestor Flota (js/listas.js). El nombre,
  // el límite y el tránsito llegan solos desde GIDT (gidt_aplicar_tienda):
  // aquí solo se ven; el email, las notas y los días se editan desde el
  // menú de cada fila.
  cont.innerHTML =
    '<div class="lst-pagina">' +
      // Como en Gestor Flota: no se busca sola, hasta pulsar «Buscar».
      '<div class="lst-filtros">' +
        '<label>Estado<select id="tiendas-config-estado"><option value="">Todas</option><option value="soloNueva">Nuevas (falta email)</option><option value="soloSinUso">Sin uso</option><option value="soloSinEmail">Sin email</option></select></label>' +
        lstBotonesFiltroHtml('btn-tiendas-config-buscar', 'btn-tiendas-config-limpiar') +
      '</div>' +
      '<div class="lst-caja">' +
        lstBarraHtml({
          titulo: 'Configuración tiendas',
          cuentasId: 'tiendas-config-cuentas',
          botones: [
            { id: 'btn-exportar-pdf-tiendas', txt: 'PDF', title: 'Exporta la lista visible (respeta el buscador y los filtros) a PDF' },
            { id: 'btn-exportar-excel-tiendas', txt: 'Excel', title: 'Exporta la lista visible (respeta el buscador y los filtros) a Excel (CSV)' },
            { id: 'btn-sincronizar-tiendas', txt: 'Sincronizar tiendas', title: 'Vuelve a recorrer todas las hojas de día y añade las tiendas nuevas / marca las que ya no se usan' }
          ],
          buscador: { id: 'tiendas-config-buscar', placeholder: 'Buscar tienda o email…' },
          totalId: 'tiendas-config-total'
        }) +
        '<div class="lst-nota">' +
          '<span>El <b>nombre</b>, el <b>límite de palets</b> y el <b>tránsito</b> vienen de <b>GIDT</b> y se actualizan solos: cámbialos allí (también las altas y bajas). Aquí se editan el email, las notas y los días de entrega.</span>' +
        '</div>' +
        (tienePermiso('tiendas') ? '' :
          '<div class="lst-nota aviso">Solo lectura: entra con la contraseña de administrador para poder editar, borrar o enviar avisos.</div>') +
        '<div class="lst-tabla" id="tiendas-config-lista"><div class="loader"><span class="spinner-navy"></span><div>Cargando…</div></div></div>' +
      '</div>' +
    '</div>';

  const btnNuevaTienda = document.getElementById('btn-nueva-tienda-config');
  if (btnNuevaTienda) btnNuevaTienda.onclick = abrirModalNuevaTiendaConfig_;
  document.getElementById('btn-sincronizar-tiendas').onclick = sincronizarTiendasDesdeApp_;
  document.getElementById('btn-exportar-pdf-tiendas').onclick = exportarTiendasConfigPDF_;
  document.getElementById('btn-exportar-excel-tiendas').onclick = exportarTiendasConfigExcel_;

  let temporizadorBusquedaTiendas = null;
  document.getElementById('tiendas-config-buscar').addEventListener('input', function (e) {
    clearTimeout(temporizadorBusquedaTiendas);
    const valor = e.target.value;
    temporizadorBusquedaTiendas = setTimeout(function () {
      TIENDAS_CONFIG_ESTADO.filtroTexto = valor.trim().toLowerCase();
      pintarListaTiendas_();
    }, 200);
  });

  const st = TIENDAS_CONFIG_ESTADO;
  const selEstado = document.getElementById('tiendas-config-estado');
  const leerEstado = function () {
    st.soloNueva = false; st.soloSinUso = false; st.soloSinEmail = false;
    if (selEstado.value) st[selEstado.value] = true;
  };
  const buscar = function () { leerEstado(); st.buscado = true; cargarTiendasConfig_(); };
  document.getElementById('btn-tiendas-config-buscar').onclick = buscar;
  document.getElementById('btn-tiendas-config-limpiar').onclick = function () {
    selEstado.value = ''; leerEstado(); st.buscado = false; st.filtroTexto = '';
    const q = document.querySelector('#config-contenido .lst-q'); if (q) q.value = '';
    pintarListaTiendas_(); actualizarTotalTiendasConfig_();
  };
  const q = document.querySelector('#config-contenido .lst-q');
  if (q) q.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !st.buscado) buscar(); });

  // Si ya se había buscado en esta sesión, se pone al día; si no, vacía.
  if (st.buscado) cargarTiendasConfig_();
  else { pintarListaTiendas_(); actualizarTotalTiendasConfig_(); }
  ajustarAlturaListaScrollable_('tiendas-config-lista');
  window.addEventListener('resize', ajustarAlturasListasConfig_debounced_);
}

/** Actualiza los contadores junto al título de "Configuración tiendas":
 *  nº total, nº "sin uso", nº "nueva" (falta email) y nº "sin email"
 *  (ninguna tienda con el campo Email relleno, aunque no esté marcada
 *  como "Nueva", para que no se escape ninguna). Los tres badges son
 *  clicables: alternan un filtro que muestra solo esas tiendas, y son
 *  excluyentes entre sí. */
function actualizarTotalTiendasConfig_() {
  const elCuentas = document.getElementById('tiendas-config-cuentas');
  if (!elCuentas) return;
  const st = TIENDAS_CONFIG_ESTADO;
  const selE = document.getElementById('tiendas-config-estado');
  if (selE) selE.value = st.soloNueva ? 'soloNueva' : st.soloSinUso ? 'soloSinUso' : st.soloSinEmail ? 'soloSinEmail' : '';
  if (!st.buscado) { elCuentas.innerHTML = ''; return; }

  const sinUso = st.datos.filter(function (it) { return /^SIN USO/i.test(it.estado || ''); }).length;
  const nueva = st.datos.filter(function (it) { return /^NUEVA/i.test(it.estado || ''); }).length;
  const sinEmail = st.datos.filter(function (it) { return !it.email || !it.email.trim(); }).length;
  if (sinUso === 0) st.soloSinUso = false;
  if (nueva === 0) st.soloNueva = false;
  if (sinEmail === 0) st.soloSinEmail = false;

  // Cuentas de la barra: al pulsarlas se ven solo esas (excluyentes entre sí).
  const cuenta = function (clave, n, texto, tipo, activo, titulo) {
    return '<button type="button" class="lst-cuenta' + (activo ? ' activo' : '') + '" data-cuenta="' + clave + '" title="' + titulo + '">' +
      '<span class="lst-p ' + tipo + '">' + n + ' ' + texto + '</span></button>';
  };
  elCuentas.innerHTML =
    cuenta('soloNueva', nueva, 'nueva' + (nueva === 1 ? '' : 's'), 'aviso', st.soloNueva, 'Mostrar solo las tiendas nuevas (falta email)') +
    cuenta('soloSinUso', sinUso, 'sin uso', '', st.soloSinUso, 'Mostrar solo las tiendas sin uso') +
    cuenta('soloSinEmail', sinEmail, 'sin email', 'mal', st.soloSinEmail, 'Mostrar solo las tiendas sin ningún email configurado');
  elCuentas.querySelectorAll('[data-cuenta]').forEach(function (b) {
    b.onclick = function () {
      const clave = b.getAttribute('data-cuenta');
      const activar = !st[clave];
      st.soloSinUso = false; st.soloNueva = false; st.soloSinEmail = false;
      st[clave] = activar;
      actualizarTotalTiendasConfig_();
      pintarListaTiendas_();
      ajustarAlturaListaScrollable_('tiendas-config-lista');
    };
  });
}

/** Exporta a PDF la lista de tiendas visible en ese momento (respeta el
 *  buscador y los badges "sin uso" / "nueva" / "sin email" activos), con
 *  columnas Tienda, Email, Tránsito y Nota. Usa jsPDF + autoTable, ya
 *  cargados por CDN en el <head> para los PDFs de conteo. */
function exportarTiendasConfigPDF_() {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    mostrarErrorServidor({ message: 'No se pudo cargar el generador de PDF.' });
    return;
  }
  const jsPDF = window.jspdf.jsPDF;
  const items = obtenerTiendasConfigFiltradas_();

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'p' });
  doc.setFontSize(13);
  doc.text('Configuración tiendas', 14, 14);
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text(items.length + ' tienda' + (items.length === 1 ? '' : 's') + ' — ' + hoyStr(), 14, 20);
  doc.setTextColor(0);

  doc.autoTable({
    startY: 25,
    head: [['Tienda', 'Email', 'Tránsito', 'Nota']],
    body: items.map(function (it) {
      return [it.tienda || '', it.email || '', transitoTextoTienda_(it.transito), it.notas || ''];
    }),
    styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 45 },
      1: { cellWidth: 55 },
      2: { cellWidth: 20 },
      3: { cellWidth: 'auto' }
    }
  });

  doc.save('tiendas_' + hoyStr() + '.pdf');
}

/** Exporta a Excel (CSV con BOM y ; como separador, para que Excel en
 *  español lo abra bien de un doble clic) la misma lista visible que la
 *  exportación a PDF, con las mismas columnas. */
function exportarTiendasConfigExcel_() {
  const items = obtenerTiendasConfigFiltradas_();
  const filas = [['Tienda', 'Email', 'Tránsito', 'Nota']].concat(items.map(function (it) {
    return [it.tienda || '', it.email || '', transitoTextoTienda_(it.transito), it.notas || ''];
  }));

  const csv = filas.map(function (fila) {
    return fila.map(function (campo) {
      return '"' + String(campo == null ? '' : campo).replace(/"/g, '""') + '"';
    }).join(';');
  }).join('\r\n');

  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'tiendas_' + hoyStr() + '.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function cargarTiendasConfig_() {
  if (ESTADO.vista !== 'configuracion' || ESTADO_CONFIG.seccionActiva !== 'tiendas') return;
  llamarApi_('getTiendasConfig', [])
    .then(function (datos) {
      if (ESTADO.vista !== 'configuracion' || ESTADO_CONFIG.seccionActiva !== 'tiendas') return;
      TIENDAS_CONFIG_ESTADO.datos = datos || [];
      pintarListaTiendas_();
      actualizarTotalTiendasConfig_();
      ajustarAlturaListaScrollable_('tiendas-config-lista');
    })
    .catch(function (err) {
      mostrarErrorServidor(err);
      const listaEl = document.getElementById('tiendas-config-lista');
      if (listaEl) listaEl.innerHTML = '<div class="emails-config-vacio">No se ha podido cargar la lista.</div>';
    });
}

/** Aplica el buscador y los badges (sin uso / nueva / sin email) activos en
 *  TIENDAS_CONFIG_ESTADO sobre TIENDAS_CONFIG_ESTADO.datos. Centralizado
 *  aquí para que la lista en pantalla y las exportaciones a PDF/Excel
 *  muestren siempre exactamente lo mismo. */
function obtenerTiendasConfigFiltradas_() {
  const filtro = TIENDAS_CONFIG_ESTADO.filtroTexto;
  return TIENDAS_CONFIG_ESTADO.datos.filter(function (it) {
    if (TIENDAS_CONFIG_ESTADO.soloSinUso && !/^SIN USO/i.test(it.estado || '')) return false;
    if (TIENDAS_CONFIG_ESTADO.soloNueva && !/^NUEVA/i.test(it.estado || '')) return false;
    if (TIENDAS_CONFIG_ESTADO.soloSinEmail && (it.email && it.email.trim())) return false;
    if (!filtro) return true;
    const texto = (it.tienda + ' ' + it.email + ' ' + (it.notas || '')).toLowerCase();
    return texto.indexOf(filtro) !== -1;
  });
}

/** Texto legible ("48h (2d)") para el valor numérico (1-5) de tránsito,
 *  reutilizando las mismas etiquetas que el desplegable de la lista. */
function transitoTextoTienda_(valor) {
  const d = Number(valor || 1);
  return (d * 24) + 'h (' + d + 'd)';
}

const CAB_TIENDAS_CONFIG_ = '<thead><tr><th class="lst-m"><span class="sr-only">Menú</span></th><th>Tienda</th><th>Estado</th><th>Email</th><th>Días de entrega</th><th>Tránsito</th><th class="lst-num">Límite</th><th>Agrupación</th><th>Notas</th></tr></thead>';

function pintarListaTiendas_() {
  const listaEl = document.getElementById('tiendas-config-lista');
  if (!listaEl) return;
  if (!TIENDAS_CONFIG_ESTADO.buscado) {
    const t = document.getElementById('tiendas-config-total'); if (t) t.innerHTML = '';
    listaEl.innerHTML = '<table>' + CAB_TIENDAS_CONFIG_ + '<tbody>' + lstFilaVaciaHtml(9, 'Elige los filtros y pulsa «Buscar».') + '</tbody></table>';
    return;
  }

  const items = obtenerTiendasConfigFiltradas_();
  TIENDAS_CONFIG_ESTADO.visibles = items;
  const totalEl = document.getElementById('tiendas-config-total');
  if (totalEl) totalEl.innerHTML = lstTotalHtml(items.length, 'tienda', 'tiendas');

  const cab = CAB_TIENDAS_CONFIG_;
  if (!items.length) {
    listaEl.innerHTML = '<table>' + cab + '<tbody>' + lstFilaVaciaHtml(9,
      TIENDAS_CONFIG_ESTADO.soloSinUso ? 'Ninguna tienda sin uso coincide con la búsqueda.'
        : TIENDAS_CONFIG_ESTADO.soloNueva ? 'Ninguna tienda nueva coincide con la búsqueda.'
        : TIENDAS_CONFIG_ESTADO.soloSinEmail ? 'Ninguna tienda sin email coincide con la búsqueda.'
        : TIENDAS_CONFIG_ESTADO.datos.length ? 'Ninguna tienda coincide con la búsqueda.'
        : 'Todavía no hay tiendas en Config_Tiendas. Usa "Sincronizar tiendas" para traerlas de las hojas de día.') + '</tbody></table>';
    return;
  }

  const LETRAS = [['lunes', 'L'], ['martes', 'M'], ['miercoles', 'X'], ['jueves', 'J'], ['viernes', 'V'], ['sabado', 'S'], ['domingo', 'D']];
  listaEl.innerHTML = '<table>' + cab + '<tbody>' + items.map(function (it, idx) {
    const esNueva = /^NUEVA/i.test(it.estado || '');
    const esSinUso = /^SIN USO/i.test(it.estado || '');
    const esSinEmail = !esNueva && !(it.email && it.email.trim());
    const estado = esNueva ? lstPuntoHtml('Nueva — falta email', 'aviso')
      : esSinUso ? lstPuntoHtml('Sin uso', '')
      : esSinEmail ? lstPuntoHtml('Sin email', 'mal')
      : lstPuntoHtml('Configurada', 'ok');
    const dias = it.dias || {};
    const agrup = (it.agrupaciones || []).join(', ');
    const especial = it.limiteEspecialActivo && Array.isArray(it.limitesEspeciales) && it.limitesEspeciales.length;
    return '<tr data-i="' + idx + '">' +
      '<td class="lst-m">' + lstBotonMenuHtml(' data-tienda-i="' + idx + '"') + '</td>' +
      '<td class="lst-nom" title="' + escapeAttr(it.tienda) + '"><button type="button" class="lst-link lst-fuerte" data-tienda-abrir="' + idx + '">' + escapeHtml(it.tienda) + '</button></td>' +
      '<td>' + estado + '</td>' +
      '<td class="lst-largo" title="' + escapeAttr(it.email || '') + '">' + (it.email ? escapeHtml(it.email) : '<span class="lst-gris">—</span>') + '</td>' +
      '<td><span class="lst-dias">' + LETRAS.map(function (d) {
        return '<span class="' + (dias[d[0]] ? 'on' : '') + '" title="' + (dias[d[0]] ? 'Recibe entrega en ' : 'No recibe entrega en ') + d[0] + '">' + d[1] + '</span>';
      }).join('') + '</span></td>' +
      '<td>' + escapeHtml(transitoTextoTienda_(it.transito)) + '</td>' +
      '<td class="lst-num">' + (it.limite != null ? escapeHtml(String(Number(it.limite))) : '<span class="lst-gris">Sin límite</span>') +
        (especial ? ' <span class="lst-etq ambar" title="Tiene un límite especial (GIDT)">★</span>' : '') + '</td>' +
      '<td class="lst-largo" title="' + escapeAttr(agrup) + '">' + (agrup ? escapeHtml(agrup) : '<span class="lst-gris">—</span>') + '</td>' +
      '<td class="lst-largo" title="' + escapeAttr(it.notas || '') + '">' + escapeHtml(it.notas || '') + '</td>' +
    '</tr>';
  }).join('') + '</tbody></table>';

  listaEl.querySelectorAll('[data-tienda-abrir]').forEach(function (btn) {
    btn.onclick = function () { const it = items[+btn.getAttribute('data-tienda-abrir')]; if (it) abrirModalEditarTiendaConfig_(it); };
  });
  listaEl.querySelectorAll('[data-tienda-i]').forEach(function (btn) {
    btn.onclick = function () {
      const it = items[+btn.getAttribute('data-tienda-i')];
      if (!it) return;
      lstAbrirMenuFila(btn, [
        { txt: tienePermiso('tiendas') ? 'Editar email, notas y días' : 'Ver ficha de la tienda', icono: tienePermiso('tiendas') ? 'editar' : 'ver', hacer: function () { abrirModalEditarTiendaConfig_(it); } }
      ]);
    };
  });
}

/** Ficha «Editar tienda» (como en Gestor Flota: botones solo de icono arriba):
 *  el formulario de siempre (email, notas, días de entrega; tránsito y límite
 *  solo se ven). Los días se guardan al pulsarlos, como antes; el email y las
 *  notas, con el botón verde de guardar. */
function abrirModalEditarTiendaConfig_(it) {
  const idSeguro = 'tcm';
  const puede = tienePermiso('tiendas');
  const cuerpo = lstAbrirFicha({
    sup: 'Tienda',
    titulo: it.tienda,
    html: htmlFichaTiendaConfig_(it, idSeguro),
    guardar: puede ? function (btn) {
      lstFichaGuardando(btn, true);
      llamarApi_('guardarEmailTienda', [it.tienda, document.getElementById(idSeguro + '_email').value, document.getElementById(idSeguro + '_notas').value])
        .then(function () { cerrarModal(); mostrarToast('Guardado'); cargarTiendasConfig_(); })
        .catch(function (err) { lstFichaGuardando(btn, false); mostrarErrorServidor(err); });
    } : null
  });
  const pie = cuerpo.querySelector('.emails-config-pie');
  if (pie) pie.remove();

  cuerpo.querySelectorAll('[data-dia-tienda]').forEach(function (btn) {
    btn.onclick = function () {
      const activarAhora = !btn.classList.contains('activo');
      btn.disabled = true;
      llamarApi_(activarAhora ? 'activarDiaEntregaTienda' : 'desactivarDiaEntregaTienda', [it.tienda, btn.getAttribute('data-dia')])
        .then(function () {
          btn.disabled = false;
          btn.classList.toggle('activo', activarAhora);
          if (!it.dias) it.dias = {};
          it.dias[btn.getAttribute('data-dia')] = activarAhora;
          cargarTiendasConfig_();
        })
        .catch(function (err) { btn.disabled = false; mostrarErrorServidor(err); });
    };
  });
}

/** Formulario de una tienda (el de siempre): se enseña en la ventana de
 *  «Editar tienda» que se abre desde el menú de la fila. */
function htmlFichaTiendaConfig_(it, idSeguro) {
    const esNueva = /^NUEVA/i.test(it.estado || '');
    const esSinUso = /^SIN USO/i.test(it.estado || '');
    const esSinEmail = !esNueva && !(it.email && it.email.trim());
    const clase = 'emails-config-item' + (esNueva ? ' nueva' : (esSinUso ? ' sinuso' : (esSinEmail ? ' sinemail' : '')));
    const badge = esNueva
      ? '<span class="emails-config-badge nueva">Nueva — falta email</span>'
      : (esSinUso ? '<span class="emails-config-badge sinuso">Sin uso</span>'
        : (esSinEmail ? '<span class="emails-config-badge sinemail">Sin email</span>' : ''));
    const dias = it.dias || {};
    const DIAS_FILA = [
      { clave: 'lunes', letra: 'L' },
      { clave: 'martes', letra: 'M' },
      { clave: 'miercoles', letra: 'X' },
      { clave: 'jueves', letra: 'J' },
      { clave: 'viernes', letra: 'V' },
      { clave: 'sabado', letra: 'S' },
      { clave: 'domingo', letra: 'D' }
    ];
    const diasConteo = it.diasConteo || [];
    const agrupaciones = it.agrupaciones || [];
    const filaDias =
      '<div class="emails-config-fila-info">' +
        '<div class="emails-config-fila-info-col">' +
          '<div class="emails-config-dias-etiqueta">Configuración días de entregas de palets</div>' +
          '<div class="emails-config-dias">' +
            DIAS_FILA.map(function (d) {
              const activo = !!dias[d.clave];
              return '<button type="button" class="emails-config-dia' + (activo ? ' activo' : '') +
                '" data-dia-tienda="' + escapeAttr(it.tienda) + '" data-dia="' + d.clave +
                '" title="' + (activo ? 'Recibe entrega en ' : 'No recibe entrega en ') + d.clave +
                '" ' + (tienePermiso('tiendas') ? '' : 'disabled') + '>' + d.letra + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="emails-config-fila-info-col">' +
          '<div class="emails-config-dias-etiqueta">Configurada en los conteos del</div>' +
          '<div class="emails-config-dias-conteo">' +
            (diasConteo.length ? diasConteo.map(escapeHtml).join(', ') : '—') +
          '</div>' +
        '</div>' +
        '<div class="emails-config-fila-info-col">' +
          '<div class="emails-config-dias-etiqueta">Agrupación configurada</div>' +
          '<div class="emails-config-dias-conteo">' +
            (agrupaciones.length ? agrupaciones.map(escapeHtml).join(', ') : '—') +
          '</div>' +
        '</div>' +
      '</div>';
    return (
      '<div class="' + clase + '">' +
        '<div class="emails-config-cabecera">' +
          '<span class="emails-config-nombre-wrap">' +
            '<span class="emails-config-nombre">' + escapeHtml(it.tienda) + '</span>' +
          '</span>' +
          '<span class="emails-config-acciones-derecha">' +
            badge +
            // Sin papelera: las bajas de tiendas se hacen en GIDT y llegan solas.
          '</span>' +
        '</div>' +
        filaDias +
        '<div class="emails-config-campos">' +
          '<div class="emails-config-campo">' +
            '<label>Email</label>' +
            '<input type="text" id="' + idSeguro + '_email" value="' + escapeAttr(it.email || '') + '" placeholder="tienda@ejemplo.com" ' + (tienePermiso('tiendas') ? '' : 'disabled') + '>' +
          '</div>' +
          '<div class="emails-config-campo">' +
            '<label>Notas</label>' +
            '<input type="text" id="' + idSeguro + '_notas" value="' + escapeAttr(it.notas || '') + '" placeholder="Notas libres (opcional)" ' + (tienePermiso('tiendas') ? '' : 'disabled') + '>' +
          '</div>' +
          '<div class="emails-config-campo-fila">' +
            '<div class="emails-config-campo emails-config-campo-estrecho">' +
              '<label>Tránsito <span class="emails-config-gidt-etiqueta"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>Solo lectura · GIDT</span></label>' +
              '<input type="text" class="emails-config-gidt" value="' + escapeAttr(transitoTextoTienda_(it.transito)) + '" readonly tabindex="-1" aria-readonly="true" title="Solo lectura: viene de GIDT. Cámbialo allí.">' +
            '</div>' +
            '<div class="emails-config-campo emails-config-campo-estrecho">' +
              '<label>Límite palets <span class="emails-config-gidt-etiqueta"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>Solo lectura · GIDT</span></label>' +
              '<input type="text" class="emails-config-gidt" value="' + escapeAttr(it.limite != null ? String(Number(it.limite)) : 'Sin límite') + '" readonly tabindex="-1" aria-readonly="true" title="Solo lectura: viene de GIDT. Cámbialo allí.">' +
            '</div>' +
          '</div>' +
          htmlLimiteEspecialConfig_(it) +
        '</div>' +
        '<div class="emails-config-pie">' +
          '<button type="button" class="emails-config-guardar" data-guardar="' + escapeAttr(it.tienda) + '" data-id="' + idSeguro + '">' +
            '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/></svg>' +
            'Guardar</button>' +
        '</div>' +
      '</div>'
    );
}

/** Opciones del selector de tránsito en "Configuración tiendas". Sustituye
 *  al viejo sistema de poner "*" (48H) o "^" (72H) al final del nombre de
 *  la tienda: ahora el tránsito se guarda como campo propio en
 *  config_tiendas.transito_dias (1 a 5) y se lee desde ahí en las
 *  pantallas de conteo, en vez de parsearlo del nombre. */
var TRANSITO_OPCIONES = [
  { valor: 1, texto: '24h (1d)' },
  { valor: 2, texto: '48h (2d)' },
  { valor: 3, texto: '72h (3d)' },
  { valor: 4, texto: '96h (4d)' },
  { valor: 5, texto: '120h (5d)' },
  { valor: 6, texto: '144h (6d)' },
  { valor: 7, texto: '168h (7d)' }
];

function guardarTransitoTienda_(tienda, sel) {
  const valorAnterior = sel.getAttribute('data-valor-anterior') || sel.value;
  sel.disabled = true;
  llamarApi_('guardarTransitoTienda', [tienda, Number(sel.value)])
    .then(function () {
      sel.setAttribute('data-valor-anterior', sel.value);
      sel.disabled = false;
      mostrarToast('Tránsito guardado');
    })
    .catch(function (err) {
      sel.value = valorAnterior;
      sel.disabled = false;
      mostrarErrorServidor(err);
    });
}

function toggleDiaEntregaTienda_(tienda, dia, btn) {
  const activarAhora = !btn.classList.contains('activo');
  btn.disabled = true;
  llamarApi_(activarAhora ? 'activarDiaEntregaTienda' : 'desactivarDiaEntregaTienda', [tienda, dia])
    .then(function () {
      cargarTiendasConfig_();
    })
    .catch(function (err) {
      btn.disabled = false;
      mostrarErrorServidor(err);
    });
}

function guardarEmailTienda_(tienda, idSeguro, btn) {
  const email = document.getElementById(idSeguro + '_email').value;
  const notas = document.getElementById(idSeguro + '_notas').value;
  btn.disabled = true;
  // Email/notas y límite viven en dos columnas de config_tiendas pero se
  // guardan juntos al pulsar "Guardar", igual que antes se guardaban solo
  // email/notas -- el límite es un número libre (no un desplegable como el
  // tránsito), así que tiene más sentido guardarlo al confirmar que en
  // cada pulsación de tecla.
  // El límite ya no se guarda aquí: viene de GIDT.
  llamarApi_('guardarEmailTienda', [tienda, email, notas])
    .then(function () {
      mostrarToast('Guardado');
      cargarTiendasConfig_();
    })
    .catch(function (err) {
      btn.disabled = false;
      mostrarErrorServidor(err);
    });
}

/** Alta de una tienda nueva -- ÚNICO sitio desde donde se puede crear una
 *  tienda que no existía todavía (antes también se podía crear "al vuelo"
 *  desde "Añadir tienda" en Rutas y tiendas; ahora esa pantalla solo deja
 *  asignar tiendas que ya existen aquí, ver abrirModalAnadirTiendaPlantilla_
 *  en plantilla.js). Crea la ficha en Configuración tiendas (clave, email,
 *  notas, tránsito, límite de palets) sin asignarla todavía a ninguna
 *  ruta/día -- por eso, nada más crearla, aparecerá en la lista como "SIN
 *  USO" hasta que se añada a una ruta desde Rutas y tiendas. */
function abrirModalNuevaTiendaConfig_() {
  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Nueva tienda';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-campo">' +
      '<label for="modal-nueva-tienda-numero">Número de tienda (3 dígitos)</label>' +
      '<input type="text" id="modal-nueva-tienda-numero" inputmode="numeric" maxlength="3" placeholder="Ej: 062">' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label for="modal-nueva-tienda-nombre">Nombre de la tienda</label>' +
      '<input type="text" id="modal-nueva-tienda-nombre" style="text-transform:uppercase;" placeholder="Ej: ISLAZUL">' +
      '<span class="modal-campo-ayuda">Se guardará como "<span id="modal-nueva-tienda-preview">000 - …</span>".</span>' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label for="modal-nueva-tienda-email">Email</label>' +
      '<input type="email" id="modal-nueva-tienda-email" placeholder="tienda@ejemplo.com">' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label for="modal-nueva-tienda-notas">Notas</label>' +
      '<input type="text" id="modal-nueva-tienda-notas" placeholder="Notas libres (opcional)">' +
    '</div>' +
    '<div class="modal-campo-fila-2">' +
      '<div class="modal-campo">' +
        '<label for="modal-nueva-tienda-transito">Tránsito</label>' +
        '<select id="modal-nueva-tienda-transito">' +
          TRANSITO_OPCIONES.map(function (op) {
            return '<option value="' + op.valor + '"' + (op.valor === 1 ? ' selected' : '') + '>' + op.texto + '</option>';
          }).join('') +
        '</select>' +
      '</div>' +
      '<div class="modal-campo">' +
        '<label for="modal-nueva-tienda-limite">Límite de palets</label>' +
        '<input type="text" id="modal-nueva-tienda-limite" inputmode="numeric" placeholder="Ej: 6">' +
      '</div>' +
    '</div>' +
    '<p class="modal-campo-ayuda" style="margin-top:8px;">Esta tienda quedará dada de alta pero "SIN USO" hasta que la añadas a una ruta desde "Rutas y tiendas" (botón "Añadir tienda").</p>';

  const inputNumero = document.getElementById('modal-nueva-tienda-numero');
  const inputNombre = document.getElementById('modal-nueva-tienda-nombre');
  const preview = document.getElementById('modal-nueva-tienda-preview');
  const actualizarPreview_ = function () {
    const num = inputNumero.value.replace(/\D/g, '').slice(0, 3);
    const nom = inputNombre.value.trim().replace(/\s+/g, ' ');
    preview.textContent = (num ? num.padStart(3, '0') : '000') + ' - ' + (nom || '…');
  };
  inputNumero.oninput = function () {
    inputNumero.value = inputNumero.value.replace(/\D/g, '').slice(0, 3);
    actualizarPreview_();
  };
  inputNombre.oninput = function () {
    const pos = inputNombre.selectionStart;
    inputNombre.value = inputNombre.value.toUpperCase();
    inputNombre.setSelectionRange(pos, pos);
    actualizarPreview_();
  };
  actualizarPreview_();

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Crear tienda</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;

  document.getElementById('modal-confirm-btn').onclick = function () {
    const numero = inputNumero.value.replace(/\D/g, '').slice(0, 3);
    if (!numero) { inputNumero.focus(); return; }
    const nombreTienda = inputNombre.value.trim().replace(/\s+/g, ' ').toUpperCase();
    if (!nombreTienda) { inputNombre.focus(); return; }
    const nombre = numero.padStart(3, '0') + ' - ' + nombreTienda;
    const email = document.getElementById('modal-nueva-tienda-email').value.trim();
    const notas = document.getElementById('modal-nueva-tienda-notas').value.trim();
    const transito = Number(document.getElementById('modal-nueva-tienda-transito').value);
    const limiteEl = document.getElementById('modal-nueva-tienda-limite');
    const limite = limiteEl.value.trim();
    if (limite !== '' && isNaN(Number(limite))) { limiteEl.focus(); return; }

    const btnConfirmar = document.getElementById('modal-confirm-btn');
    const avisoPrevio = document.getElementById('modal-nueva-tienda-error');
    if (avisoPrevio) avisoPrevio.remove();
    btnConfirmar.disabled = true;
    btnConfirmar.textContent = 'Creando…';

    llamarApi_('crearTiendaConfig', [nombre, email, notas, transito, limite])
      .then(function () {
        cerrarModal();
        mostrarToast('Tienda creada — todavía SIN USO, añádela a una ruta desde Rutas y tiendas');
        cargarTiendasConfig_();
      })
      .catch(function (err) {
        btnConfirmar.disabled = false;
        btnConfirmar.textContent = 'Crear tienda';
        const aviso = document.createElement('div');
        aviso.id = 'modal-nueva-tienda-error';
        aviso.style.cssText = 'margin-top:12px;font-size:12.5px;color:var(--danger);background:#fceded;border-radius:8px;padding:9px 11px;';
        aviso.textContent = (err && err.message) ? err.message : 'No se ha podido crear la tienda.';
        document.getElementById('modal-custom').appendChild(aviso);
      });
  };
  setTimeout(function () { inputNumero.focus(); }, 50);
}

/** Modal para cambiar el nombre de una tienda desde "Configuración
 *  tiendas". Antes de mostrar el formulario, consulta en cuántos días
 *  (hojas de ruta activas) aparece esa tienda, para avisar de que el
 *  cambio se propagará a todas ellas -- igual que ya pasaba al renombrar
 *  desde "Rutas y tiendas (plantilla)". */
function abrirModalRenombrarTiendaConfig_(claveActual) {
  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-box').classList.add('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Cambiar nombre de tienda';
  document.getElementById('modal-text').style.display = 'block';
  document.getElementById('modal-text').textContent = 'Consultando en cuántos días aparece…';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  // Igual que en "Nueva tienda": número y nombre por separado. Se parte el
  // nombre actual ("033 - PLAZA MAYOR") en sus dos piezas para rellenarlos.
  const partesActual = String(claveActual || '').match(/^\s*(\d+)\s*-\s*(.*)$/);
  const numeroActual = partesActual ? partesActual[1] : '';
  const nombreActual = partesActual ? partesActual[2].trim() : String(claveActual || '').trim();
  custom.innerHTML =
    '<div class="modal-campo">' +
      '<label for="modal-tienda-numero-nuevo">Número de tienda (3 dígitos)</label>' +
      '<input type="text" id="modal-tienda-numero-nuevo" inputmode="numeric" maxlength="3" placeholder="Ej: 062" value="' + escapeAttr(numeroActual) + '">' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label for="modal-tienda-nombre-nuevo">Nombre de la tienda</label>' +
      '<input type="text" id="modal-tienda-nombre-nuevo" style="text-transform:uppercase;" placeholder="Ej: ISLAZUL" value="' + escapeAttr(nombreActual) + '">' +
      '<span class="modal-campo-ayuda">Se guardará como "<span id="modal-tienda-nombre-preview">000 - …</span>".</span>' +
    '</div>';

  const inputNumero = document.getElementById('modal-tienda-numero-nuevo');
  const inputNombre = document.getElementById('modal-tienda-nombre-nuevo');
  const preview = document.getElementById('modal-tienda-nombre-preview');
  const actualizarPreview_ = function () {
    const num = inputNumero.value.replace(/\D/g, '').slice(0, 3);
    const nom = inputNombre.value.trim().replace(/\s+/g, ' ');
    preview.textContent = (num ? num.padStart(3, '0') : '000') + ' - ' + (nom || '…');
  };
  inputNumero.oninput = function () {
    inputNumero.value = inputNumero.value.replace(/\D/g, '').slice(0, 3);
    actualizarPreview_();
  };
  inputNombre.oninput = function () {
    const pos = inputNombre.selectionStart;
    inputNombre.value = inputNombre.value.toUpperCase();
    inputNombre.setSelectionRange(pos, pos);
    actualizarPreview_();
  };
  actualizarPreview_();

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn" disabled>Cambiar nombre</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;

  llamarApi_('aparicionesTiendaConfig', [claveActual])
    .then(function (resultado) {
      const total = (resultado && resultado.total) || 0;
      const dias = (resultado && resultado.dias) || [];
      const ORDEN_DIAS_SEMANA = ['LUNES', 'MARTES', 'MIERCOLES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'SÁBADO', 'DOMINGO'];
      const diasOrdenados = dias.slice().sort(function (a, b) {
        const ia = ORDEN_DIAS_SEMANA.indexOf(String(a).toUpperCase());
        const ib = ORDEN_DIAS_SEMANA.indexOf(String(b).toUpperCase());
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
      document.getElementById('modal-text').textContent = total > 0
        ? 'Esta tienda aparece en los conteos de ' + total + (total === 1 ? ' día' : ' días') +
          (diasOrdenados.length ? ' (' + diasOrdenados.join(', ') + ')' : '') +
          '. Si le cambias el nombre, también se cambiará en todos esos días.'
        : 'Esta tienda no aparece actualmente en ningún día de las hojas de ruta activas.';
      const btn = document.getElementById('modal-confirm-btn');
      if (btn) btn.disabled = false;
    })
    .catch(function (err) {
      document.getElementById('modal-text').textContent = '';
      mostrarErrorServidor(err);
    });

  document.getElementById('modal-confirm-btn').onclick = function () {
    const numero = inputNumero.value.replace(/\D/g, '').slice(0, 3);
    if (!numero) { inputNumero.focus(); return; }
    const nombreTienda = inputNombre.value.trim().replace(/\s+/g, ' ').toUpperCase();
    if (!nombreTienda) { inputNombre.focus(); return; }
    const nombreNuevo = numero.padStart(3, '0') + ' - ' + nombreTienda;
    if (nombreNuevo === claveActual) { cerrarModal(); return; }
    const btn = document.getElementById('modal-confirm-btn');
    btn.disabled = true;
    llamarApi_('renombrarTiendaConfig', [claveActual, nombreNuevo])
      .then(function (resultado) {
        cerrarModal();
        const propagadas = (resultado && resultado.propagadas) || 0;
        mostrarToast('Nombre actualizado' + (propagadas ? ' en ' + propagadas + (propagadas === 1 ? ' sitio' : ' sitios') : ''));
        cargarTiendasConfig_();
      })
      .catch(function (err) { btn.disabled = false; mostrarErrorServidor(err); });
  };
  setTimeout(function () { inputNombre.focus(); inputNombre.select(); }, 50);
}

function confirmarEliminarTiendaConfig_(tienda) {
  const it = TIENDAS_CONFIG_ESTADO.datos.find(function (d) { return d.tienda === tienda; });
  const esSinUso = !it || /^SIN USO/i.test(it.estado || '');
  if (!esSinUso) {
    mostrarToast('No se puede eliminar: esta tienda está activa en el cuadrante de algún día.');
    return;
  }
  appConfirm(
    'Eliminar de la configuración',
    '¿Seguro que quieres eliminar "' + tienda + '" de Config_Tiendas?',
    function () { eliminarTiendaConfig_(tienda); }
  );
}

function eliminarTiendaConfig_(tienda) {
  llamarApi_('eliminarTiendaConfig', [tienda])
    .then(function () {
      mostrarToast('Eliminado');
      cargarTiendasConfig_();
    })
    .catch(mostrarErrorServidor);
}

function sincronizarTiendasDesdeApp_() {
  const btn = document.getElementById('btn-sincronizar-tiendas');
  if (btn) { btn.classList.add('girando'); btn.disabled = true; }
  llamarApi_('sincronizarTiendas', [])
    .then(function (resultado) {
      if (btn) { btn.classList.remove('girando'); btn.disabled = false; }
      const nuevas = (resultado && resultado.nuevas) || [];
      const huerfanas = (resultado && resultado.huerfanas) || [];
      mostrarToast(!nuevas.length && !huerfanas.length
        ? 'Todo al día: no hay cambios'
        : nuevas.length + ' nueva(s), ' + huerfanas.length + ' sin uso');
      cargarTiendasConfig_();
    })
    .catch(function (err) {
      if (btn) { btn.classList.remove('girando'); btn.disabled = false; }
      mostrarErrorServidor(err);
    });
}

/** Campo "Límite especial" (solo lectura, viene de GIDT) de la ficha de
 *  Configuración tiendas. Solo sale si la tienda tiene periodos que aún no
 *  han pasado (it.limitesEspeciales, de get_tiendas_config). Si en GIDT
 *  está apagado, se indica "(desactivado)". */
function htmlLimiteEspecialConfig_(it) {
  const lista = Array.isArray(it.limitesEspeciales) ? it.limitesEspeciales : [];
  if (!lista.length) return '';
  const ddmm = function (iso) { const p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; };
  const texto = lista.map(function (x) { return (x.sin_limite ? 'Sin límite' : x.palets + ' palets') + ' · del ' + ddmm(x.desde) + ' al ' + ddmm(x.hasta); }).join('   ·   ') +
    (it.limiteEspecialActivo ? '' : '   (desactivado)');
  return '<div class="emails-config-campo">' +
      '<label class="limite-especial-label">★ Límite especial <span class="emails-config-gidt-etiqueta"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>Solo lectura · GIDT</span></label>' +
      '<input type="text" class="emails-config-gidt limite-especial-config' + (it.limiteEspecialActivo ? '' : ' desactivado') + '" value="' + escapeAttr(texto) + '" readonly tabindex="-1" aria-readonly="true" title="Solo lectura: viene de GIDT. Entre esas fechas manda sobre cualquier otro límite. Cámbialo allí.">' +
    '</div>';
}

