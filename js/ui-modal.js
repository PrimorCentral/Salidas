/* SALIDAS · js/ui-modal.js — Helpers de UI: toasts, modales y botón de cerrar */

function mostrarToast(msg, esError) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = esError ? 'show error' : 'show';
  setTimeout(function () { t.className = t.className.replace('show', ''); }, 3200);
}

/** Aviso de error que NO se va solo (a diferencia del toast, que dura 3 s
 *  y se puede pasar por alto): un recuadro en mitad de la pantalla, con el
 *  fondo oscurecido y el botón "Entendido". Se usa cuando algo importante
 *  no se ha hecho (guardar, verificar...) para que el usuario se entere.
 *
 *  opts = {
 *    titulo:    qué no se ha hecho ("No se ha guardado el conteo"),
 *    donde:     a qué afecta (agrupación, nave...), opcional,
 *    queHaPasado: frase corta explicando la situación,
 *    pasos:     lista de lo que tiene que hacer el usuario,
 *    error:     el error original (sale aparte, en pequeño, para informática),
 *    accion:    botón para volver a intentarlo desde el propio aviso, opcional:
 *               { texto, textoHaciendo, hacer: function (fin) }. "hacer" llama
 *               a fin(true) si ha salido bien (el aviso se cierra) o a
 *               fin(false) si no (el aviso sigue y lo dice),
 *    clave:     de qué es el aviso, opcional: si ya está abierto uno con la
 *               misma clave y el mismo contenido no se vuelve a pintar (para
 *               no quitar el botón de debajo del ratón), y sirve para
 *               cerrarlo desde fuera con cerrarErrorFijo(clave)
 *  } */
function mostrarErrorFijo(opts) {
  opts = opts || {};
  // Error provocado por "Cancelar consulta" (js/carga-global.js): no se avisa.
  if (typeof consultaRecienCancelada === 'function' && consultaRecienCancelada()) return;
  let caja = document.getElementById('error-fijo');
  if (!caja) {
    caja = document.createElement('div');
    caja.id = 'error-fijo';
    caja.setAttribute('role', 'alertdialog');
    caja.setAttribute('aria-modal', 'true');
    document.body.appendChild(caja);
  }
  const causa = causaLegibleDeError_(opts.error);
  const tecnico = textoDeError_(opts.error);
  const pasos = (opts.pasos || []).filter(Boolean);
  const accion = opts.accion || null;
  const firma = opts.clave ? JSON.stringify([opts.clave, opts.titulo, opts.donde, opts.queHaPasado, pasos, causa, tecnico]) : '';
  if (firma && caja._firma === firma) return; // ya está en pantalla tal cual
  caja._firma = firma;
  caja._clave = opts.clave || '';
  caja.innerHTML =
    '<div class="error-fijo-caja">' +
      '<div class="error-fijo-cabecera">' +
        '<div class="error-fijo-icono">!</div>' +
        '<div>' +
          '<div class="error-fijo-titulo">' + escapeHtml(opts.titulo || 'Ha fallado algo') + '</div>' +
          (opts.donde ? '<div class="error-fijo-donde">' + escapeHtml(opts.donde) + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="error-fijo-cuerpo">' +
        (opts.queHaPasado ? '<p class="error-fijo-texto">' + escapeHtml(opts.queHaPasado) + '</p>' : '') +
        (causa ? '<p class="error-fijo-causa"><strong>Motivo:</strong> ' + escapeHtml(causa) + '</p>' : '') +
        (pasos.length
          ? '<div class="error-fijo-subtitulo">Qué hacer</div><ol class="error-fijo-pasos">' +
              pasos.map(function (p) { return '<li>' + escapeHtml(p) + '</li>'; }).join('') +
            '</ol>'
          : '') +
        (tecnico && tecnico !== causa ? '<div class="error-fijo-tecnico">Detalle técnico: ' + escapeHtml(tecnico) + '</div>' : '') +
      '</div>' +
      '<div class="error-fijo-fallo" role="status" hidden></div>' +
      '<div class="error-fijo-pie">' +
        '<button type="button" class="error-fijo-cerrar' + (accion ? ' secundario' : '') + '">Entendido</button>' +
        (accion ? '<button type="button" class="error-fijo-accion">' + escapeHtml(accion.texto) + '</button>' : '') +
      '</div>' +
    '</div>';
  const btnCerrar = caja.querySelector('.error-fijo-cerrar');
  btnCerrar.onclick = function () { caja.remove(); };
  if (!accion) { btnCerrar.focus(); return; }
  const btnAccion = caja.querySelector('.error-fijo-accion');
  const fallo = caja.querySelector('.error-fijo-fallo');
  btnAccion.onclick = function () {
    btnAccion.disabled = true;
    btnAccion.textContent = accion.textoHaciendo || 'Un momento…';
    fallo.hidden = true;
    accion.hacer(function (ok) {
      if (!btnAccion.isConnected) return; // el aviso ya se cerró o es otro
      if (ok) { caja.remove(); return; }
      btnAccion.disabled = false;
      btnAccion.textContent = accion.texto;
      const h = new Date();
      fallo.textContent = 'Se ha vuelto a intentar a las ' + h.toLocaleTimeString('es-ES') + ' y sigue sin guardarse.';
      fallo.hidden = false;
    });
  };
  btnAccion.focus();
}

/** Cierra el aviso fijo si es el de esa clave (p.ej. el conteo se ha
 *  guardado ya solo mientras el aviso seguía abierto). */
function cerrarErrorFijo(clave) {
  const caja = document.getElementById('error-fijo');
  if (!caja || !clave || caja._clave !== clave) return false;
  caja.remove();
  return true;
}

/** Texto original de un error, venga de donde venga. */
function textoDeError_(err) {
  if (!err) return '';
  if (typeof err === 'string') return err;
  return err.message || err.details || String(err);
}

/** Traduce los errores técnicos más habituales a una frase que entienda
 *  cualquiera. Los mensajes que ya vienen en castellano desde el servidor
 *  (p.ej. "La contraseña no puede ser igual que el usuario") se dejan tal
 *  cual. Si es un fallo del programa, se dice así, sin tecnicismos. */
function causaLegibleDeError_(err) {
  const msg = textoDeError_(err);
  if (!msg) return '';
  if (/Failed to fetch|NetworkError|Load failed|ERR_INTERNET|network/i.test(msg)) {
    return 'No hay conexión con el servidor (puede que se haya ido internet o el wifi).';
  }
  if (/servidor no ha respondido/i.test(msg)) return msg;
  if (/Cannot read|undefined|null|is not a function|is not defined|TypeError|ReferenceError/i.test(msg)) {
    return 'Error interno de la app.';
  }
  return msg;
}

// RED DE SEGURIDAD: si en cualquier parte de la app salta un error que
// nadie ha recogido (un fallo del programa, no del servidor), en vez de
// quedarse algo cargando sin decir nada se avisa en pantalla.
(function () {
  let ultimoAviso = 0;
  function avisar_(err) {
    const msg = textoDeError_(err);
    if (msg === '') return; // error ya avisado por su cuenta (p.ej. sesión caducada)
    if (typeof consultaRecienCancelada === 'function' && consultaRecienCancelada()) return; // "Cancelar consulta"
    // Errores que no son de la app (extensiones del navegador, avisos
    // internos del navegador sin importancia): no se enseñan.
    if (/^Script error\.?$/i.test(msg) || /ResizeObserver loop/i.test(msg)) return;
    const ahora = Date.now();
    if (ahora - ultimoAviso < 5000) return; // no encadenar avisos iguales
    ultimoAviso = ahora;
    mostrarErrorFijo({
      titulo: 'Ha fallado algo en la app',
      queHaPasado: 'Lo último que has hecho puede que no se haya completado (por ejemplo, guardar o verificar un conteo).',
      pasos: [
        'Comprueba en pantalla si los datos se han quedado bien.',
        'Si algo no está como debería, vuelve a hacerlo.',
        'Si vuelve a salir este aviso, no recargues la página y avisa a un responsable.'
      ],
      error: err
    });
  }
  window.addEventListener('error', function (e) { avisar_(e.error || e.message); });
  window.addEventListener('unhandledrejection', function (e) { avisar_(e.reason); });
})();

function mostrarErrorServidor(err) {
  // Si el mensaje viene vacío es porque el error ya se avisó por su cuenta
  // (p.ej. "Sesión caducada" -- ver llamarRpcSupabase_/volverALogin_): no
  // pintamos un segundo toast encima sin contenido.
  if (err && err.message === '') return;
  // Error provocado por "Cancelar consulta" (js/carga-global.js): no se avisa.
  if (typeof consultaRecienCancelada === 'function' && consultaRecienCancelada()) return;
  mostrarToast('Error: ' + (err && err.message ? err.message : err), true);
}

/** textoBoton (opcional): texto del botón de confirmar. Si no se pasa,
 *  sale "Eliminar" en los avisos de peligro y "Confirmar" en el resto. */
function appConfirm(titulo, texto, onConfirm, peligro, textoBoton) {
  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-box').classList.toggle('peligro', !!peligro);
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = titulo;
  document.getElementById('modal-text').textContent = texto;
  document.getElementById('modal-text').style.display = 'block';
  document.getElementById('modal-textarea').style.display = 'none';
  document.getElementById('modal-custom').style.display = 'none';
  document.getElementById('modal-custom').innerHTML = '';
  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm' + (peligro ? ' danger' : '') + '" id="modal-confirm-btn">' +
    escapeHtml(textoBoton || (peligro ? 'Eliminar' : 'Confirmar')) + '</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () { cerrarModal(); onConfirm(); };
}

const SVG_PAPELERA_DESLIZA_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/><path d="M10 11v6M14 11v6"/></svg>';
const SVG_CHECK_DESLIZA_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

/**
 * Confirmación de borrado "deslizando", igual que al desbloquear un
 * conteo: en vez de un botón Eliminar, hay que arrastrar la papelera
 * hasta el final de la barra (si se suelta antes, vuelve).
 * opts = {
 *   titulo, texto,
 *   opciones: [{ valor, etiqueta }]  (opcional: se elige una antes de deslizar),
 *   opcionInicial,                   (valor marcado al abrir, opcional)
 *   textoBarra,                      (por defecto "Desliza para eliminar")
 *   onConfirmar: function (valorElegido)
 * }
 */
function appConfirmDeslizando(opts) {
  const box = document.getElementById('modal-box');
  ['ancho', 'usuario-form', 'gestor-obs'].forEach(function (c) { box.classList.remove(c); });
  box.classList.add('medio');
  box.classList.add('peligro');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = opts.titulo;
  document.getElementById('modal-text').textContent = opts.texto || '';
  document.getElementById('modal-text').style.display = opts.texto ? 'block' : 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const opciones = opts.opciones || [];
  let elegida = opts.opcionInicial != null ? opts.opcionInicial : null;
  const custom = document.getElementById('modal-custom');
  if (opciones.length) {
    custom.style.display = 'block';
    custom.innerHTML =
      '<div class="gestor-tipo-pills' + (opciones.length === 2 ? ' gestor-pills-2' : '') + ' desliza-opciones">' +
        opciones.map(function (o) {
          return '<button type="button" class="gestor-tipo-pill' + (o.valor === elegida ? ' activa' : '') + '" data-opcion-borrar="' + escapeAttr(o.valor) + '">' + escapeHtml(o.etiqueta) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="desliza-aviso" id="desliza-aviso" style="display:none;">Elige una opción antes de deslizar.</div>';
    custom.querySelectorAll('[data-opcion-borrar]').forEach(function (btn) {
      btn.onclick = function () {
        elegida = btn.getAttribute('data-opcion-borrar');
        custom.querySelectorAll('[data-opcion-borrar]').forEach(function (b) { b.classList.toggle('activa', b === btn); });
        document.getElementById('desliza-aviso').style.display = 'none';
        const barra = document.querySelector('#modal-actions .desliza');
        if (barra) {
          barra.classList.remove('bloqueada');
          barra.removeAttribute('aria-disabled');
          barra.querySelector('.desliza-texto').innerHTML = escapeHtml(textoBarra) + ' &#8594;';
        }
      };
    });
  } else {
    custom.style.display = 'none';
    custom.innerHTML = '';
  }

  const textoBarra = opts.textoBarra || 'Desliza para eliminar';
  // Con opciones y ninguna marcada, la barra sale bloqueada (gris) hasta
  // que se elige una: así no se puede borrar sin decidir qué borrar.
  const sinElegir = opciones.length > 0 && elegida == null;
  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<div class="desliza-fila">' +
      '<div class="desliza desliza-borrar' + (sinElegir ? ' bloqueada' : '') + '" role="slider" aria-label="' + escapeAttr(textoBarra) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"' + (sinElegir ? ' aria-disabled="true"' : '') + '>' +
        '<span class="desliza-relleno"></span>' +
        '<span class="desliza-texto">' + (sinElegir ? 'Elige una opción para poder eliminar' : escapeHtml(textoBarra) + ' &#8594;') + '</span>' +
        '<span class="desliza-mando" tabindex="0" title="Arrastra hasta el final para eliminar">' + SVG_PAPELERA_DESLIZA_ + '</span>' +
      '</div>' +
      '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '</div>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  activarDeslizador_(
    actions.querySelector('.desliza'),
    function () { cerrarModal(); opts.onConfirmar(elegida); },
    SVG_CHECK_DESLIZA_,
    function () {
      if (!opciones.length || elegida != null) return true;
      document.getElementById('desliza-aviso').style.display = '';
      return false;
    }
  );
}

function appPrompt(titulo, placeholder, onSubmit, mayusculas) {
  // mayusculas (opcional, por defecto true): si es true, lo que se escriba
  // en el textarea se convierte a mayúsculas automáticamente mientras se
  // teclea. Se desactiva explícitamente para prompts numéricos (p.ej.
  // "Número de palets a forzar"), donde no aplica.
  if (mayusculas === undefined) mayusculas = true;
  // Para escribir un texto, ancha; para un número (sin mayúsculas), pequeña.
  document.getElementById('modal-box').classList.toggle('ancho', !!mayusculas);
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = titulo;
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-custom').style.display = 'none';
  document.getElementById('modal-custom').innerHTML = '';
  const textarea = document.getElementById('modal-textarea');
  textarea.value = '';
  textarea.placeholder = placeholder || '';
  textarea.style.display = 'block';
  textarea.oninput = mayusculas
    ? function (e) {
        const el = e.target;
        const inicio = el.selectionStart;
        const fin = el.selectionEnd;
        el.value = el.value.toUpperCase();
        el.setSelectionRange(inicio, fin);
      }
    : null;
  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    listo: function () { return !!textarea.value.trim() || 'Falta por escribir'; }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const texto = textarea.value.trim();
    if (!texto) { textarea.focus(); return; }
    cerrarModal();
    onSubmit(texto);
  };
  setTimeout(function () { textarea.focus(); }, 50);
}

/**
 * Modal informativo de "Enviar Previsión" / "Enviar Definitivo": muestra un resumen (tiendas,
 * total de palets, tiendas sin datos todavía) antes de confirmar, y luego
 * pasa a un estado "Enviando…" con spinner mientras se guarda y se manda
 * el email, terminando en un estado de éxito (se cierra solo) o de error
 * (se puede reintentar/cerrar).
 *
 * datos: { nombre, fechaTexto, totalTiendas, tiendasConDatos, pendientes, totalPalets }
 * onConfirmar: function(callback) — hace el guardado + envío real y llama a
 *              callback(true) si fue bien, o callback(false, mensajeError) si no.
 * tipo: 'prevision' | 'definitivo' — cambia el título del botón y la nota
 *       de aviso, ya que tienen consecuencias distintas.
 */
function mostrarModalEnviarAgencia(datos, onConfirmar, tipo) {
  const esDefinitivo = tipo === 'definitivo';
  const esInformatica = tipo === 'informatica';
  document.getElementById('modal-box').classList.add('ancho');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-title').style.display = 'none';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';

  const completo = datos.tiendasConDatos >= datos.totalTiendas && datos.totalTiendas > 0;
  const pct = datos.totalTiendas > 0 ? Math.round((datos.tiendasConDatos / datos.totalTiendas) * 100) : 0;

  const filaAviso = datos.pendientes.length
    ? '<div class="modal-envio-aviso">' +
        '<div class="modal-envio-aviso-titulo">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>' +
          '<span>' + datos.pendientes.length + ' tienda(s) sin datos todavía</span>' +
        '</div>' +
        '<div class="modal-envio-chips">' +
          datos.pendientes.map(function (t) { return '<span class="modal-envio-chip">' + escapeHtml(quitarCodigoTienda(t)) + '</span>'; }).join('') +
        '</div>' +
      '</div>'
    : '<div class="modal-envio-ok">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>' +
        '<span>Todas las tiendas tienen datos introducidos</span>' +
      '</div>';

  const filaExcedidas = (datos.excedidas && datos.excedidas.length)
    ? '<div class="modal-envio-aviso modal-envio-alerta">' +
        '<div class="modal-envio-aviso-titulo">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>' +
          '<span>' + datos.excedidas.length + ' tienda(s) por encima de su límite</span>' +
        '</div>' +
        '<div class="modal-envio-chips">' +
          datos.excedidas.map(function (e) {
            return '<span class="modal-envio-chip">' + escapeHtml(quitarCodigoTienda(e.nombre)) + ' — ' + e.total + '/' + e.limite + '</span>';
          }).join('') +
        '</div>' +
      '</div>'
    : '';

  const pesoFaltante = datos.pesoFaltante || [];
  const bloqueadoPorPeso = pesoFaltante.length > 0;
  const filaPesoFaltante = bloqueadoPorPeso
    ? '<div class="modal-envio-aviso modal-envio-alerta">' +
        '<div class="modal-envio-aviso-titulo">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>' +
          '<span>Falta el peso en ' + pesoFaltante.length + ' tienda(s) — es obligatorio para poder enviar</span>' +
        '</div>' +
        '<div class="modal-envio-chips">' +
          pesoFaltante.map(function (n) { return '<span class="modal-envio-chip">' + escapeHtml(quitarCodigoTienda(n)) + '</span>'; }).join('') +
        '</div>' +
      '</div>'
    : '';

  custom.innerHTML =
    '<div class="modal-envio-cabecera">' +
      '<div class="modal-envio-cabecera-icono">' +
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h15v13H3z"/><path d="M18 8h3l3 3v5h-6"/><circle cx="7.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/></svg>' +
      '</div>' +
      '<div class="modal-envio-cabecera-texto">' +
        '<div class="nombre">' + escapeHtml(datos.nombre) + (esDefinitivo ? ' · Definitivo' : (esInformatica ? ' · Informática' : ' · Previsión')) + '</div>' +
        '<div class="fecha">' + escapeHtml(datos.fechaTexto) + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="modal-envio-stats">' +
      '<div class="modal-envio-stat' + (completo ? ' completo' : (datos.tiendasConDatos > 0 ? ' acento' : '')) + '">' +
        '<span class="lbl">Tiendas con datos</span>' +
        '<span class="val">' + datos.tiendasConDatos + ' / ' + datos.totalTiendas + '</span>' +
        '<div class="modal-envio-barra"><div class="modal-envio-barra-fill' + (completo ? ' completo' : '') + '" style="width:' + pct + '%"></div></div>' +
      '</div>' +
      '<div class="modal-envio-stat">' +
        '<span class="lbl">Total palets a cargar</span>' +
        '<span class="val">' + datos.totalPalets + '</span>' +
      '</div>' +
      '<div class="modal-envio-stat">' +
        '<span class="lbl">Progreso</span>' +
        '<span class="val">' + pct + '%</span>' +
      '</div>' +
    '</div>' +
    filaAviso +
    filaExcedidas +
    filaPesoFaltante +
    (esInformatica
      ? '<p class="modal-envio-nota">Se avisará a <strong>informática</strong> del conteo de esta agrupación, enviándole el resumen actual por email.</p>'
      : esDefinitivo
      ? '<p class="modal-envio-nota">Se enviará el email <strong>definitivo</strong> con el resumen a la agencia de transporte. Después, esta agrupación quedará bloqueada y no se podrá editar.</p>'
      : '<p class="modal-envio-nota">Se enviará un email de <strong>previsión</strong> con el resumen actual a la agencia de transporte. El conteo seguirá siendo editable hasta que envies el definitivo.</p>');

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn"' + (bloqueadoPorPeso ? ' disabled title="Completa el peso de todas las tiendas antes de enviar"' : '') + '>' + (esDefinitivo ? 'Enviar Definitivo' : (esInformatica ? 'Enviar a informática' : 'Enviar Previsión')) + '</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  if (!bloqueadoPorPeso) {
    document.getElementById('modal-confirm-btn').onclick = function () {
      mostrarModalCargando(esDefinitivo ? 'Enviando el definitivo a la agencia, espere por favor…' : (esInformatica ? 'Avisando a informática, espere por favor…' : 'Enviando la previsión a la agencia, espere por favor…'));
      onConfirmar(function (ok, mensaje) {
        // Si el servidor dice que no hay permiso (p.ej. se lo quitaron con la sesión ya abierta), mismo aviso que al pulsar el botón.
        if (!ok && mensaje === 'Usuario sin permiso') { mostrarModalSinPermiso(); return; }
        mostrarModalResultadoEnvio(ok, mensaje);
      });
    };
  }
}

/**
 * Modal "Confirma el número de palets a cargar en el camión": sale ANTES del
 * resumen de "Enviar Previsión" / "Enviar Definitivo" solo si alguna tienda
 * está por encima de su límite. Por cada tienda pasada se pide cuántos
 * palets van realmente en el camión; ese número es el que sale en la
 * columna TOTAL del email a la agencia (el conteo guardado no se toca).
 *
 * excedidas: [{ nombre, carga, otros, limite, sugerido }]
 *   carga    = TOTAL real de la fila (lo que iría en el email)
 *   otros    = VIERNES + DOMINGO (cuentan para el límite, no van en el email)
 *   sugerido = valor propuesto por defecto (límite - otros, sin pasar de carga)
 * onConfirmar: function(ajustes) con ajustes = { 'NOMBRE TIENDA': palets }
 */
function mostrarModalConfirmarPalets(datos, excedidas, tipo, onConfirmar) {
  const box = document.getElementById('modal-box');
  box.classList.remove('usuario-form', 'medio', 'peligro');
  box.classList.add('ancho');
  document.getElementById('modal-title').style.display = 'none';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';

  const titulo = excedidas.length === 1
    ? '1 tienda por encima de su límite'
    : excedidas.length + ' tiendas por encima de su límite';
  const etiquetaTipo = tipo === 'definitivo' ? 'Definitivo' : 'Previsión';

  const filas = excedidas.map(function (e, i) {
    return '<tr>' +
      '<td class="tienda">' + escapeHtml(quitarCodigoTienda(e.nombre)) + '</td>' +
      '<td class="num total">' + e.carga + (e.otros ? '<div class="modal-palets-otros">+' + e.otros + ' vie/dom</div>' : '') + '</td>' +
      '<td class="num">' + e.limite + '</td>' +
      '<td class="num"><div class="modal-palets-ctrl">' +
        '<button type="button" data-i="' + i + '" data-d="-1" aria-label="Restar">−</button>' +
        '<input type="number" min="0" step="1" inputmode="numeric" data-i="' + i + '" value="' + e.sugerido + '">' +
        '<button type="button" data-i="' + i + '" data-d="1" aria-label="Sumar">+</button>' +
      '</div><div class="modal-palets-quedan" data-q="' + i + '"></div></td>' +
    '</tr>';
  }).join('');

  custom.innerHTML =
    '<div class="modal-envio-cabecera">' +
      '<div class="modal-envio-cabecera-icono modal-palets-icono">' +
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h15v13H3z"/><path d="M18 8h3l3 3v5h-6"/><circle cx="7.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/></svg>' +
      '</div>' +
      '<div class="modal-envio-cabecera-texto">' +
        '<div class="nombre">Confirma el número de palets a cargar en el camión</div>' +
        '<div class="fecha">' + escapeHtml(datos.nombre) + ' · ' + etiquetaTipo + ' · ' + escapeHtml(datos.fechaTexto) + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="modal-envio-aviso modal-envio-alerta"><div class="modal-envio-aviso-titulo">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>' +
      '<span>' + titulo + '</span></div></div>' +
    '<p class="modal-palets-intro">Indica cuántos palets van realmente en el camión. Es el número que saldrá en el email a la agencia. Por defecto se propone el límite de cada tienda.</p>' +
    '<table class="modal-palets-tabla"><thead><tr><th>Tienda</th><th class="num">Contados</th><th class="num">Límite</th><th class="num">A cargar</th></tr></thead>' +
    '<tbody>' + filas + '</tbody></table>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Confirmar y continuar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';

  const inputs = custom.querySelectorAll('.modal-palets-ctrl input');

  function valor(inp) {
    const v = parseInt(inp.value, 10);
    return isNaN(v) || v < 0 ? 0 : v;
  }
  function refrescar() {
    inputs.forEach(function (inp) {
      const e = excedidas[inp.getAttribute('data-i')];
      const q = custom.querySelector('[data-q="' + inp.getAttribute('data-i') + '"]');
      const v = valor(inp);
      const pasado = v + e.otros > e.limite;
      const vacio = inp.value === '';
      inp.classList.toggle('pasado', pasado || vacio);
      q.classList.toggle('pasado', pasado || vacio);
      if (vacio) q.textContent = 'Indica un número';
      else if (pasado) q.textContent = '+' + (v + e.otros - e.limite) + ' sobre el límite';
      else q.textContent = (e.carga - v > 0) ? 'Quedan ' + (e.carga - v) + ' en nave' : '';
    });
  }

  custom.querySelectorAll('.modal-palets-ctrl button').forEach(function (b) {
    b.onclick = function () {
      const inp = custom.querySelector('input[data-i="' + b.getAttribute('data-i') + '"]');
      inp.value = Math.max(0, valor(inp) + Number(b.getAttribute('data-d')));
      refrescar();
    };
  });
  inputs.forEach(function (inp) { inp.oninput = refrescar; });
  refrescar();

  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const ajustes = {};
    let falta = null;
    inputs.forEach(function (inp) {
      if (inp.value === '' && !falta) falta = inp;
      ajustes[excedidas[inp.getAttribute('data-i')].nombre] = valor(inp);
    });
    if (falta) { falta.focus(); return; }
    onConfirmar(ajustes);
  };
  setTimeout(function () { if (inputs[0]) inputs[0].select(); }, 50);
}

