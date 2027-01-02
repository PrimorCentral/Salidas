/* SALIDAS · js/gestor-observaciones.js — Gestor de observaciones (admin, cualquier día) */

/* ---------------- GESTOR DE OBSERVACIONES (admin, cualquier día) ----------------
 * Permite crear notas generales, notas de agrupación o cierres de tienda
 * para CUALQUIER fecha desde un único modal, sin tener que navegar antes
 * hasta ese día. La lista de agrupaciones/tiendas para buscar se obtiene
 * con getPlantillaDia(dia) (la plantilla de rutas/tiendas de ese día de la
 * semana), NO con getConteoDia(fecha): a diferencia de getConteoDia,
 * getPlantillaDia no depende de la ventana de fechas accesibles (hoy +
 * VENTANA_FUTURO_DIAS_), así que desde aquí se pueden dejar anotaciones
 * para fechas futuras lejanas (festivos, cierres ya conocidos con
 * antelación, etc.) sin que la fecha "parezca" no tener hoja de conteo.
 */
let GESTOR_OBS = { fecha: null, datosDia: null, tipo: 'general', seleccion: null, cargaId: 0 };

/** Nombre de hoja de conteo (LUNES..DOMINGO) para una fecha 'YYYY-MM-DD',
 *  calculado en el propio navegador (espejo de MAPA_DIA_SEMANA / getDay()
 *  del backend) para no depender de getConteoDia. Los 7 días de la semana
 *  tienen hoja propia, así que esto nunca devuelve null. */
const MAPA_DIA_SEMANA_JS_ = { 0: 'DOMINGO', 1: 'LUNES', 2: 'MARTES', 3: 'MIERCOLES', 4: 'JUEVES', 5: 'VIERNES', 6: 'SABADO' };
function diaDesdeFechaJs_(fecha) {
  return MAPA_DIA_SEMANA_JS_[new Date(fecha + 'T12:00:00').getDay()];
}

function abrirGestorObservaciones(fechaInicial) {
  // fechaInicial (opcional): 'yyyy-MM-dd'. Se usa cuando se abre el gestor
  // desde el botón "+" de un día concreto en "Gestión festivos", para que
  // el formulario ya salga con esa fecha puesta en vez de la de hoy.
  // Desde el botón general "Añadir bloqueo / observación" se abre SIN
  // fecha y SIN tipo elegidos (hay que elegirlos). Desde el "+" de un día
  // concreto, la fecha ya viene puesta (es la de ese día).
  const fecha = (typeof fechaInicial === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fechaInicial))
    ? fechaInicial
    : null;
  GESTOR_OBS = { fecha: fecha, datosDia: null, tipo: null, seleccion: null, cargaId: 0, guardando: false, puntual: nuevoEstadoPuntualGestorObs_(), agrp: nuevoEstadoAgrpGestorObs_(), gp: nuevoEstadoGpGestorObs_(), lim: nuevoEstadoLimGestorObs_(), lugar: { agrupacion: null }, bloqAgr: null, fechasNota: null, tiendasConfig: null };

  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('gestor-ancho');
  document.getElementById('modal-box').classList.add('gestor-obs');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Añadir observación';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML = '';
  custom.appendChild(crearFormularioGestorObs_());

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = guardarDesdeGestorObs_;
  montarCabeceraGestorObs_(custom);
  const verLugar = function () {
    const pill = document.querySelector('.gestor-tipo-pill[data-tipo="lugar"]');
    if (!pill) return;
    pill.style.display = '';
    pill.closest('.gestor-tipos-dos').classList.add('con-lugar');
  };
  if (puedeLugarDia_(verLugar)) verLugar();
  puedeOtraSalidaPuntual_(function () { pintarAgrpGestorObs_(); });

  // El botón Guardar solo se enciende cuando todo lo necesario está
  // rellenado. Se revisa tras cualquier cambio dentro del formulario.
  // OJO: #modal-custom es el mismo hueco para TODAS las ventanas de la app,
  // así que estos avisos se enganchan una sola vez (no en cada apertura) y
  // actualizarBotonGuardarGestor_ no hace nada si la ventana abierta no es
  // la de este gestor (si no, apagaba el "Guardar" de otras ventanas, p.ej.
  // Grupos de palets, después de haber usado Bloqueos y cambios).
  if (!custom.dataset.vigiaGestorObs) {
    custom.dataset.vigiaGestorObs = '1';
    // Modificar agrupación puntual: ¿ha tocado algo el usuario?
    ['input', 'change', 'click'].forEach(function (ev) {
      custom.addEventListener(ev, function (e) {
        if (e.isTrusted && GESTOR_OBS.agrpEditar && e.target.closest('#gestor-agrp-campo') && e.target.id !== 'gestor-agrp-buscar' &&
            (ev !== 'click' || e.target.closest('.modal-plantilla-tienda-item, #gestor-agrp-marcar-todas, #gestor-agrp-desmarcar-todas, .gestor-tipo-pill'))) GESTOR_OBS.agrpTocada = true;
      });
    });
    ['input', 'change', 'click'].forEach(function (ev) {
      custom.addEventListener(ev, function () { setTimeout(actualizarBotonGuardarGestor_, 0); });
    });
  }
  actualizarFormularioSegunTipo_();
  if (GESTOR_OBS.fecha) cargarDatosDiaGestorObs_(GESTOR_OBS.fecha);
}

function crearFormularioGestorObs_() {
  const wrap = document.createElement('div');
  wrap.className = 'gestor-form';
  // En "Cambio puntual" el modal se ensancha y se reparte en dos columnas
  // (izquierda: fecha, tipo, tiendas y destino; derecha: por dónde sale,
  // naves de cada agrupación y plazo) para que no crezca tanto en altura.
  // En el resto de tipos las columnas no se notan (display: contents).
  wrap.innerHTML =
    '<div class="gestor-col gestor-col-izq">' +
    '<div class="gestor-campo" id="gestor-fecha-campo"' + (GESTOR_OBS.fecha ? ' style="display:none;"' : '') + '>' +
      '<label>Fecha</label>' +
      '<div class="gestor-fecha-wrap' + (GESTOR_OBS.fecha ? '' : ' vacia') + '" id="gestor-fecha-wrap">' +
        '<input type="date" id="gestor-fecha" value="' + (GESTOR_OBS.fecha || '') + '">' +
        '<span class="gestor-fecha-placeholder">Selecciona una fecha</span>' +
      '</div>' +
    '</div>' +
    '<div class="gestor-campo">' +
      '<div class="gestor-tipos-dos">' +
        '<div class="gestor-tipos-avisos"><label>Avisos</label>' +
          '<div class="gestor-tipo-pills gestor-tipo-principal">' +
          '<button type="button" class="gestor-tipo-pill" data-tipo="general">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></svg>' +
            '<span class="gestor-tipo-txt"><span>Nota del día</span><small>Sale en todas las agrupaciones</small></span></button>' +
          '<button type="button" class="gestor-tipo-pill" data-tipo="agrupacion">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>' +
            '<span class="gestor-tipo-txt"><span>Nota de agrupación</span><small>Fechas de entrega y avisos de una agrupación</small></span></button>' +
          '</div></div>' +
        '<div class="gestor-tipos-cambios"><label>Cambios de ese día</label>' +
          '<div class="gestor-tipo-pills gestor-tipo-principal">' +
          '<button type="button" class="gestor-tipo-pill" data-tipo="cambio">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>' +
            '<span class="gestor-tipo-txt"><span>Cambio puntual</span><small>La tienda sale por otra agrupación o por las dos</small></span></button>' +
          // Oculto hasta saber que el servidor lo admite (ver puedeLugarDia_).
          '<button type="button" class="gestor-tipo-pill" data-tipo="lugar" style="display:none;">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>' +
            '<span class="gestor-tipo-txt"><span>Hora y lugar</span><small>Carga a otra hora o en otra nave, solo ese día</small></span></button>' +
          '<button type="button" class="gestor-tipo-pill" data-tipo="cierre">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="10" width="18" height="11" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3"/></svg>' +
            '<span class="gestor-tipo-txt"><span>Bloquear tienda</span><small>Esa tienda no se cuenta ese día</small></span></button>' +
          '<button type="button" class="gestor-tipo-pill" data-tipo="bloqagr">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="13" y="16.5" width="9" height="6" rx="1.2"/><path d="M15 16.5V15a2.5 2.5 0 0 1 5 0v1.5"/></svg>' +
            '<span class="gestor-tipo-txt"><span>Bloquear agrupación</span><small>Todas sus tiendas de una vez, solo ese día</small></span></button>' +
          '<button type="button" class="gestor-tipo-pill" data-tipo="limites">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21h16M6 17h12M8 13h8"/><path d="M12 9V2M9 5l3-3 3 3"/></svg>' +
            '<span class="gestor-tipo-txt"><span>Límite de palets</span><small>Otro límite para una tienda, solo ese día</small></span></button>' +
          '<button type="button" class="gestor-tipo-pill" data-tipo="puntual">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1.6-5h14.8L21 9"/><path d="M3 9h18"/><path d="M4.5 9v11h15V9"/><path d="M9.5 20v-6h5v6"/></svg>' +
            '<span class="gestor-tipo-txt"><span>Tienda puntual</span><small>Añadir una tienda que ese día no sale</small></span></button>' +
          '<button type="button" class="gestor-tipo-pill" data-tipo="agrpuntual">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/></svg>' +
            '<span class="gestor-tipo-txt"><span>Agrupación puntual</span><small>Una que ese día no sale, o la misma a otra hora o en otra nave</small></span></button>' +
          '<button type="button" class="gestor-tipo-pill" data-tipo="grupos">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="7" rx="1.5"/><rect x="3" y="14" width="18" height="7" rx="1.5"/></svg>' +
            '<span class="gestor-tipo-txt"><span>Grupos de palets</span><small>Cambiar los grupos, solo ese día</small></span></button>' +
          '</div></div>' +
      '</div>' +
      '<div class="gestor-aviso" id="gestor-aviso-dia" style="display:none;margin-top:8px;">Ese día de la semana no tiene hoja de conteo: solo se puede añadir una nota general.</div>' +
    '</div>' +
    '<div class="gestor-campo" id="gestor-busqueda-campo" style="display:none;">' +
      '<label id="gestor-busqueda-label">Agrupación</label>' +
      '<div class="gestor-busqueda-wrap">' +
        '<input type="text" id="gestor-busqueda" placeholder="Escribe para buscar…" autocomplete="off">' +
        '<button type="button" class="gestor-busqueda-clear" id="gestor-busqueda-clear" title="Limpiar búsqueda">×</button>' +
        '<div class="gestor-busqueda-resultados" id="gestor-busqueda-resultados" style="display:none;"></div>' +
      '</div>' +
      '<div class="gestor-campo-ayuda" id="gestor-busqueda-ayuda" style="display:none;">Puedes marcar varias tiendas: se guardará un bloqueo para cada una.</div>' +
      '<div id="gestor-seleccion-actual" style="margin-top:10px;"></div>' +
    '</div>' +
    '<div class="gestor-campo" id="gestor-destino-campo" style="display:none;">' +
      '<label>Agrupación destino</label>' +
      '<select id="gestor-destino-select"></select>' +
      '<div class="gestor-campo-ayuda" id="gestor-destino-ayuda"></div>' +
    '</div>' +
    // Plazo de entrega: en la columna izquierda (debajo de la agrupación
    // destino) para que la derecha quepa sin scroll con las casillas especiales.
    '<div class="gestor-campo" id="gestor-transito-campo" style="display:none;">' +
      '<label>Plazo de entrega para este cambio</label>' +
      '<div class="gestor-tipo-pills">' +
        '<button type="button" class="gestor-tipo-pill gestor-transito-pill activa" data-opcion="actual">Mantener el plazo actual de la tienda</button>' +
        '<button type="button" class="gestor-tipo-pill gestor-transito-pill" data-opcion="nuevo">Usar un plazo distinto solo para este cambio</button>' +
      '</div>' +
      '<select id="gestor-transito-select" style="display:none;margin-top:8px;"></select>' +
      '<div class="gestor-campo-ayuda">Por si la agencia por la que sale hoy no sirve en el mismo plazo que la habitual. No cambia el plazo normal de la tienda, solo el de este envío puntual.</div>' +
    '</div>' +
    // "Tienda puntual": una tienda que ese día no sale por ninguna
    // agrupación y se añade solo para esa fecha. Mismo listado que "Añadir
    // tienda" de un conteo especial (Rutas y tiendas).
    '<div class="gestor-campo gestor-puntual" id="gestor-puntual-campo" style="display:none;">' +
      '<div class="gestor-aviso" id="gestor-puntual-aviso" style="display:none;"></div>' +
      '<div id="gestor-puntual-cuerpo">' +
        '<label for="gestor-puntual-agrupacion">Agrupación por la que sale</label>' +
        '<select id="gestor-puntual-agrupacion"></select>' +
        '<div id="gestor-puntual-resto" style="display:none;">' +
          '<label for="gestor-puntual-buscar" class="gestor-puntual-sublabel">Tiendas</label>' +
          '<input type="text" id="gestor-puntual-buscar" placeholder="Buscar por número o nombre…" autocomplete="off">' +
          '<div class="modal-plantilla-marcar">' +
            '<button type="button" class="modal-link-btn" id="gestor-puntual-marcar-todas">Marcar todas</button>' +
            '<button type="button" class="modal-link-btn" id="gestor-puntual-desmarcar-todas">Desmarcar todas</button>' +
            '<button type="button" class="modal-link-btn modal-plantilla-ver-todas" id="gestor-puntual-ver-todas">Ver todas las tiendas</button>' +
          '</div>' +
          '<div class="modal-plantilla-lista-tiendas gestor-puntual-lista" id="gestor-puntual-lista"></div>' +
          '<div class="gestor-campo-ayuda" id="gestor-puntual-ayuda-lista"></div>' +
          '<label class="gestor-puntual-sublabel">Límite de palets</label>' +
          '<div class="plantilla-caja-limite" id="gestor-puntual-lim-general"><span class="modal-campo-ayuda" style="margin:0">Elige primero la tienda.</span></div>' +
          '<button type="button" class="modal-link-btn" id="gestor-puntual-lim-toggle" style="margin-top:6px;font-size:12.5px;">Poner un límite distinto solo para este día…</button>' +
          '<input type="text" id="gestor-puntual-lim" inputmode="numeric" placeholder="Límite solo para este día" style="display:none;margin-top:6px;">' +
          '<div class="plantilla-anadir-colocar gestor-puntual-colocar">' +
            '<div class="modal-campo">' +
              '<label for="gestor-puntual-pos">Posición en la agrupación</label>' +
              '<select id="gestor-puntual-pos"></select>' +
            '</div>' +
            '<div class="modal-campo">' +
              '<label for="gestor-puntual-grupo">Grupo de palets</label>' +
              '<select id="gestor-puntual-grupo"></select>' +
            '</div>' +
          '</div>' +
          // Grupo de palets nuevo solo para este día.
          '<div class="plantilla-anadir-colocar gestor-puntual-grupo-nuevo" id="gestor-puntual-grupo-nuevo" style="display:none;">' +
            '<div class="modal-campo">' +
              '<label for="gestor-puntual-gn-texto">Nombre del grupo nuevo (opcional)</label>' +
              '<input type="text" id="gestor-puntual-gn-texto" placeholder="Ej. 8P MAX. - CARGA EN GAITE" autocomplete="off">' +
            '</div>' +
            '<div class="modal-campo">' +
              '<label for="gestor-puntual-gn-limite">Límite de palets del grupo</label>' +
              '<input type="text" id="gestor-puntual-gn-limite" inputmode="numeric" placeholder="Ej. 8" autocomplete="off">' +
            '</div>' +
          '</div>' +
          '<div class="gestor-campo-ayuda">Solo para este día: la plantilla de Rutas y tiendas no cambia. La tienda sale con las casillas 60, PTA y CARTAMA abiertas y sus palets cuentan para el límite del grupo.</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    // "Agrupación puntual": una agrupación que ese día no sale se añade
    // solo para esa fecha (copiada de la misma agrupación en otro día),
    // con las tiendas que se elijan.
    '<div class="gestor-campo gestor-puntual gestor-agrp" id="gestor-agrp-campo" style="display:none;">' +
      '<div class="gestor-aviso" id="gestor-agrp-aviso" style="display:none;"></div>' +
      '<div id="gestor-agrp-cuerpo">' +
        '<label for="gestor-agrp-agrupacion">Agrupación que se añade ese día</label>' +
        '<select id="gestor-agrp-agrupacion"></select>' +
        '<div class="gestor-campo-ayuda" id="gestor-agrp-ayuda-agr"></div>' +
        // Otra salida de una agrupación que ya está ese día: otra hora u otra nave.
        '<div id="gestor-agrp-lugar" style="display:none;"></div>' +
        '<div id="gestor-agrp-resto" style="display:none;">' +
          '<label for="gestor-agrp-buscar" class="gestor-puntual-sublabel">Tiendas</label>' +
          '<input type="text" id="gestor-agrp-buscar" placeholder="Buscar por número o nombre…" autocomplete="off">' +
          '<div class="modal-plantilla-marcar">' +
            '<button type="button" class="modal-link-btn" id="gestor-agrp-marcar-todas">Marcar todas</button>' +
            '<button type="button" class="modal-link-btn" id="gestor-agrp-desmarcar-todas">Desmarcar todas</button>' +
            '<button type="button" class="modal-link-btn modal-plantilla-ver-todas" id="gestor-agrp-ver-todas">Ver todas las tiendas</button>' +
          '</div>' +
          '<div class="modal-plantilla-lista-tiendas gestor-puntual-lista" id="gestor-agrp-lista"></div>' +
          '<div class="gestor-campo-ayuda" id="gestor-agrp-ayuda-lista"></div>' +
          '<div class="gestor-agrp-conflictos" id="gestor-agrp-conflictos" style="display:none;"></div>' +
          '<label for="gestor-agrp-pos" class="gestor-puntual-sublabel">Posición en el conteo</label>' +
          '<select id="gestor-agrp-pos"></select>' +
          '<label for="gestor-agrp-grupo" class="gestor-puntual-sublabel">Grupo de palets de las tiendas</label>' +
          '<select id="gestor-agrp-grupo"></select>' +
          '<div class="plantilla-anadir-colocar gestor-puntual-grupo-nuevo" id="gestor-agrp-grupo-nuevo" style="display:none;">' +
            '<div class="modal-campo">' +
              '<label for="gestor-agrp-gn-texto">Nombre del grupo nuevo (opcional)</label>' +
              '<input type="text" id="gestor-agrp-gn-texto" placeholder="Ej. 1 CAMIÓN 8 PALETS" autocomplete="off">' +
            '</div>' +
            '<div class="modal-campo">' +
              '<label for="gestor-agrp-gn-limite">Límite de palets del grupo</label>' +
              '<input type="text" id="gestor-agrp-gn-limite" inputmode="numeric" placeholder="Ej. 8" autocomplete="off">' +
            '</div>' +
          '</div>' +
          '<div class="gestor-campo-ayuda">Solo para este día: la plantilla de Rutas y tiendas no cambia. Se copian de la agrupación su agencia, notas de carga y grupos de palets, y el límite de cada tienda.</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    // "Grupos de palets": los grupos de palets de una agrupación cambiados
    // solo para esa fecha (misma ventana que en Rutas y tiendas), sin tocar
    // la plantilla. Incluye las tiendas puntuales y los cambios puntuales.
    '<div class="gestor-campo gestor-gp" id="gestor-gp-campo" style="display:none;">' +
      '<label for="gestor-gp-agrupacion">Agrupación</label>' +
      '<select id="gestor-gp-agrupacion"></select>' +
      '<div class="gestor-aviso" id="gestor-gp-aviso" style="display:none;margin-top:10px;"></div>' +
      '<div id="gestor-gp-editor"></div>' +
    '</div>' +
    // "Bloquear agrupación": todas sus tiendas con el mismo motivo.
    '<div class="gestor-campo" id="gestor-bloqagr-campo" style="display:none;">' +
      '<label for="gestor-bloqagr-agrupacion">Agrupación</label>' +
      '<select id="gestor-bloqagr-agrupacion"></select>' +
      '<div id="gestor-bloqagr-info"></div>' +
    '</div>' +
    // "Hora y lugar": dónde y a qué hora carga una agrupación solo ese día.
    '<div class="gestor-campo gestor-lugar" id="gestor-lugar-campo" style="display:none;">' +
      '<label for="gestor-lugar-agrupacion">Agrupación</label>' +
      '<select id="gestor-lugar-agrupacion"></select>' +
      '<div class="gestor-aviso" id="gestor-lugar-aviso" style="display:none;margin-top:10px;"></div>' +
      '<div id="gestor-lugar-editor"></div>' +
    '</div>' +
    // "Límite de palets": el límite de algunas tiendas cambiado solo para
    // esa fecha (un número o sin límite). El de siempre no cambia.
    '<div class="gestor-campo gestor-lim" id="gestor-lim-campo" style="display:none;">' +
      '<label for="gestor-lim-agrupacion">Agrupación</label>' +
      '<select id="gestor-lim-agrupacion"></select>' +
      '<div class="gestor-aviso" id="gestor-lim-aviso" style="display:none;margin-top:10px;"></div>' +
      '<div id="gestor-lim-editor"></div>' +
    '</div>' +
    '<div class="gestor-campo" id="gestor-aviso-error-campo">' +
      '<div class="gestor-aviso-error" id="gestor-aviso-error">' +
        '<span id="gestor-aviso-error-texto"></span>' +
        '<button type="button" id="gestor-reintentar">Reintentar</button>' +
      '</div>' +
    '</div>' +
    // Fechas de entrega (nota de agrupación) y frases rápidas: solo
    // escriben en la nota de abajo; no mandan ningún aviso.
    '<div class="gestor-campo" id="gestor-fechas-campo" style="display:none;"></div>' +
    '<div class="gestor-campo" id="gestor-frases-campo" style="display:none;"></div>' +
    '<div class="gestor-campo">' +
      '<label id="gestor-texto-label">Nota</label>' +
      '<textarea id="gestor-texto" placeholder="Escribe la nota general del día…"></textarea>' +
    '</div>' +
    '</div>' +
    '<div class="gestor-col gestor-col-der">' +
    '<div class="gestor-der-vacio" id="gestor-der-vacio" style="display:none;">Marca la tienda y elige la agrupación destino para decidir por dónde sale.</div>' +
    '<div class="gestor-campo" id="gestor-modo-campo" style="display:none;">' +
      '<label>¿Por dónde sale ese día?</label>' +
      '<div class="gestor-tipo-pills gestor-pills-2">' +
        '<button type="button" class="gestor-tipo-pill gestor-modo-pill activa" data-modo="mover">Solo por la agrupación destino</button>' +
        '<button type="button" class="gestor-tipo-pill gestor-modo-pill" data-modo="doble">Por las dos agrupaciones (doble salida)</button>' +
      '</div>' +
      '<div id="gestor-doble-campos" style="display:none;margin-top:16px;">' +
        '<label id="gestor-doble-label">Naves en la agrupación destino</label>' +
        '<div class="gestor-tipo-pills gestor-pills-3">' +
          '<button type="button" class="gestor-tipo-pill gestor-campo-pill" data-campo="c60">60 · GAITE</button>' +
          '<button type="button" class="gestor-tipo-pill gestor-campo-pill" data-campo="pta">PTA</button>' +
          '<button type="button" class="gestor-tipo-pill gestor-campo-pill" data-campo="cart">CARTAMA</button>' +
        '</div>' +
        '<label id="gestor-doble-label-origen" style="margin-top:14px;">Naves en la agrupación de siempre</label>' +
        '<div class="gestor-tipo-pills gestor-pills-3">' +
          '<button type="button" class="gestor-tipo-pill gestor-origen-pill" data-campo="c60">60 · GAITE</button>' +
          '<button type="button" class="gestor-tipo-pill gestor-origen-pill" data-campo="pta">PTA</button>' +
          '<button type="button" class="gestor-tipo-pill gestor-origen-pill" data-campo="cart">CARTAMA</button>' +
        '</div>' +
        '<div class="gestor-campo-ayuda" id="gestor-doble-ayuda-origen"></div>' +
        // Casillas especiales (PESO, C.EXPRESS, VIERNES, DOMINGO, SOBRESTOCK)
        // de la agrupación de siempre: quién las pone ese día.
        '<div class="gestor-extras" id="gestor-extras" style="display:none;"></div>' +
        '<div class="gestor-doble-resumen" id="gestor-doble-resumen" style="display:none;"></div>' +

        '<div class="gestor-campo-ayuda" id="gestor-doble-ayuda"></div>' +
      '</div>' +
    '</div>' +
    '</div>' +
    '<div class="gestor-loading-overlay" id="gestor-loading-overlay">' +
      '<div class="gestor-spinner"></div>' +
      '<div class="gestor-loading-texto">Cargando agrupaciones de ese día…</div>' +
    '</div>';

  wrap.querySelector('#gestor-fecha').addEventListener('change', function (e) {
    wrap.querySelector('#gestor-fecha-wrap').classList.toggle('vacia', !e.target.value);
    if (!e.target.value) {
      GESTOR_OBS.fecha = null;
      GESTOR_OBS.datosDia = null;
      actualizarBotonGuardarGestor_();
      return;
    }
    GESTOR_OBS.fecha = e.target.value;
    GESTOR_OBS.datosDia = null;
    GESTOR_OBS.seleccion = GESTOR_OBS.tipo === 'cierre' ? [] : (GESTOR_OBS.tipo === 'cambio' ? nuevaSeleccionCambioGestorObs_() : null);
    GESTOR_OBS.puntual = nuevoEstadoPuntualGestorObs_();
    GESTOR_OBS.agrp = nuevoEstadoAgrpGestorObs_();
    GESTOR_OBS.gp = nuevoEstadoGpGestorObs_();
    GESTOR_OBS.lim = nuevoEstadoLimGestorObs_();
    GESTOR_OBS.lugar = { agrupacion: null };
    GESTOR_OBS.bloqAgr = null;
    document.getElementById('gestor-busqueda').value = '';
    const btnLimpiar = document.getElementById('gestor-busqueda-clear');
    if (btnLimpiar) btnLimpiar.classList.remove('visible');
    actualizarSeleccionGestorObs_();
    cargarDatosDiaGestorObs_(GESTOR_OBS.fecha);
  });

  wrap.querySelector('#gestor-reintentar').addEventListener('click', function () {
    cargarDatosDiaGestorObs_(GESTOR_OBS.fecha);
  });

  // Fuerza mayúsculas mientras se escribe la nota/motivo (vale para los 3
  // tipos: nota del día, nota de agrupación y motivo de cierre, ya que
  // comparten el mismo textarea #gestor-texto). Se conserva la posición del
  // cursor para que no "salte" al final en cada pulsación.
  wrap.querySelector('#gestor-texto').addEventListener('input', function (e) {
    const el = e.target;
    const inicio = el.selectionStart;
    const fin = el.selectionEnd;
    el.value = el.value.toUpperCase();
    el.setSelectionRange(inicio, fin);
  });

  wrap.querySelectorAll('.gestor-tipo-pill[data-tipo]').forEach(function (btn) {
    btn.onclick = function () {
      if (btn.disabled) return;
      // Conteo especial: estos tipos se hacen directamente en Rutas y
      // tiendas del conteo especial; se avisa encima y no se cambia de tipo.
      if (btn.classList.contains('bloq-especial')) {
        mostrarAvisoEspecialGestorObs_(btn.getAttribute('data-tipo'));
        return;
      }
      wrap.querySelectorAll('.gestor-tipo-pill[data-tipo]').forEach(function (b) { b.classList.remove('activa'); });
      btn.classList.add('activa');
      GESTOR_OBS.tipo = btn.getAttribute('data-tipo');
      GESTOR_OBS.seleccion = GESTOR_OBS.tipo === 'cierre'
        ? []
        : (GESTOR_OBS.tipo === 'cambio' ? nuevaSeleccionCambioGestorObs_() : null);
      GESTOR_OBS.puntual = nuevoEstadoPuntualGestorObs_();
      GESTOR_OBS.agrp = nuevoEstadoAgrpGestorObs_();
      GESTOR_OBS.gp = nuevoEstadoGpGestorObs_(GESTOR_OBS.gpEditar);
      GESTOR_OBS.gpEditar = null;
      GESTOR_OBS.lim = nuevoEstadoLimGestorObs_(GESTOR_OBS.limEditar);
      GESTOR_OBS.limEditar = null;
      GESTOR_OBS.lugar = { agrupacion: GESTOR_OBS.lugarEditar || null };
      GESTOR_OBS.bloqAgr = null;
      document.getElementById('gestor-busqueda').value = '';
      const btnLimpiar = document.getElementById('gestor-busqueda-clear');
      if (btnLimpiar) btnLimpiar.classList.remove('visible');
      actualizarFormularioSegunTipo_();
    };
  });

  // Opciones de plazo (24h..120h) para el paso 3 de "Cambio puntual": se
  // reutiliza TRANSITO_OPCIONES, la misma lista que en Configuración de
  // tiendas, para que ambos sitios ofrezcan siempre los mismos valores.
  const selectTransito = wrap.querySelector('#gestor-transito-select');
  selectTransito.innerHTML = TRANSITO_OPCIONES.map(function (op) {
    return '<option value="' + op.valor + '">' + op.texto + '</option>';
  }).join('');
  selectTransito.addEventListener('change', function () {
    const sel = GESTOR_OBS.seleccion || {};
    sel.transitoOverride = Number(selectTransito.value);
    GESTOR_OBS.seleccion = sel;
  });

  wrap.querySelectorAll('.gestor-transito-pill').forEach(function (btn) {
    btn.onclick = function () {
      wrap.querySelectorAll('.gestor-transito-pill').forEach(function (b) { b.classList.remove('activa'); });
      btn.classList.add('activa');
      const sel = GESTOR_OBS.seleccion || {};
      if (btn.getAttribute('data-opcion') === 'nuevo') {
        sel.transitoOverride = Number(selectTransito.value) || (sel.origenes && sel.origenes[0] && sel.origenes[0].transito) || 1;
        selectTransito.value = String(sel.transitoOverride);
        selectTransito.style.display = '';
      } else {
        sel.transitoOverride = null;
        selectTransito.style.display = 'none';
      }
      GESTOR_OBS.seleccion = sel;
    };
  });

  // "¿Por dónde sale?": solo por la agrupación destino (cambio de siempre)
  // o por las dos a la vez (doble salida), eligiendo qué columnas rellena
  // la agrupación destino.
  wrap.querySelectorAll('.gestor-modo-pill').forEach(function (btn) {
    btn.onclick = function () {
      const sel = GESTOR_OBS.seleccion || nuevaSeleccionCambioGestorObs_();
      sel.modo = btn.getAttribute('data-modo');
      GESTOR_OBS.seleccion = sel;
      actualizarSeccionModoGestorObs_();
    };
  });
  wrap.querySelectorAll('.gestor-campo-pill').forEach(function (btn) {
    btn.onclick = function () {
      const sel = GESTOR_OBS.seleccion || nuevaSeleccionCambioGestorObs_();
      const campo = btn.getAttribute('data-campo');
      sel.campos = sel.campos || [];
      const pos = sel.campos.indexOf(campo);
      if (pos === -1) sel.campos.push(campo);
      else {
        sel.campos.splice(pos, 1);
        // Si deja de salir por la destino, ya no puede estar "en las dos".
        sel.compartidos = (sel.compartidos || []).filter(function (c) { return c !== campo; });
      }
      GESTOR_OBS.seleccion = sel;
      actualizarSeccionModoGestorObs_();
    };
  });
  // Fila de la agrupación de siempre: las naves que no van por la destino
  // salen siempre por aquí (fijas); las que sí van por la destino se pueden
  // marcar también aquí para que salgan por las dos (casilla compartida:
  // cada agencia pone su propio número de palets de esa nave).
  wrap.querySelectorAll('.gestor-origen-pill').forEach(function (btn) {
    btn.onclick = function () {
      const sel = GESTOR_OBS.seleccion || nuevaSeleccionCambioGestorObs_();
      const campo = btn.getAttribute('data-campo');
      if ((sel.campos || []).indexOf(campo) === -1) return; // fija: siempre sale por la de siempre
      sel.compartidos = sel.compartidos || [];
      const pos = sel.compartidos.indexOf(campo);
      if (pos === -1) sel.compartidos.push(campo);
      else sel.compartidos.splice(pos, 1);
      GESTOR_OBS.seleccion = sel;
      actualizarSeccionModoGestorObs_();
    };
  });

  // Casillas especiales: «En <destino>» / «En <de siempre>» / «Bloqueado ese día».
  wrap.querySelector('#gestor-extras').addEventListener('click', function (e) {
    const btn = e.target.closest('.gestor-extra-pill');
    if (!btn) return;
    const sel = GESTOR_OBS.seleccion || nuevaSeleccionCambioGestorObs_();
    sel.extras = sel.extras || {};
    sel.extras[btn.getAttribute('data-extra')] = btn.getAttribute('data-valor');
    GESTOR_OBS.seleccion = sel;
    actualizarSeccionModoGestorObs_();
  });

  wrap.querySelector('#gestor-destino-select').addEventListener('change', function (e) {
    const sel = GESTOR_OBS.seleccion || nuevaSeleccionCambioGestorObs_();
    sel.destino = e.target.value || null;
    GESTOR_OBS.seleccion = sel;
    actualizarSeccionTransitoGestorObs_();
  });

  const inputBusqueda = wrap.querySelector('#gestor-busqueda');
  const btnLimpiarBusqueda = wrap.querySelector('#gestor-busqueda-clear');
  inputBusqueda.addEventListener('input', function () {
    // Todo en MAYÚSCULAS, también lo que se escribe para buscar (la
    // búsqueda no distingue mayúsculas, así que no cambia los resultados).
    const ini = inputBusqueda.selectionStart, fin = inputBusqueda.selectionEnd;
    inputBusqueda.value = inputBusqueda.value.toUpperCase();
    inputBusqueda.setSelectionRange(ini, fin);
    // En "Cerrar tienda" se puede elegir varias tiendas: escribir para buscar
    // la siguiente no debe borrar las que ya se marcaron. En "Nota de
    // agrupación" solo hay una elegida a la vez, así que escribir sí la
    // sustituye (se está buscando otra distinta).
    if (GESTOR_OBS.tipo !== 'cierre' && GESTOR_OBS.tipo !== 'cambio') GESTOR_OBS.seleccion = null;
    btnLimpiarBusqueda.classList.toggle('visible', !!inputBusqueda.value);
    actualizarSeleccionGestorObs_();
    renderResultadosBusquedaGestorObs_(inputBusqueda.value);
  });
  inputBusqueda.addEventListener('focus', function () {
    renderResultadosBusquedaGestorObs_(inputBusqueda.value);
  });
  btnLimpiarBusqueda.addEventListener('click', function () {
    inputBusqueda.value = '';
    btnLimpiarBusqueda.classList.remove('visible');
    if (GESTOR_OBS.tipo !== 'cierre' && GESTOR_OBS.tipo !== 'cambio') GESTOR_OBS.seleccion = null;
    actualizarSeleccionGestorObs_();
    renderResultadosBusquedaGestorObs_('');
    inputBusqueda.focus();
  });

  conectarControlesPuntualGestorObs_(wrap);
  conectarControlesAgrpGestorObs_(wrap);
  conectarControlesGpGestorObs_(wrap);
  wrap.querySelector('#gestor-bloqagr-agrupacion').addEventListener('change', function (e) {
    GESTOR_OBS.bloqAgr = e.target.value ? { agrupacion: e.target.value, tiendas: [] } : null;
    pintarBloqAgrGestorObs_();
    actualizarBotonGuardarGestor_();
  });
  wrap.querySelector('#gestor-lugar-agrupacion').addEventListener('change', function (e) {
    GESTOR_OBS.lugar = { agrupacion: e.target.value || null };
    pintarLugarGestorObs_();
    actualizarBotonGuardarGestor_();
  });
  wrap.querySelector('#gestor-lim-agrupacion').addEventListener('change', function (e) {
    GESTOR_OBS.lim = nuevoEstadoLimGestorObs_(e.target.value || null);
    pintarLimGestorObs_();
    actualizarBotonGuardarGestor_();
  });

  return wrap;
}

/** Ajusta el formulario (buscador visible/oculto, etiquetas) según el tipo elegido. */
function actualizarFormularioSegunTipo_() {
  const campoBusqueda = document.getElementById('gestor-busqueda-campo');
  const label = document.getElementById('gestor-busqueda-label');
  const ayuda = document.getElementById('gestor-busqueda-ayuda');
  const textoLabel = document.getElementById('gestor-texto-label');
  const textoArea = document.getElementById('gestor-texto');
  const inputBusqueda = document.getElementById('gestor-busqueda');
  if (!campoBusqueda) return;

  const campoTexto = textoArea.closest('.gestor-campo');
  if (campoTexto) campoTexto.style.display = '';

  // Modal ancho en dos columnas solo en "Cambio puntual".
  const esCambio = GESTOR_OBS.tipo === 'cambio';
  const caja = document.getElementById('modal-box');
  if (caja) caja.classList.toggle('gestor-ancho', esCambio);
  const form = campoBusqueda.closest('.gestor-form');
  if (form) form.classList.toggle('gestor-form-cambio', esCambio);
  // Sin tipo elegido, los tipos salen en grande y con una explicación.
  if (form) form.classList.toggle('gestor-sin-tipo', !GESTOR_OBS.tipo);
  const vacioDer = document.getElementById('gestor-der-vacio');
  if (vacioDer) vacioDer.style.display = 'none';
  // "Tienda puntual": modal ancho (la lista de tiendas va en columnas),
  // pero en una sola columna.
  const esPuntual = GESTOR_OBS.tipo === 'puntual';
  if (caja && esPuntual) caja.classList.add('gestor-ancho');
  if (form) form.classList.toggle('gestor-form-puntual', esPuntual);
  const campoPuntual = document.getElementById('gestor-puntual-campo');
  if (campoPuntual) campoPuntual.style.display = esPuntual ? '' : 'none';
  // "Agrupación puntual": igual que "Tienda puntual" (modal ancho, lista en columnas).
  const esAgrp = GESTOR_OBS.tipo === 'agrpuntual';
  if (caja && esAgrp) caja.classList.add('gestor-ancho');
  const campoAgrp = document.getElementById('gestor-agrp-campo');
  if (campoAgrp) campoAgrp.style.display = esAgrp ? '' : 'none';
  // "Grupos de palets": modal más ancho (dos columnas: grupos y tiendas sin grupo).
  const esGp = GESTOR_OBS.tipo === 'grupos';
  if (caja && esGp) caja.classList.add('gestor-ancho');
  if (caja) caja.classList.toggle('gestor-gp-ancho', esGp);
  const campoGp = document.getElementById('gestor-gp-campo');
  if (campoGp) campoGp.style.display = esGp ? '' : 'none';
  const campoLim = document.getElementById('gestor-lim-campo');
  if (campoLim) campoLim.style.display = GESTOR_OBS.tipo === 'limites' ? '' : 'none';
  const campoLugar = document.getElementById('gestor-lugar-campo');
  if (campoLugar) campoLugar.style.display = GESTOR_OBS.tipo === 'lugar' ? '' : 'none';
  const campoBloqAgr = document.getElementById('gestor-bloqagr-campo');
  if (campoBloqAgr) campoBloqAgr.style.display = GESTOR_OBS.tipo === 'bloqagr' ? '' : 'none';
  pintarFrasesGestorObs_();

  if (!GESTOR_OBS.tipo) {
    // Aún no se ha elegido tipo: solo se ven Fecha y Tipo.
    campoBusqueda.style.display = 'none';
    ayuda.style.display = 'none';
    if (campoTexto) campoTexto.style.display = 'none';
  } else if (GESTOR_OBS.tipo === 'general') {
    campoBusqueda.style.display = 'none';
    ayuda.style.display = 'none';
    textoLabel.textContent = 'Nota';
    textoArea.placeholder = 'Escribe la nota general del día…';
  } else if (GESTOR_OBS.tipo === 'agrupacion') {
    campoBusqueda.style.display = 'block';
    ayuda.style.display = 'none';
    label.textContent = 'Agrupación';
    inputBusqueda.placeholder = 'Busca una agrupación…';
    textoLabel.textContent = 'Nota';
    textoArea.placeholder = 'Escribe la nota para esta agrupación…';
  } else if (GESTOR_OBS.tipo === 'puntual') {
    campoBusqueda.style.display = 'none';
    ayuda.style.display = 'none';
    if (campoTexto) campoTexto.style.display = 'none';
    pintarPuntualGestorObs_();
  } else if (GESTOR_OBS.tipo === 'agrpuntual') {
    campoBusqueda.style.display = 'none';
    ayuda.style.display = 'none';
    if (campoTexto) campoTexto.style.display = 'none';
    pintarAgrpGestorObs_();
  } else if (GESTOR_OBS.tipo === 'grupos') {
    campoBusqueda.style.display = 'none';
    ayuda.style.display = 'none';
    if (campoTexto) campoTexto.style.display = 'none';
    pintarGpGestorObs_();
  } else if (GESTOR_OBS.tipo === 'bloqagr') {
    campoBusqueda.style.display = 'none';
    ayuda.style.display = 'none';
    textoLabel.textContent = 'Motivo (es lo que saldrá en el conteo)';
    textoArea.placeholder = 'EJ. "NO SE DA A LA AGENCIA"…';
    pintarBloqAgrGestorObs_();
  } else if (GESTOR_OBS.tipo === 'lugar') {
    campoBusqueda.style.display = 'none';
    ayuda.style.display = 'none';
    if (campoTexto) campoTexto.style.display = 'none';
    pintarLugarGestorObs_();
  } else if (GESTOR_OBS.tipo === 'limites') {
    campoBusqueda.style.display = 'none';
    ayuda.style.display = 'none';
    if (campoTexto) campoTexto.style.display = 'none';
    pintarLimGestorObs_();
  } else if (GESTOR_OBS.tipo === 'cambio') {
    campoBusqueda.style.display = 'block';
    ayuda.style.display = 'block';
    label.textContent = 'Tiendas que cambian';
    inputBusqueda.placeholder = 'Busca y añade una o varias tiendas…';
    ayuda.textContent = 'Puedes marcar varias tiendas: todas saldrán ese día por la misma agrupación destino.';
    if (campoTexto) campoTexto.style.display = 'none';
    const wrapBusq = inputBusqueda.closest('.gestor-busqueda-wrap');
    if (wrapBusq) wrapBusq.style.display = GESTOR_OBS.cambioEditar ? 'none' : '';
    if (GESTOR_OBS.cambioEditar) {
      label.textContent = 'Tienda';
      ayuda.textContent = 'Cambia la agrupación por la que sale, si sale solo por ella o por las dos, las naves o el plazo. Para cambiar de tienda, quita este cambio y crea otro.';
    }
  } else {
    campoBusqueda.style.display = 'block';
    ayuda.style.display = 'block';
    label.textContent = 'Tiendas';
    inputBusqueda.placeholder = 'Busca y añade una o varias tiendas…';
    textoLabel.textContent = 'Observación (es lo que saldrá en el conteo)';
    textoArea.placeholder = 'EJ. "TIENDA CERRADA POR INVENTARIO, NO SE DA A AGENCIA"…';
  }
  document.getElementById('gestor-busqueda-resultados').style.display = 'none';
  actualizarSeleccionGestorObs_();
  actualizarSeccionDestinoGestorObs_();
}

/** Nombres de las agrupaciones de las tiendas ya marcadas en "Cambio puntual". */
function agrupacionesOrigenGestorObs_(sel) {
  const nombres = [];
  (sel.origenes || []).forEach(function (o) { if (nombres.indexOf(o.agrupacion) === -1) nombres.push(o.agrupacion); });
  return nombres;
}

/** Desplegable "Agrupación destino" de "Cambio puntual": visible en cuanto
 *  hay al menos una tienda marcada. Ofrece las agrupaciones de ese día
 *  menos las de las tiendas elegidas (una tienda no puede "cambiar" a su
 *  propia agrupación). Si la que estaba elegida deja de valer al marcar
 *  otra tienda, se quita. */
function actualizarSeccionDestinoGestorObs_() {
  const campo = document.getElementById('gestor-destino-campo');
  const selectEl = document.getElementById('gestor-destino-select');
  if (!campo || !selectEl) return;
  const sel = GESTOR_OBS.seleccion || {};
  if (GESTOR_OBS.tipo !== 'cambio' || !(sel.origenes && sel.origenes.length)) {
    campo.style.display = 'none';
    actualizarSeccionTransitoGestorObs_();
    return;
  }
  campo.style.display = 'block';
  const excluidas = agrupacionesOrigenGestorObs_(sel);
  const opciones = ((GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.secciones) || [])
    .map(function (s) { return s.nombre; })
    .filter(function (n) { return excluidas.indexOf(n) === -1; })
    .sort(function (a, b) { return a.localeCompare(b, 'es'); });
  // Solo con los datos del día ya cargados (al modificar un cambio el
  // destino viene puesto antes de que lleguen).
  if (GESTOR_OBS.datosDia && sel.destino && opciones.indexOf(sel.destino) === -1) sel.destino = null;
  selectEl.innerHTML = '<option value="">' + (opciones.length ? 'Elige la agrupación por la que salen…' : 'No hay otras agrupaciones ese día') + '</option>' +
    opciones.map(function (n) {
      return '<option value="' + escapeAttr(n) + '"' + (n === sel.destino ? ' selected' : '') + '>' + escapeHtml(n) + '</option>';
    }).join('');
  const ayuda = document.getElementById('gestor-destino-ayuda');
  if (ayuda) {
    ayuda.textContent = excluidas.length === 1
      ? 'No aparece ' + parsearNombreAgrupacion(excluidas[0]).titulo + ' porque es la agrupación de siempre de la tienda.'
      : 'No aparecen las agrupaciones de siempre de las tiendas elegidas.';
  }
  actualizarSeccionTransitoGestorObs_();
}

/** Muestra/oculta y rellena el paso 3 de "Cambio puntual" (plazo de
 *  entrega): solo tiene sentido una vez elegidas tienda de origen Y
 *  agrupación destino. Se deja siempre en "mantener el plazo actual" salvo
 *  que el usuario haya tocado ya el select (sel.transitoOverride != null). */
function actualizarSeccionTransitoGestorObs_() {
  actualizarSeccionModoGestorObs_();
  const campo = document.getElementById('gestor-transito-campo');
  if (!campo) return;
  const sel = GESTOR_OBS.seleccion || {};
  if (GESTOR_OBS.tipo !== 'cambio' || !(sel.origenes && sel.origenes.length) || !sel.destino) {
    campo.style.display = 'none';
    return;
  }
  campo.style.display = 'block';

  const pillActual = campo.querySelector('.gestor-transito-pill[data-opcion="actual"]');
  if (pillActual) {
    if (sel.origenes.length === 1) {
      const badgeActual = badgeTransitoTienda(sel.origenes[0].transito);
      pillActual.textContent = 'Mantener el plazo actual de la tienda (' + (badgeActual ? badgeActual.texto : '24H') + ')';
    } else {
      pillActual.textContent = 'Mantener el plazo actual de cada tienda';
    }
  }

  const usaNuevo = sel.transitoOverride != null;
  campo.querySelectorAll('.gestor-transito-pill').forEach(function (b) {
    b.classList.toggle('activa', (b.getAttribute('data-opcion') === 'nuevo') === usaNuevo);
  });
  const selectEl = document.getElementById('gestor-transito-select');
  if (selectEl) {
    selectEl.style.display = usaNuevo ? '' : 'none';
    if (usaNuevo) selectEl.value = String(sel.transitoOverride);
  }
}

/** Selección vacía de un "Cambio puntual". modo: 'mover' (sale solo por
 *  la agrupación destino) o 'doble' (sale por las dos); campos: columnas
 *  de nave (c60/pta/cart) que rellena la agrupación destino si es doble;
 *  compartidos: de esas, las que TAMBIÉN rellena la agrupación de siempre
 *  (la misma nave sale por las dos, cada una con su número); extras:
 *  quién pone cada casilla especial ('destino' | 'origen' | 'ambas' | 'bloqueado'). */
function nuevaSeleccionCambioGestorObs_() {
  return { origenes: [], destino: null, transitoOverride: null, modo: 'mover', campos: [], compartidos: [], extras: {} };
}

const ETIQUETAS_CAMPOS_DOBLE_ = { c60: '60', pta: 'PTA', cart: 'CARTAMA' };

/** Casillas especiales que se pueden repartir en una doble salida, en el
 *  orden del conteo. "nave": las de sobrestock siguen a su nave. */
const EXTRAS_DOBLE_ = [
  { clave: 'viernes', etiqueta: 'VIERNES', corta: 'VIERNES', flag: 'tieneViernes' },
  { clave: 'domingo', etiqueta: 'DOMINGO', corta: 'DOMINGO', flag: 'tieneCasillaDomingo' },
  { clave: 'peso', etiqueta: 'PESO', corta: 'PESO', flag: 'tienePeso' },
  { clave: 'cexpress', etiqueta: 'C.EXPRESS', corta: 'C.EXPRESS', flag: 'tieneCExpress' },
  { clave: 'sobrestock_60', etiqueta: 'SOBRESTOCK 60', corta: 'SOBR. 60', flag: 'tieneSobrestock', nave: 'c60' },
  { clave: 'sobrestock_pta', etiqueta: 'SOBRESTOCK PTA', corta: 'SOBR. PTA', flag: 'tieneSobrestock', nave: 'pta' },
  { clave: 'sobrestock_cart', etiqueta: 'SOBRESTOCK CART.', corta: 'SOBR. CART.', flag: 'tieneSobrestock', nave: 'cart' }
];

/** Casillas especiales de la(s) agrupación(es) de siempre de las tiendas
 *  marcadas, con quién las pone: 'destino' | 'origen' | 'ambas' (cada agencia
 *  pone su número y se suman) | 'bloqueado'.
 *  fija = true si no se elige (sobrestock de una nave que sale solo por
 *  una de las dos: va con su nave). Mismo criterio que el servidor
 *  (guardar_excepcion_tienda). */
function extrasDobleGestorObs_(sel) {
  const origenes = agrupacionesOrigenGestorObs_(sel);
  const secciones = ((GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.secciones) || [])
    .filter(function (s) { return origenes.indexOf(s.nombre) !== -1; });
  const campos = sel.campos || [];
  const compartidos = sel.compartidos || [];
  const elegidos = sel.extras || {};
  return EXTRAS_DOBLE_.filter(function (x) {
    return secciones.some(function (s) { return !!s[x.flag]; });
  }).map(function (x) {
    let valor = elegidos[x.clave] || 'origen';
    let fija = false;
    if (x.nave) {
      if (campos.indexOf(x.nave) === -1) { valor = 'origen'; fija = true; }
      else if (compartidos.indexOf(x.nave) === -1) { valor = 'destino'; fija = true; }
    }
    return { clave: x.clave, etiqueta: x.etiqueta, corta: x.corta, nave: x.nave, valor: valor, fija: fija };
  });
}

/** Lo que se manda al servidor como p_campos_extra: solo las que no se
 *  quedan en la de siempre ({ sobrestock_60: 'destino', peso: 'bloqueado' }). */
function extrasPayloadGestorObs_(sel) {
  const out = {};
  extrasDobleGestorObs_(sel).forEach(function (x) {
    if (x.valor === 'destino' || x.valor === 'ambas' || x.valor === 'bloqueado') out[x.clave] = x.valor;
  });
  return out;
}

/** Nombre corto de una agencia para los botones («En SEYLOTRANS»): la
 *  primera palabra, salvo que las dos agrupaciones empiecen igual. */
function nombreBotonExtraGestorObs_(nombre, otro) {
  const a = String(nombre || '').split(' ')[0];
  const b = String(otro || '').split(' ')[0];
  return a && a !== b ? a : nombre;
}

/** Pinta el bloque de casillas especiales (una línea por casilla) y
 *  devuelve la lista de extrasDobleGestorObs_ para el resumen. Las de
 *  sobrestock que no se eligen (van con su nave) salen juntas en una sola
 *  línea para no ocupar sitio. */
function pintarExtrasDobleGestorObs_(sel, destinoCorto, origenCorto) {
  const cont = document.getElementById('gestor-extras');
  const lista = extrasDobleGestorObs_(sel);
  if (!cont) return lista;
  if (!lista.length || !(sel.campos && sel.campos.length)) {
    cont.style.display = 'none';
    cont.innerHTML = '';
    return lista;
  }
  const bDest = nombreBotonExtraGestorObs_(destinoCorto, origenCorto);
  const bOrig = nombreBotonExtraGestorObs_(origenCorto, destinoCorto);
  const conAmbas = puedeExtrasAmbas_(function () { if (GESTOR_OBS.tipo === 'cambio' && document.getElementById('gestor-extras')) actualizarSeccionModoGestorObs_(); });
  const elegibles = lista.filter(function (x) { return !x.fija; });
  const fijas = lista.filter(function (x) { return x.fija; });
  const grupoFijas = function (valor, nombre) {
    const l = fijas.filter(function (x) { return x.valor === valor; });
    if (!l.length) return '';
    return escapeHtml(l.map(function (x) { return x.corta.replace('SOBR. ', ''); }).join(', ')) + ' → <b>' + escapeHtml(nombre) + '</b>';
  };
  const partesFijas = [grupoFijas('destino', destinoCorto), grupoFijas('origen', origenCorto)].filter(Boolean);
  cont.style.display = '';
  cont.innerHTML =
    '<label class="gestor-extras-titulo">Casillas especiales de ' + escapeHtml(origenCorto) + '</label>' +
    (partesFijas.length
      ? '<div class="gestor-extras-fijas" title="El sobrestock de cada nave va con la agrupación por la que sale esa nave">' +
          '<span>SOBRESTOCK</span> ' + partesFijas.join(' · ') + '</div>'
      : '') +
    elegibles.map(function (x) {
      const pill = function (valor, texto) {
        return '<button type="button" class="gestor-tipo-pill gestor-extra-pill' + (valor === 'bloqueado' ? ' bloq' : '') +
          (x.valor === valor ? ' activa' : '') + '" data-extra="' + x.clave + '" data-valor="' + valor + '" title="' +
          escapeAttr(valor === 'destino' ? 'La pone ' + destinoCorto : valor === 'origen' ? 'La pone ' + origenCorto : valor === 'ambas' ? 'Sale el mismo número en las dos: son los mismos palets' : 'Ese día no se puede meter nada en esta casilla') +
          '">' + escapeHtml(texto) + '</button>';
      };
      return '<div class="gestor-extra-fila' + (conAmbas || x.valor === 'ambas' ? ' con-ambas' : '') + '">' +
        '<div class="gestor-extra-nombre" title="' + escapeAttr(x.etiqueta) + '">' + escapeHtml(x.corta) +
          (x.nave ? '<small>nave en las dos</small>' : '') + '</div>' +
        pill('destino', bDest) + pill('origen', bOrig) + (conAmbas || x.valor === 'ambas' ? pill('ambas', 'En ambas') : '') + pill('bloqueado', 'Bloqueado') +
      '</div>';
    }).join('');
  return lista;
}

/** Paso "¿Por dónde sale ese día?" de "Cambio puntual": visible una vez
 *  elegidas tienda y agrupación destino. Si es doble salida, enseña las
 *  3 columnas (60, PTA, CARTAMA) para marcar las que rellena la agrupación
 *  destino, y explica cómo queda el reparto. */
function actualizarSeccionModoGestorObs_() {
  const campo = document.getElementById('gestor-modo-campo');
  if (!campo) return;
  // El resumen solo se ve en doble salida (más abajo se vuelve a enseñar).
  const resumenDoble = document.getElementById('gestor-doble-resumen');
  if (resumenDoble) resumenDoble.style.display = 'none';
  const sel = GESTOR_OBS.seleccion || {};
  const listo = GESTOR_OBS.tipo === 'cambio' && sel.origenes && sel.origenes.length && sel.destino;
  const vacio = document.getElementById('gestor-der-vacio');
  if (vacio) vacio.style.display = (GESTOR_OBS.tipo === 'cambio' && !listo) ? '' : 'none';
  if (!listo) {
    campo.style.display = 'none';
    return;
  }
  campo.style.display = 'block';
  const modo = sel.modo === 'doble' ? 'doble' : 'mover';
  campo.querySelectorAll('.gestor-modo-pill').forEach(function (b) {
    b.classList.toggle('activa', b.getAttribute('data-modo') === modo);
  });

  const bloqueDoble = document.getElementById('gestor-doble-campos');
  if (!bloqueDoble) return;
  bloqueDoble.style.display = modo === 'doble' ? 'block' : 'none';
  if (modo !== 'doble') return;

  const campos = sel.campos || [];
  // Solo pueden ser compartidas las que también van por la destino.
  sel.compartidos = (sel.compartidos || []).filter(function (c) { return campos.indexOf(c) !== -1; });
  const compartidos = sel.compartidos;
  campo.querySelectorAll('.gestor-campo-pill').forEach(function (b) {
    b.classList.toggle('activa', campos.indexOf(b.getAttribute('data-campo')) !== -1);
  });
  campo.querySelectorAll('.gestor-origen-pill').forEach(function (b) {
    const c = b.getAttribute('data-campo');
    const fija = campos.indexOf(c) === -1; // no va por la destino: sale aquí sí o sí
    b.classList.toggle('activa', fija || compartidos.indexOf(c) !== -1);
    b.classList.toggle('fija', fija);
    b.title = fija
      ? 'Esta nave no sale por la agrupación destino, así que sale siempre por aquí'
      : 'Márcala para que esta nave salga también por aquí (con el mismo número en las dos)';
  });

  const destinoCorto = parsearNombreAgrupacion(sel.destino).titulo;
  const agrOrigen = agrupacionesOrigenGestorObs_(sel);
  const origenCorto = agrOrigen.length === 1 ? parsearNombreAgrupacion(agrOrigen[0]).titulo : 'su agrupación de siempre';
  const quien = sel.origenes.length === 1 ? sel.origenes[0].tienda : 'Las ' + sel.origenes.length + ' tiendas';
  const label = document.getElementById('gestor-doble-label');
  if (label) label.textContent = 'Naves en ' + destinoCorto;
  const labelOrigen = document.getElementById('gestor-doble-label-origen');
  if (labelOrigen) labelOrigen.textContent = 'Naves en ' + origenCorto;
  const ayudaOrigen = document.getElementById('gestor-doble-ayuda-origen');
  if (ayudaOrigen) {
    ayudaOrigen.textContent = campos.length
      ? 'Márcala también aquí si esa nave sale por las dos agencias (cada una pone sus palets).'
      : '';
  }

  const etiqueta = function (c) {
    return ETIQUETAS_CAMPOS_DOBLE_[c] + (compartidos.indexOf(c) !== -1 ? ' (en las dos)' : '');
  };
  const enDestino = ['c60', 'pta', 'cart'].filter(function (c) { return campos.indexOf(c) !== -1; }).map(etiqueta);
  const enOrigen = ['c60', 'pta', 'cart']
    .filter(function (c) { return campos.indexOf(c) === -1 || compartidos.indexOf(c) !== -1; }).map(etiqueta);

  // Casillas especiales de la agrupación de siempre.
  const extras = pintarExtrasDobleGestorObs_(sel, destinoCorto, origenCorto);
  // Con las casillas especiales a la vista, la ayuda de la fila de naves se
  // quita para que la ventana quepa sin scroll (los botones llevan su título).
  if (ayudaOrigen && extras.length) ayudaOrigen.textContent = '';
  const cortaExtra = function (x) { return x.corta + (x.valor === 'ambas' ? ' (en las dos)' : ''); };
  const exDestino = extras.filter(function (x) { return x.valor === 'destino' || x.valor === 'ambas'; }).map(cortaExtra);
  const exOrigen = extras.filter(function (x) { return x.valor === 'origen' || x.valor === 'ambas'; }).map(cortaExtra);
  const exBloq = extras.filter(function (x) { return x.valor === 'bloqueado'; }).map(function (x) { return x.corta; });
  const masExtras = function (l) { return l.length ? ' · ' + l.join(', ') : ''; };

  const resumen = document.getElementById('gestor-doble-resumen');
  if (resumen) {
    resumen.style.display = enDestino.length ? '' : 'none';
    resumen.innerHTML = enDestino.length
      ? (sel.origenes.length > 1
          ? '<div class="gestor-doble-resumen-nota" style="margin:0 0 4px;">' + escapeHtml(quien) + ', todas igual:</div>'
          : '') +
        '<div><b>' + escapeHtml(destinoCorto) + ':</b> ' + escapeHtml(enDestino.join(', ') + masExtras(exDestino)) + '</div>' +
        '<div><b>' + escapeHtml(origenCorto) + ':</b> ' + escapeHtml((enOrigen.length ? enOrigen.join(', ') : 'ninguna nave') + masExtras(exOrigen)) + '</div>' +
        (exBloq.length ? '<div class="gestor-doble-resumen-bloq"><b>Bloqueado ese día:</b> ' + escapeHtml(exBloq.join(', ')) + '</div>' : '') +
        '<div class="gestor-doble-resumen-nota">' + (extras.length ? 'PDTE se queda' : 'PDTE, peso y el resto se quedan') + ' en ' + escapeHtml(origenCorto) + '.' +
        (compartidos.length || extras.some(function (x) { return x.valor === 'ambas'; }) ? ' En las casillas «en las dos» sale el mismo número en ambas; lo que cargue una se descuenta de la otra.' : '') +
        '</div>'
      : '';
  }
  const ayuda = document.getElementById('gestor-doble-ayuda');
  if (ayuda) {
    ayuda.textContent = enDestino.length ? '' : 'Marca al menos una nave para ' + destinoCorto + '.';
    ayuda.style.display = enDestino.length ? 'none' : '';
  }
}