/**
 * Camioncito junto al total de palets de la cabecera.
 *
 * Con el servidor nuevo (seccion.carga definida, aunque sea null) sale
 * SIEMPRE, con un color por estado:
 *   gris tenue  -> nadie ha ajustado la carga todavía
 *   azul        -> carga ajustada a mano, sin enviar
 *   ámbar       -> Previsión enviada
 *   rojo + "!"  -> el conteo cambió después de ajustar: hay que verificar
 *   verde       -> Definitivo enviado (ya no se puede tocar)
 * revisar: true si alguna tienda ajustada ha cambiado de conteo (lo
 * calcula el panel en vivo, ver tiendasARevisar_ en conteos-panel.js).
 *
 * Si seccion.carga no viene (servidor antiguo), como antes: solo aparece
 * tras la Previsión o el Definitivo. Ámbar tras la previsión, verde tras
 * el definitivo.
 */
function htmlBotonListaCarga_(seccion, revisar) {
  const svg = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h15v13H3z"/><path d="M18 8h3l3 3v5h-6"/><circle cx="7.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/></svg>';
  if (seccion.carga === undefined) {
    if (!seccion.previsionEnviada && seccion.estado !== 'enviado') return '';
    const esDefAnt = seccion.estado === 'enviado';
    return '<button type="button" class="btn-lista-carga' + (esDefAnt ? ' definitivo' : '') + '" title="Lista de carga (' + (esDefAnt ? 'definitivo' : 'previsión') + ')" aria-label="Lista de carga">' + svg + '</button>';
  }
  const c = seccion.carga;
  let clase = ' sin-configurar', titulo = 'Carga sin configurar';
  if (seccion.estado === 'enviado' || (c && c.origen === 'definitivo')) { clase = ' definitivo'; titulo = 'Lista de carga (definitivo)'; }
  else if (revisar) { clase = ' revisar'; titulo = 'El conteo ha cambiado: hay que verificar la carga'; }
  else if (c && c.origen === 'prevision') { clase = ''; titulo = 'Lista de carga (previsión)'; }
  else if (c && c.origen === 'ajuste') { clase = ' ajustada'; titulo = 'Carga ajustada (sin enviar)'; }
  return '<button type="button" class="btn-lista-carga' + clase + '" title="' + titulo + '" aria-label="' + titulo + '">' + svg + '</button>';
}

const ICONO_CAMION_20_ = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h15v13H3z"/><path d="M18 8h3l3 3v5h-6"/><circle cx="7.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/></svg>';
const ICONO_CAMION_16_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h15v13H3z"/><path d="M18 8h3l3 3v5h-6"/><circle cx="7.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/></svg>';
const ICONO_AVISO_20_ = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>';
const ICONO_AVISO_16_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>';
const ICONO_CHECK_14_ = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';
const ICONO_CANDADO_15_ = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
// Camión con un palet de cajas encima (cabecera de los modales de carga).
const ICONO_PALET_CAMION_20_ = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="3" y="2.5" width="9" height="5.5" rx="0.5"/><path d="M7.5 2.5v5.5"/>' +
  '<path d="M2.5 9.5h10M2.5 12h10M3.5 9.5V12M7.5 9.5V12M11.5 9.5V12"/>' +
  '<path d="M1.5 14h13.5"/><path d="M15 17V9h3.5l3 3.5V17h-1.5M8 17h8"/>' +
  '<circle cx="6" cy="17.5" r="2"/><circle cx="18" cy="17.5" r="2"/></svg>';
const ICONO_INFO_16_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>';

const ICONO_LAPIZ_15_ = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
const ICONO_LAPIZ_12_ = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';

/**
 * Lápiz de edición al lado de la X (modal de carga del camión).
 * activo=false -> "Editar carga" (vista de solo lectura)
 * activo=true  -> marcado mientras se edita; pulsarlo sale de la edición.
 */
function ponerLapizModal_(activo, onClick) {
  quitarLapizModal_();
  const box = document.getElementById('modal-box');
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'modal-editar-lapiz';
  b.className = 'modal-editar-lapiz' + (activo ? ' activo' : '');
  b.title = activo ? 'Salir de la edición' : 'Editar carga';
  b.setAttribute('aria-label', b.title);
  b.innerHTML = ICONO_LAPIZ_15_;
  b.onclick = onClick;
  box.appendChild(b);
  box.classList.add('con-lapiz');
}
function quitarLapizModal_() {
  const b = document.getElementById('modal-editar-lapiz');
  if (b) b.remove();
  document.getElementById('modal-box').classList.remove('con-lapiz');
}

/** Prepara el modal "ancho" con contenido propio (sin título ni textarea). */
function prepararModalCarga_() {
  quitarLapizModal_();
  const box = document.getElementById('modal-box');
  box.classList.remove('usuario-form', 'medio', 'peligro');
  box.classList.add('ancho');
  document.getElementById('modal-title').style.display = 'none';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  // En columna: cabecera, totales y botones quietos; solo se desplaza la
  // tabla (ver .modal-tabla-scroll en styles.css). Los demás modales vuelven
  // a poner display:block al abrirse.
  custom.style.display = 'flex';
  custom.style.flexDirection = 'column';
  return custom;
}

// extraHtml (opcional): algo más en la cabecera, centrado en el hueco que
// queda a la derecha del título (p. ej. la etiqueta "MODO EDICIÓN").
function cabeceraModalCarga_(titulo, subtitulo, variante, extraHtml) {
  return '<div class="modal-envio-cabecera' + (extraHtml ? ' con-extra' : '') + '">' +
    '<div class="modal-envio-cabecera-icono' + (variante ? ' ' + variante : '') + '">' + (variante === 'rojo' ? ICONO_AVISO_20_ : ICONO_PALET_CAMION_20_) + '</div>' +
    '<div class="modal-envio-cabecera-texto">' +
      '<div class="nombre">' + escapeHtml(titulo) + '</div>' +
      '<div class="fecha">' + escapeHtml(subtitulo) + '</div>' +
    '</div>' +
    (extraHtml || '') +
  '</div>';
}

/**
 * Ventanita centrada ENCIMA de la lista de carga cuando la carga todavía
 * no está ajustada y el usuario tiene el permiso «Ajustar carga».
 * Solo se cierra con sus botones o con Escape (un clic fuera NO la cierra).
 * "Ver sin ajustar" / Escape: deja la lista de carga abierta debajo.
 * "Ajustar carga": llama a onAjustar (pasa a editar la carga).
 */
function mostrarAvisoCargaSinAjustar(onAjustar) {
  const previo = document.getElementById('aviso-sin-ajustar-overlay');
  if (previo) previo.remove();
  const overlay = document.createElement('div');
  overlay.id = 'aviso-sin-ajustar-overlay';
  overlay.className = 'modal-overlay confirm-puntual-overlay';
  overlay.style.display = 'flex';
  overlay.innerHTML =
    '<div class="modal-box confirm-puntual-box" role="alertdialog" aria-modal="true" aria-labelledby="aviso-sin-ajustar-titulo" style="border-top:5px solid var(--danger);">' +
      '<div class="confirm-puntual-icono" style="background:#fceded;color:var(--danger);">' + ICONO_AVISO_20_ + '</div>' +
      '<h3 id="aviso-sin-ajustar-titulo" style="color:var(--danger);">La carga aún no está ajustada</h3>' +
      '<div class="confirm-puntual-cuerpo">' +
        '<p>¿Quieres ajustarla ahora?</p>' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button type="button" class="modal-cancel" data-aviso-carga="no">Ver sin ajustar</button>' +
        '<button type="button" class="modal-confirm" data-aviso-carga="si">Ajustar carga</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);
  function cerrar() {
    overlay.remove();
    document.removeEventListener('keydown', teclas, true);
  }
  function teclas(e) {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cerrar(); }
  }
  document.addEventListener('keydown', teclas, true);
  // Clic fuera: no hace nada a propósito (solo botones o Escape).
  overlay.querySelector('[data-aviso-carga="no"]').onclick = cerrar;
  overlay.querySelector('[data-aviso-carga="si"]').onclick = function () { cerrar(); if (onAjustar) onAjustar(); };
  setTimeout(function () { const b = overlay.querySelector('[data-aviso-carga="si"]'); if (b) b.focus(); }, 30);
}

/** Pastilla "Carga ajustada / Previsión enviada / Definitivo enviado a las X h por Y". */
function estadoCargaHtml_(carga) {
  if (!carga) return '';
  if (carga.origen === 'contado') {
    // Banda grande roja sobre amarillo, a todo el ancho, para que el operario la vea bien.
    return '<div class="modal-lista-estado contado" style="display:flex;flex-direction:column;align-items:center;width:100%;box-sizing:border-box;justify-content:center;gap:6px;' +
      'padding:14px 14px 12px;border-radius:12px;font-size:15px;line-height:1.3;font-weight:800;letter-spacing:.02em;text-align:center;' +
      'background:#fff3b0;color:#c0262d;border:2px solid #e0453a;">' +
      ICONO_AVISO_20_ + '<span>CARGA SIN AJUSTAR POR UN RESPONSABLE</span></div>';
  }
  const textos = { ajuste: 'Carga ajustada', prevision: 'Previsión enviada', definitivo: 'Definitivo enviado' };
  const clases = { ajuste: ' ajuste', prevision: ' prevision', definitivo: '' };
  return '<div class="modal-lista-estado' + (clases[carga.origen] || '') + '">' + ICONO_CHECK_14_ +
    (textos[carga.origen] || 'Carga guardada') +
    (carga.hora ? ' a las ' + escapeHtml(carga.hora) + ' h' : '') +
    (carga.por ? ' por ' + escapeHtml(carga.por) : '') +
    '</div>';
}

function statsCargaHtml_(totContados, totCargar, totSobra, totOtra, totEntra) {
  // totEntra: palets de otra agrupación que van en este camión (ya sumados en totCargar).
  return '<div class="modal-envio-stats">' +
    '<div class="modal-envio-stat"><span class="lbl">Contados</span><span class="val">' + totContados + '</span></div>' +
    '<div class="modal-envio-stat completo"><span class="lbl">A cargar</span><span class="val">' + totCargar + '</span>' +
      (totEntra > 0 ? '<span class="desglose-otra-agr">' + (totCargar - totEntra) + ' + ' + totEntra + ' de otra agrupación</span>' : '') + '</div>' +
    '<div class="modal-envio-stat' + (totSobra ? ' acento' : '') + '"><span class="lbl">Quedan en nave</span><span class="val">' + totSobra + '</span></div>' +
    // Palets que salen por otra agrupación (opción «↪ Otra agrupación»).
    (totOtra > 0 ? '<div class="modal-envio-stat otra-agr"><span class="lbl">Por otra agrupación</span><span class="val">' + totOtra + '</span></div>' : '') +
  '</div>';
}

/** Recuadro «Palets por nave»: cuántos palets de los que se cargan salen de
 *  cada nave (sobrestock incluido). naves = { cargar: {c60, pta, cart},
 *  quitados: {c60, pta, cart} }; lo quitado al ajustar sale en rojo. Si
 *  naves.cambiado, no se puede saber y se dice. Los palets que no son de
 *  ninguna nave (C.EXPRESS) salen aparte, para que la suma cuadre. */
function navesCargaHtml_(naves, totCargar, otras) {
  if (!naves) return '';
  // Palets de otra agrupación que van en este camión: se suman a su nave.
  const entra = { c60: 0, pta: 0, cart: 0 };
  (otras || []).forEach(function (o) { ['c60', 'pta', 'cart'].forEach(function (k) { entra[k] += Number((o.naves || {})[k]) || 0; }); });
  if (!naves.cambiado && otras && otras.length) {
    naves = { cargar: { c60: naves.cargar.c60 + entra.c60, pta: naves.cargar.pta + entra.pta, cart: naves.cargar.cart + entra.cart }, quitados: naves.quitados };
  }
  const titulo = '<div class="carga-naves-titulo">Palets a cargar por nave</div>';
  if (naves.cambiado) {
    return '<div class="carga-naves">' + titulo + '<div class="carga-naves-nota">El conteo ha cambiado después del envío: no se puede separar por nave.</div></div>';
  }
  const sinNave = totCargar - ['c60', 'pta', 'cart'].reduce(function (a, k) { return a + (Number(naves.cargar[k]) || 0); }, 0);
  const una = function (campo, clase, etiqueta) {
    const n = Number(naves.cargar[campo]) || 0;
    const q = Number((naves.quitados || {})[campo]) || 0;
    return '<div class="carga-nave ' + clase + '"><span class="lbl">' + etiqueta + '</span>' +
      '<span class="val">' + n + ' <small>' + (n === 1 ? 'palet' : 'palets') + '</small></span>' +
      (q ? '<span class="quitados" title="Contados: ' + (n + q) + '">\u2212' + q + ' al ajustar</span>' : '') +
      (entra[campo] ? '<span class="entra-otra-agr">+' + entra[campo] + ' otra agr.</span>' : '') + '</div>';
  };
  return '<div class="carga-naves">' + titulo + '<div class="carga-naves-fila">' +
    una('c60', 'gaite', 'Nave 60') + una('pta', 'pta', 'PTA') + una('cart', 'cartama', 'Cartama') +
  '</div>' + (sinNave > 0 ? '<div class="carga-naves-nota">+ ' + sinNave + ' de C.EXPRESS</div>' : '') + '</div>';
}

/** Modales de la carga del camión en dos columnas (pantalla ancha): a la
 *  izquierda las tarjetas, avisos y camiones; a la derecha la tabla de
 *  tiendas. En pantalla estrecha (móvil) se apilan como siempre. */
function columnasCarga_(izq, der) {
  return '<div class="modal-carga-cols"><div class="modal-carga-izq">' + izq + '</div><div class="modal-carga-der">' + der + '</div></div>';
}

/** Etiqueta roja "Conteo cambiado: 7 → 9" para las tiendas a revisar. */
function etiquetaCambioConteo_(cambio) {
  return ' <span class="modal-carga-cambio">Conteo cambiado: ' + cambio.antes + ' → ' + cambio.ahora + '</span>';
}

/* ---------------- CAMIONES DE LA CARGA ----------------
 * camiones = [{ matricula, remolque, tiendas: ['NOMBRE TIENDA', ...],
 *               parciales: { 'NOMBRE TIENDA': palets } }] o null/[] (sin
 * camiones: todo como antes).
 * - tiendas: las que van ENTERAS en ese camión. Con un solo camión todas
 *   van en él aunque no estén en la lista.
 * - parciales: tiendas REPARTIDAS entre varios camiones (opción «Dividir…»):
 *   cuántos palets de esa tienda van en este camión. Si lo repartido no
 *   suma lo que se carga, la tienda sale entera en «SIN CAMIÓN ASIGNADO».
 * Las tiendas abiertas que no estén en ningún camión salen en «SIN CAMIÓN
 * ASIGNADO» y las cerradas, al final (igual que en el email a la agencia). */
/** Máximo de palets que puede llevar un camión (no hay camiones más grandes). */
const MAX_PALETS_CAMION = 33;
/** Campo «Observación» de cada camión (modales de matrícula y de ajustar
 *  carga): texto libre, opcional, máx. 120 caracteres. Solo se ve en la app. */
function htmlCampoObsCamion_(k, valor) {
  return '<label class="modal-camion-campo obs"><span>Observación</span><input type="text" class="cam-obs" data-k="' + k + '" maxlength="120" autocomplete="off" placeholder="Observación (opcional)" value="' + escapeHtml(valor || '') + '"></label>';
}
function limpiarObsCamion_(t) { return String(t || '').replace(/\s+/g, ' ').trim().slice(0, 120); }

/* Varios camiones SIN repartir las tiendas (puestos desde «Cambiar
 * matrícula» sin ajustar la carga): se guardan como un solo camión con
 * todas las tiendas y las demás matrículas en camion.extra =
 * [{matricula, remolque, observacion}]. Para repartir las tiendas entre
 * ellos se usa «Ajustar carga», que los separa en camiones de verdad. */
/** Todas las matrículas de un camión: [él mismo, ...extra]. */
function matriculasCamion_(c) {
  return c ? [c].concat(Array.isArray(c.extra) ? c.extra.filter(function (e) { return e && e.matricula; }) : []) : [];
}
/** Nº total de camiones (contando las matrículas extra). */
function numCamiones_(camiones) {
  return (camiones || []).reduce(function (a, c) { return a + matriculasCamion_(c).length; }, 0);
}
/** Separa las matrículas extra en camiones propios (sin tiendas): para
 *  «Ajustar carga», donde se reparten las tiendas entre ellos. */
function separarMatriculasExtra_(camiones) {
  const r = [];
  (camiones || []).forEach(function (c, i) {
    matriculasCamion_(c).forEach(function (m, j) {
      if (j === 0) { const sin = Object.assign({}, c); delete sin.extra; r.push(sin); }
      else r.push({ matricula: m.matricula, remolque: m.remolque || '', observacion: m.observacion || '', tiendas: [], parciales: {} });
    });
  });
  return r;
}
/** Etiqueta de la franja: "CAMIÓN", "CAMIÓN 2" o "CAMIONES (3)" si lleva matrículas extra. */
function etiquetaCamion_(camion, idx, n) {
  const k = matriculasCamion_(camion).length;
  if (n < 2 && k > 1) return 'CAMIONES (' + k + ')';
  return 'CAMIÓN' + (n >= 2 ? ' ' + (idx + 1) : '');
}

function camionesValidos_(camiones) {
  return Array.isArray(camiones) ? camiones.filter(function (c) { return c && c.matricula; }) : [];
}
/** Nº de camión (0, 1, ...) de una tienda que va entera, o -1 si no está en ninguno. */
function indiceCamionTienda_(camiones, tienda) {
  if (!camiones || !camiones.length) return -1;
  if (camiones.length === 1) return 0;
  for (let i = 0; i < camiones.length; i++) {
    if (Array.isArray(camiones[i].tiendas) && camiones[i].tiendas.indexOf(tienda) !== -1) return i;
  }
  return -1;
}
/** Reparto de una tienda dividida: [palets camión 1, palets camión 2, ...] o null si va entera. */
function repartoTienda_(camiones, tienda) {
  if (!camiones || camiones.length < 2) return null;
  let hay = false;
  const r = camiones.map(function (c) {
    const n = c && c.parciales && Object.prototype.hasOwnProperty.call(c.parciales, tienda) ? (Number(c.parciales[tienda]) || 0) : 0;
    if (n > 0) hay = true;
    return n;
  });
  return hay ? r : null;
}
function sumaReparto_(r) {
  return (r || []).reduce(function (a, n) { return a + (Number(n) || 0); }, 0);
}
/** Texto de la franja: "CAMIÓN 2 · Matrícula 2210 MBX · Remolque R 0973 BFH". */
function tituloCamionHtml_(camion, idx, n) {
  if (idx < 0) return '<b>SIN CAMIÓN ASIGNADO</b>';
  return '<b>' + etiquetaCamion_(camion, idx, n) + '</b> · ' + matriculasCamion_(camion).map(function (m) {
    return 'Matrícula <b>' + escapeHtml(m.matricula || '') + '</b> · Remolque <b>' + escapeHtml(m.remolque || '—') + '</b>';
  }).join(' &nbsp;|&nbsp; ');
}
/**
 * Agrupa filas [{cerrada, camion (nº o -1), reparto (array o null), cargar,
 * sobra}] por camión. Devuelve null si no hay camiones; si no, { n, grupos:
 * [{idx, camion, items, cargar, sobra}] (los no asignados al final, idx -1),
 * cerradas }. Cada item es { f, cargar, sobra, parte }: parte = null si la
 * tienda va entera, o { n, de } si es su parte de un reparto (el sobrante
 * de la tienda se cuenta solo en su primera parte).
 */
function agruparFilasPorCamion_(filas, camiones) {
  const n = camiones ? camiones.length : 0;
  if (!n) return null;
  const grupos = camiones.map(function (c, i) { return { idx: i, camion: c, items: [], cargar: 0, sobra: 0 }; });
  const sin = { idx: -1, camion: null, items: [], cargar: 0, sobra: 0 };
  const cerradas = [];
  function meter(g, item) { g.items.push(item); g.cargar += item.cargar; g.sobra += item.sobra; }
  filas.forEach(function (f) {
    if (f.cerrada) { cerradas.push(f); return; }
    const cargar = Number(f.cargar) || 0, sobra = Number(f.sobra) || 0;
    if (n >= 2 && Array.isArray(f.reparto) && sumaReparto_(f.reparto) === cargar && cargar > 0) {
      let primera = true;
      f.reparto.forEach(function (p, k) {
        p = Number(p) || 0;
        if (p <= 0 || k >= n) return;
        meter(grupos[k], { f: f, cargar: p, sobra: primera ? sobra : 0, parte: { n: p, de: cargar } });
        primera = false;
      });
      return;
    }
    const enteraEn = (!Array.isArray(f.reparto) && f.camion >= 0 && f.camion < n) ? grupos[f.camion] : sin;
    meter(enteraEn, { f: f, cargar: cargar, sobra: sobra, parte: null });
  });
  if (sin.items.length) grupos.push(sin);
  return { n: n, grupos: grupos, cerradas: cerradas };
}
/** "(5 de 10)" para la parte de una tienda repartida. */
function etiquetaParte_(parte) {
  return parte ? ' <span class="parte-reparto">(' + parte.n + ' de ' + parte.de + ')</span>' : '';
}

/**
 * Tabla de solo lectura TIENDA / A CARGAR / SOBRANTE.
 * lista: [{tienda, contados, cargar, cerrada, camion (opcional), reparto (opcional)}]
 * revisar: { 'NOMBRE TIENDA': {antes, ahora} } (opcional)
 * marcarAjustadas: añade la etiqueta "Ajustada" donde cargar ≠ contados.
 * camiones (opcional): agrupa las tiendas por camión, con su matrícula y
 *   remolque y (con 2 o más camiones) el subtotal de cada uno. Si una fila
 *   trae "camion"/"reparto" se usan; si no, se buscan en los camiones.
 * Devuelve { html, filas (para imprimir), totContados, totCargar, totSobra, camiones }.
 */
function tablaCargaFija_(lista, revisar, marcarAjustadas, camiones, limites, otras) {
  revisar = revisar || {};
  // limites (opcional): { 'NOMBRE TIENDA': límite de palets }. Si viene, sale
  // la columna «Límite» y la suma de límites de las tiendas abiertas.
  const conLimite = !!limites;
  let totLimite = 0, tiendasSinLimite = 0;
  function limiteDe_(tienda) {
    const n = conLimite ? parseFloat(limites[tienda]) : NaN;
    return !isNaN(n) && n > 0 ? n : null;
  }
  camiones = camionesValidos_(camiones);
  let totContados = 0, totCargar = 0, totSobra = 0;
  const filas = lista.map(function (t) {
    const camion = typeof t.camion === 'number' ? t.camion : indiceCamionTienda_(camiones, t.tienda);
    const reparto = t.reparto !== undefined ? t.reparto : repartoTienda_(camiones, t.tienda);
    if (t.cerrada) return { tienda: t.tienda, cerrada: true, camion: camion, reparto: null };
    const limite = limiteDe_(t.tienda);
    if (conLimite) { if (limite === null) tiendasSinLimite++; else totLimite += limite; }
    const contados = Number(t.contados) || 0;
    const cargar = Number(t.cargar) || 0;
    const sobra = Math.max(0, contados - cargar);
    const cambio = revisar[t.tienda];
    totContados += contados; totCargar += cargar; totSobra += sobra;
    return {
      tienda: t.tienda, cargar: cargar, sobra: sobra, camion: camion, reparto: reparto, limite: limite,
      cambio: cambio, ajustada: marcarAjustadas && cargar !== contados && !cambio
    };
  });
  // Tiendas de otra agrupación que van en este camión (no cuentan para el
  // límite de la ruta). Con un solo camión van en él; con más, sin asignar.
  const totPropios = totCargar;
  let totEntra = 0;
  (otras || []).forEach(function (o) {
    const p = Number(o.palets) || 0;
    totEntra += p; totCargar += p;
    filas.push({ tienda: o.tienda, cargar: p, sobra: 0, camion: camiones.length === 1 ? 0 : -1, reparto: null, limite: null,
      otraAgr: parsearNombreAgrupacion(o.origen).titulo });
  });
  function filaHtml(f, cargar, sobra, parte) {
    if (f.cerrada) return '<tr class="cerrada"><td class="tienda">' + escapeHtml(f.tienda) + '</td><td class="num" colspan="' + (conLimite ? 3 : 2) + '">CERRADA</td></tr>';
    if (cargar === undefined) { cargar = f.cargar; sobra = f.sobra; }
    return '<tr class="' + (f.otraAgr ? 'otra-agr' : (f.cambio ? 'revisar' : (f.ajustada ? 'ajustada' : ''))) + '"><td class="tienda">' + escapeHtml(quitarMarcaRepetida(f.tienda)) + iconoTiendaRepetidaHtml(f.tienda) +
        etiquetaParte_(parte) + (f.cambio ? etiquetaCambioConteo_(f.cambio) : '') +
        (f.otraAgr ? '<span class="etq-otra-agr" title="Viene de ' + escapeHtml(f.otraAgr) + '">↪ De ' + escapeHtml(f.otraAgr) + '</span>' : '') + '</td>' +
      '<td class="num cargar' + (f.cambio ? ' revisar' : '') + '">' + cargar + '</td>' +
      '<td class="num sobra' + (sobra ? '' : ' cero') + '">' + (sobra || '—') + '</td>' +
      (conLimite ? '<td class="num limite' + (f.limite === null ? ' cero' : '') + '">' + (parte ? '' : (f.limite === null ? '—' : f.limite)) + '</td>' : '') + '</tr>';
  }
  const agr = agruparFilasPorCamion_(filas, camiones);
  let cuerpo;
  if (!agr) {
    cuerpo = filas.map(function (f) { return filaHtml(f); }).join('');
  } else {
    cuerpo = agr.grupos.map(function (g) {
      return '<tr class="fila-camion' + (g.idx < 0 ? ' sin-camion' : '') + '"><td colspan="' + (conLimite ? 4 : 3) + '">' + tituloCamionCortoHtml_(g.camion, g.idx, agr.n) + '</td></tr>' +
        g.items.map(function (it) { return filaHtml(it.f, it.cargar, it.sobra, it.parte); }).join('') +
        (agr.n >= 2 && g.idx >= 0
          ? '<tr class="fila-subtotal-camion"><td>Subtotal camión ' + (g.idx + 1) + '</td><td class="num">' + g.cargar + '</td><td class="num">' + (g.sobra || '—') + '</td>' + (conLimite ? '<td></td>' : '') + '</tr>'
          : '');
    }).join('') + agr.cerradas.map(function (f) { return filaHtml(f); }).join('');
  }
  const html = '<div class="modal-tabla-scroll"><table class="modal-lista-tabla">' +
    '<thead><tr><th>Tienda</th><th class="num">A cargar</th><th class="num">Sobrante</th>' + (conLimite ? '<th class="num">Límite</th>' : '') + '</tr></thead>' +
    '<tbody>' + cuerpo + '</tbody>' +
    '<tfoot><tr><td>Total palets' + (numCamiones_(camiones) >= 2 ? ' (' + numCamiones_(camiones) + ' camiones)' : '') + '</td><td class="num">' + totCargar + '</td><td class="num">' + totSobra + '</td>' + (conLimite ? '<td class="num limite">' + totLimite + '</td>' : '') + '</tr></tfoot>' +
  '</table></div>';
  const paletsCamion = camiones.map(function (c, i) {
    const g = agr ? agr.grupos.filter(function (x) { return x.idx === i; })[0] : null;
    return g ? g.cargar : 0;
  });
  return { html: html, filas: filas, totContados: totContados, totCargar: totCargar, totSobra: totSobra, camiones: camiones, paletsCamion: paletsCamion,
    totPropios: totPropios, totEntra: totEntra,
    conLimite: conLimite, totLimite: totLimite, tiendasSinLimite: tiendasSinLimite };
}

/** Recuadro «Máximo de ruta por límite de tiendas»: suma de los límites de
 *  las tiendas abiertas, para prever lo que podría entrar en la ruta. */
function maximoRutaHtml_(tabla) {
  if (!tabla.conLimite) return '';
  const propios = tabla.totPropios !== undefined ? tabla.totPropios : tabla.totCargar;
  const margen = tabla.totLimite - propios;
  const pct = tabla.totLimite > 0 ? Math.min(100, Math.round(propios * 100 / tabla.totLimite)) : 0;
  return '<div class="modal-maximo-ruta">' +
    '<div class="fila"><span class="lbl">Máximo de ruta por límite de tiendas</span>' +
      '<span class="val">' + tabla.totLimite + ' <small>palets</small></span></div>' +
    '<div class="modal-envio-barra"><div class="modal-envio-barra-fill" style="width:' + pct + '%"></div></div>' +
    '<div class="nota">' + propios + ' a cargar · ' +
      (margen >= 0 ? 'caben ' + margen + ' más hasta el límite' : '<b>' + (-margen) + ' por encima del límite</b>') +
      (tabla.tiendasSinLimite ? ' · ' + tabla.tiendasSinLimite + ' tienda(s) sin límite' : '') +
      (tabla.totEntra ? '<div class="nota-otra-agr">+' + tabla.totEntra + ' de otra agrupación (no cuentan aquí)</div>' : '') + '</div>' +
  '</div>';
}

/** Franja de la tabla en pantalla: "CAMIÓN 2 · Matrícula 2210 MBX ·
 *  Remolque R 0973 BFH" (el remolque solo si lo hay). Los palets van en la
 *  ficha de la izquierda (fichasCamionesHtml_). */
function tituloCamionCortoHtml_(camion, idx, n) {
  if (idx < 0) return '<b>SIN CAMIÓN ASIGNADO</b>';
  return '<b>' + etiquetaCamion_(camion, idx, n) + '</b> · ' + matriculasCamion_(camion).map(function (m) {
    return 'Matrícula ' + escapeHtml(m.matricula || '') + (m.remolque ? ' · Remolque ' + escapeHtml(m.remolque) : '');
  }).join(' &nbsp;|&nbsp; ');
}

/** Fichas de los camiones para la columna izquierda de los modales de
 *  carga: matrícula, remolque y palets que lleva. No se pone "de 33"
 *  porque no se sabe la capacidad de cada camión; solo se avisa en rojo
 *  si pasa del máximo que puede llevar cualquiera (MAX_PALETS_CAMION). */
function fichasCamionesHtml_(camiones, paletsCamion) {
  if (!camiones || !camiones.length) return '';
  return '<div class="carga-fichas-camion">' + camiones.map(function (c, i) {
    const p = (paletsCamion && paletsCamion[i]) || 0;
    const todos = matriculasCamion_(c);
    // Con matrículas extra (sin repartir) el máximo es por camión: 33 × nº de camiones.
    const pasado = p > MAX_PALETS_CAMION * todos.length;
    return '<div class="carga-ficha-camion">' +
      '<div class="cab"><span>' + ICONO_CAMION_16_ + etiquetaCamion_(c, i, camiones.length) + '</span>' +
        '<span class="palets' + (pasado ? ' pasado' : '') + '">' + p + ' palets' + (pasado ? ' · más de ' + (MAX_PALETS_CAMION * todos.length) : '') + '</span></div>' +
      // Con varias matrículas, cada camión en su propia tarjeta numerada.
      (todos.length > 1 ? '<div class="matriculas-varias">' : '') +
      todos.map(function (m, j) {
        return '<div class="matricula">' +
          (todos.length > 1 ? '<div class="matricula-cab"><span class="matricula-num">' + (j + 1) + '</span>Camión ' + (j + 1) + '</div>' : '') +
          '<div class="datos"><div><span class="lbl">Matrícula</span><b>' + escapeHtml(m.matricula || '—') + '</b></div>' +
            '<div><span class="lbl">Remolque</span><b>' + escapeHtml(m.remolque || '—') + '</b></div></div>' +
          (m.observacion ? '<div class="obs"><span class="lbl">Observación</span>' + escapeHtml(m.observacion) + '</div>' : '') +
        '</div>';
      }).join('') +
      (todos.length > 1 ? '</div>' : '') +
    '</div>';
  }).join('') + '</div>';
}


/**
 * Modal "Lista de carga" (camioncito): TIENDA, TOTAL a cargar y SOBRANTE.
 *
 * info: { tipo: 'ajuste'|'prevision'|'definitivo', hora, enviadoPor, lista, camiones } o null
 * extra (opcional, servidor nuevo):
 *   revisar:     { 'NOMBRE TIENDA': {antes, ahora} } tiendas cuyo conteo cambió
 *   soloLectura: muestra la banda "Solo lectura" (usuario sin permiso)
 *   onEditar:    si viene, lápiz al lado de la X para pasar a editar la carga
 *   onMatriculas: si viene (permiso «Ajustar carga»), botón para poner o
 *                 cambiar matrícula y remolque sin ajustar la carga
 *   limites:     { 'NOMBRE TIENDA': límite } → columna «Límite» y recuadro
 *                «Máximo de ruta por límite de tiendas» (suma de límites)
 *   naves:       palets a cargar de cada nave (ver navesCargaHtml_)
 * info.tipo 'contado': nadie ha ajustado todavía; se enseña lo contado.
 */
function mostrarModalListaCarga(info, titulo, fechaTexto, extra) {
  extra = extra || {};
  const custom = prepararModalCarga_();
  const revisar = extra.revisar || {};
  const hayRevisar = Object.keys(revisar).length > 0;
  const lista = (info && Array.isArray(info.lista)) ? info.lista : null;
  const tipo = info ? info.tipo : null;

  let cuerpo;
  let tabla = null;
  if (!info) {
    cuerpo = '<p class="modal-envio-nota">No hay lista de carga guardada para esta agrupación.</p>';
  } else if (!lista) {
    cuerpo = estadoCargaHtml_({ origen: tipo, hora: info.hora, por: info.enviadoPor }) +
      '<p class="modal-envio-nota">Este envío se hizo antes de que la app guardase la lista de carga, así que no hay lista para él. Aparecerá en los próximos envíos.</p>';
  } else {
    tabla = tablaCargaFija_(lista, revisar, tipo === 'ajuste', info.camiones, extra.limites || null, extra.otras || null);
    // tipo 'contado': aún no hay carga guardada, no hay hora ni autor.
    cuerpo = estadoCargaHtml_({ origen: tipo, hora: info.hora, por: info.enviadoPor }) +
      (hayRevisar
        ? '<div class="modal-envio-aviso modal-envio-alerta"><div class="modal-envio-aviso-titulo">' + ICONO_AVISO_16_ +
            '<span>El conteo ha cambiado después de fijar la carga. Un responsable con permiso «Ajustar carga» tiene que verificarla.</span></div></div>'
        : '') +
      statsCargaHtml_(tabla.totContados, tabla.totCargar, tabla.totSobra, 0, tabla.totEntra) +
      navesCargaHtml_(extra.naves, tabla.totCargar, extra.otras || null) +
      maximoRutaHtml_(tabla) +
      // Camiones con su matrícula a la izquierda; si no hay, se avisa.
      (tabla.camiones.length === 0
        ? '<div class="modal-envio-aviso modal-envio-alerta"><div class="modal-envio-aviso-titulo">' + ICONO_CAMION_16_ +
            '<span>No hay matrículas asignadas</span></div></div>'
        : fichasCamionesHtml_(tabla.camiones, tabla.paletsCamion));
    cuerpo = columnasCarga_(cuerpo, tabla.html);
  }

  custom.innerHTML =
    cabeceraModalCarga_(info ? 'Lista de carga · ' + titulo : 'Carga del camión · ' + titulo, fechaTexto, hayRevisar ? 'rojo' : '') +
    cuerpo;

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cerrar</button>' +
    (tabla && extra.onMatriculas
      ? '<button class="modal-cancel modal-btn-matricula" id="modal-matriculas-btn" title="Poner o cambiar la matrícula y el remolque (los palets no se tocan)">' + ICONO_CAMION_16_ +
          '<span>' + (camionesValidos_(info.camiones).length ? 'Cambiar matrícula' : 'Poner matrícula') + '</span></button>'
      : '') +
    (tabla ? '<button class="modal-whatsapp" id="modal-whatsapp-btn" title="Compartir por WhatsApp">' + ICONO_COMPARTIR_16_ + '<span>WhatsApp</span></button>' : '') +
    (tabla ? '<button class="modal-confirm" id="modal-confirm-btn">Imprimir</button>' : '');
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  if (extra.onEditar) ponerLapizModal_(false, extra.onEditar);
  const btnMatriculas = document.getElementById('modal-matriculas-btn');
  if (btnMatriculas) btnMatriculas.onclick = function () { extra.onMatriculas(info.camiones || []); };
  if (tabla) {
    const tipoTexto = tipo === 'definitivo' ? 'Definitivo' : (tipo === 'ajuste' ? 'Carga ajustada' : (tipo === 'contado' ? 'Lo contado' : 'Previsión'));
    document.getElementById('modal-confirm-btn').onclick = function () {
      imprimirListaCarga_(titulo, fechaTexto, tipoTexto, tabla.filas, tabla.totCargar, tabla.totSobra, tabla.camiones);
    };
    document.getElementById('modal-whatsapp-btn').onclick = function () {
      compartirListaCargaWhatsApp_(titulo, fechaTexto, tipoTexto, tabla.filas, tabla.totCargar, tabla.totSobra, tabla.camiones);
    };
  }
}

/**
 * Modal "Matrícula del camión": matrícula (obligatoria), remolque y
 * observación de cada camión, sin ajustar la carga ni tocar palets. Si las
 * tiendas no están repartidas entre camiones se pueden añadir y quitar
 * camiones (van como matrículas extra del mismo camión, ver
 * matriculasCamion_); con la carga repartida solo se cambian sus datos.
 * Vale antes y después del definitivo.
 *
 * datos: { titulo, fechaTexto, camiones: [{matricula, remolque, ...}],
 *          tipo: 'contado'|'ajuste'|'prevision'|'definitivo' (por defecto definitivo),
 *          onGuardar: function(lista [{matricula, remolque}]), onCancelar }
 */