/** true si el formulario tiene todo lo necesario para guardar según el
 *  tipo: fecha (con sus datos ya cargados), tipo y, además:
 *  - Nota del día: la nota.
 *  - Nota de agrupación: la agrupación y la nota.
 *  - Bloquear conteo: al menos una tienda y la observación.
 *  - Cambio puntual: tiendas, agrupación destino y, si es doble salida,
 *    al menos una nave para la destino. */
function formularioGestorObsCompleto_() {
  if (!GESTOR_OBS.fecha || !GESTOR_OBS.tipo || !GESTOR_OBS.datosDia) return false;
  const sel = GESTOR_OBS.seleccion;
  if (GESTOR_OBS.tipo === 'puntual') {
    const p = GESTOR_OBS.puntual || {};
    if (GESTOR_OBS.datosDia.diaEspecial || !p.agrupacion || !(p.seleccionadas && p.seleccionadas.length)) return false;
    if (p.limPropio) {
      const v = ((document.getElementById('gestor-puntual-lim') || {}).value || '').trim().replace(',', '.');
      if (v === '' || isNaN(Number(v)) || Number(v) < 0) return false;
    }
    if (((document.getElementById('gestor-puntual-grupo') || {}).value || '') === '__nuevo__') {
      const l = ((document.getElementById('gestor-puntual-gn-limite') || {}).value || '').trim();
      if (!/^\d+$/.test(l) || Number(l) < 1) return false;
    }
    return true;
  }
  if (GESTOR_OBS.tipo === 'agrpuntual') return agrpCompletoGestorObs_();
  if (GESTOR_OBS.tipo === 'grupos') return gpCompletoGestorObs_();
  if (GESTOR_OBS.tipo === 'limites') return limCompletoGestorObs_();
  if (GESTOR_OBS.tipo === 'lugar') return lugarCambiadoGestorObs_();
  if (GESTOR_OBS.tipo === 'cambio') {
    if (!sel || !(sel.origenes && sel.origenes.length) || !sel.destino) return false;
    if (sel.modo === 'doble' && !(sel.campos && sel.campos.length)) return false;
    return true;
  }
  const textoEl = document.getElementById('gestor-texto');
  const texto = textoEl ? textoEl.value.trim() : '';
  if (!texto) return false;
  if (GESTOR_OBS.tipo === 'agrupacion') return !!(sel && sel.agrupacion);
  if (GESTOR_OBS.tipo === 'cierre') return !!(sel && sel.length);
  if (GESTOR_OBS.tipo === 'bloqagr') return !!(GESTOR_OBS.bloqAgr && GESTOR_OBS.bloqAgr.tiendas.length);
  return true;
}

/** Actualiza el botón "Guardar": texto (cuántos bloqueos/cambios se van a
 *  crear, si es más de uno) y encendido/apagado según el formulario. */
function actualizarBotonGuardarGestor_() {
  // Solo si la ventana abierta es la de este gestor. Se mira por su campo de
  // fecha y no por .gestor-form, que también la usan «Añadir observación» del
  // conteo diario y «Editar observación»: les dejaba el Guardar apagado.
  if (!document.querySelector('#modal-custom #gestor-fecha')) return;
  const btn = document.getElementById('modal-confirm-btn');
  if (!btn || GESTOR_OBS.guardando) return;
  btn.disabled = !formularioGestorObsCompleto_();
  btn.title = btn.disabled ? 'Rellena todos los campos para poder guardar' : '';
  const sel = GESTOR_OBS.seleccion;
  if (GESTOR_OBS.tipo === 'puntual') {
    const np = GESTOR_OBS.puntual && GESTOR_OBS.puntual.seleccionadas ? GESTOR_OBS.puntual.seleccionadas.length : 0;
    btn.textContent = np > 1 ? 'Guardar ' + np + ' tiendas' : 'Guardar';
    return;
  }
  if (GESTOR_OBS.tipo === 'grupos') {
    btn.textContent = (GESTOR_OBS.gp && GESTOR_OBS.gp.datos && GESTOR_OBS.gp.datos.puntual) ? 'Guardar cambios' : 'Guardar';
    return;
  }
  if (GESTOR_OBS.tipo === 'agrpuntual') {
    const na = GESTOR_OBS.agrp && GESTOR_OBS.agrp.seleccionadas ? GESTOR_OBS.agrp.seleccionadas.length : 0;
    if (GESTOR_OBS.agrp && GESTOR_OBS.agrp.editando) { btn.textContent = 'Guardar cambios'; return; }
    btn.textContent = na ? 'Añadir agrupación (' + na + (na === 1 ? ' tienda)' : ' tiendas)') : 'Añadir agrupación';
    return;
  }
  if (GESTOR_OBS.tipo === 'cambio') {
    const nc = sel && sel.origenes ? sel.origenes.length : 0;
    btn.textContent = GESTOR_OBS.cambioEditar ? 'Guardar cambios' : (nc > 1 ? 'Guardar ' + nc + ' cambios' : 'Guardar');
    return;
  }
  if (GESTOR_OBS.tipo === 'bloqagr') { btn.textContent = 'Bloquear agrupación'; return; }
  const n = GESTOR_OBS.tipo === 'cierre' && sel ? sel.length : 0;
  btn.textContent = n > 1 ? 'Guardar ' + n + ' bloqueos' : 'Guardar';
}

/** Tiendas marcadas en el buscador (lista modificable): en "Bloquear
 *  conteo" es la propia selección; en "Cambio puntual", sus origenes. */
function listaTiendasMarcadasGestorObs_() {
  if (GESTOR_OBS.tipo === 'cambio') {
    if (!GESTOR_OBS.seleccion) GESTOR_OBS.seleccion = nuevaSeleccionCambioGestorObs_();
    return GESTOR_OBS.seleccion.origenes;
  }
  if (!GESTOR_OBS.seleccion) GESTOR_OBS.seleccion = [];
  return GESTOR_OBS.seleccion;
}

/** Muestra el/los chip(s) de lo ya elegido (una agrupación, o varias tiendas si es un cierre), con opción de quitar cada uno. */
function actualizarSeleccionGestorObs_() {
  const cont = document.getElementById('gestor-seleccion-actual');
  if (!cont) return;
  pintarFechasNotaGestorObs_();
  actualizarBotonGuardarGestor_();

  if (GESTOR_OBS.tipo === 'cierre' || GESTOR_OBS.tipo === 'cambio') {
    const seleccion = listaTiendasMarcadasGestorObs_();
    if (!seleccion.length) {
      cont.innerHTML = '';
      if (GESTOR_OBS.tipo === 'cambio') actualizarSeccionDestinoGestorObs_();
      return;
    }
    const contador = seleccion.length === 1 ? '1 tienda seleccionada' : seleccion.length + ' tiendas seleccionadas';
    cont.innerHTML =
      '<div class="gestor-seleccion-contador">' + contador + '</div>' +
      '<div class="gestor-seleccion-chips">' +
      seleccion.map(function (s, i) {
        return '<span class="gestor-seleccion-chip">' + escapeHtml(s.tienda + ' (' + s.agrupacion + ')') +
          (GESTOR_OBS.cambioEditar ? '' : '<button type="button" data-quitar="' + i + '">×</button>') + '</span>';
      }).join('') +
      '</div>';
    cont.querySelectorAll('button[data-quitar]').forEach(function (btn) {
      btn.onclick = function () {
        listaTiendasMarcadasGestorObs_().splice(Number(btn.getAttribute('data-quitar')), 1);
        actualizarSeleccionGestorObs_();
        renderResultadosBusquedaGestorObs_(document.getElementById('gestor-busqueda').value);
      };
    });
    if (GESTOR_OBS.tipo === 'cambio') actualizarSeccionDestinoGestorObs_();
    return;
  }

  if (!GESTOR_OBS.seleccion) { cont.innerHTML = ''; return; }
  const texto = GESTOR_OBS.seleccion.agrupacion;
  cont.innerHTML = '<div class="gestor-seleccion-chips"><span class="gestor-seleccion-chip">' + escapeHtml(texto) + '<button type="button" id="gestor-quitar-seleccion">×</button></span></div>';
  document.getElementById('gestor-quitar-seleccion').onclick = function () {
    GESTOR_OBS.seleccion = null;
    document.getElementById('gestor-busqueda').value = '';
    actualizarSeleccionGestorObs_();
  };
}

/** Carga (o recarga, al cambiar de fecha) las agrupaciones/tiendas de ese día. */
/** Carga (o recarga, al cambiar de fecha) las agrupaciones/tiendas de ese día.
 *
 * Usa un "id de carga" (GESTOR_OBS.cargaId) en vez de comparar solo la
 * fecha: así, si el usuario teclea la fecha rápido y se disparan varias
 * peticiones seguidas, solo la ÚLTIMA lanzada puede actualizar la
 * pantalla — las respuestas de peticiones ya obsoletas (aunque lleguen
 * después) se ignoran. También arma un timeout de seguridad: si en 12s no
 * ha llegado ni éxito ni error (p.ej. un fallo de red que ni dispara el
 * failureHandler), se muestra un aviso con botón "Reintentar" en vez de
 * dejar el spinner dando vueltas para siempre.
 */
/** Carga (o recarga, al cambiar de fecha) las agrupaciones/tiendas de ese día.
 *
 * Usa PRIMERO getConteoDia(fecha) — la llamada de siempre, ya probada —
 * porque para cualquier fecha dentro de la ventana normal (hoy, ayer,
 * mañana...) funciona perfectamente y además trae el estado de cierres
 * (para no ofrecer una tienda ya cerrada al buscarla). SOLO si esa
 * llamada indica que la fecha está "bloqueada" (más allá de la ventana de
 * futuro accesible) se hace una SEGUNDA llamada a getPlantillaDia(dia),
 * que no depende de esa ventana, para poder seguir dejando notas o
 * cierres en fechas lejanas (festivos, etc.) sin las tiendas ya cerradas.
 *
 * Usa un "id de carga" (GESTOR_OBS.cargaId) en vez de comparar solo la
 * fecha: si el usuario teclea la fecha rápido y se disparan varias
 * peticiones seguidas, solo la ÚLTIMA lanzada puede actualizar la
 * pantalla. También arma un timeout de seguridad: si en 12s no ha
 * llegado ni éxito ni error, se muestra un aviso con botón "Reintentar"
 * en vez de dejar el spinner dando vueltas para siempre.
 */
function cargarDatosDiaGestorObs_(fecha) {
  const overlay = document.getElementById('gestor-loading-overlay');
  const avisoError = document.getElementById('gestor-aviso-error');
  const avisoErrorTexto = document.getElementById('gestor-aviso-error-texto');

  const miId = (GESTOR_OBS.cargaId || 0) + 1;
  GESTOR_OBS.cargaId = miId;

  if (avisoError) avisoError.classList.remove('visible');
  if (overlay) overlay.classList.add('visible');

  let timeoutId = setTimeout(onTimeout, 12000);

  function onTimeout() {
    if (miId !== GESTOR_OBS.cargaId) return;
    if (overlay) overlay.classList.remove('visible');
    if (avisoErrorTexto) avisoErrorTexto.textContent = 'La carga está tardando demasiado. Puede que el servidor de Apps Script no haya respondido. Comprueba tu conexión y vuelve a intentarlo.';
    if (avisoError) avisoError.classList.add('visible');
  }

  function mostrarError(mensaje) {
    if (overlay) overlay.classList.remove('visible');
    if (avisoErrorTexto) avisoErrorTexto.textContent = mensaje;
    if (avisoError) avisoError.classList.add('visible');
  }

  function aplicarDatos(data, deLaPlantilla) {
    try {
      GESTOR_OBS.datosDia = data;
      GESTOR_OBS.datosDiaDePlantilla = !!deLaPlantilla;
      if (overlay) overlay.classList.remove('visible');

      const sinDia = !data.dia || !(data.secciones && data.secciones.length);
      const pillAgr = document.querySelector('.gestor-tipo-pill[data-tipo="agrupacion"]');
      const pillCierre = document.querySelector('.gestor-tipo-pill[data-tipo="cierre"]');
      const aviso = document.getElementById('gestor-aviso-dia');
      if (pillAgr) pillAgr.disabled = sinDia;
      if (pillCierre) pillCierre.disabled = sinDia;
      const pillBloqAgr = document.querySelector('.gestor-tipo-pill[data-tipo="bloqagr"]');
      if (pillBloqAgr) pillBloqAgr.disabled = sinDia;
      const pillPuntual = document.querySelector('.gestor-tipo-pill[data-tipo="puntual"]');
      if (pillPuntual) pillPuntual.disabled = sinDia;
      const pillAgrp = document.querySelector('.gestor-tipo-pill[data-tipo="agrpuntual"]');
      if (pillAgrp) pillAgrp.disabled = sinDia;
      const pillGp = document.querySelector('.gestor-tipo-pill[data-tipo="grupos"]');
      if (pillGp) pillGp.disabled = sinDia;
      const pillLim = document.querySelector('.gestor-tipo-pill[data-tipo="limites"]');
      if (pillLim) pillLim.disabled = sinDia;
      const pillLugar = document.querySelector('.gestor-tipo-pill[data-tipo="lugar"]');
      if (pillLugar) pillLugar.disabled = sinDia;
      if (aviso) aviso.style.display = sinDia ? 'block' : 'none';

      // Conteo especial: Bloquear conteo, Cambio puntual, Tienda puntual,
      // Agrupación puntual y Grupos de palets se quedan en gris con candado;
      // al pulsarlos sale el aviso de hacerlo en Rutas y tiendas. Si se está
      // modificando algo ya guardado, no se bloquea.
      const editando = !!(GESTOR_OBS.cambioEditar || GESTOR_OBS.agrpEditar || GESTOR_OBS.gpEditar || GESTOR_OBS.lugarEditar);
      const bloqEsp = !sinDia && !editando && esDiaEspecialGestorObs_();
      document.querySelectorAll('.gestor-tipo-pill[data-tipo]').forEach(function (b) {
        const t = b.getAttribute('data-tipo');
        b.classList.toggle('bloq-especial', bloqEsp && TIPOS_BLOQ_ESPECIAL_GESTOR_.indexOf(t) !== -1);
      });
      if (bloqEsp && TIPOS_BLOQ_ESPECIAL_GESTOR_.indexOf(GESTOR_OBS.tipo) !== -1) {
        GESTOR_OBS.tipo = 'general';
        document.querySelectorAll('.gestor-tipo-pill[data-tipo]').forEach(function (b) {
          b.classList.toggle('activa', b.getAttribute('data-tipo') === 'general');
        });
      }

      if (sinDia && GESTOR_OBS.tipo && GESTOR_OBS.tipo !== 'general') {
        GESTOR_OBS.tipo = 'general';
        document.querySelectorAll('.gestor-tipo-pill[data-tipo]').forEach(function (b) {
          b.classList.toggle('activa', b.getAttribute('data-tipo') === 'general');
        });
      }
      actualizarFormularioSegunTipo_();
      actualizarBotonGuardarGestor_();
    } catch (e) {
      mostrarError('Error al procesar los datos recibidos: ' + (e && e.message ? e.message : e));
    }
  }

  // 2º intento (solo si la fecha está bloqueada por la ventana de futuro):
  // plantilla del día de la semana, sin restricción de fecha.
  // diaServidor: el día que ha devuelto getConteoDia para esa fecha. Si la
  // fecha tiene un conteo especial, es ese ("ESPECIAL 02/11/2026") y no el
  // día de la semana, así que se usa siempre que venga.
  function pedirPlantilla(diaServidor) {
    const dia = diaServidor || diaDesdeFechaJs_(fecha);
    llamarApi_('getPlantillaDia', [dia])
      .then(function (data) {
        clearTimeout(timeoutId);
        if (miId !== GESTOR_OBS.cargaId) return;
        aplicarDatos(data, true);
      })
      .catch(function (err) {
        clearTimeout(timeoutId);
        if (miId !== GESTOR_OBS.cargaId) return;
        const mensaje = (err && err.message) ? err.message : String(err);
        mostrarError('No se ha podido cargar: ' + mensaje);
        mostrarErrorServidor(err);
      });
  }

  // 1er intento: la llamada de siempre, para fechas dentro de la ventana.
  llamarApi_('getConteoDia', [fecha])
    .then(function (data) {
      if (miId !== GESTOR_OBS.cargaId) { clearTimeout(timeoutId); return; }
      if (data && data.bloqueada) {
        // Fuera de la ventana normal: reintentamos con la plantilla, que sí
        // sabe leer ese día de la semana sin mirar la fecha en absoluto.
        pedirPlantilla(data.dia);
        return;
      }
      clearTimeout(timeoutId);
      aplicarDatos(data);
    })
    .catch(function (err) {
      clearTimeout(timeoutId);
      if (miId !== GESTOR_OBS.cargaId) return;
      const mensaje = (err && err.message) ? err.message : String(err);
      mostrarError('No se ha podido cargar: ' + mensaje);
      mostrarErrorServidor(err);
    });
}

/** Resalta, dentro de "texto", la primera aparición de "q" (ya en minúsculas)
 *  envolviéndola en <mark>. Si no hay query o no hay coincidencia, devuelve
 *  el texto escapado tal cual. */
function resaltarCoincidenciaGestorObs_(texto, q) {
  const t = String(texto || '');
  if (!q) return escapeHtml(t);
  const idx = t.toLowerCase().indexOf(q);
  if (idx === -1) return escapeHtml(t);
  return escapeHtml(t.slice(0, idx)) + '<mark>' + escapeHtml(t.slice(idx, idx + q.length)) + '</mark>' + escapeHtml(t.slice(idx + q.length));
}

// Cuántos resultados como máximo se pintan de golpe en el desplegable. No es
// un límite de búsqueda (se sigue buscando en TODAS las agrupaciones/tiendas
// del día): es solo para no pintar de una vez cientos de filas si no se ha
// escrito nada todavía. En cuanto se escribe algo, casi siempre el número de
// coincidencias baja de sobra por debajo de esto.
const GESTOR_OBS_LIMITE_VISIBLE_ = 60;

/** Filtra agrupaciones o tiendas (según el tipo elegido) y pinta el
 *  desplegable de resultados.
 *
 * En modo "cierre" los resultados se agrupan por agrupación/ruta (en vez de
 * una lista plana), con un botón "Añadir todas" por grupo: muy útil para
 * festivos, cuando hace falta cerrar una ruta entera de una vez en lugar de
 * tienda a tienda. Antes esta función se quedaba solo con las 8 primeras
 * coincidencias (items.slice(0,8)), así que cualquier tienda que no
 * estuviera entre esas 8 primeras no aparecía nunca, escribieras lo que
 * escribieras: se ha quitado ese límite (ver GESTOR_OBS_LIMITE_VISIBLE_,
 * que solo acota cuántas se pintan de golpe, no cuántas se buscan).
 */
/** Calcula dónde debe colocarse el desplegable de resultados (posición fija
 *  respecto a la pantalla, no al modal) y cuánto alto puede tener como
 *  máximo según el hueco real que quede debajo del buscador. Se llama cada
 *  vez que se va a mostrar el desplegable, así siempre encaja aunque el
 *  modal tenga scroll, la ventana se haya redimensionado, etc. */
function posicionarResultadosGestorObs_() {
  const cont = document.getElementById('gestor-busqueda-resultados');
  const wrap = document.querySelector('.gestor-busqueda-wrap');
  if (!cont || !wrap) return;
  const rect = wrap.getBoundingClientRect();
  const margenInferior = 16;
  const espacioAbajo = window.innerHeight - rect.bottom - margenInferior;
  const espacioArriba = rect.top - margenInferior;
  // Preferimos abrir hacia abajo; si hay muy poco hueco ahí pero arriba hay
  // claramente más sitio, abrimos hacia arriba en su lugar.
  const haciaArriba = espacioAbajo < 160 && espacioArriba > espacioAbajo;
  cont.style.left = rect.left + 'px';
  cont.style.width = rect.width + 'px';
  if (haciaArriba) {
    cont.style.top = '';
    cont.style.bottom = (window.innerHeight - rect.top + 4) + 'px';
    cont.style.maxHeight = Math.max(120, Math.min(400, espacioArriba)) + 'px';
  } else {
    cont.style.bottom = '';
    cont.style.top = (rect.bottom + 4) + 'px';
    cont.style.maxHeight = Math.max(120, Math.min(400, espacioAbajo)) + 'px';
  }
}
window.addEventListener('resize', function () {
  const cont = document.getElementById('gestor-busqueda-resultados');
  if (cont && cont.style.display !== 'none') posicionarResultadosGestorObs_();
});

function renderResultadosBusquedaGestorObs_(query) {
  const cont = document.getElementById('gestor-busqueda-resultados');
  if (!cont) return;
  posicionarResultadosGestorObs_();

  if (!GESTOR_OBS.fecha) {
    cont.innerHTML = '<div class="gestor-busqueda-vacio">Elige primero una fecha</div>';
    cont.style.display = 'block';
    return;
  }
  if (!GESTOR_OBS.datosDia) {
    cont.innerHTML = '<div class="gestor-busqueda-vacio cargando-linea"><span class="spinner-mini"></span>Cargando…</div>';
    cont.style.display = 'block';
    return;
  }

  const q = String(query || '').trim().toLowerCase();
  const secciones = GESTOR_OBS.datosDia.secciones || [];

  if (GESTOR_OBS.tipo === 'agrupacion') {
    const items = secciones
      .map(function (s) { return { label: s.nombre, agrupacion: s.nombre }; })
      .filter(function (it) { return !q || it.label.toLowerCase().indexOf(q) !== -1; })
      .sort(function (a, b) { return a.label.localeCompare(b.label, 'es'); });

    if (!items.length) {
      cont.innerHTML = '<div class="gestor-busqueda-vacio">' + (q ? 'Sin resultados para «' + escapeHtml(query.trim()) + '»' : 'No hay agrupaciones disponibles') + '</div>';
      cont.style.display = 'block';
      return;
    }

    const visibles = items.slice(0, GESTOR_OBS_LIMITE_VISIBLE_);
    cont.innerHTML = visibles.map(function (it, i) {
      return '<div class="gestor-busqueda-item" data-idx="' + i + '"><span class="gestor-busqueda-item-texto">' +
        resaltarCoincidenciaGestorObs_(it.label, q) + '</span></div>';
    }).join('') + (items.length > visibles.length
      ? '<div class="gestor-busqueda-footer">Mostrando ' + visibles.length + ' de ' + items.length + ' — sigue escribiendo para acotar</div>'
      : '');
    cont.style.display = 'block';

    cont.querySelectorAll('.gestor-busqueda-item[data-idx]').forEach(function (el) {
      el.onclick = function () {
        const it = visibles[Number(el.getAttribute('data-idx'))];
        GESTOR_OBS.seleccion = { agrupacion: it.agrupacion };
        document.getElementById('gestor-busqueda').value = it.label;
        cont.style.display = 'none';
        actualizarSeleccionGestorObs_();
      };
    });
    return;
  }

  if (GESTOR_OBS.tipo !== 'cierre' && GESTOR_OBS.tipo !== 'cambio') return;

  // ---- Modos "Bloquear conteo" y "Cambio puntual": agrupado por
  // agrupación/ruta, con varias tiendas a la vez ----
  const esCambio = GESTOR_OBS.tipo === 'cambio';
  const seleccionActual = listaTiendasMarcadasGestorObs_();
  const estaMarcada = function (agrupacion, tienda) {
    return seleccionActual.some(function (s) { return s.tienda === tienda && s.agrupacion === agrupacion; });
  };

  const grupos = [];
  let totalCoincidencias = 0;
  secciones.forEach(function (s) {
    const tiendas = (s.tiendas || []).filter(function (t) {
      // Bloquear: una ya bloqueada no se vuelve a bloquear. Cambio: una que
      // ya entra aquí por otro cambio puntual no se puede volver a mover.
      if (esCambio ? t.entraPorExcepcion : t.cerrada) return false;
      return !q || t.nombre.toLowerCase().indexOf(q) !== -1 || s.nombre.toLowerCase().indexOf(q) !== -1;
    });
    if (tiendas.length) {
      grupos.push({ agrupacion: s.nombre, tiendas: tiendas });
      totalCoincidencias += tiendas.length;
    }
  });

  if (!grupos.length) {
    cont.innerHTML = '<div class="gestor-busqueda-vacio">' + (q ? 'Sin resultados para «' + escapeHtml(query.trim()) + '»' : 'No hay tiendas disponibles') + '</div>';
    cont.style.display = 'block';
    return;
  }

  // Índice plano (para los data-idx de cada tienda) que referencia este mismo
  // array "planas" al hacer clic, en vez de recalcularlo.
  const planas = [];
  let mostradas = 0;
  let truncado = false;
  let html = '';

  grupos.forEach(function (g) {
    if (mostradas >= GESTOR_OBS_LIMITE_VISIBLE_) { truncado = true; return; }
    const idsGrupo = g.tiendas.map(function (t) {
      const idx = planas.length;
      planas.push({ agrupacion: g.agrupacion, tienda: t.nombre, transito: t.transito });
      return idx;
    });
    mostradas += idsGrupo.length;

    const marcadasEnGrupo = idsGrupo.filter(function (idx) { return estaMarcada(planas[idx].agrupacion, planas[idx].tienda); }).length;
    const todoMarcado = idsGrupo.length > 1 && marcadasEnGrupo === idsGrupo.length;

    html += '<div class="gestor-busqueda-grupo"><span>' + escapeHtml(g.agrupacion) + ' · ' + g.tiendas.length + '</span>' +
      (idsGrupo.length > 1 ? '<button type="button" class="gestor-grupo-toggle" data-ids="' + idsGrupo.join(',') + '">' + (todoMarcado ? 'Quitar todas' : 'Añadir todas') + '</button>' : '') +
      '</div>';

    idsGrupo.forEach(function (idx) {
      const it = planas[idx];
      const marcada = estaMarcada(it.agrupacion, it.tienda);
      html += '<div class="gestor-busqueda-item' + (marcada ? ' marcada' : '') + '" data-idx="' + idx + '">' +
        '<span class="gestor-check">' + (marcada ? '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>' : '') + '</span>' +
        '<span class="gestor-busqueda-item-texto">' + resaltarCoincidenciaGestorObs_(it.tienda, q) + '</span></div>';
    });
  });

  if (truncado) {
    html += '<div class="gestor-busqueda-footer">Mostrando ' + mostradas + ' de ' + totalCoincidencias + ' — sigue escribiendo para acotar</div>';
  }

  cont.innerHTML = html;
  cont.style.display = 'block';

  cont.querySelectorAll('.gestor-busqueda-item[data-idx]').forEach(function (el) {
    el.onclick = function () {
      const it = planas[Number(el.getAttribute('data-idx'))];
      const lista = listaTiendasMarcadasGestorObs_();
      const idx = lista.findIndex(function (s) { return s.tienda === it.tienda && s.agrupacion === it.agrupacion; });
      if (idx === -1) lista.push({ agrupacion: it.agrupacion, tienda: it.tienda, transito: it.transito });
      else lista.splice(idx, 1);
      actualizarSeleccionGestorObs_();
      renderResultadosBusquedaGestorObs_(query);
    };
  });

  cont.querySelectorAll('.gestor-grupo-toggle[data-ids]').forEach(function (btn) {
    btn.onclick = function (e) {
      e.stopPropagation();
      const ids = btn.getAttribute('data-ids').split(',').map(Number);
      const lista = listaTiendasMarcadasGestorObs_();
      const todoMarcado = ids.every(function (idx) { return estaMarcada(planas[idx].agrupacion, planas[idx].tienda); });
      ids.forEach(function (idx) {
        const it = planas[idx];
        const pos = lista.findIndex(function (s) { return s.tienda === it.tienda && s.agrupacion === it.agrupacion; });
        if (todoMarcado) { if (pos !== -1) lista.splice(pos, 1); }
        else if (pos === -1) lista.push({ agrupacion: it.agrupacion, tienda: it.tienda, transito: it.transito });
      });
      actualizarSeleccionGestorObs_();
      renderResultadosBusquedaGestorObs_(query);
    };
  });
}

/** Guarda una observación en el backend, envuelto en una Promesa (google.script.run usa callbacks). */
function guardarObservacionPromise_(obs) {
  return llamarApi_('guardarObservacion', [obs]);
}