function mostrarModalMatriculasDefinitivo(datos) {
  const custom = prepararModalCarga_();
  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.add('medio');
  const validos = camionesValidos_(datos.camiones);
  // Sin repartir las tiendas (0 o 1 camión, con o sin matrículas extra) se
  // pueden añadir y quitar camiones; con la carga repartida en varios, no.
  const puedeAnadir = validos.length <= 1;
  const actuales = validos.length ? (puedeAnadir ? matriculasCamion_(validos[0]) : validos) : [{ matricula: '', remolque: '', observacion: '' }];
  const lista = actuales.map(function (c) { return { matricula: (c && c.matricula) || '', remolque: (c && c.remolque) || '', observacion: (c && c.observacion) || '' }; });
  function normalizar(t) {
    return String(t || '').toUpperCase().replace(/[^A-Z0-9 -]/g, '').replace(/\s+/g, ' ').replace(/^\s+/, '').slice(0, 15);
  }

  const tipo = datos.tipo || 'definitivo';
  const tipoTexto = { definitivo: 'Definitivo', prevision: 'Previsión', ajuste: 'Carga ajustada', contado: 'Lo contado' }[tipo] || '';
  const nota = !puedeAnadir
    ? 'La carga está repartida en ' + lista.length + ' camiones: aquí solo se cambia la matrícula, el remolque y la observación de cada uno. Para añadir o quitar camiones, usa «Ajustar carga».'
    : (tipo === 'definitivo'
      ? 'El definitivo ya está enviado: aquí solo se ponen o se cambian las matrículas. Los palets no cambian.'
      : 'Aquí se ponen o se cambian las matrículas sin ajustar la carga: los palets no cambian y el conteo no se bloquea.') +
      ' Puedes poner varios camiones; para repartir las tiendas entre ellos, usa «Ajustar carga».';

  custom.innerHTML =
    cabeceraModalCarga_('Matrícula del camión', datos.titulo + (tipoTexto ? ' · ' + tipoTexto : '') + ' · ' + datos.fechaTexto, '') +
    '<p class="modal-envio-nota" style="margin:4px 0 12px;">' + escapeHtml(nota) + '</p>' +
    '<div class="modal-camiones"><div class="modal-camiones-lista"></div>' +
      (puedeAnadir ? '<button type="button" class="modal-camiones-add">+ Añadir camión</button>' : '') +
      '<div class="modal-camiones-aviso"></div></div>';
  const cont = custom.querySelector('.modal-camiones-lista');
  const btnAdd = custom.querySelector('.modal-camiones-add');

  function pintar() {
    cont.innerHTML = lista.map(function (c, k) {
      return '<div class="modal-camion" data-k="' + k + '">' +
        '<span class="modal-camion-num">' + (k + 1) + '</span>' +
        '<label class="modal-camion-campo"><span>Matrícula</span><input type="text" class="cam-matricula" data-k="' + k + '" maxlength="15" autocomplete="off" placeholder="Matrícula" value="' + escapeHtml(c.matricula) + '"></label>' +
        '<label class="modal-camion-campo"><span>Remolque</span><input type="text" class="cam-remolque" data-k="' + k + '" maxlength="15" autocomplete="off" placeholder="Remolque" value="' + escapeHtml(c.remolque) + '"></label>' +
        (puedeAnadir && lista.length > 1
          ? '<button type="button" class="modal-camion-quitar" data-k="' + k + '" aria-label="Quitar camión ' + (k + 1) + '" title="Quitar camión">×</button>'
          : '') +
        htmlCampoObsCamion_(k, c.observacion) +
      '</div>';
    }).join('');
    cont.querySelectorAll('input.cam-matricula, input.cam-remolque').forEach(function (inp) {
      inp.oninput = function () {
        const pos = inp.selectionStart;
        const limpio = normalizar(inp.value);
        if (limpio !== inp.value) { inp.value = limpio; try { inp.setSelectionRange(pos, pos); } catch (e) { /* nada */ } }
        const k = Number(inp.getAttribute('data-k'));
        if (inp.classList.contains('cam-matricula')) lista[k].matricula = limpio; else lista[k].remolque = limpio;
        inp.classList.remove('pasado');
      };
    });
    cont.querySelectorAll('input.cam-obs').forEach(function (inp) {
      inp.oninput = function () { lista[Number(inp.getAttribute('data-k'))].observacion = inp.value; };
    });
    cont.querySelectorAll('.modal-camion-quitar').forEach(function (b) {
      b.onclick = function () {
        lista.splice(Number(b.getAttribute('data-k')), 1);
        pintar();
      };
    });
    if (btnAdd) btnAdd.style.display = lista.length >= 10 ? 'none' : '';
  }
  pintar();
  if (btnAdd) btnAdd.onclick = function () {
    if (lista.length >= 10) return;
    lista.push({ matricula: '', remolque: '', observacion: '' });
    pintar();
    const nuevo = cont.querySelector('input.cam-matricula[data-k="' + (lista.length - 1) + '"]');
    if (nuevo) nuevo.focus();
  };

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar matrícula</button>';
  document.getElementById('modal-overlay').style.display = 'flex';

  document.getElementById('modal-cancel-btn').onclick = function () {
    if (datos.onCancelar) datos.onCancelar(); else cerrarModal();
  };
  document.getElementById('modal-confirm-btn').onclick = function () {
    const aviso = custom.querySelector('.modal-camiones-aviso');
    for (let k = 0; k < lista.length; k++) {
      lista[k].matricula = lista[k].matricula.trim();
      lista[k].remolque = lista[k].remolque.trim();
      lista[k].observacion = limpiarObsCamion_(lista[k].observacion);
      if (!lista[k].matricula) {
        const inp = cont.querySelector('input.cam-matricula[data-k="' + k + '"]');
        if (inp) { inp.classList.add('pasado'); inp.focus(); }
        aviso.textContent = 'Falta la matrícula' + (lista.length > 1 ? ' del camión ' + (k + 1) : '') + '.';
        return;
      }
    }
    datos.onGuardar(lista);
  };
  const matriculasAntes = JSON.stringify(lista);
  ventanaConCabecera_({
    titulo: 'Matrícula del camión',
    sup: datos.titulo + (tipoTexto ? ' · ' + tipoTexto : '') + ' · ' + datos.fechaTexto,
    listo: function () {
      if (lista.some(function (c) { return !c.matricula.trim(); })) return 'Falta la matrícula';
      return JSON.stringify(lista) !== matriculasAntes || 'No hay cambios que guardar';
    }
  });
  setTimeout(function () {
    const primero = cont.querySelector('input.cam-matricula');
    if (primero) primero.focus();
  }, 50);
}

/**
 * Modal "Ajustar carga del camión" / "Verificar carga del camión".
 *
 * datos: {
 *   titulo, fechaTexto,
 *   filas: [{ nombre, contados, limite, otros, cerrada, cargar, cambio: {antes, ahora}|null,
 *            sobrestock (palets de sobrestock contados), sobrestockTexto (de qué nave),
 *            quitarSobrestock (los que ya se decidió quitar) }],
 *   carga: carga vigente (para decir quién la ajustó) o null,
 *   camiones: camiones guardados [{matricula, remolque, tiendas, parciales}] o null,
 *   tipoEnvio: 'prevision'|'definitivo'|null (si se abre en mitad de un envío),
 *   onGuardar: function(cargas, camiones, quitarSobrestock) con cargas = { 'NOMBRE TIENDA': palets }
 *     y quitarSobrestock = { 'NOMBRE TIENDA': palets de sobrestock que no se cargan }
 *     y camiones = [{matricula, remolque, tiendas: ['NOMBRE TIENDA', ...],
 *       parciales: {'NOMBRE TIENDA': palets}}] ([] = sin camiones),
 *   onCancelar: opcional,
 *   desdeLapiz: true si se ha entrado pulsando el lápiz de la vista de
 *     solo lectura: lápiz marcado, etiqueta "Modo edición" y sin Imprimir
 *     (Cancelar o el lápiz vuelven a la vista de solo lectura vía onCancelar)
 * }
 *
 * Camiones (opcional): matrícula (obligatoria) y remolque (opcional) de
 * cada camión. Con 2 o más camiones aparece la columna «Camión» para decir
 * en cuál va cada tienda, y todas las tiendas abiertas tienen que tener uno
 * para poder guardar. Con un solo camión, todas van en él.
 * «Dividir…» en ese desplegable reparte una tienda entre varios camiones:
 * debajo de la fila sale una casilla por camión y lo repartido tiene que
 * sumar lo que se carga para poder guardar.
 */
function mostrarModalAjustarCarga(datos) {
  const custom = prepararModalCarga_();
  const filasDatos = datos.filas;
  const cambios = filasDatos.filter(function (f) { return f.cambio; });
  const revisar = cambios.length > 0;
  const enEnvio = !!datos.tipoEnvio;
  const etiquetaTipo = datos.tipoEnvio === 'definitivo' ? 'Definitivo' : 'Previsión';

  // Estado de los camiones: lista de {matricula, remolque} y, por fila, el
  // nº de camión (0, 1, ...), -1 si todavía no tiene o DIVIDIR si está
  // repartida entre varios (reparto[i] = palets en cada camión).
  const DIVIDIR = -2;
  const guardados = separarMatriculasExtra_(camionesValidos_(datos.camiones));
  const camiones = guardados.map(function (c) { return { matricula: c.matricula || '', remolque: c.remolque || '', observacion: c.observacion || '' }; });
  const reparto = filasDatos.map(function (f) { return f.cerrada ? null : repartoTienda_(guardados, f.nombre); });
  const asignacion = filasDatos.map(function (f, i) {
    if (f.cerrada) return -1;
    return reparto[i] ? DIVIDIR : indiceCamionTienda_(guardados, f.nombre);
  });

  // GRUPOS DE PALETS: las tiendas de un grupo vienen seguidas (igual que en
  // el conteo). Grupo de 2 o más tiendas: fila-cabecera encima con las
  // tiendas, el límite del grupo y cómo va lo que se carga. Grupo de una
  // sola tienda: lo mismo dentro de la fila de la tienda (así no se añaden
  // filas y caben todas sin desplazar). Se rehace en refrescar().
  const NAVES_COL_ = ['c60', 'pta', 'cart'];
  // TIENDAS REPETIDAS en esta agrupación: son los mismos palets. Lo que carga
  // una fila se descuenta de las otras (repetidas[k] = filas de la misma
  // tienda, la principal primero, con lo contado de verdad).
  const repetidas = [];
  filasDatos.forEach(function (f, i) {
    if (f.cerrada || !f.repetidaDe) return;
    const p = filasDatos.findIndex(function (x) { return !x.cerrada && x.nombre === f.repetidaDe; });
    if (p < 0) return;
    let r = repetidas.find(function (x) { return x.filas[0] === p; });
    if (!r) {
      const fp = filasDatos[p];
      repetidas.push(r = { filas: [p], contados: fp.contados, naves: Object.assign({ c60: 0, pta: 0, cart: 0 }, fp.naves), sob: Object.assign({ c60: 0, pta: 0, cart: 0 }, fp.navesSob), antes: null });
    }
    r.filas.push(i);
  });
  const grupos = [];
  const idxGrupo = {};
  const grupoDeFila = filasDatos.map(function (f, i) {
    if (!f.grupo || !f.grupo.id) return -1;
    let k = idxGrupo[f.grupo.id];
    if (k === undefined) {
      k = idxGrupo[f.grupo.id] = grupos.length;
      grupos.push({ id: f.grupo.id, texto: f.grupo.texto || '', limite: f.grupo.limite, soloTotal: !!f.grupo.total, filas: [] });
    }
    grupos[k].filas.push(i);
    return k;
  });
  function navesFila_(f) {
    const n = f.naves || { c60: 0, pta: Number(f.contados) || 0, cart: 0 };
    return { c60: Number(n.c60) || 0, pta: Number(n.pta) || 0, cart: Number(n.cart) || 0 };
  }
  const ICONO_GRUPO_ = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1" y="3" width="15" height="13"/><path d="M16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>';
  function grupoDeUna_(g) { return grupos[g].filas.length === 1; }
  function htmlCabGrupo_(g) {
    const gr = grupos[g];
    const nombres = gr.filas.map(function (i) { return quitarCodigoTienda(filasDatos[i].nombre); }).join(' + ');
    return '<tr class="fila-grupo-cab" data-g="' + g + '"><td colspan="9"><div class="carga-grupo-cab">' + ICONO_GRUPO_ +
      '<span class="carga-grupo-nombre">' + escapeHtml(gr.texto || 'Grupo de palets') + '</span>' +
      '<span class="carga-grupo-tiendas">' + escapeHtml(nombres) + '</span>' +
      '<span class="carga-grupo-estado" data-ge="' + g + '"></span>' +
    '</div></td></tr>';
  }

  const filas = filasDatos.map(function (f, i) {
    const g = grupoDeFila[i];
    const primera = g >= 0 && (i === 0 || grupoDeFila[i - 1] !== g);
    const ultima = g >= 0 && (i + 1 >= filasDatos.length || grupoDeFila[i + 1] !== g);
    const deUna = g >= 0 && grupoDeUna_(g);
    const cab = primera && !deUna ? htmlCabGrupo_(g) : '';
    const claseGrupo = g >= 0 ? ' en-grupo' + (ultima ? ' grupo-ultima' : '') + (deUna ? ' grupo-una' : '') : '';
    // Grupo de una sola tienda: nombre y estado del grupo en su misma fila.
    const enLinea = deUna ? '<span class="carga-grupo-linea" data-gl="' + g + '">' + ICONO_GRUPO_ +
      '<span class="carga-grupo-nombre">' + escapeHtml(grupos[g].texto || 'Grupo') + '</span><span class="carga-grupo-estado" data-ge="' + g + '"></span></span>' : '';
    if (f.cerrada) return cab + '<tr class="cerrada' + claseGrupo + '" data-g-fila="' + g + '"><td class="tienda">' + escapeHtml(quitarCodigoTienda(f.nombre)) + '</td><td class="num" colspan="8">CERRADA</td></tr>';
    const hayLimite = !isNaN(f.limite) && f.limite > 0;
    const nv = navesFila_(f);
    const sob = f.navesSob || {};
    return cab + '<tr class="' + (f.cambio ? 'revisar' : '') + claseGrupo + '" data-fila="' + i + '" data-g-fila="' + g + '">' +
      '<td class="tienda"><div class="tienda-con-grupo"><span>' + escapeHtml(quitarCodigoTienda(quitarMarcaRepetida(f.nombre))) + (f.cambio ? etiquetaCambioConteo_(f.cambio) : '') +
        iconoTiendaRepetidaHtml(f.nombre) + etiquetaVinculadaHtml_(f.vinculada) +
        (f.sobrestock > 0 ? '<button type="button" class="modal-quitar-tipo" data-tq="' + i + '" hidden></button>' : '') +
        '<span class="modal-otra-sub" data-oas="' + i + '" hidden></span></span>' + enLinea + '</div></td>' +
      NAVES_COL_.map(function (c) {
        return '<td class="num col-nave col-' + c + (nv[c] ? '' : ' vacia') + '"><span class="carga-nave-num" data-nv="' + i + '-' + c + '">' + nv[c] +
          (sob[c] > 0 ? '<small class="carga-nave-sob" title="De ellos, ' + sob[c] + ' de sobrestock">S' + sob[c] + '</small>' : '') + '</span></td>';
      }).join('') +
      '<td class="num contados' + (hayLimite && f.contados + f.otros > f.limite ? ' pasado' : '') + '">' + f.contados +
        (f.otros ? ' <span class="modal-palets-otros">+' + f.otros + ' vie/dom</span>' : '') + '</td>' +
      '<td class="num limite">' + (hayLimite ? f.limite : '—') + '</td>' +
      '<td class="num"><div class="modal-palets-ctrl">' +
        '<button type="button" data-i="' + i + '" data-d="-1" aria-label="Restar">−</button>' +
        '<input type="number" min="0" step="1" inputmode="numeric" id="carga-tienda-' + i + '" data-i="' + i + '" value="' + f.cargar + '">' +
        '<button type="button" data-i="' + i + '" data-d="1" aria-label="Sumar">+</button>' +
      '</div></td>' +
      '<td class="num nave" data-q="' + i + '"></td>' +
      '<td class="num col-camion"><select class="sel-camion" data-c="' + i + '" aria-label="Camión de ' + escapeHtml(quitarCodigoTienda(f.nombre)) + '"></select></td>' +
    '</tr>';
  }).join('');

  const quien = datos.carga && datos.carga.por
    ? (datos.carga.origen === 'prevision' ? 'se envió la previsión' : datos.carga.por + ' ajustó la carga') + (datos.carga.hora ? ' (' + datos.carga.hora + ' h)' : '')
    : 'se fijó la carga';

  custom.innerHTML =
    cabeceraModalCarga_(revisar ? 'Verificar carga del camión' : 'Ajustar carga del camión',
      datos.titulo + ' · ' + (enEnvio ? etiquetaTipo + ' · ' : '') + datos.fechaTexto, revisar ? 'rojo' : '',
      datos.desdeLapiz ? '<div class="modal-modo-edicion en-cabecera">' + ICONO_LAPIZ_12_ + 'Modo edición</div>' : '') +
    columnasCarga_(
    estadoCargaHtml_(datos.carga) +
    '<div class="modal-carga-stats"></div>' +
    '<div class="modal-carga-naves-vivo"></div>' +
    (revisar
      ? '<div class="modal-envio-aviso modal-envio-alerta"><div class="modal-envio-aviso-titulo">' + ICONO_AVISO_16_ +
          '<span>El conteo ha cambiado en ' + cambios.length + (cambios.length === 1 ? ' tienda' : ' tiendas') + ' desde que ' + escapeHtml(quien) +
          '. La carga no se ha tocado: revísala y pulsa «' + (enEnvio ? 'Verificar y continuar' : 'Verificar carga') + '».</span></div></div>'
      : '') +
    '<div class="modal-carga-pasadas"></div>' +
    '<div class="modal-camiones">' +
      '<div class="modal-camiones-cab"><span class="modal-camiones-titulo">' + ICONO_CAMION_16_ + 'Camiones</span>' +
        '<span class="modal-camiones-ayuda">Matrícula y remolque (opcional) · máx. ' + MAX_PALETS_CAMION + ' palets por camión</span></div>' +
      '<div class="modal-camiones-lista"></div>' +
      '<div class="modal-camiones-aviso"></div>' +
      '<button type="button" class="modal-camiones-add">+ Añadir camión</button>' +
    '</div>' +
    '<p class="modal-palets-intro">Palets que van en el camión por tienda: es lo que saldrá en el email a la agencia. ' +
      (enEnvio ? 'Al confirmar se guarda y sigues con el envío.' : 'Se guarda sin enviar nada.') + '</p>',
    '<div class="modal-tabla-scroll"><table class="modal-palets-tabla modal-carga-ajuste"><thead>' +
      '<tr class="th-grupo"><th rowspan="2">Tienda</th><th class="num th-contados" colspan="4">Contados</th><th class="num" rowspan="2">Límite</th><th class="num" rowspan="2">A cargar</th><th class="num" rowspan="2" title="Palets de la tienda que no van en este camión">No cargar</th><th class="num col-camion" rowspan="2">Camión</th></tr>' +
      '<tr class="th-naves"><th class="num col-nave col-c60">60</th><th class="num col-nave col-pta">PTA</th><th class="num col-nave col-cart">CART.</th><th class="num th-total">Total</th></tr>' +
    '</thead>' +
    '<tbody>' + filas + '</tbody>' +
    '<tfoot><tr class="fila-totales"><td class="tienda">TOTAL</td>' +
      NAVES_COL_.map(function (c) { return '<td class="num col-nave col-' + c + '" data-tt="' + c + '"></td>'; }).join('') +
      '<td class="num" data-tt="contados"></td><td class="num"></td><td class="num" data-tt="cargar"></td><td class="num" data-tt="nave"></td><td class="num col-camion"></td></tr></tfoot>' +
    '</table></div>');

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button type="button" class="modal-enlace izq" id="modal-restablecer-btn">Restablecer a lo contado</button>' +
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    (datos.desdeLapiz ? '' : '<button class="modal-secundario" id="modal-imprimir-btn">Imprimir</button>') +
    '<button class="modal-confirm" id="modal-confirm-btn">' +
      (revisar ? (enEnvio ? 'Verificar y continuar' : 'Verificar carga') : (enEnvio ? 'Guardar y continuar' : 'Guardar carga')) +
    '</button>';
  document.getElementById('modal-overlay').style.display = 'flex';

  const inputs = Array.prototype.slice.call(custom.querySelectorAll('.modal-palets-ctrl input'));
  const selects = Array.prototype.slice.call(custom.querySelectorAll('select.sel-camion'));
  const tabla = custom.querySelector('table.modal-carga-ajuste');
  const listaCamiones = custom.querySelector('.modal-camiones-lista');
  const avisoCamiones = custom.querySelector('.modal-camiones-aviso');
  const btnOk = document.getElementById('modal-confirm-btn');
  const btnImprimir = document.getElementById('modal-imprimir-btn');
  function valor(inp) {
    const v = parseInt(inp.value, 10);
    return isNaN(v) || v < 0 ? 0 : v;
  }
  // SOBRESTOCK: al quitar palets de una tienda que tiene sobrestock se
  // pregunta si se quitan palets normales o de sobrestock. tipoQuitar[i] =
  // 'sob' | 'normal' | null (aún no se ha elegido / no se quita nada).
  const tipoQuitar = filasDatos.map(function (f) {
    if (f.cerrada || !(f.sobrestock > 0) || !(f.cargar < f.contados)) return null;
    return f.quitarSobrestock > 0 ? 'sob' : 'normal';
  });
  // Palets de sobrestock que de verdad no se cargan en la fila i. Si se
  // quitan más de los que hay del tipo elegido, el resto sale del otro.
  function sobrestockQuitado(i, v) {
    const f = filasDatos[i];
    const quitar = Math.max(0, f.contados - v);
    if (!quitar || !(f.sobrestock > 0)) return 0;
    const normales = Math.max(0, f.contados - f.sobrestock);
    if (tipoQuitar[i] === 'sob') return Math.min(f.sobrestock, quitar);
    return Math.min(f.sobrestock, Math.max(0, quitar - normales));
  }
  // Qué se quita de cada nave cuando en la fila i se cargan v palets:
  // primero el sobrestock que toque (si se eligió quitar sobrestock) y luego
  // los normales, siempre PTA → CART. → 60.
  function quitadosPorNave_(i, v) {
    const f = filasDatos[i];
    const res = { c60: 0, pta: 0, cart: 0 };
    let quitar = Math.max(0, f.contados - v);
    if (!quitar) return res;
    const nv = navesFila_(f);
    const sob = f.navesSob || { c60: 0, pta: 0, cart: 0 };
    const orden = ['pta', 'cart', 'c60'];
    let deSob = Math.min(quitar, sobrestockQuitado(i, v));
    orden.forEach(function (c) { const t = Math.min(deSob, Number(sob[c]) || 0); res[c] += t; deSob -= t; quitar -= t; });
    orden.forEach(function (c) { const t = Math.min(quitar, Math.max(0, nv[c] - (Number(sob[c]) || 0) - res[c])); res[c] += t; quitar -= t; });
    orden.forEach(function (c) { const t = Math.min(quitar, nv[c] - res[c]); res[c] += t; quitar -= t; });
    return res;
  }
  // PALETS POR OTRA AGRUPACIÓN: de los palets que no se cargan en una
  // tienda, algunos pueden salir ese día por otra agrupación (otro camión).
  // otra[i] = { destino: 'NOMBRE AGRUPACIÓN', naves: {c60, pta, cart} } o null.
  // No cambia lo que se carga aquí: solo dice quién se lleva lo que sobra.
  // datos.agrupacionesDestino = nombres de las agrupaciones del día a las
  // que se puede mandar ([] = la opción no sale).
  const NAVES_OTRA_ = [{ campo: 'c60', etiqueta: '60' }, { campo: 'pta', etiqueta: 'PTA' }, { campo: 'cart', etiqueta: 'CART.' }];
  const ORDEN_QUITAR_OTRA_ = ['pta', 'cart', 'c60']; // mismo orden que al quitar palets
  const destinosOtra = Array.isArray(datos.agrupacionesDestino) ? datos.agrupacionesDestino.slice() : [];
  const tituloOrigen = datos.titulo || '';
  // Primero las rutas de la misma agrupación (p. ej. la misma agencia en otra nave).
  destinosOtra.sort(function (a, b) {
    const pa = parsearNombreAgrupacion(a).titulo === tituloOrigen ? 0 : 1;
    const pb = parsearNombreAgrupacion(b).titulo === tituloOrigen ? 0 : 1;
    return pa - pb;
  });
  function navesTienda_(i) {
    const n = filasDatos[i].naves;
    if (n) return { c60: Number(n.c60) || 0, pta: Number(n.pta) || 0, cart: Number(n.cart) || 0 };
    return { c60: 0, pta: Number(filasDatos[i].contados) || 0, cart: 0 };
  }
  function sumaNaves_(n) { return (n.c60 || 0) + (n.pta || 0) + (n.cart || 0); }
  // Reparto por defecto de "cuantos" palets en el orden de quitar (PTA → CART. → 60).
  function repartoPorDefecto_(i, cuantos) {
    const disp = navesTienda_(i);
    const res = { c60: 0, pta: 0, cart: 0 };
    let resto = cuantos;
    ORDEN_QUITAR_OTRA_.forEach(function (c) { const t = Math.min(resto, disp[c]); res[c] = t; resto -= t; });
    if (resto > 0) res.pta += resto; // sin desglose por nave: todo a PTA
    return res;
  }
  function etiquetaDestino_(nombre) {
    const secDia = ((ESTADO.datosDiaActual && ESTADO.datosDiaActual.secciones) || []).filter(function (s) { return s.nombre === nombre; })[0];
    const p = secDia ? partesSeccion_(secDia) : parsearNombreAgrupacion(nombre);
    return (p.titulo === tituloOrigen && p.ubicacion) ? p.ubicacion : p.titulo + (p.ubicacion ? ' (' + p.ubicacion + ')' : '');
  }
  function textoNaves_(n) {
    return NAVES_OTRA_.filter(function (x) { return n[x.campo] > 0; }).map(function (x) { return x.etiqueta + ': ' + n[x.campo]; }).join(' · ');
  }
  const otra = filasDatos.map(function (f) {
    if (f.cerrada || !destinosOtra.length) return null;
    const g = (datos.otrasGuardadas || []).find(function (x) { return x.tienda === f.nombre; });
    if (!g || destinosOtra.indexOf(g.destino) < 0) return null;
    const n = g.naves || {};
    const naves = { c60: Number(n.c60) || 0, pta: Number(n.pta) || 0, cart: Number(n.cart) || 0 };
    return sumaNaves_(naves) > 0 ? { destino: g.destino, naves: naves } : null;
  });
  function paletsOtra_(i) { return otra[i] ? sumaNaves_(otra[i].naves) : 0; }
  // Si ahora quedan menos palets sin cargar que los que iban a otra
  // agrupación, se mandan solo los que quedan (o ninguno).
  function encajarOtra_(i, quedan) {
    if (!otra[i]) return;
    const po = paletsOtra_(i);
    if (po <= quedan) return;
    if (quedan <= 0) { otra[i] = null; return; }
    const n = otra[i].naves;
    let sobra = po - quedan;
    ['c60', 'cart', 'pta'].forEach(function (c) { const t = Math.min(sobra, n[c]); n[c] -= t; sobra -= t; });
  }
  function abrirOtraAgrupacion_(i) {
    const f = filasDatos[i];
    const quedan = Math.max(0, f.contados - cargaFila(i));
    if (!quedan && !otra[i]) return;
    const disp = navesTienda_(i);
    const hayDesglose = !!f.naves && sumaNaves_(disp) > 0;
    const inicial = otra[i] ? Object.assign({}, otra[i].naves) : repartoPorDefecto_(i, quedan);
    // Sin agrupación marcada de primeras: hay que desplegar y elegirla
    // (al modificar una que ya estaba, sale la elegida).
    const destinoInicial = otra[i] ? otra[i].destino : '';
    const previo = document.getElementById('otra-agr-overlay');
    if (previo) previo.remove();
    const overlay = document.createElement('div');
    overlay.id = 'otra-agr-overlay';
    overlay.className = 'modal-overlay confirm-puntual-overlay';
    overlay.style.display = 'flex';
    const nombreTienda = escapeHtml(quitarCodigoTienda(f.nombre));
    overlay.innerHTML =
      '<div class="modal-box confirm-puntual-box otra-agr-box" role="alertdialog" aria-modal="true" aria-labelledby="otra-agr-titulo">' +
        '<div class="confirm-puntual-icono">' + ICONO_PALET_CAMION_20_ + '</div>' +
        '<h3 id="otra-agr-titulo">Sacar palets por otra agrupación</h3>' +
        '<div class="confirm-puntual-cuerpo">' +
          '<p><b>' + nombreTienda + '</b>: ' + f.contados + ' contados · <b>' + cargaFila(i) + '</b> van en este camión · <b>' + quedan + '</b> sin cargar.</p>' +
          '<div class="otra-agr-campo"><b>¿Por qué agrupación salen?</b><select id="otra-agr-destino">' +
            '<option value=""' + (destinoInicial ? '' : ' selected') + ' disabled>Elige la agrupación…</option>' +
            destinosOtra.map(function (d) { return '<option value="' + escapeHtml(d) + '"' + (d === destinoInicial ? ' selected' : '') + '>' + escapeHtml(d) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="otra-agr-campo"><b>' + (hayDesglose ? '¿Qué palets son? (de qué nave)' : '¿Cuántos palets?') + '</b><div class="otra-agr-naves">' +
            (hayDesglose ? NAVES_OTRA_ : [{ campo: 'pta', etiqueta: 'Palets' }]).map(function (x) {
              const max = hayDesglose ? disp[x.campo] : quedan;
              return '<label class="otra-agr-nave' + (max ? '' : ' off') + '"><small>' + x.etiqueta + (hayDesglose ? ' · contados ' + max : '') + '</small>' +
                '<input type="number" min="0" step="1" inputmode="numeric" data-oan="' + x.campo + '" max="' + max + '" value="' + (inicial[x.campo] || 0) + '"' + (max ? '' : ' disabled') + '></label>';
            }).join('') +
          '</div></div>' +
          '<div class="otra-agr-resumen"></div>' +
        '</div>' +
        '<div class="modal-actions">' +
          (otra[i] ? '<button type="button" class="modal-enlace izq" data-oa="quitar">No mandar nada</button>' : '') +
          '<button type="button" class="modal-cancel" data-oa="no">Cancelar</button>' +
          '<button type="button" class="modal-confirm" data-oa="si"></button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);
    const sel = overlay.querySelector('#otra-agr-destino');
    const ins = Array.prototype.slice.call(overlay.querySelectorAll('input[data-oan]'));
    const resumen = overlay.querySelector('.otra-agr-resumen');
    const btnSi = overlay.querySelector('[data-oa="si"]');
    function leer() {
      const n = { c60: 0, pta: 0, cart: 0 };
      ins.forEach(function (inp) {
        const v = parseInt(inp.value, 10);
        n[inp.getAttribute('data-oan')] = isNaN(v) || v < 0 ? 0 : v;
      });
      return n;
    }
    function pintar() {
      const n = leer();
      const total = sumaNaves_(n);
      let error = '';
      if (hayDesglose) {
        NAVES_OTRA_.forEach(function (x) { if (n[x.campo] > disp[x.campo] && !error) error = 'En ' + x.etiqueta + ' solo hay ' + disp[x.campo] + ' contados.'; });
      }
      if (!error && total > quedan) error = 'Solo quedan ' + quedan + ' sin cargar: no se pueden mandar ' + total + '.';
      const sinDestino = !sel.value;
      resumen.classList.toggle('mal', !!error);
      sel.classList.toggle('sin-elegir', sinDestino);
      if (error) resumen.textContent = error;
      else if (!total) resumen.textContent = 'Indica cuántos palets salen por la otra agrupación.';
      else if (sinDestino) resumen.textContent = 'Elige por qué agrupación salen los ' + total + (total === 1 ? ' palet.' : ' palets.');
      else {
        const destino = sel.value;
        const aqui = repartoPorDefecto_(i, 0);
        const navesAqui = navesTienda_(i);
        // Lo que se carga aquí, por nave: lo contado menos lo que no se carga (PTA → CART. → 60).
        const noCarga = repartoPorDefecto_(i, quedan);
        NAVES_OTRA_.forEach(function (x) { aqui[x.campo] = Math.max(0, navesAqui[x.campo] - noCarga[x.campo]); });
        resumen.innerHTML = 'Hoy <b>' + nombreTienda + '</b> saldrá por dos agrupaciones:<br>' +
          '· <b>' + cargaFila(i) + '</b> por ' + escapeHtml(datos.tituloCompleto || tituloOrigen) + (hayDesglose && textoNaves_(aqui) ? ' <span class="gris">(' + textoNaves_(aqui) + ')</span>' : '') + '<br>' +
          '· <b>' + total + '</b> por ' + escapeHtml(destino) + (hayDesglose ? ' <span class="gris">(' + textoNaves_(n) + ')</span>' : '') +
          (quedan - total > 0 ? '<br><span class="gris">Quedan ' + (quedan - total) + ' en nave.</span>' : '');
      }
      btnSi.disabled = !!error || !total || sinDestino;
      btnSi.textContent = 'Sacar ' + total + (total === 1 ? ' palet' : ' palets') + (sinDestino ? '' : ' por ' + etiquetaDestino_(sel.value));
    }
    ins.forEach(function (inp) { inp.oninput = pintar; });
    sel.onchange = pintar;
    pintar();
    function cerrar() { overlay.remove(); document.removeEventListener('keydown', teclas, true); }
    function teclas(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cerrar(); } }
    document.addEventListener('keydown', teclas, true);
    overlay.querySelector('[data-oa="no"]').onclick = cerrar;
    const btnQuitar = overlay.querySelector('[data-oa="quitar"]');
    if (btnQuitar) btnQuitar.onclick = function () { otra[i] = null; cerrar(); refrescar(); };
    btnSi.onclick = function () {
      if (btnSi.disabled || !sel.value) return;
      const n = leer();
      otra[i] = { destino: sel.value, naves: hayDesglose ? n : { c60: 0, pta: sumaNaves_(n), cart: 0 } };
      cerrar();
      refrescar();
    };
    setTimeout(function () { const p = ins.find(function (x) { return !x.disabled; }); if (p) { p.focus(); p.select(); } }, 30);
  }
  function cerrarMenuOtra_() {
    const m = document.getElementById('oa-menu');
    if (m) m.remove();
    document.removeEventListener('mousedown', fueraMenuOtra_, true);
    document.removeEventListener('keydown', teclaMenuOtra_, true);
  }
  function fueraMenuOtra_(e) { if (!e.target.closest('#oa-menu') && !e.target.closest('[data-oa-menu]')) cerrarMenuOtra_(); }
  function teclaMenuOtra_(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cerrarMenuOtra_(); } }
  // Menú «⋯» de la columna NO CARGAR.
  function abrirMenuOtra_(i, btn) {
    const yaAbierto = document.getElementById('oa-menu');
    const mismo = yaAbierto && yaAbierto.getAttribute('data-i') === String(i);
    cerrarMenuOtra_();
    if (mismo) return;
    const ico = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5 5.5 5.5 0 0 0 9.5 20H13"/></svg>';
    const icoNave = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/></svg>';
    const m = document.createElement('div');
    m.id = 'oa-menu';
    m.className = 'oa-menu';
    m.setAttribute('data-i', String(i));
    m.innerHTML = otra[i]
      ? '<button type="button" data-oa-op="cambiar">' + ico + 'Cambiar la agrupación…</button>' +
        '<button type="button" data-oa-op="nave">' + icoNave + 'Que se queden en nave</button>'
      : '<button type="button" data-oa-op="cambiar">' + ico + 'Sacar los no cargados por otra agrupación…</button>';
    document.body.appendChild(m);
    const r = btn.getBoundingClientRect();
    m.style.top = Math.min(r.bottom + 4, window.innerHeight - m.offsetHeight - 8) + 'px';
    m.style.left = Math.max(8, Math.min(r.right - m.offsetWidth, window.innerWidth - m.offsetWidth - 8)) + 'px';
    m.querySelectorAll('[data-oa-op]').forEach(function (op) {
      op.onclick = function () {
        const que = op.getAttribute('data-oa-op');
        cerrarMenuOtra_();
        if (que === 'nave') { otra[i] = null; refrescar(); }
        else abrirOtraAgrupacion_(i);
      };
    });
    document.addEventListener('mousedown', fueraMenuOtra_, true);
    document.addEventListener('keydown', teclaMenuOtra_, true);
  }
  tabla.addEventListener('click', function (e) {
    const mas = e.target.closest('[data-oa-menu]');
    if (mas) { e.preventDefault(); abrirMenuOtra_(Number(mas.getAttribute('data-oa-menu')), mas); return; }
    const b = e.target.closest('[data-oa-i]');
    if (!b) return;
    e.preventDefault();
    cerrarMenuOtra_();
    abrirOtraAgrupacion_(Number(b.getAttribute('data-oa-i')));
  });
  const scrollTabla = tabla.closest('.modal-tabla-scroll');
  if (scrollTabla) scrollTabla.addEventListener('scroll', cerrarMenuOtra_);

  function preguntarTipoQuitar(i, alElegir, alCancelar) {
    const f = filasDatos[i];
    const v = cargaFila(i);
    const quitar = f.contados - v;
    const previo = document.getElementById('pregunta-quitar-overlay');
    if (previo) previo.remove();
    const overlay = document.createElement('div');
    overlay.id = 'pregunta-quitar-overlay';
    overlay.className = 'modal-overlay confirm-puntual-overlay';
    overlay.style.display = 'flex';
    const opcion = function (valorOp, titulo, detalle, marcada) {
      return '<label class="pregunta-quitar-opcion' + (marcada ? ' marcada' : '') + '">' +
        '<input type="radio" name="tipo-quitar" value="' + valorOp + '"' + (marcada ? ' checked' : '') + '>' +
        '<span><b>' + titulo + '</b><small>' + detalle + '</small></span></label>';
    };
    const elegido = tipoQuitar[i] || 'normal';
    overlay.innerHTML =
      '<div class="modal-box confirm-puntual-box pregunta-quitar-box" role="alertdialog" aria-modal="true" aria-labelledby="pregunta-quitar-titulo">' +
        '<div class="confirm-puntual-icono">' + ICONO_PALET_CAMION_20_ + '</div>' +
        '<h3 id="pregunta-quitar-titulo">¿Qué palets quieres quitar?</h3>' +
        '<div class="confirm-puntual-cuerpo">' +
          '<p><b>' + escapeHtml(quitarCodigoTienda(f.nombre)) + '</b>: quitas <b>' + quitar + (quitar === 1 ? ' palet' : ' palets') + '</b> (de ' + f.contados + ' a ' + v + ').</p>' +
          opcion('normal', 'Palets normales', 'Se quitan en el orden de siempre: PTA → CART. → 60', elegido === 'normal') +
          opcion('sob', 'Palets de sobrestock', 'Tiene ' + f.sobrestock + ' de sobrestock' + (f.sobrestockTexto ? ': ' + escapeHtml(f.sobrestockTexto) : ''), elegido === 'sob') +
        '</div>' +
        '<div class="modal-actions">' +
          '<button type="button" class="modal-cancel" data-pq="no">Cancelar</button>' +
          '<button type="button" class="modal-confirm" data-pq="si">Quitar ' + quitar + (quitar === 1 ? ' palet' : ' palets') + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);
    overlay.querySelectorAll('input[name="tipo-quitar"]').forEach(function (r) {
      r.onchange = function () {
        overlay.querySelectorAll('.pregunta-quitar-opcion').forEach(function (l) { l.classList.toggle('marcada', l.querySelector('input').checked); });
      };
    });
    function cerrar() { overlay.remove(); document.removeEventListener('keydown', teclas, true); }
    function teclas(e) {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cerrar(); if (alCancelar) alCancelar(); }
    }
    document.addEventListener('keydown', teclas, true);
    overlay.querySelector('[data-pq="no"]').onclick = function () { cerrar(); if (alCancelar) alCancelar(); };
    overlay.querySelector('[data-pq="si"]').onclick = function () {
      const r = overlay.querySelector('input[name="tipo-quitar"]:checked');
      cerrar();
      alElegir(r ? r.value : 'normal');
    };
    setTimeout(function () { const b = overlay.querySelector('[data-pq="si"]'); if (b) b.focus(); }, 30);
  }
  // Tras cambiar lo que se carga de la fila i (antes valía "antes"):
  // si ahora se quitan palets de una tienda con sobrestock y aún no se ha
  // elegido de qué tipo, se pregunta. Si se cancela, se vuelve a lo de antes.
  function trasCambiarCarga(i, antes) {
    repartirRepetidas_();
    const f = filasDatos[i];
    const v = cargaFila(i);
    if (!(f.sobrestock > 0) || v >= f.contados) { tipoQuitar[i] = null; refrescar(); return; }
    if (tipoQuitar[i]) { refrescar(); return; }
    refrescar();
    preguntarTipoQuitar(i, function (tipo) { tipoQuitar[i] = tipo; refrescar(); }, function () {
      const inp = custom.querySelector('input[data-i="' + i + '"]');
      if (inp) inp.value = antes;
      if (antes >= f.contados) tipoQuitar[i] = null;
      refrescar();
    });
  }
  function normalizarMatricula(t) {
    return String(t || '').toUpperCase().replace(/[^A-Z0-9 -]/g, '').replace(/\s+/g, ' ').replace(/^\s+/, '').slice(0, 15);
  }
  // Nº de camión efectivo de una fila: con un solo camión, el 0; DIVIDIR
  // si está repartida.
  function camionDeFila(i) {
    if (filasDatos[i].cerrada || !camiones.length) return -1;
    if (camiones.length === 1) return 0;
    return asignacion[i];
  }
  function cargaFila(i) {
    const inp = custom.querySelector('input[data-i="' + i + '"]');
    return inp ? valor(inp) : 0;
  }

  // Tarjetas de los camiones (matrícula, remolque, quitar) y desplegables
  // de la columna «Camión». Se rehacen al añadir/quitar un camión.
  function pintarCamiones() {
    listaCamiones.innerHTML = camiones.map(function (c, k) {
      return '<div class="modal-camion" data-k="' + k + '">' +
        '<span class="modal-camion-num">' + (k + 1) + '</span>' +
        '<label class="modal-camion-campo"><span>Matrícula</span><input type="text" class="cam-matricula" data-k="' + k + '" maxlength="15" autocomplete="off" placeholder="Matrícula" value="' + escapeHtml(c.matricula) + '"></label>' +
        '<label class="modal-camion-campo"><span>Remolque</span><input type="text" class="cam-remolque" data-k="' + k + '" maxlength="15" autocomplete="off" placeholder="Remolque" value="' + escapeHtml(c.remolque) + '"></label>' +
        '<span class="modal-camion-total" data-t="' + k + '"></span>' +
        '<button type="button" class="modal-camion-quitar" data-k="' + k + '" aria-label="Quitar camión ' + (k + 1) + '" title="Quitar camión">×</button>' +
        htmlCampoObsCamion_(k, c.observacion) +
      '</div>';
    }).join('');
    listaCamiones.querySelectorAll('input.cam-matricula, input.cam-remolque').forEach(function (inp) {
      inp.oninput = function () {
        const pos = inp.selectionStart;
        const limpio = normalizarMatricula(inp.value);
        if (limpio !== inp.value) { inp.value = limpio; try { inp.setSelectionRange(pos, pos); } catch (e) { /* nada */ } }
        const k = Number(inp.getAttribute('data-k'));
        if (inp.classList.contains('cam-matricula')) { camiones[k].matricula = limpio; pintarOpciones(); }
        else camiones[k].remolque = limpio;
        refrescar();
      };
    });
    listaCamiones.querySelectorAll('input.cam-obs').forEach(function (inp) {
      inp.oninput = function () { camiones[Number(inp.getAttribute('data-k'))].observacion = inp.value; };
    });
    listaCamiones.querySelectorAll('.modal-camion-quitar').forEach(function (b) {
      b.onclick = function () { quitarCamion(Number(b.getAttribute('data-k'))); };
    });
    tabla.classList.toggle('con-camiones', camiones.length >= 2);
    pintarOpciones();
    pintarRepartos();
  }
  function pintarOpciones() {
    const opciones = '<option value="-1">—</option>' + camiones.map(function (c, k) {
      return '<option value="' + k + '">' + (k + 1) + (c.matricula ? ' · ' + escapeHtml(c.matricula) : '') + '</option>';
    }).join('') + '<option value="' + DIVIDIR + '">Dividir…</option>';
    selects.forEach(function (s) {
      const i = Number(s.getAttribute('data-c'));
      s.innerHTML = opciones;
      const a = asignacion[i];
      s.value = String(a === DIVIDIR || (a >= 0 && a < camiones.length) ? a : -1);
    });
    // Las etiquetas de las casillas del reparto llevan la matrícula.
    custom.querySelectorAll('.modal-reparto-campo > span[data-rl]').forEach(function (sp) {
      const k = Number(sp.getAttribute('data-rl'));
      if (camiones[k]) sp.textContent = 'Camión ' + (k + 1) + (camiones[k].matricula ? ' · ' + camiones[k].matricula : '');
    });
  }
  // Fila extra debajo de cada tienda dividida: una casilla de palets por camión.
  function pintarRepartos() {
    custom.querySelectorAll('tr.fila-reparto').forEach(function (tr) { tr.remove(); });
    filasDatos.forEach(function (f, i) {
      if (camionDeFila(i) !== DIVIDIR) return;
      const fila = custom.querySelector('tr[data-fila="' + i + '"]');
      if (!fila) return;
      const tr = document.createElement('tr');
      tr.className = 'fila-reparto';
      tr.setAttribute('data-r', i);
      tr.setAttribute('data-g-fila', grupoDeFila[i]);
      if (grupoDeFila[i] >= 0) tr.classList.add('en-grupo');
      tr.innerHTML = '<td colspan="9"><div class="modal-reparto">' +
        camiones.map(function (c, k) {
          return '<label class="modal-reparto-campo"><span data-rl="' + k + '">Camión ' + (k + 1) + (c.matricula ? ' · ' + escapeHtml(c.matricula) : '') + '</span>' +
            '<input type="number" min="0" step="1" inputmode="numeric" data-ri="' + i + '" data-rk="' + k + '" value="' + (reparto[i][k] || 0) + '"></label>';
        }).join('') +
        '<span class="modal-reparto-estado" data-re="' + i + '"></span></div></td>';
      fila.insertAdjacentElement('afterend', tr);
      tr.querySelectorAll('input').forEach(function (inp) {
        inp.oninput = function () {
          const v = parseInt(inp.value, 10);
          const k = Number(inp.getAttribute('data-rk'));
          reparto[i][k] = isNaN(v) || v < 0 ? 0 : v;
          // Con 2 camiones, el otro se queda con lo que falta.
          if (camiones.length === 2) {
            const otro = 1 - k;
            reparto[i][otro] = Math.max(0, cargaFila(i) - reparto[i][k]);
            const inpOtro = tr.querySelector('input[data-rk="' + otro + '"]');
            if (inpOtro) inpOtro.value = reparto[i][otro];
          }
          refrescar();
        };
      });
    });
  }
  function anadirCamion() {
    if (camiones.length >= 10) return;
    // Al pasar de 1 a 2 camiones, las tiendas se quedan en el camión 1.
    if (camiones.length === 1) filasDatos.forEach(function (f, i) { if (!f.cerrada) asignacion[i] = 0; });
    camiones.push({ matricula: '', remolque: '', observacion: '' });
    reparto.forEach(function (r) { if (r) r.push(0); });
    pintarCamiones();
    refrescar();
    const nuevo = listaCamiones.querySelector('input.cam-matricula[data-k="' + (camiones.length - 1) + '"]');
    if (nuevo) nuevo.focus();
  }
  function quitarCamion(k) {
    camiones.splice(k, 1);
    // Las tiendas de ese camión se quedan sin camión; las de los siguientes
    // bajan un número. En las divididas se quita la casilla de ese camión
    // (si ya no cuadra, sale en rojo). Con menos de 2 camiones no hay reparto.
    asignacion.forEach(function (a, i) {
      if (a === k) asignacion[i] = -1;
      else if (a > k) asignacion[i] = a - 1;
    });
    reparto.forEach(function (r, i) {
      if (!r) return;
      r.splice(k, 1);
      if (camiones.length < 2) { reparto[i] = null; asignacion[i] = 0; }
    });
    pintarCamiones();
    refrescar();
  }

  // Reparte los palets de las tiendas repetidas entre sus filas. Al cambiar
  // una, las anteriores solo bajan si no caben y la siguiente se queda con el
  // resto. Lo que no se carga en ninguna queda como «No cargar» en la primera.
  function repartirRepetidas_() {
    repetidas.forEach(function (r) {
      const ins = r.filas.map(function (i) { return custom.querySelector('input[data-i="' + i + '"]'); });
      if (ins.some(function (x) { return !x || x.value === ''; })) return;
      const v = ins.map(valor);
      const e = r.antes ? v.findIndex(function (n, j) { return n !== r.antes[j]; }) : -1;
      if (e >= 0) {
        let resto = Math.max(0, r.contados - v[e]);
        for (let j = 0; j < e; j++) { v[j] = Math.min(v[j], resto); resto -= v[j]; }
        for (let j = e + 1; j < v.length; j++) { v[j] = resto; resto = 0; }
        v.forEach(function (n, j) { if (valor(ins[j]) !== n) ins[j].value = n; });
      }
      r.antes = v;
      // Lo contado de cada fila pasa a ser su parte.
      let libre = r.contados;
      const queda = Object.assign({}, r.naves), quedaSob = Object.assign({}, r.sob);
      const parte = v.map(function (n) { const t = Math.min(n, libre); libre -= t; return t; });
      parte[0] += libre;
      for (let j = r.filas.length - 1; j >= 0; j--) {
        const f = filasDatos[r.filas[j]];
        f.contados = parte[j];
        if (j === 0) { f.naves = queda; f.navesSob = quedaSob; }
        else {
          const n = { c60: 0, pta: 0, cart: 0 }, sob = { c60: 0, pta: 0, cart: 0 };
          let falta = parte[j];
          ['pta', 'cart', 'c60'].forEach(function (c) { const t = Math.min(falta, Math.max(0, queda[c] - quedaSob[c])); n[c] += t; queda[c] -= t; falta -= t; });
          ['pta', 'cart', 'c60'].forEach(function (c) { const t = Math.min(falta, quedaSob[c]); n[c] += t; sob[c] += t; queda[c] -= t; quedaSob[c] -= t; falta -= t; });
          f.naves = n; f.navesSob = sob;
        }
        f.sobrestock = f.navesSob.c60 + f.navesSob.pta + f.navesSob.cart;
        const tr = custom.querySelector('tr[data-fila="' + r.filas[j] + '"]');
        const td = tr && tr.querySelector('td.contados');
        if (td) td.firstChild.nodeValue = String(f.contados);
        NAVES_COL_.forEach(function (c) {
          const el = custom.querySelector('[data-nv="' + r.filas[j] + '-' + c + '"]');
          if (!el) return;
          el.innerHTML = f.naves[c] + (f.navesSob[c] > 0 ? '<small class="carga-nave-sob" title="De ellos, ' + f.navesSob[c] + ' de sobrestock">S' + f.navesSob[c] + '</small>' : '');
          el.parentNode.classList.toggle('vacia', !f.naves[c]);
        });
      }
    });
  }

  function refrescar() {
    repartirRepetidas_();
    let totContados = 0, totCargar = 0, pasadas = 0, vacias = 0;
    const totCamion = camiones.map(function () { return { palets: 0, tiendas: 0 }; });
    let sinCamion = 0, descuadres = 0, totOtra = 0;
    inputs.forEach(function (inp) {
      const i = Number(inp.getAttribute('data-i'));
      const f = filasDatos[i];
      const q = custom.querySelector('[data-q="' + i + '"]');
      const v = valor(inp);
      const vacio = inp.value === '';
      const pasado = !isNaN(f.limite) && f.limite > 0 && v + f.otros > f.limite;
      totContados += f.contados; totCargar += v;
      if (pasado) pasadas++;
      if (vacio) vacias++;
      const cam = camionDeFila(i);
      if (cam >= 0) { totCamion[cam].palets += v; totCamion[cam].tiendas++; }
      if (cam === DIVIDIR) {
        reparto[i].forEach(function (n, k) {
          if (n > 0 && totCamion[k]) { totCamion[k].palets += n; totCamion[k].tiendas++; }
        });
        const suma = sumaReparto_(reparto[i]);
        const cuadra = suma === v;
        if (!cuadra) descuadres++;
        const est = custom.querySelector('[data-re="' + i + '"]');
        if (est) {
          est.textContent = cuadra ? 'Repartidos ' + suma + ' de ' + v : 'Repartidos ' + suma + ' de ' + v + (suma < v ? ' · faltan ' + (v - suma) : ' · sobran ' + (suma - v));
          est.classList.toggle('mal', !cuadra);
        }
        const trR = custom.querySelector('tr[data-r="' + i + '"]');
        if (trR) trR.classList.toggle('mal', !cuadra);
      }
      const falta = camiones.length >= 2 && cam === -1;
      if (falta) sinCamion++;
      const sel = custom.querySelector('select.sel-camion[data-c="' + i + '"]');
      if (sel) sel.classList.toggle('falta', falta);
      const tq = custom.querySelector('[data-tq="' + i + '"]');
      if (tq) {
        const qs = (!vacio && v < f.contados) ? sobrestockQuitado(i, v) : 0;
        const quitados = Math.max(0, f.contados - v);
        tq.hidden = !(quitados > 0 && tipoQuitar[i]);
        tq.textContent = qs > 0 ? 'Sin cargar: ' + qs + ' de sobrestock' + (quitados - qs > 0 ? ' + ' + (quitados - qs) + ' normales' : '') : 'Sin cargar: palets normales';
        tq.title = 'Pulsa para cambiar qué palets se quitan';
        tq.classList.toggle('es-sob', qs > 0);
      }
      inp.classList.toggle('pasado', pasado || vacio);
      q.classList.toggle('pasado', pasado || vacio);
      q.classList.toggle('cero', !vacio && !pasado && v === f.contados);
      let txt;
      if (vacio) txt = 'Falta';
      else if (pasado) txt = '+' + (v + f.otros - f.limite) + ' límite';
      else if (f.contados - v > 0) txt = String(f.contados - v);
      else if (v > f.contados) txt = '+' + (v - f.contados) + ' contado';
      else txt = '—';
      // Palets por otra agrupación: chip con el destino (se pulsa para
      // cambiarlo) o, si quedan palets sin cargar, el botón para mandarlos.
      const quedanFila = vacio ? 0 : Math.max(0, f.contados - v);
      encajarOtra_(i, quedanFila);
      const po = paletsOtra_(i);
      totOtra += po;
      const sub = custom.querySelector('[data-oas="' + i + '"]');
      // (La línea bajo el nombre ya no se usa: todo se ve en NO CARGAR.)
      if (sub) {
        sub.hidden = true;
        const restoSub = quedanFila - po;
        sub.textContent = po ? po + (po === 1 ? ' palet sale' : ' palets salen') + ' por ' + otra[i].destino +
          (restoSub > 0 ? ' · ' + restoSub + (restoSub === 1 ? ' se queda' : ' se quedan') + ' en nave' : '') : '';
      }
      // Columna NO CARGAR: el número de palets que no van en este camión y,
      // si se mandan por otra agrupación, el chip con el destino (se pulsa
      // para cambiarlo). Al lado, «⋯» con las opciones.
      let htmlNave = '<span class="oa-num">' + escapeHtml(txt) + '</span>';
      let tituloOtra = '';
      if (po) {
        const resto = quedanFila - po;
        htmlNave += '<button type="button" class="oa-chip" data-oa-i="' + i + '" title="Salen por ' + escapeHtml(otra[i].destino) + ' · pulsa para cambiarlo">↪ ' + po + ' → ' + escapeHtml(etiquetaDestino_(otra[i].destino)) + '</button>';
        // Si no se mandan todos, lo que sobra se ve al lado: «+ 1 en nave».
        if (resto > 0) htmlNave += '<span class="oa-resto" title="Siguen sobrando ' + resto + ' en nave">+ ' + resto + ' en nave</span>';
        tituloOtra = po + ' salen por ' + otra[i].destino + (resto > 0 ? ' · ' + resto + ' se quedan en nave' : '');
      }
      if (po || (quedanFila > 0 && destinosOtra.length && !pasado)) {
        htmlNave += '<button type="button" class="oa-mas" data-oa-menu="' + i + '" title="Opciones" aria-label="Opciones de los palets que no se cargan">' +
          '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>';
      }
      // Solo se repinta si cambia (así no desaparece el botón justo cuando
      // se pulsa al salir de una casilla).
      if (q.getAttribute('data-html') !== htmlNave) { q.innerHTML = htmlNave; q.setAttribute('data-html', htmlNave); }
      q.title = vacio ? 'Indica un número'
        : pasado ? (v + f.otros - f.limite) + ' palet(s) por encima del límite'
        : f.contados - v > 0 ? 'Quedan ' + (f.contados - v) + ' en nave'
        : v > f.contados ? (v - f.contados) + ' más de lo contado' : 'No queda nada en nave';
      if (tituloOtra) q.title = tituloOtra;
    });
    custom.querySelector('.modal-carga-stats').innerHTML = statsCargaHtml_(totContados, totCargar, Math.max(0, totContados - totCargar - totOtra), totOtra);

    // PALETS POR NAVE: en cada casilla 60/PTA/CART. lo contado y, si se
    // quita algo, el globo rojo «−N» (mismo orden de siempre: PTA → CART. → 60).
    const totNaves = { c60: 0, pta: 0, cart: 0 };
    const cargaNaves = { c60: 0, pta: 0, cart: 0 };
    const quitNaves = { c60: 0, pta: 0, cart: 0 };
    filasDatos.forEach(function (f, i) {
      if (f.cerrada) return;
      const inp = custom.querySelector('input[data-i="' + i + '"]');
      const v = inp && inp.value !== '' ? valor(inp) : f.contados;
      const q = quitadosPorNave_(i, v);
      const nv = navesFila_(f);
      NAVES_COL_.forEach(function (c) {
        totNaves[c] += nv[c];
        quitNaves[c] += q[c];
        cargaNaves[c] += Math.max(0, nv[c] - q[c]);
        const el = custom.querySelector('[data-nv="' + i + '-' + c + '"]');
        if (!el) return;
        let globo = el.querySelector('.carga-nave-quitado');
        if (q[c] > 0) {
          if (!globo) { globo = document.createElement('span'); globo.className = 'carga-nave-quitado'; el.appendChild(globo); }
          globo.textContent = '\u2212' + q[c];
          el.title = 'Contados ' + nv[c] + ' · se cargan ' + (nv[c] - q[c]);
        } else if (globo) { globo.remove(); el.title = ''; }
      });
    });
    custom.querySelector('.modal-carga-naves-vivo').innerHTML = navesCargaHtml_({ cargar: cargaNaves, quitados: quitNaves }, totCargar);
    NAVES_COL_.forEach(function (c) {
      const td = custom.querySelector('[data-tt="' + c + '"]');
      if (td) td.innerHTML = totNaves[c] + (quitNaves[c] ? '<span class="carga-tot-quitado">\u2212' + quitNaves[c] + '</span>' : '');
    });
    custom.querySelector('[data-tt="contados"]').textContent = totContados;
    custom.querySelector('[data-tt="cargar"]').textContent = totCargar;
    custom.querySelector('[data-tt="nave"]').textContent = Math.max(0, totContados - totCargar) || '—';

    // GRUPOS DE PALETS: lo que se carga de todas sus tiendas frente al límite del grupo.
    let gruposPasados = 0;
    const textosGrupos = [];
    grupos.forEach(function (g, k) {
      let suma = 0, contadosG = 0;
      g.filas.forEach(function (i) {
        if (filasDatos[i].cerrada) return;
        const inp = custom.querySelector('input[data-i="' + i + '"]');
        suma += inp ? valor(inp) : 0;
        contadosG += filasDatos[i].contados;
      });
      const lim = !g.soloTotal && g.limite > 0 ? g.limite : null;
      const estado = !lim ? '' : suma > lim ? 'alerta' : suma === lim ? 'justo' : 'ok';
      let html;
      if (!lim) html = '<span class="cg-chip">' + suma + (suma === 1 ? ' palet' : ' palets') + ' · sin límite</span>';
      else {
        html = '<span class="cg-limite">Límite del grupo <b>' + lim + '</b></span>' +
          '<span class="cg-chip">A cargar <b>' + suma + '</b> de ' + lim + '</span>' +
          (estado === 'alerta' ? '<span class="cg-aviso">Quita ' + (suma - lim) + (suma - lim === 1 ? ' palet' : ' palets') + '</span>'
            : estado === 'justo' ? '<span class="cg-aviso">Justo en el límite</span>'
            : '<span class="cg-aviso">Caben ' + (lim - suma) + ' más</span>');
        if (estado === 'alerta') {
          gruposPasados++;
          textosGrupos.push(escapeHtml(g.texto || 'Grupo') + ': ' + suma + ' de ' + lim + ' (quita ' + (suma - lim) + ')');
        }
      }
      // En la fila de una tienda sola, versión corta: «4/8 · caben 4».
      const corto = !lim ? '<span class="cg-num">' + suma + '</span>'
        : '<span class="cg-num">' + suma + '<small>/' + lim + '</small></span><span class="cg-aviso">' +
          (estado === 'alerta' ? 'quita ' + (suma - lim) : estado === 'justo' ? 'justo' : 'caben ' + (lim - suma)) + '</span>';
      custom.querySelectorAll('[data-ge="' + k + '"]').forEach(function (est) {
        const h = est.closest('.carga-grupo-linea') ? corto : html;
        if (est.getAttribute('data-html') !== h) { est.innerHTML = h; est.setAttribute('data-html', h); }
      });
      custom.querySelectorAll('tr.fila-grupo-cab[data-g="' + k + '"], [data-gl="' + k + '"]').forEach(function (el) {
        el.classList.toggle('alerta', estado === 'alerta');
        el.classList.toggle('justo', estado === 'justo');
      });
      custom.querySelectorAll('tr[data-g-fila="' + k + '"]').forEach(function (tr) { tr.classList.toggle('grupo-alerta', estado === 'alerta'); });
    });

    const lineasAviso = [];
    if (pasadas) lineasAviso.push(pasadas + (pasadas === 1 ? ' tienda sigue' : ' tiendas siguen') + ' por encima de su límite');
    if (gruposPasados) lineasAviso.push((gruposPasados === 1 ? '1 grupo de palets se pasa' : gruposPasados + ' grupos de palets se pasan') + ' de su límite:<br><b>' + textosGrupos.join('<br>') + '</b>');
    custom.querySelector('.modal-carga-pasadas').innerHTML = lineasAviso.length
      ? '<div class="modal-envio-aviso modal-envio-alerta"><div class="modal-envio-aviso-titulo">' + ICONO_AVISO_16_ +
          '<span>' + lineasAviso.join('<br>') + '</span></div></div>'
      : '';
    // Totales de cada camión y avisos (falta matrícula / tiendas sin camión).
    let sinMatricula = 0;
    const excedidos = [];
    camiones.forEach(function (c, k) {
      const t = listaCamiones.querySelector('[data-t="' + k + '"]');
      const exceso = totCamion[k].palets - MAX_PALETS_CAMION;
      if (exceso > 0) excedidos.push({ k: k, exceso: exceso });
      if (t) {
        t.textContent = totCamion[k].tiendas + (totCamion[k].tiendas === 1 ? ' tienda' : ' tiendas') + ' · ' + totCamion[k].palets + ' palets' +
          (exceso > 0 ? ' · ' + exceso + ' de más' : '');
        t.classList.toggle('pasado', exceso > 0);
      }
      const tarjeta = listaCamiones.querySelector('.modal-camion[data-k="' + k + '"]');
      if (tarjeta) tarjeta.classList.toggle('pasado', exceso > 0);
      const inp = listaCamiones.querySelector('input.cam-matricula[data-k="' + k + '"]');
      const falta = !c.matricula.trim();
      if (falta) sinMatricula++;
      if (inp) inp.classList.toggle('falta', falta);
    });
    const avisos = [];
    if (sinMatricula) avisos.push(sinMatricula === 1 ? 'Falta la matrícula de un camión' : 'Falta la matrícula de ' + sinMatricula + ' camiones');
    if (sinCamion) avisos.push(sinCamion === 1 ? '1 tienda sin camión' : sinCamion + ' tiendas sin camión');
    if (descuadres) avisos.push(descuadres === 1 ? '1 tienda dividida no cuadra' : descuadres + ' tiendas divididas no cuadran');
    // Máximo 33 palets por camión. Si no caben, se dice cuántos camiones hacen falta.
    if (excedidos.length) {
      const necesarios = Math.ceil(totCargar / MAX_PALETS_CAMION);
      if (camiones.length < necesarios) {
        avisos.push(totCargar + ' palets no caben en ' + camiones.length + (camiones.length === 1 ? ' camión' : ' camiones') +
          ' (máx. ' + MAX_PALETS_CAMION + ' por camión): hacen falta ' + necesarios + '. Añade ' + (necesarios - camiones.length === 1 ? 'otro camión' : (necesarios - camiones.length) + ' camiones más'));
      } else {
        avisos.push(excedidos.map(function (e) { return 'El camión ' + (e.k + 1) + ' lleva ' + e.exceso + ' de más'; }).join(' · ') +
          ' (máx. ' + MAX_PALETS_CAMION + ' por camión): pasa tiendas a otro camión');
      }
    }
    avisoCamiones.innerHTML = avisos.map(function (t) { return '<div>' + escapeHtml(t) + '</div>'; }).join('');
    avisoCamiones.style.display = avisos.length ? '' : 'none';
    custom.querySelector('.modal-camiones-add').style.display = camiones.length >= 10 ? 'none' : '';
    btnOk.disabled = vacias > 0 || sinMatricula > 0 || sinCamion > 0 || descuadres > 0 || excedidos.length > 0;
    if (btnImprimir) btnImprimir.disabled = vacias > 0;
  }

  custom.querySelectorAll('.modal-palets-ctrl button').forEach(function (b) {
    b.onclick = function () {
      const inp = custom.querySelector('input[data-i="' + b.getAttribute('data-i') + '"]');
      const antes = valor(inp);
      inp.value = Math.max(0, antes + Number(b.getAttribute('data-d')));
      trasCambiarCarga(Number(b.getAttribute('data-i')), antes);
    };
  });
  inputs.forEach(function (inp) {
    let antes = valor(inp);
    inp.onfocus = function () { antes = valor(inp); };
    inp.oninput = refrescar;
    inp.onchange = function () { if (inp.value !== '') trasCambiarCarga(Number(inp.getAttribute('data-i')), antes); antes = valor(inp); };
  });
  custom.querySelectorAll('.modal-quitar-tipo').forEach(function (b) {
    b.onclick = function () {
      const i = Number(b.getAttribute('data-tq'));
      preguntarTipoQuitar(i, function (tipo) { tipoQuitar[i] = tipo; refrescar(); });
    };
  });
  selects.forEach(function (s) {
    s.onchange = function () {
      const i = Number(s.getAttribute('data-c'));
      const nuevo = Number(s.value);
      if (nuevo === DIVIDIR && asignacion[i] !== DIVIDIR) {
        // Al dividir, de entrada todo va en el camión que tenía (o el 1):
        // solo hay que pasar al otro los palets que van allí.
        const r = camiones.map(function () { return 0; });
        r[asignacion[i] >= 0 && asignacion[i] < camiones.length ? asignacion[i] : 0] = cargaFila(i);
        reparto[i] = r;
      } else if (nuevo !== DIVIDIR) {
        reparto[i] = null;
      }
      asignacion[i] = nuevo;
      pintarRepartos();
      refrescar();
      if (nuevo === DIVIDIR) {
        const otra = custom.querySelector('input[data-ri="' + i + '"][data-rk="' + (reparto[i].indexOf(cargaFila(i)) === 0 ? 1 : 0) + '"]');
        if (otra) { otra.focus(); otra.select(); }
      }
    };
  });
  custom.querySelector('.modal-camiones-add').onclick = anadirCamion;
  pintarCamiones();
  refrescar();
  // Si las tiendas no caben sin desplazar, filas más apretadas.
  function encajarTabla_() {
    const sc = tabla.closest('.modal-tabla-scroll');
    if (!sc || !document.body.contains(tabla)) { window.removeEventListener('resize', encajarTabla_); return; }
    tabla.classList.remove('apretada', 'muy-apretada');
    if (sc.scrollHeight > sc.clientHeight + 1) tabla.classList.add('apretada');
    if (sc.scrollHeight > sc.clientHeight + 1) tabla.classList.add('muy-apretada');
  }
  encajarTabla_();
  window.addEventListener('resize', encajarTabla_);

  document.getElementById('modal-restablecer-btn').onclick = function () {
    inputs.forEach(function (inp) { inp.value = filasDatos[inp.getAttribute('data-i')].contados; });
    // Repetidas: todo vuelve a la primera fila.
    repetidas.forEach(function (r) {
      r.antes = null;
      r.filas.forEach(function (i, j) { custom.querySelector('input[data-i="' + i + '"]').value = j ? 0 : r.contados; });
    });
    tipoQuitar.forEach(function (t, i) { tipoQuitar[i] = null; });
    otra.forEach(function (o, i) { otra[i] = null; });
    refrescar();
  };
  function cancelar() {
    cerrarModal();
    if (datos.onCancelar) datos.onCancelar();
  }
  document.getElementById('modal-cancel-btn').onclick = cancelar;
  if (datos.desdeLapiz) ponerLapizModal_(true, cancelar);
  // Camiones tal y como se guardan: matrícula, remolque, las tiendas que
  // van enteras y los palets de las tiendas divididas.
  function camionesParaGuardar() {
    return camiones.map(function (c, k) {
      const parciales = {};
      filasDatos.forEach(function (f, i) {
        if (camionDeFila(i) === DIVIDIR && reparto[i][k] > 0) parciales[f.nombre] = reparto[i][k];
      });
      return {
        matricula: c.matricula.trim(),
        remolque: c.remolque.trim(),
        observacion: limpiarObsCamion_(c.observacion),
        tiendas: filasDatos.filter(function (f, i) { return camionDeFila(i) === k; }).map(function (f) { return f.nombre; }),
        parciales: parciales
      };
    });
  }
  // Imprime la lista de carga con lo que hay ahora en pantalla (aunque no se
  // haya guardado todavía), igual que la que imprimen los operadores.
  if (btnImprimir) btnImprimir.onclick = function () {
    const lista = filasDatos.map(function (f, i) {
      const nombre = quitarCodigoTienda(f.nombre);
      if (f.cerrada) return { tienda: nombre, cerrada: true };
      const inp = custom.querySelector('input[data-i="' + i + '"]');
      const cam = camionDeFila(i);
      return { tienda: nombre, contados: f.contados, cargar: inp ? valor(inp) : f.cargar, cerrada: false,
        camion: cam, reparto: cam === DIVIDIR ? reparto[i].slice() : null };
    });
    const tabla = tablaCargaFija_(lista, null, false, camiones.filter(function (c) { return c.matricula.trim(); }).length === camiones.length ? camiones : null);
    imprimirListaCarga_(datos.titulo, datos.fechaTexto, enEnvio ? etiquetaTipo : 'Carga ajustada',
      tabla.filas, tabla.totCargar, tabla.totSobra, tabla.camiones);
  };
  btnOk.onclick = function () {
    const cargas = {};
    let falta = null;
    inputs.forEach(function (inp) {
      if (inp.value === '' && !falta) falta = inp;
      cargas[filasDatos[inp.getAttribute('data-i')].nombre] = valor(inp);
    });
    if (falta) { falta.focus(); return; }
    const sinMatricula = listaCamiones.querySelector('input.cam-matricula.falta');
    if (sinMatricula) { sinMatricula.focus(); return; }
    const sinCamion = custom.querySelector('select.sel-camion.falta');
    if (sinCamion) { sinCamion.focus(); return; }
    const descuadre = custom.querySelector('tr.fila-reparto.mal input');
    if (descuadre) { descuadre.focus(); return; }
    const quitarSob = {};
    inputs.forEach(function (inp) {
      const i = Number(inp.getAttribute('data-i'));
      const qs = sobrestockQuitado(i, valor(inp));
      if (qs > 0) quitarSob[filasDatos[i].nombre] = qs;
    });
    // Palets que salen por otra agrupación: [{ tienda, destino, naves }].
    const otras = [];
    filasDatos.forEach(function (f, i) {
      if (paletsOtra_(i) > 0) otras.push({ tienda: f.nombre, destino: otra[i].destino, naves: Object.assign({}, otra[i].naves) });
    });
    datos.onGuardar(cargas, camionesParaGuardar(), quitarSob, otras);
  };
}