/** Valida el formulario y guarda la observación (nota general, de agrupación, o uno o varios cierres de tienda). */
function guardarDesdeGestorObs_() {
  const fecha = GESTOR_OBS.fecha;
  if (!fecha) { mostrarToast('Elige una fecha', true); return; }
  if (!GESTOR_OBS.tipo) { mostrarToast('Elige el tipo', true); return; }
  if (!formularioGestorObsCompleto_()) { mostrarToast('Rellena todos los campos', true); return; }

  if (GESTOR_OBS.tipo === 'cambio') {
    guardarCambioPuntualDesdeGestor_();
    return;
  }
  if (GESTOR_OBS.tipo === 'puntual') {
    guardarTiendaPuntualDesdeGestor_();
    return;
  }
  if (GESTOR_OBS.tipo === 'agrpuntual') {
    guardarAgrpDesdeGestor_();
    return;
  }
  if (GESTOR_OBS.tipo === 'grupos') {
    guardarGpDesdeGestor_();
    return;
  }
  if (GESTOR_OBS.tipo === 'lugar') {
    guardarLugarDesdeGestor_();
    return;
  }
  if (GESTOR_OBS.tipo === 'limites') {
    guardarLimDesdeGestor_();
    return;
  }

  const texto = (document.getElementById('gestor-texto').value || '').trim();
  if (!texto) { document.getElementById('gestor-texto').focus(); return; }

  const dia = (GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.dia) || '';
  const base = { fecha: fecha, dia: dia, agrupacion: '', tienda: '', tipo: 'nota', texto: texto };

  let observaciones = [];
  if (GESTOR_OBS.tipo === 'general') {
    observaciones = [base];
  } else if (GESTOR_OBS.tipo === 'agrupacion') {
    if (!GESTOR_OBS.seleccion) { mostrarToast('Busca y selecciona una agrupación', true); return; }
    observaciones = [Object.assign({}, base, { agrupacion: GESTOR_OBS.seleccion.agrupacion })];
  } else if (GESTOR_OBS.tipo === 'cierre') {
    const seleccion = GESTOR_OBS.seleccion || [];
    if (!seleccion.length) { mostrarToast('Busca y selecciona al menos una tienda', true); return; }
    // Un bloqueo por tienda: misma observación para todas las marcadas.
    observaciones = seleccion.map(function (s) {
      return Object.assign({}, base, { agrupacion: s.agrupacion, tienda: s.tienda, tipo: 'cierre' });
    });
  } else if (GESTOR_OBS.tipo === 'bloqagr') {
    // Un bloqueo por tienda con el mismo motivo: en Bloqueos y cambios se
    // ven juntos en una sola tarjeta (ver aplanarDatosFestivos_).
    observaciones = GESTOR_OBS.bloqAgr.tiendas.map(function (t) {
      return Object.assign({}, base, { agrupacion: GESTOR_OBS.bloqAgr.agrupacion, tienda: t.nombre, tipo: 'cierre' });
    });
  }
  const textoHecho = GESTOR_OBS.tipo === 'bloqagr'
    ? parsearNombreAgrupacion(GESTOR_OBS.bloqAgr.agrupacion).titulo + ' bloqueada (' + observaciones.length + (observaciones.length === 1 ? ' tienda)' : ' tiendas)')
    : (observaciones.length > 1 ? observaciones.length + ' bloqueos guardados' : 'Guardado');

  const btnGuardar = document.getElementById('modal-confirm-btn');
  GESTOR_OBS.guardando = true;
  if (btnGuardar) { btnGuardar.disabled = true; btnGuardar.textContent = 'Guardando…'; }

  // Se guardan una a una (no en paralelo) para no saturar el backend de
  // Apps Script con llamadas simultáneas cuando se cierran varias tiendas
  // a la vez. Se guarda también el id que devuelve cada guardado, para
  // poder añadir la observación al caché local de "Gestión festivos" sin
  // tener que volver a pedir todo el rango al servidor (ver
  // agregarObservacionesACacheFestivos_ más abajo).
  const guardados = [];
  let cadena = Promise.resolve();
  observaciones.forEach(function (obs) {
    cadena = cadena.then(function () {
      return guardarObservacionPromise_(obs).then(function (res) {
        guardados.push(Object.assign({}, obs, { id: res && res.id }));
      });
    });
  });

  cadena
    .then(function () {
      cerrarModal();
      mostrarToast(textoHecho);
      if (document.getElementById('calendar-body')) cargarCalendario();
      if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
      if (ESTADO.vista === 'administracion' && ESTADO_ADMIN.seccionActiva === 'festivos') {
        agregarObservacionesACacheFestivos_(fecha, dia, guardados);
      }
    })
    .catch(function (err) {
      GESTOR_OBS.guardando = false;
      if (btnGuardar) { btnGuardar.disabled = false; btnGuardar.textContent = 'Guardar'; }
      mostrarErrorServidor(err);
      // Si ya se había bloqueado alguna antes del fallo, se vuelve a leer el
      // día para que al reintentar solo se bloqueen las que faltan.
      if (guardados.length && GESTOR_OBS.tipo === 'bloqagr') {
        const hechas = guardados.map(function (o) { return o.tienda; });
        GESTOR_OBS.bloqAgr.tiendas = GESTOR_OBS.bloqAgr.tiendas.filter(function (t) { return hechas.indexOf(t.nombre) === -1; });
        actualizarBotonGuardarGestor_();
      }
    });
}

/** Valida y guarda uno o varios "cambios puntuales" (cada tienda marcada
 *  sale, solo esa fecha, por la agrupación destino — o por las dos si es
 *  doble salida), llamando a guardarExcepcionTienda una vez por tienda. */
function guardarCambioPuntualDesdeGestor_() {
  if (GESTOR_OBS.cambioEditar) { guardarEdicionCambioPuntual_(); return; }
  const fecha = GESTOR_OBS.fecha;
  const dia = (GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.dia) || '';
  const sel = GESTOR_OBS.seleccion || {};
  const origenes = sel.origenes || [];
  if (!origenes.length) { mostrarToast('Busca y marca al menos una tienda', true); return; }
  if (!sel.destino) { mostrarToast('Elige la agrupación destino', true); return; }
  const esDoble = sel.modo === 'doble';
  const camposDestino = ['c60', 'pta', 'cart'].filter(function (c) { return (sel.campos || []).indexOf(c) !== -1; });
  const camposCompartidos = camposDestino.filter(function (c) { return (sel.compartidos || []).indexOf(c) !== -1; });
  if (esDoble && !camposDestino.length) {
    mostrarToast('Marca qué naves (60, PTA o CARTAMA) salen por ' + parsearNombreAgrupacion(sel.destino).titulo, true);
    return;
  }
  const camposExtra = esDoble ? extrasPayloadGestorObs_(sel) : null;

  const btnGuardar = document.getElementById('modal-confirm-btn');
  GESTOR_OBS.guardando = true;
  if (btnGuardar) { btnGuardar.disabled = true; btnGuardar.textContent = 'Guardando…'; }

  // Uno por tienda, en serie (no en paralelo), igual que los bloqueos.
  // Si falla uno a mitad, los anteriores ya quedan guardados: se avisa y se
  // recarga igualmente para que se vea lo que sí entró.
  let guardadosOk = 0;
  let cadena = Promise.resolve();
  origenes.forEach(function (o) {
    cadena = cadena.then(function () {
      return llamarApi_('guardarExcepcionTienda', [{
        fecha: fecha,
        dia: dia,
        agrupacionOrigen: o.agrupacion,
        tienda: o.tienda,
        agrupacionDestino: sel.destino,
        transito: (sel.transitoOverride != null ? sel.transitoOverride : null),
        modo: esDoble ? 'doble' : 'mover',
        camposDestino: esDoble ? camposDestino : null,
        camposCompartidos: esDoble ? camposCompartidos : null,
        camposExtra: esDoble ? camposExtra : null
      }]).then(function () { guardadosOk++; });
    });
  });

  function refrescar() {
    if (document.getElementById('calendar-body')) cargarCalendario();
    if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
    if (ESTADO.vista === 'administracion' && ESTADO_ADMIN.seccionActiva === 'festivos') {
      recargarDiaFestivos_(fecha);
    }
  }

  cadena
    .then(function () {
      cerrarModal();
      const n = origenes.length;
      mostrarToast(esDoble
        ? (n > 1 ? n + ' dobles salidas guardadas' : 'Doble salida guardada')
        : (n > 1 ? n + ' cambios puntuales guardados' : 'Cambio puntual guardado'));
      refrescar();
    })
    .catch(function (err) {
      GESTOR_OBS.guardando = false;
      if (btnGuardar) { btnGuardar.disabled = false; actualizarBotonGuardarGestor_(); }
      if (guardadosOk > 0) {
        // Quita de la selección las que ya se guardaron, para poder
        // reintentar solo las que faltan.
        origenes.splice(0, guardadosOk);
        actualizarSeleccionGestorObs_();
        refrescar();
      }
      mostrarErrorServidor(err);
    });
}

/* ---------------- TIENDA PUNTUAL ----------------
 * Tienda que ese día NO sale por ninguna agrupación y se añade solo para
 * esa fecha a una agrupación (la plantilla no cambia). El listado es el
 * mismo que "Añadir tienda" en un conteo especial: las tiendas de
 * Configuración tiendas (GIDT) que ese día no están ya, por defecto solo
 * las que alguna vez van en esa agrupación ("Ver todas las tiendas" para
 * el resto). Si se marca una que ese día ya sale por OTRA agrupación, no
 * se duplica: se guarda como cambio puntual de los de siempre. */

function nuevoEstadoPuntualGestorObs_() {
  return { agrupacion: null, seleccionadas: [], limites: {}, verTodas: false, limPropio: false, confirmado: false, filtro: '' };
}

function esDiaEspecialGestorObs_() {
  const d = GESTOR_OBS.datosDia || {};
  return !!d.diaEspecial || /^ESPECIAL/i.test(String(d.dia || ''));
}

/** Tipos de «Añadir observación» que no se pueden usar en un conteo
 *  especial (se hacen directamente en Rutas y tiendas del conteo). */
const TIPOS_BLOQ_ESPECIAL_GESTOR_ = ['cierre', 'bloqagr', 'cambio', 'lugar', 'puntual', 'agrpuntual', 'grupos'];

/** Aviso encima de la ventana al pulsar un tipo bloqueado en conteo especial. */
function mostrarAvisoEspecialGestorObs_(tipo) {
  const nombres = {
    cierre: 'Bloquear tienda', bloqagr: 'Bloquear agrupación', cambio: 'Cambio puntual', lugar: 'Hora y lugar', puntual: 'Tienda puntual',
    agrpuntual: 'Agrupación puntual', grupos: 'Grupos de palets'
  };
  const comoHacerlo = {
    cierre: 'Bloquea las casillas (60 / PTA / CART.) de la tienda directamente en su fila.',
    bloqagr: 'Quita la ruta directamente en el conteo especial: solo afecta a ese día.',
    cambio: 'Usa el botón de mover (flechas) de la tienda o, si tiene que salir por dos agrupaciones, el botón nuevo de doble salida (copiar).',
    lugar: 'Usa el lápiz que hay junto al nombre de la agrupación: en un conteo especial solo afecta a ese día.',
    puntual: 'Usa «Añadir tienda» en la ruta por la que tiene que salir.',
    agrpuntual: 'Añade la ruta directamente en el conteo especial.',
    grupos: 'Usa «Grupos de palets» de la ruta: en un conteo especial solo afecta a ese día.'
  };
  const previo = document.getElementById('gestor-aviso-especial');
  if (previo) previo.remove();
  const capa = document.createElement('div');
  capa.id = 'gestor-aviso-especial';
  capa.className = 'gestor-aviso-especial';
  capa.innerHTML =
    '<div class="gestor-aviso-especial-caja" role="alertdialog" aria-modal="true">' +
      '<div class="gestor-aviso-especial-icono">' +
        '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>' +
      '</div>' +
      '<div class="gestor-aviso-especial-titulo">' + escapeHtml(nombres[tipo] || 'Esta opción') + ' no está disponible en un conteo especial</div>' +
      '<p>Un conteo especial tiene su propia plantilla solo para ese día, así que los cambios se hacen directamente en <b>Diseño › Rutas y tiendas</b>, en el conteo especial de esa fecha.</p>' +
      '<p class="gestor-aviso-especial-como">' + escapeHtml(comoHacerlo[tipo] || '') + '</p>' +
      '<div class="gestor-aviso-especial-acciones"><button type="button" class="modal-confirm" id="gestor-aviso-especial-ok">Entendido</button></div>' +
    '</div>';
  document.body.appendChild(capa);
  function cerrar() { capa.remove(); document.removeEventListener('keydown', alTeclado, true); }
  function alTeclado(e) {
    if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); cerrar(); }
  }
  document.addEventListener('keydown', alTeclado, true);
  capa.addEventListener('click', function (e) { if (e.target === capa) cerrar(); });
  const ok = document.getElementById('gestor-aviso-especial-ok');
  ok.onclick = cerrar;
  ok.focus();
}

/** Tiendas de Configuración tiendas (se piden una vez por apertura). */
function cargarTiendasConfigPuntualGestorObs_() {
  if (GESTOR_OBS.tiendasConfig || GESTOR_OBS.cargandoTiendasConfig) return;
  GESTOR_OBS.cargandoTiendasConfig = true;
  llamarApi_('getTiendasConfig', [])
    .then(function (lista) {
      GESTOR_OBS.cargandoTiendasConfig = false;
      GESTOR_OBS.tiendasConfig = lista || [];
      if (GESTOR_OBS.tipo === 'puntual') pintarPuntualGestorObs_();
      if (GESTOR_OBS.tipo === 'agrpuntual') pintarAgrpGestorObs_();
      if (GESTOR_OBS.tipo === 'agrupacion') pintarFechasNotaGestorObs_();
    })
    .catch(function (err) {
      GESTOR_OBS.cargandoTiendasConfig = false;
      // Sin el tránsito no hay fechas que proponer: la nota se escribe a mano.
      const campoFechas = document.getElementById('gestor-fechas-campo');
      if (campoFechas) campoFechas.style.display = 'none';
      const lista = document.getElementById('gestor-puntual-lista');
      if (lista) lista.innerHTML = '<div class="modal-plantilla-tienda-vacio">No se ha podido cargar el listado de tiendas.</div>';
      mostrarErrorServidor(err);
    });
}

/** Dónde está cada tienda ese día (según el conteo cargado): clave ->
 *  { nombre, agrupacion, entra } (entra = ya entra en algún sitio por un
 *  cambio puntual o es ya una tienda puntual). */
function tiendasDelDiaPuntualGestorObs_() {
  const mapa = {};
  ((GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.secciones) || []).forEach(function (s) {
    (s.tiendas || []).forEach(function (t) {
      const k = claveComparableTienda_(t.nombre);
      const previo = mapa[k];
      if (t.entraPorExcepcion) {
        mapa[k] = { nombre: t.nombre, agrupacion: s.nombre, entra: true };
      } else if (!previo) {
        mapa[k] = { nombre: t.nombre, agrupacion: s.nombre, entra: false };
      }
    });
  });
  return mapa;
}

/** Candidatas para la agrupación elegida: { todas, deLaAgrupacion, enOtra }. */
function candidatasPuntualGestorObs_() {
  const p = GESTOR_OBS.puntual;
  const enElDia = tiendasDelDiaPuntualGestorObs_();
  const enOtra = {};
  const todas = (GESTOR_OBS.tiendasConfig || [])
    .filter(function (t) {
      const info = enElDia[claveComparableTienda_(t.tienda)];
      if (!info) return true;
      // Ya sale por esta agrupación, o ya entra en algún sitio por un
      // cambio puntual / tienda puntual: no se ofrece.
      if (info.entra || info.agrupacion === p.agrupacion) return false;
      enOtra[t.tienda] = info;
      return true;
    })
    .sort(function (a, b) { return a.tienda.localeCompare(b.tienda); });
  const claveRuta = claveAgrupacionJs_(p.agrupacion);
  const deLaAgrupacion = todas.filter(function (t) {
    return (t.agrupaciones || []).some(function (a) { return claveAgrupacionJs_(a) === claveRuta; });
  });
  return { todas: todas, deLaAgrupacion: deLaAgrupacion, enOtra: enOtra };
}

/** Pinta todo el bloque "Tienda puntual" según el estado actual. */
function pintarPuntualGestorObs_() {
  const campo = document.getElementById('gestor-puntual-campo');
  if (!campo || GESTOR_OBS.tipo !== 'puntual') return;
  const aviso = document.getElementById('gestor-puntual-aviso');
  const cuerpo = document.getElementById('gestor-puntual-cuerpo');
  const p = GESTOR_OBS.puntual = GESTOR_OBS.puntual || nuevoEstadoPuntualGestorObs_();

  if (!GESTOR_OBS.fecha || !GESTOR_OBS.datosDia) {
    aviso.textContent = GESTOR_OBS.fecha ? 'Cargando las agrupaciones de ese día…' : 'Elige primero la fecha.';
    aviso.classList.toggle('cargando-linea', /^Cargando/.test(aviso.textContent));
    aviso.style.display = '';
    cuerpo.style.display = 'none';
    return;
  }
  if (esDiaEspecialGestorObs_()) {
    aviso.textContent = 'Ese día es un conteo especial: las tiendas se añaden desde Rutas y tiendas (botón «Añadir tienda» de cada ruta).';
    aviso.classList.toggle('cargando-linea', /^Cargando/.test(aviso.textContent));
    aviso.style.display = '';
    cuerpo.style.display = 'none';
    return;
  }
  aviso.style.display = 'none';
  aviso.classList.remove('cargando-linea');
  cuerpo.style.display = '';
  cargarTiendasConfigPuntualGestorObs_();

  // Agrupaciones de ese día a las que aún se puede añadir (no enviadas).
  const selAgr = document.getElementById('gestor-puntual-agrupacion');
  const secciones = (GESTOR_OBS.datosDia.secciones || []).filter(function (s) { return s.estado !== 'enviado'; });
  if (p.agrupacion && !secciones.some(function (s) { return s.nombre === p.agrupacion; })) p.agrupacion = null;
  selAgr.innerHTML = '<option value="">Elige la agrupación…</option>' +
    secciones.map(function (s) {
      return '<option value="' + escapeAttr(s.nombre) + '"' + (s.nombre === p.agrupacion ? ' selected' : '') + '>' + escapeHtml(s.nombre) + '</option>';
    }).join('');

  const resto = document.getElementById('gestor-puntual-resto');
  if (!p.agrupacion) { resto.style.display = 'none'; actualizarBotonGuardarGestor_(); return; }
  resto.style.display = '';

  pintarListaPuntualGestorObs_();
  pintarLimitePuntualGestorObs_();
  pintarColocarPuntualGestorObs_();
  actualizarBotonGuardarGestor_();
}

function pintarListaPuntualGestorObs_() {
  const p = GESTOR_OBS.puntual;
  const listaEl = document.getElementById('gestor-puntual-lista');
  const ayudaEl = document.getElementById('gestor-puntual-ayuda-lista');
  const btnVer = document.getElementById('gestor-puntual-ver-todas');
  const btnMarcar = document.getElementById('gestor-puntual-marcar-todas');
  if (!listaEl) return;
  const titulo = parsearNombreAgrupacion(p.agrupacion).titulo;
  btnVer.textContent = p.verTodas ? ('Ver solo las de ' + titulo) : 'Ver todas las tiendas';

  if (!GESTOR_OBS.tiendasConfig) {
    listaEl.innerHTML = '<div class="modal-plantilla-tienda-vacio cargando-linea"><span class="spinner-mini"></span> Cargando tiendas…</div>';
    ayudaEl.textContent = '';
    return;
  }
  const c = candidatasPuntualGestorObs_();
  // Lo marcado que ya no es válido (p.ej. al cambiar de agrupación) se quita.
  const validas = c.todas.map(function (t) { return t.tienda; });
  p.seleccionadas = p.seleccionadas.filter(function (k) { return validas.indexOf(k) !== -1; });

  const base = p.verTodas ? c.todas : c.deLaAgrupacion;
  const f = String(p.filtro || '').trim().toLowerCase();
  const items = f ? base.filter(function (t) { return t.tienda.toLowerCase().indexOf(f) !== -1; }) : base;
  GESTOR_OBS.puntualVisibles = items;
  GESTOR_OBS.puntualEnOtra = c.enOtra;
  btnMarcar.textContent = f ? ('Marcar las ' + items.length + ' que se ven') : 'Marcar todas';

  if (!items.length) {
    listaEl.innerHTML = '<div class="modal-plantilla-tienda-vacio">' +
      (f ? 'Ninguna tienda coincide.'
         : (p.verTodas ? 'No queda ninguna tienda por añadir ese día.'
                       : 'No queda ninguna tienda de esta agrupación por añadir. Pulsa «Ver todas las tiendas» para elegir otra.')) +
      '</div>';
  } else {
    listaEl.innerHTML = items.map(function (t) {
      const marcada = p.seleccionadas.indexOf(t.tienda) !== -1;
      const otra = c.enOtra[t.tienda];
      return '<button type="button" class="modal-plantilla-tienda-item' + (marcada ? ' activa' : '') + '" data-clave="' + escapeAttr(t.tienda) + '" data-limite="' + escapeAttr(t.limite != null ? t.limite : '') + '">' +
        '<span class="modal-plantilla-tienda-check">' + (marcada ? '✓' : '') + '</span>' +
        '<span>' + escapeHtml(t.tienda) + '</span>' +
        (otra
          ? '<span class="modal-plantilla-tienda-badge en-otra" title="Ese día ya sale por ' + escapeAttr(otra.agrupacion) + '. Si la marcas, será un cambio puntual solo para ese día.">en ' + escapeHtml(parsearNombreAgrupacion(otra.agrupacion).titulo) + '</span>'
          : '') +
      '</button>';
    }).join('');
    listaEl.querySelectorAll('[data-clave]').forEach(function (btn) {
      btn.onclick = function () {
        const clave = btn.getAttribute('data-clave');
        p.limites[clave] = btn.getAttribute('data-limite') || '';
        const i = p.seleccionadas.indexOf(clave);
        if (i === -1) p.seleccionadas.push(clave); else p.seleccionadas.splice(i, 1);
        p.confirmado = false;
        btn.classList.toggle('activa', i === -1);
        btn.querySelector('.modal-plantilla-tienda-check').textContent = i === -1 ? '✓' : '';
        pintarLimitePuntualGestorObs_();
        actualizarAyudaListaPuntualGestorObs_();
        actualizarBotonGuardarGestor_();
      };
    });
  }
  actualizarAyudaListaPuntualGestorObs_();
}

function actualizarAyudaListaPuntualGestorObs_() {
  const p = GESTOR_OBS.puntual;
  const ayudaEl = document.getElementById('gestor-puntual-ayuda-lista');
  if (!ayudaEl) return;
  const n = p.seleccionadas.length;
  const enOtra = GESTOR_OBS.puntualEnOtra || {};
  const nCambio = p.seleccionadas.filter(function (k) { return !!enOtra[k]; }).length;
  let txt = n ? (n === 1 ? '1 tienda marcada.' : n + ' tiendas marcadas.') : '';
  if (nCambio) txt += ' ' + (nCambio === 1 ? '1 ya sale' : nCambio + ' ya salen') + ' ese día por otra agrupación: se guardará' + (nCambio === 1 ? '' : 'n') + ' como cambio puntual.';
  if (!p.verTodas) txt += (txt ? ' ' : '') + '¿No aparece la tienda? Pulsa «Ver todas las tiendas». Tiene que estar activa en GIDT.';
  ayudaEl.textContent = txt;
}

function pintarLimitePuntualGestorObs_() {
  const p = GESTOR_OBS.puntual;
  const hint = document.getElementById('gestor-puntual-lim-general');
  const toggle = document.getElementById('gestor-puntual-lim-toggle');
  const input = document.getElementById('gestor-puntual-lim');
  if (!hint) return;
  const n = p.seleccionadas.length;
  const enOtra = GESTOR_OBS.puntualEnOtra || {};
  if (n === 1) {
    const limGeneral = p.limites[p.seleccionadas[0]];
    hint.innerHTML = limGeneral
      ? '<span class="num">' + escapeHtml(limGeneral) + '</span><span>El límite general de la tienda (viene de GIDT).</span>'
      : '<span class="modal-campo-ayuda" style="margin:0">Esta tienda no tiene límite general en GIDT (sin límite).</span>';
  } else if (n > 1) {
    hint.innerHTML = '<span class="modal-campo-ayuda" style="margin:0">Cada tienda usará su límite general (de GIDT).</span>';
  } else {
    hint.innerHTML = '<span class="modal-campo-ayuda" style="margin:0">Elige primero la tienda.</span>';
  }
  // El límite "distinto solo este día" solo con una tienda puntual (a un
  // cambio puntual no se le cambia el límite).
  const puede = n === 1 && !enOtra[p.seleccionadas[0]];
  if (!puede && p.limPropio) { p.limPropio = false; input.value = ''; }
  toggle.style.display = puede ? '' : 'none';
  toggle.textContent = p.limPropio ? 'Usar el límite general' : 'Poner un límite distinto solo para este día…';
  input.style.display = p.limPropio ? '' : 'none';
}

/** Desplegables "Posición" y "Grupo de palets" con lo que tiene ese día la
 *  agrupación elegida. */
function pintarColocarPuntualGestorObs_() {
  const p = GESTOR_OBS.puntual;
  const selPos = document.getElementById('gestor-puntual-pos');
  const selGrupo = document.getElementById('gestor-puntual-grupo');
  if (!selPos || !selGrupo) return;
  const seccion = ((GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.secciones) || []).filter(function (s) { return s.nombre === p.agrupacion; })[0];
  const tiendas = seccion ? (seccion.tiendas || []).filter(function (t) { return !t.salePorExcepcion; }) : [];
  const posPrevia = selPos.value;
  const grupoPrevio = selGrupo.value;
  // Desde la plantilla (fechas lejanas) las filas no son de ese día: solo
  // se ofrece al principio / al final.
  const puedeDebajo = !GESTOR_OBS.datosDiaDePlantilla;
  selPos.innerHTML = '<option value="final">Al final</option><option value="inicio">Al principio</option>' +
    (puedeDebajo ? tiendas.map(function (t) {
      return '<option value="' + escapeAttr(t.row) + '">Debajo de ' + escapeHtml(t.nombre) + '</option>';
    }).join('') : '');
  if (posPrevia && selPos.querySelector('option[value="' + CSS.escape(posPrevia) + '"]')) selPos.value = posPrevia;

  const grupos = [];
  const vistos = {};
  tiendas.forEach(function (t) {
    if (!t.notaGrupoId) return;
    if (!vistos[t.notaGrupoId]) {
      vistos[t.notaGrupoId] = { id: t.notaGrupoId, texto: t.nota || 'Grupo', limite: t.notaLimite, n: 0, nombres: [] };
      grupos.push(vistos[t.notaGrupoId]);
    }
    vistos[t.notaGrupoId].n++;
    vistos[t.notaGrupoId].nombres.push(t.nombre);
  });
  selGrupo.innerHTML = '<option value="">Sin grupo</option>' + grupos.map(function (g) {
    return '<option value="' + escapeAttr(g.id) + '">' + escapeHtml(textoOpcionGrupoPalets_(g)) + '</option>';
  }).join('') +
    '<option value="__nuevo__">+ Crear grupo nuevo solo para este día…</option>';
  if (grupoPrevio && selGrupo.querySelector('option[value="' + CSS.escape(grupoPrevio) + '"]')) selGrupo.value = grupoPrevio;
  selGrupo.disabled = false;
  const cajaNuevo = document.getElementById('gestor-puntual-grupo-nuevo');
  if (cajaNuevo) cajaNuevo.style.display = selGrupo.value === '__nuevo__' ? '' : 'none';
}

/** Engancha los controles del bloque "Tienda puntual" (una vez, al crear el formulario). */
function conectarControlesPuntualGestorObs_(wrap) {
  const st = function () { return GESTOR_OBS.puntual || (GESTOR_OBS.puntual = nuevoEstadoPuntualGestorObs_()); };
  wrap.querySelector('#gestor-puntual-agrupacion').addEventListener('change', function (e) {
    const p = st();
    p.agrupacion = e.target.value || null;
    p.confirmado = false;
    const pos = document.getElementById('gestor-puntual-pos');
    const grupo = document.getElementById('gestor-puntual-grupo');
    if (pos) pos.value = 'final';
    if (grupo) grupo.value = '';
    pintarPuntualGestorObs_();
  });
  let temporizador = null;
  wrap.querySelector('#gestor-puntual-buscar').addEventListener('input', function (e) {
    const el = e.target;
    const ini = el.selectionStart, fin = el.selectionEnd;
    el.value = el.value.toUpperCase();
    el.setSelectionRange(ini, fin);
    clearTimeout(temporizador);
    temporizador = setTimeout(function () { st().filtro = el.value; pintarListaPuntualGestorObs_(); }, 150);
  });
  wrap.querySelector('#gestor-puntual-ver-todas').addEventListener('click', function () {
    st().verTodas = !st().verTodas;
    pintarListaPuntualGestorObs_();
  });
  wrap.querySelector('#gestor-puntual-marcar-todas').addEventListener('click', function () {
    const p = st();
    const enOtra = GESTOR_OBS.puntualEnOtra || {};
    (GESTOR_OBS.puntualVisibles || []).forEach(function (t) {
      // Las que ese día ya salen por otra agrupación se marcan una a una
      // (serían un cambio puntual), no en bloque.
      if (enOtra[t.tienda]) return;
      p.limites[t.tienda] = t.limite != null ? String(t.limite) : '';
      if (p.seleccionadas.indexOf(t.tienda) === -1) p.seleccionadas.push(t.tienda);
    });
    pintarListaPuntualGestorObs_();
    pintarLimitePuntualGestorObs_();
  });
  wrap.querySelector('#gestor-puntual-desmarcar-todas').addEventListener('click', function () {
    st().seleccionadas = [];
    pintarListaPuntualGestorObs_();
    pintarLimitePuntualGestorObs_();
  });
  wrap.querySelector('#gestor-puntual-grupo').addEventListener('change', function (e) {
    const cajaNuevo = document.getElementById('gestor-puntual-grupo-nuevo');
    const nuevo = e.target.value === '__nuevo__';
    if (cajaNuevo) cajaNuevo.style.display = nuevo ? '' : 'none';
    if (nuevo) setTimeout(function () { const i = document.getElementById('gestor-puntual-gn-texto'); if (i) i.focus(); }, 0);
  });
  wrap.querySelector('#gestor-puntual-gn-texto').addEventListener('input', function (e) {
    const el = e.target;
    const ini = el.selectionStart, fin = el.selectionEnd;
    el.value = el.value.toUpperCase();
    el.setSelectionRange(ini, fin);
  });
  wrap.querySelector('#gestor-puntual-gn-limite').addEventListener('input', function (e) {
    e.target.value = e.target.value.replace(/[^0-9]/g, '');
  });
  wrap.querySelector('#gestor-puntual-lim-toggle').addEventListener('click', function () {
    const p = st();
    p.limPropio = !p.limPropio;
    const input = document.getElementById('gestor-puntual-lim');
    if (!p.limPropio) input.value = '';
    pintarLimitePuntualGestorObs_();
    if (p.limPropio) input.focus();
  });
}