/**
 * Modal "¿Es correcta esta carga?": sale al pulsar Enviar Previsión /
 * Enviar Definitivo cuando ya hay una carga guardada (ajustada a mano o
 * de la previsión) y no hay nada pendiente de verificar.
 *
 * datos: { titulo, fechaTexto, tipo, carga, lista: [{tienda, contados, cargar, cerrada}],
 *          onSi, onModificar (null si el usuario no tiene permiso) }
 * Si la carga tiene camiones (datos.carga.camiones), la tabla sale agrupada
 * por camión, igual que en el email.
 */
function mostrarModalCargaCorrecta(datos) {
  const custom = prepararModalCarga_();
  const etiqueta = datos.tipo === 'definitivo' ? 'Definitivo' : 'Previsión';
  const tabla = tablaCargaFija_(datos.lista, null, true, datos.carga && datos.carga.camiones);
  custom.innerHTML =
    cabeceraModalCarga_('¿Es correcta esta carga?', datos.titulo + ' · ' + etiqueta + ' · ' + datos.fechaTexto, 'ambar') +
    columnasCarga_(
    estadoCargaHtml_(datos.carga) +
    statsCargaHtml_(tabla.totContados, tabla.totCargar, tabla.totSobra) +
    fichasCamionesHtml_(tabla.camiones, tabla.paletsCamion) +
    '<div class="modal-envio-aviso modal-carga-info"><div class="modal-envio-aviso-titulo">' + ICONO_INFO_16_ +
      '<span>Esta es la carga que irá en el email de ' + etiqueta.toLowerCase() + '.</span></div></div>',
    tabla.html);

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel izq" id="modal-cancel-btn">Cancelar</button>' +
    (datos.onModificar ? '<button class="modal-secundario" id="modal-modificar-btn">Modificar carga</button>' : '') +
    '<button class="modal-confirm" id="modal-confirm-btn">Sí, es correcta</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  if (datos.onModificar) document.getElementById('modal-modificar-btn').onclick = datos.onModificar;
  document.getElementById('modal-confirm-btn').onclick = datos.onSi;
}

/**
 * Modal "No se puede enviar todavía": la carga está pendiente de verificar
 * y el usuario no tiene el permiso "Ajustar carga".
 *
 * datos: { titulo, fechaTexto, tipo, lista, revisar, camiones (opcional) }
 */
function mostrarModalCargaPendiente(datos) {
  const custom = prepararModalCarga_();
  const tabla = tablaCargaFija_(datos.lista, datos.revisar, false, datos.camiones);
  custom.innerHTML =
    cabeceraModalCarga_('No se puede enviar todavía', datos.titulo + ' · ' + (datos.tipo === 'definitivo' ? 'Definitivo' : 'Previsión') + ' · ' + datos.fechaTexto, 'rojo') +
    columnasCarga_(
    '<div class="modal-envio-aviso modal-envio-alerta"><div class="modal-envio-aviso-titulo">' + ICONO_AVISO_16_ +
      '<span>El conteo ha cambiado después de fijar la carga. Avisa a un responsable con permiso «Ajustar carga» para que la verifique.</span></div></div>' +
    statsCargaHtml_(tabla.totContados, tabla.totCargar, tabla.totSobra) +
    fichasCamionesHtml_(tabla.camiones, tabla.paletsCamion), tabla.html);
  document.getElementById('modal-actions').innerHTML = '<button class="modal-cancel" id="modal-cancel-btn">Cerrar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
}

/** Imprime la lista de carga en una hoja limpia (iframe oculto), sin tocar
 *  la hoja de impresión del día ni el resto de la pantalla.
 *  camiones (opcional): todo en una hoja, agrupado por camión con su
 *  matrícula, remolque y (con 2 o más) subtotal. Cada fila trae su nº de
 *  camión en f.camion, o su reparto en f.reparto (ver tablaCargaFija_). */
function imprimirListaCarga_(titulo, fechaTexto, tipoTexto, filas, totCargar, totSobra, camiones) {
  const celda = 'padding:6px 12px;border:1px solid #999;';
  camiones = camionesValidos_(camiones);
  function filaHtml(f, cargar, sobra, parte) {
    if (f.cerrada) return '<tr><td style="' + celda + '">' + escapeHtml(f.tienda) + '</td><td class="n" colspan="2" style="' + celda + 'font-weight:bold;">CERRADA</td></tr>';
    if (cargar === undefined) { cargar = f.cargar; sobra = f.sobra; }
    return '<tr><td style="' + celda + '">' + escapeHtml(f.tienda) +
        (f.otraAgr ? ' <span style="font-size:12px;color:#555;">(de ' + escapeHtml(f.otraAgr) + ')</span>' : '') +
        (parte ? ' <span style="font-size:13px;color:#555;">(' + parte.n + ' de ' + parte.de + ')</span>' : '') + '</td>' +
      '<td class="n" style="' + celda + 'font-weight:bold;">' + cargar + '</td><td class="n" style="' + celda + '">' + (sobra || '') + '</td></tr>';
  }
  const agr = agruparFilasPorCamion_(filas, camiones);
  const cuerpo = !agr
    ? filas.map(function (f) { return filaHtml(f); }).join('')
    : agr.grupos.map(function (g) {
        return '<tr><td colspan="3" style="' + celda + 'background:' + (g.idx < 0 ? '#f3d9a8' : '#d9d9d9') + ';font-size:14px;">' + tituloCamionHtml_(g.camion, g.idx, agr.n) + '</td></tr>' +
          g.items.map(function (it) { return filaHtml(it.f, it.cargar, it.sobra, it.parte); }).join('') +
          (agr.n >= 2 && g.idx >= 0
            ? '<tr><td style="' + celda + 'background:#f4f4f4;text-align:right;font-size:13px;">Subtotal camión ' + (g.idx + 1) + '</td><td class="n" style="' + celda + 'background:#f4f4f4;font-weight:bold;">' + g.cargar + '</td><td class="n" style="' + celda + 'background:#f4f4f4;">' + (g.sobra || '') + '</td></tr>'
            : '');
      }).join('') + agr.cerradas.map(function (f) { return filaHtml(f); }).join('');
  const html =
    '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Lista de carga</title>' +
    '<style>body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:#444;font-size:13px}' +
    'table{border-collapse:collapse;width:100%;font-size:15px}th{background:#eee;text-align:left}td.n,th.n{text-align:center;width:110px}' +
    'tr{page-break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>' +
    '<h1>Lista de carga · ' + escapeHtml(titulo) + '</h1>' +
    '<p>' + escapeHtml(fechaTexto) + ' · ' + tipoTexto + '</p>' +
    '<table><tr><th style="' + celda + '">TIENDA</th><th class="n" style="' + celda + '">TOTAL</th><th class="n" style="' + celda + '">SOBRANTE</th></tr>' +
    cuerpo +
    '<tr><td style="' + celda + 'font-weight:bold;background:#eee;">TOTAL PALETS' + (numCamiones_(camiones) >= 2 ? ' (' + numCamiones_(camiones) + ' camiones)' : '') + '</td><td class="n" style="' + celda + 'font-weight:bold;background:#eee;">' + totCargar + '</td><td class="n" style="' + celda + 'font-weight:bold;background:#eee;">' + totSobra + '</td></tr>' +
    '</table></body></html>';

  const viejo = document.getElementById('iframe-lista-carga');
  if (viejo) viejo.remove();
  const iframe = document.createElement('iframe');
  iframe.id = 'iframe-lista-carga';
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow.document;
  doc.open(); doc.write(html); doc.close();
  setTimeout(function () {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  }, 150);
}

const ICONO_COMPARTIR_16_ = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.4A8.4 8.4 0 1 1 21 11.5z"/></svg>';

/** Texto de la lista de carga para WhatsApp (*negrita* al estilo WhatsApp).
 *  Mismo contenido que la hoja impresa: tiendas, a cargar, sobrante,
 *  agrupado por camión si los hay. */
function textoListaCargaWhatsApp_(titulo, fechaTexto, tipoTexto, filas, totCargar, totSobra, camiones) {
  camiones = camionesValidos_(camiones);
  const lineas = ['*Lista de carga · ' + titulo + '*', fechaTexto + ' · ' + tipoTexto, ''];
  function linea(f, cargar, sobra, parte) {
    if (f.cerrada) return f.tienda + ': CERRADA';
    if (cargar === undefined) { cargar = f.cargar; sobra = f.sobra; }
    return f.tienda + (f.otraAgr ? ' (de ' + f.otraAgr + ')' : '') + (parte ? ' (' + parte.n + ' de ' + parte.de + ')' : '') + ': *' + cargar + '*' +
      (sobra ? ' (' + (sobra === 1 ? 'sobra 1' : 'sobran ' + sobra) + ')' : '');
  }
  const agr = agruparFilasPorCamion_(filas, camiones);
  if (!agr) {
    filas.forEach(function (f) { lineas.push(linea(f)); });
  } else {
    agr.grupos.forEach(function (g) {
      if (!g.items.length) return;
      lineas.push(g.idx < 0
        ? '*SIN CAMIÓN ASIGNADO*'
        : '*' + etiquetaCamion_(g.camion, g.idx, agr.n) + '* · ' + matriculasCamion_(g.camion).map(function (m) {
            return 'Matrícula ' + (m.matricula || '') + ' · Remolque ' + (m.remolque || '—');
          }).join(' | '));
      g.items.forEach(function (it) { lineas.push(linea(it.f, it.cargar, it.sobra, it.parte)); });
      if (agr.n >= 2 && g.idx >= 0) lineas.push('_Subtotal camión ' + (g.idx + 1) + ': ' + g.cargar + '_');
      lineas.push('');
    });
    agr.cerradas.forEach(function (f) { lineas.push(linea(f)); });
  }
  if (lineas[lineas.length - 1] !== '') lineas.push('');
  lineas.push('*Total palets: ' + totCargar + '*' + (numCamiones_(camiones) >= 2 ? ' (' + numCamiones_(camiones) + ' camiones)' : '') +
    ' · Sobrante: ' + totSobra);
  return lineas.join('\n');
}

/** Dibuja la lista de carga como imagen PNG (pequeña, para WhatsApp).
 *  Devuelve una Promise<Blob>. Mismo contenido que la hoja impresa. */
function imagenListaCarga_(titulo, fechaTexto, tipoTexto, filas, totCargar, totSobra, camiones) {
  camiones = camionesValidos_(camiones);
  // Filas a pintar: {k:'camion'|'fila'|'subtotal'|'cerrada', ...}
  const items = [];
  const agr = agruparFilasPorCamion_(filas, camiones);
  function fila(f, cargar, sobra, parte) {
    if (f.cerrada) { items.push({ k: 'cerrada', tienda: f.tienda }); return; }
    if (cargar === undefined) { cargar = f.cargar; sobra = f.sobra; }
    items.push({ k: 'fila', tienda: f.tienda + (parte ? ' (' + parte.n + ' de ' + parte.de + ')' : ''), cargar: cargar, sobra: sobra });
  }
  if (!agr) {
    filas.forEach(function (f) { fila(f); });
  } else {
    agr.grupos.forEach(function (g) {
      if (!g.items.length) return;
      items.push({ k: 'camion', sin: g.idx < 0, texto: g.idx < 0
        ? 'SIN CAMIÓN ASIGNADO'
        : etiquetaCamion_(g.camion, g.idx, agr.n) + ' · ' + matriculasCamion_(g.camion).map(function (m) {
            return (m.matricula || '') + ' · Remolque ' + (m.remolque || '—');
          }).join(' | ') });
      g.items.forEach(function (it) { fila(it.f, it.cargar, it.sobra, it.parte); });
      if (agr.n >= 2 && g.idx >= 0) items.push({ k: 'subtotal', texto: 'Subtotal camión ' + (g.idx + 1), cargar: g.cargar, sobra: g.sobra });
    });
    agr.cerradas.forEach(function (f) { fila(f); });
  }

  const ESC = 2;                 // nitidez (retina / zoom en el móvil)
  const W = 560, PAD = 20;
  const CAB = 74, TH = 34, FH = 36, PIE = 44;
  const xCargar = W - PAD - 70;   // centro de la columna A CARGAR (sin sobrante)
  const H = CAB + TH + items.length * FH + PIE;
  const canvas = document.createElement('canvas');
  canvas.width = W * ESC; canvas.height = H * ESC;
  const ctx = canvas.getContext('2d');
  ctx.scale(ESC, ESC);
  const FUENTE = 'Arial, Helvetica, sans-serif';
  function txt(s, x, y, tam, peso, color, alin) {
    ctx.font = (peso || 'normal') + ' ' + tam + 'px ' + FUENTE;
    ctx.fillStyle = color; ctx.textAlign = alin || 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  }
  function recortar(s, max, tam, peso) {
    ctx.font = (peso || 'normal') + ' ' + tam + 'px ' + FUENTE;
    if (ctx.measureText(s).width <= max) return s;
    while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1);
    return s + '…';
  }

  // Fondo y cabecera
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1c2b45'; ctx.fillRect(0, 0, W, CAB);
  txt(recortar('Lista de carga · ' + titulo, W - 2 * PAD, 20, 'bold'), PAD, 28, 20, 'bold', '#ffffff');
  txt(fechaTexto, PAD, 54, 13, 'normal', '#c9d2e3');
  // Etiqueta destacada: verde si es definitivo, amarilla en cualquier otro caso
  const esDefinitivo = tipoTexto === 'Definitivo';
  const etiqueta = esDefinitivo ? 'CARGA DEFINITIVA' : 'PREVISIÓN DE CARGA';
  ctx.font = 'normal 13px ' + FUENTE;
  const xEtq = PAD + ctx.measureText(fechaTexto).width + 12;
  ctx.font = 'bold 13px ' + FUENTE;
  const anchoEtq = ctx.measureText(etiqueta).width + 20;
  ctx.fillStyle = esDefinitivo ? '#22a447' : '#ffd400';
  ctx.fillRect(xEtq, 54 - 12, anchoEtq, 24);
  txt(etiqueta, xEtq + 10, 55, 13, 'bold', esDefinitivo ? '#ffffff' : '#1c2430');

  // Encabezado de la tabla
  let y = CAB;
  ctx.fillStyle = '#f4f5f7'; ctx.fillRect(0, y, W, TH);
  txt('TIENDA', PAD, y + TH / 2, 11, 'bold', '#5b6573');
  txt('A CARGAR', xCargar, y + TH / 2, 11, 'bold', '#5b6573', 'center');
  y += TH;

  items.forEach(function (it) {
    const cy = y + FH / 2;
    if (it.k === 'camion') {
      ctx.fillStyle = it.sin ? '#f8e6c4' : '#e4e8ef'; ctx.fillRect(0, y, W, FH);
      txt(recortar(it.texto, W - 2 * PAD, 13, 'bold'), PAD, cy, 13, 'bold', '#1c2430');
    } else if (it.k === 'subtotal') {
      ctx.fillStyle = '#f7f8fa'; ctx.fillRect(0, y, W, FH);
      txt(it.texto, xCargar - 60, cy, 12, 'normal', '#5b6573', 'right');
      txt(String(it.cargar), xCargar, cy, 14, 'bold', '#1c2430', 'center');
    } else if (it.k === 'cerrada') {
      txt(recortar(it.tienda, xCargar - 60 - PAD, 15, 'bold'), PAD, cy, 15, 'bold', '#9aa3ae');
      txt('CERRADA', xCargar, cy, 12, 'bold', '#9aa3ae', 'center');
    } else {
      txt(recortar(it.tienda, xCargar - 60 - PAD, 15, 'bold'), PAD, cy, 15, 'bold', '#1c2430');
      txt(String(it.cargar), xCargar, cy, 17, 'bold', '#1c2430', 'center');
    }
    ctx.fillStyle = '#e6e8ec'; ctx.fillRect(0, y + FH - 1, W, 1);
    y += FH;
  });

  // Total
  ctx.fillStyle = '#1c2430'; ctx.fillRect(0, y, W, 2);
  ctx.fillStyle = '#f4f5f7'; ctx.fillRect(0, y + 2, W, PIE - 2);
  const ty = y + PIE / 2 + 1;
  txt('Total palets' + (numCamiones_(camiones) >= 2 ? ' (' + numCamiones_(camiones) + ' camiones)' : ''), PAD, ty, 15, 'bold', '#1c2430');
  txt(String(totCargar), xCargar, ty, 18, 'bold', '#1c2430', 'center');

  return new Promise(function (resolve, reject) {
    canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error('No se pudo crear la imagen')); }, 'image/png');
  });
}