/** Guarda la(s) tienda(s) puntual(es) en una sola llamada (todo o nada). */
function guardarTiendaPuntualDesdeGestor_() {
  const fecha = GESTOR_OBS.fecha;
  const p = GESTOR_OBS.puntual || {};
  if (!p.agrupacion) { mostrarToast('Elige la agrupación', true); return; }
  if (!(p.seleccionadas && p.seleccionadas.length)) { mostrarToast('Marca al menos una tienda', true); return; }
  const enOtra = GESTOR_OBS.puntualEnOtra || {};
  const cambios = p.seleccionadas.filter(function (k) { return !!enOtra[k]; });
  const titulo = parsearNombreAgrupacion(p.agrupacion).titulo;

  if (cambios.length && !p.confirmado) {
    const una = cambios.length === 1;
    abrirConfirmPuntualPlantilla_(
      una ? 'Esta tienda ya sale ese día por otra agrupación' : 'Estas tiendas ya salen ese día por otra agrupación',
      '<p class="confirm-puntual-intro">El <b>' + escapeHtml(formatearFechaLarga(fecha)) + '</b>:</p>' +
      '<ul class="confirm-puntual-lista">' + cambios.map(function (k) {
        const info = enOtra[k];
        return '<li><b>' + escapeHtml(info.nombre) + '</b> sale por <b>' + escapeHtml(parsearNombreAgrupacion(info.agrupacion).titulo) + '</b></li>';
      }).join('') + '</ul>' +
      '<p>¿Pasarla' + (una ? '' : 's') + ' a <b>' + escapeHtml(titulo) + '</b> como <b>cambio puntual solo para ese día</b>?</p>' +
      '<p class="confirm-puntual-nota">En su agrupación de siempre saldrá' + (una ? '' : 'n') + ' marcada' + (una ? '' : 's') + ' como "sale por excepción" y mantiene' + (una ? '' : 'n') + ' su límite.</p>',
      una ? 'Sí, como cambio puntual' : ('Sí, las ' + cambios.length + ' como cambio puntual'),
      function () {
        p.confirmado = true;
        guardarTiendaPuntualDesdeGestor_();
      }
    );
    return;
  }

  let limite = '';
  if (p.limPropio && p.seleccionadas.length === 1) {
    limite = (document.getElementById('gestor-puntual-lim').value || '').trim().replace(',', '.');
    if (limite === '' || isNaN(Number(limite)) || Number(limite) < 0) { document.getElementById('gestor-puntual-lim').focus(); return; }
    // Igual que el general: se guarda como "usa el general".
    const general = p.limites[p.seleccionadas[0]];
    if (general !== '' && general != null && Number(general) === Number(limite)) limite = '';
  }
  const posValor = (document.getElementById('gestor-puntual-pos') || {}).value || 'final';
  const grupoSel = (document.getElementById('gestor-puntual-grupo') || {}).value || '';
  const grupoNuevo = grupoSel === '__nuevo__';
  const grupoValor = grupoNuevo ? '' : grupoSel;
  const grupoNuevoLimite = grupoNuevo ? ((document.getElementById('gestor-puntual-gn-limite') || {}).value || '').trim() : '';
  // El nombre del grupo es opcional: vacío → «GRUPO MÁX. n».
  const grupoNuevoTexto = grupoNuevo ? (((document.getElementById('gestor-puntual-gn-texto') || {}).value || '').trim() || ('GRUPO MÁX. ' + grupoNuevoLimite)) : '';
  if (grupoNuevo && (!/^\d+$/.test(grupoNuevoLimite) || Number(grupoNuevoLimite) < 1)) {
    mostrarToast('Pon el límite de palets del grupo nuevo', true);
    return;
  }
  const posicion = (posValor === 'final' || posValor === 'inicio') ? posValor : 'debajo';

  const btnGuardar = document.getElementById('modal-confirm-btn');
  GESTOR_OBS.guardando = true;
  if (btnGuardar) { btnGuardar.disabled = true; btnGuardar.textContent = 'Guardando…'; }

  llamarApi_('guardarTiendaPuntual', [{
    fecha: fecha,
    agrupacion: p.agrupacion,
    tiendas: p.seleccionadas.slice(),
    limite: limite,
    posicion: posicion,
    debajoTienda: posicion === 'debajo' ? posValor : null,
    grupoId: grupoValor || null,
    grupoNuevoTexto: grupoNuevoTexto || null,
    grupoNuevoLimite: grupoNuevoLimite || null
  }])
    .then(function (res) {
      cerrarModal();
      const nP = (res && res.puntuales) || 0;
      const nC = (res && res.cambios) || 0;
      const partes = [];
      if (nP) partes.push(nP === 1 ? 'Tienda puntual guardada' : nP + ' tiendas puntuales guardadas');
      if (nC) partes.push(nC === 1 ? '1 cambio puntual' : nC + ' cambios puntuales');
      mostrarToast(partes.join(' y ') || 'Guardado');
      if (document.getElementById('calendar-body')) cargarCalendario();
      if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
      if (ESTADO.vista === 'administracion' && ESTADO_ADMIN.seccionActiva === 'festivos') recargarDiaFestivos_(fecha);
    })
    .catch(function (err) {
      GESTOR_OBS.guardando = false;
      p.confirmado = false;
      if (btnGuardar) { btnGuardar.disabled = false; actualizarBotonGuardarGestor_(); }
      mostrarErrorServidor(err);
    });
}

/* ---------------- AGRUPACIÓN PUNTUAL ----------------
 * Una agrupación que ese día NO sale se añade solo para esa fecha. Se
 * elige entre las agrupaciones de otros días (se copia la del día más
 * cercano: agencia, notas de carga, grupos de palets...) y se marcan las
 * tiendas. Las que ese día ya salen por otra agrupación hay que decir, una
 * a una, si salen solo por la puntual (cambio puntual) o por las dos
 * (doble salida). La plantilla de Rutas y tiendas no cambia. */

function nuevoEstadoAgrpGestorObs_() {
  return { agrupacion: null, lista: null, listaFecha: null, cargando: false, seleccionadas: [], modos: {}, verTodas: false, filtro: '' };
}

/** Agrupaciones que se pueden añadir ese día (se piden una vez por fecha). */
function cargarListaAgrpGestorObs_() {
  const a = GESTOR_OBS.agrp;
  const fecha = GESTOR_OBS.fecha;
  if (!fecha || a.cargando || (a.lista && a.listaFecha === fecha)) return;
  a.cargando = true;
  llamarApi_('getAgrupacionesPuntual', [fecha])
    .then(function (lista) {
      if (GESTOR_OBS.agrp !== a || GESTOR_OBS.fecha !== fecha) return;
      a.cargando = false;
      a.lista = lista || [];
      a.listaFecha = fecha;
      if (GESTOR_OBS.tipo === 'agrpuntual') pintarAgrpGestorObs_();
    })
    .catch(function (err) {
      a.cargando = false;
      const aviso = document.getElementById('gestor-agrp-aviso');
      if (aviso) { aviso.textContent = 'No se han podido cargar las agrupaciones.'; aviso.style.display = ''; }
      mostrarErrorServidor(err);
    });
}

/* Otra salida de una agrupación que YA sale ese día (a.repetida): la misma
 * agencia con otra hora u otra nave de carga, solo para esa fecha.
 * Supabase: crear_otra_salida_puntual. */
let OTRA_SALIDA_PUNTUAL_ = null; // null = sin preguntar; true / false
function puedeOtraSalidaPuntual_(alSaberlo) {
  if (OTRA_SALIDA_PUNTUAL_ === null) {
    OTRA_SALIDA_PUNTUAL_ = false;
    llamarRpcSupabase_('admite_otra_salida_puntual', {})
      .then(function (r) { OTRA_SALIDA_PUNTUAL_ = r === true; if (OTRA_SALIDA_PUNTUAL_ && alSaberlo) alSaberlo(); })
      .catch(function (err) { if (!err || err.code !== 'PGRST202') OTRA_SALIDA_PUNTUAL_ = null; });
  }
  return OTRA_SALIDA_PUNTUAL_ === true;
}

/** Agrupaciones que ya salen ese día y se pueden repetir. */
function repetiblesAgrpGestorObs_() {
  if (!puedeOtraSalidaPuntual_()) return [];
  return ((GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.secciones) || []).filter(function (s) { return !s.puntual; });
}

function seccionRepetidaAgrpGestorObs_() {
  const a = GESTOR_OBS.agrp || {};
  if (!a.repetida) return null;
  return repetiblesAgrpGestorObs_().filter(function (s) { return s.nombre === a.agrupacion; })[0] || null;
}

/** true si lo que se añade o modifica es otra salida de una agrupación que ya
 *  está ese día: va aparte, con sus tiendas y sus palets. */
function esOtraSalidaAgrpGestorObs_() {
  const a = GESTOR_OBS.agrp || {};
  if (!a.editando) return !!a.repetida;
  const clave = claveAgrupacionJs_(a.agrupacion);
  return ((GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.secciones) || []).some(function (s) { return !s.puntual && claveAgrupacionJs_(s.nombre) === clave; });
}

/** { lugar, error } de lo que hay puesto en nave y hora. La nueva salida no
 *  puede empezar a la misma hora en la misma nave que otra de la agencia. */
function lugarAgrpGestorObs_() {
  const a = GESTOR_OBS.agrp || {};
  const ubic = document.getElementById('modal-ruta-ubicacion');
  if (!a.repetida || !ubic || !ubic.closest('#gestor-agrp-lugar')) return { lugar: null, error: '' };
  const h1 = document.getElementById('modal-ruta-hora').value, h2 = document.getElementById('modal-ruta-hora-hasta').value;
  if (!ubic.value) return { lugar: null, error: 'Elige la nave de carga.' };
  if (h2 && !h1) return { lugar: null, error: 'Falta la hora de inicio.' };
  const lugar = parsearNombreAgrupacion(leerFormEditarRuta_({ nombre: 'X', hora: '' })).ubicacion;
  const inicio = function (h) { const m = String(h || '').match(/\d{1,2}:\d{2}/); return m ? m[0].replace(/^0/, '') : ''; };
  const nuevo = dividirNombreRutaPlantilla_('X (' + lugar + ')');
  const clave = claveAgrupacionJs_(a.agrupacion);
  const titulo = parsearNombreAgrupacion(a.agrupacion).titulo;
  let error = '';
  ((GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.secciones) || []).forEach(function (s) {
    if (error || claveAgrupacionJs_(s.nombre) !== clave) return;
    [parsearNombreAgrupacion(s.nombre).ubicacion, s.lugarDia && s.lugarDia.lugar].forEach(function (otro) {
      if (error || !otro) return;
      const o = dividirNombreRutaPlantilla_('X (' + otro + ')');
      if (o.ubicacion.toUpperCase() !== nuevo.ubicacion.toUpperCase()) return;
      if (!inicio(nuevo.hora)) error = titulo + ' ya carga en ' + otro + ': pon otra hora o elige otra nave.';
      else if (inicio(nuevo.hora) === inicio(o.hora)) error = titulo + ' ya carga en ' + otro + '. Tiene que ser a otra hora o en otra nave.';
    });
  });
  return { lugar: error ? null : lugar, error: error };
}

/** Nave y hora de carga de la otra salida (solo si a.repetida). */
function pintarLugarAgrpGestorObs_() {
  const a = GESTOR_OBS.agrp || {};
  const caja = document.getElementById('gestor-agrp-lugar');
  if (!caja) return;
  const sec = seccionRepetidaAgrpGestorObs_();
  if (!sec) { caja.style.display = 'none'; caja.innerHTML = ''; a.lugarDe = null; return; }
  caja.style.display = '';
  // «Hora y lugar» usa los mismos campos: solo puede haber unos en la ventana.
  const otro = document.getElementById('gestor-lugar-editor');
  if (otro) otro.innerHTML = '';
  if (a.lugarDe !== sec.nombre) {
    a.lugarDe = sec.nombre;
    const partes = partesSeccion_(sec);
    const nave = dividirNombreRutaPlantilla_('X (' + (partes.ubicacion || '') + ')').ubicacion;
    caja.innerHTML =
      '<div class="gestor-lugar-comparar">' +
        '<div><small>La que ya sale</small><b>' + escapeHtml(partes.ubicacion || 'sin hora ni lugar') + '</b></div>' +
        '<span aria-hidden="true">+</span>' +
        '<div class="nuevo"><small>La nueva, solo el ' + escapeHtml(ddmmGestorObs_(GESTOR_OBS.fecha)) + '</small><b id="gestor-agrp-lugar-nuevo"></b></div>' +
      '</div>' +
      '<div class="gestor-lugar-form">' + formEditarRutaHtml_({ ubicacion: nave, hora: '' }) + '</div>' +
      '<div class="gestor-agrp-lugar-error" id="gestor-agrp-lugar-error"></div>';
    ['modal-ruta-ubicacion', 'modal-ruta-hora', 'modal-ruta-hora-hasta'].forEach(function (id) {
      const el = document.getElementById(id);
      ['input', 'change'].forEach(function (ev) { el.addEventListener(ev, refrescarLugarAgrpGestorObs_); });
    });
  }
  refrescarLugarAgrpGestorObs_();
}

function refrescarLugarAgrpGestorObs_() {
  const nuevo = document.getElementById('gestor-agrp-lugar-nuevo');
  if (!nuevo) return;
  const l = lugarAgrpGestorObs_();
  nuevo.textContent = l.lugar || '—';
  nuevo.parentNode.classList.toggle('cambia', !!l.lugar);
  document.getElementById('gestor-agrp-lugar-error').textContent = l.error || '';
  actualizarBotonGuardarGestor_();
}

function agrpElegidaGestorObs_() {
  const a = GESTOR_OBS.agrp;
  if (a.repetida) {
    const sec = seccionRepetidaAgrpGestorObs_();
    if (!sec) return null;
    const vistos = {};
    const grupos = [];
    // Con grupos puntuales no se ofrecen: se copian los de siempre.
    if (!sec.gruposPuntuales) (sec.tiendas || []).forEach(function (t) {
      if (!t.notaGrupoId || !t.nota || vistos[t.nota]) return;
      vistos[t.nota] = true;
      grupos.push({ texto: t.nota, limite: t.notaLimite });
    });
    return { nombre: sec.nombre, dia: null, repetida: true, grupos: grupos,
      tiendas: (sec.tiendas || []).filter(function (t) { return !t.salePorExcepcion && !t.entraPorExcepcion; }).map(function (t) { return t.nombre; }) };
  }
  return (a.lista || []).filter(function (x) { return x.nombre === a.agrupacion; })[0] || null;
}

/** Candidatas: { todas, deLaAgrupacion, enOtra }. No se ofrecen las que
 *  ese día ya entran en algún sitio por un cambio puntual o tienda puntual. */
function candidatasAgrpGestorObs_() {
  const elegida = agrpElegidaGestorObs_();
  // Otra salida: va aparte, da igual por dónde salga ya cada tienda.
  const enElDia = esOtraSalidaAgrpGestorObs_() ? {} : tiendasDelDiaPuntualGestorObs_();
  const enOtra = {};
  const todas = (GESTOR_OBS.tiendasConfig || [])
    .filter(function (t) {
      const info = enElDia[claveComparableTienda_(t.tienda)];
      if (!info) return true;
      // Ya va en esta misma agrupación (al modificarla): es suya.
      if (info.agrupacion === GESTOR_OBS.agrp.agrupacion) return true;
      if (info.entra) return false;
      enOtra[t.tienda] = info;
      return true;
    })
    .sort(function (x, y) { return x.tienda.localeCompare(y.tienda); });
  const suyas = {};
  ((elegida && elegida.tiendas) || []).forEach(function (c) { suyas[claveComparableTienda_(c)] = true; });
  const deLaAgrupacion = todas.filter(function (t) { return !!suyas[claveComparableTienda_(t.tienda)]; });
  return { todas: todas, deLaAgrupacion: deLaAgrupacion, enOtra: enOtra };
}

function agrpCompletoGestorObs_() {
  const a = GESTOR_OBS.agrp || {};
  if (!GESTOR_OBS.datosDia || esDiaEspecialGestorObs_() || !a.agrupacion || !(a.seleccionadas && a.seleccionadas.length)) return false;
  if (a.repetida) {
    const sec = seccionRepetidaAgrpGestorObs_();
    if (!sec || !lugarAgrpGestorObs_().lugar) return false;
  }
  const enOtra = GESTOR_OBS.agrpEnOtra || {};
  if (!a.seleccionadas.every(function (k) { return !enOtra[k] || !!a.modos[k]; })) return false;
  if (((document.getElementById('gestor-agrp-grupo') || {}).value || '') === '__nuevo__') {
    const l = ((document.getElementById('gestor-agrp-gn-limite') || {}).value || '').trim();
    if (!/^\d+$/.test(l) || Number(l) < 1) return false;
  }
  return true;
}

function pintarAgrpGestorObs_() {
  const campo = document.getElementById('gestor-agrp-campo');
  if (!campo || GESTOR_OBS.tipo !== 'agrpuntual') return;
  const aviso = document.getElementById('gestor-agrp-aviso');
  const cuerpo = document.getElementById('gestor-agrp-cuerpo');
  const a = GESTOR_OBS.agrp = GESTOR_OBS.agrp || nuevoEstadoAgrpGestorObs_();

  if (!GESTOR_OBS.fecha || !GESTOR_OBS.datosDia) {
    aviso.textContent = GESTOR_OBS.fecha ? 'Cargando las agrupaciones de ese día…' : 'Elige primero la fecha.';
    aviso.classList.toggle('cargando-linea', /^Cargando/.test(aviso.textContent));
    aviso.style.display = '';
    cuerpo.style.display = 'none';
    return;
  }
  if (esDiaEspecialGestorObs_()) {
    aviso.textContent = 'Ese día es un conteo especial: las agrupaciones se añaden desde Rutas y tiendas.';
    aviso.classList.toggle('cargando-linea', /^Cargando/.test(aviso.textContent));
    aviso.style.display = '';
    cuerpo.style.display = 'none';
    return;
  }
  if (GESTOR_OBS.fecha < fechaHoyIsoGestorObs_()) {
    aviso.textContent = 'No se puede añadir una agrupación puntual a un día que ya ha pasado.';
    aviso.classList.toggle('cargando-linea', /^Cargando/.test(aviso.textContent));
    aviso.style.display = '';
    cuerpo.style.display = 'none';
    return;
  }
  if (GESTOR_OBS.agrpEditar) {
    // Modificar: no se elige agrupación; se trabaja sobre la que ya hay.
    document.querySelectorAll('.gestor-tipo-pill[data-tipo]').forEach(function (b) {
      if (b.getAttribute('data-tipo') !== 'agrpuntual') b.disabled = true;
    });
    const fechaInput = document.getElementById('gestor-fecha');
    if (fechaInput) fechaInput.disabled = true;
    const sec = (GESTOR_OBS.datosDia.secciones || []).filter(function (s) { return s.nombre === GESTOR_OBS.agrpEditar; })[0];
    if (!sec) {
      aviso.textContent = 'Esa agrupación puntual ya no existe ese día.';
      aviso.classList.remove('cargando-linea');
      aviso.style.display = '';
      cuerpo.style.display = 'none';
      return;
    }
    if (!a.lista) {
      const actuales = (sec.tiendas || []).filter(function (t) { return !t.salePorExcepcion; }).map(function (t) { return t.nombre; });
      const vistos = {};
      const grupos = [];
      (sec.tiendas || []).forEach(function (t) {
        if (!t.notaGrupoId || !t.nota || vistos[t.nota]) return;
        vistos[t.nota] = true;
        grupos.push({ texto: t.nota, limite: t.notaLimite });
      });
      a.lista = [{ nombre: sec.nombre, dia: null, tiendas: actuales, grupos: grupos }];
      a.listaFecha = GESTOR_OBS.fecha;
      a.agrupacion = sec.nombre;
      a.actuales = actuales;
      a.editando = true;
    }
  } else {
    cargarListaAgrpGestorObs_();
  }
  cargarTiendasConfigPuntualGestorObs_();
  if (!a.lista) {
    aviso.textContent = 'Cargando las agrupaciones que se pueden añadir…';
    aviso.classList.toggle('cargando-linea', /^Cargando/.test(aviso.textContent));
    aviso.style.display = '';
    cuerpo.style.display = 'none';
    return;
  }
  aviso.style.display = 'none';
  aviso.classList.remove('cargando-linea');
  cuerpo.style.display = '';

  const selAgr = document.getElementById('gestor-agrp-agrupacion');
  const ayudaAgr = document.getElementById('gestor-agrp-ayuda-agr');
  if (a.agrupacion && !agrpElegidaGestorObs_()) a.agrupacion = null;
  const repetibles = a.editando ? [] : repetiblesAgrpGestorObs_();
  const opcionesAgr = a.lista.map(function (x) {
    return '<option value="' + escapeAttr(x.nombre) + '"' + (!a.repetida && x.nombre === a.agrupacion ? ' selected' : '') + '>' + escapeHtml(x.nombre) + '</option>';
  }).join('');
  selAgr.innerHTML = '<option value="">' + (a.lista.length || repetibles.length ? 'Elige la agrupación…' : 'Ese día ya salen todas las agrupaciones') + '</option>' +
    (repetibles.length
      ? (opcionesAgr ? '<optgroup label="Ese día no salen">' + opcionesAgr + '</optgroup>' : '') +
        '<optgroup label="Ya salen: otra salida a otra hora o en otra nave">' + repetibles.map(function (s) {
          return '<option value="' + escapeAttr(s.nombre) + '" data-repetida="1"' + (a.repetida && s.nombre === a.agrupacion ? ' selected' : '') + '>' +
            escapeHtml(s.nombre) + (s.lugarDia ? ' → ' + escapeHtml(s.lugarDia.lugar) : '') + '</option>';
        }).join('') + '</optgroup>'
      : opcionesAgr);
  selAgr.disabled = !(a.lista.length || repetibles.length) || !!a.editando;
  const elegida = agrpElegidaGestorObs_();
  ayudaAgr.textContent = a.editando
    ? 'Estás modificando esta agrupación puntual: marca las tiendas que tiene que llevar (las que desmarques se quitan), y cambia el grupo de palets o la posición si hace falta.'
    : a.repetida
    ? 'Otra salida de la misma agencia, solo ese día y aparte: con sus tiendas y sus palets, sin tocar la que ya sale. Elige otra nave u otra hora.'
    : elegida
    ? 'Se copia del ' + String(elegida.dia || '').toLowerCase() + ' (agencia, notas de carga y grupos de palets). Solo salen las agrupaciones que ese día no tienen ya.'
    : (repetibles.length ? 'Puedes añadir una que ese día no sale, u otra salida de una que ya está.' : 'Solo salen las agrupaciones que ese día no tienen ya.');

  const resto = document.getElementById('gestor-agrp-resto');
  pintarLugarAgrpGestorObs_();
  if (!a.agrupacion) { resto.style.display = 'none'; actualizarBotonGuardarGestor_(); return; }
  resto.style.display = '';
  pintarListaAgrpGestorObs_();
  pintarPosicionAgrpGestorObs_();
  pintarGrupoAgrpGestorObs_();
  actualizarBotonGuardarGestor_();
}

/** Desplegable "Grupo de palets de las tiendas": como en la agrupación
 *  copiada, sin grupo, uno de sus grupos, o uno nuevo solo para ese día. */
function pintarGrupoAgrpGestorObs_() {
  const sel = document.getElementById('gestor-agrp-grupo');
  if (!sel) return;
  const elegida = agrpElegidaGestorObs_();
  const previa = sel.value;
  const grupos = (elegida && elegida.grupos) || [];
  const editando = !!(GESTOR_OBS.agrp && GESTOR_OBS.agrp.editando);
  sel.innerHTML =
    '<option value="">' + (editando ? 'Dejar los grupos como están'
      : (grupos.length ? 'Cada tienda con su grupo de siempre (como ' + (elegida && elegida.repetida ? 'en la que ya sale' : 'el ' + escapeHtml(String((elegida && elegida.dia) || '').toLowerCase())) + ')' : 'Sin grupo')) + '</option>' +
    (grupos.length || editando ? '<option value="__ninguno__">Sin grupo</option>' : '') +
    grupos.map(function (g) {
      return '<option value="' + escapeAttr(g.texto) + '">Todas en: ' + escapeHtml(g.texto) + (g.limite != null ? ' (' + escapeHtml(String(g.limite)) + ' palets)' : '') + '</option>';
    }).join('') +
    '<option value="__nuevo__">+ Crear grupo nuevo solo para este día…</option>';
  if (previa && sel.querySelector('option[value="' + CSS.escape(previa) + '"]')) sel.value = previa;
  const caja = document.getElementById('gestor-agrp-grupo-nuevo');
  if (caja) caja.style.display = sel.value === '__nuevo__' ? '' : 'none';
}

/** Opciones de "Posición en el conteo": al final, al principio o debajo de
 *  cada agrupación de ese día (en el orden del conteo). */
function opcionesPosicionAgrupacionHtml_(secciones, excluir, actual) {
  const lista = (secciones || []).filter(function (s) { return !s.puntual && s.nombre !== excluir; });
  return '<option value="">Al final</option>' +
    '<option value="__inicio__"' + (actual === '__inicio__' ? ' selected' : '') + '>Al principio</option>' +
    lista.map(function (s) {
      return '<option value="' + escapeAttr(s.nombre) + '"' + (s.nombre === actual ? ' selected' : '') + '>Debajo de ' + escapeHtml(s.nombre) + '</option>';
    }).join('');
}

function pintarPosicionAgrpGestorObs_() {
  const sel = document.getElementById('gestor-agrp-pos');
  if (!sel) return;
  const a = GESTOR_OBS.agrp || {};
  const secciones = (GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.secciones) || [];
  let previa = sel.value;
  if (a.editando && !a.posInicial) {
    previa = posicionActualAgrupacion_(secciones, a.agrupacion);
    a.posInicial = true;
  }
  // Otra salida: de primeras, debajo de la que ya está.
  if (a.repetida && a.posDe !== a.agrupacion) { previa = a.agrupacion; a.posDe = a.agrupacion; }
  sel.innerHTML = opcionesPosicionAgrupacionHtml_(secciones, a.editando ? a.agrupacion : null, previa);
  if (previa && sel.querySelector('option[value="' + CSS.escape(previa) + '"]')) sel.value = previa;
}

/** Posición actual de una agrupación en el conteo: '__inicio__', el nombre
 *  de la agrupación (no puntual) que tiene encima, o '' si va la última. */
function posicionActualAgrupacion_(secciones, nombre) {
  const i = secciones.map(function (s) { return s.nombre; }).indexOf(nombre);
  if (i === 0) return '__inicio__';
  if (i < 0 || i === secciones.length - 1) return '';
  for (let k = i - 1; k >= 0; k--) { if (!secciones[k].puntual) return secciones[k].nombre; }
  return '__inicio__';
}

function pintarListaAgrpGestorObs_() {
  const a = GESTOR_OBS.agrp;
  const listaEl = document.getElementById('gestor-agrp-lista');
  const btnVer = document.getElementById('gestor-agrp-ver-todas');
  const btnMarcar = document.getElementById('gestor-agrp-marcar-todas');
  if (!listaEl) return;
  btnVer.textContent = a.verTodas ? ('Ver solo las de ' + parsearNombreAgrupacion(a.agrupacion).titulo) : 'Ver todas las tiendas';

  if (!GESTOR_OBS.tiendasConfig) {
    listaEl.innerHTML = '<div class="modal-plantilla-tienda-vacio cargando-linea"><span class="spinner-mini"></span> Cargando tiendas…</div>';
    document.getElementById('gestor-agrp-ayuda-lista').textContent = '';
    pintarConflictosAgrpGestorObs_();
    return;
  }
  const c = candidatasAgrpGestorObs_();
  if (a.editando && !a.selInicial) {
    const act = {};
    (a.actuales || []).forEach(function (n) { act[claveComparableTienda_(n)] = true; });
    a.seleccionadas = c.todas.filter(function (t) { return act[claveComparableTienda_(t.tienda)]; }).map(function (t) { return t.tienda; });
    a.selInicial = true;
  }
  const validas = c.todas.map(function (t) { return t.tienda; });
  a.seleccionadas = a.seleccionadas.filter(function (k) { return validas.indexOf(k) !== -1; });
  GESTOR_OBS.agrpEnOtra = c.enOtra;

  const base = a.verTodas ? c.todas : c.deLaAgrupacion;
  const f = String(a.filtro || '').trim().toLowerCase();
  const items = f ? base.filter(function (t) { return t.tienda.toLowerCase().indexOf(f) !== -1; }) : base;
  GESTOR_OBS.agrpVisibles = items;
  btnMarcar.textContent = f ? ('Marcar las ' + items.length + ' que se ven') : 'Marcar todas';

  if (!items.length) {
    listaEl.innerHTML = '<div class="modal-plantilla-tienda-vacio">' +
      (f ? 'Ninguna tienda coincide.'
         : (a.verTodas ? 'No queda ninguna tienda por añadir ese día.'
                       : 'Esta agrupación no tiene tiendas para añadir. Pulsa «Ver todas las tiendas» para elegir otra.')) +
      '</div>';
  } else {
    listaEl.innerHTML = items.map(function (t) {
      const marcada = a.seleccionadas.indexOf(t.tienda) !== -1;
      const otra = c.enOtra[t.tienda];
      return '<button type="button" class="modal-plantilla-tienda-item' + (marcada ? ' activa' : '') + '" data-clave="' + escapeAttr(t.tienda) + '">' +
        '<span class="modal-plantilla-tienda-check">' + (marcada ? '✓' : '') + '</span>' +
        '<span>' + escapeHtml(t.tienda) + '</span>' +
        (otra
          ? '<span class="modal-plantilla-tienda-badge en-otra" title="Ese día ya sale por ' + escapeAttr(otra.agrupacion) + '. Si la marcas, tendrás que elegir si sale solo por la nueva o por las dos.">en ' + escapeHtml(parsearNombreAgrupacion(otra.agrupacion).titulo) + '</span>'
          : '') +
      '</button>';
    }).join('');
    listaEl.querySelectorAll('[data-clave]').forEach(function (btn) {
      btn.onclick = function () {
        const clave = btn.getAttribute('data-clave');
        const i = a.seleccionadas.indexOf(clave);
        if (i === -1) a.seleccionadas.push(clave); else { a.seleccionadas.splice(i, 1); delete a.modos[clave]; }
        btn.classList.toggle('activa', i === -1);
        btn.querySelector('.modal-plantilla-tienda-check').textContent = i === -1 ? '✓' : '';
        actualizarAyudaListaAgrpGestorObs_();
        pintarConflictosAgrpGestorObs_();
        actualizarBotonGuardarGestor_();
      };
    });
  }
  actualizarAyudaListaAgrpGestorObs_();
  pintarConflictosAgrpGestorObs_();
}

function actualizarAyudaListaAgrpGestorObs_() {
  const a = GESTOR_OBS.agrp;
  const ayudaEl = document.getElementById('gestor-agrp-ayuda-lista');
  if (!ayudaEl) return;
  const n = a.seleccionadas.length;
  let txt = n ? (n === 1 ? '1 tienda marcada.' : n + ' tiendas marcadas.') : '';
  if (!a.verTodas) txt += (txt ? ' ' : '') + 'Salen las tiendas que la agrupación lleva ' + (a.repetida ? 'ese día' : 'otros días') + '. ¿Falta alguna? Pulsa «Ver todas las tiendas» (tiene que estar activa en GIDT).';
  ayudaEl.textContent = txt;
}

/** Tiendas marcadas que ese día ya salen por otra agrupación: hay que elegir
 *  una a una si salen solo por la nueva o por las dos. */
function pintarConflictosAgrpGestorObs_() {
  const a = GESTOR_OBS.agrp;
  const cont = document.getElementById('gestor-agrp-conflictos');
  if (!cont) return;
  const enOtra = GESTOR_OBS.agrpEnOtra || {};
  const conflictos = a.seleccionadas.filter(function (k) { return !!enOtra[k]; }).sort();
  if (!conflictos.length) { cont.style.display = 'none'; cont.innerHTML = ''; return; }
  const titulo = parsearNombreAgrupacion(a.agrupacion).titulo;
  const pendientes = conflictos.filter(function (k) { return !a.modos[k]; }).length;
  cont.style.display = '';
  cont.innerHTML =
    '<div class="gestor-agrp-conf-cab">' +
      '<span>' + (conflictos.length === 1 ? 'Esta tienda ya sale' : 'Estas ' + conflictos.length + ' tiendas ya salen') + ' ese día por otra agrupación. Elige por dónde sale' + (conflictos.length === 1 ? '' : 'n') + ':</span>' +
      (conflictos.length > 1
        ? '<span class="gestor-agrp-conf-todas">Todas: ' +
            '<button type="button" class="modal-link-btn" data-todas="mover">solo por ' + escapeHtml(titulo) + '</button> · ' +
            '<button type="button" class="modal-link-btn" data-todas="doble">por las dos</button></span>'
        : '') +
    '</div>' +
    conflictos.map(function (k) {
      const info = enOtra[k];
      const m = a.modos[k] || '';
      return '<div class="gestor-agrp-conf-fila' + (m ? '' : ' pendiente') + '">' +
        '<div class="gestor-agrp-conf-tienda"><b>' + escapeHtml(info.nombre) + '</b><span>sale por ' + escapeHtml(parsearNombreAgrupacion(info.agrupacion).titulo) + '</span></div>' +
        '<div class="gestor-tipo-pills gestor-pills-2">' +
          '<button type="button" class="gestor-tipo-pill' + (m === 'mover' ? ' activa' : '') + '" data-clave="' + escapeAttr(k) + '" data-modo="mover">Solo por ' + escapeHtml(titulo) + '</button>' +
          '<button type="button" class="gestor-tipo-pill' + (m === 'doble' ? ' activa' : '') + '" data-clave="' + escapeAttr(k) + '" data-modo="doble">Por las dos (doble salida)</button>' +
        '</div>' +
      '</div>';
    }).join('') +
    (pendientes ? '<div class="gestor-agrp-conf-falta">Falta elegir en ' + pendientes + (pendientes === 1 ? ' tienda.' : ' tiendas.') + '</div>' : '') +
    '<div class="gestor-campo-ayuda">«Solo por…»: en su agrupación de siempre sale como "sale por excepción". «Por las dos»: sale en las dos agrupaciones con 60, PTA y CARTAMA.</div>';
  cont.querySelectorAll('button[data-modo]').forEach(function (btn) {
    btn.onclick = function () {
      a.modos[btn.getAttribute('data-clave')] = btn.getAttribute('data-modo');
      pintarConflictosAgrpGestorObs_();
      actualizarBotonGuardarGestor_();
    };
  });
  cont.querySelectorAll('button[data-todas]').forEach(function (btn) {
    btn.onclick = function () {
      conflictos.forEach(function (k) { a.modos[k] = btn.getAttribute('data-todas'); });
      pintarConflictosAgrpGestorObs_();
      actualizarBotonGuardarGestor_();
    };
  });
}

function fechaHoyIsoGestorObs_() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** Engancha los controles del bloque "Agrupación puntual" (una vez). */
function conectarControlesAgrpGestorObs_(wrap) {
  const st = function () { return GESTOR_OBS.agrp || (GESTOR_OBS.agrp = nuevoEstadoAgrpGestorObs_()); };
  wrap.querySelector('#gestor-agrp-agrupacion').addEventListener('change', function (e) {
    const a = st();
    a.agrupacion = e.target.value || null;
    const opcion = e.target.options[e.target.selectedIndex];
    a.repetida = !!(opcion && opcion.getAttribute('data-repetida'));
    a.posDe = null;
    a.seleccionadas = [];
    a.modos = {};
    a.verTodas = false;
    a.filtro = '';
    const buscar = document.getElementById('gestor-agrp-buscar');
    if (buscar) buscar.value = '';
    const selGrupo = document.getElementById('gestor-agrp-grupo');
    if (selGrupo) selGrupo.value = '';
    pintarAgrpGestorObs_();
  });
  wrap.querySelector('#gestor-agrp-grupo').addEventListener('change', function (e) {
    const caja = document.getElementById('gestor-agrp-grupo-nuevo');
    const nuevo = e.target.value === '__nuevo__';
    if (caja) caja.style.display = nuevo ? '' : 'none';
    if (nuevo) setTimeout(function () { const i = document.getElementById('gestor-agrp-gn-texto'); if (i) i.focus(); }, 0);
  });
  wrap.querySelector('#gestor-agrp-gn-texto').addEventListener('input', function (e) {
    const el = e.target;
    const ini = el.selectionStart, fin = el.selectionEnd;
    el.value = el.value.toUpperCase();
    el.setSelectionRange(ini, fin);
  });
  wrap.querySelector('#gestor-agrp-gn-limite').addEventListener('input', function (e) {
    e.target.value = e.target.value.replace(/[^0-9]/g, '');
  });
  let temporizador = null;
  wrap.querySelector('#gestor-agrp-buscar').addEventListener('input', function (e) {
    const el = e.target;
    const ini = el.selectionStart, fin = el.selectionEnd;
    el.value = el.value.toUpperCase();
    el.setSelectionRange(ini, fin);
    clearTimeout(temporizador);
    temporizador = setTimeout(function () { st().filtro = el.value; pintarListaAgrpGestorObs_(); }, 150);
  });
  wrap.querySelector('#gestor-agrp-ver-todas').addEventListener('click', function () {
    st().verTodas = !st().verTodas;
    pintarListaAgrpGestorObs_();
  });
  wrap.querySelector('#gestor-agrp-marcar-todas').addEventListener('click', function () {
    const a = st();
    (GESTOR_OBS.agrpVisibles || []).forEach(function (t) {
      if (a.seleccionadas.indexOf(t.tienda) === -1) a.seleccionadas.push(t.tienda);
    });
    pintarListaAgrpGestorObs_();
    actualizarBotonGuardarGestor_();
  });
  wrap.querySelector('#gestor-agrp-desmarcar-todas').addEventListener('click', function () {
    const a = st();
    a.seleccionadas = [];
    a.modos = {};
    pintarListaAgrpGestorObs_();
    actualizarBotonGuardarGestor_();
  });
}

/** Abre la ventana de "Agrupación puntual" para modificar una ya creada
 *  (desde el lápiz de su tarjeta en Bloqueos y cambios). */
function abrirEditarAgrupacionPuntual(fecha, agrupacion) {
  abrirGestorObservaciones(fecha);
  GESTOR_OBS.agrpEditar = agrupacion;
  document.getElementById('modal-title').textContent = 'Modificar agrupación puntual';
  const pill = document.querySelector('.gestor-tipo-pill[data-tipo="agrpuntual"]');
  if (pill) { pill.disabled = false; pill.click(); }
}

/** Abre la ventana de "Cambio puntual" para modificar uno ya guardado
 *  (lápiz de su tarjeta en Bloqueos y cambios), con la tienda, la
 *  agrupación destino, el modo, las naves y el plazo ya puestos.
 *  info: lo que monta datosCambioPuntualFestivos_ (festivos.js). */
function abrirEditarCambioPuntual(info) {
  abrirGestorObservaciones(info.fecha);
  document.getElementById('modal-title').textContent = info.modo === 'doble' ? 'Modificar doble salida' : 'Modificar cambio puntual';
  const pill = document.querySelector('.gestor-tipo-pill[data-tipo="cambio"]');
  if (pill) pill.click();
  GESTOR_OBS.cambioEditar = info;
  GESTOR_OBS.seleccion = {
    origenes: [{ agrupacion: info.origen, tienda: info.tienda, transito: info.transito }],
    destino: info.destino,
    transitoOverride: info.transitoOverride,
    modo: info.modo,
    campos: (info.campos || []).slice(),
    compartidos: (info.compartidos || []).slice(),
    extras: Object.assign({}, info.extras || {})
  };
  // Fecha y tipo fijos: se está modificando ese cambio, no creando otro.
  const fechaEl = document.getElementById('gestor-fecha');
  if (fechaEl) fechaEl.disabled = true;
  const tipos = document.querySelector('.gestor-tipo-principal');
  const campoTipos = tipos && tipos.closest('.gestor-campo');
  if (campoTipos) campoTipos.style.display = 'none';
  GESTOR_OBS.cambioInicial = huellaCambioGestorObs_();
  actualizarFormularioSegunTipo_();
}

/** Guarda la modificación de un cambio puntual: quita el de antes y guarda
 *  el nuevo con los datos de la ventana. Si el nuevo no se puede guardar,
 *  se vuelve a poner el de antes tal cual estaba. */
function guardarEdicionCambioPuntual_() {
  const info = GESTOR_OBS.cambioEditar;
  const sel = GESTOR_OBS.seleccion || {};
  const fecha = GESTOR_OBS.fecha;
  const dia = (GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.dia) || info.dia || '';
  if (!sel.destino) { mostrarToast('Elige la agrupación destino', true); return; }
  const esDoble = sel.modo === 'doble';
  const ordenar = function (l) { return ['c60', 'pta', 'cart'].filter(function (c) { return (l || []).indexOf(c) !== -1; }); };
  const camposDestino = ordenar(sel.campos);
  const camposCompartidos = camposDestino.filter(function (c) { return (sel.compartidos || []).indexOf(c) !== -1; });
  if (esDoble && !camposDestino.length) {
    mostrarToast('Marca qué naves (60, PTA o CARTAMA) salen por ' + parsearNombreAgrupacion(sel.destino).titulo, true);
    return;
  }

  // Casillas especiales: mismo orden de claves para poder compararlas.
  const textoExtras = function (o) {
    return Object.keys(o || {}).sort().map(function (k) { return k + ':' + o[k]; }).join(',');
  };
  const camposExtra = esDoble ? extrasPayloadGestorObs_(sel) : null;

  // Sin cambios: se cierra sin tocar nada. (Una doble salida guardada antes
  // de las casillas especiales trae info.extras = null.)
  const transitoNuevo = sel.transitoOverride != null ? sel.transitoOverride : null;
  const igual = sel.destino === info.destino && (esDoble ? 'doble' : 'mover') === info.modo &&
    (!esDoble || (camposDestino.join() === ordenar(info.campos).join() && camposCompartidos.join() === ordenar(info.compartidos).join() &&
      info.extras != null && textoExtras(camposExtra) === textoExtras(info.extras))) &&
    transitoNuevo === (info.transitoOverride != null ? info.transitoOverride : null);
  if (igual) { cerrarModal(); return; }

  const datosCambio = function (destino, modo, campos, compartidos, transito, extras) {
    return {
      fecha: fecha,
      dia: dia,
      agrupacionOrigen: info.origen,
      tienda: info.tienda,
      agrupacionDestino: destino,
      transito: transito,
      modo: modo,
      camposDestino: modo === 'doble' ? campos : null,
      camposCompartidos: modo === 'doble' ? compartidos : null,
      camposExtra: modo === 'doble' ? extras : null
    };
  };
  const nuevo = datosCambio(sel.destino, esDoble ? 'doble' : 'mover', camposDestino, camposCompartidos, transitoNuevo, camposExtra);
  // El de antes se vuelve a poner tal cual (info.extras null = como se guardaba antes).
  const anterior = datosCambio(info.destino, info.modo, ordenar(info.campos), ordenar(info.compartidos), info.transitoOverride != null ? info.transitoOverride : null, info.extras || null);

  const btnGuardar = document.getElementById('modal-confirm-btn');
  GESTOR_OBS.guardando = true;
  if (btnGuardar) { btnGuardar.disabled = true; btnGuardar.textContent = 'Guardando…'; }

  function refrescar() {
    if (document.getElementById('calendar-body')) cargarCalendario();
    if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
    if (ESTADO.vista === 'administracion' && ESTADO_ADMIN.seccionActiva === 'festivos') recargarDiaFestivos_(fecha);
  }
  function fallo(err) {
    GESTOR_OBS.guardando = false;
    if (btnGuardar) { btnGuardar.disabled = false; actualizarBotonGuardarGestor_(); }
    mostrarErrorServidor(err);
  }

  llamarApi_('eliminarExcepcionTienda', [info.id])
    .then(function () {
      return llamarApi_('guardarExcepcionTienda', [nuevo])
        .then(function () {
          cerrarModal();
          mostrarToast(esDoble ? 'Doble salida modificada' : 'Cambio puntual modificado');
          refrescar();
        })
        .catch(function (errNuevo) {
          // No se ha podido guardar el nuevo: se vuelve a poner el de antes.
          return llamarApi_('guardarExcepcionTienda', [anterior])
            .then(function () { refrescar(); fallo(errNuevo); })
            .catch(function () {
              refrescar();
              cerrarModal();
              mostrarErrorServidor(new Error('No se ha podido guardar el cambio y tampoco volver a poner el de antes: ' +
                info.tienda + ' ya no tiene cambio puntual ese día. Vuelve a crearlo desde «Añadir observación». (' +
                ((errNuevo && errNuevo.message) || errNuevo) + ')'));
            });
        });
    })
    .catch(fallo);
}

/** Crea la agrupación puntual con sus tiendas en una sola llamada (todo o nada). */
function guardarAgrpDesdeGestor_() {
  const fecha = GESTOR_OBS.fecha;
  const a = GESTOR_OBS.agrp || {};
  if (!a.agrupacion) { mostrarToast('Elige la agrupación', true); return; }
  if (!(a.seleccionadas && a.seleccionadas.length)) { mostrarToast('Marca al menos una tienda', true); return; }
  const enOtra = GESTOR_OBS.agrpEnOtra || {};
  const otroLugar = a.repetida ? lugarAgrpGestorObs_() : null;
  if (otroLugar && !otroLugar.lugar) { mostrarToast(otroLugar.error || 'Pon la nave y la hora de carga', true); return; }
  if (!agrpCompletoGestorObs_()) { mostrarToast('Elige por dónde sale cada tienda que ya sale por otra agrupación', true); return; }

  const btnGuardar = document.getElementById('modal-confirm-btn');
  GESTOR_OBS.guardando = true;
  if (btnGuardar) { btnGuardar.disabled = true; btnGuardar.textContent = 'Guardando…'; }

  llamarApi_(a.editando ? 'editarAgrupacionPuntual' : (a.repetida ? 'crearOtraSalidaPuntual' : 'crearAgrupacionPuntual'), [{
    fecha: fecha,
    agrupacion: a.agrupacion,
    lugar: otroLugar ? otroLugar.lugar : null,
    // Al modificar se manda siempre ('' = al final); al crear, vacío = al final.
    debajo: a.editando ? ((document.getElementById('gestor-agrp-pos') || {}).value || '') : ((document.getElementById('gestor-agrp-pos') || {}).value || null),
    grupo: (document.getElementById('gestor-agrp-grupo') || {}).value || null,
    // Nombre del grupo nuevo opcional: vacío → «GRUPO MÁX. n».
    grupoNuevoTexto: ((document.getElementById('gestor-agrp-grupo') || {}).value || '') === '__nuevo__'
      ? (((document.getElementById('gestor-agrp-gn-texto') || {}).value || '').trim() ||
         ('GRUPO MÁX. ' + ((document.getElementById('gestor-agrp-gn-limite') || {}).value || '').trim()))
      : (((document.getElementById('gestor-agrp-gn-texto') || {}).value || '').trim() || null),
    grupoNuevoLimite: ((document.getElementById('gestor-agrp-gn-limite') || {}).value || '').trim() || null,
    tiendas: a.seleccionadas.map(function (k) { return { tienda: k, modo: enOtra[k] ? a.modos[k] : null }; })
  }])
    .then(function (res) {
      cerrarModal();
      const nC = (res && res.cambios) || 0;
      if (a.editando) mostrarToast('Agrupación puntual modificada');
      else if (a.repetida) mostrarToast('Añadida ' + ((res && res.nombre) || 'la otra salida') + ', solo ese día');
      else mostrarToast('Agrupación puntual añadida' + (nC ? ' (' + nC + (nC === 1 ? ' cambio puntual)' : ' cambios puntuales)') : ''));
      if (document.getElementById('calendar-body')) cargarCalendario();
      if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
      if (ESTADO.vista === 'administracion' && ESTADO_ADMIN.seccionActiva === 'festivos') recargarDiaFestivos_(fecha);
    })
    .catch(function (err) {
      GESTOR_OBS.guardando = false;
      if (btnGuardar) { btnGuardar.disabled = false; actualizarBotonGuardarGestor_(); }
      mostrarErrorServidor(err);
    });
}

/* ---------------- GRUPOS DE PALETS PUNTUALES ----------------
 * Tipo «Grupos de palets» de Añadir observación: los grupos de palets de
 * una agrupación cambiados solo para una fecha (crear, borrar, cambiar
 * texto o límite y meter o sacar tiendas, también las tiendas puntuales y
 * las que entran por un cambio puntual). La plantilla de Rutas y tiendas no
 * cambia. Supabase: get_grupos_puntuales / guardar_grupos_puntuales /
 * quitar_grupos_puntuales.
 */
function nuevoEstadoGpGestorObs_(agrupacion) {
  return { agrupacion: agrupacion || null, datos: null, cargando: false, error: null, grupos: [], activo: -1, cargaId: 0 };
}

/** Abre la ventana en «Grupos de palets» con la agrupación ya elegida
 *  (lápiz de su tarjeta en Bloqueos y cambios). */
function abrirEditarGruposPuntuales(fecha, agrupacion) {
  abrirGestorObservaciones(fecha);
  GESTOR_OBS.gpEditar = agrupacion;
  document.getElementById('modal-title').textContent = 'Modificar grupos de palets puntuales';
  const pill = document.querySelector('.gestor-tipo-pill[data-tipo="grupos"]');
  if (pill) { pill.disabled = false; pill.click(); }
}

function nombreTiendaGpGestorObs_(t) {
  return quitarCodigoTienda(quitarMarcadorNombre(t.nombre || ''));
}

/** Ordena grupos como salen en el conteo: con el orden elegido a mano
 *  (posicion) o, si no hay, según la primera tienda de cada grupo.
 *  campo: 'grupoId' (los de ese día) o 'grupoSiempre' (los de la plantilla). */
function ordenarGruposGpGestorObs_(grupos, tiendas, campo) {
  const primera = {};
  (tiendas || []).forEach(function (t, i) { if (t[campo] && !(t[campo] in primera)) primera[t[campo]] = i; });
  function pos(g) { return g.id in primera ? primera[g.id] : 1000000; }
  return ordenarGruposPorPosicion_((grupos || []).slice().sort(function (a, b) { return pos(a) - pos(b); }));
}

/** true si los grupos de siempre que hay ese día van en otro orden. */
function ordenCambiadoGpGestorObs_() {
  const gp = GESTOR_OBS.gp;
  if (!gp.ordenManual) return false;
  const hoy = gp.grupos.map(function (g) { return g.origenId; }).filter(Boolean);
  const siempre = ((gp.datos && gp.datos.siempre) || []).map(function (s) { return s.id; })
    .filter(function (id) { return hoy.indexOf(id) !== -1; });
  return siempre.some(function (id, i) { return id !== hoy[i]; });
}

/** Pasa lo que devuelve el servidor al estado editable de la ventana. */
function prepararGruposGpGestorObs_(datos) {
  const porId = {};
  datos.siempre = ordenarGruposGpGestorObs_(datos.siempre, datos.tiendas, 'grupoSiempre');
  const grupos = ordenarGruposGpGestorObs_(datos.grupos, datos.tiendas, 'grupoId').map(function (g) {
    const x = { id: g.id, origenId: g.origenId || null, texto: g.texto || '', limite: g.limite != null ? String(g.limite) : '', tipo: g.tipo || '', tiendas: [], excs: [] };
    porId[g.id] = x;
    return x;
  });
  (datos.tiendas || []).forEach(function (t) {
    const g = t.grupoId && porId[t.grupoId];
    if (!g) return;
    if (t.tipo === 'normal') g.tiendas.push(t.id); else g.excs.push(t.id);
  });
  return grupos;
}

function cargarGpGestorObs_() {
  const gp = GESTOR_OBS.gp;
  const fecha = GESTOR_OBS.fecha;
  if (!gp || !gp.agrupacion || !fecha) return;
  const miId = gp.cargaId + 1;
  gp.cargaId = miId;
  gp.cargando = true;
  gp.error = null;
  gp.datos = null;
  pintarGpGestorObs_();
  llamarApi_('getGruposPuntuales', [fecha, gp.agrupacion])
    .then(function (datos) {
      if (GESTOR_OBS.gp !== gp || gp.cargaId !== miId || GESTOR_OBS.fecha !== fecha) return;
      gp.cargando = false;
      gp.datos = datos || {};
      gp.grupos = prepararGruposGpGestorObs_(gp.datos);
      gp.ordenManual = (gp.datos.grupos || []).some(function (g) { return g.posicion != null; });
      gp.activo = gp.grupos.length ? 0 : -1;
      gp.inicial = JSON.stringify(gp.grupos);
      pintarGpGestorObs_();
      actualizarBotonGuardarGestor_();
    })
    .catch(function (err) {
      if (GESTOR_OBS.gp !== gp || gp.cargaId !== miId) return;
      gp.cargando = false;
      gp.error = (err && err.message) ? err.message : String(err);
      pintarGpGestorObs_();
    });
}

function gpBloqueoGestorObs_() {
  const gp = GESTOR_OBS.gp || {};
  if (GESTOR_OBS.fecha && GESTOR_OBS.fecha < fechaHoyIsoGestorObs_()) return 'Ese día ya ha pasado: los grupos de palets puntuales solo se pueden cambiar para hoy o días que vienen.';
  return (gp.datos && gp.datos.bloqueo) || null;
}

function gpCompletoGestorObs_() {
  const gp = GESTOR_OBS.gp || {};
  if (!GESTOR_OBS.datosDia || !gp.datos || gp.cargando || gpBloqueoGestorObs_()) return false;
  return gp.grupos.every(function (g) {
    return (g.tiendas.length + g.excs.length) > 0 && (g.limite === '' || Number(g.limite) >= 1);
  });
}

/** Marcas naranjas de lo que cambia respecto a los grupos de siempre. */
function cambiosGrupoGpGestorObs_(g) {
  const gp = GESTOR_OBS.gp;
  const datos = gp.datos || {};
  if (!g.origenId) return ['GRUPO NUEVO SOLO ESTE DÍA'];
  const s = (datos.siempre || []).filter(function (x) { return x.id === g.origenId; })[0];
  if (!s) return ['SOLO ESTE DÍA'];
  const marcas = [];
  if ((g.texto || '').trim().toUpperCase() !== (s.texto || '').trim().toUpperCase()) marcas.push('ANTES: ' + (s.texto || ''));
  const limS = s.limite != null ? String(s.limite) : '';
  if (String(g.limite || '') !== limS) marcas.push('LÍMITE ' + (limS || 'SIN LÍMITE') + ' → ' + (g.limite || 'SIN LÍMITE'));
  if ((g.tipo || '') !== (s.tipo || '')) marcas.push(g.tipo === 'total' ? 'SOLO INFORMATIVO' : 'YA NO ES SOLO INFORMATIVO');
  (datos.tiendas || []).forEach(function (t) {
    if (t.tipo !== 'normal') return;
    const antes = t.grupoSiempre === g.origenId;
    const ahora = g.tiendas.indexOf(t.id) !== -1;
    if (ahora && !antes) marcas.push('+ ' + nombreTiendaGpGestorObs_(t));
    if (antes && !ahora) marcas.push('− ' + nombreTiendaGpGestorObs_(t));
  });
  return marcas;
}

function pintarGpGestorObs_() {
  const campo = document.getElementById('gestor-gp-campo');
  if (!campo || GESTOR_OBS.tipo !== 'grupos') return;
  const gp = GESTOR_OBS.gp = GESTOR_OBS.gp || nuevoEstadoGpGestorObs_();
  const sel = document.getElementById('gestor-gp-agrupacion');
  const aviso = document.getElementById('gestor-gp-aviso');
  const editor = document.getElementById('gestor-gp-editor');

  function avisar(texto, cargando) {
    aviso.textContent = texto;
    aviso.classList.toggle('cargando-linea', !!cargando);
    aviso.style.display = texto ? '' : 'none';
  }

  if (!GESTOR_OBS.fecha || !GESTOR_OBS.datosDia) {
    sel.style.display = 'none';
    sel.previousElementSibling.style.display = 'none';
    avisar(GESTOR_OBS.fecha ? 'Cargando las agrupaciones de ese día…' : 'Elige primero la fecha.', !!GESTOR_OBS.fecha);
    editor.innerHTML = '';
    return;
  }
  sel.style.display = '';
  sel.previousElementSibling.style.display = '';

  const nombres = (GESTOR_OBS.datosDia.secciones || []).map(function (x) { return x.nombre; });
  if (gp.agrupacion && nombres.indexOf(gp.agrupacion) === -1) nombres.unshift(gp.agrupacion);
  sel.innerHTML = '<option value="">Elige la agrupación…</option>' + nombres.map(function (n) {
    return '<option value="' + escapeAttr(n) + '"' + (n === gp.agrupacion ? ' selected' : '') + '>' + escapeHtml(n) + '</option>';
  }).join('');

  const pasado = GESTOR_OBS.fecha < fechaHoyIsoGestorObs_();
  if (pasado) {
    avisar('Ese día ya ha pasado: los grupos de palets puntuales solo se pueden cambiar para hoy o días que vienen.');
    editor.innerHTML = '';
    return;
  }
  if (!gp.agrupacion) { avisar(''); editor.innerHTML = ''; return; }
  if (!gp.datos && !gp.cargando && !gp.error) { cargarGpGestorObs_(); return; }
  if (gp.cargando) { avisar('Cargando los grupos de palets…', true); editor.innerHTML = ''; return; }
  if (gp.error) { avisar('No se han podido cargar los grupos: ' + gp.error); editor.innerHTML = ''; return; }
  if (gp.datos.bloqueo) { avisar(gp.datos.bloqueo); editor.innerHTML = ''; return; }
  avisar('');
  pintarEditorGpGestorObs_();
}