/** Comparte la lista de carga por WhatsApp con texto e imagen.
 *  WhatsApp no permite que una web mande directamente a un grupo concreto,
 *  así que el grupo se elige cada vez.
 *  - Móvil: menú de compartir del teléfono con la imagen y el texto
 *    (WhatsApp → elegir grupo). Si el móvil no deja compartir archivos,
 *    abre WhatsApp solo con el texto.
 *  - Ordenador: copia la imagen al portapapeles (sin abrir pestañas); el
 *    usuario la pega con Ctrl+V en el grupo, en su WhatsApp ya abierto. */
function compartirListaCargaWhatsApp_(titulo, fechaTexto, tipoTexto, filas, totCargar, totSobra, camiones) {
  const texto = textoListaCargaWhatsApp_(titulo, fechaTexto, tipoTexto, filas, totCargar, totSobra, camiones);
  const movil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  let imagen;
  try { imagen = imagenListaCarga_(titulo, fechaTexto, tipoTexto, filas, totCargar, totSobra, camiones); }
  catch (e) { imagen = Promise.reject(e); }
  imagen.catch(function () {}); // los fallos se tratan abajo; evita avisos de promesa sin capturar

  if (movil) {
    imagen.then(function (blob) {
      const nombre = 'Lista de carga ' + String(titulo).replace(/[\\/:*?"<>|]/g, '') + '.png';
      const archivo = new File([blob], nombre, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
        return navigator.share({ files: [archivo], text: texto }).catch(function (e) {
          if (e && e.name === 'AbortError') return; // el usuario cerró el menú
          window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
        });
      }
      window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
    }).catch(function () {
      window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
    });
    return;
  }

  // Ordenador: no se abre ninguna pestaña (el navegador no deja usar la de
  // WhatsApp Web que ya tiene abierta el usuario). Se copia la imagen y se
  // pega con Ctrl+V en el grupo, en su WhatsApp de siempre. El portapapeles
  // se pide ya, dentro del clic.
  // El "no se puede" solo se crea si de verdad hace falta: si se creaba de
  // antemano y luego sí se copiaba la imagen, se quedaba suelto sin que nadie
  // lo recogiera y saltaba el aviso rojo «Ha fallado algo en la app» aunque
  // la lista se hubiera copiado bien.
  let copiada = null;
  try {
    if (navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem !== 'undefined') {
      copiada = navigator.clipboard.write([new ClipboardItem({ 'image/png': imagen })]);
    }
  } catch (e) { copiada = null; /* se prueba con el texto */ }
  if (!copiada) copiada = Promise.reject(new Error('sin portapapeles de imágenes'));
  copiada.then(function () {
    mostrarToast('Lista copiada como imagen. Ve a WhatsApp, abre el grupo y pulsa Ctrl+V');
  }).catch(function () {
    // Navegador sin imágenes en el portapapeles: al menos el texto.
    try {
      navigator.clipboard.writeText(texto).then(function () {
        mostrarToast('Lista copiada como texto. Ve a WhatsApp, abre el grupo y pulsa Ctrl+V');
      }).catch(function () { mostrarToast('No se pudo copiar la lista', true); });
    } catch (e) { mostrarToast('No se pudo copiar la lista', true); }
  });
}

/* ---------------- FACTURACIÓN (email aparte a contabilidad) ---------------- */

/** Suma días a una fecha 'YYYY-MM-DD' (sin líos de zona horaria). */
function sumarDiasFechaFact_(f, n) {
  const p = String(f).split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return d.toISOString().slice(0, 10);
}
function fechaCortaFact_(f) { const p = String(f).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }

/**
 * Modal «Facturación»: palets de la CARGA AJUSTADA por tienda y, si se
 * quiere, repartidos en varias fechas de facturación (una columna por
 * fecha). Cada tienda tiene que sumar exactamente su carga ajustada; si
 * no, no deja enviar (el servidor lo vuelve a comprobar).
 * datos = { nombre, fechaTexto, fecha: 'YYYY-MM-DD', emails: [], lista: [{tienda, cargar}] }
 * onEnviar(fechas, lineas, callback): fechas = ['YYYY-MM-DD'...],
 *   lineas = { 'TIENDA': [palets por fecha] }; callback(ok, mensaje).
 */
function mostrarModalFacturacion(datos, onEnviar) {
  const tiendas = (datos.lista || []).map(function (t) { return { tienda: t.tienda, cargar: Number(t.cargar) || 0 }; });
  const totalCarga = tiendas.reduce(function (a, t) { return a + t.cargar; }, 0);
  const st = {
    fechas: [datos.fecha],
    // valores[tienda] = [palets por fecha]; al empezar, todo en la 1ª fecha.
    valores: {}
  };
  tiendas.forEach(function (t) { st.valores[t.tienda] = [t.cargar]; });

  const box = document.getElementById('modal-box');
  box.classList.remove('medio', 'usuario-form', 'peligro');
  box.classList.add('ancho', 'facturacion-modal');
  document.getElementById('modal-title').style.display = 'none';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';

  const SVG_DOC = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/><path d="M9 13h6M9 17h4"/></svg>';
  const SVG_X = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';

  function suma_(t) { return st.valores[t.tienda].reduce(function (a, n) { return a + (Number(n) || 0); }, 0); }
  function dividir_() { return st.fechas.length > 1; }

  function pintar_() {
    const div = dividir_();
    box.classList.toggle('facturacion-dividida', div);
    const cab = st.fechas.map(function (f, i) {
      return '<th class="col-fecha"><div class="cab-fecha"><input type="date" data-fecha-i="' + i + '" value="' + f + '">' +
        (div ? '<button type="button" class="quitar-fecha" data-quitar-i="' + i + '" title="Quitar esta fecha">' + SVG_X + '</button>' : '') + '</div></th>';
    }).join('');
    const filas = tiendas.map(function (t, ti) {
      return '<tr data-ti="' + ti + '"><td class="nom">' + escapeHtml(t.tienda) + '</td><td class="cont">' + t.cargar + '</td>' +
        st.fechas.map(function (f, i) {
          const v = st.valores[t.tienda][i];
          return div
            ? '<td><input type="number" min="0" step="1" inputmode="numeric" class="fact-celda" data-ti="' + ti + '" data-i="' + i + '" value="' + v + '"></td>'
            : '<td><span class="fact-fijo">' + v + '</span></td>';
        }).join('') +
        (div ? '<td class="tot"></td><td class="aviso"></td>' : '') + '</tr>';
    }).join('');

    custom.innerHTML =
      '<div class="modal-envio-cabecera">' +
        '<div class="modal-envio-cabecera-icono fact-icono">' + SVG_DOC + '</div>' +
        '<div class="modal-envio-cabecera-texto"><div class="nombre">' + escapeHtml(datos.nombre) + ' · Facturación</div>' +
        '<div class="fecha">Carga ajustada del ' + escapeHtml(datos.fechaTexto) + '</div></div>' +
      '</div>' +
      '<div class="fact-para"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>' +
        '<span>Se envía a <b>' + escapeHtml(datos.emails.join(', ')) + '</b>. No va a la agencia, no hace falta haber mandado previsión ni definitivo y <b>solo se puede enviar una vez</b>.</span></div>' +
      '<div class="fact-barra">' +
        '<label class="fact-switch-mini"><button type="button" class="fact-tog' + (div ? ' on' : '') + '" id="fact-tog" aria-pressed="' + div + '"></button><b>Dividir en fechas</b></label>' +
        (div ? '<button type="button" class="fact-anadir-col" id="fact-anadir">+ Añadir fecha</button>' : '') +
      '</div>' +
      '<div class="fact-tabla-wrap"><table class="fact-tabla">' +
        '<thead><tr><th class="nom">Tienda</th><th class="cont">Carga</th>' + cab + (div ? '<th class="tot">Total</th><th class="aviso"></th>' : '') + '</tr>' +
        (div ? '' : '<tr class="sub"><th></th><th></th><th>Palets a facturar</th></tr>') + '</thead>' +
        '<tbody>' + filas + '</tbody>' +
        '<tfoot><tr><td class="nom">TOTAL PALETS</td><td class="cont">' + totalCarga + '</td>' +
          st.fechas.map(function (f, i) { return '<td data-tot-i="' + i + '"></td>'; }).join('') + (div ? '<td class="tot" id="fact-tot"></td><td></td>' : '') + '</tr></tfoot>' +
      '</table></div>' +
      '<div class="fact-cuadre" id="fact-cuadre"></div>';

    document.getElementById('modal-actions').innerHTML =
      '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
      '<button class="modal-confirm fact-enviar" id="modal-confirm-btn">Enviar a contabilidad</button>';
    document.getElementById('modal-cancel-btn').onclick = cerrarModal;
    document.getElementById('modal-confirm-btn').onclick = enviar_;

    document.getElementById('fact-tog').onclick = function () {
      if (dividir_()) {
        // Volver a una sola fecha: todo junto en la primera.
        st.fechas = [st.fechas[0]];
        tiendas.forEach(function (t) { st.valores[t.tienda] = [t.cargar]; });
      } else {
        st.fechas = [st.fechas[0], sumarDiasFechaFact_(st.fechas[0], 1)];
        tiendas.forEach(function (t) { st.valores[t.tienda] = [t.cargar, 0]; });
      }
      pintar_();
    };
    const btnAnadir = document.getElementById('fact-anadir');
    if (btnAnadir) btnAnadir.onclick = function () {
      if (st.fechas.length >= 10) { mostrarToast('Como mucho 10 fechas', true); return; }
      st.fechas.push(sumarDiasFechaFact_(st.fechas[st.fechas.length - 1], 1));
      tiendas.forEach(function (t) { st.valores[t.tienda].push(0); });
      pintar_();
    };
    custom.querySelectorAll('[data-quitar-i]').forEach(function (b) {
      b.onclick = function () {
        const i = Number(b.getAttribute('data-quitar-i'));
        st.fechas.splice(i, 1);
        // Lo que había en esa fecha pasa a la primera que quede.
        tiendas.forEach(function (t) {
          const quitado = Number(st.valores[t.tienda].splice(i, 1)[0]) || 0;
          st.valores[t.tienda][0] = (Number(st.valores[t.tienda][0]) || 0) + quitado;
        });
        pintar_();
      };
    });
    custom.querySelectorAll('[data-fecha-i]').forEach(function (inp) {
      inp.onchange = function () { st.fechas[Number(inp.getAttribute('data-fecha-i'))] = inp.value; recalcular_(); };
    });
    custom.querySelectorAll('.fact-celda').forEach(function (inp) {
      inp.oninput = function () {
        const t = tiendas[Number(inp.getAttribute('data-ti'))];
        const v = inp.value === '' ? 0 : Math.max(0, Math.floor(Number(inp.value) || 0));
        st.valores[t.tienda][Number(inp.getAttribute('data-i'))] = v;
        recalcular_();
      };
      inp.onfocus = function () { inp.select(); };
    });
    recalcular_();
  }

  // Totales, avisos por tienda y botón de enviar (sin repintar: no se pierde el foco).
  function problemas_() {
    const p = [];
    const vistas = {};
    st.fechas.forEach(function (f) {
      if (!f) p.push('Falta poner alguna fecha.');
      else if (vistas[f]) p.push('Hay fechas repetidas (' + fechaCortaFact_(f) + ').');
      vistas[f] = true;
    });
    const mal = tiendas.filter(function (t) { return suma_(t) !== t.cargar; });
    if (mal.length) p.push(mal.length + ' tienda(s) no suman lo que lleva la carga ajustada.');
    return p;
  }
  function recalcular_() {
    const div = dividir_();
    let tot = 0;
    st.fechas.forEach(function (f, i) {
      const n = tiendas.reduce(function (a, t) { return a + (Number(st.valores[t.tienda][i]) || 0); }, 0);
      tot += n;
      const el = custom.querySelector('[data-tot-i="' + i + '"]');
      if (el) el.textContent = n;
    });
    const elTot = document.getElementById('fact-tot');
    if (elTot) elTot.textContent = tot;
    if (div) {
      custom.querySelectorAll('tbody tr').forEach(function (tr) {
        const t = tiendas[Number(tr.getAttribute('data-ti'))];
        const sm = suma_(t), d = sm - t.cargar;
        tr.classList.toggle('dif', d !== 0);
        tr.querySelector('td.tot').textContent = sm;
        tr.querySelector('td.aviso').innerHTML = d ? '<span class="fact-dif">' + (d > 0 ? 'sobran ' : 'faltan ') + Math.abs(d) + '</span>' : '';
      });
      custom.querySelectorAll('.fact-celda').forEach(function (inp) { inp.classList.toggle('cero', !(Number(inp.value) > 0)); });
    }
    const p = problemas_();
    const caja = document.getElementById('fact-cuadre');
    caja.className = 'fact-cuadre ' + (p.length ? 'mal' : 'ok');
    caja.textContent = p.length ? '⚠ ' + p.join(' ') : '✓ Cuadra con la carga ajustada: ' + tot + ' palets' + (div ? ' repartidos en ' + st.fechas.length + ' fechas' : ' con fecha ' + fechaCortaFact_(st.fechas[0]));
    const btn = document.getElementById('modal-confirm-btn');
    btn.disabled = p.length > 0;
    btn.title = p.length ? 'El reparto tiene que cuadrar con la carga ajustada' : '';
  }

  function enviar_() {
    if (problemas_().length) return;
    const lineas = {};
    tiendas.forEach(function (t) { lineas[t.tienda] = st.valores[t.tienda].map(function (n) { return Number(n) || 0; }); });
    const fechas = st.fechas.slice();
    mostrarModalCargando('Enviando la facturación a contabilidad, espere por favor…');
    onEnviar(fechas, lineas, function (ok, mensaje) {
      if (!ok && /permiso/i.test(mensaje || '')) { mostrarModalSinPermiso(); return; }
      mostrarModalResultadoEnvio(ok, mensaje);
    });
  }

  pintar_();
  document.getElementById('modal-overlay').style.display = 'flex';
}

/** Ojo de «Facturar»: enseña lo que se envió a contabilidad (el mismo email). */
function mostrarModalVerFacturacion(nombre, enviada) {
  const box = document.getElementById('modal-box');
  box.classList.remove('medio', 'usuario-form', 'peligro');
  box.classList.add('ancho', 'facturacion-modal');
  document.getElementById('modal-title').style.display = 'none';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-envio-cabecera">' +
      '<div class="modal-envio-cabecera-icono fact-icono fact-ok"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg></div>' +
      '<div class="modal-envio-cabecera-texto"><div class="nombre">' + escapeHtml(nombre) + ' · Facturación enviada</div>' +
      '<div class="fecha">' + escapeHtml([enviada.dia, enviada.hora ? enviada.hora + ' h' : '', enviada.usuario ? 'por ' + enviada.usuario : ''].filter(Boolean).join(' · ')) + '</div></div>' +
    '</div>' +
    '<div class="fact-ver-datos">' +
      '<div><span>Para</span><b>' + escapeHtml((enviada.enviadoA || []).join(', ')) + '</b></div>' +
      '<div><span>Asunto</span><b>' + escapeHtml(enviada.asunto || '') + '</b></div>' +
    '</div>' +
    '<iframe class="fact-ver-email" sandbox="" title="Email enviado"></iframe>';
  // El HTML del email lo genera el servidor; va en un iframe sin permisos.
  custom.querySelector('iframe').srcdoc = '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:14px;background:#fff">' + (enviada.html || '') + '</body></html>';
  document.getElementById('modal-actions').innerHTML = '<button class="modal-cancel" id="modal-cancel-btn">Cerrar</button>';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-overlay').style.display = 'flex';
}

/** Estado intermedio "Enviando…": sin botones, sin posibilidad de cerrar mientras dura. */
function mostrarModalCargando(texto) {
  quitarLapizModal_();
  document.getElementById('modal-title').textContent = '';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-cargando"><span class="spinner-navy"></span><span>' + escapeHtml(texto) + '</span></div>';
  document.getElementById('modal-actions').innerHTML = '';
  document.getElementById('modal-overlay').style.display = 'flex';
}

/** Estado final tras el envío: éxito (se cierra solo) o error (queda un botón para cerrar/reintentar). */
function mostrarModalResultadoEnvio(ok, mensaje) {
  const custom = document.getElementById('modal-custom');
  custom.innerHTML =
    '<div class="modal-resultado ' + (ok ? 'exito' : 'error') + '">' +
    (ok
      ? '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-6"/></svg>'
      : '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/></svg>') +
    '<span>' + escapeHtml(mensaje) + '</span>' +
    '</div>';
  if (ok) {
    setTimeout(cerrarModal, 1300);
  } else {
    const actions = document.getElementById('modal-actions');
    actions.innerHTML = '<button class="modal-cancel" id="modal-cancel-btn">Cerrar</button>';
    document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  }
}

/** Aviso de "sin permiso": modal con un solo botón "Aceptar" (mismo aspecto que
 *  el de GIDT). Se usa cuando alguien pulsa algo para lo que su usuario no tiene
 *  el permiso (p.ej. Enviar previsión / Enviar definitivo). */
function mostrarModalSinPermiso(mensaje) {
  const box = document.getElementById('modal-box');
  box.classList.remove('ancho', 'medio', 'usuario-form', 'peligro', 'actualizacion', 'gestor-obs');
  box.classList.add('sin-permiso');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Sin permiso';
  document.getElementById('modal-text').textContent = mensaje || 'Usuario no cuenta con los permisos necesarios.';
  document.getElementById('modal-text').style.display = 'block';
  document.getElementById('modal-textarea').style.display = 'none';
  document.getElementById('modal-custom').style.display = 'none';
  document.getElementById('modal-custom').innerHTML = '';
  document.getElementById('modal-actions').innerHTML = '<button class="modal-confirm danger" id="modal-confirm-btn">Aceptar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-confirm-btn').onclick = cerrarModal;
}

function cerrarModal() {
  quitarLapizModal_();
  quitarCabeceraVentana_(document.getElementById('modal-box'));
  document.getElementById('modal-overlay').style.display = 'none';
  document.getElementById('modal-overlay').classList.remove('overlay-actualizacion');
  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('actualizacion');
  document.getElementById('modal-box').classList.remove('sin-permiso');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-box').classList.remove('gestor-obs');
  document.getElementById('modal-box').classList.remove('lst-editar');
  document.getElementById('modal-box').classList.remove('orden-retirada-modal');
  document.getElementById('modal-box').classList.remove('acerca-de');
  document.getElementById('modal-box').classList.remove('cambio-obligatorio');
  document.getElementById('modal-box').classList.remove('anadir-tienda-modal');
  document.getElementById('modal-box').classList.remove('facturacion-modal', 'facturacion-dividida');
  document.getElementById('modal-title').style.display = '';
}
document.getElementById('modal-cerrar-x').onclick = cerrarModal;