function pintarEditorGpGestorObs_() {
  const gp = GESTOR_OBS.gp;
  const datos = gp.datos;
  const editor = document.getElementById('gestor-gp-editor');
  const listaPrevia = editor.querySelector('.grupos2-lista');
  const scrollPrevio = listaPrevia ? listaPrevia.scrollTop : 0;

  const tiendaPorId = {};
  (datos.tiendas || []).forEach(function (t) { tiendaPorId[t.id] = t; });
  const enGrupo = {};
  gp.grupos.forEach(function (g) {
    g.tiendas.forEach(function (id) { enGrupo[id] = true; });
    g.excs.forEach(function (id) { enGrupo[id] = true; });
  });
  const sinGrupo = (datos.tiendas || []).filter(function (t) { return !enGrupo[t.id]; });
  if (gp.activo >= gp.grupos.length) gp.activo = gp.grupos.length - 1;

  function chip(t, miembro) {
    const etiqueta = t.tipo === 'normal' ? '' : (t.puntual ? 'puntual' : (t.doble ? 'doble salida' : 'cambio puntual'));
    const titulo = t.tipo === 'normal' ? '' : (t.puntual ? 'Tienda puntual (solo este día)' : 'Entra este día por un cambio puntual');
    return '<button type="button" class="grupos2-chip ' + (miembro ? 'miembro' : 'libre') + (etiqueta ? ' puntual' : '') + '" ' +
      (miembro ? 'data-gp-quitar' : 'data-gp-anadir') + '="' + escapeAttr(t.id) + '"' +
      ' title="' + escapeAttr((titulo ? titulo + '. ' : '') + (miembro ? 'Quitar del grupo' : '')) + '">' +
      (miembro ? '' : '+ ') + escapeHtml(nombreTiendaGpGestorObs_(t)) +
      (etiqueta ? ' <span class="grupos2-chip-puntual">' + escapeHtml(etiqueta) + '</span>' : '') +
      (miembro ? '<span class="x">×</span>' : '') + '</button>';
  }

  const tarjetas = gp.grupos.map(function (g, idx) {
    const miembros = g.tiendas.concat(g.excs).map(function (id) { return tiendaPorId[id]; }).filter(Boolean)
      .sort(function (a, b) { return (datos.tiendas || []).indexOf(a) - (datos.tiendas || []).indexOf(b); });
    const marcas = cambiosGrupoGpGestorObs_(g);
    return '<div class="grupos2-card' + (idx === gp.activo ? ' activo' : '') + '" data-gp-card="' + idx + '">' +
      '<div class="grupos2-card-cab">' +
        flechasGrupoPaletsHtml_(idx, gp.grupos.length) +
        '<span class="grupos2-radio" title="Grupo al que se añaden las tiendas"></span>' +
        '<input type="text" class="grupos2-texto" data-gp-texto="' + idx + '" value="' + escapeAttr(g.texto) + '" placeholder="Texto del grupo (opcional)">' +
        '<input type="text" class="grupos2-limite" inputmode="numeric" data-gp-limite="' + idx + '" value="' + escapeAttr(g.limite) + '" placeholder="Sin límite" title="Límite de palets del grupo">' +
        '<label class="grupos2-tipo" title="Solo suma y muestra el total, sin avisar aunque se pase">' +
          '<input type="checkbox" data-gp-tipo="' + idx + '"' + (g.tipo === 'total' ? ' checked' : '') + '>Solo informativo' +
        '</label>' +
        '<span class="grupos2-contador">' + miembros.length + '</span>' +
        '<button type="button" class="modal-grupo-eliminar" data-gp-eliminar="' + idx + '" title="Quitar este grupo solo este día">' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>' +
        '</button>' +
      '</div>' +
      (marcas.length ? '<div class="gp-cambios">' + (g.origenId ? '<span class="gp-cambios-txt">Cambiado este día</span>' : '') +
        marcas.map(function (m) { return '<span class="gp-marca">' + escapeHtml(m) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="grupos2-chips">' +
        (miembros.length ? miembros.map(function (t) { return chip(t, true); }).join('')
          : '<span class="grupos2-vacio">Sin tiendas: pulsa las de la derecha para añadirlas.</span>') +
      '</div>' +
    '</div>';
  }).join('');

  // Grupos de siempre que este día no están.
  const usados = {};
  gp.grupos.forEach(function (g) { if (g.origenId) usados[g.origenId] = true; });
  const quitados = (datos.siempre || []).filter(function (s) { return !usados[s.id]; });
  const gActivo = gp.grupos[gp.activo];

  editor.innerHTML =
    '<div class="gp-aviso-info">' +
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>' +
      '<span><b>Solo para el ' + escapeHtml(formatearFechaLarga(GESTOR_OBS.fecha)) + '.</b> La plantilla de Rutas y tiendas no cambia: los demás días siguen con sus grupos de siempre.' +
      (datos.puntual ? ' Este día ya tiene grupos puntuales: estás modificándolos.' : '') + '</span>' +
    '</div>' +
    '<div class="grupos2">' +
      '<div class="grupos2-col">' +
        '<div class="modal-orden-col-titulo">Grupos (' + gp.grupos.length + ')</div>' +
        '<div class="grupos2-lista">' + (tarjetas || '<div class="festivos-item-vacio">Este día la agrupación no tiene grupos.</div>') + '</div>' +
        (ordenCambiadoGpGestorObs_() ? '<div class="gp-cambios"><span class="gp-marca">Orden cambiado este día</span></div>' : '') +
        (quitados.length ? '<div class="gp-quitados">Quitados este día: ' + quitados.map(function (q) {
          return '<b>' + escapeHtml(q.texto) + (q.limite != null ? ' (' + q.limite + 'P)' : '') + '</b>';
        }).join(', ') + '</div>' : '') +
        '<button type="button" class="plantilla-anadir-notacarga" id="gestor-gp-anadir" style="margin-top:10px;">' +
          '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>Añadir grupo</button>' +
      '</div>' +
      '<div class="grupos2-col">' +
        '<div class="modal-orden-col-titulo">Tiendas sin grupo <span class="modal-orden-col-contador">(' + sinGrupo.length + ')</span></div>' +
        '<div class="grupos2-pool">' +
          (sinGrupo.length ? '<div class="grupos2-destino">' + (gActivo
            ? 'Pulsa una tienda para añadirla a <b>' + escapeHtml(gActivo.texto.trim() || ('Grupo ' + (gp.activo + 1))) + '</b>'
            : 'Crea o elige un grupo a la izquierda para poder añadirle tiendas') + '</div>' : '') +
          '<div class="grupos2-chips">' +
            (sinGrupo.length ? sinGrupo.map(function (t) { return chip(t, false); }).join('')
              : '<span class="grupos2-vacio">Todas las tiendas de la agrupación están en algún grupo.</span>') +
          '</div>' +
        '</div>' +
        '<button type="button" class="gp-volver" id="gestor-gp-volver" title="Deja los grupos como en Rutas y tiendas">' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>' +
          'Volver a los grupos de siempre</button>' +
      '</div>' +
    '</div>';

  const listaNueva = editor.querySelector('.grupos2-lista');
  if (listaNueva) listaNueva.scrollTop = scrollPrevio;
  conectarEditorGpGestorObs_(editor);
}

function conectarEditorGpGestorObs_(editor) {
  const gp = GESTOR_OBS.gp;
  const repintar = function () { pintarEditorGpGestorObs_(); actualizarBotonGuardarGestor_(); };
  function marcarActivo(idx) {
    gp.activo = idx;
    editor.querySelectorAll('[data-gp-card]').forEach(function (c) {
      c.classList.toggle('activo', Number(c.getAttribute('data-gp-card')) === idx);
    });
    const destino = editor.querySelector('.grupos2-destino');
    const g = gp.grupos[idx];
    if (destino) {
      destino.innerHTML = g
        ? 'Pulsa una tienda para añadirla a <b>' + escapeHtml(g.texto.trim() || ('Grupo ' + (idx + 1))) + '</b>'
        : 'Crea o elige un grupo a la izquierda para poder añadirle tiendas';
    }
  }
  editor.querySelectorAll('[data-gp-card]').forEach(function (card) {
    const idx = Number(card.getAttribute('data-gp-card'));
    card.addEventListener('mousedown', function () { marcarActivo(idx); });
    card.addEventListener('focusin', function () { marcarActivo(idx); });
  });
  editor.querySelectorAll('[data-gp-texto]').forEach(function (inp) {
    inp.addEventListener('input', function () {
      const ini = inp.selectionStart, fin = inp.selectionEnd;
      inp.value = inp.value.toUpperCase();
      inp.setSelectionRange(ini, fin);
      gp.grupos[Number(inp.getAttribute('data-gp-texto'))].texto = inp.value;
      marcarActivo(Number(inp.getAttribute('data-gp-texto')));
      actualizarBotonGuardarGestor_();
    });
    inp.addEventListener('change', repintar); // al salir, refresca las marcas naranjas
  });
  editor.querySelectorAll('[data-gp-limite]').forEach(function (inp) {
    inp.addEventListener('input', function () {
      inp.value = inp.value.replace(/\D/g, '').slice(0, 3);
      gp.grupos[Number(inp.getAttribute('data-gp-limite'))].limite = inp.value;
      actualizarBotonGuardarGestor_();
    });
    inp.addEventListener('change', repintar);
  });
  editor.querySelectorAll('[data-gp-tipo]').forEach(function (chk) {
    chk.addEventListener('change', function () {
      gp.grupos[Number(chk.getAttribute('data-gp-tipo'))].tipo = chk.checked ? 'total' : '';
      repintar();
    });
  });
  conectarFlechasGrupoPalets_(editor, function (desde, hasta) {
    gp.grupos.splice(hasta, 0, gp.grupos.splice(desde, 1)[0]);
    gp.ordenManual = true;
    gp.activo = hasta;
    repintar();
  });
  editor.querySelectorAll('[data-gp-eliminar]').forEach(function (btn) {
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      gp.grupos.splice(Number(btn.getAttribute('data-gp-eliminar')), 1);
      if (gp.activo >= gp.grupos.length) gp.activo = gp.grupos.length - 1;
      repintar();
    });
  });
  editor.querySelectorAll('[data-gp-quitar]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const id = btn.getAttribute('data-gp-quitar');
      gp.grupos.forEach(function (g) {
        g.tiendas = g.tiendas.filter(function (x) { return x !== id; });
        g.excs = g.excs.filter(function (x) { return x !== id; });
      });
      repintar();
    });
  });
  editor.querySelectorAll('[data-gp-anadir]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const g = gp.grupos[gp.activo];
      if (!g) { mostrarToast('Crea o elige primero un grupo', true); return; }
      const id = btn.getAttribute('data-gp-anadir');
      const t = (gp.datos.tiendas || []).filter(function (x) { return x.id === id; })[0];
      if (!t) return;
      if (t.tipo === 'normal') g.tiendas.push(id); else g.excs.push(id);
      repintar();
    });
  });
  const btnAnadir = editor.querySelector('#gestor-gp-anadir');
  if (btnAnadir) btnAnadir.addEventListener('click', function () {
    gp.grupos.push({ id: null, origenId: null, texto: '', limite: '', tipo: '', tiendas: [], excs: [] });
    gp.activo = gp.grupos.length - 1;
    repintar();
    const inp = editor.querySelector('[data-gp-texto="' + gp.activo + '"]');
    if (inp) inp.focus();
  });
  const btnVolver = editor.querySelector('#gestor-gp-volver');
  if (btnVolver) btnVolver.addEventListener('click', function () {
    // Deja los grupos como en Rutas y tiendas. Las tiendas puntuales y los
    // cambios puntuales se quedan en el grupo de siempre del que salió el
    // suyo (o sin grupo si estaban en uno nuevo).
    const datos = gp.datos;
    const excsPorOrigen = {};
    gp.grupos.forEach(function (g) {
      if (g.origenId) excsPorOrigen[g.origenId] = (excsPorOrigen[g.origenId] || []).concat(g.excs);
    });
    gp.grupos = (datos.siempre || []).map(function (s) {
      return {
        id: s.id, origenId: s.id, texto: s.texto || '', limite: s.limite != null ? String(s.limite) : '', tipo: s.tipo || '',
        tiendas: (datos.tiendas || []).filter(function (t) { return t.tipo === 'normal' && t.grupoSiempre === s.id; }).map(function (t) { return t.id; }),
        excs: excsPorOrigen[s.id] || []
      };
    }).filter(function (g) { return g.tiendas.length + g.excs.length > 0; });
    gp.ordenManual = (datos.siempre || []).some(function (s) { return s.posicion != null; });
    gp.activo = gp.grupos.length ? 0 : -1;
    repintar();
    mostrarToast(datos.puntual ? 'Pulsa Guardar para volver a los grupos de siempre' : 'Grupos como los de siempre');
  });
}

/** true si los grupos que hay en la ventana son los de siempre (sin cambios). */
function gpIgualQueSiempreGestorObs_() {
  const gp = GESTOR_OBS.gp;
  const datos = gp.datos || {};
  const siempre = (datos.siempre || []).filter(function (s) {
    return (datos.tiendas || []).some(function (t) { return t.tipo === 'normal' && t.grupoSiempre === s.id; });
  });
  if (gp.grupos.length !== siempre.length) return false;
  if (ordenCambiadoGpGestorObs_()) return false;
  return gp.grupos.every(function (g) {
    const s = siempre.filter(function (x) { return x.id === g.origenId; })[0];
    if (!s) return false;
    if (g.texto.trim().toUpperCase() !== (s.texto || '').trim().toUpperCase()) return false;
    if (String(g.limite || '') !== (s.limite != null ? String(s.limite) : '')) return false;
    if ((g.tipo || '') !== (s.tipo || '')) return false;
    const deSiempre = (datos.tiendas || []).filter(function (t) { return t.tipo === 'normal' && t.grupoSiempre === s.id; }).map(function (t) { return t.id; });
    return deSiempre.length === g.tiendas.length && deSiempre.every(function (id) { return g.tiendas.indexOf(id) !== -1; });
  });
}

function guardarGpDesdeGestor_() {
  const fecha = GESTOR_OBS.fecha;
  const gp = GESTOR_OBS.gp || {};
  if (!gpCompletoGestorObs_()) { mostrarToast('Cada grupo necesita al menos una tienda', true); return; }
  const btnGuardar = document.getElementById('modal-confirm-btn');

  // Sin cambios respecto a los de siempre: si ya tenía grupos puntuales se
  // quitan (vuelve a los de siempre); si no, no hay nada que guardar.
  const igual = gpIgualQueSiempreGestorObs_();
  if (igual && !gp.datos.puntual) { mostrarToast('Los grupos son los de siempre: no hay nada que guardar', true); return; }

  GESTOR_OBS.guardando = true;
  if (btnGuardar) { btnGuardar.disabled = true; btnGuardar.textContent = 'Guardando…'; }
  // El orden de la ventana se guarda si se han usado las flechas (ahora o
  // antes) o si no coincide con el orden de las tiendas.
  const indiceTienda = {};
  (gp.datos.tiendas || []).forEach(function (t, i) { indiceTienda[t.id] = i; });
  const primeras = gp.grupos.filter(function (g) { return g.tiendas.length; }).map(function (g) {
    return Math.min.apply(null, g.tiendas.map(function (id) { return indiceTienda[id]; }));
  });
  const conOrden = !!gp.ordenManual || primeras.some(function (p, i) { return i > 0 && p < primeras[i - 1]; });
  const llamada = igual
    ? llamarApi_('quitarGruposPuntuales', [fecha, gp.agrupacion])
    : llamarApi_('guardarGruposPuntuales', [fecha, gp.agrupacion, gp.grupos.map(function (g, i) {
        // Texto opcional: vacío → «GRUPO n».
        return { id: g.id || null, texto: g.texto.trim() || ('GRUPO ' + (i + 1)), limite: g.limite || '', tipo: g.tipo || '', posicion: conOrden ? i + 1 : null, tiendas: g.tiendas, excepciones: g.excs };
      })]);
  llamada
    .then(function () {
      cerrarModal();
      mostrarToast(igual ? 'Vuelve a los grupos de siempre' : 'Grupos de palets guardados solo para ese día');
      if (document.getElementById('calendar-body')) cargarCalendario();
      if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
      if (ESTADO.vista === 'administracion' && ESTADO_ADMIN.seccionActiva === 'festivos') recargarDiaFestivos_(fecha);
    })
    .catch(function (err) {
      GESTOR_OBS.guardando = false;
      if (btnGuardar) { btnGuardar.disabled = false; actualizarBotonGuardarGestor_(); }
      mostrarErrorServidor(err);
    });
}

function conectarControlesGpGestorObs_(wrap) {
  wrap.querySelector('#gestor-gp-agrupacion').addEventListener('change', function (e) {
    GESTOR_OBS.gp = nuevoEstadoGpGestorObs_(e.target.value || null);
    pintarGpGestorObs_();
    actualizarBotonGuardarGestor_();
  });
}

/* ---------------- CABECERA DE «AÑADIR OBSERVACIÓN» ----------------
 * Cabecera oscura con los botones solo de icono arriba (guardar y cerrar),
 * como las fichas de Tiendas y Agencias. Los botones de siempre
 * (#modal-title y #modal-confirm-btn) siguen existiendo, ocultos por CSS:
 * esta cabecera solo copia su título y si está encendido o guardando. */
function montarCabeceraGestorObs_(custom) {
  const cab = document.createElement('div');
  cab.className = 'lst-ficha-cab';
  cab.innerHTML =
    '<div class="lst-ficha-tit"><div class="lst-ficha-sup" id="gestor-cab-fecha"></div><h2 id="gestor-cab-titulo"></h2></div>' +
    '<button type="button" class="lst-ficha-btn guardar" id="gestor-cab-guardar" aria-label="Guardar">' + lstFichaIcono_('guardar') + '</button>' +
    '<button type="button" class="lst-ficha-btn gestor-cab-cerrar" id="gestor-cab-cerrar" title="Cerrar" aria-label="Cerrar">' + lstFichaIcono_('cerrar') + '</button>';
  custom.insertBefore(cab, custom.firstChild);
  const guardar = cab.querySelector('#gestor-cab-guardar');
  const titulo = document.getElementById('modal-title');
  const real = document.getElementById('modal-confirm-btn');
  guardar.onclick = function () { if (!real.disabled) real.click(); };
  cab.querySelector('#gestor-cab-cerrar').onclick = cerrarGestorObsConAviso_;

  function copiar() {
    if (!cab.isConnected) { vigia.disconnect(); return; }
    cab.querySelector('#gestor-cab-titulo').textContent = titulo.textContent;
    const guardando = /^Guardando/.test(real.textContent);
    if (guardar.disabled !== real.disabled) guardar.disabled = real.disabled;
    if (guardar.dataset.guardando !== String(guardando)) {
      guardar.dataset.guardando = String(guardando);
      guardar.innerHTML = lstFichaIcono_(guardando ? 'espera' : 'guardar');
    }
    guardar.title = real.title || real.textContent;
  }
  const vigia = new MutationObserver(copiar);
  vigia.observe(titulo, { childList: true, characterData: true, subtree: true });
  vigia.observe(real, { attributes: true, childList: true, characterData: true, subtree: true });
  const fechaEl = document.getElementById('gestor-fecha');
  function ponerFecha() { cab.querySelector('#gestor-cab-fecha').textContent = fechaEl.value ? fechaCortaInicio_(fechaEl.value) : ''; }
  fechaEl.addEventListener('change', ponerFecha);
  ponerFecha();
  copiar();
}

/* ---------------- AVISO AL CERRAR CON CAMBIOS SIN GUARDAR ---------------- */
function huellaCambioGestorObs_() {
  const s = GESTOR_OBS.seleccion || {};
  const orden = function (l) { return (l || []).slice().sort(); };
  return JSON.stringify([s.destino, s.modo, s.modo === 'doble' ? [orden(s.campos), orden(s.compartidos), Object.keys(s.extras || {}).sort().filter(function (k) { return s.extras[k] !== 'origen'; }).map(function (k) { return k + s.extras[k]; })] : null,
    s.transitoOverride == null ? null : Number(s.transitoOverride)]);
}

/** true si en la ventana hay algo puesto o cambiado que se perdería al cerrar.
 *  Elegir solo la fecha, el tipo o la agrupación de un desplegable no cuenta. */
function hayCambiosGestorObs_() {
  const o = GESTOR_OBS, sel = o.seleccion;
  const texto = ((document.getElementById('gestor-texto') || {}).value || '').trim();
  switch (o.tipo) {
    case 'general': return !!texto;
    case 'agrupacion': return !!(texto || sel);
    case 'cierre': return !!(texto || (sel && sel.length));
    case 'bloqagr': return !!texto;
    case 'cambio': return o.cambioEditar ? huellaCambioGestorObs_() !== o.cambioInicial : !!(sel && sel.origenes && sel.origenes.length);
    case 'puntual': return !!(o.puntual && o.puntual.seleccionadas && o.puntual.seleccionadas.length);
    case 'agrpuntual': return o.agrpEditar ? !!o.agrpTocada : !!(o.agrp && o.agrp.agrupacion);
    case 'grupos': return !!(o.gp && o.gp.datos && o.gp.inicial !== undefined && JSON.stringify(o.gp.grupos) !== o.gp.inicial);
    case 'lugar': return lugarCambiadoGestorObs_();
    case 'limites': return limCompletoGestorObs_() || !!((document.getElementById('gestor-lim-num') || {}).value || '').trim();
  }
  return false;
}

/** X de la ventana: si hay cambios sin guardar, pregunta antes de cerrar. */
function cerrarGestorObsConAviso_() {
  if (GESTOR_OBS.guardando || !hayCambiosGestorObs_()) { cerrarModal(); return; }
  const previo = document.getElementById('gestor-aviso-salir');
  if (previo) previo.remove();
  const capa = document.createElement('div');
  capa.id = 'gestor-aviso-salir';
  capa.className = 'gestor-aviso-especial';
  capa.innerHTML =
    '<div class="gestor-aviso-especial-caja" role="alertdialog" aria-modal="true" aria-labelledby="gestor-aviso-salir-tit">' +
      '<div class="gestor-aviso-especial-icono">' +
        '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>' +
      '</div>' +
      '<div class="gestor-aviso-especial-titulo" id="gestor-aviso-salir-tit">Hay cambios sin guardar</div>' +
      '<p>Si sales ahora, se pierden.</p>' +
      '<div class="gestor-aviso-especial-acciones gestor-salir-acciones">' +
        '<button type="button" class="gestor-salir-perder" id="gestor-salir-si">Salir sin guardar</button>' +
        '<button type="button" class="modal-confirm" id="gestor-salir-no">Seguir editando</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(capa);
  function quitar() { capa.remove(); document.removeEventListener('keydown', teclas, true); }
  function teclas(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); quitar(); } }
  document.addEventListener('keydown', teclas, true);
  capa.addEventListener('click', function (e) { if (e.target === capa) quitar(); });
  document.getElementById('gestor-salir-si').onclick = function () { quitar(); cerrarModal(); };
  const no = document.getElementById('gestor-salir-no');
  no.onclick = quitar;
  no.focus();
}

/* «En ambas» (casillas especiales de una doble salida) necesita su parte en
 * el servidor: se pregunta una vez y, mientras no esté, no se enseña. */
let EXTRAS_AMBAS_ = null; // null = sin preguntar; true / false
function puedeExtrasAmbas_(alSaberlo) {
  if (EXTRAS_AMBAS_ === null) {
    EXTRAS_AMBAS_ = false;
    llamarRpcSupabase_('admite_extras_ambas', {})
      .then(function (r) { EXTRAS_AMBAS_ = r === true; if (EXTRAS_AMBAS_ && alSaberlo) alSaberlo(); })
      // Sin la función en el servidor (PGRST202) se queda en «no»; si ha
      // fallado por otra cosa (red), se vuelve a preguntar la próxima vez.
      .catch(function (err) { if (!err || err.code !== 'PGRST202') EXTRAS_AMBAS_ = null; });
  }
  return EXTRAS_AMBAS_ === true;
}

/* ---------------- FECHAS DE ENTREGA Y FRASES RÁPIDAS ----------------
 * Ayudan a escribir la nota: cada fecha o frase marcada es un trozo de
 * texto que se pone o se quita de la nota, sin tocar lo que el usuario
 * haya escrito a mano. No mandan ningún aviso a las tiendas.
 * GESTOR_OBS.fechasNota = { clave, lineas: [{ etiqueta, detalle, fecha,
 * marcada, festivos, puesto }] } (puesto = trozo que hay ahora en la nota). */
const FRASES_NOTA_GESTOR_ = [
  { boton: 'Solo palets a 5 de altura', texto: 'SOLO PALETS A 5 DE ALTURA' },
  { boton: 'Damos réplica de…', texto: 'DAMOS RÉPLICA DE ', escribir: 'fin' },
  { boton: 'Tener en cuenta lo de ayer', texto: 'TENER EN CUENTA LO DE AYER' },
  { boton: '… camiones', texto: ' CAMIONES', escribir: 'inicio' }
];
const FRASES_CIERRE_GESTOR_ = [
  { boton: 'No se da a agencia', texto: 'NO SE DA A AGENCIA' },
  { boton: 'Se fleja a 5 y guardamos', texto: 'SE FLEJA A 5 Y GUARDAMOS' }
];

/** Domingo de Pascua (algoritmo de Gauss/Butcher). */
function domingoPascua_(anio) {
  const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(anio, Math.floor(n / 31) - 1, (n % 31) + 1);
}
function isoLocal_(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

/** true si es festivo nacional (de España, o de Portugal si portugal). Los
 *  locales y autonómicos no se conocen: la fecha se puede cambiar a mano. */
function esFestivoNacional_(iso, portugal) {
  const fijos = portugal
    ? ['01-01', '04-25', '05-01', '06-10', '08-15', '10-05', '11-01', '12-01', '12-08', '12-25']
    : ['01-01', '01-06', '05-01', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25'];
  if (fijos.indexOf(iso.slice(5)) !== -1) return true;
  const p = domingoPascua_(+iso.slice(0, 4));
  const viernesSanto = new Date(p.getFullYear(), p.getMonth(), p.getDate() - 2);
  if (iso === isoLocal_(viernesSanto)) return true;
  return portugal && iso === isoLocal_(new Date(p.getFullYear(), p.getMonth(), p.getDate() + 60));
}

/** Agrupación que reparte solo en Portugal (p. ej. TXT LISBOA). */
function agrupacionPortugal_(nombre) {
  return /LISBOA|OPORTO|PORTUGAL/i.test(nombre) && !/SEVILLA|HUELVA/i.test(nombre);
}

/** Fecha de entrega: suma los días de tránsito contando solo los días de
 *  entrega de la tienda (dias de Configuración tiendas) y saltando festivos. */
function fechaEntregaTienda_(fecha, transito, dias, portugal) {
  const claves = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const entrega = dias && claves.some(function (k) { return dias[k]; })
    ? dias : { lunes: true, martes: true, miercoles: true, jueves: true, viernes: true };
  const p = fecha.split('-');
  const d = new Date(+p[0], +p[1] - 1, +p[2]);
  const saltados = [];
  let quedan = Math.max(1, Number(transito) || 1);
  for (let i = 0; i < 90 && quedan > 0; i++) {
    d.setDate(d.getDate() + 1);
    const iso = isoLocal_(d);
    if (!entrega[claves[d.getDay()]]) continue;
    if (esFestivoNacional_(iso, portugal)) { saltados.push(iso); continue; }
    quedan--;
  }
  return { fecha: isoLocal_(d), festivos: saltados };
}

function ddmmGestorObs_(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }
function nombreCortoTiendaGestorObs_(nombre) { return quitarCodigoTienda(quitarMarcadorNombre(nombre || '')).replace(/\s+/g, ' ').toUpperCase(); }

/** Líneas propuestas para una agrupación: las tiendas con el mismo tránsito
 *  y la misma fecha van juntas («NORMAL 48H»); si es una sola, su nombre. */
function lineasFechasGestorObs_(seccion, config) {
  const porClave = {};
  (config || []).forEach(function (c) { porClave[claveComparableTienda_(c.tienda)] = c; });
  const portugal = agrupacionPortugal_(seccion.nombre);
  const grupos = {};
  const vistas = {};
  (seccion.tiendas || []).forEach(function (t) {
    const clave = claveComparableTienda_(String(t.nombre || '').replace(/\s*\(\d+ª\)\s*$/, ''));
    if (t.cerrada || t.salePorExcepcion || vistas[clave]) return;
    vistas[clave] = true;
    const c = porClave[clave] || {};
    const transito = Number(t.transito || c.transito) || 1;
    const r = fechaEntregaTienda_(GESTOR_OBS.fecha, transito, c.dias, portugal);
    const k = transito + '|' + r.fecha;
    (grupos[k] = grupos[k] || { transito: transito, fecha: r.fecha, festivos: r.festivos, tiendas: [] }).tiendas.push(nombreCortoTiendaGestorObs_(t.nombre));
  });
  const lista = Object.keys(grupos).map(function (k) { return grupos[k]; });
  return lista.map(function (g) {
    const conNombres = g.tiendas.length === 1 || (g.transito > 2 && g.tiendas.length <= 3);
    // Dos grupos con el mismo tránsito y distinta fecha: el pequeño, con sus nombres.
    const repetido = lista.some(function (o) { return o !== g && o.transito === g.transito && o.tiendas.length > g.tiendas.length; });
    const horas = g.transito * 24 + 'H';
    const etiqueta = conNombres || repetido ? g.tiendas.join(', ').replace(/, ([^,]*)$/, ' Y $1') : 'NORMAL ' + horas;
    return { etiqueta: etiqueta, fecha: g.fecha, festivos: g.festivos, marcada: true, puesto: '',
      detalle: etiqueta.indexOf('NORMAL') === 0 ? (g.tiendas.length > 4 ? g.tiendas.length + ' tiendas' : g.tiendas.join(', ')) : g.transito * 24 + ' h',
      titulo: g.tiendas.join(', ') };
  }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : (a.fecha > b.fecha ? 1 : 0); });
}

/** Cambia un trozo de la nota (viejo -> nuevo). Si no estaba, se añade:
 *  las fechas, seguidas en la misma línea; las frases, en una línea nueva. */
function cambiarTrozoNotaGestorObs_(viejo, nuevo, trasTrozo, anteTrozo) {
  const area = document.getElementById('gestor-texto');
  if (!area || viejo === nuevo) return;
  let v = area.value;
  if (viejo && v.indexOf(viejo) !== -1) {
    v = v.replace(viejo, function () { return nuevo; });
  } else if (nuevo) {
    if (trasTrozo && v.indexOf(trasTrozo) !== -1) v = v.replace(trasTrozo, function () { return trasTrozo + '  ' + nuevo; });
    else if (anteTrozo && v.indexOf(anteTrozo) !== -1) v = v.replace(anteTrozo, function () { return nuevo + '  ' + anteTrozo; });
    else if (trasTrozo !== undefined) v = nuevo + (v.trim() ? '\n' + v : '');
    else v = (v.trim() ? v.replace(/\s+$/, '') + '\n' : '') + nuevo;
  }
  if (!nuevo) v = v.split('\n').map(function (l) { return l.replace(/ {3,}/g, '  ').trim(); }).filter(Boolean).join('\n');
  area.value = v;
}

function aplicarFechasNotaGestorObs_() {
  const f = GESTOR_OBS.fechasNota;
  if (!f) return;
  let anterior = null;
  f.lineas.forEach(function (l, i) {
    const nuevo = l.marcada && l.fecha ? l.etiqueta + ' (' + ddmmGestorObs_(l.fecha) + ')' : '';
    const siguiente = f.lineas.slice(i + 1).filter(function (o) { return o.puesto; })[0];
    cambiarTrozoNotaGestorObs_(l.puesto, nuevo, anterior, siguiente && siguiente.puesto);
    l.puesto = nuevo;
    if (nuevo) anterior = nuevo;
  });
  actualizarBotonGuardarGestor_();
}

function quitarFechasNotaGestorObs_() {
  if (GESTOR_OBS.fechasNota) {
    GESTOR_OBS.fechasNota.lineas.forEach(function (l) { l.marcada = false; });
    aplicarFechasNotaGestorObs_();
  }
  GESTOR_OBS.fechasNota = null;
}

/** Bloque «Fechas de entrega en tienda» (solo en Nota de agrupación). */
function pintarFechasNotaGestorObs_() {
  const campo = document.getElementById('gestor-fechas-campo');
  if (!campo) return;
  const agr = GESTOR_OBS.tipo === 'agrupacion' && GESTOR_OBS.seleccion && GESTOR_OBS.seleccion.agrupacion;
  const busq = document.querySelector('.gestor-form .gestor-busqueda-wrap');
  if (busq && GESTOR_OBS.tipo === 'agrupacion') busq.style.display = agr ? 'none' : '';
  else if (busq && !GESTOR_OBS.cambioEditar) busq.style.display = '';
  const seccion = agr && ((GESTOR_OBS.datosDia || {}).secciones || []).filter(function (s) { return s.nombre === agr; })[0];
  if (!seccion || !(seccion.tiendas || []).length) {
    quitarFechasNotaGestorObs_();
    campo.style.display = 'none';
    campo.innerHTML = '';
    return;
  }
  campo.style.display = '';
  const clave = GESTOR_OBS.fecha + '|' + agr;
  if (!GESTOR_OBS.fechasNota || GESTOR_OBS.fechasNota.clave !== clave) {
    if (!GESTOR_OBS.tiendasConfig) {
      campo.innerHTML = '<label>Fechas de entrega en tienda</label><div class="gestor-aviso cargando-linea">Cargando el tránsito de las tiendas…</div>';
      cargarTiendasConfigPuntualGestorObs_();
      return;
    }
    quitarFechasNotaGestorObs_();
    GESTOR_OBS.fechasNota = { clave: clave, lineas: lineasFechasGestorObs_(seccion, GESTOR_OBS.tiendasConfig) };
    aplicarFechasNotaGestorObs_();
  }
  const f = GESTOR_OBS.fechasNota;
  const puestas = f.lineas.map(function (l) { return l.etiqueta; });
  const tiendas = (seccion.tiendas || []).filter(function (t) { return !t.cerrada && !t.salePorExcepcion; })
    .map(function (t) { return nombreCortoTiendaGestorObs_(t.nombre); })
    .filter(function (n, i, a) { return a.indexOf(n) === i && puestas.indexOf(n) === -1; });
  campo.innerHTML =
    '<label>Fechas de entrega en tienda</label>' +
    '<div class="gestor-fechas">' + f.lineas.map(function (l, i) {
      return '<div class="gestor-fecha-linea' + (l.marcada ? '' : ' quitada') + '">' +
        '<input type="checkbox" data-fn-marca="' + i + '"' + (l.marcada ? ' checked' : '') + ' aria-label="Poner ' + escapeAttr(l.etiqueta) + ' en la nota">' +
        '<span class="gestor-fecha-txt" title="' + escapeAttr(l.titulo || l.etiqueta) + '"><b>' + escapeHtml(l.etiqueta) + '</b><small>' + escapeHtml(l.detalle || '') +
          (l.festivos && l.festivos.length ? ' <em>salta festivo ' + l.festivos.map(ddmmGestorObs_).join(' y ') + '</em>' : '') + '</small></span>' +
        '<input type="date" data-fn-fecha="' + i + '" value="' + escapeAttr(l.fecha) + '"' + (l.marcada ? '' : ' disabled') + ' aria-label="Fecha de entrega de ' + escapeAttr(l.etiqueta) + '">' +
      '</div>';
    }).join('') + '</div>' +
    (tiendas.length > 1 ? '<select id="gestor-fn-otra" class="gestor-fn-otra" aria-label="Añadir otra tienda"><option value="">+ Otra tienda…</option>' +
      tiendas.map(function (n) { return '<option value="' + escapeAttr(n) + '">' + escapeHtml(n) + '</option>'; }).join('') + '</select>' : '');
  campo.querySelectorAll('[data-fn-marca]').forEach(function (inp) {
    inp.onchange = function () {
      f.lineas[Number(inp.getAttribute('data-fn-marca'))].marcada = inp.checked;
      aplicarFechasNotaGestorObs_();
      pintarFechasNotaGestorObs_();
    };
  });
  campo.querySelectorAll('[data-fn-fecha]').forEach(function (inp) {
    inp.onchange = function () {
      const l = f.lineas[Number(inp.getAttribute('data-fn-fecha'))];
      if (!inp.value) { inp.value = l.fecha; return; }
      l.fecha = inp.value;
      l.festivos = [];
      aplicarFechasNotaGestorObs_();
      pintarFechasNotaGestorObs_();
    };
  });
  const otra = document.getElementById('gestor-fn-otra');
  if (otra) otra.onchange = function () {
    if (!otra.value) return;
    const base = f.lineas.filter(function (l) { return (l.titulo || '').split(', ').indexOf(otra.value) !== -1; })[0] || f.lineas[0];
    f.lineas.push({ etiqueta: otra.value, detalle: '', titulo: otra.value, fecha: base ? base.fecha : GESTOR_OBS.fecha, festivos: [], marcada: true, puesto: '' });
    aplicarFechasNotaGestorObs_();
    pintarFechasNotaGestorObs_();
  };
}

/** Botones de frases rápidas (notas y bloqueos). */
function pintarFrasesGestorObs_() {
  const campo = document.getElementById('gestor-frases-campo');
  const area = document.getElementById('gestor-texto');
  if (!campo || !area) return;
  const frases = GESTOR_OBS.tipo === 'cierre' || GESTOR_OBS.tipo === 'bloqagr' ? FRASES_CIERRE_GESTOR_
    : (GESTOR_OBS.tipo === 'general' || GESTOR_OBS.tipo === 'agrupacion' ? FRASES_NOTA_GESTOR_ : null);
  campo.style.display = frases ? '' : 'none';
  if (!frases) { campo.innerHTML = ''; return; }
  campo.innerHTML = '<label>Frases rápidas</label><div class="gestor-frases">' + frases.map(function (x, i) {
    return '<button type="button" data-frase="' + i + '">' + escapeHtml(x.boton) + '</button>';
  }).join('') + '</div>';
  function marcar() {
    campo.querySelectorAll('[data-frase]').forEach(function (b) {
      const x = frases[Number(b.getAttribute('data-frase'))];
      b.classList.toggle('activa', !x.escribir && area.value.indexOf(x.texto) !== -1);
    });
  }
  campo.querySelectorAll('[data-frase]').forEach(function (b) {
    b.onclick = function () {
      const x = frases[Number(b.getAttribute('data-frase'))];
      if (!x.escribir && area.value.indexOf(x.texto) !== -1) {
        cambiarTrozoNotaGestorObs_(x.texto, '');
      } else {
        cambiarTrozoNotaGestorObs_('', x.texto);
        if (x.escribir) {
          // Se deja el cursor donde falta escribir (el número o las tiendas).
          const pos = x.escribir === 'fin' ? area.value.length : area.value.length - x.texto.length;
          area.focus();
          area.setSelectionRange(pos, pos);
        }
      }
      marcar();
      actualizarBotonGuardarGestor_();
    };
  });
  area.oninput = marcar;
  marcar();
}

/* ---------------- BLOQUEAR AGRUPACIÓN ----------------
 * Bloquea de una vez todas las tiendas de una agrupación ese día. Por dentro
 * son bloqueos de tienda normales, uno por tienda y con el mismo motivo. */

/** Tiendas de la agrupación que se bloquean con ella. Fuera las que ese día
 *  salen por otra (cambio puntual), las que salen por las dos (su bloqueo
 *  vale para las dos agrupaciones) y las que entran desde otra. */
function tiendasPropiasAgrupacion_(seccion) {
  return ((seccion && seccion.tiendas) || []).filter(function (t) {
    return !t.salePorExcepcion && !t.dobleSalida && (!t.entraPorExcepcion || t.tiendaPuntual);
  });
}

function pintarBloqAgrGestorObs_() {
  if (GESTOR_OBS.tipo !== 'bloqagr') return;
  const sel = document.getElementById('gestor-bloqagr-agrupacion');
  const info = document.getElementById('gestor-bloqagr-info');
  if (!sel) return;
  const listo = GESTOR_OBS.fecha && GESTOR_OBS.datosDia;
  const b = GESTOR_OBS.bloqAgr;
  if (b) b.tiendas = [];
  const aviso = function (t) { return '<div class="gestor-aviso" style="margin-top:10px;">' + t + '</div>'; };
  sel.style.display = listo ? '' : 'none';
  if (!listo) { info.innerHTML = aviso(GESTOR_OBS.fecha ? 'Cargando las agrupaciones de ese día…' : 'Elige primero la fecha.'); return; }
  sel.innerHTML = '<option value="">Elige la agrupación…</option>' + (GESTOR_OBS.datosDia.secciones || []).map(function (s) {
    return '<option value="' + escapeAttr(s.nombre) + '"' + (b && s.nombre === b.agrupacion ? ' selected' : '') + '>' + escapeHtml(s.nombre) + '</option>';
  }).join('');
  const s = b && (GESTOR_OBS.datosDia.secciones || []).filter(function (x) { return x.nombre === b.agrupacion; })[0];
  if (!s) { info.innerHTML = ''; return; }
  if (s.estado === 'enviado') { info.innerHTML = aviso('Ya se ha enviado el definitivo de esta agrupación: no se puede bloquear.'); return; }
  const propias = tiendasPropiasAgrupacion_(s);
  const nombres = function (l) { return escapeHtml(l.map(function (t) { return quitarCodigoTienda(t.nombre); }).join(', ')); };
  b.tiendas = propias.filter(function (t) { return !t.cerrada; });
  const yaCerradas = propias.length - b.tiendas.length;
  const deDos = (s.tiendas || []).filter(function (t) { return !t.salePorExcepcion && propias.indexOf(t) === -1 && !t.cerrada; });
  const conPalets = b.tiendas.filter(function (t) {
    return ['c60', 'pta', 'cart', 'pdte'].some(function (c) { const v = String(t[c] == null ? '' : t[c]).trim(); return v !== '' && v.toUpperCase() !== 'NO' && Number(v) !== 0; });
  });
  if (!b.tiendas.length) {
    info.innerHTML = aviso(yaCerradas ? 'Todas sus tiendas ya están bloqueadas ese día.' : 'Ese día no tiene tiendas propias que bloquear.');
    return;
  }
  info.innerHTML =
    '<div class="gestor-bloqagr-lista"><b>Se ' + (b.tiendas.length === 1 ? 'bloquea 1 tienda' : 'bloquean ' + b.tiendas.length + ' tiendas') + '</b>' +
      (yaCerradas ? ' <small>(' + yaCerradas + ' ya bloqueada' + (yaCerradas === 1 ? '' : 's') + ')</small>' : '') +
      '<div>' + nombres(b.tiendas) + '</div></div>' +
    (conPalets.length ? aviso('<b>Ya tienen palets puestos:</b> ' + nombres(conPalets) + '. Al bloquearlas no se cuentan ni se envían.') : '') +
    (deDos.length ? aviso('<b>No se bloquean:</b> ' + nombres(deDos) + '. Salen también por otra agrupación y quedarían bloqueadas en las dos. Quita o cambia antes esa salida.') : '');
}

/* ---------------- HORA Y LUGAR DE CARGA SOLO PARA UN DÍA ----------------
 * Dónde y a qué hora carga una agrupación solo esa fecha. No se renombra la
 * agrupación (su nombre es el identificador en envíos, carga y conteos): se
 * guarda aparte y se enseña en su sitio (ver partesSeccion_). Supabase:
 * guardar_lugar_dia. */
let LUGAR_DIA_ = null; // null = sin preguntar; true / false
function puedeLugarDia_(alSaberlo) {
  if (LUGAR_DIA_ === null) {
    LUGAR_DIA_ = false;
    llamarRpcSupabase_('admite_lugar_dia', {})
      .then(function (r) { LUGAR_DIA_ = r === true; if (LUGAR_DIA_ && alSaberlo) alSaberlo(); })
      .catch(function (err) { if (!err || err.code !== 'PGRST202') LUGAR_DIA_ = null; });
  }
  return LUGAR_DIA_ === true;
}

/** Abre la ventana en «Hora y lugar» con la agrupación ya elegida (lápiz de
 *  su tarjeta en Bloqueos y cambios). */
function abrirEditarLugarDia(fecha, agrupacion) {
  abrirGestorObservaciones(fecha);
  GESTOR_OBS.lugarEditar = agrupacion;
  document.getElementById('modal-title').textContent = 'Modificar hora y lugar de carga';
  const pill = document.querySelector('.gestor-tipo-pill[data-tipo="lugar"]');
  if (pill) { pill.disabled = false; pill.click(); }
}

function seccionLugarGestorObs_() {
  const l = GESTOR_OBS.lugar || {};
  return ((GESTOR_OBS.datosDia && GESTOR_OBS.datosDia.secciones) || []).filter(function (s) { return s.nombre === l.agrupacion; })[0] || null;
}

/** Lo que hay puesto en la ventana ('GAITE 10:00 - 11:00'); null si falta algo. */
function lugarElegidoGestorObs_() {
  const ubic = document.getElementById('modal-ruta-ubicacion');
  const sec = seccionLugarGestorObs_();
  if (!ubic || !sec || !ubic.value) return null;
  const h1 = document.getElementById('modal-ruta-hora').value, h2 = document.getElementById('modal-ruta-hora-hasta').value;
  if (h2 && !h1) return null;
  const l = GESTOR_OBS.lugar;
  const nombre = leerFormEditarRuta_({ nombre: 'X', hora: l.horaTexto || '' });
  return nombre ? parsearNombreAgrupacion(nombre).ubicacion : null;
}

function mismoLugar_(a, b) {
  const n = function (x) { return String(x || '').toUpperCase().replace(/\s+/g, ' ').replace(/ -$/, '').trim(); };
  return n(a) === n(b);
}

function lugarCambiadoGestorObs_() {
  const l = GESTOR_OBS.lugar || {};
  const nuevo = lugarElegidoGestorObs_();
  return !!nuevo && !mismoLugar_(nuevo, l.inicial);
}

function pintarLugarGestorObs_() {
  if (GESTOR_OBS.tipo !== 'lugar') return;
  const cajaAgrp = document.getElementById('gestor-agrp-lugar');
  if (cajaAgrp) cajaAgrp.innerHTML = '';
  const l = GESTOR_OBS.lugar = GESTOR_OBS.lugar || { agrupacion: null };
  const sel = document.getElementById('gestor-lugar-agrupacion');
  const aviso = document.getElementById('gestor-lugar-aviso');
  const editor = document.getElementById('gestor-lugar-editor');
  if (!sel) return;
  function avisar(texto, cargando) {
    aviso.textContent = texto;
    aviso.classList.toggle('cargando-linea', !!cargando);
    aviso.style.display = texto ? '' : 'none';
    if (texto) editor.innerHTML = '';
  }
  const listo = GESTOR_OBS.fecha && GESTOR_OBS.datosDia;
  sel.style.display = listo ? '' : 'none';
  sel.previousElementSibling.style.display = listo ? '' : 'none';
  if (!listo) { avisar(GESTOR_OBS.fecha ? 'Cargando las agrupaciones de ese día…' : 'Elige primero la fecha.', !!GESTOR_OBS.fecha); return; }
  sel.innerHTML = '<option value="">Elige la agrupación…</option>' + (GESTOR_OBS.datosDia.secciones || []).map(function (s) {
    return '<option value="' + escapeAttr(s.nombre) + '"' + (s.nombre === l.agrupacion ? ' selected' : '') + '>' + escapeHtml(s.nombre) + (s.lugarDia ? ' → ' + escapeHtml(s.lugarDia.lugar) : '') + '</option>';
  }).join('');
  if (GESTOR_OBS.fecha < fechaHoyIsoGestorObs_()) { avisar('Ese día ya ha pasado: la hora y el lugar solo se pueden cambiar para hoy o días que vienen.'); return; }
  if (!l.agrupacion) { avisar(''); editor.innerHTML = ''; return; }
  const sec = seccionLugarGestorObs_();
  if (!sec) { avisar('Esa agrupación ya no sale ese día.'); return; }
  if (sec.estado === 'enviado') { avisar('Ya se ha enviado el definitivo de esta agrupación: no se puede cambiar.'); return; }
  avisar('');
  const ahora = partesSeccion_(sec);
  const siempre = ahora.siempre || ahora.ubicacion || 'sin hora ni lugar';
  const partes = dividirNombreRutaPlantilla_(ahora.titulo + (ahora.ubicacion ? ' (' + ahora.ubicacion + ')' : ''));
  l.inicial = ahora.ubicacion || '';
  l.horaTexto = partes.hora;
  editor.innerHTML =
    '<div class="gestor-lugar-comparar">' +
      '<div><small>Normalmente</small><b>' + escapeHtml(siempre) + '</b></div>' +
      '<span aria-hidden="true">→</span>' +
      '<div class="nuevo"><small>El ' + escapeHtml(ddmmGestorObs_(GESTOR_OBS.fecha)) + '</small><b id="gestor-lugar-nuevo"></b></div>' +
    '</div>' +
    '<div class="gestor-lugar-form">' + formEditarRutaHtml_(partes) + '</div>' +
    (ahora.siempre ? '<div class="gestor-frases"><button type="button" id="gestor-lugar-siempre">Volver a lo de siempre</button></div>' : '') +
    '<div class="gestor-campo-ayuda">Solo ese día: Rutas y tiendas no cambia. Se ve en Inicio, en el conteo, en el PDF y el Excel. No se avisa solo a la agencia.</div>';
  function refrescar() {
    const nuevo = lugarElegidoGestorObs_();
    const cambia = !!nuevo && !mismoLugar_(nuevo, siempre);
    const caja = document.getElementById('gestor-lugar-nuevo');
    caja.textContent = nuevo || '—';
    caja.parentNode.classList.toggle('cambia', cambia);
    actualizarBotonGuardarGestor_();
  }
  ['modal-ruta-ubicacion', 'modal-ruta-hora', 'modal-ruta-hora-hasta'].forEach(function (id) {
    const el = document.getElementById(id);
    el.addEventListener('input', refrescar);
    el.addEventListener('change', refrescar);
  });
  const volver = document.getElementById('gestor-lugar-siempre');
  if (volver) volver.onclick = function () { guardarLugarDesdeGestor_(true); };
  refrescar();
}

function guardarLugarDesdeGestor_(quitar) {
  const fecha = GESTOR_OBS.fecha, l = GESTOR_OBS.lugar, sec = seccionLugarGestorObs_();
  const nuevo = quitar === true ? '' : lugarElegidoGestorObs_();
  if (nuevo === null || !sec || GESTOR_OBS.guardando) return;
  const siempre = parsearNombreAgrupacion(sec.nombre).ubicacion;
  const comoSiempre = !nuevo || mismoLugar_(nuevo, siempre);
  const btn = document.getElementById('modal-confirm-btn');
  GESTOR_OBS.guardando = true;
  if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
  llamarApi_('guardarLugarDia', [fecha, l.agrupacion, comoSiempre ? '' : nuevo])
    .then(function () {
      cerrarModal();
      mostrarToast(comoSiempre ? 'Vuelve a su hora y lugar de siempre' : 'Hora y lugar guardados solo para ese día');
      if (document.getElementById('calendar-body')) cargarCalendario();
      if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
      if (ESTADO.vista === 'administracion' && ESTADO_ADMIN.seccionActiva === 'festivos') recargarDiaFestivos_(fecha);
    })
    .catch(function (err) {
      GESTOR_OBS.guardando = false;
      if (btn) { btn.disabled = false; actualizarBotonGuardarGestor_(); }
      mostrarErrorServidor(err);
    });
}

/* ---------------- LÍMITE DE PALETS SOLO PARA UN DÍA ----------------
 * El límite de algunas tiendas de una agrupación cambiado solo para esa
 * fecha: un número o sin límite. El de siempre (GIDT / Rutas y tiendas) no
 * cambia. Supabase: get_limites_dia / guardar_limites_dia. */
function nuevoEstadoLimGestorObs_(agrupacion) {
  return { agrupacion: agrupacion || null, datos: null, cargando: false, error: null, marcadas: {}, valores: {}, cargaId: 0 };
}

/** Abre la ventana en «Límite de palets» con la agrupación ya elegida
 *  (lápiz de su tarjeta en Bloqueos y cambios). */
function abrirEditarLimitesDia(fecha, agrupacion) {
  abrirGestorObservaciones(fecha);
  GESTOR_OBS.limEditar = agrupacion;
  document.getElementById('modal-title').textContent = 'Modificar límite de palets del día';
  const pill = document.querySelector('.gestor-tipo-pill[data-tipo="limites"]');
  if (pill) { pill.disabled = false; pill.click(); }
}

function cargarLimGestorObs_() {
  const lim = GESTOR_OBS.lim, fecha = GESTOR_OBS.fecha;
  const miId = ++lim.cargaId;
  lim.cargando = true;
  pintarLimGestorObs_();
  llamarApi_('getLimitesDia', [fecha, lim.agrupacion])
    .then(function (datos) {
      if (GESTOR_OBS.lim !== lim || lim.cargaId !== miId || GESTOR_OBS.fecha !== fecha) return;
      lim.cargando = false;
      lim.datos = datos || {};
      (lim.datos.tiendas || []).forEach(function (t) { if (t.cambiado) lim.valores[t.fila] = t.limite == null ? null : Number(t.limite); });
      lim.inicial = JSON.stringify(limitesElegidosGestorObs_());
      pintarLimGestorObs_();
      actualizarBotonGuardarGestor_();
    })
    .catch(function (err) {
      if (GESTOR_OBS.lim !== lim || lim.cargaId !== miId) return;
      lim.cargando = false;
      lim.error = err && err.code === 'PGRST202' ? 'esta opción todavía no está activada en el servidor.' : ((err && err.message) || String(err));
      pintarLimGestorObs_();
    });
}

/** [{ fila, limite }] de las tiendas cambiadas, en el orden de la lista. */
function limitesElegidosGestorObs_() {
  const lim = GESTOR_OBS.lim || {};
  return ((lim.datos && lim.datos.tiendas) || []).filter(function (t) { return t.fila in lim.valores; })
    .map(function (t) { return { fila: t.fila, limite: lim.valores[t.fila] }; });
}

function limCompletoGestorObs_() {
  const lim = GESTOR_OBS.lim || {};
  if (!lim.datos || lim.cargando || lim.datos.bloqueo) return false;
  return JSON.stringify(limitesElegidosGestorObs_()) !== lim.inicial;
}

function pintarLimGestorObs_() {
  const campo = document.getElementById('gestor-lim-campo');
  if (!campo || GESTOR_OBS.tipo !== 'limites') return;
  const lim = GESTOR_OBS.lim = GESTOR_OBS.lim || nuevoEstadoLimGestorObs_();
  const sel = document.getElementById('gestor-lim-agrupacion');
  const aviso = document.getElementById('gestor-lim-aviso');
  const editor = document.getElementById('gestor-lim-editor');
  function avisar(texto, cargando) {
    aviso.textContent = texto;
    aviso.classList.toggle('cargando-linea', !!cargando);
    aviso.style.display = texto ? '' : 'none';
    if (texto) editor.innerHTML = '';
  }
  const listo = GESTOR_OBS.fecha && GESTOR_OBS.datosDia;
  sel.style.display = listo ? '' : 'none';
  sel.previousElementSibling.style.display = listo ? '' : 'none';
  if (!listo) { avisar(GESTOR_OBS.fecha ? 'Cargando las agrupaciones de ese día…' : 'Elige primero la fecha.', !!GESTOR_OBS.fecha); return; }

  const nombres = (GESTOR_OBS.datosDia.secciones || []).map(function (x) { return x.nombre; });
  if (lim.agrupacion && nombres.indexOf(lim.agrupacion) === -1) nombres.unshift(lim.agrupacion);
  sel.innerHTML = '<option value="">Elige la agrupación…</option>' + nombres.map(function (n) {
    return '<option value="' + escapeAttr(n) + '"' + (n === lim.agrupacion ? ' selected' : '') + '>' + escapeHtml(n) + '</option>';
  }).join('');

  if (GESTOR_OBS.fecha < fechaHoyIsoGestorObs_()) { avisar('Ese día ya ha pasado: el límite solo se puede cambiar para hoy o días que vienen.'); return; }
  if (!lim.agrupacion) { avisar(''); editor.innerHTML = ''; return; }
  if (!lim.datos && !lim.cargando && !lim.error) { cargarLimGestorObs_(); return; }
  if (lim.cargando) { avisar('Cargando los límites…', true); return; }
  if (lim.error) { avisar('No se han podido cargar los límites: ' + lim.error); return; }
  if (lim.datos.bloqueo) { avisar(lim.datos.bloqueo); return; }
  avisar('');

  const tiendas = lim.datos.tiendas || [];
  const nMarcadas = tiendas.filter(function (t) { return lim.marcadas[t.fila]; }).length;
  const previo = document.getElementById('gestor-lim-num');
  const numero = previo ? previo.value : '';
  const txt = function (l) { return l == null ? 'SIN LÍMITE' : String(Number(l)); };
  editor.innerHTML =
    '<label>' + (nMarcadas ? 'A ' + (nMarcadas === 1 ? 'la tienda marcada' : 'las ' + nMarcadas + ' tiendas marcadas') : 'Marca las tiendas que cambian') + '</label>' +
    '<div class="gestor-lim-poner gestor-frases">' +
      '<input type="text" id="gestor-lim-num" inputmode="numeric" maxlength="3" placeholder="Ej. 8" aria-label="Límite de palets" value="' + escapeAttr(numero) + '">' +
      '<button type="button" data-lim-poner="numero"' + (nMarcadas ? '' : ' disabled') + '>Poner límite</button>' +
      '<button type="button" data-lim-poner="sin"' + (nMarcadas ? '' : ' disabled') + '>Sin límite</button>' +
      '<button type="button" data-lim-poner="siempre"' + (nMarcadas ? '' : ' disabled') + '>Como siempre</button>' +
      '<button type="button" class="gestor-lim-todas" data-lim-todas>' + (nMarcadas === tiendas.length && nMarcadas ? 'Desmarcar todas' : 'Marcar todas') + '</button>' +
    '</div>' +
    '<div class="gestor-lim-lista">' + tiendas.map(function (t) {
      const cambiado = t.fila in lim.valores;
      return '<label class="gestor-lim-fila' + (cambiado ? ' cambiado' : '') + '">' +
        '<input type="checkbox" data-lim-fila="' + escapeAttr(t.fila) + '"' + (lim.marcadas[t.fila] ? ' checked' : '') + '>' +
        '<span class="nom">' + escapeHtml(nombreCortoTiendaGestorObs_(t.nombre)) + '</span>' +
        '<small>' + (cambiado ? 'siempre ' + escapeHtml(txt(t.siempre).toLowerCase()) : '') + '</small>' +
        '<span class="val">' + escapeHtml(txt(cambiado ? lim.valores[t.fila] : t.siempre)) + '</span></label>';
    }).join('') + '</div>' +
    '<div class="gestor-campo-ayuda">Solo para este día: el límite de siempre no cambia. Si la tienda está en un grupo de palets, el límite del grupo sigue contando.</div>';

  editor.querySelectorAll('[data-lim-fila]').forEach(function (inp) {
    inp.onchange = function () {
      const id = inp.getAttribute('data-lim-fila');
      if (inp.checked) lim.marcadas[id] = true; else delete lim.marcadas[id];
      pintarLimGestorObs_();
    };
  });
  editor.querySelector('[data-lim-todas]').onclick = function () {
    const todas = nMarcadas === tiendas.length;
    lim.marcadas = {};
    if (!todas) tiendas.forEach(function (t) { lim.marcadas[t.fila] = true; });
    pintarLimGestorObs_();
  };
  const num = document.getElementById('gestor-lim-num');
  function poner(modo) {
    if (!nMarcadas) { mostrarToast('Marca antes las tiendas que cambian', true); return; }
    const n = Number(num.value.trim());
    if (modo === 'numero' && (!/^\d+$/.test(num.value.trim()) || n < 1)) { mostrarToast('Escribe el límite de palets', true); num.focus(); return; }
    tiendas.forEach(function (t) {
      if (!lim.marcadas[t.fila]) return;
      const valor = modo === 'sin' ? null : n;
      const siempre = t.siempre == null ? null : Number(t.siempre);
      if (modo === 'siempre' || valor === siempre) delete lim.valores[t.fila];
      else lim.valores[t.fila] = valor;
    });
    lim.marcadas = {};
    num.value = '';
    pintarLimGestorObs_();
    actualizarBotonGuardarGestor_();
  }
  editor.querySelectorAll('[data-lim-poner]').forEach(function (b) {
    b.onclick = function () { poner(b.getAttribute('data-lim-poner')); };
  });
  num.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); poner('numero'); } };
}

function guardarLimDesdeGestor_() {
  const fecha = GESTOR_OBS.fecha, lim = GESTOR_OBS.lim;
  const num = document.getElementById('gestor-lim-num');
  if (num && num.value.trim()) { mostrarToast('Has escrito un límite sin ponerlo: pulsa «Poner límite» o bórralo', true); return; }
  const lista = limitesElegidosGestorObs_();
  const btn = document.getElementById('modal-confirm-btn');
  GESTOR_OBS.guardando = true;
  if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
  llamarApi_('guardarLimitesDia', [fecha, lim.agrupacion, lista])
    .then(function () {
      cerrarModal();
      mostrarToast(lista.length ? 'Límite de palets guardado solo para ese día' : 'Vuelve a los límites de siempre');
      if (document.getElementById('calendar-body')) cargarCalendario();
      if (fecha === ESTADO.fecha && document.getElementById('dia-contenido')) cargarConteoDia();
      if (ESTADO.vista === 'administracion' && ESTADO_ADMIN.seccionActiva === 'festivos') recargarDiaFestivos_(fecha);
    })
    .catch(function (err) {
      GESTOR_OBS.guardando = false;
      if (btn) { btn.disabled = false; actualizarBotonGuardarGestor_(); }
      mostrarErrorServidor(err);
    });
}

/** Añade al caché local de "Gestión festivos" (FESTIVOS_ESTADO.datosCache)
 *  las observaciones recién guardadas en el servidor, y repinta al instante
 *  (mismo espíritu que quitarDeCacheFestivos_ al borrar): así añadir una
 *  nota/cierre desde el gestor no obliga a volver a pedir todo el rango
 *  visible con su loader y espera, igual que al eliminar una. */
function agregarObservacionesACacheFestivos_(fecha, dia, guardados) {
  if (!guardados || !guardados.length) return;
  // Ese día aún se está cargando (quizá sin lo que se acaba de guardar): se pide de nuevo.
  if (FESTIVOS_ESTADO.diasPendientes[fecha]) { cargarFestivos(); return; }

  FESTIVOS_ESTADO.datosCache = FESTIVOS_ESTADO.datosCache || [];
  let data = FESTIVOS_ESTADO.datosCache.filter(function (d) { return d && d.fecha === fecha; })[0];
  if (!data) {
    // Fecha que hasta ahora no tenía ninguna anotación (por eso no venía en
    // el caché, que solo trae los días con contenido): se crea un registro
    // nuevo para ella, vacío salvo por lo que se añade a continuación.
    data = { fecha: fecha, dia: dia || '', notasGenerales: [], secciones: [] };
    FESTIVOS_ESTADO.datosCache.push(data);
  }

  guardados.forEach(function (obs) {
    if (!obs.id) return; // por si el backend no devolviera id, no se añade "a ciegas" al caché
    if (!obs.agrupacion) {
      data.notasGenerales = data.notasGenerales || [];
      data.notasGenerales.push({ id: obs.id, texto: obs.texto, tipo: obs.tipo });
      return;
    }
    data.secciones = data.secciones || [];
    let seccion = data.secciones.filter(function (s) { return s.nombre === obs.agrupacion; })[0];
    if (!seccion) {
      seccion = { nombre: obs.agrupacion, notas: [], tiendas: [] };
      data.secciones.push(seccion);
    }
    if (!obs.tienda) {
      seccion.notas = seccion.notas || [];
      seccion.notas.push({ id: obs.id, texto: obs.texto, tipo: obs.tipo });
      return;
    }
    seccion.tiendas = seccion.tiendas || [];
    let tienda = seccion.tiendas.filter(function (t) { return t.nombre === obs.tienda; })[0];
    if (!tienda) {
      tienda = { nombre: obs.tienda, cerrada: false, motivoCierre: '', cierreId: null };
      seccion.tiendas.push(tienda);
    }
    tienda.cerrada = true;
    tienda.motivoCierre = obs.texto;
    tienda.cierreId = obs.id;
  });

  aplicarFiltrosFestivos_();
}

// Cierra el desplegable de resultados de búsqueda del gestor si se hace clic
// fuera de él. Se registra una única vez (no dentro de cada apertura del
// modal) para no acumular listeners repetidos en el documento.
//
// OJO: usamos e.composedPath() en vez de e.target.closest(...). Al elegir la
// tienda de origen en "Cambio puntual", el propio clic reconstruye al vuelo
// el contenido del desplegable (para mostrar ya el paso 2, agrupación
// destino) — con lo cual el elemento exacto donde se hizo clic queda
// desconectado del árbol DOM antes de que este listener llegue a mirarlo.
// e.target.closest('.gestor-busqueda-wrap') entonces no encuentra nada (el
// nodo ya no cuelga de ningún padre) y cerraba el desplegable justo después
// de abrirlo. composedPath() recoge la cadena de ancestros tal como estaba
// en el momento del clic, así que sigue siendo fiable aunque el DOM cambie
// durante el propio evento.
document.addEventListener('click', function (e) {
  const res = document.getElementById('gestor-busqueda-resultados');
  if (!res || res.style.display === 'none') return;
  const dentroDelBuscador = (typeof e.composedPath === 'function' ? e.composedPath() : [])
    .some(function (el) { return el && el.classList && el.classList.contains('gestor-busqueda-wrap'); });
  if (!dentroDelBuscador) res.style.display = 'none';
});
