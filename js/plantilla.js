/* SALIDAS · js/plantilla.js — Configuración: Plantilla de conteos (rutas y tiendas) */

/* ---------------- CONFIGURACIÓN: "Plantilla conteos" ----------------
 * Editor de la estructura de cada hoja de día (LUNES, MARTES...): qué
 * rutas hay y qué tiendas tiene cada una, para no tener que abrir la
 * Google Sheet a mano. Solo lectura para cualquier rol; añadir, editar,
 * borrar y reordenar requiere el rol "admin" (igual que el resto de
 * Configuración).
 *
 * OJO: esto edita filas reales de la hoja de conteo (inserta, borra o
 * mueve filas). Mejor evitarlo mientras alguien esté a mitad de rellenar
 * el conteo de ese día en concreto, para no liarse con casillas ya
 * escritas de 60/PTA/CART. Por eso mismo, tras cada cambio se vuelve a
 * pedir la plantilla entera de ese día al servidor (los números de fila
 * cambian al insertar/borrar/mover, así que no se puede hacer una
 * actualización optimista local como en "Gestión festivos").
 */
let PLANTILLA_ESTADO = { dias: [], dia: null, secciones: [], especiales: [], verEspecialesPasados: false, pasadosTodos: false, puntuales: [] };


/** Busca en el caché local (PLANTILLA_ESTADO.secciones) la tienda con ese
 *  "row" físico. Se usa para editar/borrar en memoria y repintar al
 *  instante, sin volver a pedir toda la plantilla al servidor (mismo
 *  espíritu que quitarDeCacheFestivos_ en "Gestión festivos"). */
function buscarTiendaPlantilla_(row) {
  for (let si = 0; si < PLANTILLA_ESTADO.secciones.length; si++) {
    const s = PLANTILLA_ESTADO.secciones[si];
    const t = s.tiendas.find(function (t) { return t.row === row; });
    if (t) return { seccion: s, tienda: t };
  }
  return null;
}

/** Igual que buscarTiendaPlantilla_ pero para una línea de nota de carga. */
function buscarNotaCargaPlantilla_(row) {
  for (let si = 0; si < PLANTILLA_ESTADO.secciones.length; si++) {
    const s = PLANTILLA_ESTADO.secciones[si];
    const n = s.notasCarga.find(function (n) { return n.row === row; });
    if (n) return { seccion: s, nota: n };
  }
  return null;
}

/** Refleja en memoria el desplazamiento de filas que provoca en la Sheet
 *  borrar (delta=-1) una fila física a partir de "filaDesde" (inclusive):
 *  todo lo que esté en esa fila o por debajo, en CUALQUIER ruta del día,
 *  se desplaza ese mismo número de filas, para que el modelo en memoria
 *  quede coherente con lo que ha hecho de verdad el backend. */
function desplazarRowsPlantillaDesde_(filaDesde, delta) {
  PLANTILLA_ESTADO.secciones.forEach(function (s) {
    s.tiendas.forEach(function (t) {
      if (t.row >= filaDesde) t.row += delta;
      if (t.notaFilaInicio && t.notaFilaInicio >= filaDesde) t.notaFilaInicio += delta;
    });
    s.notasCarga.forEach(function (n) {
      if (n.row >= filaDesde) n.row += delta;
    });
  });
}

/** Ejecuta una acción de "Rutas y tiendas" de forma optimista: aplica el
 *  cambio ya mismo en memoria (mutarLocal) y repinta al instante (sin
 *  loader, sin pedir nada al servidor); la llamada real al backend va en
 *  segundo plano. Si falla, se revierte el cambio local y se repinta con
 *  los datos de antes (igual que "Gestión festivos" al borrar una nota). */
function guardarPlantillaOptimista_(mutarLocal, accionApi, argsApi, mensajeExito, onExito, onError) {
  // onExito (opcional): recibe el resultado que devuelva la API cuando
  // llegue, para acciones que necesitan reaccionar a algo que solo se
  // sabe en el backend (p.ej. avisar de que un renombrado se ha
  // propagado también a otros días). El toast optimista de arriba se
  // sigue mostrando al momento como siempre; onExito puede completarlo
  // o sustituirlo cuando responda el servidor.
  // onError (opcional): recibe el error cuando el backend rechaza la
  // acción, DESPUÉS de revertir ya el cambio optimista local. Si
  // devuelve true, se entiende que el error ya se ha gestionado a mano
  // (p.ej. abriendo un modal para preguntar algo) y no se muestra el
  // toast de error genérico encima.
  const copia = JSON.parse(JSON.stringify(PLANTILLA_ESTADO.secciones));
  mutarLocal();
  pintarPlantilla_();
  if (mensajeExito && !onExito) mostrarToast(mensajeExito);
  llamarApi_(accionApi, argsApi)
    .then(function (resultado) {
      if (onExito) onExito(resultado);
    })
    .catch(function (err) {
      PLANTILLA_ESTADO.secciones = copia;
      pintarPlantilla_();
      if (onError && onError(err)) return;
      mostrarErrorServidor(err);
    });
}

function renderConfigPlantilla() {
  const cont = document.getElementById('config-contenido');
  if (!cont) return;
  cont.innerHTML =
    '<div class="vista-card">' +
      '<div class="vista-card-header">' +
        '<h2>Rutas y tiendas</h2>' +
        '<div class="vista-card-header-acciones" id="plantilla-header-acciones"></div>' +
      '</div>' +
      '<p>Configuración de todas las rutas y tiendas de cada hoja de conteo por días.</p>' +
      '<div class="emails-config-solo-lectura">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>' +
        'Solo lectura: entra con la contraseña de administrador para poder editar.' +
      '</div>' +
      '<div class="plantilla-dias-fila" id="plantilla-dias-fila"></div>' +
      '<div id="plantilla-lista"><div class="loader"><span class="spinner-navy"></span><div>Cargando…</div></div></div>' +
    '</div>';
  ajustarAlturaListaScrollable_('plantilla-lista');
  window.addEventListener('resize', ajustarAlturasListasConfig_debounced_);
  plIniciarVigia_();

  // Los días especiales (conteo especial de una fecha concreta) se piden
  // aparte; si fallan (p.ej. el backend aún no los tiene) se sigue igual
  // que siempre, solo con LUNES..DOMINGO.
  Promise.all([
    llamarApi_('getDiasPlantilla', []),
    llamarApi_('getDiasEspeciales', []).catch(function () { return []; })
  ])
    .then(function (res) {
      PLANTILLA_ESTADO.dias = res[0] || [];
      PLANTILLA_ESTADO.especiales = res[1] || [];
      // Si el día que tenía seleccionado de una visita anterior ya no
      // existe (p.ej. se ocultó esa hoja), se olvida. Si NO tenía ninguno
      // seleccionado (primera vez que se entra en esta sección), se deja
      // así -- ya no se carga automáticamente el primer día (antes
      // siempre caía en LUNES): hay que pulsar un día para que cargue.
      if (PLANTILLA_ESTADO.dia && PLANTILLA_ESTADO.dias.indexOf(PLANTILLA_ESTADO.dia) === -1 && !especialPlantilla_(PLANTILLA_ESTADO.dia)) {
        PLANTILLA_ESTADO.dia = null;
      }
      pintarDiasPlantilla_();
      if (PLANTILLA_ESTADO.dia) {
        cargarPlantilla_();
      } else {
        const listaEl = document.getElementById('plantilla-lista');
        if (listaEl) listaEl.innerHTML = '<div class="festivos-vacio">Elige un día arriba para ver y editar sus rutas.</div>';
      }
    })
    .catch(mostrarErrorServidor);
}

function pintarDiasPlantilla_() {
  const cont = document.getElementById('plantilla-dias-fila');
  if (!cont) return;
  const botonesDias = PLANTILLA_ESTADO.dias.map(function (d) {
    return '<button type="button" class="' + (d === PLANTILLA_ESTADO.dia ? 'activo' : '') + '" data-dia="' + escapeAttr(d) + '">' + escapeHtml(d) + '</button>';
  }).join('');
  // Días especiales: los de hoy en adelante siempre se ven en la fila; los
  // pasados NUNCA se sueltan en la fila (con muchos la ensuciarían): se
  // eligen en el desplegable "Pasados (n)", y solo el que se está viendo
  // sale como pestaña mientras está abierto.
  const especiales = PLANTILLA_ESTADO.especiales || [];
  const pasados = especiales.filter(function (e) { return e.pasado; });
  const visibles = especiales.filter(function (e) {
    return !e.pasado || e.nombre === PLANTILLA_ESTADO.dia;
  });
  const botonesEspeciales = visibles.map(function (e) {
    return '<button type="button" class="dia-especial' + (e.pasado ? ' pasado' : '') + (e.nombre === PLANTILLA_ESTADO.dia ? ' activo' : '') + '" data-dia="' + escapeAttr(e.nombre) + '" title="Conteo especial del ' + escapeAttr(formatearFechaLarga(e.fecha)) + '">' +
      'ESP. ' + escapeHtml(fechaCortaEspecial_(e.fecha)) + '</button>';
  }).join('');
  const botonPasados = pasados.length
    ? '<span class="especiales-pasados-wrap">' +
        '<button type="button" class="dia-especial-pasados' + (PLANTILLA_ESTADO.verEspecialesPasados ? ' abierto' : '') + '" id="btn-plantilla-especiales-pasados" aria-haspopup="true" aria-expanded="' + (PLANTILLA_ESTADO.verEspecialesPasados ? 'true' : 'false') + '">' +
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>' +
          'Pasados (' + pasados.length + ')' +
          '<svg class="chev" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>' +
        '</button>' +
        (PLANTILLA_ESTADO.verEspecialesPasados ? menuEspecialesPasadosHtml_(pasados) : '') +
      '</span>'
    : '';
  const botonNuevoEspecial = tienePermiso('plantilla')
    ? '<button type="button" class="dia-especial-nuevo" id="btn-plantilla-nuevo-especial" title="Crear una plantilla especial para una fecha concreta">' +
        '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>' +
        'Conteo especial</button>'
    : '';
  cont.innerHTML =
    '<div class="plantilla-dias">' + botonesDias +
      (botonesEspeciales || botonNuevoEspecial || botonPasados ? '<span class="plantilla-dias-sep"></span>' : '') +
      botonesEspeciales + botonNuevoEspecial + botonPasados +
    '</div>' +
    (PLANTILLA_ESTADO.dia ? buscadoresPlantillaHtml_() : '') +
    '<div id="pl-aviso-especial-wrap">' + avisoDiaEspecialPlantillaHtml_() + '</div>' +
    // «Editando…» y, a su derecha, la barra de las tiendas marcadas: siempre en
    // su propia fila, para que la lista no se mueva al marcar la primera.
    '<div class="pl-fila-edicion">' +
      '<div id="pl-bloq-franja-wrap"></div>' +
      '<div id="pl-sel-barra" class="pl-sel-barra" role="region" aria-label="Tiendas marcadas" hidden></div>' +
    '</div>';
  // "Añadir ruta nueva" va arriba a la derecha de la tarjeta, junto al
  // título (como los botones de acción del resto de pantallas), y no en
  // la fila de días, que así queda solo para días y buscador.
  // Cabecera (botones de acción / Editar / Terminar edición), candados de
  // la fila de días y franja del bloqueo de edición.
  plPintarUIBloqueo_();
  cont.querySelectorAll('.plantilla-dias button[data-dia]').forEach(function (btn) {
    btn.onclick = function () {
      const nuevo = btn.getAttribute('data-dia');
      if (nuevo === PLANTILLA_ESTADO.dia) return;
      plAntesDeCambiarDia_(function () {
        PLANTILLA_ESTADO.dia = nuevo;
        pintarDiasPlantilla_();
        cargarPlantilla_();
      });
    };
  });
  const btnPasados = document.getElementById('btn-plantilla-especiales-pasados');
  if (btnPasados) btnPasados.onclick = function (ev) {
    ev.stopPropagation();
    PLANTILLA_ESTADO.verEspecialesPasados = !PLANTILLA_ESTADO.verEspecialesPasados;
    PLANTILLA_ESTADO.pasadosTodos = false;
    pintarDiasPlantilla_();
    if (PLANTILLA_ESTADO.verEspecialesPasados) {
      const inp = document.getElementById('especiales-pasados-buscar');
      if (inp) inp.focus();
    }
  };
  bindMenuEspecialesPasados_();
  const btnNuevo = document.getElementById('btn-plantilla-nuevo-especial');
  if (btnNuevo) btnNuevo.onclick = abrirModalNuevoDiaEspecial_;
  plEnlazarEliminarEspecial_();
  if (PLANTILLA_ESTADO.dia) inicializarBuscadoresPlantilla_();
  pintarSeleccionPlantilla_();
  // La fila de días/buscador puede cambiar de alto: se recalcula el alto
  // de la caja con scroll de las agrupaciones.
  ajustarAlturaListaScrollable_('plantilla-lista');
}

/* ---------------- BOTÓN «SOBRESTOCKS (n/total)» ----------------
 * Junto a «Añadir ruta nueva»: dice cuántas rutas de lunes a domingo
 * tienen la casilla SOBRESTOCK y abre la ventana para elegirlas. */
let SOBRESTOCK_TODAS_ESTADO_ = null; // { rutas, conSobrestock }

function botonSobrestockTodasHtml_() {
  return '<button type="button" class="btn-sobrestock-todas" id="btn-plantilla-sobrestock-todas" disabled>' +
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>' +
    '<span class="btn-sobrestock-todas-texto">Sobrestocks…</span></button>';
}

function refrescarBotonSobrestockTodas_() {
  llamarApi_('getEstadoSobrestockTodas', [])
    .then(function (e) {
      SOBRESTOCK_TODAS_ESTADO_ = e || null;
      const btn = document.getElementById('btn-plantilla-sobrestock-todas');
      if (!btn || !e) return;
      const todasActivas = e.rutas > 0 && e.conSobrestock >= e.rutas;
      btn.disabled = false;
      btn.querySelector('.btn-sobrestock-todas-texto').textContent = 'Sobrestocks (' + e.conSobrestock + '/' + e.rutas + ')';
      btn.title = e.conSobrestock + ' de ' + e.rutas + ' rutas (lunes a domingo) tienen la casilla SOBRESTOCK. Pulsa para ver cuáles y cambiarlas';
    })
    .catch(function () { /* si falla, el botón se queda desactivado */ });
}

/* ---------------- VENTANA «SOBRESTOCKS» ----------------
 * Todas las agrupaciones de lunes a domingo con un check: marcada = tiene
 * la casilla SOBRESTOCK. Al lado, los días en que sale esa ruta (verde =
 * con sobrestock ese día; blanco = sin él), que se pueden tocar uno a uno.
 * Nada se guarda hasta pulsar «Guardar». Al quitarla se borra el
 * sobrestock contado de hoy en adelante (lo pasado se conserva). */
const LETRAS_DIAS_SOB_ = { 1: 'L', 2: 'M', 3: 'X', 4: 'J', 5: 'V', 6: 'S', 7: 'D' };

function abrirModalSobrestockRutas_() {
  llamarApi_('getSobrestockRutas', [])
    .then(function (lista) { pintarModalSobrestockRutas_(lista || []); })
    .catch(mostrarErrorServidor);
}

function pintarModalSobrestockRutas_(lista) {
  // Agrupar por nombre de ruta (la misma agrupación en varios días).
  const grupos = [];
  const porNombre = {};
  lista.forEach(function (r) {
    let g = porNombre[r.nombre];
    if (!g) { g = porNombre[r.nombre] = { nombre: r.nombre, rutas: [] }; grupos.push(g); }
    g.rutas.push(r);
  });
  grupos.sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
  const original = {};
  const actual = {};
  lista.forEach(function (r) { original[r.id] = !!r.sobrestock; actual[r.id] = !!r.sobrestock; });

  const box = document.getElementById('modal-box');
  ['medio', 'peligro', 'usuario-form', 'anadir-tienda-modal'].forEach(function (c) { box.classList.remove(c); });
  box.classList.add('ancho');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Sobrestock por agrupación';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<p class="sob-rutas-ayuda">Marcada = tiene la casilla SOBRESTOCK (60 / PTA / CART.). Los días de al lado se pueden tocar uno a uno. Solo lunes a domingo: los conteos especiales no se tocan.</p>' +
    '<div class="sob-rutas-barra">' +
      '<input type="text" id="sob-rutas-buscar" placeholder="Buscar agrupación…" autocomplete="off">' +
      '<span class="sob-rutas-contador" id="sob-rutas-contador"></span>' +
      '<button type="button" class="sob-rutas-todas" id="sob-rutas-marcar">Marcar todas</button>' +
      '<button type="button" class="sob-rutas-todas" id="sob-rutas-quitar">Quitar todas</button>' +
    '</div>' +
    '<div class="modal-tabla-scroll sob-rutas-lista" id="sob-rutas-lista"></div>' +
    '<div class="sob-rutas-aviso" id="sob-rutas-aviso" hidden></div>';

  const listaEl = document.getElementById('sob-rutas-lista');
  function pintarLista() {
    const q = (document.getElementById('sob-rutas-buscar').value || '').trim().toLowerCase();
    listaEl.innerHTML = grupos.filter(function (g) { return !q || g.nombre.toLowerCase().indexOf(q) !== -1; }).map(function (g) {
      const con = g.rutas.filter(function (r) { return actual[r.id]; }).length;
      const cambiada = g.rutas.some(function (r) { return actual[r.id] !== original[r.id]; });
      return '<div class="sob-rutas-fila' + (cambiada ? ' cambiada' : '') + '">' +
        '<label class="sob-rutas-check"><input type="checkbox" data-sob-grupo="' + escapeAttr(g.nombre) + '"' +
          (con === g.rutas.length ? ' checked' : '') + (con > 0 && con < g.rutas.length ? ' data-indet="1"' : '') + '>' +
          '<span>' + escapeHtml(g.nombre) + '</span></label>' +
        '<div class="sob-rutas-dias">' +
          [1, 2, 3, 4, 5, 6, 7].map(function (d) {
            const r = g.rutas.find(function (x) { return Number(x.diaId) === d; });
            if (!r) return '<span class="sob-dia vacio" title="No sale este día"></span>';
            return '<button type="button" class="sob-dia' + (actual[r.id] ? ' activo' : '') + (actual[r.id] !== original[r.id] ? ' cambiado' : '') +
              '" data-sob-ruta="' + escapeAttr(r.id) + '" title="' + escapeAttr(r.dia + ': ' + (actual[r.id] ? 'con sobrestock' : 'sin sobrestock') + '. Pulsa para cambiarlo') + '">' + LETRAS_DIAS_SOB_[d] + '</button>';
          }).join('') +
        '</div>' +
      '</div>';
    }).join('') || '<div class="sob-rutas-vacio">Ninguna agrupación con ese nombre.</div>';
    listaEl.querySelectorAll('[data-indet]').forEach(function (c) { c.indeterminate = true; });
    listaEl.querySelectorAll('[data-sob-grupo]').forEach(function (c) {
      c.onchange = function () {
        const g = porNombre[c.getAttribute('data-sob-grupo')];
        g.rutas.forEach(function (r) { actual[r.id] = c.checked; });
        refrescar();
      };
    });
    listaEl.querySelectorAll('[data-sob-ruta]').forEach(function (b) {
      b.onclick = function () { const id = b.getAttribute('data-sob-ruta'); actual[id] = !actual[id]; refrescar(); };
    });
  }
  function refrescar() {
    const scroll = listaEl.scrollTop;
    pintarLista();
    listaEl.scrollTop = scroll;
    const total = lista.length;
    const con = lista.filter(function (r) { return actual[r.id]; }).length;
    document.getElementById('sob-rutas-contador').textContent = con + ' de ' + total + ' rutas con sobrestock';
    const quitar = lista.filter(function (r) { return original[r.id] && !actual[r.id]; }).length;
    const poner = lista.filter(function (r) { return !original[r.id] && actual[r.id]; }).length;
    const aviso = document.getElementById('sob-rutas-aviso');
    aviso.hidden = !quitar;
    aviso.textContent = quitar ? 'Se quitará en ' + quitar + ' ruta' + (quitar === 1 ? '' : 's') + ' y se borrará su sobrestock ya contado de hoy en adelante (lo de días pasados se conserva).' : '';
    const btn = document.getElementById('modal-confirm-btn');
    if (btn) {
      btn.disabled = !(quitar || poner);
      btn.classList.toggle('peligro', !!quitar);
      btn.textContent = (quitar || poner) ? 'Guardar (' + (poner ? '+' + poner : '') + (poner && quitar ? ' / ' : '') + (quitar ? '−' + quitar : '') + ')' : 'Guardar';
    }
  }
  document.getElementById('sob-rutas-buscar').oninput = pintarLista;
  document.getElementById('sob-rutas-marcar').onclick = function () { lista.forEach(function (r) { actual[r.id] = true; }); refrescar(); };
  document.getElementById('sob-rutas-quitar').onclick = function () { lista.forEach(function (r) { actual[r.id] = false; }); refrescar(); };

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn" disabled>Guardar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    sup: function () {
      const t = (document.getElementById('modal-confirm-btn') || {}).textContent || '';
      const m = t.match(/\(([^)]*)\)/);
      return m ? 'Cambios sin guardar: ' + m[1] : 'Lunes a domingo';
    },
    listo: function () { return !document.getElementById('modal-confirm-btn').disabled || 'No hay cambios que guardar'; }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const activar = lista.filter(function (r) { return !original[r.id] && actual[r.id]; }).map(function (r) { return r.id; });
    const desactivar = lista.filter(function (r) { return original[r.id] && !actual[r.id]; }).map(function (r) { return r.id; });
    if (!activar.length && !desactivar.length) { cerrarModal(); return; }
    const btn = document.getElementById('modal-confirm-btn');
    btn.disabled = true; btn.textContent = 'Guardando…';
    llamarApi_('setSobrestockRutas', [activar, desactivar])
      .then(function (res) {
        cerrarModal();
        const on = res && res.activadas != null ? res.activadas : activar.length;
        const off = res && res.desactivadas != null ? res.desactivadas : desactivar.length;
        mostrarToast('Sobrestock: ' + [on ? 'activado en ' + on : '', off ? 'quitado en ' + off : ''].filter(Boolean).join(' · ') + ' ruta' + ((on + off) === 1 ? '' : 's'));
        refrescarBotonSobrestockTodas_();
        if (PLANTILLA_ESTADO.dia) cargarPlantilla_({ silencioso: true });
      })
      .catch(function (err) {
        btn.disabled = false;
        refrescar();
        mostrarErrorServidor(err);
      });
  };
  refrescar();
  setTimeout(function () { const i = document.getElementById('sob-rutas-buscar'); if (i) i.focus(); }, 30);
}

/* ---------------- REORDENAR POR HORA DE CARGA ----------------
 * Ordena las rutas del día que se está viendo por la hora de carga de su
 * nombre, de menos a más («(GAITE 5:00)» antes que «(PTA 8:00)»). Con
 * franja («12:00 - 14:00») cuenta la primera hora. Las que no tienen hora
 * («(PTA -)», «(GAITE NOCHE)», «(AMBAS NAVES)») van al final, en el orden
 * en que estaban. Antes de guardar se enseña cómo quedaría. */
function botonReordenarHoraHtml_() {
  return '<button type="button" class="btn-sobrestock-todas" id="btn-plantilla-reordenar-hora" title="Ordenar las rutas de este día por hora de carga (de menos a más)">' +
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>' +
    'Reordenar por hora de carga</button>';
}

/** Minutos desde las 00:00 de la hora de carga de una ruta, o null. */
function minutosHoraCargaRuta_(nombre) {
  const m = String(nombre || '').match(/\(([^)]*)\)\s*$/);
  if (!m) return null;
  const h = m[1].match(/(\d{1,2}):(\d{2})/);
  if (!h) return null;
  const hh = Number(h[1]), mm = Number(h[2]);
  if (hh > 23 || mm > 59) return null;
  return hh * 60 + mm;
}

function textoHoraCarga_(min) {
  if (min == null) return 'sin hora';
  return Math.floor(min / 60) + ':' + String(min % 60).padStart(2, '0');
}

/** Rutas del día ordenadas por hora de carga (las sin hora al final, en
 *  el orden en que estaban). Cada fila: { nombre, antes (posición actual), min }. */
function rutasOrdenadasPorHora_(secciones) {
  const filas = (secciones || []).map(function (s, i) { return { nombre: s.nombre, antes: i + 1, min: minutosHoraCargaRuta_(s.nombre) }; });
  return filas.sort(function (a, b) {
    if (a.min == null && b.min == null) return a.antes - b.antes;
    if (a.min == null) return 1;
    if (b.min == null) return -1;
    return a.min - b.min || a.antes - b.antes;
  });
}

/** Pone el botón «Reordenar por hora de carga» en naranja palpitante cuando
 *  las rutas del día no están en orden de hora (p. ej. tras añadir una ruta,
 *  moverla o cambiarle la hora). Se llama cada vez que se repinta la lista. */
function refrescarBotonReordenarHora_() {
  const btn = document.getElementById('btn-plantilla-reordenar-hora');
  if (!btn) return;
  const secciones = PLANTILLA_ESTADO.secciones || [];
  const desajustado = secciones.length > 1 &&
    rutasOrdenadasPorHora_(secciones).some(function (f, i) { return f.antes !== i + 1; });
  btn.classList.toggle('desajustado', desajustado);
  btn.title = desajustado
    ? 'Las rutas de este día no están en orden de hora de carga: pulsa para ver cómo quedarían ordenadas'
    : 'Ordenar las rutas de este día por hora de carga (de menos a más)';
}

function abrirModalReordenarHora_() {
  const secciones = PLANTILLA_ESTADO.secciones || [];
  if (secciones.length < 2) { mostrarToast('No hay rutas que ordenar en este día'); return; }
  const ordenadas = rutasOrdenadasPorHora_(secciones);
  const cambian = ordenadas.filter(function (f, i) { return f.antes !== i + 1; }).length;
  if (!cambian) { mostrarToast('Las rutas de ' + PLANTILLA_ESTADO.dia + ' ya están ordenadas por hora de carga'); return; }
  const sinHora = ordenadas.filter(function (f) { return f.min == null; }).length;

  const box = document.getElementById('modal-box');
  ['ancho', 'peligro', 'usuario-form', 'anadir-tienda-modal'].forEach(function (c) { box.classList.remove(c); });
  box.classList.remove('medio');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Reordenar por hora de carga';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<p class="sob-rutas-ayuda">Así quedarían las rutas de <b>' + escapeHtml(PLANTILLA_ESTADO.dia) + '</b>, de menos a más hora. ' +
      'Cambian de sitio ' + cambian + ' de ' + ordenadas.length + '.' +
      (sinHora ? ' Las ' + sinHora + ' sin hora van al final, en el orden de ahora.' : '') + '</p>' +
    // Sin scroll: en 2 columnas (3 si hay muchas rutas), rellenando por columnas.
    '<div class="reordenar-hora-lista" style="--filas:' + Math.ceil(ordenadas.length / (ordenadas.length > 36 ? 3 : 2)) + ';--cols:' + (ordenadas.length > 36 ? 3 : 2) + '">' +
      ordenadas.map(function (f, i) {
        const movida = f.antes !== i + 1;
        return '<div class="reordenar-hora-fila' + (movida ? ' movida' : '') + (f.min == null ? ' sin-hora' : '') + '">' +
          '<span class="reordenar-hora-pos">' + (i + 1) + '</span>' +
          '<span class="reordenar-hora-hora">' + escapeHtml(textoHoraCarga_(f.min)) + '</span>' +
          '<span class="reordenar-hora-nombre">' + escapeHtml(f.nombre) + '</span>' +
          '<span class="reordenar-hora-antes">' + (movida ? 'antes ' + f.antes + 'º' : '') + '</span>' +
        '</div>';
      }).join('') +
    '</div>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Confirmar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    sup: plNombreDia_(PLANTILLA_ESTADO.dia)
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const btn = document.getElementById('modal-confirm-btn');
    btn.disabled = true; btn.textContent = 'Ordenando…';
    llamarApi_('ordenarRutasPlantilla', [PLANTILLA_ESTADO.dia, ordenadas.map(function (f) { return f.nombre; })])
      .then(function () {
        cerrarModal();
        mostrarToast('Rutas ordenadas por hora de carga');
        cargarPlantilla_({ silencioso: true });
      })
      .catch(function (err) {
        btn.disabled = false; btn.textContent = 'Confirmar';
        mostrarErrorServidor(err);
      });
  };
}

/* ---------------- DESPLEGABLE "PASADOS (n)" ----------------
 * Lista de conteos especiales ya pasados, del más reciente al más antiguo,
 * agrupados por meses y con el día de la semana. Arriba un buscador por
 * fecha ("28/10"). Se ven los 2 meses más recientes; el resto, con "Ver
 * meses anteriores". Al elegir uno se abre en solo consulta, como antes. */
function menuEspecialesPasadosHtml_(pasados) {
  const lista = pasados.slice().sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });
  const meses = [];
  lista.forEach(function (e) {
    const clave = String(e.fecha).slice(0, 7);
    let m = meses[meses.length - 1];
    if (!m || m.clave !== clave) { m = { clave: clave, items: [] }; meses.push(m); }
    m.items.push(e);
  });
  const MESES_VISIBLES = 2;
  const ocultos = PLANTILLA_ESTADO.pasadosTodos ? 0 : meses.slice(MESES_VISIBLES).reduce(function (n, m) { return n + m.items.length; }, 0);
  const html = meses.map(function (m, i) {
    const p = m.clave.split('-');
    const titulo = (MESES_ES[Number(p[1]) - 1] || '') + ' ' + p[0];
    const ocultar = !PLANTILLA_ESTADO.pasadosTodos && i >= MESES_VISIBLES;
    return '<div class="ep-mes"' + (ocultar ? ' data-ep-extra hidden' : '') + '>' +
      '<div class="ep-mes-titulo">' + escapeHtml(titulo.toUpperCase()) + '</div>' +
      m.items.map(function (e) {
        const d = new Date(e.fecha + 'T12:00:00');
        return '<button type="button" class="ep-item' + (e.nombre === PLANTILLA_ESTADO.dia ? ' activo' : '') + '" data-ep-dia="' + escapeAttr(e.nombre) + '" data-ep-buscar="' + escapeAttr(fechaCortaEspecial_(e.fecha) + ' ' + String(e.fecha)) + '">' +
          '<b>ESP. ' + escapeHtml(fechaCortaEspecial_(e.fecha)) + '</b>' +
          '<span>' + escapeHtml(DIAS_SEMANA_ES[d.getDay()]) + '</span>' +
        '</button>';
      }).join('') +
    '</div>';
  }).join('');
  return '<div class="especiales-pasados-menu" role="menu">' +
    '<div class="ep-buscar"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input type="text" id="especiales-pasados-buscar" placeholder="Buscar fecha… (ej. 28/10)" autocomplete="off"></div>' +
    '<div class="ep-lista">' + html + '</div>' +
    '<div class="ep-vacio" hidden>No hay ningún conteo especial pasado con esa fecha.</div>' +
    (ocultos ? '<button type="button" class="ep-mas" id="especiales-pasados-mas">Ver meses anteriores (' + ocultos + ')</button>' : '') +
  '</div>';
}

function bindMenuEspecialesPasados_() {
  const menu = document.querySelector('.especiales-pasados-menu');
  if (!menu) return;
  menu.addEventListener('click', function (ev) { ev.stopPropagation(); });
  menu.querySelectorAll('[data-ep-dia]').forEach(function (btn) {
    btn.onclick = function () {
      const dia = btn.getAttribute('data-ep-dia');
      PLANTILLA_ESTADO.verEspecialesPasados = false;
      if (dia === PLANTILLA_ESTADO.dia) { pintarDiasPlantilla_(); return; }
      plAntesDeCambiarDia_(function () {
        PLANTILLA_ESTADO.dia = dia;
        pintarDiasPlantilla_();
        cargarPlantilla_();
      }, function () { pintarDiasPlantilla_(); });
    };
  });
  const mas = document.getElementById('especiales-pasados-mas');
  if (mas) mas.onclick = function () {
    PLANTILLA_ESTADO.pasadosTodos = true;
    menu.querySelectorAll('[data-ep-extra]').forEach(function (m) { m.hidden = false; m.removeAttribute('data-ep-extra'); });
    mas.remove();
  };
  // Buscador: filtra por "28/10" o "2026-10-28"; al buscar se mira en
  // todos los meses (también los de "Ver meses anteriores").
  const inp = document.getElementById('especiales-pasados-buscar');
  const vacio = menu.querySelector('.ep-vacio');
  if (inp) inp.oninput = function () {
    const q = inp.value.trim().toLowerCase();
    let alguno = false;
    menu.querySelectorAll('.ep-mes').forEach(function (m) {
      let enMes = false;
      m.querySelectorAll('.ep-item').forEach(function (it) {
        const ok = !q || it.getAttribute('data-ep-buscar').toLowerCase().indexOf(q) !== -1;
        it.hidden = !ok;
        if (ok) enMes = true;
      });
      m.hidden = q ? !enMes : m.hasAttribute('data-ep-extra');
      if (!m.hidden) alguno = true;
    });
    if (vacio) vacio.hidden = alguno;
    if (mas) mas.hidden = !!q;
  };
  // Se cierra al pulsar fuera o con Escape.
  setTimeout(function () {
    function cerrar() {
      document.removeEventListener('click', cerrar);
      document.removeEventListener('keydown', tecla);
      if (!PLANTILLA_ESTADO.verEspecialesPasados) return;
      PLANTILLA_ESTADO.verEspecialesPasados = false;
      pintarDiasPlantilla_();
    }
    function tecla(ev) { if (ev.key === 'Escape') cerrar(); }
    document.addEventListener('click', cerrar);
    document.addEventListener('keydown', tecla);
  }, 0);
}

/* ---------------- DÍAS ESPECIALES ----------------
 * Un "conteo especial" es una plantilla de rutas y tiendas propia para UNA
 * fecha concreta (p.ej. el 02/11): ese día, Conteos usa esta plantilla en
 * vez de la del día de la semana. Se crea copiando un día (por defecto el
 * que le toca) y luego se edita aquí como cualquier otro. Lo que se cambia
 * en un día especial no toca los días normales, ni al revés.
 */

/** Datos del día especial con ese nombre (o null si es un día normal). */
function especialPlantilla_(nombre) {
  return (PLANTILLA_ESTADO.especiales || []).find(function (e) { return e.nombre === nombre; }) || null;
}

/** '2026-11-02' -> '02/11' (para la pestaña). */
function fechaCortaEspecial_(fecha) {
  const p = String(fecha || '').split('-');
  return p.length === 3 ? p[2] + '/' + p[1] : String(fecha || '');
}

/** true si se puede editar el día que se está viendo en "Rutas y tiendas":
 *  hace falta permiso de plantilla y, además, que no sea un conteo
 *  especial ya pasado (esos quedan solo para consulta, para no cambiar
 *  lo que ya se usó ese día). */
function puedeEditarPlantilla_() {
  // Además, hay que haber pulsado «Editar» en ese día (bloqueo de edición).
  return puedeEditarBasePlantilla_() && !!PL_BLOQ.mio && PL_BLOQ.mio === PLANTILLA_ESTADO.dia;
}

/** Permiso de plantilla y día editable (no es un conteo especial pasado),
 *  sin mirar el bloqueo: decide si sale el botón «Editar». */
function puedeEditarBasePlantilla_() {
  if (!tienePermiso('plantilla')) return false;
  const e = especialPlantilla_(PLANTILLA_ESTADO.dia);
  return !(e && e.pasado);
}

/** Botón «Eliminar conteo especial» de la franja amarilla. */
function plEnlazarEliminarEspecial_() {
  const btn = document.getElementById('btn-plantilla-eliminar-especial');
  if (btn) btn.onclick = function () { confirmarEliminarDiaEspecial_(PLANTILLA_ESTADO.dia); };
}

/** Franja informativa bajo la fila de días cuando el seleccionado es especial. */
function avisoDiaEspecialPlantillaHtml_() {
  const e = especialPlantilla_(PLANTILLA_ESTADO.dia);
  if (!e) return '';
  return '<div class="plantilla-aviso-especial">' +
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>' +
    '<span><b>Conteo especial</b> del ' + escapeHtml(formatearFechaLarga(e.fecha)) +
      (e.diaBase ? ' · copiado de ' + escapeHtml(e.diaBase) : '') +
      (e.pasado
        ? '. Ya ha pasado: solo se puede consultar, no editar.</span>'
        : '. Lo que cambies aquí solo afecta a ese día.</span>') +
    (puedeEditarPlantilla_() && !e.pasado
      ? '<button type="button" class="plantilla-aviso-especial-eliminar" id="btn-plantilla-eliminar-especial">Eliminar conteo especial</button>'
      : '') +
  '</div>';
}

/** Nombre de día normal (LUNES..DOMINGO) que le toca a una fecha 'YYYY-MM-DD'. */
function diaNormalDeFecha_(fecha) {
  const nombres = ['DOMINGO', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];
  return nombres[new Date(fecha + 'T12:00:00').getDay()];
}

// Valor de «CONTEO ESPECIAL» en «Empezar desde»: abre el segundo desplegable.
const BASE_OTRO_ESPECIAL_ = '__especial__';

/** 'ESP. 24/12/2026 · jueves' */
function textoConteoEspecial_(e) {
  return 'ESP. ' + fechaCortaEspecial_(e.fecha) + '/' + String(e.fecha).slice(0, 4) + ' · ' + DIAS_SEMANA_ES[new Date(e.fecha + 'T12:00:00').getDay()];
}

/** Lista «Conteo especial a copiar»: buscador por fecha, los próximos
 *  siempre a la vista y los pasados por meses (los 2 últimos; el resto, con
 *  «Ver meses anteriores»), como el desplegable «Pasados (n)». */
function menuCopiarEspecialHtml_(elegido) {
  const todos = PLANTILLA_ESTADO.especiales || [];
  const item = function (e) {
    const d = new Date(e.fecha + 'T12:00:00');
    return '<button type="button" class="ep-item' + (e.nombre === elegido ? ' activo' : '') + '" data-copiar-esp="' + escapeAttr(e.nombre) + '"' +
      ' data-ep-buscar="' + escapeAttr(fechaCortaEspecial_(e.fecha) + '/' + String(e.fecha).slice(0, 4) + ' ' + e.fecha) + '">' +
      '<b>ESP. ' + escapeHtml(fechaCortaEspecial_(e.fecha)) + '</b><span>' + escapeHtml(DIAS_SEMANA_ES[d.getDay()]) + '</span></button>';
  };
  const grupo = function (titulo, lista, extra) {
    return lista.length
      ? '<div class="ep-mes"' + (extra ? ' data-ep-extra hidden' : '') + '><div class="ep-mes-titulo">' + escapeHtml(titulo) + '</div>' + lista.map(item).join('') + '</div>'
      : '';
  };
  const meses = [];
  todos.filter(function (e) { return e.pasado; })
    .sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; })
    .forEach(function (e) {
      const clave = String(e.fecha).slice(0, 7);
      if (!meses.length || meses[meses.length - 1].clave !== clave) meses.push({ clave: clave, items: [] });
      meses[meses.length - 1].items.push(e);
    });
  const MESES_VISIBLES = 2;
  const ocultos = meses.slice(MESES_VISIBLES).reduce(function (n, m) { return n + m.items.length; }, 0);
  return '<div class="ep-buscar"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
      '<input type="text" placeholder="Buscar fecha… (ej. 28/10)" autocomplete="off"></div>' +
    '<div class="ep-lista">' +
      grupo('PRÓXIMOS', todos.filter(function (e) { return !e.pasado; })) +
      meses.map(function (m, i) {
        const q = m.clave.split('-');
        return grupo('PASADOS · ' + (MESES_ES[Number(q[1]) - 1] || '').toUpperCase() + ' ' + q[0], m.items, i >= MESES_VISIBLES);
      }).join('') +
      '<div class="ep-vacio" hidden>No hay ningún conteo especial con esa fecha.</div>' +
      (ocultos ? '<button type="button" class="ep-mas">Ver meses anteriores (' + ocultos + ')</button>' : '') +
    '</div>';
}

/** Abre la lista siempre hacia abajo, justo debajo de `btn`. Si no hay sitio
 *  debajo, sube un poco la ventana en vez de abrirse hacia arriba.
 *  onElegir(nombre) al pulsar un conteo. */
function abrirMenuCopiarEspecial_(btn, elegido, onElegir) {
  const overlay = document.getElementById('modal-overlay');
  const caja = document.getElementById('modal-box');
  const menu = document.createElement('div');
  menu.className = 'especiales-pasados-menu copiar-esp-menu';
  menu.innerHTML = menuCopiarEspecialHtml_(elegido);
  overlay.appendChild(menu);
  btn.classList.add('abierto');
  btn.setAttribute('aria-expanded', 'true');

  const ALTO = 330;
  function colocar() {
    caja.style.transform = '';
    const falta = ALTO - (window.innerHeight - btn.getBoundingClientRect().bottom - 14);
    const sube = Math.max(0, Math.min(falta, caja.getBoundingClientRect().top - 10));
    if (sube) caja.style.transform = 'translateY(-' + Math.round(sube) + 'px)';
    const r = btn.getBoundingClientRect();
    menu.style.left = r.left + 'px';
    menu.style.width = r.width + 'px';
    menu.style.top = (r.bottom + 4) + 'px';
    menu.style.maxHeight = Math.max(120, Math.min(ALTO, window.innerHeight - r.bottom - 14)) + 'px';
  }
  function cerrar() {
    document.removeEventListener('mousedown', fuera, true);
    document.removeEventListener('keydown', tecla, true);
    window.removeEventListener('resize', colocar);
    menu.remove();
    caja.style.transform = '';
    btn.classList.remove('abierto');
    btn.setAttribute('aria-expanded', 'false');
  }
  function fuera(ev) { if (!menu.contains(ev.target) && !btn.contains(ev.target)) cerrar(); }
  function tecla(ev) {
    if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); cerrar(); btn.focus(); return; }
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    const items = Array.prototype.filter.call(menu.querySelectorAll('.ep-item'), function (x) { return x.offsetParent; });
    if (!items.length) return;
    ev.preventDefault();
    const i = items.indexOf(document.activeElement);
    items[ev.key === 'ArrowDown' ? Math.min(i + 1, items.length - 1) : Math.max(i - 1, 0)].focus();
  }
  document.addEventListener('mousedown', fuera, true);
  document.addEventListener('keydown', tecla, true);
  window.addEventListener('resize', colocar);

  menu.querySelectorAll('[data-copiar-esp]').forEach(function (b) {
    b.onclick = function () { cerrar(); onElegir(b.getAttribute('data-copiar-esp')); btn.focus(); };
  });
  const mas = menu.querySelector('.ep-mas');
  if (mas) mas.onclick = function () {
    menu.querySelectorAll('[data-ep-extra]').forEach(function (m) { m.hidden = false; m.removeAttribute('data-ep-extra'); });
    mas.remove();
  };
  // El buscador mira también en los meses que no están a la vista.
  const inp = menu.querySelector('.ep-buscar input');
  inp.oninput = function () {
    const q = inp.value.trim().toLowerCase();
    let alguno = false;
    menu.querySelectorAll('.ep-mes').forEach(function (m) {
      let enMes = false;
      m.querySelectorAll('.ep-item').forEach(function (it) {
        it.hidden = !!q && it.getAttribute('data-ep-buscar').indexOf(q) === -1;
        if (!it.hidden) enMes = true;
      });
      m.hidden = q ? !enMes : m.hasAttribute('data-ep-extra');
      if (!m.hidden) alguno = true;
    });
    menu.querySelector('.ep-vacio').hidden = alguno;
    if (mas) mas.hidden = !!q;
  };
  inp.onkeydown = function (ev) {
    if (ev.key !== 'Enter' || !inp.value.trim()) return;
    const primero = Array.prototype.find.call(menu.querySelectorAll('.ep-item'), function (x) { return x.offsetParent; });
    if (primero) { ev.preventDefault(); primero.click(); }
  };
  colocar();
  const activo = menu.querySelector('.ep-item.activo');
  if (activo && activo.closest('[data-ep-extra]') && mas) mas.onclick();
  if (activo) activo.scrollIntoView({ block: 'nearest' });
  // En el móvil no se enfoca solo, para que no salte el teclado.
  if (!window.matchMedia('(pointer: coarse)').matches) inp.focus({ preventScroll: true });
  return cerrar;
}

function abrirModalNuevoDiaEspecial_() {
  const manana = sumarDias_(hoyStr(), 1);
  // value="" = empezar totalmente vacío (sin rutas ni tiendas).
  const opcionesBase = PLANTILLA_ESTADO.dias.map(function (d) {
    return '<option value="' + escapeAttr(d) + '">' + escapeHtml(d) + '</option>';
  }).join('') +
    ((PLANTILLA_ESTADO.especiales || []).length ? '<option value="' + BASE_OTRO_ESPECIAL_ + '">CONTEO ESPECIAL</option>' : '') +
    '<option value="">VACÍO (sin rutas)</option>';

  document.getElementById('modal-box').classList.remove('ancho', 'medio', 'peligro', 'usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Nuevo conteo especial';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-campo">' +
      '<label>Fecha del conteo especial</label>' +
      '<input type="date" id="modal-especial-fecha" min="' + manana + '">' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label>Empezar desde</label>' +
      '<select id="modal-especial-base">' + opcionesBase + '</select>' +
    '</div>' +
    '<div class="modal-campo" id="modal-especial-copiar-campo" style="display:none;">' +
      '<label>Conteo especial a copiar</label>' +
      '<button type="button" class="copiar-esp-btn" id="modal-especial-copiar" aria-haspopup="true" aria-expanded="false"></button>' +
    '</div>' +
    '<div class="modal-campo modal-campo-ayuda-sola"><span class="modal-campo-ayuda" id="modal-especial-ayuda"></span></div>' +
    '<div class="modal-campo-ayuda" id="modal-especial-error" style="display:none;color:var(--danger);"></div>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Crear</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    sup: 'Rutas y tiendas',
    listo: function () {
      if (!inputFecha.value) return 'Elige la fecha';
      const mal = problemaFecha();
      if (mal) return mal;
      return !(selectBase.value === BASE_OTRO_ESPECIAL_ && !especialACopiar) || 'Elige qué conteo especial quieres copiar';
    }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;

  const inputFecha = document.getElementById('modal-especial-fecha');
  const selectBase = document.getElementById('modal-especial-base');
  const errorEl = document.getElementById('modal-especial-error');
  // Mientras no se elija el día a mano, se propone el que le toca a la fecha.
  let baseElegidaAMano = false;
  const ayudaEl = document.getElementById('modal-especial-ayuda');
  const campoCopiar = document.getElementById('modal-especial-copiar-campo');
  function actualizarAyuda() {
    const deEspecial = selectBase.value === BASE_OTRO_ESPECIAL_;
    campoCopiar.style.display = deEspecial ? '' : 'none';
    ayudaEl.textContent = deEspecial
      ? 'Se copia todo lo de ese día: rutas, tiendas, límites, grupos, casillas, bloqueos, salidas dobles, cambios y notas. Los palets contados no. El conteo especial que copias no se toca.'
      : selectBase.value
      ? 'Se copian todas sus rutas, tiendas, límites, grupos, notas de carga y casillas. Después lo cambias aquí como quieras, sin tocar el día normal.'
      : 'Se crea sin ninguna ruta: luego las añades con "Añadir ruta nueva".';
  }
  actualizarAyuda();
  selectBase.onchange = function () { baseElegidaAMano = true; errorEl.style.display = 'none'; actualizarAyuda(); };
  const btnCopiar = document.getElementById('modal-especial-copiar');
  let especialACopiar = ''; // nombre del conteo especial elegido
  let cerrarMenuCopiar = null;
  function pintarBtnCopiar() {
    const e = especialPlantilla_(especialACopiar);
    btnCopiar.classList.toggle('sin-elegir', !e);
    btnCopiar.innerHTML = '<span>' + escapeHtml(e ? textoConteoEspecial_(e) : 'Elige un conteo especial…') + '</span>' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  }
  pintarBtnCopiar();
  btnCopiar.onclick = function () {
    if (btnCopiar.classList.contains('abierto')) { cerrarMenuCopiar(); return; }
    cerrarMenuCopiar = abrirMenuCopiarEspecial_(btnCopiar, especialACopiar, function (nombre) {
      especialACopiar = nombre;
      errorEl.style.display = 'none';
      pintarBtnCopiar();
    });
  };
  // Día del que se copia: LUNES..DOMINGO, el conteo especial elegido o '' (vacío).
  function baseElegida() {
    return selectBase.value === BASE_OTRO_ESPECIAL_ ? especialACopiar : selectBase.value;
  }
  function problemaFecha() {
    const f = inputFecha.value;
    if (f && f < manana) return 'El conteo especial tiene que ser para una fecha a partir de mañana.';
    return (PLANTILLA_ESTADO.especiales || []).some(function (e) { return e.fecha === f; }) ? 'Ya hay un conteo especial para esa fecha.' : '';
  }
  inputFecha.onchange = function () {
    errorEl.style.display = 'none';
    if (problemaFecha()) mostrarError(problemaFecha());
    if (!baseElegidaAMano && inputFecha.value) {
      const d = diaNormalDeFecha_(inputFecha.value);
      if (PLANTILLA_ESTADO.dias.indexOf(d) !== -1) { selectBase.value = d; actualizarAyuda(); }
    }
  };

  function mostrarError(texto) {
    errorEl.textContent = texto;
    errorEl.style.display = 'block';
  }

  const btnCrear = document.getElementById('modal-confirm-btn');
  btnCrear.onclick = function () {
    const fecha = inputFecha.value;
    if (!fecha) { mostrarError('Elige la fecha del conteo especial.'); inputFecha.focus(); return; }
    if (fecha < manana) { mostrarError('El conteo especial tiene que ser para una fecha a partir de mañana.'); return; }
    if ((PLANTILLA_ESTADO.especiales || []).some(function (e) { return e.fecha === fecha; })) {
      mostrarError('Ya hay un conteo especial para esa fecha.');
      return;
    }
    // Sin esto, se crearía vacío.
    if (selectBase.value === BASE_OTRO_ESPECIAL_ && !especialACopiar) {
      mostrarError('Elige qué conteo especial quieres copiar.');
      btnCopiar.focus();
      return;
    }
    const base = baseElegida();
    btnCrear.disabled = true;
    btnCrear.textContent = 'Comprobando…';
    // Antes de crearlo: si ese día ya tiene notas, bloqueos o cambios, se
    // avisa y se elige qué hacer con ellos (si no, se quedarían colgados del
    // día normal y no se verían en el conteo especial).
    llamarApi_('getAnotacionesDiaEspecial', [fecha, base])
      .then(function (info) {
        if (info && Number(info.total) > 0) {
          pedirQueHacerConAnotacionesEspecial_(fecha, base, info, crear, function () {
            btnCrear.disabled = false;
            btnCrear.textContent = 'Crear';
          });
        } else {
          crear(null);
        }
      })
      .catch(function (err) {
        btnCrear.disabled = false;
        btnCrear.textContent = 'Crear';
        mostrarError((err && err.message) ? err.message : 'No se ha podido comprobar ese día.');
      });
  };

  function crear(anotaciones) {
    const fecha = inputFecha.value;
    const btn = document.getElementById('modal-confirm-btn');
    const textoBtn = anotaciones ? (btn ? btn.textContent : 'Crear') : 'Crear';
    if (btn) { btn.disabled = true; btn.textContent = 'Creando…'; }
    llamarApi_('crearDiaEspecial', [fecha, baseElegida(), anotaciones])
      .then(function (res) {
        cerrarModal();
        const nP = (res && res.pasadas) || 0;
        const nB = (res && res.borradas) || 0;
        mostrarToast('Conteo especial creado' +
          (anotaciones === 'pasar' ? ' · ' + nP + (nP === 1 ? ' anotación pasada' : ' anotaciones pasadas') + (nB ? ' (' + nB + ' sin sitio, borradas)' : '') : '') +
          (anotaciones === 'borrar' ? ' · ' + nB + (nB === 1 ? ' anotación borrada' : ' anotaciones borradas') : ''));
        if (res && res.nombre && PL_BLOQ.mio && PL_BLOQ.mio !== res.nombre) plSoltar_(true);
        PLANTILLA_ESTADO.dia = res && res.nombre ? res.nombre : PLANTILLA_ESTADO.dia;
        return llamarApi_('getDiasEspeciales', []).then(function (lista) {
          PLANTILLA_ESTADO.especiales = lista || [];
          pintarDiasPlantilla_();
          cargarPlantilla_();
        });
      })
      .catch(function (err) {
        const b = document.getElementById('modal-confirm-btn');
        if (b) { b.disabled = false; b.textContent = textoBtn; }
        const bb = document.getElementById('modal-borrar-anot-btn');
        if (bb) bb.disabled = false;
        mostrarErrorServidor(err);
      });
  }
  setTimeout(function () { inputFecha.focus(); }, 50);
}

/** El día del conteo especial ya tiene anotaciones: se enseña qué hay y se
 *  elige entre pasarlas al conteo especial, borrarlas o cancelar.
 *  onElegir('pasar' | 'borrar') crea el conteo; onCancelar vuelve atrás. */
function pedirQueHacerConAnotacionesEspecial_(fecha, diaBase, info, onElegir, onCancelar) {
  const n = function (k) { return Number(info[k]) || 0; };
  const lineas = [];
  const add = function (k, uno, varios) { if (n(k)) lineas.push(n(k) + ' ' + (n(k) === 1 ? uno : varios)); };
  add('notas', 'nota de agrupación', 'notas de agrupación');
  add('bloqueos', 'bloqueo de conteo', 'bloqueos de conteo');
  add('cambios', 'cambio puntual', 'cambios puntuales');
  add('tiendasPuntuales', 'tienda puntual', 'tiendas puntuales');
  add('forzados', 'palet forzado', 'palets forzados');
  add('agrupacionesPuntuales', 'agrupación puntual', 'agrupaciones puntuales');
  add('gruposPuntuales', 'agrupación con grupos de palets puntuales', 'agrupaciones con grupos de palets puntuales');
  const sin = n('sinSitio');

  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-title').textContent = 'Ese día ya tiene anotaciones';
  const custom = document.getElementById('modal-custom');
  custom.innerHTML =
    '<p class="confirm-puntual-intro">El <b>' + escapeHtml(formatearFechaLarga(fecha)) + '</b> ya tiene:</p>' +
    '<ul class="confirm-puntual-lista">' + lineas.map(function (l) { return '<li>' + escapeHtml(l) + '</li>'; }).join('') + '</ul>' +
    '<p>Están puestas sobre la plantilla normal de ' + escapeHtml(diaNormalDeFecha_(fecha)) + '. Si creas el conteo especial sin hacer nada, <b>dejarían de verse</b>. ¿Qué quieres hacer con ellas?</p>' +
    (sin
      ? '<p class="confirm-puntual-nota" style="color:var(--danger);font-weight:600;">' + sin + (sin === 1 ? ' no tiene' : ' no tienen') +
        ' sitio en el conteo especial (esa agrupación o tienda no está en ' + escapeHtml(diaBase || 'un conteo vacío') + '): si las pasas, ' + (sin === 1 ? 'esa se borrará' : 'esas se borrarán') + '.</p>'
      : '') +
    '<p class="confirm-puntual-nota">Las notas del día (las generales) no cambian: se siguen viendo igual.</p>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm danger" id="modal-borrar-anot-btn">Borrarlas</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Pasarlas al conteo especial</button>';
  document.getElementById('modal-cancel-btn').onclick = function () { cerrarModal(); if (onCancelar) onCancelar(); };
  document.getElementById('modal-borrar-anot-btn').onclick = function () {
    document.getElementById('modal-borrar-anot-btn').disabled = true;
    onElegir('borrar');
  };
  document.getElementById('modal-confirm-btn').onclick = function () {
    document.getElementById('modal-borrar-anot-btn').disabled = true;
    onElegir('pasar');
  };
}

function confirmarEliminarDiaEspecial_(nombre) {
  const e = especialPlantilla_(nombre);
  if (!e) return;
  appConfirmDeslizando({
    titulo: 'Eliminar conteo especial',
    texto: '¿Seguro que quieres eliminar el conteo especial del ' + formatearFechaLarga(e.fecha) + '? Ese día volverá a usar la plantilla normal de ' + diaNormalDeFecha_(e.fecha) + '.',
    onConfirmar: function () {
      llamarApi_('eliminarDiaEspecial', [nombre])
        .then(function () {
          mostrarToast('Conteo especial eliminado');
          if (PL_BLOQ.mio === nombre) plSoltar_(true);
          PLANTILLA_ESTADO.especiales = (PLANTILLA_ESTADO.especiales || []).filter(function (x) { return x.nombre !== nombre; });
          PLANTILLA_ESTADO.dia = null;
          PLANTILLA_ESTADO.secciones = [];
          pintarDiasPlantilla_();
          const listaEl = document.getElementById('plantilla-lista');
          if (listaEl) listaEl.innerHTML = '<div class="festivos-vacio">Elige un día arriba para ver y editar sus rutas.</div>';
        })
        .catch(mostrarErrorServidor);
    }
  });
}

/** HTML del buscador de "Rutas y tiendas": uno solo para agrupaciones y
 *  tiendas. Vive en la fila de días (misma línea que LUNES/MARTES...), que
 *  es "sticky", así que se mantiene visible al hacer scroll. Busca SOLO
 *  dentro del día seleccionado. */
function buscadoresPlantillaHtml_() {
  return (
    '<div class="plantilla-buscadores">' +
      buscadorInputPlantillaHtml_('plantilla-buscador-wrap', 'plantilla-buscador-input', 'plantilla-buscador-resultados', 'Buscar agrupación o tienda…') +
    '</div>'
  );
}

function buscadorInputPlantillaHtml_(wrapId, inputId, resultadosId, placeholder) {
  return (
    '<div class="plantilla-buscador-wrap" id="' + wrapId + '">' +
      '<div class="plantilla-buscador">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>' +
        '<input type="text" id="' + inputId + '" placeholder="' + escapeAttr(placeholder) + '" autocomplete="off">' +
      '</div>' +
      '<div class="plantilla-buscador-resultados" id="' + resultadosId + '" style="display:none;"></div>' +
    '</div>'
  );
}

function cargarPlantilla_(opts) {
  if (ESTADO.vista !== 'configuracion' || ESTADO_CONFIG.seccionActiva !== 'plantilla') return;
  const listaEl = document.getElementById('plantilla-lista');
  if (!listaEl || !PLANTILLA_ESTADO.dia) return;
  // "silencioso": para acciones que insertan/mueven filas (el backend es
  // quien decide la fila exacta, así que hace falta volver a pedir los
  // datos), pero sin el loader ni el salto de scroll de una recarga
  // normal -- se mantiene el contenido anterior visible hasta que llega
  // la respuesta, y se restaura la posición de scroll al terminar.
  const silencioso = opts && opts.silencioso;
  // En el PC se desplaza la ventana; en el móvil, el contenido (main).
  const scroller = contenedorScrollPlantilla_(listaEl);
  const scrollY = scroller === window ? window.scrollY : scroller.scrollTop;
  if (!silencioso) listaEl.innerHTML = '<div class="loader"><span class="spinner-navy"></span><div>Cargando…</div></div>';
  // En un conteo especial se traen también los cambios puntuales de esa
  // fecha, para marcarlos en la lista (si falla, se pinta igual sin ellos).
  const diaPedido = PLANTILLA_ESTADO.dia;
  Promise.all([
    llamarApi_('getPlantillaDia', [diaPedido]),
    especialPlantilla_(diaPedido)
      ? llamarApi_('getCambiosPuntualesDiaEspecial', [diaPedido]).catch(function () { return []; })
      : Promise.resolve([]),
    // Palets "en espera" de agrupaciones eliminadas (si falla, se pinta igual).
    llamarApi_('getConteosEnEspera', [diaPedido]).catch(function () { return []; }),
    // Rutas con FACTURAR activo (si falla, el interruptor sale apagado).
    llamarApi_('getRutasFacturar', [diaPedido]).catch(function () { return []; })
  ])
    .then(function (res) {
      const resultado = res[0];
      if (ESTADO.vista !== 'configuracion' || ESTADO_CONFIG.seccionActiva !== 'plantilla') return;
      if (PLANTILLA_ESTADO.dia !== diaPedido) return; // se cambió de día mientras cargaba
      PLANTILLA_ESTADO.secciones = (resultado && resultado.secciones) || [];
      PLANTILLA_ESTADO.puntuales = res[1] || [];
      PLANTILLA_ESTADO.enEspera = res[2] || [];
      const rutasFacturar = res[3] || [];
      PLANTILLA_ESTADO.secciones.forEach(function (s) { s.tieneFacturar = rutasFacturar.indexOf(s.nombre) !== -1; });
      pintarPlantilla_();
      if (silencioso) {
        if (scroller === window) window.scrollTo(0, scrollY); else scroller.scrollTop = scrollY;
      }
    })
    .catch(function (err) {
      document.body.classList.remove('plantilla-guardando-orden');
      listaEl.innerHTML = '<div class="festivos-vacio">No se ha podido cargar la plantilla de este día.</div>';
      mostrarErrorServidor(err);
    });
}

function botonAnadirRutaPlantillaHtml_() {
  return '<button type="button" class="btn-anadir-obs plantilla-anadir-ruta" id="btn-plantilla-anadir-ruta">' +
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>' +
    'Añadir ruta nueva</button>';
}

/** Quita acentos y pasa a minúsculas para que la búsqueda de agrupación/
 *  tienda no distinga "islazul" de "Islazul" ni de "íslazul". */
function normalizarBusquedaPlantilla_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** true si ya hay un listener global (en document) para cerrar los
 *  desplegables de los buscadores al hacer click fuera. Se pone a true la
 *  primera vez y no se vuelve a añadir, para no acumular listeners cada
 *  vez que se repinta la fila de días (pintarDiasPlantilla_ se llama en
 *  cada cambio de día). */
let PLANTILLA_BUSCADORES_CLICK_GLOBAL_LISTO_ = false;

/** Al hacer click fuera de un buscador (agrupación o tienda), cierra SOLO
 *  su propio desplegable de resultados (el otro buscador no se ve
 *  afectado si el click fue dentro de él). */
function cerrarDesplegablesBuscadorPlantilla_(ev) {
  document.querySelectorAll('.plantilla-buscador-wrap').forEach(function (wrap) {
    if (wrap.contains(ev.target)) return;
    const res = wrap.querySelector('.plantilla-buscador-resultados');
    if (res) res.style.display = 'none';
  });
}

/** Engancha ambos buscadores de "Rutas y tiendas" (agrupación y tienda) de
 *  la fila de días: cada uno filtra SOLO entre lo que hay en el día
 *  seleccionado (PLANTILLA_ESTADO.secciones). Se vuelve a llamar cada vez
 *  que se repinta la fila de días, porque los inputs se recrean enteros al
 *  cambiar de día. */
function inicializarBuscadoresPlantilla_() {
  if (!PLANTILLA_BUSCADORES_CLICK_GLOBAL_LISTO_) {
    PLANTILLA_BUSCADORES_CLICK_GLOBAL_LISTO_ = true;
    document.addEventListener('click', cerrarDesplegablesBuscadorPlantilla_);
  }

  // Un solo buscador: primero las agrupaciones que coinciden y debajo las
  // tiendas (con su agrupación a la derecha).
  inicializarBuscadorGenericoPlantilla_('plantilla-buscador-input', 'plantilla-buscador-resultados', function (q) {
    const agrupaciones = PLANTILLA_ESTADO.secciones
      .filter(function (s) { return normalizarBusquedaPlantilla_(s.nombre).indexOf(q) !== -1; })
      .slice(0, 6);
    const encontradas = [];
    PLANTILLA_ESTADO.secciones.forEach(function (s) {
      s.tiendas.forEach(function (t) {
        if (normalizarBusquedaPlantilla_(t.nombre).indexOf(q) === -1) return;
        // Conteo especial con cambio puntual: se lleva a la agrupación por
        // la que sale ese día (en "doble salida", a las dos).
        const p = (PLANTILLA_ESTADO.puntuales || []).find(function (x) { return x.origen === s.nombre && x.tienda === t.nombre; });
        if (p) {
          encontradas.push({ tienda: t, ruta: p.destino, puntualId: p.id });
          if (p.modo !== 'doble') return;
        }
        encontradas.push({ tienda: t, ruta: s.nombre });
      });
    });
    return { agrupaciones: agrupaciones, tiendas: encontradas.slice(0, 8) };
  }, pintarResultadosBuscadorPlantilla_);
}

/** Base común de un buscador con desplegable: al escribir, filtra con
 *  filtroFn(texto normalizado) y pinta el resultado con pintarFn(items,
 *  resultadosEl). Vacío de texto = desplegable cerrado. */
function inicializarBuscadorGenericoPlantilla_(inputId, resultadosId, filtroFn, pintarFn) {
  const input = document.getElementById(inputId);
  const resultadosEl = document.getElementById(resultadosId);
  if (!input || !resultadosEl) return;

  input.addEventListener('input', function () {
    const q = normalizarBusquedaPlantilla_(input.value.trim());
    if (!q) {
      resultadosEl.style.display = 'none';
      resultadosEl.innerHTML = '';
      return;
    }
    pintarFn(filtroFn(q), resultadosEl);
  });

  input.addEventListener('focus', function () {
    if (input.value.trim() && resultadosEl.innerHTML) resultadosEl.style.display = 'block';
  });
}

/** Pinta el desplegable del buscador único de "Rutas y tiendas":
 *  agrupaciones (con su nº de tiendas) y debajo tiendas (con su ruta).
 *  res: { agrupaciones: [...secciones], tiendas: [{ tienda, ruta, puntualId }] } */
function pintarResultadosBuscadorPlantilla_(res, resultadosEl) {
  const secciones = res.agrupaciones || [];
  const encontradas = res.tiendas || [];
  if (!secciones.length && !encontradas.length) {
    resultadosEl.innerHTML = '<div class="plantilla-buscador-vacio">Sin coincidencias.</div>';
    resultadosEl.style.display = 'block';
    return;
  }
  const htmlAgrupaciones = secciones.map(function (s) {
    const titulo = parsearNombreAgrupacion(s.nombre).titulo;
    return '<button type="button" class="plantilla-buscador-item" data-ruta="' + escapeAttr(s.nombre) + '">' +
      '<span class="nombre">' + escapeHtml(titulo) + '</span>' +
      '<span class="dia-tag">' + s.tiendas.length + (s.tiendas.length === 1 ? ' tienda' : ' tiendas') + '</span>' +
    '</button>';
  }).join('');
  const htmlTiendas = encontradas.map(function (it) {
    const tituloRuta = parsearNombreAgrupacion(it.ruta).titulo;
    return '<button type="button" class="plantilla-buscador-item" data-tienda-row="' + it.tienda.row + '"' + (it.puntualId ? ' data-puntual-id="' + escapeAttr(it.puntualId) + '"' : '') + '>' +
      '<span class="nombre">' + escapeHtml(it.tienda.nombre) + '</span>' +
      '<span class="dia-tag">' + escapeHtml(tituloRuta) + (it.puntualId ? ' · puntual' : '') + '</span>' +
    '</button>';
  }).join('');
  resultadosEl.innerHTML =
    (htmlAgrupaciones ? '<div class="plantilla-buscador-grupo">Agrupaciones</div>' + htmlAgrupaciones : '') +
    (htmlTiendas ? '<div class="plantilla-buscador-grupo">Tiendas</div>' + htmlTiendas : '');
  resultadosEl.style.display = 'block';
  resultadosEl.querySelectorAll('.plantilla-buscador-item').forEach(function (btn) {
    btn.onclick = function () {
      const ruta = btn.getAttribute('data-ruta');
      if (ruta) { irAAgrupacionPlantilla_(ruta, resultadosEl); return; }
      const puntualId = btn.getAttribute('data-puntual-id');
      if (puntualId) {
        resultadosEl.style.display = 'none';
        const input = document.getElementById('plantilla-buscador-input');
        if (input) { input.value = ''; input.blur(); }
        resaltarFilaPlantilla_(document.querySelector('.plantilla-tienda[data-puntual-id="' + CSS.escape(puntualId) + '"]'));
        return;
      }
      irATiendaPlantilla_(Number(btn.getAttribute('data-tienda-row')), resultadosEl);
    };
  });
}

/** Al pinchar una agrupación del buscador: como siempre es del día activo,
 *  basta con cerrar su desplegable, vaciar el input y hacer scroll + resaltado. */
function irAAgrupacionPlantilla_(nombreRuta, resultadosEl) {
  resultadosEl.style.display = 'none';
  const input = document.getElementById('plantilla-buscador-input');
  if (input) { input.value = ''; input.blur(); }
  resaltarRutaPlantilla_(nombreRuta);
}

/** Igual que irAAgrupacionPlantilla_ pero para una tienda concreta (por su
 *  "row" físico, único dentro del día). */
function irATiendaPlantilla_(row, resultadosEl) {
  resultadosEl.style.display = 'none';
  const input = document.getElementById('plantilla-buscador-input');
  if (input) { input.value = ''; input.blur(); }
  resaltarTiendaPlantilla_(row);
}

/** Hace scroll hasta la ruta indicada (por su nombre exacto) dentro de
 *  "Rutas y tiendas" y la resalta un momento para que se note cuál es. */
function resaltarRutaPlantilla_(nombreRuta) {
  const el = document.querySelector('.plantilla-ruta[data-ruta-nombre="' + CSS.escape(nombreRuta) + '"]');
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('plantilla-ruta-resaltada');
  setTimeout(function () { el.classList.remove('plantilla-ruta-resaltada'); }, 2200);
}

/** Hace scroll hasta la tienda indicada (por su "row" físico) dentro de
 *  "Rutas y tiendas" y la resalta un momento para que se note cuál es. */
function resaltarTiendaPlantilla_(row) {
  resaltarFilaPlantilla_(document.querySelector('.plantilla-tienda[data-tienda-row="' + row + '"]'));
}

/** Scroll + resaltado de una fila de tienda ya localizada. */
function resaltarFilaPlantilla_(el) {
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('plantilla-tienda-resaltada');
  setTimeout(function () { el.classList.remove('plantilla-tienda-resaltada'); }, 2200);
}



/** Si el nombre de una tienda sigue el formato estándar "NNN - NOMBRE"
 *  (3 dígitos, guion, nombre), lo separa en { numero, resto } para poder
 *  editarlo con los mismos dos campos que "Añadir tienda" (evita volver a
 *  mezclar formatos al editar). Las pocas tiendas antiguas que no siguen
 *  ese formato (p.ej. sin número) devuelven null y se editan como texto
 *  libre, igual que siempre. */
function dividirNombreTiendaPlantilla_(nombre) {
  const m = String(nombre || '').match(/^(\d{3})\s*-\s*(.*)$/);
  return m ? { numero: m[1], resto: m[2] } : null;
}

/** Botón pequeño "60"/"PTA"/"CART." para bloquear (poner "NO") o
 *  desbloquear la casilla correspondiente de una tienda, desde "Rutas y
 *  tiendas". campo: 'c60' | 'pta' | 'cart'. Visible para todos (para que
 *  el usuario normal vea qué está bloqueado), pero solo pulsable si es
 *  admin. */
// Campo de la casilla -> propiedad de la tienda (plantilla) con su bloqueo.
// Las de SOBRESTOCK (sobrestock60 / sobrestockPta / sobrestockCart) se
// bloquean igual que las naves: en el conteo salen "NO".
const CLAVE_BLOQUEO_PLANTILLA_ = {
  c60: 'bloqueo60', pta: 'bloqueoPta', cart: 'bloqueoCart',
  sobrestock60: 'bloqueoSob60', sobrestockPta: 'bloqueoSobPta', sobrestockCart: 'bloqueoSobCart'
};

function botonBloqueoPlantillaHtml_(t, campo, etiqueta) {
  const bloqueado = !!t[CLAVE_BLOQUEO_PLANTILLA_[campo]];
  const esSob = campo.indexOf('sobrestock') === 0;
  const nombre = esSob ? 'Sobrestock ' + etiqueta : etiqueta;
  const titulo = bloqueado
    ? nombre + ' bloqueado para esta tienda (sale "NO" en el conteo). Pulsa para desbloquear'
    : nombre + (esSob ? ' permitido' : ' carga') + ' para esta tienda. Pulsa para bloquear' + (esSob ? 'lo' : 'la') + ' en los conteos';
  const candado = bloqueado
    ? '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
    : '';
  return '<button type="button" class="plantilla-tienda-bloqueo' + (bloqueado ? ' activo' : '') + '" data-bloqueo-row="' + t.row + '" data-bloqueo-campo="' + campo + '" data-bloqueo-activo="' + (bloqueado ? '1' : '0') + '" title="' + titulo + '"' + (puedeEditarPlantilla_() ? '' : ' disabled') + '>' + candado + etiqueta + '</button>';
}

/** Bloqueos del SOBRESTOCK de la tienda (SOBR. 60 / PTA / CART.), aparte
 *  de los de las naves. Solo salen si la ruta tiene la casilla SOBRESTOCK. */
function bloqueosSobrestockPlantillaHtml_(t) {
  return '<span class="plantilla-tienda-bloqueos-sob" title="Bloquear el sobrestock de una nave en esta tienda (sale &quot;NO&quot; en el conteo)">' +
    '<span class="plantilla-tienda-bloqueos-sob-label">SOBR.</span>' +
    botonBloqueoPlantillaHtml_(t, 'sobrestock60', '60') +
    botonBloqueoPlantillaHtml_(t, 'sobrestockPta', 'PTA') +
    botonBloqueoPlantillaHtml_(t, 'sobrestockCart', 'CART.') +
  '</span>';
}

/** Franja bajo la cabecera de cada ruta con los interruptores de la
 *  ruta (PESO, C.EXPRESS, SOBRESTOCK, VIERNES, DOMINGO, PDF ESPECIAL).
 *  Antes iban mezclados con los botones de acción (Orden retirada,
 *  Grupos de palets, Añadir tienda); ahora van aparte, con un check
 *  cuando están activos. Sin permiso de edición se ven, pero no se pulsan. */
function opcionesRutaPlantillaHtml_(s) {
  const editable = puedeEditarPlantilla_();
  const nombre = escapeAttr(s.nombre);
  const check = '<svg class="chk" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  const chip = function (clase, atributo, activo, etiqueta, tituloOn, tituloOff) {
    return '<button type="button" class="plantilla-chip ' + clase + (activo ? ' activo' : '') + '" data-toggle-' + atributo + '="' + nombre + '" data-' + atributo + '-activo="' + (activo ? '1' : '0') + '" title="' + escapeAttr(activo ? tituloOn : tituloOff) + '"' + (editable ? '' : ' disabled') + '>' +
      (activo ? check : '') + etiqueta + '</button>';
  };
  return '<div class="plantilla-ruta-opciones">' +
    '<span class="plantilla-ruta-opciones-label">Activar en esta ruta:</span>' +
    chip('chip-azul', 'peso', s.tienePeso, 'PESO', 'Quitar la casilla PESO de esta ruta', 'Activar la casilla PESO en el conteo de esta ruta') +
    chip('chip-azul', 'cexpress', s.tieneCExpress, 'C.EXPRESS', 'Quitar la casilla C.EXPRESS de esta ruta', 'Activar la casilla C.EXPRESS en el conteo de esta ruta') +
    chip('chip-azul', 'sobrestock', s.tieneSobrestock, 'SOBRESTOCK', 'Quitar la casilla SOBRESTOCK de esta ruta', 'Activar la casilla SOBRESTOCK en el conteo de esta ruta') +
    chip('chip-viernes', 'viernes', s.tieneViernes, 'VIERNES', 'Quitar la casilla VIERNES de esta ruta', 'Activar la casilla VIERNES en el conteo de esta ruta (suma al total de la tienda, no a la carga)') +
    chip('chip-domingo', 'domingo', s.tieneCasillaDomingo, 'DOMINGO', 'Quitar la casilla DOMINGO de esta ruta', 'Activar la casilla DOMINGO en el conteo de esta ruta (suma al total de la tienda, no a la carga)') +
    chip('chip-azul', 'pdfespecial', s.tienePdfEspecial, 'PDF ESPECIAL', 'Quitar el PDF ESPECIAL de esta ruta', 'Activar el PDF ESPECIAL para esta ruta') +
    // FACTURAR: opción «Facturar» en el sobre del conteo (email aparte a
    // contabilidad). El estado viene de get_rutas_facturar (ver cargarPlantilla_).
    chip('chip-facturar', 'facturar', s.tieneFacturar, 'FACTURAR', 'Quitar la opción Facturar de esta ruta', 'Activar la opción Facturar (en el sobre del conteo) para esta ruta') +
  '</div>';
}

/** Fila de títulos encima de las tiendas de una ruta, para que se sepa
 *  qué es cada número (límite de palets y número de tienda) y qué
 *  significan los colores de los botones de nave. */
function cabeceraTiendasPlantillaHtml_() {
  return '<div class="plantilla-tiendas-cabecera">' +
    (puedeEditarPlantilla_() ? '<input type="checkbox" class="pl-sel-chk" data-sel-ruta title="Marcar o desmarcar todas las tiendas de esta ruta" aria-label="Marcar todas las tiendas de esta ruta">' : '') +
    '<span class="plantilla-tienda-asa-hueco"></span>' +
    '<span class="col-lim">Límite palets</span>' +
    '<span class="col-num">Nº tienda</span>' +
    '<span class="col-nombre">Tienda</span>' +
    '<span class="col-leyenda">Naves: <i class="ley-carga"></i>carga <i class="ley-bloq"></i>bloqueada (pulsa para cambiar)</span>' +
  '</div>';
}

function pintarPlantilla_() {
  refrescarBotonReordenarHora_();
  const listaEl = document.getElementById('plantilla-lista');
  document.body.classList.remove('plantilla-guardando-orden');
  if (!listaEl) return;
  // Igual que Configuración agencias: la cabecera (título, días, buscador)
  // se queda fija y solo se desplaza la lista de agrupaciones, en su caja
  // con scroll propio (#plantilla-lista).
  ajustarAlturaListaScrollable_('plantilla-lista');

  if (!PLANTILLA_ESTADO.secciones.length) {
    listaEl.innerHTML = avisoConteosEnEsperaHtml_() + '<div class="festivos-vacio">Sin rutas configuradas para este día.</div>';
    engancharAvisoConteosEnEspera_();
    engancharSeleccionPlantilla_(listaEl);
    return;
  }

  listaEl.innerHTML = avisoConteosEnEsperaHtml_() + PLANTILLA_ESTADO.secciones.map(function (s, si) {
    let piezasTiendas = [];
    // Tiendas que ese día ENTRAN en esta agrupación por un cambio puntual
    // (solo en conteos especiales). Se intercalan entre las tiendas según
    // su posición (p.pos = cuántas tiendas de aquí van antes).
    const puntualesEntran = (PLANTILLA_ESTADO.puntuales || []).filter(function (p) { return p.destino === s.nombre; });
    const puntualesPorGrupo = {};
    puntualesEntran.forEach(function (p) { if (p.grupoId) puntualesPorGrupo[p.grupoId] = (puntualesPorGrupo[p.grupoId] || 0) + 1; });
    s.tiendas.forEach(function (t, ti) {
      const idSeguro = 'pt' + si + '_' + ti;
      const tieneNota = !!t.nota;

      // Tienda repetida en esta misma ruta (conteo especial): se enseña sin
      // la marca " (2ª)" y con la etiqueta morada «Repetida · 2ª».
      const vueltaRep = vueltaTiendaRepetida(t.nombre);
      const nombreSinRep = quitarMarcaRepetida(t.nombre);
      const partesNombre = dividirNombreTiendaPlantilla_(nombreSinRep);
      const repetidaHtml = vueltaRep
        ? '<span class="plantilla-tienda-repetida-badge" title="Esta tienda ya sale antes en esta misma ruta">' + svgTiendaRepetida_(11) + 'Repetida · ' + vueltaRep + 'ª</span>' +
          '<span class="plantilla-tienda-repetida-txt">Solo este día · ya sale antes en esta ruta</span>'
        : '';
      const camposNombreHtml = (partesNombre
        ? '<span class="numero" title="Número de tienda">' + escapeHtml(partesNombre.numero) + '</span>' +
          '<span class="nombre" title="Nombre de la tienda">' + escapeHtml(partesNombre.resto) + '</span>'
        : '<span class="nombre" title="Nombre de la tienda">' + escapeHtml(nombreSinRep) + '</span>') + repetidaHtml;

      const notaLineaHtml = tieneNota
        ? '<div class="plantilla-tienda-notatxt" title="' + (t.notaGrupoId ? 'Grupo de palets' : 'Comentario de la tienda') + '">' +
            '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41 11 3.83A2 2 0 0 0 9.59 3.24L3 3v6.59a2 2 0 0 0 .59 1.41l9.58 9.58a2 2 0 0 0 2.83 0l4.59-4.59a2 2 0 0 0 0-2.83z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>' +
            '<span>' + escapeHtml(t.nota) + '</span>' +
            (t.notaGrupoId
              ? '<span class="plantilla-tienda-notatxt-extra">' + (t.notaGrupoTipo === 'total' ? 'total' : ('máx ' + (t.notaLimite != null ? t.notaLimite : '?'))) + ' · ' + ((t.notaNumFilas || 1) + (puntualesPorGrupo[t.notaGrupoId] || 0)) + ' tiendas</span>'
              : '') +
          '</div>'
        : '';

      // Conteo especial: esta tienda sale ese día por otra agrupación
      // (cambio puntual hecho desde "Añadir tienda" o desde Bloqueo y cambios).
      const puntualSale = (PLANTILLA_ESTADO.puntuales || []).find(function (p) {
        return p.origen === s.nombre && p.tienda === t.nombre;
      });
      const puntualSaleHtml = puntualSale
        ? '<div class="plantilla-tienda-puntual-txt">' +
            (puntualSale.modo === 'doble'
              ? 'Este día también sale por <b>' + escapeHtml(parsearNombreAgrupacion(puntualSale.destino).titulo) + '</b> (doble salida)'
              : 'Este día sale por <b>' + escapeHtml(parsearNombreAgrupacion(puntualSale.destino).titulo) + '</b> (cambio puntual)') +
          '</div>'
        : '';

      piezasTiendas.push(
        '<div class="plantilla-tienda' + (ti === 0 ? ' primera' : '') + (tieneNota ? ' con-nota' : '') + (puntualSale ? (puntualSale.modo === 'doble' ? ' sale-puntual doble' : ' sale-puntual') : '') + (vueltaRep ? ' repetida' : '') + '" data-tienda-row="' + t.row + '">' +
          (puedeEditarPlantilla_() ? '<input type="checkbox" class="pl-sel-chk" data-sel-tienda="' + escapeAttr(t.nombre) + '" title="Marcar para eliminar o mover varias a la vez" aria-label="Marcar ' + escapeAttr(t.nombre) + '">' : '') +
          // Asa para arrastrar la tienda dentro de su ruta (sustituye a las
          // antiguas flechas subir/bajar). Solo con permiso de plantilla.
          (puedeEditarPlantilla_() && (s.tiendas.length + puntualesEntran.length) > 1
            ? '<span class="plantilla-tienda-asa" data-asa-row="' + t.row + '" title="Arrastrar para cambiar de posición">' +
                '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>' +
              '</span>'
            : '<span class="plantilla-tienda-asa-hueco"></span>') +
          '<span class="lim' + (t.limiteOverride ? ' lim-override' : '') + '" title="' + (t.limiteOverride ? 'Límite propio de este día (distinto del general de Configuración tiendas: ' + escapeAttr(t.limiteGeneral != null ? t.limiteGeneral : 'sin definir') + ')' : 'Límite (el general de Configuración tiendas)') + '">' + escapeHtml(textoLimite_(t.limite)) + '</span>' +
          camposNombreHtml +
          '<div class="plantilla-tienda-bloqueos">' +
            // Si ese día sale por otra agrupación (cambio puntual), los
            // bloqueos 60/PTA/CART. se tocan en la fila de destino.
            ((puntualSale && puntualSale.modo !== 'doble') ? '' :
            (s.tieneViernes ? botonViernesTiendaPlantillaHtml_(t) : '') +
            (s.tieneCasillaDomingo ? botonDomingoTiendaPlantillaHtml_(t) : '') +
            botonBloqueoPlantillaHtml_(t, 'c60', '60') +
            botonBloqueoPlantillaHtml_(t, 'pta', 'PTA') +
            botonBloqueoPlantillaHtml_(t, 'cart', 'CART.') +
            (s.tieneSobrestock ? bloqueosSobrestockPlantillaHtml_(t) : '')) +
          '</div>' +
          '<button type="button" class="plantilla-tienda-nota' + (tieneNota ? ' con-dato' : '') + '" data-nota-fila="' + t.row + '" data-nota-texto="' + escapeAttr(t.nota || '') + '" data-nota-grupo="' + (t.notaGrupoId ? '1' : '0') + '" title="' + (t.notaGrupoId ? 'Pertenece a un grupo de palets: edítalo desde Grupos de palets' : (tieneNota ? 'Editar comentario' : 'Añadir comentario')) + '"' + (puedeEditarPlantilla_() ? '' : ' disabled') + '>' +
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41 11 3.83A2 2 0 0 0 9.59 3.24L3 3v6.59a2 2 0 0 0 .59 1.41l9.58 9.58a2 2 0 0 0 2.83 0l4.59-4.59a2 2 0 0 0 0-2.83z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg></button>' +
          (puedeEditarPlantilla_() ? (
            '<button type="button" class="plantilla-tienda-mover" data-mover-tienda="' + t.row + '" title="Mover a otra agrupación">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/></svg></button>' +
            // Conteo especial: copiar la tienda a otra agrupación ese día
            // (doble salida). Si ya tiene un cambio puntual o una doble
            // salida ese día, no se ofrece (solo puede tener uno).
            ((especialPlantilla_(PLANTILLA_ESTADO.dia) && !puntualSale)
              ? '<button type="button" class="plantilla-tienda-doble" data-doble-tienda="' + t.row + '" title="Doble salida: que esta tienda salga también por otra agrupación este día">' +
                  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg></button>'
              : '') +
            // Conteo especial: repetir la tienda en esta MISMA ruta (otra
            // vuelta). Se añade al final y se coloca arrastrándola.
            (especialPlantilla_(PLANTILLA_ESTADO.dia)
              ? '<button type="button" class="plantilla-tienda-repetir" data-repetir-tienda="' + t.row + '" data-repetir-nombre="' + escapeAttr(nombreSinRep) + '" title="Repetir esta tienda en esta misma ruta (otra vuelta, solo este día)">' +
                  svgTiendaRepetida_(13).replace('stroke-width="2.6"', 'stroke-width="2"') + '</button>'
              : '') +
            '<button type="button" class="plantilla-tienda-editar" data-editar-tienda="' + t.row + '" title="Límite de palets de esta tienda">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg></button>' +
            '<button type="button" class="plantilla-tienda-borrar" data-borrar-tienda="' + t.row + '" title="Eliminar tienda">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>'
          ) : '') +
          notaLineaHtml +
          puntualSaleHtml +
        '</div>'
      );
    });
    const piezasPuntuales = [];
    puntualesEntran.forEach(function (p) {
      const partes = dividirNombreTiendaPlantilla_(p.tienda);
      // La fila real de la tienda (en su agrupación de siempre): de ahí salen
      // su límite y sus bloqueos 60/PTA/CART., que son los que usa Conteos
      // también en la agrupación de destino. Como el conteo especial es solo
      // de esa fecha, bloquear aquí no afecta a ningún otro día.
      const secOrigen = PLANTILLA_ESTADO.secciones.find(function (x) { return x.nombre === p.origen; });
      const tOrigen = secOrigen ? secOrigen.tiendas.find(function (x) { return x.nombre === p.tienda; }) : null;
      const grupoPuntualHtml = p.grupoId
        ? '<div class="plantilla-tienda-notatxt" title="Grupo de palets (solo este día)">' +
            '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41 11 3.83A2 2 0 0 0 9.59 3.24L3 3v6.59a2 2 0 0 0 .59 1.41l9.58 9.58a2 2 0 0 0 2.83 0l4.59-4.59a2 2 0 0 0 0-2.83z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>' +
            '<span>' + escapeHtml(p.grupoTexto || 'Grupo') + '</span>' +
            '<span class="plantilla-tienda-notatxt-extra">' + (p.grupoTipo === 'total' ? 'total' : ('máx ' + (p.grupoLimite != null ? p.grupoLimite : '?'))) + '</span>' +
          '</div>'
        : '';
      piezasPuntuales.push({ pos: Number(p.pos) || 0, html:
        '<div class="plantilla-tienda entra-puntual' + (p.grupoId ? ' con-nota' : '') + '" data-puntual-id="' + escapeAttr(p.id) + '">' +
          (puedeEditarPlantilla_() ? '<span class="pl-sel-hueco"></span>' : '') +
          (puedeEditarPlantilla_()
            ? '<span class="plantilla-tienda-asa" data-asa-puntual="' + escapeAttr(p.id) + '" title="Arrastrar para cambiar de posición (solo este día)">' +
                '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>' +
              '</span>'
            : '<span class="plantilla-tienda-asa-hueco"></span>') +
          (tOrigen ? '<span class="lim' + (tOrigen.limiteOverride ? ' lim-override' : '') + '" title="' + (tOrigen.limiteOverride ? 'Límite propio de este día (el general es ' + escapeAttr(tOrigen.limiteGeneral != null ? tOrigen.limiteGeneral : 'sin definir') + ')' : 'Límite (el general de Configuración tiendas)') + '">' + escapeHtml(textoLimite_(tOrigen.limite)) + '</span>' : '') +
          (partes
            ? '<span class="numero">' + escapeHtml(partes.numero) + '</span><span class="nombre">' + escapeHtml(partes.resto) + '</span>'
            : '<span class="nombre">' + escapeHtml(p.tienda) + '</span>') +
          '<span class="plantilla-tienda-puntual-badge">' + (p.modo === 'doble' ? 'Doble' : 'Puntual') + '</span>' +
          '<span class="plantilla-tienda-puntual-origen">Solo este día · su agrupación es <b>' + escapeHtml(parsearNombreAgrupacion(p.origen).titulo) + '</b></span>' +
          ((tOrigen && p.modo !== 'doble')
            ? '<div class="plantilla-tienda-bloqueos">' +
                botonBloqueoPlantillaHtml_(tOrigen, 'c60', '60') +
                botonBloqueoPlantillaHtml_(tOrigen, 'pta', 'PTA') +
                botonBloqueoPlantillaHtml_(tOrigen, 'cart', 'CART.') +
              '</div>'
            : (p.modo === 'doble' ? extrasDoblePuntualPlantillaHtml_(p) : '')) +
          (puedeEditarPlantilla_()
            ? '<button type="button" class="plantilla-tienda-nota' + (p.grupoId ? ' con-dato' : '') + '" data-grupo-puntual="' + escapeAttr(p.id) + '" title="Grupo de palets de esta tienda este día"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41 11 3.83A2 2 0 0 0 9.59 3.24L3 3v6.59a2 2 0 0 0 .59 1.41l9.58 9.58a2 2 0 0 0 2.83 0l4.59-4.59a2 2 0 0 0 0-2.83z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg></button>'
            : '') +
          // Lápiz: límite de palets solo para este día (es la misma fila de
          // la tienda en el conteo especial, así que no toca ningún otro día).
          ((tOrigen && puedeEditarPlantilla_())
            ? '<button type="button" class="plantilla-tienda-editar" data-editar-tienda="' + tOrigen.row + '" title="Límite de palets de esta tienda este día">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg></button>'
            : '') +
          (puedeEditarPlantilla_()
            ? '<button type="button" class="plantilla-tienda-quitar-puntual" data-quitar-puntual="' + escapeAttr(p.id) + '" data-puntual-tienda="' + escapeAttr(p.tienda) + '" data-puntual-origen="' + escapeAttr(p.origen) + '" title="Quitar el cambio puntual: vuelve a salir por su agrupación">Quitar</button>'
            : '') +
          grupoPuntualHtml +
        '</div>'
      });
    });
    // Intercalar: delante de la tienda nº pos van las puntuales con esa pos.
    if (piezasPuntuales.length) {
      const mezcla = [];
      for (let k = 0; k <= piezasTiendas.length; k++) {
        piezasPuntuales.forEach(function (pp) {
          if (pp.pos === k || (k === piezasTiendas.length && pp.pos > k)) mezcla.push(pp.html);
        });
        if (k < piezasTiendas.length) mezcla.push(piezasTiendas[k]);
      }
      piezasTiendas = mezcla;
    }
    const tiendasHtml = piezasTiendas.join('');

    const notasCargaHtml = s.notasCarga.map(function (n, ni) {
      const idn = 'nc' + si + '_' + ni;
      return (
        '<div class="plantilla-notacarga-item">' +
          '<input type="text" id="' + idn + '" value="' + escapeAttr(n.texto) + '" ' + (puedeEditarPlantilla_() ? '' : 'disabled') + '>' +
          (puedeEditarPlantilla_() ? (
            '<button type="button" class="plantilla-tienda-guardar" data-guardar-notacarga="' + n.row + '" data-id="' + idn + '" title="Guardar" disabled>' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></button>' +
            '<button type="button" class="plantilla-tienda-borrar" data-borrar-notacarga="' + n.row + '" title="Eliminar nota de carga">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>'
          ) : '') +
        '</div>'
      );
    }).join('');

    return (
      '<div class="plantilla-ruta" data-ruta-nombre="' + escapeAttr(s.nombre) + '">' +
        '<div class="plantilla-ruta-header">' +
          '<div class="plantilla-ruta-flechas">' +
            '<button type="button" data-subir-ruta="' + escapeAttr(s.nombre) + '"' + (si === 0 ? ' disabled' : '') + ' title="Subir ruta">' +
              '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg></button>' +
            '<button type="button" data-bajar-ruta="' + escapeAttr(s.nombre) + '"' + (si === PLANTILLA_ESTADO.secciones.length - 1 ? ' disabled' : '') + ' title="Bajar ruta">' +
              '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>' +
          '</div>' +
          // «Mover»: llevar la ruta de una vez arriba del todo, abajo del
          // todo o justo debajo de otra (las flechas mueven de una en una).
          (puedeEditarPlantilla_() && PLANTILLA_ESTADO.secciones.length > 1
            ? '<button type="button" class="plantilla-ruta-mover" data-colocar-ruta="' + escapeAttr(s.nombre) + '" title="Mover esta ruta a otro sitio del día">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3 8l4-4 4 4"/><path d="M17 20V4M13 16l4 4 4-4"/></svg>Mover</button>'
            : '') +
          '<span class="plantilla-ruta-nombre-texto">' + escapeHtml(s.nombre) + '</span>' +
          (puedeEditarPlantilla_()
            ? '<button type="button" class="plantilla-ruta-editar" data-editar-ruta="' + escapeAttr(s.nombre) + '" title="Editar ubicación y hora de carga">' +
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg></button>'
            : '') +
          '<span class="plantilla-ruta-contador">' + s.tiendas.length + (s.tiendas.length === 1 ? ' tienda' : ' tiendas') + '</span>' +
          (function () {
            const nRep = s.tiendas.filter(function (t) { return vueltaTiendaRepetida(t.nombre); }).length;
            return nRep ? '<span class="plantilla-ruta-contador repetidas">' + nRep + (nRep === 1 ? ' repetida' : ' repetidas') + '</span>' : '';
          })() +
          (puntualesEntran.length ? '<span class="plantilla-ruta-contador puntual">+' + puntualesEntran.length + ' puntual' + (puntualesEntran.length === 1 ? '' : 'es') + '</span>' : '') +
          '<div class="plantilla-ruta-spacer"></div>' +
          (puedeEditarPlantilla_() ? (
            '<button type="button" class="plantilla-ruta-nota-carga" data-anadir-notacarga="' + escapeAttr(s.nombre) + '" title="Añadir una nota de carga a esta ruta">' +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>Nota de carga</button>' +
            '<button type="button" class="plantilla-ruta-orden' + (s.ordenRetirada && s.ordenRetirada.length ? ' activo' : '') + '" data-orden-ruta="' + escapeAttr(s.nombre) + '" title="' + (s.ordenRetirada && s.ordenRetirada.length ? 'Editar el orden de retirada (' + s.ordenRetirada.length + ' tienda(s))' : 'Configurar el orden en que se quitan los palets de esta ruta') + '">' +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>' +
              'Orden retirada' + (s.ordenRetirada && s.ordenRetirada.length ? ' (' + s.ordenRetirada.length + ')' : '') +
            '</button>' +
            (function () {
              // Cuenta también los grupos de las tiendas puntuales (en un
              // conteo especial puede haber grupos con solo puntuales).
              const idsGrupos = new Set(s.tiendas.filter(function (t) { return t.notaGrupoId; }).map(function (t) { return t.notaGrupoId; }));
              puntualesEntran.forEach(function (p) { if (p.grupoId) idsGrupos.add(p.grupoId); });
              const numGrupos = idsGrupos.size;
              return '<button type="button" class="plantilla-ruta-grupos' + (numGrupos ? ' activo' : '') + '" data-grupos-ruta="' + escapeAttr(s.nombre) + '" title="' + (numGrupos ? 'Editar los grupos de palets (' + numGrupos + ')' : 'Agrupar tiendas que comparten un límite de palets') + '">' +
                '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>' +
                'Grupos de palets' + (numGrupos ? ' (' + numGrupos + ')' : '') +
              '</button>';
            })() +
            '<button type="button" class="plantilla-ruta-anadir-tienda" data-anadir-tienda-ruta="' + escapeAttr(s.nombre) + '" title="Añadir tienda a esta ruta">' +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>Añadir tienda</button>' +
            '<button type="button" class="plantilla-ruta-borrar" data-borrar-ruta="' + escapeAttr(s.nombre) + '" title="Eliminar ruta completa">' +
              '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>'
          ) : '') +
        '</div>' +
        opcionesRutaPlantillaHtml_(s) +
        (notasCargaHtml ? '<div class="plantilla-notascarga">' + notasCargaHtml + '</div>' : '') +
        '<div class="plantilla-tiendas">' +
          (tiendasHtml ? cabeceraTiendasPlantillaHtml_() + tiendasHtml : '<div class="festivos-item-vacio">Sin tiendas todavía.</div>') +
        '</div>' +
      '</div>'
    );
  }).join('');

  engancharSeleccionPlantilla_(listaEl);
  listaEl.querySelectorAll('[data-nota-fila]').forEach(function (btn) {
    btn.onclick = function () {
      const row = Number(btn.getAttribute('data-nota-fila'));
      if (btn.getAttribute('data-nota-grupo') === '1') {
        const encontrado = buscarTiendaPlantilla_(row);
        if (encontrado) abrirModalGruposLimitePlantilla_(encontrado.seccion.nombre);
        return;
      }
      abrirModalNotaTiendaPlantilla_(row, btn.getAttribute('data-nota-texto'));
    };
  });
  listaEl.querySelectorAll('[data-guardar-notacarga]').forEach(function (btn) {
    btn.onclick = function () { guardarNotaCargaPlantilla_(btn.getAttribute('data-guardar-notacarga'), btn.getAttribute('data-id')); };
  });
  listaEl.querySelectorAll('[data-borrar-notacarga]').forEach(function (btn) {
    btn.onclick = function () { confirmarEliminarNotaCargaPlantilla_(btn.getAttribute('data-borrar-notacarga')); };
  });
  engancharAvisoConteosEnEspera_();
  listaEl.querySelectorAll('[data-anadir-notacarga]').forEach(function (btn) {
    btn.onclick = function () { abrirModalAnadirNotaCargaPlantilla_(btn.getAttribute('data-anadir-notacarga')); };
  });
  listaEl.querySelectorAll('.plantilla-notacarga-item').forEach(function (item) {
    const input = item.querySelector('input');
    const boton = item.querySelector('.plantilla-tienda-guardar');
    if (!input || !boton) return;
    const refrescar = function () {
      const cambiado = input.value !== input.defaultValue;
      item.classList.toggle('dirty', cambiado);
      boton.disabled = !cambiado;
    };
    input.addEventListener('input', refrescar);
  });

  listaEl.querySelectorAll('[data-editar-tienda]').forEach(function (btn) {
    btn.onclick = function () { abrirModalEditarTiendaPlantilla_(btn.getAttribute('data-editar-tienda')); };
  });
  listaEl.querySelectorAll('[data-borrar-tienda]').forEach(function (btn) {
    btn.onclick = function () { confirmarEliminarTiendaPlantilla_(btn.getAttribute('data-borrar-tienda')); };
  });
  listaEl.querySelectorAll('[data-extras-puntual]').forEach(function (btn) {
    btn.onclick = function () { abrirModalExtrasDoblePlantilla_(btn.getAttribute('data-extras-puntual')); };
  });
  listaEl.querySelectorAll('[data-grupo-puntual]').forEach(function (btn) {
    btn.onclick = function () { abrirModalGrupoPuntualPlantilla_(btn.getAttribute('data-grupo-puntual')); };
  });
  listaEl.querySelectorAll('[data-quitar-puntual]').forEach(function (btn) {
    btn.onclick = function () {
      const tienda = btn.getAttribute('data-puntual-tienda');
      const origen = parsearNombreAgrupacion(btn.getAttribute('data-puntual-origen')).titulo;
      appConfirm(
        'Quitar cambio puntual',
        '¿Quitar el cambio puntual de ' + tienda + '? Ese día volverá a salir por su agrupación de siempre (' + origen + ').',
        function () {
          llamarApi_('eliminarExcepcionTienda', [btn.getAttribute('data-quitar-puntual')])
            .then(function () {
              mostrarToast('Cambio puntual quitado');
              cargarPlantilla_({ silencioso: true });
            })
            .catch(mostrarErrorServidor);
        }
      );
    };
  });
  listaEl.querySelectorAll('[data-mover-tienda]').forEach(function (btn) {
    btn.onclick = function () { confirmarMoverTiendaPlantilla_(btn.getAttribute('data-mover-tienda')); };
  });
  listaEl.querySelectorAll('[data-repetir-tienda]').forEach(function (btn) {
    btn.onclick = function () { repetirTiendaPlantilla_(Number(btn.getAttribute('data-repetir-tienda')), btn.getAttribute('data-repetir-nombre')); };
  });
  listaEl.querySelectorAll('[data-doble-tienda]').forEach(function (btn) {
    btn.onclick = function () { abrirModalDobleSalidaPlantilla_(btn.getAttribute('data-doble-tienda')); };
  });
  activarArrastreTiendasPlantilla_(listaEl);
  listaEl.querySelectorAll('[data-subir-ruta]').forEach(function (btn) {
    btn.onclick = function () { moverRutaPlantilla_(btn.getAttribute('data-subir-ruta'), 'arriba'); };
  });
  listaEl.querySelectorAll('[data-bajar-ruta]').forEach(function (btn) {
    btn.onclick = function () { moverRutaPlantilla_(btn.getAttribute('data-bajar-ruta'), 'abajo'); };
  });
  listaEl.querySelectorAll('[data-colocar-ruta]').forEach(function (btn) {
    btn.onclick = function () { abrirModalColocarRutaPlantilla_(btn.getAttribute('data-colocar-ruta')); };
  });
  listaEl.querySelectorAll('[data-anadir-tienda-ruta]').forEach(function (btn) {
    btn.onclick = function () { abrirModalAnadirTiendaPlantilla_(btn.getAttribute('data-anadir-tienda-ruta')); };
  });
  listaEl.querySelectorAll('[data-editar-ruta]').forEach(function (btn) {
    btn.onclick = function () { abrirModalEditarRutaPlantilla_(btn.getAttribute('data-editar-ruta')); };
  });

  listaEl.querySelectorAll('[data-borrar-ruta]').forEach(function (btn) {
    btn.onclick = function () { confirmarEliminarRutaPlantilla_(btn.getAttribute('data-borrar-ruta')); };
  });
  listaEl.querySelectorAll('[data-toggle-peso]').forEach(function (btn) {
    btn.onclick = function () { togglePesoRutaPlantilla_(btn.getAttribute('data-toggle-peso'), btn.getAttribute('data-peso-activo') === '1'); };
  });
  listaEl.querySelectorAll('[data-toggle-cexpress]').forEach(function (btn) {
    btn.onclick = function () { toggleCExpressRutaPlantilla_(btn.getAttribute('data-toggle-cexpress'), btn.getAttribute('data-cexpress-activo') === '1'); };
  });
  listaEl.querySelectorAll('[data-toggle-sobrestock]').forEach(function (btn) {
    btn.onclick = function () { toggleSobrestockRutaPlantilla_(btn.getAttribute('data-toggle-sobrestock'), btn.getAttribute('data-sobrestock-activo') === '1'); };
  });
  listaEl.querySelectorAll('[data-toggle-viernes]').forEach(function (btn) {
    btn.onclick = function () { toggleViernesRutaPlantilla_(btn.getAttribute('data-toggle-viernes'), btn.getAttribute('data-viernes-activo') === '1'); };
  });
  listaEl.querySelectorAll('[data-viernes-row]').forEach(function (btn) {
    btn.onclick = function () { toggleViernesTiendaPlantilla_(btn.getAttribute('data-viernes-row'), btn.getAttribute('data-viernes-incluida') === '1'); };
  });
  listaEl.querySelectorAll('[data-toggle-domingo]').forEach(function (btn) {
    btn.onclick = function () { toggleDomingoRutaPlantilla_(btn.getAttribute('data-toggle-domingo'), btn.getAttribute('data-domingo-activo') === '1'); };
  });
  listaEl.querySelectorAll('[data-domingo-row]').forEach(function (btn) {
    btn.onclick = function () { toggleDomingoTiendaPlantilla_(btn.getAttribute('data-domingo-row'), btn.getAttribute('data-domingo-incluida') === '1'); };
  });
  listaEl.querySelectorAll('[data-toggle-facturar]').forEach(function (btn) {
    btn.onclick = function () { toggleFacturarRutaPlantilla_(btn.getAttribute('data-toggle-facturar'), btn.getAttribute('data-facturar-activo') === '1'); };
  });
  listaEl.querySelectorAll('[data-toggle-pdfespecial]').forEach(function (btn) {
    btn.onclick = function () { togglePdfEspecialRutaPlantilla_(btn.getAttribute('data-toggle-pdfespecial'), btn.getAttribute('data-pdfespecial-activo') === '1'); };
  });
  listaEl.querySelectorAll('[data-orden-ruta]').forEach(function (btn) {
    btn.onclick = function () { abrirModalOrdenRetiradaPlantilla_(btn.getAttribute('data-orden-ruta')); };
  });
  listaEl.querySelectorAll('[data-grupos-ruta]').forEach(function (btn) {
    btn.onclick = function () { abrirModalGruposLimitePlantilla_(btn.getAttribute('data-grupos-ruta')); };
  });
  listaEl.querySelectorAll('[data-bloqueo-row]').forEach(function (btn) {
    btn.onclick = function () {
      toggleBloqueoCampoTiendaPlantilla_(
        btn.getAttribute('data-bloqueo-row'),
        btn.getAttribute('data-bloqueo-campo'),
        btn.getAttribute('data-bloqueo-activo') === '1'
      );
    };
  });
}

/** Activa/desactiva la casilla PESO de una ruta desde "Rutas y tiendas".
 *  Al desactivarla se pide confirmación, porque borra también los valores
 *  de peso ya guardados en esa ruta (ver desactivarPesoRuta en el backend). */
function togglePesoRutaPlantilla_(nombreRuta, activoActualmente) {
  const mutar = function () {
    const s = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreRuta; });
    if (s) s.tienePeso = !activoActualmente;
  };
  if (activoActualmente) {
    appConfirm(
      'Quitar la casilla PESO',
      '¿Seguro que quieres quitar la casilla PESO de "' + nombreRuta + '"? Se borrarán los valores de peso ya guardados en esta ruta.',
      function () { guardarPlantillaOptimista_(mutar, 'desactivarPesoRuta', [PLANTILLA_ESTADO.dia, nombreRuta], 'Casilla PESO desactivada'); },
      true,
      'Quitar'
    );
    return;
  }
  guardarPlantillaOptimista_(mutar, 'activarPesoRuta', [PLANTILLA_ESTADO.dia, nombreRuta], 'Casilla PESO activada');
}

/** Activa/desactiva la casilla C.EXPRESS de una ruta desde "Rutas y tiendas".
 *  Igual que PESO: al desactivarla se pide confirmación porque borra los
 *  valores ya guardados en esa ruta (ver desactivarCExpressRuta en el
 *  backend). A diferencia de PESO, C.EXPRESS sí se suma al TOTAL de cada
 *  tienda (ver recalcTotal en attachCalculoYValidacion). */
function toggleCExpressRutaPlantilla_(nombreRuta, activoActualmente) {
  const mutar = function () {
    const s = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreRuta; });
    if (s) s.tieneCExpress = !activoActualmente;
  };
  if (activoActualmente) {
    appConfirm(
      'Quitar la casilla C.EXPRESS',
      '¿Seguro que quieres quitar la casilla C.EXPRESS de "' + nombreRuta + '"? Se borrarán los valores de C.EXPRESS ya guardados en esta ruta.',
      function () { guardarPlantillaOptimista_(mutar, 'desactivarCExpressRuta', [PLANTILLA_ESTADO.dia, nombreRuta], 'Casilla C.EXPRESS desactivada'); },
      true,
      'Quitar'
    );
    return;
  }
  guardarPlantillaOptimista_(mutar, 'activarCExpressRuta', [PLANTILLA_ESTADO.dia, nombreRuta], 'Casilla C.EXPRESS activada');
}

/** Activa/desactiva la casilla SOBRESTOCK de una ruta desde "Rutas y
 *  tiendas". Igual que C.EXPRESS: al desactivarla se pide confirmación
 *  porque borra los valores ya guardados en esa ruta (ver
 *  desactivarSobrestockRuta en el backend), y SOBRESTOCK también se suma
 *  al TOTAL de cada tienda (ver recalcTotal en attachCalculoYValidacion). */
function toggleSobrestockRutaPlantilla_(nombreRuta, activoActualmente) {
  const mutar = function () {
    const s = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreRuta; });
    if (s) s.tieneSobrestock = !activoActualmente;
  };
  if (activoActualmente) {
    appConfirm(
      'Quitar la casilla SOBRESTOCK',
      '¿Seguro que quieres quitar la casilla SOBRESTOCK de "' + nombreRuta + '"? Se borrarán los valores de SOBRESTOCK ya guardados en esta ruta.',
      function () { guardarPlantillaOptimista_(mutar, 'desactivarSobrestockRuta', [PLANTILLA_ESTADO.dia, nombreRuta], 'Casilla SOBRESTOCK desactivada'); },
      true,
      'Quitar'
    );
    return;
  }
  guardarPlantillaOptimista_(mutar, 'activarSobrestockRuta', [PLANTILLA_ESTADO.dia, nombreRuta], 'Casilla SOBRESTOCK activada');
}

/** Activa/desactiva la casilla VIERNES de una ruta desde "Rutas y tiendas"
 *  (se configura por día, como SOBRESTOCK: p.ej. solo en la ruta del
 *  sábado). A diferencia de SOBRESTOCK, VIERNES se suma al TOTAL de la
 *  tienda y a su aviso de límite, pero NO al total de palets de la carga,
 *  ni a los grupos de palets, ni al email de la agencia. Al desactivarla se
 *  pide confirmación porque borra los valores de VIERNES ya guardados. */
function toggleViernesRutaPlantilla_(nombreRuta, activoActualmente) {
  const mutar = function () {
    const s = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreRuta; });
    if (s) s.tieneViernes = !activoActualmente;
  };
  if (activoActualmente) {
    appConfirm(
      'Quitar la casilla VIERNES',
      '¿Seguro que quieres quitar la casilla VIERNES de "' + nombreRuta + '"? Se borrarán los valores de VIERNES ya guardados en esta ruta.',
      function () { guardarPlantillaOptimista_(mutar, 'desactivarViernesRuta', [PLANTILLA_ESTADO.dia, nombreRuta], 'Casilla VIERNES desactivada'); },
      true,
      'Quitar'
    );
    return;
  }
  guardarPlantillaOptimista_(mutar, 'activarViernesRuta', [PLANTILLA_ESTADO.dia, nombreRuta], 'Casilla VIERNES activada');
}

/** Botón pequeño "VIE" de cada tienda (solo aparece si la ruta tiene la
 *  casilla VIERNES activada): en morado = la tienda lleva VIERNES; en
 *  blanco = excluida (en el conteo sale la casilla gris con una X). */
function botonViernesTiendaPlantillaHtml_(t) {
  const incluida = !t.excluidaViernes;
  const titulo = incluida
    ? 'Esta tienda lleva VIERNES. Pulsa para excluirla'
    : 'Esta tienda NO lleva VIERNES. Pulsa para incluirla';
  return '<button type="button" class="plantilla-tienda-viernes' + (incluida ? ' activo' : '') + '" data-viernes-row="' + t.row + '" data-viernes-incluida="' + (incluida ? '1' : '0') + '" title="' + titulo + '"' + (puedeEditarPlantilla_() ? '' : ' disabled') + '>VIE</button>';
}

/** Incluye o excluye una tienda concreta de la casilla VIERNES de su ruta.
 *  Al excluir se pide confirmación, porque borra el valor de VIERNES que
 *  esa tienda tuviera ya guardado. */
function toggleViernesTiendaPlantilla_(row, incluidaActualmente) {
  row = Number(row);
  const mutar = function () {
    const info = buscarTiendaPlantilla_(row);
    if (info) info.tienda.excluidaViernes = incluidaActualmente;
  };
  if (!incluidaActualmente) {
    guardarPlantillaOptimista_(mutar, 'incluirViernesTiendaPlantilla', [PLANTILLA_ESTADO.dia, row], 'Tienda incluida en VIERNES');
    return;
  }
  appConfirm(
    'Excluir del VIERNES',
    'Esta tienda dejará de llevar la casilla VIERNES (saldrá en gris con una X). Si ya tenía algo escrito en VIERNES, se borrará. ¿Seguro?',
    function () { guardarPlantillaOptimista_(mutar, 'excluirViernesTiendaPlantilla', [PLANTILLA_ESTADO.dia, row], 'Tienda excluida del VIERNES'); },
    true,
    'Excluir'
  );
}

/** Activa/desactiva la casilla DOMINGO de una ruta desde "Rutas y tiendas".
 *  Funciona exactamente igual que VIERNES (ver toggleViernesRutaPlantilla_):
 *  suma al TOTAL de la tienda y a su aviso de límite, pero NO a la carga, ni
 *  a los grupos de palets, ni al email de la agencia. Al desactivarla se
 *  pide confirmación porque borra los valores de DOMINGO ya guardados. */
function toggleDomingoRutaPlantilla_(nombreRuta, activoActualmente) {
  const mutar = function () {
    const s = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreRuta; });
    if (s) s.tieneCasillaDomingo = !activoActualmente;
  };
  if (activoActualmente) {
    appConfirm(
      'Quitar la casilla DOMINGO',
      '¿Seguro que quieres quitar la casilla DOMINGO de "' + nombreRuta + '"? Se borrarán los valores de DOMINGO ya guardados en esta ruta.',
      function () { guardarPlantillaOptimista_(mutar, 'desactivarDomingoRuta', [PLANTILLA_ESTADO.dia, nombreRuta], 'Casilla DOMINGO desactivada'); },
      true,
      'Quitar'
    );
    return;
  }
  guardarPlantillaOptimista_(mutar, 'activarDomingoRuta', [PLANTILLA_ESTADO.dia, nombreRuta], 'Casilla DOMINGO activada');
}

/** Botón pequeño "DOM" de cada tienda (solo aparece si la ruta tiene la
 *  casilla DOMINGO activada): en color = la tienda lleva DOMINGO; en
 *  blanco = excluida (en el conteo sale la casilla gris con una X). */
function botonDomingoTiendaPlantillaHtml_(t) {
  const incluida = !t.excluidaDomingo;
  const titulo = incluida
    ? 'Esta tienda lleva DOMINGO. Pulsa para excluirla'
    : 'Esta tienda NO lleva DOMINGO. Pulsa para incluirla';
  return '<button type="button" class="plantilla-tienda-domingo' + (incluida ? ' activo' : '') + '" data-domingo-row="' + t.row + '" data-domingo-incluida="' + (incluida ? '1' : '0') + '" title="' + titulo + '"' + (puedeEditarPlantilla_() ? '' : ' disabled') + '>DOM</button>';
}

/** Incluye o excluye una tienda concreta de la casilla DOMINGO de su ruta.
 *  Al excluir se pide confirmación, porque borra el valor de DOMINGO que
 *  esa tienda tuviera ya guardado. */
function toggleDomingoTiendaPlantilla_(row, incluidaActualmente) {
  row = Number(row);
  const mutar = function () {
    const info = buscarTiendaPlantilla_(row);
    if (info) info.tienda.excluidaDomingo = incluidaActualmente;
  };
  if (!incluidaActualmente) {
    guardarPlantillaOptimista_(mutar, 'incluirDomingoTiendaPlantilla', [PLANTILLA_ESTADO.dia, row], 'Tienda incluida en DOMINGO');
    return;
  }
  appConfirm(
    'Excluir del DOMINGO',
    'Esta tienda dejará de llevar la casilla DOMINGO (saldrá en gris con una X). Si ya tenía algo escrito en DOMINGO, se borrará. ¿Seguro?',
    function () { guardarPlantillaOptimista_(mutar, 'excluirDomingoTiendaPlantilla', [PLANTILLA_ESTADO.dia, row], 'Tienda excluida del DOMINGO'); },
    true,
    'Excluir'
  );
}

/** Activa/desactiva el "PDF ESPECIAL" de una ruta desde "Rutas y tiendas".
 *  A diferencia de PESO, aquí no hay valores guardados que se pierdan al
 *  desactivar (los campos del PDF especial se rellenan a mano en el papel,
 *  no se guardan en la Sheet), así que no hace falta pedir confirmación. */
function togglePdfEspecialRutaPlantilla_(nombreRuta, activoActualmente) {
  const accion = activoActualmente ? 'desactivarPdfEspecial' : 'activarPdfEspecial';
  const mutar = function () {
    const s = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreRuta; });
    if (s) s.tienePdfEspecial = !activoActualmente;
  };
  guardarPlantillaOptimista_(mutar, accion, [PLANTILLA_ESTADO.dia, nombreRuta], activoActualmente ? 'PDF ESPECIAL desactivado' : 'PDF ESPECIAL activado');
}

/** Activa/desactiva la opción «Facturar» de una ruta desde "Rutas y tiendas".
 *  No borra nada: las facturaciones ya enviadas se quedan guardadas. */
function toggleFacturarRutaPlantilla_(nombreRuta, activoActualmente) {
  const accion = activoActualmente ? 'desactivarFacturarRuta' : 'activarFacturarRuta';
  const mutar = function () {
    const s = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreRuta; });
    if (s) s.tieneFacturar = !activoActualmente;
  };
  guardarPlantillaOptimista_(mutar, accion, [PLANTILLA_ESTADO.dia, nombreRuta], activoActualmente ? 'Facturar desactivado' : 'Facturar activado');
}

/** Bloquea o desbloquea la casilla 60/PTA/CART de una tienda concreta,
 *  desde "Rutas y tiendas" (equivale a escribir/borrar "NO" a mano en la
 *  Sheet). Al bloquear se pide confirmación, porque sobrescribe cualquier
 *  valor que hubiera en esa celda (por ejemplo un conteo ya metido hoy). */
function toggleBloqueoCampoTiendaPlantilla_(row, campo, activoActualmente) {
  row = Number(row);
  const etiquetas = { c60: '60', pta: 'PTA', cart: 'CART.', sobrestock60: 'sobrestock 60', sobrestockPta: 'sobrestock PTA', sobrestockCart: 'sobrestock CART.' };
  const etiqueta = etiquetas[campo] || campo;
  const claveBloqueo = CLAVE_BLOQUEO_PLANTILLA_[campo];
  const mutar = function () {
    const info = buscarTiendaPlantilla_(row);
    if (info) info.tienda[claveBloqueo] = !activoActualmente;
  };

  if (activoActualmente) {
    guardarPlantillaOptimista_(mutar, 'desbloquearCampoTiendaPlantilla', [PLANTILLA_ESTADO.dia, row, campo], 'Bloqueo quitado');
    return;
  }

  appConfirm(
    'Bloquear ' + etiqueta,
    'Esta tienda quedará marcada como "NO" en ' + etiqueta + ' (no debería recibir palets ahí ese día de la semana). Si esa casilla ya tenía algo escrito, se sobrescribirá. ¿Seguro?',
    function () { guardarPlantillaOptimista_(mutar, 'bloquearCampoTiendaPlantilla', [PLANTILLA_ESTADO.dia, row, campo], 'Bloqueado'); },
    true,
    'Bloquear'
  );
}

/** Botón de lápiz de una fila de tienda: abre un modal para editar el
 *  límite, el número y el nombre a la vez (en vez de los campos sueltos
 *  que había antes en la propia fila). */
/** Editar tienda desde "Rutas y tiendas": SOLO el límite de palets de
 *  este día (o volver a usar el general). El número y el nombre de la
 *  tienda ya NO se pueden cambiar desde aquí -- renombrar_tienda_config
 *  (Configuración tiendas) es el único sitio que actualiza a la vez
 *  Config_Tiendas y TODAS las apariciones en tiendas_ruta, así las dos
 *  quedan siempre sincronizadas; editar_tienda_plantilla (este RPC) solo
 *  tocaba tiendas_ruta, así que renombrar desde aquí podía desincronizar
 *  el nombre/clave con Configuración tiendas (roturas de email, tránsito,
 *  límite general...). Se sigue mandando el nombre actual sin tocar al
 *  guardar, para no reventar el contrato del RPC (que lo exige). */
function abrirModalEditarTiendaPlantilla_(row) {
  row = Number(row);
  const info = buscarTiendaPlantilla_(row);
  if (!info) return;

  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Límite de palets — ' + info.tienda.nombre;
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const limiteGeneralTxt = info.tienda.limiteGeneral != null ? info.tienda.limiteGeneral : 'sin definir';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-campo">' +
      '<label>Límite de palets</label>' +
      '<div class="modal-limite-pills">' +
        '<button type="button" class="modal-limite-pill' + (info.tienda.limiteOverride ? '' : ' activa') + '" data-opcion="general">Usar el general (' + escapeHtml(limiteGeneralTxt) + ')</button>' +
        '<button type="button" class="modal-limite-pill' + (info.tienda.limiteOverride ? ' activa' : '') + '" data-opcion="propio">Usar uno distinto solo este día</button>' +
      '</div>' +
      '<input type="text" id="modal-editar-tienda-lim" inputmode="numeric" placeholder="Ej: 6" style="margin-top:8px;' + (info.tienda.limiteOverride ? '' : 'display:none;') + '" value="' + escapeAttr(info.tienda.limiteOverride ? info.tienda.limite : '') + '">' +
      '<span class="modal-campo-ayuda">El general viene de GIDT y se aplica a todos los días que no tengan aquí un valor propio.</span>' +
    '</div>' +
    '<p class="modal-campo-ayuda" style="margin-top:2px;">El número y el nombre de la tienda se cambian en <b>GIDT</b>: se actualizan solos en todas las rutas donde aparezca.</p>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    titulo: 'Límite de palets',
    sup: info.tienda.nombre,
    listo: function () {
      const v = inputLim.value.trim();
      if (usaLimitePropio && (v === '' || isNaN(Number(v)))) return 'Escribe el límite';
      return usaLimitePropio !== !!info.tienda.limiteOverride || (usaLimitePropio && Number(v) !== Number(info.tienda.limite)) || 'No hay cambios que guardar';
    }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;

  const inputLim = document.getElementById('modal-editar-tienda-lim');

  let usaLimitePropio = !!info.tienda.limiteOverride;
  custom.querySelectorAll('.modal-limite-pill').forEach(function (btn) {
    btn.onclick = function () {
      usaLimitePropio = (btn.getAttribute('data-opcion') === 'propio');
      custom.querySelectorAll('.modal-limite-pill').forEach(function (b) { b.classList.toggle('activa', b === btn); });
      inputLim.style.display = usaLimitePropio ? '' : 'none';
      if (usaLimitePropio) { inputLim.focus(); }
    };
  });

  document.getElementById('modal-confirm-btn').onclick = function () {
    let limite = '';
    if (usaLimitePropio) {
      limite = inputLim.value.trim();
      if (limite === '' || isNaN(Number(limite))) { inputLim.focus(); return; }
      // Igual que el general -> se guarda como "usa el general" (sin ámbar).
      if (info.tienda.limiteGeneral != null && Number(limite) === Number(info.tienda.limiteGeneral)) {
        limite = '';
        usaLimitePropio = false;
      }
    }
    const nombre = info.tienda.nombre; // sin cambios: el nombre solo se toca desde Configuración tiendas
    cerrarModal();
    const mutar = function () {
      const infoActual = buscarTiendaPlantilla_(row);
      if (infoActual) {
        infoActual.tienda.limiteOverride = usaLimitePropio;
        infoActual.tienda.limite = usaLimitePropio ? Number(limite) : infoActual.tienda.limiteGeneral;
      }
    };
    guardarPlantillaOptimista_(mutar, 'editarTiendaPlantilla', [PLANTILLA_ESTADO.dia, row, nombre, limite], 'Guardado');
  };
  setTimeout(function () { if (usaLimitePropio) inputLim.focus(); }, 50);
}

/** Conteo especial: repetir una tienda en su MISMA ruta (otra vuelta del
 *  camión). Se crea otra fila de la tienda al final de la ruta, con sus
 *  casillas enlazadas (mismos palets); sale marcada como «Repetida» y se coloca arrastrándola. */
function repetirTiendaPlantilla_(row, nombre) {
  abrirConfirmPuntualPlantilla_(
    'Repetir tienda en esta ruta',
    '<p><b>' + escapeHtml(nombre || '') + '</b> saldrá otra vez en esta misma ruta, solo este día.</p>' +
    '<p>Se añade al final de la ruta. Son los mismos palets: lo que se ponga en una sale en la otra y se cuenta una sola vez. Al ajustar la carga se decide cuántos van en cada una.</p><p>Luego puedes arrastrarla a su sitio.</p>',
    'Repetir',
    function () {
      llamarApi_('repetirTiendaPlantilla', [PLANTILLA_ESTADO.dia, row])
        .then(function (res) {
          mostrarToast((nombre || 'Tienda') + ' repetida (' + ((res && res.vuelta) || 2) + 'ª vez en esta ruta)');
          cargarPlantilla_({ silencioso: true });
        })
        .catch(mostrarErrorServidor);
    }
  );
}

/* ---------------- MARCAR VARIAS TIENDAS ----------------
 * Editando, cada tienda lleva un check (y otro en los títulos de la ruta
 * para marcarlas todas). Con alguna marcada sale una barra junto a «Editando…»
 * (en el móvil, abajo) para eliminarlas o moverlas a otra agrupación de una vez.
 *
 * Lo marcado se recuerda por ruta y nombre de tienda, NO por su nº de fila:
 * al borrar o mover una cambian las filas de las demás. Por eso, antes de
 * cada una se vuelve a pedir el día y se busca su fila de ese momento. */
let PL_SEL_ = { dia: null, claves: new Set() };
function claveSelPlantilla_(ruta, tienda) { return JSON.stringify([ruta, tienda]); }

/** Tiendas marcadas, en el orden en que se ven: [{ ruta, tienda, row }]. */
function marcadasPlantilla_() {
  const res = [];
  (PLANTILLA_ESTADO.secciones || []).forEach(function (s) {
    s.tiendas.forEach(function (t) {
      if (PL_SEL_.claves.has(claveSelPlantilla_(s.nombre, t.nombre))) res.push({ ruta: s.nombre, tienda: t.nombre, row: t.row });
    });
  });
  return res;
}

function engancharSeleccionPlantilla_(listaEl) {
  // Otro día, o ya no se está editando: se empieza sin nada marcado.
  if (PL_SEL_.dia !== PLANTILLA_ESTADO.dia || !puedeEditarPlantilla_()) PL_SEL_ = { dia: PLANTILLA_ESTADO.dia, claves: new Set() };
  // Fuera las que ya no están.
  PL_SEL_.claves = new Set(marcadasPlantilla_().map(function (m) { return claveSelPlantilla_(m.ruta, m.tienda); }));
  const rutaDe = function (el) { return el.closest('.plantilla-ruta').getAttribute('data-ruta-nombre'); };
  const marcar = function (ruta, tienda, si) { PL_SEL_.claves[si ? 'add' : 'delete'](claveSelPlantilla_(ruta, tienda)); };
  listaEl.querySelectorAll('[data-sel-tienda]').forEach(function (c) {
    c.onchange = function () { marcar(rutaDe(c), c.getAttribute('data-sel-tienda'), c.checked); pintarSeleccionPlantilla_(); };
  });
  listaEl.querySelectorAll('[data-sel-ruta]').forEach(function (c) {
    c.onchange = function () {
      c.closest('.plantilla-ruta').querySelectorAll('[data-sel-tienda]').forEach(function (x) { marcar(rutaDe(c), x.getAttribute('data-sel-tienda'), c.checked); });
      pintarSeleccionPlantilla_();
    };
  });
  pintarSeleccionPlantilla_();
}

function desmarcarTodasPlantilla_() { PL_SEL_.claves.clear(); pintarSeleccionPlantilla_(); }

/** Checks, color de las filas y barra de acciones, sin repintar la lista. */
function pintarSeleccionPlantilla_() {
  const listaEl = document.getElementById('plantilla-lista');
  const barra = document.getElementById('pl-sel-barra');
  if (!listaEl || !barra) return;
  listaEl.querySelectorAll('.plantilla-ruta').forEach(function (r) {
    const ruta = r.getAttribute('data-ruta-nombre');
    const checks = r.querySelectorAll('[data-sel-tienda]');
    let n = 0;
    checks.forEach(function (c) {
      c.checked = PL_SEL_.claves.has(claveSelPlantilla_(ruta, c.getAttribute('data-sel-tienda')));
      if (c.checked) n++;
      c.closest('.plantilla-tienda').classList.toggle('marcada', c.checked);
    });
    const todas = r.querySelector('[data-sel-ruta]');
    if (todas) { todas.checked = n > 0 && n === checks.length; todas.indeterminate = n > 0 && n < checks.length; }
  });
  const marcadas = marcadasPlantilla_();
  barra.hidden = !marcadas.length;
  listaEl.classList.toggle('con-marcadas', !!marcadas.length); // en el móvil deja sitio a la barra
  if (!marcadas.length) { barra.innerHTML = ''; return; }
  const nombres = marcadas.map(function (m) { return quitarCodigoTienda(quitarMarcadorNombre(m.tienda)); }).join(', ');
  const ico = function (d) { return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  barra.innerHTML =
    '<b>' + nTiendasPlantilla_(marcadas.length) + (marcadas.length === 1 ? ' marcada' : ' marcadas') + '</b>' +
    '<span class="nombres" title="' + escapeAttr(nombres) + '">' + escapeHtml(nombres) + '</span>' +
    '<button type="button" data-sel-accion="nada">Quitar marcas</button>' +
    (PLANTILLA_ESTADO.secciones.length > 1
      ? '<button type="button" data-sel-accion="mover">' + ico('<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>') + 'Mover</button>' : '') +
    '<button type="button" class="eliminar" data-sel-accion="eliminar">' + ico('<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/>') + 'Eliminar</button>';
  const acciones = { nada: desmarcarTodasPlantilla_, mover: moverMarcadasPlantilla_, eliminar: eliminarMarcadasPlantilla_ };
  barra.querySelectorAll('[data-sel-accion]').forEach(function (b) { b.onclick = acciones[b.getAttribute('data-sel-accion')]; });
}

function nTiendasPlantilla_(n) { return n + (n === 1 ? ' tienda' : ' tiendas'); }

/** Lista de tiendas para las ventanas. nota(m) -> texto pequeño debajo. */
function listaMarcadasHtml_(marcadas, nota) {
  return '<ul class="pl-sel-lista">' + marcadas.map(function (m) {
    const t = nota ? nota(m) : '';
    return '<li><b>' + escapeHtml(m.tienda) + '</b>' + (t ? '<small>' + escapeHtml(t) + '</small>' : '') + '</li>';
  }).join('') + '</ul>';
}

/** Hace algo con cada tienda, de una en una. hacer(row, tienda) devuelve una
 *  promesa. Al acabar devuelve { hechas, fallos: [{ m, err }] }: si una falla,
 *  sigue con las demás. Una que ya no está en su ruta cuenta como hecha solo
 *  si siFalta es true (p. ej. se ha borrado junto con otra). */
function porCadaMarcada_(dia, marcadas, texto, siFalta, hacer) {
  const res = { hechas: 0, fallos: [] };
  return marcadas.reduce(function (cadena, m, i) {
    return cadena.then(function () {
      mostrarModalCargando(texto + (marcadas.length > 1 ? ' ' + (i + 1) + ' de ' + marcadas.length : '') + '…');
      return llamarApi_('getPlantillaDia', [dia]).then(function (datos) {
        const sec = ((datos && datos.secciones) || []).find(function (s) { return s.nombre === m.ruta; });
        const t = sec && sec.tiendas.find(function (x) { return x.nombre === m.tienda; });
        if (!t) {
          if (siFalta) return null;
          throw new Error('Ya no está en ' + m.ruta + '.');
        }
        return hacer(t.row, m);
      }).then(function () { res.hechas++; }, function (err) { res.fallos.push({ m: m, err: err }); });
    });
  }, Promise.resolve()).then(function () { return res; });
}

/** Aviso fijo con las que no se han podido hacer. */
function avisarFallosMarcadas_(titulo, hechas, fallos) {
  if (!fallos.length) return;
  mostrarErrorFijo({
    titulo: titulo,
    queHaPasado: fallos.slice(0, 8).map(function (f) { return f.m.tienda + ': ' + (causaLegibleDeError_(f.err) || 'error').replace(/\.$/, '') + '.'; }).join(' ') +
      (fallos.length > 8 ? ' Y ' + (fallos.length - 8) + ' más.' : ''),
    pasos: [hechas ? nTiendasPlantilla_(hechas) + ' sí se ' + (hechas === 1 ? 'ha' : 'han') + ' hecho.' : '', 'Las que han fallado siguen marcadas: vuelve a intentarlo desde la barra azul.']
  });
}

/* ---- Eliminar las marcadas ---- */
function eliminarMarcadasPlantilla_() {
  const dia = PLANTILLA_ESTADO.dia;
  const marcadas = marcadasPlantilla_();
  if (!marcadas.length || !puedeEditarPlantilla_()) return;
  if (marcadas.length === 1) { confirmarEliminarTiendaPlantilla_(marcadas[0].row); return; }
  const especial = especialPlantilla_(dia);
  // De lunes a domingo se mira si están también en otros días (un conteo
  // especial solo afecta a su fecha).
  const mirar = especial
    ? Promise.resolve(marcadas.map(function () { return []; }))
    : conCargaGlobal(Promise.all(marcadas.map(function (m) {
        return llamarApi_('otrasAparicionesTiendaPlantilla', [dia, m.row]).then(function (r) { return (r && r.dias) || []; });
      })));
  mirar.then(function (dias) {
    if (PLANTILLA_ESTADO.dia !== dia) return;
    marcadas.forEach(function (m, i) { m.otros = dias[i].filter(function (d) { return d !== dia; }); });
    const conOtros = marcadas.filter(function (m) { return m.otros.length; }).length;
    const rutas = new Set(marcadas.map(function (m) { return m.ruta; })).size;
    appConfirmDeslizando({
      titulo: 'Eliminar ' + nTiendasPlantilla_(marcadas.length),
      texto: (especial ? 'Se quitan solo del conteo especial del ' + formatearFechaLarga(especial.fecha) + '.' : 'Se quitan de ' + dia + '.') +
        (conOtros ? ' ' + (conOtros === 1 ? 'Una está' : conOtros + ' están') + ' también en otros días: elige si se borran solo aquí o en todos.' : '') +
        ' Esta acción no se puede deshacer.',
      opciones: conOtros
        ? [{ valor: 'aqui', etiqueta: 'Borrar solo en ' + dia }, { valor: 'todos', etiqueta: 'Borrar en todos los días' }]
        : null,
      textoBarra: 'Desliza para eliminar las ' + marcadas.length,
      onConfirmar: function (opcion) { borrarMarcadasPlantilla_(dia, marcadas, opcion === 'todos'); }
    });
    const custom = document.getElementById('modal-custom');
    custom.style.display = 'block';
    custom.insertAdjacentHTML('afterbegin', listaMarcadasHtml_(marcadas, function (m) {
      return [rutas > 1 ? m.ruta : '', m.otros.length ? 'También en ' + m.otros.join(', ') : ''].filter(Boolean).join(' · ');
    }));
  }).catch(mostrarErrorServidor);
}

function borrarMarcadasPlantilla_(dia, marcadas, enTodos, modo) {
  const conHistorico = [];
  porCadaMarcada_(dia, marcadas, 'Eliminando', true, function (row, m) {
    return llamarApi_(enTodos ? 'eliminarTiendaPlantillaTodosDias' : 'eliminarTiendaPlantilla', enTodos ? [dia, row] : [dia, row, modo || null])
      .catch(function (err) {
        // Tiene conteos de otros días: se pregunta al final, una vez para todas.
        if (!/^REQUIERE_ELECCION_HISTORICO/.test((err && err.message) || '')) throw err;
        conHistorico.push(m);
      });
  }).then(function (res) {
    cerrarModal();
    const n = res.hechas - conHistorico.length;
    if (n) mostrarToast(n === 1 ? '1 tienda eliminada' : n + ' tiendas eliminadas');
    cargarPlantilla_({ silencioso: true });
    avisarFallosMarcadas_('No se han podido eliminar ' + nTiendasPlantilla_(res.fallos.length), n, res.fallos);
    if (!conHistorico.length) return;
    const una = conHistorico.length === 1;
    appConfirmDeslizando({
      titulo: una ? 'Una tienda tiene conteos guardados' : conHistorico.length + ' tiendas tienen conteos guardados',
      texto: (n ? 'Las demás ya se han eliminado. ' : '') + '¿Qué quieres hacer con ' + (una ? 'su histórico' : 'el histórico de estas') + '? Si cancelas, ' + (una ? 'se queda' : 'se quedan') + ' como ' + (una ? 'está' : 'están') + '.',
      opciones: [
        { valor: 'conservar_historico', etiqueta: 'Conservar histórico (ocultar)' },
        { valor: 'borrar_historico', etiqueta: 'Borrar también el histórico' }
      ],
      onConfirmar: function (opcion) { borrarMarcadasPlantilla_(dia, conHistorico, false, opcion); }
    });
    document.getElementById('modal-custom').insertAdjacentHTML('afterbegin', listaMarcadasHtml_(conHistorico));
  });
}

/* ---- Mover las marcadas a otra agrupación ---- */
function moverMarcadasPlantilla_() {
  const dia = PLANTILLA_ESTADO.dia;
  const marcadas = marcadasPlantilla_();
  if (!marcadas.length || !puedeEditarPlantilla_()) return;
  const destinos = PLANTILLA_ESTADO.secciones.map(function (s) { return s.nombre; })
    .filter(function (n) { return marcadas.some(function (m) { return m.ruta !== n; }); });
  const numero = function (nombre) { const p = dividirNombreTiendaPlantilla_(quitarMarcaRepetida(nombre)); return p ? p.numero : nombre; };

  // Las que se pueden mover a ese destino; las demás, con el motivo.
  function repartir(destino) {
    const sec = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === destino; });
    const ocupados = new Set(sec ? sec.tiendas.map(function (t) { return numero(t.nombre); }) : []);
    const r = { van: [], motivo: new Map() };
    marcadas.forEach(function (m) {
      if (m.ruta === destino) { r.motivo.set(m, 'Ya está en esa agrupación'); return; }
      if (ocupados.has(numero(m.tienda))) { r.motivo.set(m, 'No se mueve: allí ya hay una con ese número'); return; }
      ocupados.add(numero(m.tienda));
      r.van.push(m);
    });
    return r;
  }

  const box = document.getElementById('modal-box');
  box.classList.remove('ancho', 'peligro', 'usuario-form');
  box.classList.add('medio');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Mover a otra agrupación';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-campo"><label for="pl-sel-destino">Mover a</label><select id="pl-sel-destino"><option value="">Selecciona…</option>' +
      destinos.map(function (d) { return '<option value="' + escapeAttr(d) + '">' + escapeHtml(d) + '</option>'; }).join('') +
    '</select></div>' +
    '<div id="pl-sel-mover-lista"></div>' +
    '<p class="modal-campo-ayuda" style="margin:10px 0 0;font-size:12px;">Se ponen al final de la agrupación, en este orden, y salen del grupo de palets que tuvieran.</p>';
  const select = document.getElementById('pl-sel-destino');
  const pintar = function () {
    const r = select.value ? repartir(select.value) : null;
    document.getElementById('pl-sel-mover-lista').innerHTML = listaMarcadasHtml_(marcadas, function (m) { return (r && r.motivo.get(m)) || 'Ahora en ' + m.ruta; });
  };
  select.onchange = pintar;
  pintar();
  document.getElementById('modal-actions').innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Mover</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  ventanaConCabecera_({
    sup: plNombreDia_(dia) + ' · ' + nTiendasPlantilla_(marcadas.length),
    listo: function () {
      if (!select.value) return 'Elige a qué agrupación se mueven';
      return repartir(select.value).van.length > 0 || 'Ninguna se puede mover a esa agrupación';
    }
  });
  document.getElementById('modal-confirm-btn').onclick = function () {
    const destino = select.value;
    const van = destino ? repartir(destino).van : [];
    if (!van.length) return;
    cerrarModal();
    if (especialPlantilla_(dia)) { hacerMoverMarcadas_(dia, van, destino, [], []); return; }
    // De lunes a domingo: qué pasaría en los otros días donde están.
    conCargaGlobal(Promise.all(van.map(function (m) { return llamarApi_('simularMoverTiendaAgrupacionDias', [dia, m.row, destino]); })))
      .then(function (sims) {
        if (PLANTILLA_ESTADO.dia !== dia) return;
        van.forEach(function (m, i) { m.dias = (sims[i] && sims[i].dias) || []; });
        preguntarDiasMarcadas_(dia, van, destino);
      })
      .catch(mostrarErrorServidor);
  };
}

/** Las tiendas están también en otros días: en cuáles se mueven. */
function preguntarDiasMarcadas_(dia, van, destino) {
  const porDia = [];
  van.forEach(function (m) {
    m.dias.forEach(function (d) {
      let x = porDia.find(function (y) { return y.dia === d.dia; });
      if (!x) { x = { dia: d.dia, id: d.dia_id, ok: 0, falta: 0, igual: 0, otras: 0 }; porDia.push(x); }
      x[d.estado === 'ok' || d.estado === 'falta' || d.estado === 'igual' ? d.estado : 'otras']++;
    });
  });
  porDia.sort(function (a, b) { return a.id - b.id; });
  if (!porDia.some(function (x) { return x.ok || x.falta; })) { hacerMoverMarcadas_(dia, van, destino, [], []); return; }

  const mover = new Set(porDia.filter(function (x) { return x.ok; }).map(function (x) { return x.dia; }));
  const crear = new Set();
  const box = document.getElementById('modal-box');
  box.classList.remove('ancho', 'usuario-form', 'peligro');
  box.classList.add('medio');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Estas tiendas están en más días';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<p class="modal-campo-ayuda" style="margin:0 0 10px;font-size:13.5px;">Se ' + (van.length === 1 ? 'mueve 1 tienda' : 'mueven ' + van.length + ' tiendas') + ' a <b>' + escapeHtml(destino) + '</b> en ' + escapeHtml(dia) + '. ¿También en los demás días?</p>' +
    '<div class="plantilla-dias-destino">' + porDia.map(function (x) {
      const b = '<b>' + escapeHtml(x.dia) + '</b>';
      const resto = (x.igual ? ' · ' + x.igual + ' ya ' + (x.igual === 1 ? 'está' : 'están') + ' allí' : '') + (x.otras ? ' · ' + x.otras + ' no se ' + (x.otras === 1 ? 'toca' : 'tocan') : '');
      if (x.ok) return '<label class="plantilla-dia-destino"><input type="checkbox" data-dia-mover="' + escapeAttr(x.dia) + '" checked>' + b + '<span class="det">se ' + (x.ok === 1 ? 'mueve' : 'mueven') + ' ' + nTiendasPlantilla_(x.ok) + resto + '</span></label>';
      if (x.falta) return '<div class="plantilla-dia-destino falta"><span class="plantilla-dia-destino-av">!</span>' + b + '<span class="det">la agrupación no está creada ese día</span>' +
        '<label class="plantilla-dia-destino-crear"><input type="checkbox" data-dia-crear="' + escapeAttr(x.dia) + '">Crearla en ' + escapeHtml(x.dia) + ' y mover ' + nTiendasPlantilla_(x.falta) + '</label></div>';
      return '<div class="plantilla-dia-destino deshabilitado">' + (x.otras ? '<span class="plantilla-dia-destino-av">!</span>' : '<span class="plantilla-dia-destino-ok">✓</span>') + b +
        '<span class="det">' + escapeHtml(resto.replace(/^ · /, '')) + '</span></div>';
    }).join('') + '</div>';
  const actions = document.getElementById('modal-actions');
  function botones() {
    const n = mover.size + crear.size;
    actions.innerHTML =
      '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
      '<button class="modal-cancel" id="modal-mover-aqui-btn">Solo ' + escapeHtml(dia) + '</button>' +
      (n ? '<button class="modal-confirm" id="modal-mover-todos-btn">Mover en ' + escapeHtml(dia) + ' + ' + n + (n === 1 ? ' día' : ' días') + '</button>' : '');
    document.getElementById('modal-cancel-btn').onclick = cerrarModal;
    document.getElementById('modal-mover-aqui-btn').onclick = function () { hacerMoverMarcadas_(dia, van, destino, [], []); };
    if (n) document.getElementById('modal-mover-todos-btn').onclick = function () { hacerMoverMarcadas_(dia, van, destino, Array.from(mover), Array.from(crear)); };
  }
  [['data-dia-mover', mover], ['data-dia-crear', crear]].forEach(function (x) {
    custom.querySelectorAll('[' + x[0] + ']').forEach(function (c) {
      c.onchange = function () { x[1][c.checked ? 'add' : 'delete'](c.getAttribute(x[0])); botones(); };
    });
  });
  botones();
  document.getElementById('modal-overlay').style.display = 'flex';
}

function hacerMoverMarcadas_(dia, van, destino, mover, crear) {
  let omitidas = 0;
  porCadaMarcada_(dia, van, 'Moviendo', false, function (row, m) {
    const de = function (estado, lista) {
      return (m.dias || []).filter(function (d) { return d.estado === estado && lista.indexOf(d.dia) !== -1; }).map(function (d) { return d.dia; });
    };
    const aCrear = de('falta', crear);
    const dias = de('ok', mover).concat(aCrear);
    if (!dias.length) return llamarApi_('moverTiendaAgrupacionPlantilla', [dia, row, destino]);
    return llamarApi_('moverTiendaAgrupacionPlantillaDias', [dia, row, destino, dias, aCrear])
      .then(function (r) { omitidas += (r && r.omitidas) || 0; });
  }).then(function (res) {
    cerrarModal();
    const nDias = mover.length + crear.length;
    if (res.hechas) {
      mostrarToast(nTiendasPlantilla_(res.hechas) + (res.hechas === 1 ? ' movida a ' : ' movidas a ') + nombreCortoRutaPlantilla_(destino) +
        (nDias ? ' (también en ' + nDias + (nDias === 1 ? ' día' : ' días') + ' más)' : '') + (omitidas ? '. ' + omitidas + ' sin cambios' : ''));
    }
    cargarPlantilla_({ silencioso: true });
    avisarFallosMarcadas_('No se han podido mover ' + nTiendasPlantilla_(res.fallos.length), res.hechas, res.fallos);
  });
}

function confirmarEliminarTiendaPlantilla_(row) {
  row = Number(row);
  // Antes de pedir confirmación, se comprueba si esta misma tienda (misma
  // clave interna) aparece también en otros días. Si es así, se ofrece
  // borrarla de golpe en todos esos días a la vez, para no dejar "restos"
  // sueltos que luego salgan como huérfanos en Configuración tiendas.
  llamarApi_('otrasAparicionesTiendaPlantilla', [PLANTILLA_ESTADO.dia, row])
    .then(function (resultado) {
      const dias = (resultado && resultado.dias) || [];
      if (!dias.length) {
        appConfirmDeslizando({
          titulo: 'Eliminar tienda',
          texto: '¿Seguro que quieres eliminar esta tienda de la plantilla? Esta acción no se puede deshacer.',
          onConfirmar: function () { eliminarTiendaPlantilla_(row); }
        });
        return;
      }
      mostrarModalEliminarTiendaVariosDias_(row, dias);
    })
    .catch(mostrarErrorServidor);
}

/** Modal con 3 opciones cuando la tienda que se va a borrar también
 *  aparece en otros días: cancelar, borrar solo el día actual, o borrar
 *  de golpe en todos los días donde aparezca. */
function mostrarModalEliminarTiendaVariosDias_(row, dias) {
  appConfirmDeslizando({
    titulo: 'Esta tienda aparece en más días',
    texto: 'Esta misma tienda también está en: ' + dias.join(', ') + '. Si la borras solo aquí, seguirá existiendo con normalidad en esos otros días. Borra en todos solo si quieres quitarla por completo de la plantilla.',
    opciones: [
      { valor: 'aqui', etiqueta: 'Borrar solo en ' + PLANTILLA_ESTADO.dia },
      { valor: 'todos', etiqueta: 'Borrar en todos (' + (dias.length + 1) + ' días)' }
    ],
    onConfirmar: function (opcion) {
      if (opcion === 'todos') eliminarTiendaPlantillaTodosDias_(row);
      else eliminarTiendaPlantilla_(row);
    }
  });
}

/** Modal con 2 opciones cuando la tienda que se va a borrar tiene
 *  conteos guardados de días anteriores: borrarlos también (se pierden
 *  para siempre) o conservarlos (la tienda se oculta de la plantilla,
 *  pero su histórico sigue intacto y consultable en esos días). */
function mostrarModalEliminarTiendaConHistorico_(row, nConteos) {
  appConfirmDeslizando({
    titulo: 'Esta tienda tiene conteos guardados',
    texto: 'Esta tienda tiene ' + nConteos + ' conteo(s) guardado(s) de días anteriores. ¿Qué quieres hacer con ese histórico?',
    opciones: [
      { valor: 'conservar_historico', etiqueta: 'Conservar histórico (ocultar tienda)' },
      { valor: 'borrar_historico', etiqueta: 'Borrar también el histórico' }
    ],
    onConfirmar: function (opcion) { eliminarTiendaPlantilla_(row, opcion); }
  });
}

function eliminarTiendaPlantilla_(row, modo) {
  row = Number(row);
  const mutar = function () {
    const info = buscarTiendaPlantilla_(row);
    if (!info) return;
    info.seccion.tiendas.splice(info.seccion.tiendas.indexOf(info.tienda), 1);
    desplazarRowsPlantillaDesde_(row + 1, -1);
  };
  guardarPlantillaOptimista_(mutar, 'eliminarTiendaPlantilla', [PLANTILLA_ESTADO.dia, row, modo || null], 'Eliminada', null,
    function (err) {
      const m = err && err.message ? err.message : '';
      const match = /^REQUIERE_ELECCION_HISTORICO:(\d+)/.exec(m);
      if (match) {
        mostrarModalEliminarTiendaConHistorico_(row, Number(match[1]));
        return true; // ya gestionado: no mostrar el toast de error genérico
      }
      return false;
    });
}

/** Borra esta tienda de golpe en TODOS los días donde aparezca (misma
 *  clave interna). Como afecta a días que no se están viendo ahora mismo,
 *  se recarga la plantilla del día actual desde el servidor en vez de
 *  mutar el estado local a mano. */
function eliminarTiendaPlantillaTodosDias_(row) {
  row = Number(row);
  llamarApi_('eliminarTiendaPlantillaTodosDias', [PLANTILLA_ESTADO.dia, row])
    .then(function (resultado) {
      const eliminadas = (resultado && resultado.eliminadas) || 0;
      const ocultadas = (resultado && resultado.ocultadas) || 0;
      let mensaje;
      if (ocultadas > 0) {
        // Alguna(s) aparición(es) tenía(n) conteos guardados: no se han
        // borrado, solo se han ocultado (para conservar ese histórico).
        mensaje = 'Eliminada de ' + eliminadas + ' día(s)' +
          (ocultadas > 0 ? ', y ocultada (por tener histórico) en ' + ocultadas + ' día(s) más' : '');
      } else {
        mensaje = 'Eliminada de ' + eliminadas + ' día(s)';
      }
      mostrarToast(mensaje);
      cargarPlantilla_({ silencioso: true });
    })
    .catch(mostrarErrorServidor);
}

/** Punto de entrada del botón "Mover a otra agrupación" de cada fila de
 *  tienda. Reutiliza PLANTILLA_ESTADO.secciones (ya cargado en memoria)
 *  para ofrecer como destino cualquier otra agrupación del día actual, sin
 *  tener que pedir nada más al servidor todavía. */
function confirmarMoverTiendaPlantilla_(row) {
  row = Number(row);
  const info = buscarTiendaPlantilla_(row);
  if (!info) return;
  const seccionActual = info.seccion.nombre;
  const destinos = PLANTILLA_ESTADO.secciones
    .map(function (s) { return s.nombre; })
    .filter(function (nombre) { return nombre !== seccionActual; });
  if (!destinos.length) {
    mostrarToast('No hay otra agrupación en este día a la que mover esta tienda', true);
    return;
  }
  mostrarModalMoverTiendaPlantilla_(row, info.tienda.nombre, seccionActual, destinos);
}

/** Modal para elegir a qué agrupación (del mismo día) se mueve la tienda. */
function mostrarModalMoverTiendaPlantilla_(row, nombreTienda, seccionActual, destinos) {
  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Mover tienda de agrupación';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-campo">' +
      '<label>Tienda</label>' +
      '<input type="text" value="' + escapeAttr(nombreTienda) + '" readonly>' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label>Agrupación actual</label>' +
      '<input type="text" value="' + escapeAttr(seccionActual) + '" readonly>' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label for="modal-mover-destino">Mover a</label>' +
      '<select id="modal-mover-destino">' +
        '<option value="">Selecciona…</option>' +
        destinos.map(function (d) { return '<option value="' + escapeAttr(d) + '">' + escapeHtml(d) + '</option>'; }).join('') +
      '</select>' +
    '</div>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Continuar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    sup: plNombreDia_(PLANTILLA_ESTADO.dia),
    listo: function () { return !!document.getElementById('modal-mover-destino').value || 'Elige a qué agrupación se mueve'; }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const destino = document.getElementById('modal-mover-destino').value;
    if (!destino) return;
    cerrarModal();
    prepararMoverTiendaPlantilla_(row, destino);
  };
}

/** Tras elegir la agrupación destino, se mira qué pasaría en los OTROS
 *  días donde está esta misma tienda (misma clave interna). Si no está en
 *  ningún otro día, se mueve solo aquí sin preguntar; si no, se abre la
 *  ventana para elegir en qué días moverla (y crear la agrupación en los
 *  días que no la tengan). */
function prepararMoverTiendaPlantilla_(row, destino) {
  llamarApi_('simularMoverTiendaAgrupacionDias', [PLANTILLA_ESTADO.dia, row, destino])
    .then(function (sim) {
      const dias = (sim && sim.dias) || [];
      if (!dias.length) {
        moverTiendaAgrupacionPlantilla_(row, destino);
        return;
      }
      mostrarModalMoverTiendaVariosDias_(row, destino, sim);
    })
    .catch(mostrarErrorServidor);
}

/** Nombre de la agrupación sin el paréntesis de ubicación/hora. */
function nombreCortoRutaPlantilla_(nombre) {
  return String(nombre || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Ventana «Esta tienda aparece en más días»: un renglón por cada otro día
 *  donde está la tienda.
 *   - ok: casilla marcada (se mueve también ese día).
 *   - falta: ese día no existe la agrupación destino; casilla aparte, sin
 *     marcar, para crearla ahí y mover la tienda.
 *   - igual / duplicada / ambigua: en gris, no se toca (ambigua: ese día
 *     la agencia sale varias veces y ninguna salida encaja). */
function mostrarModalMoverTiendaVariosDias_(row, destino, sim) {
  const dia = PLANTILLA_ESTADO.dia;
  const tienda = (sim && sim.tienda) || '';
  const otros = (sim && sim.dias) || [];
  const info = buscarTiendaPlantilla_(Number(row));
  const origen = info ? info.seccion.nombre : '';
  // Si se mueve entre dos salidas de la misma agencia, el nombre corto sería
  // el mismo en los dos lados: entonces se enseñan los nombres completos.
  const mismaAgencia = !!origen && nombreCortoRutaPlantilla_(origen) === nombreCortoRutaPlantilla_(destino);
  const corto = function (n) { return mismaAgencia ? String(n || '') : nombreCortoRutaPlantilla_(n); };
  const destinoCorto = corto(destino);
  const mover = new Set(otros.filter(function (d) { return d.estado === 'ok'; }).map(function (d) { return d.dia; }));
  const crear = new Set();
  const hayFalta = otros.some(function (d) { return d.estado === 'falta'; });

  const box = document.getElementById('modal-box');
  box.classList.remove('ancho', 'usuario-form', 'peligro');
  box.classList.add('medio');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Esta tienda aparece en más días';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<p class="modal-campo-ayuda" style="margin:0 0 10px;font-size:13.5px;">Has movido <b>' + escapeHtml(tienda) + '</b>' +
      (origen ? ' de <b>' + escapeHtml(corto(origen)) + '</b>' : '') +
      ' a <b>' + escapeHtml(destinoCorto) + '</b> en ' + escapeHtml(dia) + '. ¿La muevo también en los demás días?</p>' +
    '<div class="plantilla-dias-destino">' +
      otros.map(function (d) {
        const diaHtml = '<b>' + escapeHtml(d.dia) + '</b>';
        if (d.estado === 'ok') {
          return '<label class="plantilla-dia-destino">' +
            '<input type="checkbox" data-dia-mover="' + escapeAttr(d.dia) + '" checked>' + diaHtml +
            '<span class="det">' + escapeHtml(corto(d.actual)) + ' → ' + escapeHtml(mismaAgencia ? (d.destino || destino) : destinoCorto) + '</span>' +
          '</label>';
        }
        if (d.estado === 'falta') {
          return '<div class="plantilla-dia-destino falta">' +
            '<span class="plantilla-dia-destino-av">!</span>' + diaHtml +
            '<span class="det">' + escapeHtml(destinoCorto) + ' no está creada ese día</span>' +
            '<label class="plantilla-dia-destino-crear"><input type="checkbox" data-dia-crear="' + escapeAttr(d.dia) + '">' +
              'Crearla en ' + escapeHtml(d.dia) + ' y mover la tienda</label>' +
          '</div>';
        }
        const esIgual = d.estado === 'igual';
        const motivo = esIgual
          ? 'ya está en ' + escapeHtml(mismaAgencia ? (d.destino || destino) : destinoCorto)
          : d.estado === 'ambigua'
            ? escapeHtml(nombreCortoRutaPlantilla_(destino)) + ' sale varias veces ese día: muévela a mano en ' + escapeHtml(d.dia)
            : escapeHtml(destinoCorto) + ' ya tiene una tienda con ese número: no se toca';
        return '<div class="plantilla-dia-destino deshabilitado">' +
          (esIgual ? '<span class="plantilla-dia-destino-ok">✓</span>' : '<span class="plantilla-dia-destino-av">!</span>') +
          diaHtml + '<span class="det">' + motivo + '</span></div>';
      }).join('') +
    '</div>' +
    (hayFalta
      ? '<p class="plantilla-dias-nota">Si se crea, se pone igual que en ' + escapeHtml(dia) + ' (ubicación, hora y casillas PESO, C.EXPRESS…), en el mismo sitio (debajo de la misma ruta que aquí), con esta tienda dentro. Grupos de palets y notas de carga no se copian.</p>'
      : '');

  custom.querySelectorAll('[data-dia-mover]').forEach(function (chk) {
    chk.onchange = function () {
      const d = chk.getAttribute('data-dia-mover');
      if (chk.checked) mover.add(d); else mover.delete(d);
      pintarBotones();
    };
  });
  custom.querySelectorAll('[data-dia-crear]').forEach(function (chk) {
    chk.onchange = function () {
      const d = chk.getAttribute('data-dia-crear');
      if (chk.checked) crear.add(d); else crear.delete(d);
      pintarBotones();
    };
  });

  const actions = document.getElementById('modal-actions');
  function pintarBotones() {
    const n = mover.size + crear.size;
    actions.innerHTML =
      '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
      '<button class="modal-cancel" id="modal-mover-aqui-btn">Solo ' + escapeHtml(dia) + '</button>' +
      (n ? '<button class="modal-confirm" id="modal-mover-todos-btn">Mover en ' + escapeHtml(dia) + ' + ' + n + ' día' + (n === 1 ? '' : 's') + '</button>' : '');
    document.getElementById('modal-cancel-btn').onclick = cerrarModal;
    document.getElementById('modal-mover-aqui-btn').onclick = function () { cerrarModal(); moverTiendaAgrupacionPlantilla_(row, destino); };
    const btnTodos = document.getElementById('modal-mover-todos-btn');
    if (btnTodos) {
      btnTodos.onclick = function () {
        cerrarModal();
        moverTiendaAgrupacionPlantillaDias_(row, destino, Array.from(mover).concat(Array.from(crear)), Array.from(crear));
      };
    }
  }
  pintarBotones();
  document.getElementById('modal-overlay').style.display = 'flex';
}

/** Mueve la tienda aquí y en los días elegidos, creando antes la
 *  agrupación en los días de "crear". */
function moverTiendaAgrupacionPlantillaDias_(row, destino, dias, crear) {
  mostrarModalCargando('Moviendo la tienda…');
  llamarApi_('moverTiendaAgrupacionPlantillaDias', [PLANTILLA_ESTADO.dia, row, destino, dias, crear])
    .then(function (res) {
      cerrarModal();
      const movidas = (res && res.movidas) || 0;
      const creadas = (res && res.creadas) || 0;
      const omitidas = (res && res.omitidas) || 0;
      mostrarToast(
        'Tienda movida a "' + nombreCortoRutaPlantilla_(destino) + '"' +
        (movidas ? ' (también en ' + movidas + ' día' + (movidas === 1 ? '' : 's') + ' más)' : '') +
        (creadas ? '. Agrupación creada en ' + creadas + ' día' + (creadas === 1 ? '' : 's') : '') +
        (omitidas ? '. ' + omitidas + ' sin cambios' : '')
      );
      cargarPlantilla_({ silencioso: true });
    })
    .catch(function (err) {
      cerrarModal();
      mostrarErrorServidor(err);
      cargarPlantilla_({ silencioso: true });
    });
}

/** Mueve la tienda SOLO en el día que se está viendo ahora mismo. Como
 *  afecta a la numeración de filas (la tienda pasa a otra ruta, así que
 *  cambia su posición en el orden general del día), se recarga la
 *  plantilla desde el servidor en vez de mutar el estado local a mano
 *  (mismo motivo que moverTiendaPlantilla_ / eliminarTiendaPlantillaTodosDias_). */
function moverTiendaAgrupacionPlantilla_(row, destino) {
  llamarApi_('moverTiendaAgrupacionPlantilla', [PLANTILLA_ESTADO.dia, row, destino])
    .then(function () {
      mostrarToast('Tienda movida a "' + destino + '"');
      cargarPlantilla_({ silencioso: true });
    })
    .catch(mostrarErrorServidor);
}

/** Mueve esta tienda (misma clave interna) en TODOS los días donde
 *  aparezca, a la agrupación con el mismo nombre elegido. */
function moverTiendaAgrupacionPlantillaTodosDias_(row, destino) {
  llamarApi_('moverTiendaAgrupacionPlantillaTodosDias', [PLANTILLA_ESTADO.dia, row, destino])
    .then(function (resultado) {
      const movidas = (resultado && resultado.movidas) || 0;
      const omitidas = (resultado && resultado.omitidas) || 0;
      mostrarToast(
        'Movida en ' + movidas + ' día(s)' +
        (omitidas ? ' (' + omitidas + ' sin cambios: ese día no tiene esa agrupación, o ya tiene una tienda con ese número)' : '')
      );
      cargarPlantilla_({ silencioso: true });
    })
    .catch(mostrarErrorServidor);
}

function moverTiendaPlantilla_(row, direccion) {
  // El backend es quien decide cómo se reordenan las filas físicas; se
  // pide la plantilla otra vez, pero en modo "silencioso" (sin loader ni
  // salto de scroll) para que no se sienta como una recarga completa.
  llamarApi_('moverTiendaPlantilla', [PLANTILLA_ESTADO.dia, Number(row), direccion])
    .then(function () { cargarPlantilla_({ silencioso: true }); })
    .catch(mostrarErrorServidor);
}

/* ---------------- ARRASTRAR TIENDAS DENTRO DE SU RUTA ----------------
 * Cada fila tiene un asa (icono de puntitos). Se arrastra con ratón o con
 * el dedo (pointer events) y solo se puede mover dentro de la misma ruta.
 * Si mientras se arrastra el puntero se acerca al borde de arriba/abajo de
 * la pantalla, la página se desplaza sola (rutas largas de 30+ tiendas).
 * Al soltar se mira si esa tienda está en la misma ruta otros días y, si
 * es así, se pregunta si colocarla igual (debajo de la misma vecina) en
 * esos días también -- ver alSoltarTiendaPlantilla_. */

/** Elemento que hace scroll vertical y contiene a `el` (o window). */
function contenedorScrollPlantilla_(el) {
  let n = el && el.parentElement;
  while (n && n !== document.body && n !== document.documentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n;
    n = n.parentElement;
  }
  return window;
}

function activarArrastreTiendasPlantilla_(listaEl) {
  listaEl.querySelectorAll('[data-asa-row], [data-asa-puntual]').forEach(function (asa) {
    asa.onpointerdown = function (ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      // Mientras se guarda un movimiento anterior (hasta que se repinta la
      // plantilla) no se deja arrastrar otra: los "row" estarían desfasados.
      if (document.body.classList.contains('plantilla-guardando-orden')) return;
      const fila = asa.closest('.plantilla-tienda');
      const cont = fila && fila.parentElement;
      if (!fila || !cont) return;
      ev.preventDefault();

      // Las filas puntuales (conteo especial) también cuentan para colocar.
      const filasDe = function () { return Array.prototype.filter.call(cont.children, function (el) { return el.classList.contains('plantilla-tienda'); }); };
      const claveFila = function (el) { return el.getAttribute('data-tienda-row') || ('p' + el.getAttribute('data-puntual-id')); };
      const ordenInicial = filasDe().map(claveFila).join(',');
      const scroller = contenedorScrollPlantilla_(cont);
      let ultimoY = ev.clientY;
      let rafId = null;

      fila.classList.add('arrastrando');
      document.body.classList.add('plantilla-arrastrando');

      function recolocar(y) {
        const hermanas = filasDe().filter(function (el) { return el !== fila; });
        let siguiente = null;
        for (let i = 0; i < hermanas.length; i++) {
          const r = hermanas[i].getBoundingClientRect();
          if (y < r.top + r.height / 2) { siguiente = hermanas[i]; break; }
        }
        if (siguiente) {
          if (fila.nextSibling !== siguiente) cont.insertBefore(fila, siguiente);
        } else {
          const ultima = hermanas[hermanas.length - 1];
          if (ultima && ultima.nextSibling !== fila) cont.insertBefore(fila, ultima.nextSibling);
        }
        // La primera fila lleva la clase "primera" (sin borde superior).
        filasDe().forEach(function (el, i) { el.classList.toggle('primera', i === 0); });
      }

      function autoScroll() {
        const alto = scroller === window ? window.innerHeight : scroller.getBoundingClientRect().bottom;
        const arriba = scroller === window ? 0 : scroller.getBoundingClientRect().top;
        const margen = 70;
        let v = 0;
        if (ultimoY < arriba + margen) v = -Math.ceil((arriba + margen - ultimoY) / 4);
        else if (ultimoY > alto - margen) v = Math.ceil((ultimoY - (alto - margen)) / 4);
        if (v) {
          if (scroller === window) window.scrollBy(0, v); else scroller.scrollTop += v;
          recolocar(ultimoY);
        }
        rafId = requestAnimationFrame(autoScroll);
      }
      rafId = requestAnimationFrame(autoScroll);

      function onMove(ev2) {
        ev2.preventDefault();
        ultimoY = ev2.clientY;
        recolocar(ultimoY);
      }
      function onUp() {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        cancelAnimationFrame(rafId);
        fila.classList.remove('arrastrando');
        document.body.classList.remove('plantilla-arrastrando');

        const ordenFinal = filasDe().map(claveFila).join(',');
        if (ordenFinal === ordenInicial) return;

        let anterior = fila.previousElementSibling;
        while (anterior && !anterior.classList.contains('plantilla-tienda')) anterior = anterior.previousElementSibling;

        // Tienda puntual: se guarda su posición solo en el cambio puntual
        // (no se toca su fila en la agrupación de siempre).
        const puntualId = fila.getAttribute('data-puntual-id');
        if (puntualId) {
          fila.classList.add('recien-movida');
          document.body.classList.add('plantilla-guardando-orden');
          const antPuntual = anterior ? anterior.getAttribute('data-puntual-id') : null;
          const antRow = (anterior && !antPuntual) ? Number(anterior.getAttribute('data-tienda-row')) : null;
          llamarApi_('colocarCambioPuntual', [puntualId, PLANTILLA_ESTADO.dia, antRow, antPuntual])
            .then(function () { mostrarToast('Tienda puntual colocada'); })
            .catch(mostrarErrorServidor)
            .then(function () { cargarPlantilla_({ silencioso: true }); });
          return;
        }
        // Tienda normal: la referencia es la tienda normal anterior (las
        // puntuales que haya en medio no cuentan).
        while (anterior && (!anterior.classList.contains('plantilla-tienda') || anterior.getAttribute('data-puntual-id'))) anterior = anterior.previousElementSibling;
        const row = Number(fila.getAttribute('data-tienda-row'));
        const rowDebajo = anterior ? Number(anterior.getAttribute('data-tienda-row')) : null;
        fila.classList.add('recien-movida');
        document.body.classList.add('plantilla-guardando-orden');
        alSoltarTiendaPlantilla_(row, rowDebajo);
      }
      document.addEventListener('pointermove', onMove, { passive: false });
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    };
  });
}

/** Tras soltar una tienda en su nueva posición: se simula el cambio en
 *  todos los días donde existe la misma ruta. Si la tienda no está en
 *  ningún otro día (o ya está bien colocada en todos), se guarda solo el
 *  día actual sin preguntar; si no, se abre el modal de "otros días". */
function alSoltarTiendaPlantilla_(row, rowDebajo) {
  const dia = PLANTILLA_ESTADO.dia;
  llamarApi_('colocarTiendaPlantilla', [dia, row, rowDebajo, null, true])
    .then(function (sim) {
      const otros = (sim && sim.dias ? sim.dias : []).filter(function (d) {
        return d.dia !== dia && (d.estado === 'ok' || d.estado === 'igual' || d.estado === 'sin_vecina');
      });
      const hayQueCambiar = otros.some(function (d) { return d.estado === 'ok'; });
      if (!hayQueCambiar) {
        guardarColocacionTiendaPlantilla_(row, rowDebajo, []);
        return;
      }
      mostrarModalColocarOtrosDias_(row, rowDebajo, sim, otros);
    })
    .catch(function (err) {
      mostrarErrorServidor(err);
      cargarPlantilla_({ silencioso: true });
    });
}

function guardarColocacionTiendaPlantilla_(row, rowDebajo, diasExtra) {
  llamarApi_('colocarTiendaPlantilla', [PLANTILLA_ESTADO.dia, row, rowDebajo, diasExtra, false])
    .then(function (res) {
      const aplicados = (res && res.dias ? res.dias : []).filter(function (d) { return d.dia !== PLANTILLA_ESTADO.dia && d.estado === 'ok'; });
      mostrarToast(aplicados.length ? ('Tienda movida (también en ' + aplicados.length + ' día' + (aplicados.length === 1 ? '' : 's') + ' más)') : 'Tienda movida');
      cargarPlantilla_({ silencioso: true });
    })
    .catch(function (err) {
      mostrarErrorServidor(err);
      cargarPlantilla_({ silencioso: true });
    });
}

function mostrarModalColocarOtrosDias_(row, rowDebajo, sim, otros) {
  const dia = PLANTILLA_ESTADO.dia;
  const tienda = sim.tienda || '';
  const vecina = sim.vecina || '';
  const marcados = new Set(otros.filter(function (d) { return d.estado === 'ok'; }).map(function (d) { return d.dia; }));

  const xBtn = document.getElementById('modal-cerrar-x');
  function restaurarX() { xBtn.onclick = cerrarModal; }
  // Si se cierra con la X sin elegir, la fila ya se ha movido en pantalla
  // pero no se ha guardado nada: se recarga para volver a como estaba.
  xBtn.onclick = function () { restaurarX(); cerrarModal(); cargarPlantilla_({ silencioso: true }); };

  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.add('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Esta tienda aparece en más días';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const destinoTxt = vecina ? ('justo debajo de <b>' + escapeHtml(vecina) + '</b>') : 'la <b>primera</b> de la ruta';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';

  function pintar() {
    custom.innerHTML =
      '<p class="modal-campo-ayuda" style="margin:0 0 10px;font-size:13.5px;">Has puesto <b>' + escapeHtml(tienda) + '</b> ' + destinoTxt + ' en ' + escapeHtml(dia) + '. ¿La coloco igual en los demás días?</p>' +
      '<div class="plantilla-dias-destino">' +
        otros.map(function (d) {
          if (d.estado === 'ok') {
            return '<label class="plantilla-dia-destino">' +
              '<input type="checkbox" data-dia-colocar="' + escapeAttr(d.dia) + '"' + (marcados.has(d.dia) ? ' checked' : '') + '>' +
              '<b>' + escapeHtml(d.dia) + '</b>' +
              '<span class="det">ahora ' + d.posAntes + 'ª de ' + d.total + ' → pasa a ' + d.posDespues + 'ª</span>' +
            '</label>';
          }
          if (d.estado === 'igual') {
            return '<div class="plantilla-dia-destino deshabilitado"><span class="plantilla-dia-destino-ok">✓</span><b>' + escapeHtml(d.dia) + '</b><span class="det">ya está en ese sitio</span></div>';
          }
          return '<div class="plantilla-dia-destino deshabilitado"><span class="plantilla-dia-destino-av">!</span><b>' + escapeHtml(d.dia) + '</b><span class="det">' + escapeHtml(vecina) + ' no está ese día en esta ruta: no se toca</span></div>';
        }).join('') +
      '</div>';
    custom.querySelectorAll('[data-dia-colocar]').forEach(function (chk) {
      chk.onchange = function () {
        const d = chk.getAttribute('data-dia-colocar');
        if (chk.checked) marcados.add(d); else marcados.delete(d);
        pintarBotones();
      };
    });
  }

  const actions = document.getElementById('modal-actions');
  function pintarBotones() {
    const n = marcados.size;
    actions.innerHTML =
      '<button class="modal-cancel" id="modal-colocar-solo-btn">Solo ' + escapeHtml(dia) + '</button>' +
      (n ? '<button class="modal-confirm" id="modal-colocar-todos-btn">Aplicar en ' + escapeHtml(dia) + ' + ' + n + ' día' + (n === 1 ? '' : 's') + '</button>' : '');
    document.getElementById('modal-colocar-solo-btn').onclick = function () {
      restaurarX(); cerrarModal();
      guardarColocacionTiendaPlantilla_(row, rowDebajo, []);
    };
    const btnTodos = document.getElementById('modal-colocar-todos-btn');
    if (btnTodos) {
      btnTodos.onclick = function () {
        restaurarX(); cerrarModal();
        guardarColocacionTiendaPlantilla_(row, rowDebajo, Array.from(marcados));
      };
    }
  }

  pintar();
  pintarBotones();
  document.getElementById('modal-overlay').style.display = 'flex';
}

/* ---------------- MOVER UNA RUTA DE GOLPE ----------------
 * Botón «Mover» de la cabecera de cada ruta: arriba del todo, abajo del
 * todo o justo debajo de otra ruta del mismo día, sin tener que ir
 * pulsando la flechita una y otra vez. Solo en el día que se está viendo. */
function abrirModalColocarRutaPlantilla_(nombreRuta) {
  const dia = PLANTILLA_ESTADO.dia;
  const nombres = PLANTILLA_ESTADO.secciones.map(function (s) { return s.nombre; });
  const pos = nombres.indexOf(nombreRuta);
  if (pos === -1) return;
  const total = nombres.length;
  const otras = nombres.filter(function (n) { return n !== nombreRuta; });
  const corto = nombreCortoRutaPlantilla_;

  const box = document.getElementById('modal-box');
  box.classList.remove('ancho', 'usuario-form', 'peligro');
  box.classList.add('medio');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Mover ' + corto(nombreRuta);
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const icoArriba = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14M12 20V9M7 13l5-5 5 5"/></svg>';
  const icoAbajo = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20h14M12 4v11M7 11l5 5 5-5"/></svg>';
  const icoDebajo = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M8 14l4 4 4-4M12 10v8"/></svg>';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<p class="colocar-ruta-pos">Ahora es la <b>' + (pos + 1) + 'ª de ' + total + '</b> en ' + escapeHtml(dia) + '.</p>' +
    '<div class="colocar-ruta-opciones">' +
      '<button type="button" class="colocar-ruta-op" data-colocar-donde="arriba"' + (pos === 0 ? ' disabled' : '') + '>' +
        '<span class="ico">' + icoArriba + '</span><span>Arriba del todo<span class="sub">' +
        (pos === 0 ? 'Ya es la primera' : 'Pasa a ser la 1ª, encima de ' + escapeHtml(corto(nombres[0]))) + '</span></span></button>' +
      '<button type="button" class="colocar-ruta-op" data-colocar-donde="abajo"' + (pos === total - 1 ? ' disabled' : '') + '>' +
        '<span class="ico">' + icoAbajo + '</span><span>Abajo del todo<span class="sub">' +
        (pos === total - 1 ? 'Ya es la última' : 'Pasa a ser la ' + total + 'ª, debajo de ' + escapeHtml(corto(nombres[total - 1]))) + '</span></span></button>' +
      '<div class="colocar-ruta-op debajo">' +
        '<span class="ico">' + icoDebajo + '</span><span>Justo debajo de</span>' +
        '<select id="colocar-ruta-debajo">' +
          '<option value="">Elige una ruta…</option>' +
          otras.map(function (n) { return '<option value="' + escapeAttr(n) + '">' + escapeHtml(n) + '</option>'; }).join('') +
        '</select>' +
      '</div>' +
    '</div>';

  const select = document.getElementById('colocar-ruta-debajo');
  const actions = document.getElementById('modal-actions');
  function pintarBotones() {
    const elegida = select.value;
    // Sin elegir, o si la elegida es la que ya tiene encima (no cambiaría
    // nada), el botón va apagado.
    const apagado = !elegida || (pos > 0 && elegida === nombres[pos - 1]);
    actions.innerHTML =
      '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
      (elegida
        ? '<button class="modal-confirm" id="modal-confirm-btn"' + (apagado ? ' disabled' : '') + '>Mover debajo de ' + escapeHtml(corto(elegida)) + '</button>'
        : '');
    document.getElementById('modal-cancel-btn').onclick = cerrarModal;
    const btn = document.getElementById('modal-confirm-btn');
    if (btn) btn.onclick = function () { colocarRutaPlantilla_(nombreRuta, 'debajo', select.value); };
    ventanaConCabecera_({ sup: plNombreDia_(dia) });
  }
  select.addEventListener('change', pintarBotones);
  select.addEventListener('input', pintarBotones);
  custom.querySelectorAll('[data-colocar-donde]').forEach(function (b) {
    b.onclick = function () { colocarRutaPlantilla_(nombreRuta, b.getAttribute('data-colocar-donde'), null); };
  });
  pintarBotones();
  document.getElementById('modal-overlay').style.display = 'flex';
}

function colocarRutaPlantilla_(nombreRuta, donde, debajoDe) {
  cerrarModal();
  llamarApi_('colocarRutaPlantilla', [PLANTILLA_ESTADO.dia, nombreRuta, donde, debajoDe])
    .then(function () {
      mostrarToast('Ruta movida');
      cargarPlantilla_({ silencioso: true });
      // Que se vea dónde ha quedado.
      setTimeout(function () {
        const el = document.querySelector('.plantilla-ruta[data-ruta-nombre="' + cssEscapeAtributo(nombreRuta) + '"]');
        if (el && typeof desplazarHasta_ === 'function') desplazarHasta_(el, 'center');
      }, 700);
    })
    .catch(mostrarErrorServidor);
}

function moverRutaPlantilla_(nombreRuta, direccion) {
  // Igual que moverTiendaPlantilla_, pero moviendo la ruta entera (el
  // backend mueve en bloque título, notas de carga, cabecera y tiendas).
  llamarApi_('moverRutaPlantilla', [PLANTILLA_ESTADO.dia, nombreRuta, direccion])
    .then(function () { cargarPlantilla_({ silencioso: true }); })
    .catch(mostrarErrorServidor);
}

function guardarNotaCargaPlantilla_(row, idSeguro) {
  row = Number(row);
  const texto = document.getElementById(idSeguro).value;
  const mutar = function () {
    const info = buscarNotaCargaPlantilla_(row);
    if (info) info.nota.texto = texto;
  };
  guardarPlantillaOptimista_(mutar, 'editarNotaCargaPlantilla', [PLANTILLA_ESTADO.dia, row, texto], 'Guardado');
}

function confirmarEliminarNotaCargaPlantilla_(row) {
  appConfirmDeslizando({
    titulo: 'Eliminar nota de carga',
    texto: '¿Seguro que quieres eliminar esta nota de carga? Esta acción no se puede deshacer.',
    onConfirmar: function () {
      const r = Number(row);
      const mutar = function () {
        const info = buscarNotaCargaPlantilla_(r);
        if (!info) return;
        info.seccion.notasCarga.splice(info.seccion.notasCarga.indexOf(info.nota), 1);
        desplazarRowsPlantillaDesde_(r + 1, -1);
      };
      guardarPlantillaOptimista_(mutar, 'eliminarNotaCargaPlantilla', [PLANTILLA_ESTADO.dia, r], 'Eliminada');
    }
  });
}

function abrirModalAnadirNotaCargaPlantilla_(nombreRuta) {
  appPrompt('Añadir nota de carga', 'Ej: 1 CAMIÓN 33 P. + RESTOS TODOS LOS LUNES', function (texto) {
    if (!texto || !texto.trim()) return;
    // Inserta una fila nueva -- el backend decide en qué fila exacta
    // queda, así que hace falta volver a pedir la plantilla; se hace en
    // modo "silencioso" (sin loader ni salto de scroll).
    llamarApi_('añadirNotaCargaPlantilla', [PLANTILLA_ESTADO.dia, nombreRuta, texto.trim()])
      .then(function () { mostrarToast('Nota añadida'); cargarPlantilla_({ silencioso: true }); })
      .catch(mostrarErrorServidor);
  });
}

function abrirModalNotaTiendaPlantilla_(fila, notaActual) {
  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Comentario de la tienda';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-campo">' +
      '<label for="modal-nota-texto">Comentario (solo para esta tienda)</label>' +
      '<input type="text" id="modal-nota-texto" value="' + escapeAttr(notaActual || '') + '" placeholder="Déjalo vacío para quitar el comentario">' +
    '</div>' +
    '<p class="modal-campo-ayuda" style="margin:2px 0 0;">Para poner un límite de palets compartido entre varias tiendas, usa el botón "Grupos de palets" de la cabecera de la ruta.</p>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    (notaActual ? '<button class="modal-cancel" id="modal-quitar-nota-btn" style="margin-right:auto;">Quitar comentario</button>' : '') +
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    sup: plNombreDia_(PLANTILLA_ESTADO.dia),
    listo: function () {
      return document.getElementById('modal-nota-texto').value.trim() !== String(notaActual || '').trim() || (notaActual ? 'No hay cambios que guardar' : 'Escribe el comentario');
    }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;

  if (notaActual) {
    document.getElementById('modal-quitar-nota-btn').onclick = function () {
      cerrarModal();
      llamarApi_('editarNotaTiendaPlantilla', [PLANTILLA_ESTADO.dia, fila, ''])
        .then(function () { mostrarToast('Comentario eliminado'); cargarPlantilla_({ silencioso: true }); })
        .catch(mostrarErrorServidor);
    };
  }

  document.getElementById('modal-confirm-btn').onclick = function () {
    const texto = document.getElementById('modal-nota-texto').value.trim();
    cerrarModal();
    llamarApi_('editarNotaTiendaPlantilla', [PLANTILLA_ESTADO.dia, fila, texto])
      .then(function () { mostrarToast('Guardado'); cargarPlantilla_({ silencioso: true }); })
      .catch(mostrarErrorServidor);
  };

  setTimeout(function () { document.getElementById('modal-nota-texto').focus(); }, 50);
}

/**
 * Modal de "Quitar en este orden" a nivel de RUTA (botón en la cabecera de
 * la agrupación en "Rutas y tiendas"). Sustituye al viejo sistema de un
 * campo de texto libre por tienda: aquí se eligen y ordenan directamente
 * las tiendas de esa misma ruta (checkbox + flechas subir/bajar), así que
 * nunca se puede escribir el nombre de una tienda que no está en la ruta
 * ni que esté mal escrito.
 */
function abrirModalOrdenRetiradaPlantilla_(nombreRuta) {
  const seccion = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreRuta; });
  if (!seccion) return;

  // Estado local del modal: array de "row" (mismo identificador que usa
  // el resto de "Rutas y tiendas") en el orden en que se deben quitar.
  // Se parte del orden ya guardado (seccion.ordenRetirada, ya viene
  // ordenado desde el backend).
  let orden = (seccion.ordenRetirada || []).map(function (o) { return o.row; });
  const ordenAntes = JSON.stringify(orden);

  document.getElementById('modal-box').classList.add('ancho');
  document.getElementById('modal-box').classList.add('orden-retirada-modal');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Orden de retirada — ' + nombreRuta;
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';

  function nombreLimpio(t) { return quitarCodigoTienda(quitarMarcadorNombre(t.nombre)); }
  function tiendaPorRow(row) { return seccion.tiendas.find(function (t) { return t.row === row; }); }

  // Arrastre con puntero (ratón o dedo) dentro de la lista de "Orden de
  // retirada". Se escucha el movimiento/soltado en el "document" (no en el
  // propio icono) porque, si el puntero se mueve deprisa, puede salirse
  // por un instante de un icono tan pequeño y se perdería el arrastre.
  function activarArrastre(lista) {
    lista.querySelectorAll('[data-orden-handle]').forEach(function (handle) {
      handle.onpointerdown = function (ev) {
        if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
        const item = handle.closest('.modal-orden-item');
        if (!item) return;
        ev.preventDefault();
        item.classList.add('arrastrando');

        function actualizarNumeros() {
          Array.prototype.forEach.call(lista.children, function (el, i) {
            const badge = el.querySelector('.modal-orden-pos');
            if (badge) badge.textContent = (i + 1) + 'º';
          });
        }
        function onMove(ev2) {
          ev2.preventDefault();
          const y = ev2.clientY;
          const hermanos = Array.prototype.filter.call(lista.children, function (el) { return el !== item; });
          let siguiente = null;
          for (let i = 0; i < hermanos.length; i++) {
            const r = hermanos[i].getBoundingClientRect();
            if (y < r.top + r.height / 2) { siguiente = hermanos[i]; break; }
          }
          if (siguiente) lista.insertBefore(item, siguiente); else lista.appendChild(item);
          actualizarNumeros();
        }
        function onUp() {
          document.removeEventListener('pointermove', onMove);
          document.removeEventListener('pointerup', onUp);
          document.removeEventListener('pointercancel', onUp);
          item.classList.remove('arrastrando');
          // El DOM ya está en el orden final: se traduce a la lista `orden`.
          orden = Array.prototype.map.call(lista.children, function (el) {
            return Number(el.getAttribute('data-row'));
          });
          pintar();
        }
        document.addEventListener('pointermove', onMove, { passive: false });
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
      };
    });
  }

  function pintar() {
    const disponibles = seccion.tiendas.filter(function (t) { return orden.indexOf(t.row) === -1; });

    const disponiblesHtml = disponibles.map(function (t) {
      return (
        '<div class="modal-orden-item" data-row="' + t.row + '">' +
          '<label class="modal-orden-check">' +
            '<input type="checkbox" data-orden-check="' + t.row + '">' +
            '<span>' + escapeHtml(nombreLimpio(t)) + '</span>' +
          '</label>' +
        '</div>'
      );
    }).join('');

    const seleccionadasHtml = orden.map(function (row, i) {
      const t = tiendaPorRow(row);
      if (!t) return '';
      return (
        '<div class="modal-orden-item marcada" data-row="' + row + '">' +
          '<span class="modal-orden-handle" data-orden-handle title="Arrastrar para reordenar">' +
            '<svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor"><circle cx="2" cy="2" r="1.4"/><circle cx="8" cy="2" r="1.4"/><circle cx="2" cy="7" r="1.4"/><circle cx="8" cy="7" r="1.4"/><circle cx="2" cy="12" r="1.4"/><circle cx="8" cy="12" r="1.4"/></svg>' +
          '</span>' +
          '<label class="modal-orden-check">' +
            '<input type="checkbox" data-orden-check="' + row + '" checked>' +
            '<span>' + escapeHtml(nombreLimpio(t)) + '</span>' +
          '</label>' +
          '<span class="modal-orden-pos">' + (i + 1) + 'º</span>' +
        '</div>'
      );
    }).join('');

    custom.innerHTML =
      '<p class="modal-campo-ayuda" style="margin:0 0 12px;">Marca las tiendas que hay que quitar del camión. Para ponerlas en orden, arrastra cada una (con el icono de puntitos) dentro de "Orden de retirada": el número se pone solo.</p>' +
      '<div class="modal-orden-columnas">' +
        '<div class="modal-orden-col">' +
          '<div class="modal-orden-col-titulo">Tiendas de la ruta</div>' +
          '<div class="modal-orden-lista" id="orden-disponibles">' + (disponiblesHtml || '<div class="festivos-item-vacio">Todas están seleccionadas.</div>') + '</div>' +
        '</div>' +
        '<div class="modal-orden-col">' +
          '<div class="modal-orden-col-titulo">Orden de retirada <span class="modal-orden-col-contador">(' + orden.length + ')</span></div>' +
          '<div class="modal-orden-lista" id="orden-seleccionadas">' + (seleccionadasHtml || '<div class="festivos-item-vacio">Marca alguna tienda de la izquierda.</div>') + '</div>' +
        '</div>' +
      '</div>' +
      (seccion.tiendas.length ? '' : '<div class="festivos-item-vacio">Esta ruta no tiene tiendas.</div>');

    custom.querySelectorAll('[data-orden-check]').forEach(function (chk) {
      chk.onchange = function () {
        const row = Number(chk.getAttribute('data-orden-check'));
        if (chk.checked) {
          if (orden.indexOf(row) === -1) orden.push(row);
        } else {
          orden = orden.filter(function (r) { return r !== row; });
        }
        pintarTodo();
      };
    });

    activarArrastre(document.getElementById('orden-seleccionadas'));
  }
  const actions = document.getElementById('modal-actions');
  function pintarAcciones() {
    actions.innerHTML =
      (orden.length ? '<button class="modal-cancel" id="modal-quitar-orden-btn" style="margin-right:auto;">Quitar todas</button>' : '') +
      '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
      '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
    document.getElementById('modal-cancel-btn').onclick = cerrarModal;
    if (orden.length) {
      document.getElementById('modal-quitar-orden-btn').onclick = function () { orden = []; pintarTodo(); };
    }
    document.getElementById('modal-confirm-btn').onclick = function () {
      cerrarModal();
      llamarApi_('establecerOrdenRetiradaRuta', [PLANTILLA_ESTADO.dia, nombreRuta, orden])
        .then(function () { mostrarToast('Orden de retirada guardado'); cargarPlantilla_({ silencioso: true }); })
        .catch(mostrarErrorServidor);
    };
    ventanaConCabecera_({
      titulo: 'Orden de retirada',
      sup: nombreRuta,
      listo: function () { return JSON.stringify(orden) !== ordenAntes || 'No hay cambios que guardar'; }
    });
  }
  function pintarTodo() { pintar(); pintarAcciones(); }
  pintarTodo();
  document.getElementById('modal-overlay').style.display = 'flex';
}

/**
 * Modal de "Grupos de palets" a nivel de RUTA (botón junto a "Orden
 * retirada"). Sustituye al viejo sistema de "nota + cuántas tiendas
 * siguientes contadas desde aquí" -- aquí se marcan directamente las
 * tiendas de checkbox (pueden estar salteadas, no hace falta que sean
 * consecutivas) y el texto/límite/tipo van en campos propios, no
 * escondidos dentro del texto libre.
 */
function abrirModalGruposLimitePlantilla_(nombreRuta) {
  const seccion = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreRuta; });
  if (!seccion) return;

  function nombreLimpio(t) { return quitarCodigoTienda(quitarMarcadorNombre(t.nombre)); }

  // Reconstruye los grupos ya guardados a partir de las tiendas de la
  // ruta: todas las que comparten el mismo notaGrupoId son un grupo.
  let grupos = [];
  const indicePorId = {};
  seccion.tiendas.forEach(function (t) {
    if (!t.notaGrupoId) return;
    if (!(t.notaGrupoId in indicePorId)) {
      indicePorId[t.notaGrupoId] = grupos.length;
      grupos.push({ texto: t.nota || '', limite: t.notaLimite != null ? String(t.notaLimite) : '', tipo: t.notaGrupoTipo || '', posicion: t.notaGrupoPos, rows: [], puntuales: [] });
    }
    grupos[indicePorId[t.notaGrupoId]].rows.push(t.row);
  });
  // Conteo especial: tiendas que ese día entran aquí por un cambio puntual.
  // Se pueden meter en los grupos igual que las demás (se guardan aparte,
  // en el propio cambio puntual).
  const puntualesRuta = (PLANTILLA_ESTADO.puntuales || []).filter(function (p) { return p.destino === nombreRuta; });
  puntualesRuta.forEach(function (p) {
    if (!p.grupoId) return;
    // Grupo con solo tiendas puntuales (ninguna tienda de la ruta): se
    // monta con los datos del propio grupo que vienen en el cambio puntual.
    if (!(p.grupoId in indicePorId)) {
      indicePorId[p.grupoId] = grupos.length;
      grupos.push({ texto: p.grupoTexto || '', limite: p.grupoLimite != null ? String(p.grupoLimite) : '', tipo: p.grupoTipo || '', posicion: p.grupoPos, rows: [], puntuales: [] });
    }
    grupos[indicePorId[p.grupoId]].puntuales.push(p.id);
  });
  // Orden de los grupos: el elegido con las flechas, si lo hay; si no, el de
  // siempre (según la primera tienda de cada grupo).
  let ordenManual = grupos.some(function (g) { return g.posicion != null; });
  grupos = ordenarGruposPorPosicion_(grupos);

  /** true si hay que guardar el orden de la ventana: se han usado las
   *  flechas (ahora o antes) o no coincide con el orden de las tiendas. */
  function hayOrdenPropio() {
    if (ordenManual) return true;
    const primeras = grupos
      .filter(function (g) { return g.rows.length > 0; })
      .map(function (g) { return Math.min.apply(null, g.rows); });
    return primeras.some(function (r, i) { return i > 0 && r < primeras[i - 1]; });
  }
  function puntualPorId(id) { return puntualesRuta.find(function (p) { return p.id === id; }); }
  function nombrePuntual(p) { return quitarCodigoTienda(quitarMarcadorNombre(p.tienda)); }

  document.getElementById('modal-box').classList.add('ancho');
  document.getElementById('modal-box').classList.add('orden-retirada-modal');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Grupos de palets — ' + nombreRuta;
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';

  // --- Copiar los grupos a los OTROS días de la misma ruta ---
  // infoDias llega por separado (getGruposRutaDias): qué tiendas y grupos
  // tiene esta ruta los demás días, y la clave de cada fila de hoy. Con eso
  // se calcula, en vivo según se edita, qué cambiaría en cada día.
  let infoDias = null;          // null = cargando; false = no disponible
  let claveDeRow = {};
  const diasMarcados = new Set(); // empieza vacío: solo se aplican los días que marque el usuario

  function gruposOrigenNormalizados() {
    return grupos
      .filter(function (g) { return g.rows.length > 0 && g.texto.trim(); })
      .map(function (g) {
        return {
          texto: g.texto.trim(),
          limite: g.limite ? Number(g.limite) : null,
          tipo: g.tipo || null,
          claves: g.rows.map(function (r) { return claveDeRow[r]; }).filter(Boolean)
        };
      });
  }

  /** Lista de cambios (html) que supondría copiar los grupos a un día. */
  function cambiosParaDia(d) {
    const presentes = new Set(d.tiendas || []);
    const destino = (d.grupos || []).map(function (g) {
      return { texto: g.texto, limite: g.limite == null ? null : Number(g.limite), tipo: g.tipo || null, posicion: g.posicion, claves: g.claves || [], usado: false };
    });
    const cambios = [];
    // Para ver si cambia el orden: primera tienda de cada grupo ese día.
    const posTienda = {};
    (d.tiendas || []).forEach(function (c, i) { if (!(c in posTienda)) posTienda[c] = i; });
    function primeraTienda(claves) {
      return Math.min.apply(null, claves.map(function (c) { return c in posTienda ? posTienda[c] : Infinity; }));
    }
    const emparejados = [];
    gruposOrigenNormalizados().forEach(function (g) {
      const miembros = g.claves.filter(function (c) { return presentes.has(c); });
      if (!miembros.length) return; // ninguna de sus tiendas va ese día: no se crea
      let mejor = null, mejorN = 0;
      destino.forEach(function (dg) {
        if (dg.usado) return;
        const n = dg.claves.filter(function (c) { return miembros.indexOf(c) !== -1; }).length;
        if (n > mejorN || (n > 0 && n === mejorN && dg.texto === g.texto)) { mejor = dg; mejorN = n; }
      });
      if (!mejor) mejor = destino.find(function (dg) { return !dg.usado && dg.texto === g.texto; }) || null;
      if (!mejor) {
        cambios.push('Se crea el grupo <b>' + escapeHtml(g.texto) + '</b> (' + miembros.length + ' tienda' + (miembros.length === 1 ? '' : 's') + ')');
        return;
      }
      mejor.usado = true;
      emparejados.push({ destino: mejor, texto: g.texto, primera: primeraTienda(miembros) });
      if (mejor.texto !== g.texto) cambios.push('Nombre: <s>' + escapeHtml(mejor.texto) + '</s> → <ins>' + escapeHtml(g.texto) + '</ins>');
      if (mejor.limite !== g.limite) cambios.push('Límite de <b>' + escapeHtml(g.texto) + '</b>: <s>' + (mejor.limite == null ? 'sin límite' : mejor.limite) + '</s> → <ins>' + (g.limite == null ? 'sin límite' : g.limite) + '</ins>');
      if (mejor.tipo !== g.tipo) cambios.push('<b>' + escapeHtml(g.texto) + '</b> pasa a ser ' + (g.tipo === 'total' ? 'solo informativo (sin aviso)' : 'con aviso de límite'));
      miembros.filter(function (c) { return mejor.claves.indexOf(c) === -1; }).forEach(function (c) {
        cambios.push('+ ' + escapeHtml(c) + ' entra en <b>' + escapeHtml(g.texto) + '</b>');
      });
      mejor.claves.filter(function (c) { return miembros.indexOf(c) === -1; }).forEach(function (c) {
        cambios.push('− ' + escapeHtml(c) + ' sale de <b>' + escapeHtml(g.texto) + '</b>');
      });
    });
    destino.filter(function (dg) { return !dg.usado; }).forEach(function (dg) {
      cambios.push('Se quita el grupo <s>' + escapeHtml(dg.texto) + '</s>');
    });
    const ordenNuevo = hayOrdenPropio() ? emparejados : emparejados.slice().sort(function (a, b) { return a.primera - b.primera; });
    const ordenHoy = ordenarGruposPorPosicion_(destino.slice().sort(function (a, b) { return primeraTienda(a.claves) - primeraTienda(b.claves); }))
      .filter(function (dg) { return dg.usado; });
    if (ordenNuevo.some(function (x, i) { return x.destino !== ordenHoy[i]; })) {
      cambios.push('Orden: <ins>' + ordenNuevo.map(function (x) { return escapeHtml(x.texto); }).join(' → ') + '</ins>');
    }
    return cambios;
  }

  function pintarDias() {
    const cont = document.getElementById('modal-grupos-dias');
    if (!cont) return;
    if (infoDias === false || (infoDias && !infoDias.length)) { cont.innerHTML = ''; return; }
    if (infoDias === null) {
      cont.innerHTML = '<div class="plantilla-grupos-dias"><span class="modal-campo-ayuda">Comprobando los otros días de esta ruta…</span></div>';
      return;
    }
    const porDia = infoDias.map(function (d) { return { dia: d.dia, cambios: cambiosParaDia(d) }; });
    // Días marcados con cambios, agrupados si los cambios son idénticos.
    const cajas = [];
    porDia.forEach(function (x) {
      if (!diasMarcados.has(x.dia) || !x.cambios.length) return;
      const k = x.cambios.join('\n');
      const caja = cajas.find(function (c) { return c.k === k; });
      if (caja) caja.dias.push(x.dia); else cajas.push({ k: k, dias: [x.dia], cambios: x.cambios });
    });
    function unirDias(ds) { return ds.length === 1 ? ds[0] : ds.slice(0, -1).join(', ') + ' y ' + ds[ds.length - 1]; }

    cont.innerHTML =
      '<div class="plantilla-grupos-dias">' +
        '<label class="plantilla-grupos-dias-titulo">También aplicar estos grupos en:</label>' +
        '<div class="modal-anadir-tienda-dias">' +
          porDia.map(function (x) {
            if (!x.cambios.length) {
              return '<span class="modal-anadir-tienda-dia-pill igual" title="Ese día los grupos ya son iguales">' + escapeHtml(x.dia) + ' ✓</span>';
            }
            return '<button type="button" class="modal-anadir-tienda-dia-pill' + (diasMarcados.has(x.dia) ? ' activo' : '') + '" data-dia-grupos="' + escapeAttr(x.dia) + '">' + escapeHtml(x.dia) + '</button>';
          }).join('') +
        '</div>' +
        cajas.map(function (c) {
          return '<div class="plantilla-grupos-cambios">' +
            '<div class="plantilla-grupos-cambios-cab"><b>Qué cambiará en ' + escapeHtml(unirDias(c.dias)) + '</b>' +
              '<span>' + c.cambios.length + ' cambio' + (c.cambios.length === 1 ? '' : 's') + '</span></div>' +
            '<div class="plantilla-grupos-cambios-lista">' + c.cambios.map(function (h) { return '<div>' + h + '</div>'; }).join('') + '</div>' +
          '</div>';
        }).join('') +
        (porDia.every(function (x) { return !x.cambios.length; })
          ? '<p class="modal-campo-ayuda" style="margin:6px 0 0;">Los demás días ya tienen estos mismos grupos.</p>'
          : '<p class="modal-campo-ayuda" style="margin:6px 0 0;">Las tiendas se emparejan por número. Solo se cambian los días que marques.</p>') +
      '</div>';
    cont.querySelectorAll('[data-dia-grupos]').forEach(function (btn) {
      btn.onclick = function () {
        const d = btn.getAttribute('data-dia-grupos');
        if (diasMarcados.has(d)) diasMarcados.delete(d); else diasMarcados.add(d);
        pintarDias();
        pintarBotonGuardar();
      };
    });
    pintarBotonGuardar();
  }

  /** Días marcados que de verdad tienen algo que cambiar. */
  function diasACopiar() {
    if (!infoDias) return [];
    return infoDias
      .filter(function (d) { return diasMarcados.has(d.dia) && cambiosParaDia(d).length; })
      .map(function (d) { return d.dia; });
  }

  function pintarBotonGuardar() {
    const btn = document.getElementById('modal-confirm-btn');
    if (!btn) return;
    const n = diasACopiar().length;
    btn.textContent = n ? ('Guardar (' + PLANTILLA_ESTADO.dia + ' + ' + n + ' día' + (n === 1 ? '' : 's') + ')') : 'Guardar';
  }

  llamarApi_('getGruposRutaDias', [PLANTILLA_ESTADO.dia, nombreRuta])
    .then(function (res) {
      claveDeRow = {};
      ((res && res.origen) || []).forEach(function (o) { claveDeRow[o.row] = o.clave; });
      infoDias = (res && res.dias) || [];
      pintarDias();
    })
    .catch(function () { infoDias = false; pintarDias(); });

  // Grupo "activo": al pulsar una tienda de la columna derecha ("sin
  // grupo") se añade a este grupo. Se activa pulsando en su tarjeta.
  let activo = grupos.length ? 0 : -1;

  function marcarActivo(idx) {
    activo = idx;
    custom.querySelectorAll('[data-grupo-card]').forEach(function (card) {
      card.classList.toggle('activo', Number(card.getAttribute('data-grupo-card')) === activo);
    });
    const destino = document.getElementById('grupos2-destino');
    if (destino) {
      const g = grupos[activo];
      destino.innerHTML = g
        ? 'Pulsa una tienda para añadirla a <b>' + escapeHtml(g.texto.trim() || ('Grupo ' + (activo + 1))) + '</b>'
        : 'Crea o elige un grupo a la izquierda para poder añadirle tiendas';
    }
  }

  function pintar() {
    // La lista de grupos tiene su propio scroll: se guarda dónde estaba
    // para que no salte arriba al repintar (añadir/quitar una tienda...).
    const listaPrevia = custom.querySelector('.grupos2-lista');
    const scrollPrevio = listaPrevia ? listaPrevia.scrollTop : 0;
    const enGrupo = new Set();
    grupos.forEach(function (g) { g.rows.forEach(function (r) { enGrupo.add(r); }); });
    const sinGrupo = seccion.tiendas.filter(function (t) { return !enGrupo.has(t.row); });
    const puntualEnGrupo = new Set();
    grupos.forEach(function (g) { g.puntuales.forEach(function (id) { puntualEnGrupo.add(id); }); });
    const puntualesSinGrupo = puntualesRuta.filter(function (p) { return !puntualEnGrupo.has(p.id); });
    const nSinGrupo = sinGrupo.length + puntualesSinGrupo.length;

    const tarjetasHtml = grupos.map(function (g, idx) {
      const miembros = seccion.tiendas.filter(function (t) { return g.rows.indexOf(t.row) !== -1; });
      const miembrosPuntuales = g.puntuales.map(puntualPorId).filter(Boolean);
      return (
        '<div class="grupos2-card' + (idx === activo ? ' activo' : '') + '" data-grupo-card="' + idx + '">' +
          '<div class="grupos2-card-cab">' +
            flechasGrupoPaletsHtml_(idx, grupos.length) +
            '<span class="grupos2-radio" title="Grupo al que se añaden las tiendas"></span>' +
            '<input type="text" class="grupos2-texto" data-grupo-texto="' + idx + '" value="' + escapeAttr(g.texto) + '" placeholder="Texto del grupo (opcional)">' +
            '<input type="text" class="grupos2-limite" inputmode="numeric" data-grupo-limite="' + idx + '" value="' + escapeAttr(g.limite) + '" placeholder="Sin límite" title="Límite de palets del grupo">' +
            '<label class="grupos2-tipo" title="Solo suma y muestra el total, sin avisar aunque se pase">' +
              '<input type="checkbox" data-grupo-tipo="' + idx + '"' + (g.tipo === 'total' ? ' checked' : '') + '>Solo informativo' +
            '</label>' +
            '<span class="grupos2-contador">' + (miembros.length + miembrosPuntuales.length) + '</span>' +
            '<button type="button" class="modal-grupo-eliminar" data-grupo-eliminar="' + idx + '" title="Eliminar este grupo">' +
              '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>' +
            '</button>' +
          '</div>' +
          '<div class="grupos2-chips">' +
            (miembros.length || miembrosPuntuales.length
              ? miembros.map(function (t) {
                  return '<button type="button" class="grupos2-chip miembro" data-quitar-row="' + t.row + '" title="Quitar del grupo">' +
                    escapeHtml(nombreLimpio(t)) + '<span class="x">×</span></button>';
                }).join('') +
                miembrosPuntuales.map(function (p) {
                  return '<button type="button" class="grupos2-chip miembro puntual" data-quitar-puntual-grupo="' + escapeAttr(p.id) + '" title="Tienda puntual (solo este día). Quitar del grupo">' +
                    escapeHtml(nombrePuntual(p)) + ' <span class="grupos2-chip-puntual">puntual</span><span class="x">×</span></button>';
                }).join('')
              : '<span class="grupos2-vacio">Sin tiendas: pulsa las de la derecha para añadirlas.</span>') +
          '</div>' +
        '</div>'
      );
    }).join('');

    custom.innerHTML =
      '<div class="grupos2">' +
        '<div class="grupos2-col">' +
          '<div class="modal-orden-col-titulo">Grupos (' + grupos.length + ')</div>' +
          '<div class="grupos2-lista">' + (tarjetasHtml || '<div class="festivos-item-vacio">Todavía no hay grupos en esta ruta.</div>') + '</div>' +
          '<button type="button" class="plantilla-anadir-notacarga" id="modal-grupo-anadir" style="margin-top:10px;">' +
            '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>Añadir grupo</button>' +
        '</div>' +
        '<div class="grupos2-col">' +
          '<div class="modal-orden-col-titulo">Tiendas sin grupo <span class="modal-orden-col-contador">(' + nSinGrupo + ')</span></div>' +
          '<div class="grupos2-pool">' +
            (nSinGrupo ? '<div class="grupos2-destino" id="grupos2-destino"></div>' : '') +
            '<div class="grupos2-chips">' +
              (nSinGrupo
                ? sinGrupo.map(function (t) {
                    return '<button type="button" class="grupos2-chip libre" data-anadir-row="' + t.row + '">+ ' + escapeHtml(nombreLimpio(t)) + '</button>';
                  }).join('') +
                  puntualesSinGrupo.map(function (p) {
                    return '<button type="button" class="grupos2-chip libre puntual" data-anadir-puntual-grupo="' + escapeAttr(p.id) + '" title="Tienda puntual (solo este día)">+ ' + escapeHtml(nombrePuntual(p)) + ' <span class="grupos2-chip-puntual">puntual</span></button>';
                  }).join('')
                : '<span class="grupos2-vacio">Todas las tiendas de la ruta están en algún grupo.</span>') +
            '</div>' +
          '</div>' +
          '<div id="modal-grupos-dias"></div>' +
        '</div>' +
      '</div>';

    marcarActivo(activo);
    const listaNueva = custom.querySelector('.grupos2-lista');
    if (listaNueva) listaNueva.scrollTop = scrollPrevio;

    custom.querySelectorAll('[data-grupo-card]').forEach(function (card) {
      card.addEventListener('mousedown', function () { marcarActivo(Number(card.getAttribute('data-grupo-card'))); });
      card.addEventListener('focusin', function () { marcarActivo(Number(card.getAttribute('data-grupo-card'))); });
    });
    custom.querySelectorAll('[data-grupo-texto]').forEach(function (inp) {
      inp.oninput = function () {
        grupos[Number(inp.getAttribute('data-grupo-texto'))].texto = inp.value;
        marcarActivo(activo);
        pintarDias();
      };
    });
    custom.querySelectorAll('[data-grupo-limite]').forEach(function (inp) {
      inp.oninput = function () {
        inp.value = inp.value.replace(/\D/g, '').slice(0, 3);
        grupos[Number(inp.getAttribute('data-grupo-limite'))].limite = inp.value;
        pintarDias();
      };
    });
    custom.querySelectorAll('[data-grupo-tipo]').forEach(function (chk) {
      chk.onchange = function () { grupos[Number(chk.getAttribute('data-grupo-tipo'))].tipo = chk.checked ? 'total' : ''; pintarDias(); };
    });
    conectarFlechasGrupoPalets_(custom, function (desde, hasta) {
      grupos.splice(hasta, 0, grupos.splice(desde, 1)[0]);
      ordenManual = true;
      activo = hasta;
      pintar();
    });
    custom.querySelectorAll('[data-grupo-eliminar]').forEach(function (btn) {
      btn.onclick = function (ev) {
        ev.stopPropagation();
        const idx = Number(btn.getAttribute('data-grupo-eliminar'));
        grupos.splice(idx, 1);
        if (activo >= grupos.length) activo = grupos.length - 1;
        pintar();
      };
    });
    custom.querySelectorAll('[data-quitar-row]').forEach(function (btn) {
      btn.onclick = function () {
        const row = Number(btn.getAttribute('data-quitar-row'));
        grupos.forEach(function (g) { g.rows = g.rows.filter(function (r) { return r !== row; }); });
        pintar();
      };
    });
    custom.querySelectorAll('[data-quitar-puntual-grupo]').forEach(function (btn) {
      btn.onclick = function () {
        const id = btn.getAttribute('data-quitar-puntual-grupo');
        grupos.forEach(function (g) { g.puntuales = g.puntuales.filter(function (x) { return x !== id; }); });
        pintar();
      };
    });
    custom.querySelectorAll('[data-anadir-puntual-grupo]').forEach(function (btn) {
      btn.onclick = function () {
        if (!grupos[activo]) { mostrarToast('Crea o elige primero un grupo', true); return; }
        grupos[activo].puntuales.push(btn.getAttribute('data-anadir-puntual-grupo'));
        pintar();
      };
    });
    custom.querySelectorAll('[data-anadir-row]').forEach(function (btn) {
      btn.onclick = function () {
        if (!grupos[activo]) { mostrarToast('Crea o elige primero un grupo', true); return; }
        grupos[activo].rows.push(Number(btn.getAttribute('data-anadir-row')));
        pintar();
      };
    });
    const btnAnadir = document.getElementById('modal-grupo-anadir');
    if (btnAnadir) {
      btnAnadir.onclick = function () {
        grupos.push({ texto: '', limite: '', tipo: '', rows: [], puntuales: [] });
        activo = grupos.length - 1;
        pintar();
        setTimeout(function () {
          const inputs = custom.querySelectorAll('[data-grupo-texto]');
          const ultimo = inputs[inputs.length - 1];
          const lista = custom.querySelector('.grupos2-lista');
          if (lista) lista.scrollTop = lista.scrollHeight;
          if (ultimo) ultimo.focus();
        }, 30);
      };
    }
    pintarDias();
  }

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    // El texto del grupo no es obligatorio: si se deja vacío se guarda
    // como «GRUPO 1», «GRUPO 2»… (según su posición en la ventana).
    // Las tiendas puntuales (cambios puntuales del conteo especial) van
    // dentro de cada grupo ("excepciones") y el servidor las coloca en el
    // mismo momento, así que un grupo puede tener solo tiendas puntuales.
    const conOrden = hayOrdenPropio();
    const payload = grupos
      .filter(function (g) { return g.rows.length > 0 || g.puntuales.length > 0; })
      .map(function (g, i) {
        return {
          texto: textoGrupoPaletsOPorDefecto_(g.texto, i),
          limite: g.limite ? Number(g.limite) : null,
          tipo: g.tipo || null,
          posicion: conOrden ? i + 1 : null,
          rows: g.rows,
          excepciones: g.puntuales
        };
      });
    const dias = diasACopiar();
    const diaActual = PLANTILLA_ESTADO.dia;
    cerrarModal();
    llamarApi_('establecerGruposLimiteRuta', [diaActual, nombreRuta, payload])
      .then(function () {
        if (!dias.length) return null;
        // Se copia lo que ACABA de guardarse en este día (el backend lo lee
        // de la base de datos), así que es exactamente lo que se ve aquí.
        return llamarApi_('copiarGruposRutaDias', [diaActual, nombreRuta, dias])
          .catch(function (err) {
            mostrarToast('Guardado en ' + diaActual + ', pero no se pudo copiar a los otros días: ' + ((err && err.message) || 'error'), true);
            return 'error';
          });
      })
      .then(function (copiados) {
        if (copiados !== 'error') {
          const n = Array.isArray(copiados) ? copiados.length : 0;
          mostrarToast(n ? ('Grupos de palets guardados (también en ' + n + ' día' + (n === 1 ? '' : 's') + ' más)') : 'Grupos de palets guardados');
        }
        cargarPlantilla_({ silencioso: true });
      })
      .catch(mostrarErrorServidor);
  };

  pintar();
  document.getElementById('modal-overlay').style.display = 'flex';
  const gruposAntes = JSON.stringify(grupos);
  ventanaConCabecera_({
    titulo: 'Grupos de palets',
    sup: function () {
      const n = diasACopiar().length;
      return nombreRuta + (n ? ' · ' + PLANTILLA_ESTADO.dia + ' + ' + n + (n === 1 ? ' día' : ' días') : '');
    },
    listo: function () { return JSON.stringify(grupos) !== gruposAntes || diasACopiar().length > 0 || 'No hay cambios que guardar'; }
  });
}

/** "Añadir tienda" desde Rutas y tiendas ya NO crea tiendas nuevas -- eso
 *  solo se puede hacer desde Configuración tiendas (abrirModalNuevaTiendaConfig_
 *  en tiendas.js), para que una tienda tenga siempre una única ficha con
 *  su email/tránsito/límite general, en vez de poder nacer "al vuelo" con
 *  datos sueltos como antes. Aquí solo se elige, de entre las tiendas que
 *  ya existen en Configuración tiendas, cuál asignar a esta ruta/día. */
/** Igual que _clave_tienda del backend: quita el "*" o "^" final, pasa a
 *  mayúsculas y junta espacios. Sirve para comparar el nombre de una
 *  tienda de la plantilla con su clave de Configuración tiendas. */
function claveComparableTienda_(nombre) {
  return String(nombre || '').replace(/\s*[*^]\s*$/, '').trim().toUpperCase().replace(/\s+/g, ' ').trim();
}

/** Texto de una opción del desplegable "Grupo de palets": como varios
 *  grupos pueden llamarse igual (p. ej. "CARGA EN GAITE"), se añaden el
 *  límite y las tiendas que ya tiene, para saber cuál es cada uno.
 *  g: { texto, limite, nombres: [...] } */
function textoOpcionGrupoPalets_(g) {
  const nombres = (g.nombres || []).map(function (n) { return quitarCodigoTienda(quitarMarcadorNombre(n)); });
  const max = 4;
  const lista = nombres.slice(0, max).join(', ') + (nombres.length > max ? ' y ' + (nombres.length - max) + ' más' : '');
  const lim = (g.limite != null && g.limite !== '') ? g.limite + ' palets' : 'sin límite';
  return (g.texto || 'Grupo') + ' · ' + lim + (lista ? ' — ' + lista : '');
}

function abrirModalAnadirTiendaPlantilla_(nombreRuta) {
  // Antes de pintar el modal, se comprueba si esta misma ruta (misma
  // "agrupación", p.ej. "TXT ANDORRA") existe también otros días, para
  // poder ofrecer añadir la tienda de golpe en esos días también, y se
  // trae la lista de tiendas ya existentes en Configuración tiendas.
  Promise.all([
    llamarApi_('diasRutaMismoNombre', [PLANTILLA_ESTADO.dia, nombreRuta]).catch(function () { return []; }),
    llamarApi_('getTiendasConfig', []).catch(function () { return []; })
  ]).then(function (resultados) {
    pintarModalAnadirTiendaPlantilla_(nombreRuta, resultados[0] || [], resultados[1] || []);
  });
}

function pintarModalAnadirTiendaPlantilla_(nombreRuta, otrosDias, tiendasConfig) {
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.add('ancho');
  // Más ancho y alto que el resto: la lista de tiendas se ve en varias columnas.
  document.getElementById('modal-box').classList.add('anadir-tienda-modal');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Añadir tienda a "' + nombreRuta + '"';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  // Solo se ofrecen tiendas que todavía no aparezcan hoy (PLANTILLA_ESTADO.dia)
  // en ninguna ruta -- el backend vuelve a comprobarlo al guardar (por si
  // ha cambiado algo entre medias), esto es solo para no ofrecer de
  // entrada algo que se sabe que va a fallar.
  // diasConteo solo trae los días normales (LUNES..DOMINGO), así que además
  // se quitan las tiendas que ya están en el día que se ve ahora (necesario
  // en los conteos especiales).
  const yaEnElDia = {};
  PLANTILLA_ESTADO.secciones.forEach(function (s) {
    s.tiendas.forEach(function (t) { yaEnElDia[claveComparableTienda_(t.nombre)] = { nombre: t.nombre, agrupacion: s.nombre }; });
  });
  // Conteo especial: una tienda que ese día ya está en OTRA agrupación sí se
  // ofrece, marcada "en <agrupación>"; al añadirla aquí no se duplica, se
  // hace un cambio puntual (sale por aquí solo esa fecha y en su agrupación
  // de siempre queda marcada). Las que ya están en esta agrupación, o ya
  // entran aquí por un puntual, no se ofrecen.
  const especialActual = especialPlantilla_(PLANTILLA_ESTADO.dia);
  const puntualPorClave = {};
  (PLANTILLA_ESTADO.puntuales || []).forEach(function (p) { puntualPorClave[claveComparableTienda_(p.tienda)] = p; });
  const enOtraPorClave = {}; // clave de config -> { nombre, agrupacion, saleYaPor }
  const todasCandidatas = tiendasConfig
    .filter(function (t) { return (t.diasConteo || []).indexOf(PLANTILLA_ESTADO.dia) === -1; })
    .filter(function (t) {
      const k = claveComparableTienda_(t.tienda);
      const enDia = yaEnElDia[k];
      if (!enDia) return true;
      if (!especialActual || enDia.agrupacion === nombreRuta) return false;
      const punt = puntualPorClave[k];
      if (punt && punt.destino === nombreRuta) return false;
      enOtraPorClave[t.tienda] = { nombre: enDia.nombre, agrupacion: enDia.agrupacion, saleYaPor: punt ? punt.destino : null };
      return true;
    })
    .sort(function (a, b) { return a.tienda.localeCompare(b.tienda); });
  // Por defecto solo se ofrecen las tiendas que ya pertenecen a esta
  // agrupación (en cualquier otro día); con "Ver todas las tiendas" se
  // puede elegir cualquier otra.
  const claveRuta = claveAgrupacionJs_(nombreRuta);
  const deLaAgrupacion = todasCandidatas.filter(function (t) {
    return (t.agrupaciones || []).some(function (a) { return claveAgrupacionJs_(a) === claveRuta; });
  });
  let verTodas = false;
  let candidatas = deLaAgrupacion;

  // Se pueden marcar varias tiendas a la vez; se añaden en el orden en que
  // se marcaron.
  let seleccionadas = [];
  const limitesPorClave = {};

  // Tiendas y grupos de palets que tiene hoy esta ruta (para los
  // desplegables de "Posición" y "Grupo de palets").
  const seccionActual = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreRuta; }) || null;
  const gruposActuales = [];
  if (seccionActual) {
    const vistos = {};
    seccionActual.tiendas.forEach(function (t) {
      if (!t.notaGrupoId) return;
      if (!vistos[t.notaGrupoId]) {
        vistos[t.notaGrupoId] = { row: t.row, texto: t.nota || 'Grupo', limite: t.notaLimite, n: 0, nombres: [] };
        gruposActuales.push(vistos[t.notaGrupoId]);
      }
      vistos[t.notaGrupoId].n++;
      vistos[t.notaGrupoId].nombres.push(t.nombre);
    });
  }

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-campo">' +
      '<label for="modal-plantilla-buscar">Tienda</label>' +
      '<input type="text" id="modal-plantilla-buscar" placeholder="Buscar por número o nombre…">' +
      '<div class="modal-plantilla-marcar">' +
        '<button type="button" class="modal-link-btn" id="modal-plantilla-marcar-todas">Marcar todas</button>' +
        '<button type="button" class="modal-link-btn" id="modal-plantilla-desmarcar-todas">Desmarcar todas</button>' +
        '<button type="button" class="modal-link-btn modal-plantilla-ver-todas" id="modal-plantilla-ver-todas"></button>' +
      '</div>' +
      '<div class="modal-plantilla-lista-tiendas" id="modal-plantilla-lista-tiendas"></div>' +
      '<p class="modal-campo-ayuda" id="modal-plantilla-sin-tienda" style="display:none;">' +
        '¿No aparece la tienda que buscas? Tiene que estar dada de alta y activa en <b>GIDT</b>; en cuanto lo esté, aparecerá aquí. <button type="button" class="modal-link-btn" id="modal-plantilla-ir-config">Ver Configuración tiendas</button>.' +
      '</p>' +
    '</div>' +
    // Límite: por defecto SIEMPRE el general de la tienda (en todos los
    // días). Solo si se pulsa el enlace aparece el campo para poner uno
    // distinto, y ese vale solo para el día que se está viendo.
    '<div class="modal-campo">' +
      '<label>Límite de palets</label>' +
      '<div class="plantilla-caja-limite" id="modal-plantilla-lim-general"><span class="modal-campo-ayuda" style="margin:0">Elige primero la tienda.</span></div>' +
      '<button type="button" class="modal-link-btn" id="modal-plantilla-lim-toggle" style="margin-top:6px;font-size:12.5px;">Poner un límite distinto solo para ' + escapeHtml(PLANTILLA_ESTADO.dia) + '…</button>' +
      '<input type="text" id="modal-plantilla-lim" inputmode="numeric" placeholder="Límite solo para ' + escapeAttr(PLANTILLA_ESTADO.dia) + '" style="display:none;margin-top:6px;">' +
    '</div>' +
    (otrosDias.length
      ? '<div class="modal-campo">' +
          '<label>"' + escapeHtml(nombreRuta) + '" también existe en estos días. ¿Añadirla ahí también?</label>' +
          '<div class="modal-anadir-tienda-dias">' +
            otrosDias.map(function (d) {
              return '<button type="button" class="modal-anadir-tienda-dia-pill" data-dia="' + escapeAttr(d) + '">' +
                escapeHtml(d) +
              '</button>';
            }).join('') +
          '</div>' +
        '</div>'
      : '') +
    // Posición y grupo de palets: se aplican en este día y en todos los
    // días marcados arriba (en cada día se busca la misma tienda vecina y
    // el grupo que tenga esas mismas tiendas).
    (seccionActual && seccionActual.tiendas.length
      ? '<div class="plantilla-anadir-colocar">' +
          '<div class="modal-campo">' +
            '<label for="modal-plantilla-pos">Posición en la ruta</label>' +
            '<select id="modal-plantilla-pos">' +
              '<option value="">Al final</option>' +
              '<option value="inicio">Al principio</option>' +
              seccionActual.tiendas.map(function (t) {
                return '<option value="' + t.row + '">Debajo de ' + escapeHtml(t.nombre) + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="modal-campo">' +
            '<label for="modal-plantilla-grupo">Grupo de palets</label>' +
            '<select id="modal-plantilla-grupo">' +
              '<option value="">Sin grupo</option>' +
              gruposActuales.map(function (g) {
                return '<option value="' + g.row + '">' + escapeHtml(textoOpcionGrupoPalets_(g)) + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
        '</div>' +
        (otrosDias.length ? '<p class="modal-campo-ayuda" style="margin:0;">La posición y el grupo se aplican también en los días marcados arriba.</p>' : '')
      : '');

  Array.prototype.forEach.call(document.querySelectorAll('.modal-anadir-tienda-dia-pill'), function (pill) {
    pill.onclick = function () { pill.classList.toggle('activo'); };
  });

  let limGeneralSeleccionada = '';
  let limPropio = false;
  const inputLimPropio = document.getElementById('modal-plantilla-lim');
  const toggleLim = document.getElementById('modal-plantilla-lim-toggle');
  toggleLim.onclick = function () {
    limPropio = !limPropio;
    inputLimPropio.style.display = limPropio ? '' : 'none';
    toggleLim.textContent = limPropio ? 'Usar el límite general' : ('Poner un límite distinto solo para ' + PLANTILLA_ESTADO.dia + '…');
    if (limPropio) inputLimPropio.focus(); else inputLimPropio.value = '';
  };

  const listaEl = document.getElementById('modal-plantilla-lista-tiendas');
  const avisoSinTienda = document.getElementById('modal-plantilla-sin-tienda');
  const limGeneralHint = document.getElementById('modal-plantilla-lim-general');
  document.getElementById('modal-plantilla-ir-config').onclick = function () {
    cerrarModal();
    cambiarVista('configuracion', 'tiendas');
  };

  let visiblesActuales = candidatas; // lo que se ve ahora en la lista (con el filtro de búsqueda)
  function pintarLista(filtro) {
    const f = (filtro || '').trim().toLowerCase();
    const items = f ? candidatas.filter(function (t) { return t.tienda.toLowerCase().indexOf(f) !== -1; }) : candidatas;
    visiblesActuales = items;
    // Con una búsqueda escrita, "Marcar todas" marca solo las que se ven.
    const btnMarcar = document.getElementById('modal-plantilla-marcar-todas');
    if (btnMarcar) btnMarcar.textContent = f ? ('Marcar las ' + items.length + ' que se ven') : 'Marcar todas';
    if (!items.length) {
      listaEl.innerHTML = '<div class="modal-plantilla-tienda-vacio">' +
        (f ? 'Ninguna tienda coincide.'
           : (verTodas ? 'No queda ninguna tienda por añadir este día.'
                       : 'No queda ninguna tienda de esta agrupación por añadir. Pulsa "Ver todas las tiendas" para elegir otra.')) +
        '</div>';
      avisoSinTienda.style.display = verTodas ? '' : 'none';
      return;
    }
    avisoSinTienda.style.display = 'none';
    listaEl.innerHTML = items.map(function (t) {
      const marcada = seleccionadas.indexOf(t.tienda) !== -1;
      const esSinUso = /^SIN USO/i.test(t.estado || '');
      return '<button type="button" class="modal-plantilla-tienda-item' + (marcada ? ' activa' : '') + '" data-clave="' + escapeAttr(t.tienda) + '" data-limite="' + escapeAttr(t.limite != null ? t.limite : '') + '">' +
        '<span class="modal-plantilla-tienda-check">' + (marcada ? '✓' : '') + '</span>' +
        '<span>' + escapeHtml(t.tienda) + '</span>' +
        (esSinUso ? '<span class="modal-plantilla-tienda-badge">sin uso</span>' : '') +
        (enOtraPorClave[t.tienda]
          ? '<span class="modal-plantilla-tienda-badge en-otra" title="Este día ya está en ' + escapeAttr(enOtraPorClave[t.tienda].agrupacion) + '. Si la añades aquí, será un cambio puntual solo para este día.">en ' + escapeHtml(parsearNombreAgrupacion(enOtraPorClave[t.tienda].agrupacion).titulo) + '</span>'
          : '') +
      '</button>';
    }).join('');
    listaEl.querySelectorAll('[data-clave]').forEach(function (btn) {
      btn.onclick = function () {
        const clave = btn.getAttribute('data-clave');
        limitesPorClave[clave] = btn.getAttribute('data-limite') || '';
        const i = seleccionadas.indexOf(clave);
        if (i === -1) seleccionadas.push(clave); else seleccionadas.splice(i, 1);
        btn.classList.toggle('activa', i === -1);
        btn.querySelector('.modal-plantilla-tienda-check').textContent = i === -1 ? '✓' : '';
        actualizarSeleccion();
      };
    });
  }

  /** Ajusta la caja de límite y el texto del botón según haya 0, 1 o
   *  varias tiendas marcadas (lo marcado ya se ve en la lista: check y
   *  fondo azul). */
  function actualizarSeleccion() {
    const n = seleccionadas.length;
    if (n === 1) {
      const limGeneral = limitesPorClave[seleccionadas[0]];
      limGeneralSeleccionada = limGeneral || '';
      limGeneralHint.innerHTML = limGeneral
        ? '<span class="num">' + escapeHtml(limGeneral) + '</span><span>El límite general de la tienda (viene de GIDT).<br><span class="modal-campo-ayuda" style="margin:0">Se usará en todos los días donde la añadas.</span></span>'
        : '<span class="modal-campo-ayuda" style="margin:0">Esta tienda no tiene límite general en GIDT (sin límite).</span>';
    } else if (n > 1) {
      limGeneralSeleccionada = '';
      limGeneralHint.innerHTML = '<span class="modal-campo-ayuda" style="margin:0">Cada tienda usará su límite general (de GIDT). Para poner uno distinto solo este día, edítala después de añadirla.</span>';
    } else {
      limGeneralSeleccionada = '';
      limGeneralHint.innerHTML = '<span class="modal-campo-ayuda" style="margin:0">Elige primero la tienda.</span>';
    }
    // El límite "distinto solo este día" solo tiene sentido con una tienda.
    toggleLim.style.display = n > 1 ? 'none' : '';
    if (n > 1 && limPropio) toggleLim.onclick();
    // Si cambia lo marcado, hay que volver a confirmar los cambios puntuales.
    puntualConfirmado = false;
    const btnOk = document.getElementById('modal-confirm-btn');
    if (btnOk && !btnOk.disabled) btnOk.textContent = n > 1 ? ('Añadir ' + n + ' tiendas') : 'Añadir tienda';
  }
  let puntualConfirmado = false;
  // "Ver todas las tiendas" / "Ver solo las de <agrupación>".
  const btnVerTodas = document.getElementById('modal-plantilla-ver-todas');
  function pintarBotonVerTodas() {
    btnVerTodas.textContent = verTodas ? ('Ver solo las de ' + parsearNombreAgrupacion(nombreRuta).titulo) : 'Ver todas las tiendas';
  }
  btnVerTodas.onclick = function () {
    verTodas = !verTodas;
    candidatas = verTodas ? todasCandidatas : deLaAgrupacion;
    pintarBotonVerTodas();
    pintarLista(document.getElementById('modal-plantilla-buscar').value);
  };
  pintarBotonVerTodas();

  // "Marcar todas": marca todas las que se ven (si hay búsqueda, solo esas),
  // en el orden de la lista; luego se pueden quitar las que no se quieran.
  document.getElementById('modal-plantilla-marcar-todas').onclick = function () {
    visiblesActuales.forEach(function (t) {
      // Las que ya están en otra agrupación este día no se marcan en bloque
      // (sería un cambio puntual): hay que marcarlas una a una.
      if (enOtraPorClave[t.tienda]) return;
      limitesPorClave[t.tienda] = t.limite != null ? String(t.limite) : '';
      if (seleccionadas.indexOf(t.tienda) === -1) seleccionadas.push(t.tienda);
    });
    pintarLista(document.getElementById('modal-plantilla-buscar').value);
    actualizarSeleccion();
  };
  document.getElementById('modal-plantilla-desmarcar-todas').onclick = function () {
    seleccionadas = [];
    pintarLista(document.getElementById('modal-plantilla-buscar').value);
    actualizarSeleccion();
  };
  pintarLista('');

  let temporizadorBusqueda = null;
  document.getElementById('modal-plantilla-buscar').addEventListener('input', function (e) {
    clearTimeout(temporizadorBusqueda);
    const valor = e.target.value;
    temporizadorBusqueda = setTimeout(function () { pintarLista(valor); }, 150);
  });

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Añadir tienda</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    titulo: 'Añadir tienda',
    sup: function () {
      const n = seleccionadas.length;
      return nombreRuta + (n ? ' · ' + n + (n === 1 ? ' tienda marcada' : ' tiendas marcadas') : '');
    },
    listo: function () {
      if (!seleccionadas.length) return 'Marca primero qué tienda añadir';
      const v = inputLimPropio.value.trim();
      return !(limPropio && seleccionadas.length === 1 && (v === '' || isNaN(Number(v)))) || 'Escribe el límite de este día';
    }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    if (!seleccionadas.length) { mostrarToast('Elige primero qué tienda añadir', true); return; }
    // Las que ya están en otra agrupación este día van como cambio puntual;
    // el resto se añade a la plantilla como siempre.
    const puntualesSel = seleccionadas.filter(function (c) { return !!enOtraPorClave[c]; });
    const lista = seleccionadas.filter(function (c) { return !enOtraPorClave[c]; });
    if (puntualesSel.length && !puntualConfirmado) {
      // Confirmación en un modal aparte, centrado ENCIMA del de "Añadir
      // tienda" (que se queda abierto detrás con todo lo marcado).
      const tituloAqui = parsearNombreAgrupacion(nombreRuta).titulo;
      const una = puntualesSel.length === 1;
      abrirConfirmPuntualPlantilla_(
        una ? 'Esta tienda ya está en otra agrupación' : 'Estas tiendas ya están en otra agrupación',
        '<p class="confirm-puntual-intro">El <b>' + escapeHtml(formatearFechaLarga(especialActual.fecha)) + '</b>:</p>' +
        '<ul class="confirm-puntual-lista">' + puntualesSel.map(function (c) {
          const info = enOtraPorClave[c];
          return '<li><b>' + escapeHtml(info.nombre) + '</b> está en <b>' + escapeHtml(parsearNombreAgrupacion(info.agrupacion).titulo) + '</b>' +
            (info.saleYaPor ? '<br><span>Ese día ya sale por ' + escapeHtml(parsearNombreAgrupacion(info.saleYaPor).titulo) + ': se cambiará a aquí.</span>' : '') + '</li>';
        }).join('') + '</ul>' +
        '<p>¿Quitarla' + (una ? '' : 's') + ' de ahí y ponerla' + (una ? '' : 's') + ' en <b>' + escapeHtml(tituloAqui) + '</b> como <b>cambio puntual solo para ese día</b>?</p>' +
        '<p class="confirm-puntual-nota">En su agrupación de siempre saldrá' + (una ? '' : 'n') + ' marcada' + (una ? '' : 's') + ' como "sale por excepción". ' +
        'La posición, el grupo y el límite elegidos no se aplican a ' + (una ? 'esta tienda' : 'estas tiendas') + '.</p>',
        una ? 'Sí, poner como puntual' : ('Sí, poner las ' + puntualesSel.length + ' como puntual'),
        function () {
          puntualConfirmado = true;
          const btn = document.getElementById('modal-confirm-btn');
          if (btn) btn.click();
        }
      );
      return;
    }
    const inputLim = document.getElementById('modal-plantilla-lim');
    // El límite "distinto solo este día" solo se ofrece con una tienda.
    let limite = (limPropio && lista.length === 1) ? inputLim.value.trim() : '';
    if (limPropio && lista.length === 1 && (limite === '' || isNaN(Number(limite)))) { inputLim.focus(); return; }
    // Si el "distinto" coincide con el general, se guarda como "usa el
    // general" (si no, saldría marcado en ámbar sin serlo de verdad).
    if (limite !== '' && limGeneralSeleccionada !== '' && Number(limite) === Number(limGeneralSeleccionada)) limite = '';
    const selPos = document.getElementById('modal-plantilla-pos');
    const selGrupo = document.getElementById('modal-plantilla-grupo');
    const posValor = selPos ? selPos.value : '';
    const grupoValor = selGrupo ? selGrupo.value : '';
    const diasElegidos = Array.prototype.slice.call(document.querySelectorAll('.modal-anadir-tienda-dia-pill.activo'))
      .map(function (pill) { return pill.getAttribute('data-dia'); });

    // La posición y el grupo se guardan por NOMBRE de tienda (no por nº de
    // fila), porque al ir añadiendo tiendas una a una los números de fila
    // cambian: antes de colocar cada tienda se vuelven a buscar.
    const tiendaPorRow = function (row) {
      const t = seccionActual ? seccionActual.tiendas.find(function (x) { return String(x.row) === String(row); }) : null;
      return t ? t.nombre : null;
    };
    const anclaInicial = (posValor !== '' && posValor !== 'inicio') ? tiendaPorRow(posValor) : null;
    const tiendaDelGrupo = grupoValor !== '' ? tiendaPorRow(grupoValor) : null;
    const diaActual = PLANTILLA_ESTADO.dia;

    const btnConfirmar = document.getElementById('modal-confirm-btn');
    const avisoPrevio = document.getElementById('modal-plantilla-error');
    if (avisoPrevio) avisoPrevio.remove();
    btnConfirmar.disabled = true;

    const anadidas = [];          // claves añadidas bien en el día actual
    const fallosDiaActual = [];   // "tienda: motivo"
    const fallosOtros = [];       // otros días / posición / grupo
    const avisos = [];
    let anterior = null;          // última tienda añadida (para encadenar el orden)

    /** Busca el nº de fila actual de una tienda (por nombre o clave) en la ruta. */
    function rowEnRuta(secciones, nombre) {
      if (!nombre) return null;
      const s = (secciones || []).find(function (x) { return x.nombre === nombreRuta; });
      if (!s) return null;
      const buscada = claveComparableTienda_(nombre);
      const t = s.tiendas.find(function (x) { return claveComparableTienda_(x.nombre) === buscada; });
      return t ? t.row : null;
    }

    function anadirUna(i) {
      if (i >= lista.length) return Promise.resolve();
      const clave = lista[i];
      btnConfirmar.textContent = lista.length > 1 ? ('Añadiendo ' + (i + 1) + ' de ' + lista.length + '…') : 'Añadiendo…';
      return llamarApi_('asignarTiendaExistentePlantilla', [diaActual, nombreRuta, clave, limite])
        .then(function () {
          anadidas.push(clave);
          // Los demás días marcados se intentan aparte: si alguno falla no se
          // deshace lo del día actual, solo se avisa. El límite "distinto" es
          // solo para el día actual: en los demás días se usa el general.
          return Promise.allSettled(diasElegidos.map(function (dia) {
            return llamarApi_('asignarTiendaExistentePlantilla', [dia, nombreRuta, clave, '']);
          })).then(function (resultados) {
            const okDias = [];
            resultados.forEach(function (r, k) {
              if (r.status === 'rejected') fallosOtros.push(clave + ' en ' + diasElegidos[k] + ' (' + (r.reason && r.reason.message ? r.reason.message : 'error') + ')');
              else okDias.push(diasElegidos[k]);
            });
            // Orden: la 1ª va donde se eligió; las siguientes, justo debajo
            // de la anterior, para que queden seguidas y en el orden marcado.
            const ancla = anterior || anclaInicial;
            const alPrincipio = !anterior && posValor === 'inicio';
            const hayColocar = !!ancla || alPrincipio || !!tiendaDelGrupo;
            anterior = clave;
            if (!hayColocar) return;
            return llamarApi_('getPlantillaDia', [diaActual]).then(function (datos) {
              const secciones = (datos && datos.secciones) || [];
              const rowDebajo = ancla ? rowEnRuta(secciones, ancla) : null;
              const rowGrupo = tiendaDelGrupo ? rowEnRuta(secciones, tiendaDelGrupo) : null;
              if (ancla && rowDebajo == null) avisos.push(clave + ': no se encontró dónde colocarla, queda al final');
              if (rowDebajo == null && !alPrincipio && rowGrupo == null) return;
              return llamarApi_('colocarTiendaNuevaDias', [{
                dia: diaActual,
                nombreRuta: nombreRuta,
                clave: clave,
                dias: okDias,
                rowDebajo: rowDebajo,
                alPrincipio: alPrincipio,
                rowGrupo: rowGrupo
              }]).then(function (res) {
                (res || []).forEach(function (d) {
                  if (d.posicion === 'sin_vecina') avisos.push(clave + ' en ' + d.dia + ': no está la tienda vecina, queda al final');
                  if (d.grupo === 'sin_grupo') avisos.push(clave + ' en ' + d.dia + ': no tiene ese grupo, queda sin grupo');
                });
              });
            }).catch(function (err) {
              fallosOtros.push(clave + ': posición/grupo (' + ((err && err.message) || 'error') + ')');
            });
          });
        })
        .catch(function (err) {
          // No se ha podido añadir en el día actual (p.ej. ya está ese día
          // en otra agrupación): se apunta y se sigue con las demás.
          fallosDiaActual.push(clave + ': ' + ((err && err.message) ? err.message : 'no se ha podido añadir'));
        })
        .then(function () { return anadirUna(i + 1); });
    }

    const puntualesOk = [];
    function ponerPuntual(i) {
      if (i >= puntualesSel.length) return Promise.resolve();
      const clave = puntualesSel[i];
      const info = enOtraPorClave[clave];
      btnConfirmar.textContent = 'Cambio puntual ' + (i + 1) + ' de ' + puntualesSel.length + '…';
      return llamarApi_('guardarExcepcionTienda', [{
        fecha: especialActual.fecha,
        dia: diaActual,
        agrupacionOrigen: info.agrupacion,
        tienda: info.nombre,
        agrupacionDestino: nombreRuta,
        transito: null,
        modo: 'mover'
      }])
        .then(function () { puntualesOk.push(info.nombre); })
        .catch(function (err) {
          fallosDiaActual.push(info.nombre + ': ' + ((err && err.message) ? err.message : 'no se ha podido poner como puntual'));
        })
        .then(function () { return ponerPuntual(i + 1); });
    }

    anadirUna(0).then(function () { return ponerPuntual(0); }).then(function () {
      if (!anadidas.length && !puntualesOk.length) {
        // No se ha añadido ninguna: se deja el modal abierto con el motivo.
        btnConfirmar.disabled = false;
        btnConfirmar.textContent = seleccionadas.length > 1 ? ('Añadir ' + seleccionadas.length + ' tiendas') : 'Añadir tienda';
        puntualConfirmado = false;
        const aviso = document.createElement('div');
        aviso.id = 'modal-plantilla-error';
        aviso.style.cssText = 'margin-top:12px;font-size:12.5px;color:var(--danger);background:#fceded;border-radius:8px;padding:9px 11px;';
        aviso.textContent = fallosDiaActual.join(' · ') || 'No se ha podido añadir la tienda.';
        document.getElementById('modal-custom').appendChild(aviso);
        return;
      }
      cerrarModal();
      cargarPlantilla_({ silencioso: true });
      const partesBase = [];
      if (anadidas.length) partesBase.push(anadidas.length === 1 ? 'Tienda añadida' : (anadidas.length + ' tiendas añadidas'));
      if (puntualesOk.length) partesBase.push(puntualesOk.length === 1 ? (puntualesOk[0] + ' puesta como cambio puntual') : (puntualesOk.length + ' tiendas puestas como cambio puntual'));
      const base = partesBase.join(' · ');
      const extraDias = (diasElegidos.length && anadidas.length) ? (' (también en ' + diasElegidos.length + ' día' + (diasElegidos.length === 1 ? '' : 's') + ' más)') : '';
      const problemas = fallosDiaActual.concat(fallosOtros);
      if (problemas.length) {
        mostrarToast(base + '. No se pudo: ' + problemas.join('; '), true);
      } else if (avisos.length) {
        mostrarToast(base + '. Ojo: ' + avisos.join('; '), true);
      } else {
        mostrarToast(base + extraDias);
      }
    });
  };
  setTimeout(function () { document.getElementById('modal-plantilla-buscar').focus(); }, 50);
}

/** Botón de etiqueta de una tienda puntual: elegir en qué grupo de palets
 *  de la agrupación de destino va ese día (o ninguno). Solo cambia el
 *  cambio puntual; su grupo en la agrupación de siempre no se toca. */
function abrirModalGrupoPuntualPlantilla_(puntualId) {
  const p = (PLANTILLA_ESTADO.puntuales || []).find(function (x) { return x.id === puntualId; });
  if (!p) return;
  const sec = PLANTILLA_ESTADO.secciones.find(function (x) { return x.nombre === p.destino; });
  const grupos = [];
  const vistos = {};
  (sec ? sec.tiendas : []).forEach(function (t) {
    if (!t.notaGrupoId || vistos[t.notaGrupoId]) return;
    vistos[t.notaGrupoId] = true;
    grupos.push({ id: t.notaGrupoId, texto: t.nota || 'Grupo', tipo: t.notaGrupoTipo, limite: t.notaLimite });
  });
  // También los grupos que solo tienen tiendas puntuales.
  (PLANTILLA_ESTADO.puntuales || []).forEach(function (x) {
    if (x.destino !== p.destino || !x.grupoId || vistos[x.grupoId]) return;
    vistos[x.grupoId] = true;
    grupos.push({ id: x.grupoId, texto: x.grupoTexto || 'Grupo', tipo: x.grupoTipo, limite: x.grupoLimite });
  });

  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-box').classList.remove('anadir-tienda-modal');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Grupo de palets — ' + p.tienda;
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-campo">' +
      '<label for="modal-grupo-puntual">Grupo de palets en ' + escapeHtml(parsearNombreAgrupacion(p.destino).titulo) + '</label>' +
      '<select id="modal-grupo-puntual">' +
        '<option value="">Sin grupo</option>' +
        grupos.map(function (g) {
          return '<option value="' + escapeAttr(g.id) + '"' + (g.id === p.grupoId ? ' selected' : '') + '>' +
            escapeHtml(g.texto) + ' (' + (g.tipo === 'total' ? 'total' : ('máx ' + (g.limite != null ? g.limite : '?'))) + ')</option>';
        }).join('') +
      '</select>' +
      '<span class="modal-campo-ayuda">' + (grupos.length
        ? 'Solo para este día. En su agrupación de siempre sigue con su grupo de siempre.'
        : 'Esta agrupación no tiene grupos de palets. Créalos desde "Grupos de palets".') + '</span>' +
    '</div>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    titulo: 'Grupo de palets',
    sup: p.tienda,
    listo: function () { return (document.getElementById('modal-grupo-puntual').value || null) !== (p.grupoId || null) || 'No hay cambios que guardar'; }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const valor = document.getElementById('modal-grupo-puntual').value || null;
    if ((valor || null) === (p.grupoId || null)) { cerrarModal(); return; }
    const btn = document.getElementById('modal-confirm-btn');
    btn.disabled = true; btn.textContent = 'Guardando…';
    llamarApi_('asignarGrupoCambioPuntual', [p.id, valor])
      .then(function () {
        cerrarModal();
        mostrarToast(valor ? 'Tienda metida en el grupo' : 'Tienda sacada del grupo');
        cargarPlantilla_({ silencioso: true });
      })
      .catch(function (err) {
        btn.disabled = false; btn.textContent = 'Guardar';
        mostrarErrorServidor(err);
      });
  };
}

/** Texto con el que se guarda un grupo de palets: el que se haya escrito
 *  o, si se deja vacío, «GRUPO n» (n = su posición, empezando en 1). */
function textoGrupoPaletsOPorDefecto_(texto, indice) {
  const t = String(texto || '').trim();
  return t || ('GRUPO ' + (indice + 1));
}

/* ---------- Doble salida (conteo especial): casillas especiales ----------
 * En una tienda que entra por doble salida, sus casillas especiales
 * (PESO, C.EXPRESS, VIERNES, DOMINGO, SOBRESTOCK 60/PTA/CART.) pueden ir
 * en esta agrupación, en la de siempre o bloqueadas ese día. Mismo
 * criterio que «Cambio puntual» de Bloqueos y cambios: el sobrestock de
 * una nave sigue a su nave, y solo se elige si la nave sale por las dos. */
const EXTRAS_DOBLE_PLANTILLA_ = [
  { clave: 'viernes', etiqueta: 'VIERNES', corta: 'VIERNES', flag: 'tieneViernes' },
  { clave: 'domingo', etiqueta: 'DOMINGO', corta: 'DOMINGO', flag: 'tieneCasillaDomingo' },
  { clave: 'peso', etiqueta: 'PESO', corta: 'PESO', flag: 'tienePeso' },
  { clave: 'cexpress', etiqueta: 'C.EXPRESS', corta: 'C.EXPRESS', flag: 'tieneCExpress' },
  { clave: 'sobrestock_60', etiqueta: 'SOBRESTOCK 60', corta: 'SOBR. 60', flag: 'tieneSobrestock', nave: 'c60' },
  { clave: 'sobrestock_pta', etiqueta: 'SOBRESTOCK PTA', corta: 'SOBR. PTA', flag: 'tieneSobrestock', nave: 'pta' },
  { clave: 'sobrestock_cart', etiqueta: 'SOBRESTOCK CART.', corta: 'SOBR. CART.', flag: 'tieneSobrestock', nave: 'cart' }
];

/** Casillas especiales de la agrupación de siempre de una doble salida,
 *  con dónde van: 'destino' | 'origen' | 'ambas' | 'bloqueado' (fija = no se elige). */
function extrasDoblePuntualPlantilla_(p, elegidos) {
  const secOrigen = PLANTILLA_ESTADO.secciones.find(function (x) { return x.nombre === p.origen; });
  if (!secOrigen) return [];
  const campos = p.camposDestino || [];
  const compartidos = p.camposCompartidos || [];
  const guardados = elegidos || p.camposExtra || {};
  return EXTRAS_DOBLE_PLANTILLA_.filter(function (x) { return !!secOrigen[x.flag]; }).map(function (x) {
    let valor = guardados[x.clave] || 'origen';
    let fija = false;
    if (x.nave) {
      if (campos.indexOf(x.nave) === -1) { valor = 'origen'; fija = true; }
      else if (compartidos.indexOf(x.nave) === -1) { valor = 'destino'; fija = true; }
    }
    return { clave: x.clave, etiqueta: x.etiqueta, corta: x.corta, nave: x.nave, valor: valor, fija: fija };
  });
}

/** Botones de la fila «DOBLE»: verde = se mete aquí; gris = en la de
 *  siempre; rojo con candado = bloqueado ese día. Al pulsar se elige. */
function extrasDoblePuntualPlantillaHtml_(p) {
  const lista = extrasDoblePuntualPlantilla_(p);
  if (!lista.length) return '';
  const aqui = parsearNombreAgrupacion(p.destino).titulo;
  const siempre = parsearNombreAgrupacion(p.origen).titulo;
  const candado = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  return '<div class="plantilla-tienda-bloqueos plantilla-extras-doble">' +
    lista.map(function (x) {
      const clase = x.valor === 'destino' || x.valor === 'ambas' ? '' : (x.valor === 'bloqueado' ? ' activo' : ' en-origen');
      const titulo = x.etiqueta + ': ' + (x.valor === 'destino'
        ? 'se mete aquí, en ' + aqui
        : x.valor === 'ambas' ? 'sale en las dos con el mismo número (son los mismos palets)'
        : x.valor === 'bloqueado' ? 'bloqueado este día (sale "NO" en las dos)' : 'se mete en ' + siempre + ' (aquí sale "NO")') +
        (puedeEditarPlantilla_() ? '. Pulsa para cambiarlo' : '');
      return '<button type="button" class="plantilla-tienda-bloqueo' + clase + '" data-extras-puntual="' + escapeAttr(p.id) + '" title="' + escapeAttr(titulo) + '"' + (puedeEditarPlantilla_() ? '' : ' disabled') + '>' +
        (x.valor === 'bloqueado' ? candado : '') + escapeHtml(x.corta) + (x.valor === 'ambas' ? ' ×2' : '') + '</button>';
    }).join('') +
  '</div>';
}

function abrirModalExtrasDoblePlantilla_(puntualId) {
  const p = (PLANTILLA_ESTADO.puntuales || []).find(function (x) { return x.id === puntualId; });
  if (!p || !puedeEditarPlantilla_()) return;
  const elegidos = Object.assign({}, p.camposExtra || {});
  const aqui = parsearNombreAgrupacion(p.destino).titulo;
  const siempre = parsearNombreAgrupacion(p.origen).titulo;
  const bAqui = nombreCortoExtraPlantilla_(aqui, siempre);
  const bSiempre = nombreCortoExtraPlantilla_(siempre, aqui);
  // Otras dobles que vienen de la misma agrupación a esta misma ruta.
  const hermanas = (PLANTILLA_ESTADO.puntuales || []).filter(function (x) {
    return x.id !== p.id && x.modo === 'doble' && x.destino === p.destino && x.origen === p.origen;
  });

  const box = document.getElementById('modal-box');
  ['ancho', 'medio', 'peligro', 'usuario-form', 'anadir-tienda-modal'].forEach(function (c) { box.classList.remove(c); });
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Casillas especiales — ' + p.tienda;
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';

  function pintar() {
    const conAmbas = puedeExtrasAmbas_(function () { if (custom.querySelector('.plantilla-extras-modal')) pintar(); });
    const lista = extrasDoblePuntualPlantilla_(p, elegidos);
    const elegibles = lista.filter(function (x) { return !x.fija; });
    const fijas = lista.filter(function (x) { return x.fija; });
    const textoFijas = function (valor, nombre) {
      const l = fijas.filter(function (x) { return x.valor === valor; });
      return l.length ? escapeHtml(l.map(function (x) { return x.corta.replace('SOBR. ', ''); }).join(', ')) + ' → <b>' + escapeHtml(nombre) + '</b>' : '';
    };
    const partesFijas = [textoFijas('destino', aqui), textoFijas('origen', siempre)].filter(Boolean);
    const marcadoTodas = document.getElementById('modal-extras-todas');
    const todas = marcadoTodas ? marcadoTodas.checked : hermanas.length > 0;
    custom.innerHTML =
      '<p class="plantilla-extras-ayuda">Solo este día. La tienda sale por <b>' + escapeHtml(aqui) + '</b> y por <b>' + escapeHtml(siempre) +
        '</b>: elige en cuál se mete cada casilla (en la otra sale "NO").' + (conAmbas ? ' Con <b>En ambas</b>, sale el mismo número en las dos.' : '') + '</p>' +
      '<div class="gestor-extras plantilla-extras-modal">' +
        (partesFijas.length
          ? '<div class="gestor-extras-fijas" title="El sobrestock de cada nave va con la agrupación por la que sale esa nave"><span>SOBRESTOCK</span> ' + partesFijas.join(' · ') + '</div>'
          : '') +
        elegibles.map(function (x) {
          const pill = function (valor, texto) {
            return '<button type="button" class="gestor-tipo-pill gestor-extra-pill' + (valor === 'bloqueado' ? ' bloq' : '') +
              (x.valor === valor ? ' activa' : '') + '" data-extra="' + x.clave + '" data-valor="' + valor + '">' + escapeHtml(texto) + '</button>';
          };
          return '<div class="gestor-extra-fila' + (conAmbas || x.valor === 'ambas' ? ' con-ambas' : '') + '">' +
            '<div class="gestor-extra-nombre" title="' + escapeAttr(x.etiqueta) + '">' + escapeHtml(x.corta) +
              (x.nave ? '<small>nave en las dos</small>' : '') + '</div>' +
            pill('destino', bAqui) + pill('origen', bSiempre) + (conAmbas || x.valor === 'ambas' ? pill('ambas', 'En ambas') : '') + pill('bloqueado', 'Bloqueado') +
          '</div>';
        }).join('') +
      '</div>' +
      (hermanas.length
        ? '<label class="plantilla-extras-todas"><input type="checkbox" id="modal-extras-todas"' + (todas ? ' checked' : '') + '> ' +
            'Aplicar también a las otras ' + hermanas.length + ' tienda' + (hermanas.length === 1 ? '' : 's') + ' que entran por doble salida desde <b>' + escapeHtml(siempre) + '</b></label>'
        : '');
    custom.querySelectorAll('[data-extra]').forEach(function (b) {
      b.onclick = function () { elegidos[b.getAttribute('data-extra')] = b.getAttribute('data-valor'); pintar(); };
    });
  }
  pintar();

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    titulo: 'Casillas especiales',
    sup: p.tienda
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const payload = {};
    extrasDoblePuntualPlantilla_(p, elegidos).forEach(function (x) {
      if (!x.fija && (x.valor === 'destino' || x.valor === 'ambas' || x.valor === 'bloqueado')) payload[x.clave] = x.valor;
    });
    const chk = document.getElementById('modal-extras-todas');
    const ids = [p.id].concat(chk && chk.checked ? hermanas.map(function (x) { return x.id; }) : []);
    const btn = document.getElementById('modal-confirm-btn');
    btn.disabled = true; btn.textContent = 'Guardando…';
    llamarApi_('setExtrasDobleExcepciones', [ids, payload])
      .then(function () {
        cerrarModal();
        mostrarToast(ids.length > 1 ? 'Casillas especiales guardadas en ' + ids.length + ' tiendas' : 'Casillas especiales guardadas');
        cargarPlantilla_({ silencioso: true });
      })
      .catch(function (err) {
        btn.disabled = false; btn.textContent = 'Guardar';
        mostrarErrorServidor(err);
      });
  };
}

/** Nombre corto para los botones («En SEYLOTRANS»): la primera palabra,
 *  salvo que las dos agrupaciones empiecen igual. */
function nombreCortoExtraPlantilla_(nombre, otro) {
  const a = String(nombre || '').split(' ')[0];
  const b = String(otro || '').split(' ')[0];
  return a && a !== b ? a : nombre;
}

/** Modal de confirmación pequeño que se abre centrado ENCIMA del modal que
 *  ya está abierto (sin cerrarlo ni tocar su contenido). Usado al añadir
 *  como cambio puntual una tienda que ya está en otra agrupación. */
function abrirConfirmPuntualPlantilla_(titulo, cuerpoHtml, textoOk, onOk) {
  const previo = document.getElementById('confirm-puntual-overlay');
  if (previo) previo.remove();
  const overlay = document.createElement('div');
  overlay.id = 'confirm-puntual-overlay';
  overlay.className = 'modal-overlay confirm-puntual-overlay';
  overlay.style.display = 'flex';
  overlay.innerHTML =
    '<div class="modal-box confirm-puntual-box" role="dialog" aria-modal="true">' +
      '<div class="confirm-puntual-icono">' +
        '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/></svg>' +
      '</div>' +
      '<h3>' + escapeHtml(titulo) + '</h3>' +
      '<div class="confirm-puntual-cuerpo">' + cuerpoHtml + '</div>' +
      '<div class="modal-actions">' +
        '<button type="button" class="modal-cancel" data-confirm-puntual="no">Cancelar</button>' +
        '<button type="button" class="modal-confirm" data-confirm-puntual="si">' + escapeHtml(textoOk) + '</button>' +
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
  overlay.addEventListener('click', function (e) { if (e.target === overlay) cerrar(); });
  overlay.querySelector('[data-confirm-puntual="no"]').onclick = cerrar;
  overlay.querySelector('[data-confirm-puntual="si"]').onclick = function () { cerrar(); onOk(); };
  setTimeout(function () { overlay.querySelector('[data-confirm-puntual="si"]').focus(); }, 30);
}

/** Si el nombre de una agrupación sigue el formato habitual
 *  "NOMBRE (UBICACION HORA)" -- incluyendo variantes reales como
 *  "GAITE 8:00", "AMBAS NAVES 14:00 - 19:00", "PTA -", "GAITE NOCHE",
 *  "PTA Y GAITE" (sin hora) -- lo separa en sus 3 partes para poder
 *  editarlas por separado. Si no encaja en ningún caso conocido, deja la
 *  ubicación/hora en blanco y el nombre completo tal cual, sin inventar
 *  ni perder nada. */
function dividirNombreRutaPlantilla_(nombreCompleto) {
  const texto = String(nombreCompleto || '').trim();
  const m = texto.match(/^(.*?)\s*\(\s*(.*?)\s*\)\s*$/);
  if (!m) return { nombre: texto, ubicacion: '', hora: '' };
  const nombre = m[1].trim();
  const contenido = m[2].replace(/\s+/g, ' ').trim();
  const m2 = contenido.match(/^(.*?)\s+(\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?|-|NOCHE)$/i);
  if (m2) return { nombre: nombre, ubicacion: m2[1].trim(), hora: m2[2].trim() };
  return { nombre: nombre, ubicacion: contenido, hora: '' };
}

/** Lápiz junto al nombre de una agrupación: abre un modal para editar SOLO
 *  la ubicación y la hora de carga, en vez de tener que reescribir la
 *  línea completa "NOMBRE (UBICACION HORA)" a mano -- mismo formato que ya
 *  usa "Añadir ruta nueva".
 *
 *  El nombre de la agrupación (la parte antes del paréntesis) ya NO se
 *  puede tocar desde aquí: es la misma identidad que la agrupación tiene
 *  en Configuración agencias (Config_Agrupaciones), de donde sale su
 *  clave y sus emails de agencia. El RPC editarNombreRutaPlantilla solo
 *  actualiza la tabla "rutas" (nombre + clave) y no toca
 *  config_agrupaciones, así que si se dejara cambiar el nombre aquí la
 *  ruta podría acabar con una clave que ya no coincide con ninguna
 *  agrupación configurada (mismo riesgo de desincronización que tenía el
 *  lápiz de "Editar tienda" con el número/nombre de tienda). Por eso este
 *  modal siempre reenvía el nombre de agrupación tal cual estaba. */
/** Naves / ubicaciones de carga que se ofrecen en el desplegable del
 *  lápiz de la agrupación (Ubicación y hora de carga). */
const UBICACIONES_CARGA_ = ['GAITE', 'PTA', 'CARTAMA', 'AMBAS NAVES', 'NAVE RIO', 'ALBINONI'];

/** Campos de la ventana de ubicación y hora de carga de una ruta. */
function formEditarRutaHtml_(partes) {
  // Ubicación: desplegable con las naves de carga. Si la ruta tiene ahora
  // otra cosa (p. ej. "GAITE Y PTA MADRUGADA"), sale también, marcada como
  // "(actual)", para no perderla al guardar.
  const ubicActual = String(partes.ubicacion || '').trim().toUpperCase();
  const naves = UBICACIONES_CARGA_.slice();
  const opcionesUbic = (ubicActual && naves.indexOf(ubicActual) === -1
      ? '<option value="' + escapeAttr(ubicActual) + '" selected>' + escapeHtml(ubicActual) + ' (actual)</option>'
      : '') +
    naves.map(function (n) {
      return '<option value="' + escapeAttr(n) + '"' + (n === ubicActual ? ' selected' : '') + '>' + escapeHtml(n) + '</option>';
    }).join('');
  // Hora: con una franja ("14:00 - 19:00") se rellena también el "hasta".
  // Si ahora pone algo que no es una hora (NOCHE, "-"...), los selectores
  // salen vacíos y, si no se elige ninguna hora, se deja lo que había.
  const horaTxt = String(partes.hora || '').trim();
  const mRango = horaTxt.match(/^(\d{1,2}:\d{2})(?:\s*-\s*(\d{1,2}:\d{2}))?$/);
  const pad = function (h) { return h ? (h.length === 4 ? '0' + h : h) : ''; };
  const desde = mRango ? pad(mRango[1]) : '';
  const hasta = mRango && mRango[2] ? pad(mRango[2]) : '';
  const horaNoEsHora = horaTxt && horaTxt !== '-' && !mRango;
  return '<div class="modal-campo">' +
      '<label for="modal-ruta-ubicacion">Ubicación de carga</label>' +
      '<select id="modal-ruta-ubicacion">' +
        (ubicActual ? '' : '<option value="" selected>Selecciona…</option>') +
        opcionesUbic +
      '</select>' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label for="modal-ruta-hora">Hora de carga</label>' +
      '<div class="modal-horas">' +
        '<input type="time" id="modal-ruta-hora" value="' + escapeAttr(desde) + '">' +
        '<span class="modal-horas-sep">hasta</span>' +
        '<input type="time" id="modal-ruta-hora-hasta" value="' + escapeAttr(hasta) + '" title="Solo si es una franja (p. ej. 14:00 - 19:00)">' +
      '</div>' +
      '<span class="modal-campo-ayuda">«Hasta» solo si carga en una franja de horas. Sin hora, la ruta queda sin hora fija.' +
        (horaNoEsHora ? ' Ahora pone «' + escapeHtml(horaTxt) + '»: si no eliges hora, se deja así.' : '') +
      '</span>' +
    '</div>';
}

/** Lo que hay puesto en la ventana de ubicación y hora: { nombre } con el
 *  nombre completo "NOMBRE (UBICACION HORA)", o { falta, campo } si falta algo.
 *  El nombre de la agrupación se reenvía siempre igual (partes.nombre). */
function estadoFormEditarRuta_(partes) {
  const inputUbicacion = document.getElementById('modal-ruta-ubicacion');
  const inputHora = document.getElementById('modal-ruta-hora');
  const ubicacion = inputUbicacion.value.trim();
  if (!ubicacion) return { falta: 'Elige la ubicación de carga', campo: inputUbicacion };
  const h1 = horaSinCero_(inputHora.value);
  const h2 = horaSinCero_(document.getElementById('modal-ruta-hora-hasta').value);
  if (h2 && !h1) return { falta: 'Pon desde qué hora carga', campo: inputHora };
  const horaTxt = String(partes.hora || '').trim();
  const horaNoEsHora = horaTxt && horaTxt !== '-' && !/^(\d{1,2}:\d{2})(?:\s*-\s*(\d{1,2}:\d{2}))?$/.test(horaTxt);
  let hora = h1 ? (h2 ? h1 + ' - ' + h2 : h1) : '';
  if (!hora && horaNoEsHora) hora = horaTxt;
  // Mismo formato que "Añadir ruta nueva"; sin hora: "NOMBRE (UBICACION)".
  return { nombre: partes.nombre + ' (' + ubicacion + (hora ? ' ' + hora : '') + ')' };
}

/** El selector da "08:00"; se guarda como "8:00", igual que el resto. */
function horaSinCero_(h) { return String(h || '').trim().replace(/^0(\d:)/, '$1'); }

/** Nombre completo que se va a guardar, o null si falta algo (y pone el
 *  foco en ese campo). */
function leerFormEditarRuta_(partes) {
  const r = estadoFormEditarRuta_(partes);
  if (r.campo) { r.campo.focus(); return null; }
  return r.nombre;
}

/** Guarda el nuevo nombre completo de la ruta (ubicación / hora). */
function guardarNombreRutaPlantilla_(nombreActual, nombreCompleto, onError) {
  if (nombreCompleto === nombreActual) return;
  const mutar = function () {
    const s = PLANTILLA_ESTADO.secciones.find(function (s) { return s.nombre === nombreActual; });
    if (s) s.nombre = nombreCompleto;
  };
  guardarPlantillaOptimista_(mutar, 'editarNombreRutaPlantilla', [PLANTILLA_ESTADO.dia, nombreActual, nombreCompleto], 'Ruta actualizada',
    null, function () { if (onError) onError(); return false; });
}

function abrirModalEditarRutaPlantilla_(nombreActual) {
  const partes = dividirNombreRutaPlantilla_(nombreActual);
  ['ancho', 'medio', 'peligro', 'usuario-form'].forEach(function (c) { document.getElementById('modal-box').classList.remove(c); });
  document.getElementById('modal-title').style.display = '';
  // Título en dos líneas: qué se modifica y, debajo, la agrupación.
  document.getElementById('modal-title').innerHTML =
    'Modificación ubicación y hora carga' +
    '<span class="modal-titulo-sub">' + escapeHtml(partes.nombre) + '</span>';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML = formEditarRutaHtml_(partes);
  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Guardar</button>';
  const rutaAntes = estadoFormEditarRuta_(partes).nombre;
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    titulo: 'Ubicación y hora de carga',
    sup: partes.nombre,
    listo: function () {
      const r = estadoFormEditarRuta_(partes);
      return r.falta || r.nombre !== rutaAntes || 'No hay cambios que guardar';
    }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const nombreCompleto = leerFormEditarRuta_(partes);
    if (!nombreCompleto) return;
    cerrarModal();
    guardarNombreRutaPlantilla_(nombreActual, nombreCompleto);
  };
  setTimeout(function () { document.getElementById('modal-ruta-ubicacion').focus(); }, 50);
}

/* Casillas de una ruta que se pueden activar/quitar desde «Rutas detalladas».
 * borra: al quitarla se borran los valores ya guardados de esa casilla. */
const CASILLAS_RUTA_EDITAR_ = [
  { flag: 'tienePeso', txt: 'PESO', on: 'activarPesoRuta', off: 'desactivarPesoRuta', borra: true },
  { flag: 'tieneCExpress', txt: 'C.EXPRESS', on: 'activarCExpressRuta', off: 'desactivarCExpressRuta', borra: true },
  { flag: 'tieneSobrestock', txt: 'SOBRESTOCK', on: 'activarSobrestockRuta', off: 'desactivarSobrestockRuta', borra: true },
  { flag: 'tieneViernes', txt: 'VIERNES', on: 'activarViernesRuta', off: 'desactivarViernesRuta', borra: true, clase: 'chip-viernes' },
  { flag: 'tieneCasillaDomingo', txt: 'DOMINGO', on: 'activarDomingoRuta', off: 'desactivarDomingoRuta', borra: true, clase: 'chip-domingo' },
  { flag: 'tienePdfEspecial', txt: 'PDF ESPECIAL', on: 'activarPdfEspecial', off: 'desactivarPdfEspecial' },
  { flag: 'tieneFacturar', txt: 'FACTURAR', on: 'activarFacturarRuta', off: 'desactivarFacturarRuta' }
];

/** La misma ventana, pero ENCIMA de otra que se queda abierta y
 *  desenfocada detrás (se usa desde «Rutas detalladas»), y además con las
 *  casillas de la ruta (PESO, C.EXPRESS, SOBRESTOCK…) para activarlas o
 *  quitarlas. Todo se aplica al pulsar Guardar.
 *  alGuardar: se llama al terminar de guardar (bien o mal). */
function abrirEditarRutaEncima_(nombreActual, alGuardar) {
  const partes = dividirNombreRutaPlantilla_(nombreActual);
  const sec = (PLANTILLA_ESTADO.secciones || []).find(function (x) { return x.nombre === nombreActual; }) || {};
  const marcadas = {};
  CASILLAS_RUTA_EDITAR_.forEach(function (c) { marcadas[c.flag] = !!sec[c.flag]; });
  const check = '<svg class="chk" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

  const previa = document.getElementById('modal-encima');
  if (previa) previa.remove();
  const capa = document.createElement('div');
  capa.id = 'modal-encima';
  capa.className = 'modal-encima-overlay';
  capa.innerHTML =
    '<div class="modal-box modal-encima-box" role="dialog" aria-modal="true">' +
      '<button type="button" class="modal-cerrar-x modal-encima-x" title="Cerrar" aria-label="Cerrar">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
      '</button>' +
      '<h3>Modificar ruta' +
        '<span class="modal-titulo-sub">' + escapeHtml(partes.nombre) + '</span></h3>' +
      '<div class="modal-encima-cuerpo">' + formEditarRutaHtml_(partes) +
        '<div class="modal-campo">' +
          '<label>Casillas de esta ruta</label>' +
          '<div class="rd-chips" id="rd-chips"></div>' +
          '<div class="rd-chips-aviso" id="rd-chips-aviso" hidden></div>' +
        '</div>' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button class="modal-cancel" data-encima="cancelar">Cancelar</button>' +
        '<button class="modal-confirm" data-encima="guardar">Guardar</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(capa);
  document.body.classList.add('modal-encima-abierto');

  function pintarChips() {
    capa.querySelector('#rd-chips').innerHTML = CASILLAS_RUTA_EDITAR_.map(function (c) {
      const on = marcadas[c.flag];
      return '<button type="button" class="plantilla-chip ' + (c.clase || 'chip-azul') + (on ? ' activo' : '') + '" data-rd-chip="' + c.flag + '">' +
        (on ? check : '') + c.txt + '</button>';
    }).join('');
    capa.querySelectorAll('[data-rd-chip]').forEach(function (b) {
      b.onclick = function () { const f = b.getAttribute('data-rd-chip'); marcadas[f] = !marcadas[f]; pintarChips(); };
    });
    const quitadas = CASILLAS_RUTA_EDITAR_.filter(function (c) { return c.borra && sec[c.flag] && !marcadas[c.flag]; });
    const aviso = capa.querySelector('#rd-chips-aviso');
    aviso.hidden = !quitadas.length;
    aviso.textContent = quitadas.length
      ? 'Al quitar ' + quitadas.map(function (c) { return c.txt; }).join(', ') + ' se borrarán los valores ya guardados de ' +
        (quitadas.length === 1 ? 'esa casilla' : 'esas casillas') + ' en esta ruta.'
      : '';
  }
  pintarChips();

  const rutaAntes = estadoFormEditarRuta_(partes).nombre;
  ventanaConCabecera_({
    caja: capa.querySelector('.modal-encima-box'),
    titulo: 'Modificar ruta',
    sup: partes.nombre,
    listo: function () {
      const r = estadoFormEditarRuta_(partes);
      return r.falta || r.nombre !== rutaAntes ||
        CASILLAS_RUTA_EDITAR_.some(function (c) { return !!sec[c.flag] !== marcadas[c.flag]; }) || 'No hay cambios que guardar';
    }
  });

  function cerrar() {
    capa.remove();
    document.body.classList.remove('modal-encima-abierto');
    document.removeEventListener('keydown', alTeclado, true);
  }
  function alTeclado(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); }
  }
  document.addEventListener('keydown', alTeclado, true);
  // Pulsar fuera no la cierra (para no perder lo escrito sin querer).
  capa.querySelector('.modal-encima-x').onclick = cerrar;
  capa.querySelector('[data-encima="cancelar"]').onclick = cerrar;
  capa.querySelector('[data-encima="guardar"]').onclick = function () {
    const nombreCompleto = leerFormEditarRuta_(partes);
    if (!nombreCompleto) return;
    const cambiosCasillas = CASILLAS_RUTA_EDITAR_.filter(function (c) { return !!sec[c.flag] !== marcadas[c.flag]; });
    const cambiaNombre = nombreCompleto !== nombreActual;
    if (!cambiaNombre && !cambiosCasillas.length) { cerrar(); return; }
    const btn = capa.querySelector('[data-encima="guardar"]');
    btn.disabled = true;
    btn.textContent = 'Guardando…';
    const dia = PLANTILLA_ESTADO.dia;
    // Primero las casillas (con el nombre de ahora) y después la ubicación /
    // hora, una detrás de otra para que el servidor siempre encuentre la ruta.
    let cadena = Promise.resolve();
    cambiosCasillas.forEach(function (c) {
      cadena = cadena.then(function () { return llamarApi_(marcadas[c.flag] ? c.on : c.off, [dia, nombreActual]); });
    });
    if (cambiaNombre) cadena = cadena.then(function () { return llamarApi_('editarNombreRutaPlantilla', [dia, nombreActual, nombreCompleto]); });
    cadena
      .then(function () {
        cerrar();
        mostrarToast('Ruta actualizada');
        CASILLAS_RUTA_EDITAR_.forEach(function (c) { sec[c.flag] = marcadas[c.flag]; });
        if (cambiaNombre) sec.nombre = nombreCompleto;
        pintarPlantilla_();
        if (alGuardar) alGuardar();
        cargarPlantilla_({ silencioso: true });
      })
      .catch(function (err) {
        cerrar();
        mostrarErrorServidor(err);
        // Lo que sí se guardara antes del fallo, que se vea bien.
        cargarPlantilla_({ silencioso: true });
        setTimeout(function () { if (alGuardar) alGuardar(); }, 800);
      });
  };
  setTimeout(function () { const u = document.getElementById('modal-ruta-ubicacion'); if (u) u.focus(); }, 50);
}

function confirmarEliminarRutaPlantilla_(nombreRuta) {
  // Antes de preguntar, se mira si la agrupación ya tiene palets contados
  // (de hoy en adelante y sin enviar). Si los tiene, hay que decidir qué
  // hacer con ellos: si no, la agrupación seguiría saliendo en el conteo
  // diario aunque ya no esté en "Rutas y tiendas".
  const textoBase = '¿Seguro que quieres eliminar la ruta "' + nombreRuta + '" y TODAS sus tiendas de ' + PLANTILLA_ESTADO.dia + '? Esta acción no se puede deshacer.';
  llamarApi_('getConteosEliminarRuta', [PLANTILLA_ESTADO.dia, nombreRuta])
    .then(function (pendientes) {
      pendientes = pendientes || [];
      if (!pendientes.length) {
        appConfirmDeslizando({
          titulo: 'Eliminar ruta completa',
          texto: textoBase,
          textoBarra: 'Desliza para eliminar la ruta',
          onConfirmar: function () { eliminarRutaPlantilla_(nombreRuta); }
        });
        return;
      }
      confirmarEliminarRutaConConteos_(nombreRuta, textoBase, pendientes);
    })
    .catch(mostrarErrorServidor);
}

/** Ventana de eliminar cuando la agrupación ya tiene palets contados:
 *  lista lo contado y hay que elegir "Pasar los palets" (a la agrupación
 *  donde está esa tienda ese día; si no está en ninguna, quedan en espera)
 *  o "Borrar los palets". Cancelar = no eliminar todavía. */
function confirmarEliminarRutaConConteos_(nombreRuta, textoBase, pendientes) {
  const hayDestino = pendientes.some(function (p) { return !!p.destino; });
  const sinDestino = pendientes.some(function (p) { return !p.destino; });
  const fechas = {};
  pendientes.forEach(function (p) { fechas[p.fecha] = true; });
  const variasFechas = Object.keys(fechas).length > 1 || !especialPlantilla_(PLANTILLA_ESTADO.dia);

  appConfirmDeslizando({
    titulo: 'Eliminar ruta completa',
    texto: textoBase,
    textoBarra: 'Desliza para eliminar la ruta',
    opciones: [
      { valor: 'mover', etiqueta: hayDestino ? 'Pasar los palets' : 'Dejar los palets en espera' },
      { valor: 'borrar', etiqueta: 'Borrar los palets' }
    ],
    onConfirmar: function (elegida) { eliminarRutaPlantilla_(nombreRuta, elegida); }
  });

  const filas = pendientes.map(function (p) {
    return '<li>' +
      '<div class="elim-conteos-fila">' +
        '<span class="elim-conteos-tienda">' + escapeHtml(p.tienda) +
          (variasFechas ? ' <span class="elim-conteos-fecha">' + escapeHtml(formatearFechaCorta(p.fecha)) + '</span>' : '') +
        '</span>' +
        '<span class="elim-conteos-valores">' + escapeHtml(p.valores) + '</span>' +
      '</div>' +
      '<div class="elim-conteos-destino">' +
        (p.destino
          ? 'Se pasarían a ' + escapeHtml(p.destino)
          : 'No está en otra agrupación ese día: quedarían en espera') +
      '</div>' +
    '</li>';
  }).join('');

  const custom = document.getElementById('modal-custom');
  custom.insertAdjacentHTML('afterbegin',
    '<div class="elim-conteos-aviso">' +
      '<div class="elim-conteos-titulo">' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>' +
        'Esta agrupación ya tiene palets contados' +
      '</div>' +
      '<ul class="elim-conteos-lista">' + filas + '</ul>' +
      (sinDestino && hayDestino
        ? '<div class="elim-conteos-nota">Los que quedan en espera se pueden recuperar aquí cuando metas la tienda en otra agrupación de ese día.</div>'
        : '') +
      (!hayDestino
        ? '<div class="elim-conteos-nota">Cuando metas la tienda en otra agrupación de ese día, aquí te saldrá la opción de pasarle los palets.</div>'
        : '') +
    '</div>' +
    '<div class="elim-conteos-pregunta">¿Qué hacemos con esos palets?</div>');
}

function eliminarRutaPlantilla_(nombreRuta, conteos) {
  // Borra un bloque de filas completo (título + notas + tiendas); se pide
  // la plantilla otra vez, en modo "silencioso" (sin loader ni salto de
  // scroll) para que no se sienta como una recarga completa.
  llamarApi_('eliminarRutaPlantilla', [PLANTILLA_ESTADO.dia, nombreRuta, conteos || null])
    .then(function (res) {
      res = res || {};
      const partes = [];
      if (res.movidas) partes.push(res.movidas + (res.movidas === 1 ? ' tienda con palets pasada' : ' tiendas con palets pasadas') + ' a su otra agrupación');
      if (res.enEspera) partes.push(res.enEspera + (res.enEspera === 1 ? ' en espera' : ' en espera'));
      if (res.borradas) partes.push('palets borrados de ' + res.borradas + (res.borradas === 1 ? ' tienda' : ' tiendas'));
      mostrarToast('Ruta eliminada' + (partes.length ? ' · ' + partes.join(' · ') : ''));
      if (res.conflictos && res.conflictos.length) avisoChoquePaletsPlantilla_(res.conflictos);
      cargarPlantilla_({ silencioso: true });
    })
    .catch(mostrarErrorServidor);
}

/** Aviso (con "Entendido") cuando al pasar palets la tienda de destino ya
 *  tenía otro número en esa casilla: se ha dejado el del destino. */
function avisoChoquePaletsPlantilla_(conflictos) {
  const box = document.getElementById('modal-box');
  box.classList.remove('ancho', 'usuario-form', 'peligro', 'gestor-obs');
  box.classList.add('medio');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Revisa estos palets';
  document.getElementById('modal-text').textContent = 'En estas tiendas la agrupación de destino ya tenía otro número en la misma casilla. Se ha dejado el que ya tenía; si no es correcto, cámbialo en el conteo diario.';
  document.getElementById('modal-text').style.display = 'block';
  document.getElementById('modal-textarea').style.display = 'none';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML = '<ul class="elim-conteos-lista elim-conteos-choques">' +
    conflictos.map(function (c) { return '<li>' + escapeHtml(c) + '</li>'; }).join('') + '</ul>';
  const actions = document.getElementById('modal-actions');
  actions.innerHTML = '<button class="modal-confirm" id="modal-confirm-btn">Entendido</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-confirm-btn').onclick = cerrarModal;
}

/** Franja con los palets que se quedaron "en espera" al eliminar una
 *  agrupación (la tienda no estaba en otra agrupación ese día). Si la
 *  tienda ya está en otra agrupación, se ofrece pasárselos. */
function avisoConteosEnEsperaHtml_() {
  const lista = PLANTILLA_ESTADO.enEspera || [];
  if (!lista.length) return '';
  const puede = puedeEditarPlantilla_();
  const conDestino = lista.filter(function (e) { return !!e.destino; });
  const filas = lista.map(function (e) {
    return '<li>' +
      '<b>' + escapeHtml(e.tienda) + '</b> · ' + escapeHtml(formatearFechaCorta(e.fecha)) + ' · ' + escapeHtml(e.valores) +
      ' <span class="espera-origen">(de ' + escapeHtml(e.rutaOrigen || '?') + ')</span>' +
      (e.destino
        ? ' → <span class="espera-destino">' + escapeHtml(e.destino) + '</span>'
        : ' <span class="espera-sin">· la tienda no está en ninguna agrupación ese día</span>') +
    '</li>';
  }).join('');
  return '<div class="plantilla-aviso-espera">' +
    '<div class="plantilla-aviso-espera-titulo">' +
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>' +
      'Palets en espera' +
    '</div>' +
    '<div class="plantilla-aviso-espera-texto">Son de una agrupación que se eliminó y no salen en el conteo diario hasta que se pasen a otra agrupación.</div>' +
    '<ul>' + filas + '</ul>' +
    (puede
      ? '<div class="plantilla-aviso-espera-acciones">' +
          (conDestino.length
            ? '<button type="button" class="espera-pasar" id="btn-espera-pasar">Pasar ' + (conDestino.length === 1 ? 'los palets' : 'los palets de las ' + conDestino.length + ' tiendas') + '</button>'
            : '') +
          '<button type="button" class="espera-descartar" id="btn-espera-descartar">Descartar</button>' +
        '</div>'
      : '') +
  '</div>';
}

function engancharAvisoConteosEnEspera_() {
  const lista = PLANTILLA_ESTADO.enEspera || [];
  const btnPasar = document.getElementById('btn-espera-pasar');
  if (btnPasar) {
    btnPasar.onclick = function () {
      const ids = lista.filter(function (e) { return !!e.destino; }).map(function (e) { return e.id; });
      btnPasar.disabled = true;
      llamarApi_('recuperarConteosEnEspera', [ids])
        .then(function (res) {
          res = res || {};
          mostrarToast(res.recuperadas ? 'Palets pasados a su agrupación' : 'No se ha podido pasar ningún palet', !res.recuperadas);
          if (res.conflictos && res.conflictos.length) avisoChoquePaletsPlantilla_(res.conflictos);
          cargarPlantilla_({ silencioso: true });
        })
        .catch(function (err) { btnPasar.disabled = false; mostrarErrorServidor(err); });
    };
  }
  const btnDescartar = document.getElementById('btn-espera-descartar');
  if (btnDescartar) {
    btnDescartar.onclick = function () {
      appConfirmDeslizando({
        titulo: 'Descartar palets en espera',
        texto: 'Se borran los palets en espera de este día (' + lista.length + (lista.length === 1 ? ' tienda' : ' tiendas') + '). Habrá que volver a contarlos si hacen falta.',
        textoBarra: 'Desliza para descartar',
        onConfirmar: function () {
          llamarApi_('descartarConteosEnEspera', [lista.map(function (e) { return e.id; })])
            .then(function () { mostrarToast('Palets en espera descartados'); cargarPlantilla_({ silencioso: true }); })
            .catch(mostrarErrorServidor);
        }
      });
    };
  }
}

/** Misma normalización que la función SQL "_clave_agrupacion" del backend:
 *  quita cualquier paréntesis "(...)" (ubicación/hora), pasa a mayúsculas,
 *  recorta y colapsa espacios. Se usa aquí SOLO para comparar contra las
 *  agrupaciones ya usadas como ruta en el día actual (PLANTILLA_ESTADO.secciones)
 *  y así no ofrecerlas otra vez en el desplegable -- el backend vuelve a
 *  aplicar la misma regla (y la exige) al guardar, así que esto es solo
 *  para que la lista del desplegable ya venga filtrada. */
function claveAgrupacionJs_(nombre) {
  let s = String(nombre || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  s = s.toUpperCase();
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/** Ubicación de carga de una ruta sin la hora: "X (AMBAS NAVES 10:00 - 11:30)"
 *  -> "AMBAS NAVES". Igual que _ubicacion_ruta en Supabase. */
function ubicacionSinHoraRuta_(nombre) {
  const u = parsearNombreAgrupacion(nombre).ubicacion || '';
  return u.toUpperCase().replace(/\d{1,2}[:.]\d{2}|-/g, ' ').replace(/\s+/g, ' ').trim();
}

/** También se puede elegir una agrupación que ya sale ese día: se crea
 *  otra salida de la misma agencia (justo debajo y con sus mismas casillas)
 *  y se le pueden pasar tiendas de la que ya hay (anadir_salida_plantilla en
 *  Supabase). En un día normal (LUNES..DOMINGO) tiene que cargar en otra
 *  ubicación; en un conteo especial basta otra ubicación u otra hora. Las
 *  tiendas no se duplican: las marcadas pasan de una salida a la otra.
 *
 *  "Añadir ruta nueva" ya NO deja escribir el nombre de la ruta a mano:
 *  solo se puede elegir entre las agrupaciones ya dadas de alta en
 *  "Configuración agencias" (Config_Agrupaciones) que todavía no se estén
 *  usando como ruta en este día -- igual que renombrar/crear una tienda
 *  solo se puede hacer desde Configuración tiendas. Si la agrupación que
 *  hace falta todavía no existe, hay que crearla primero ahí (botón
 *  "Nueva agencia"); el backend (añadir_ruta_plantilla) también rechaza
 *  ahora cualquier clave que no exista en Config_Agrupaciones, así que
 *  esto es defensa en profundidad además de guiar al usuario. */
function anadirRutaPlantilla_() {
  const dia = PLANTILLA_ESTADO.dia || '';
  const box = document.getElementById('modal-box');
  box.classList.remove('ancho', 'peligro', 'usuario-form');
  box.classList.add('medio');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Añadir ruta nueva';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML = '<div class="loader"><span class="spinner-navy"></span><div>Cargando agrupaciones disponibles…</div></div>';

  document.getElementById('modal-actions').innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn" disabled>Guardar</button>';
  const btnConfirmar = document.getElementById('modal-confirm-btn');
  document.getElementById('modal-overlay').style.display = 'flex';
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  let queFalta = function () { return 'Cargando agrupaciones…'; };
  ventanaConCabecera_({ sup: dia, listo: function () { return queFalta() || true; } });

  llamarApi_('getAgrupacionesConfig', [])
    .then(function (todas) {
      // Puede que la ventana se haya cerrado (o sea otra) mientras llegaba.
      if (!btnConfirmar.isConnected || document.getElementById('modal-overlay').style.display === 'none') return;

      // Agrupaciones que ya salen este día (clave -> sus salidas). También
      // se ofrecen: se crea OTRA salida de la misma agencia y se le pueden
      // pasar tiendas (día normal: otra ubicación; especial: otra ubicación u hora).
      const esEspecial = !!especialPlantilla_(PLANTILLA_ESTADO.dia);
      const salidasHoy = {};
      PLANTILLA_ESTADO.secciones.forEach(function (s) {
        const k = claveAgrupacionJs_(s.nombre);
        (salidasHoy[k] = salidasHoy[k] || []).push(s);
      });
      const disponibles = (todas || [])
        .sort(function (a, b) { return a.agrupacion.localeCompare(b.agrupacion, 'es'); });

      if (!disponibles.length) {
        queFalta = function () { return 'No hay agrupaciones'; };
        custom.innerHTML = '<p class="modal-campo-ayuda">Todavía no hay ninguna agrupación. Crea una en «Configuración agencias» (botón «Nueva agencia») y vuelve aquí para añadirla como ruta.</p>';
        return;
      }

      const ubicacionesDe = function (lista) {
        return lista.map(function (s) { return parsearNombreAgrupacion(s.nombre).ubicacion || 'sin ubicación'; }).join(', ');
      };

      custom.innerHTML =
        '<div class="modal-campo">' +
          '<label for="modal-ruta-buscar">Agrupación</label>' +
          '<div id="modal-ruta-elegir">' +
            '<input type="text" id="modal-ruta-buscar" placeholder="Buscar agrupación…" autocomplete="off">' +
            '<div class="ruta-nueva-lista" id="modal-ruta-lista"></div>' +
            '<span class="modal-campo-ayuda">¿No está? Créala primero en «Configuración agencias».</span>' +
          '</div>' +
          '<div class="ruta-nueva-elegida" id="modal-ruta-elegida" hidden><b></b><button type="button" class="modal-link-btn">Cambiar</button></div>' +
        '</div>' +
        '<div class="modal-otra-salida-aviso" id="modal-otra-salida-aviso" style="display:none;"></div>' +
        '<div class="modal-campo">' +
          '<label>Ubicación de carga</label>' +
          '<div class="ruta-nueva-naves" id="modal-ruta-naves">' +
            // Mismas naves que el lápiz de la agrupación (UBICACIONES_CARGA_).
            UBICACIONES_CARGA_.map(function (n) {
              return '<button type="button" class="modal-limite-pill" data-nave="' + escapeAttr(n) + '">' + escapeHtml(n) + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="modal-campo">' +
          '<label>Hora de carga</label>' +
          '<div class="ruta-nueva-hora">' +
            '<div class="ruta-nueva-tipo-hora">' +
              '<button type="button" class="modal-limite-pill activa" data-tipo-hora="fija">Una hora</button>' +
              '<button type="button" class="modal-limite-pill" data-tipo-hora="franja">Intervalo</button>' +
            '</div>' +
            '<div class="modal-horas">' +
              '<input type="time" id="modal-ruta-hora" aria-label="Hora de carga">' +
              '<span class="modal-horas-sep" data-solo-franja hidden>hasta</span>' +
              '<input type="time" id="modal-ruta-hora-hasta" aria-label="Hasta qué hora carga" data-solo-franja hidden>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="modal-campo" id="modal-otra-salida-tiendas-campo" style="display:none;">' +
          '<label id="modal-otra-salida-tiendas-label">Tiendas que pasan a la nueva salida</label>' +
          '<div class="modal-plantilla-lista-tiendas modal-otra-salida-lista" id="modal-otra-salida-tiendas"></div>' +
          '<span class="modal-campo-ayuda">También puedes crearla vacía y luego pasar las tiendas con «Mover» o arrastrándolas.</span>' +
        '</div>' +
        '<div class="ruta-nueva-resumen" id="modal-ruta-resumen"></div>';

      const inputBuscar = document.getElementById('modal-ruta-buscar');
      const listaAgr = document.getElementById('modal-ruta-lista');
      const inputHora = document.getElementById('modal-ruta-hora');
      const inputHasta = document.getElementById('modal-ruta-hora-hasta');
      let agrupacion = '';
      let ubicacion = '';
      let franja = false;
      let tiendasSel = [];

      const salidasYa = function () { return agrupacion ? (salidasHoy[claveAgrupacionJs_(agrupacion)] || null) : null; };
      const naveUsada = function (n) {
        const ya = salidasYa();
        return !esEspecial && !!ya && ya.some(function (s) { return ubicacionSinHoraRuta_(s.nombre) === n.toUpperCase(); });
      };
      // "NOMBRE (UBICACION 8:00)" o, con intervalo, "NOMBRE (UBICACION 8:00 - 10:00)".
      const nombreCompleto = function () {
        return agrupacion + ' (' + ubicacion + ' ' + horaSinCero_(inputHora.value) + (franja ? ' - ' + horaSinCero_(inputHasta.value) : '') + ')';
      };

      // Qué falta (o está mal) para poder guardar; '' si está todo.
      queFalta = function () {
        const faltan = [];
        if (!agrupacion) faltan.push('la agrupación');
        if (!ubicacion) faltan.push('la ubicación');
        if (!inputHora.value) faltan.push(franja ? 'desde qué hora' : 'la hora');
        if (franja && !inputHasta.value) faltan.push('hasta qué hora');
        if (faltan.length) return 'Falta ' + (faltan.length > 1 ? faltan.slice(0, -1).join(', ') + ' y ' : '') + faltan[faltan.length - 1];
        if (franja && inputHora.value === inputHasta.value) return 'El intervalo empieza y acaba a la misma hora';
        const nombre = nombreCompleto();
        if ((salidasYa() || []).some(function (s) { return s.nombre === nombre; })) return 'Ya hay una «' + nombre + '» este día: cambia la ubicación o la hora';
        return '';
      };

      function pintarAgrupaciones() {
        const f = inputBuscar.value.trim().toUpperCase();
        const items = disponibles.filter(function (it) { return it.agrupacion.toUpperCase().indexOf(f) !== -1; });
        listaAgr.innerHTML = items.map(function (it) {
          const ya = salidasHoy[claveAgrupacionJs_(it.agrupacion)];
          return '<button type="button" data-agr="' + escapeAttr(it.agrupacion) + '"><span>' + escapeHtml(it.agrupacion) + '</span>' +
            (ya ? '<em title="Ya sale este día: se creará otra salida">ya sale · ' + escapeHtml(ubicacionesDe(ya)) + '</em>' : '') + '</button>';
        }).join('') || '<div class="ruta-nueva-vacio">Ninguna agrupación con ese nombre.</div>';
        listaAgr.querySelectorAll('[data-agr]').forEach(function (b) {
          b.onclick = function () { elegirAgrupacion(b.getAttribute('data-agr')); };
        });
      }
      function elegirAgrupacion(nombre) {
        agrupacion = nombre;
        tiendasSel = [];
        if (ubicacion && naveUsada(ubicacion)) ubicacion = '';
        document.getElementById('modal-ruta-elegir').hidden = !!nombre;
        document.getElementById('modal-ruta-elegida').hidden = !nombre;
        document.querySelector('#modal-ruta-elegida b').textContent = nombre;
        pintar();
        if (!nombre) { inputBuscar.value = ''; pintarAgrupaciones(); inputBuscar.focus(); }
      }

      // Pinta naves, hora, el aviso y las tiendas de "otra salida" y el resumen.
      function pintar() {
        const ya = salidasYa();
        custom.querySelectorAll('[data-nave]').forEach(function (b) {
          const n = b.getAttribute('data-nave');
          b.disabled = naveUsada(n);
          b.title = b.disabled ? agrupacion + ' ya carga aquí este día' : '';
          b.classList.toggle('activa', n === ubicacion);
        });
        custom.querySelectorAll('[data-tipo-hora]').forEach(function (b) { b.classList.toggle('activa', (b.getAttribute('data-tipo-hora') === 'franja') === franja); });
        custom.querySelectorAll('[data-solo-franja]').forEach(function (e) { e.hidden = !franja; });

        const aviso = document.getElementById('modal-otra-salida-aviso');
        const campoTiendas = document.getElementById('modal-otra-salida-tiendas-campo');
        aviso.style.display = ya ? '' : 'none';
        campoTiendas.style.display = 'none';
        if (ya) {
          const nombresYa = ya.map(function (s) { return s.nombre; });
          aviso.innerHTML = 'Ese día ya sale <b>' + escapeHtml(nombresYa.join(' y ')) + '</b>. Se creará <b>otra salida</b> de la misma agencia' +
            (esEspecial
              ? ', solo para este conteo especial: tiene que cargar en <b>otra ubicación o a otra hora</b>.'
              : ' todos los ' + escapeHtml(dia) + ': tiene que cargar en <b>otra ubicación</b>. Las tiendas no se duplican: las que marques pasan a la nueva.');

          // Tiendas de las salidas que ya hay (si hay varias, con su ubicación al lado).
          const tiendas = [];
          ya.forEach(function (s) {
            (s.tiendas || []).forEach(function (t) { tiendas.push({ nombre: t.nombre, de: s.nombre }); });
          });
          campoTiendas.style.display = tiendas.length ? '' : 'none';
          document.getElementById('modal-otra-salida-tiendas-label').innerHTML = 'Tiendas que pasan a la nueva salida ' +
            '<span class="modal-otra-salida-de">(salen de ' + escapeHtml(nombresYa.join(' / ')) + ')</span>';
          const lista = document.getElementById('modal-otra-salida-tiendas');
          const scroll = lista.scrollTop;
          lista.innerHTML = tiendas.map(function (t) {
            const marcada = tiendasSel.indexOf(t.nombre) !== -1;
            return '<button type="button" class="modal-plantilla-tienda-item' + (marcada ? ' activa' : '') + '" data-tienda="' + escapeAttr(t.nombre) + '">' +
              '<span class="modal-plantilla-tienda-check">' + (marcada ? '✓' : '') + '</span>' +
              '<span>' + escapeHtml(t.nombre) + '</span>' +
              (ya.length > 1 ? '<span class="modal-plantilla-tienda-badge en-otra">' + escapeHtml(parsearNombreAgrupacion(t.de).ubicacion || '') + '</span>' : '') +
            '</button>';
          }).join('');
          lista.scrollTop = scroll;
          lista.querySelectorAll('[data-tienda]').forEach(function (btn) {
            btn.onclick = function () {
              const n = btn.getAttribute('data-tienda');
              const i = tiendasSel.indexOf(n);
              if (i === -1) tiendasSel.push(n); else tiendasSel.splice(i, 1);
              pintar();
            };
          });
        }

        // Resumen: lo que falta o, si está todo, cómo quedará.
        const falta = queFalta();
        const resumen = document.getElementById('modal-ruta-resumen');
        resumen.classList.toggle('lista', !falta);
        const nTiendas = function (n) { return ' · ' + n + (n === 1 ? ' tienda' : ' tiendas'); };
        resumen.innerHTML = falta ? escapeHtml(falta) + '.'
          : ya
            ? 'Quedará: ' + ya.map(function (s) {
                return '<b>' + escapeHtml(s.nombre) + '</b>' + nTiendas((s.tiendas || []).filter(function (t) { return tiendasSel.indexOf(t.nombre) === -1; }).length);
              }).join(' &nbsp;|&nbsp; ') + ' &nbsp;|&nbsp; <b>' + escapeHtml(nombreCompleto()) + '</b>' + nTiendas(tiendasSel.length)
            : 'Se creará <b>' + escapeHtml(nombreCompleto()) + '</b> al final de la lista de rutas.';
      }

      inputBuscar.oninput = pintarAgrupaciones;
      inputBuscar.onkeydown = function (e) {
        const items = listaAgr.querySelectorAll('[data-agr]');
        if (e.key === 'Enter' && items.length === 1) { e.preventDefault(); items[0].click(); }
      };
      document.querySelector('#modal-ruta-elegida button').onclick = function () { elegirAgrupacion(''); };
      custom.querySelectorAll('[data-nave]').forEach(function (b) {
        b.onclick = function () { ubicacion = b.getAttribute('data-nave'); pintar(); };
      });
      custom.querySelectorAll('[data-tipo-hora]').forEach(function (b) {
        b.onclick = function () {
          franja = b.getAttribute('data-tipo-hora') === 'franja';
          pintar();
          (franja && inputHora.value ? inputHasta : inputHora).focus();
        };
      });
      [inputHora, inputHasta].forEach(function (i) { i.oninput = pintar; i.onchange = pintar; });

      btnConfirmar.disabled = false;
      btnConfirmar.onclick = function () {
        if (queFalta()) return;
        const otraSalida = !!salidasYa();
        const pasar = tiendasSel.slice();
        btnConfirmar.disabled = true;
        btnConfirmar.textContent = 'Guardando…';
        // Inserta un bloque de filas nuevo -- el backend decide dónde queda,
        // así que hace falta volver a pedir la plantilla; modo "silencioso"
        // (sin loader ni salto de scroll).
        llamarApi_('añadirRutaPlantilla', [dia, nombreCompleto(), pasar])
          .then(function () {
            if (btnConfirmar.isConnected) cerrarModal();
            mostrarToast(otraSalida
              ? 'Salida añadida' + (pasar.length ? ' con ' + pasar.length + (pasar.length === 1 ? ' tienda' : ' tiendas') : '')
              : 'Ruta añadida');
            cargarPlantilla_({ silencioso: true });
          })
          .catch(function (err) {
            // La ventana sigue abierta con todo puesto, para corregir o repetir.
            btnConfirmar.disabled = false;
            btnConfirmar.textContent = 'Guardar';
            mostrarErrorServidor(err);
          });
      };
      pintarAgrupaciones();
      pintar();
      setTimeout(function () { inputBuscar.focus(); }, 50);
    })
    .catch(function (err) {
      if (!btnConfirmar.isConnected || document.getElementById('modal-overlay').style.display === 'none') return;
      queFalta = function () { return 'No se ha podido cargar la lista de agrupaciones'; };
      custom.innerHTML = '<p class="modal-campo-ayuda">No se ha podido cargar la lista de agrupaciones.</p>';
      mostrarErrorServidor(err);
    });
}

function renderShellPrincipal() {
  const main = document.getElementById('main');
  main.innerHTML =
    '<div class="layout-grid">' +
      '<aside class="col-sidebar col-calendario">' +
        '<div class="menu-rapido-panel">' +
          '<h4>Acceso rápido a agrupación</h4>' +
          '<div class="menu-rapido-body" id="menu-rapido-body"><div class="menu-rapido-vacio cargando-linea"><span class="spinner-mini"></span>Cargando…</div></div>' +
        '</div>' +
      '</aside>' +
      '<div class="col-contenido">' +
        '<div id="dia-contenido"><div class="loader"><span class="spinner-navy"></span><div>Cargando conteo…</div></div></div>' +
      '</div>' +
      '<aside class="col-sidebar col-resumen">' +
        '<div class="resumen-panel" id="resumen-panel">' +
          '<div class="resumen-header">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>' +
            '<span>Observaciones importantes:</span>' +
            '<div class="resumen-header-right">' +
              '<span class="resumen-count" id="resumen-count" style="display:none;">0</span>' +
              '<button type="button" class="btn-anadir-obs-mas" id="btn-nota-dia" title="Añadir observación (del día o de una agrupación)" aria-label="Añadir observación">' +
              '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
          '<div class="resumen-body" id="resumen-body"><div class="resumen-vacio cargando-linea"><span class="spinner-mini"></span>Cargando…</div></div>' +
        '</div>' +
      '</aside>' +
    '</div>';

  // El calendario y el buscador ya no van en la columna izquierda, sino en
  // la franja del día de la cabecera (ver index.html y
  // js/navegacion-cabecera.js): el calendario se despliega al pulsar la
  // fecha. Se pintan aquí, en sus huecos de la franja, cada vez que se entra
  // en Conteos (y se quitan al salir, ver limpiarSubbarraConteo_).
  document.getElementById('subbarra-calendario').innerHTML =
    '<span class="selected-pill" id="selected-pill" hidden></span>' +
    '<div class="calendar-body" id="calendar-body">' +
      '<div class="loader"><span class="spinner-navy"></span><div>Cargando calendario…</div></div>' +
    '</div>';
  // Buscador de la franja: enseña sus propios resultados en un desplegable
  // debajo (ver engancharBuscadorSubbarra_ en js/navegacion-cabecera.js).
  // El acceso rápido de la izquierda ya no se filtra: siempre la lista entera.
  MENU_RAPIDO_ESTADO.texto = '';
  MENU_RAPIDO_ESTADO.filtro = '';
  document.getElementById('subbarra-buscar-slot').innerHTML =
    '<div class="subbarra-buscar">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>' +
      '<input type="text" id="subbarra-buscar-input" placeholder="Buscar agrupación o tienda…" autocomplete="off" spellcheck="false" aria-controls="subbarra-buscar-resultados">' +
      '<button type="button" class="menu-rapido-limpiar" id="subbarra-buscar-limpiar" title="Borrar búsqueda" aria-label="Borrar búsqueda" hidden>×</button>' +
    '</div>' +
    '<div class="subbarra-buscar-resultados" id="subbarra-buscar-resultados" role="listbox" hidden></div>';
  engancharBuscadorSubbarra_();
}


/* ---------- Doble salida desde Rutas y tiendas (conteo especial) ----------
 * Botón de copiar en cada tienda: la tienda sigue en su agrupación y,
 * además, sale ese día por otra (doble salida). Se eligen la agrupación y
 * qué naves (60 / PTA / CARTAMA) van por cada una. Es el mismo cambio que
 * la doble salida de «Cambio puntual» (guardarExcepcionTienda, modo
 * 'doble'); las casillas especiales se reparten luego desde la fila
 * «DOBLE» (botones verde/gris), como en las demás dobles. */
function abrirModalDobleSalidaPlantilla_(row) {
  if (!puedeEditarPlantilla_()) return;
  const esp = especialPlantilla_(PLANTILLA_ESTADO.dia);
  if (!esp) return;
  const info = buscarTiendaPlantilla_(Number(row));
  if (!info) return;
  const origen = info.seccion.nombre;
  const tienda = info.tienda.nombre;
  const destinos = PLANTILLA_ESTADO.secciones
    .map(function (s) { return s.nombre; })
    .filter(function (n) { return n !== origen; });
  if (!destinos.length) {
    mostrarToast('No hay otra agrupación en este conteo especial por la que sacarla', true);
    return;
  }
  const NAVES = [{ c: 'c60', e: '60' }, { c: 'pta', e: 'PTA' }, { c: 'cart', e: 'CARTAMA' }];
  // Por defecto: todas las naves salen por las dos (cada agencia con su número).
  const enDestino = new Set(['c60', 'pta', 'cart']);
  const enLasDos = new Set(['c60', 'pta', 'cart']);
  const origenCorto = parsearNombreAgrupacion(origen).titulo;

  const box = document.getElementById('modal-box');
  ['ancho', 'medio', 'peligro', 'usuario-form', 'anadir-tienda-modal'].forEach(function (c) { box.classList.remove(c); });
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Doble salida — solo este día';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<p class="modal-campo-ayuda" style="margin:0 0 12px;font-size:13.5px;"><b>' + escapeHtml(tienda) + '</b> sigue saliendo por <b>' + escapeHtml(origenCorto) +
      '</b> y, además, sale el ' + escapeHtml(formatearFechaLarga(esp.fecha)) + ' por la agrupación que elijas.</p>' +
    '<div class="modal-campo">' +
      '<label for="modal-doble-destino">También sale por</label>' +
      '<select id="modal-doble-destino">' +
        '<option value="">Elige la agrupación…</option>' +
        destinos.map(function (d) { return '<option value="' + escapeAttr(d) + '">' + escapeHtml(d) + '</option>'; }).join('') +
      '</select>' +
    '</div>' +
    '<div class="modal-campo" id="modal-doble-naves" style="display:none;">' +
      '<label id="modal-doble-label-dest">Naves en la nueva</label>' +
      '<div class="plantilla-doble-pills" data-fila="destino">' +
        NAVES.map(function (n) { return '<button type="button" class="plantilla-doble-pill" data-nave="' + n.c + '">' + n.e + '</button>'; }).join('') +
      '</div>' +
      '<label style="margin-top:10px;">Naves en ' + escapeHtml(origenCorto) + '</label>' +
      '<div class="plantilla-doble-pills" data-fila="origen">' +
        NAVES.map(function (n) { return '<button type="button" class="plantilla-doble-pill" data-nave="' + n.c + '">' + n.e + '</button>'; }).join('') +
      '</div>' +
      '<div class="plantilla-doble-resumen" id="modal-doble-resumen"></div>' +
    '</div>' +
    '<div class="modal-campo-ayuda" id="modal-doble-error" style="display:none;color:var(--danger);margin-top:8px;"></div>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn" disabled>Guardar doble salida</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    titulo: 'Doble salida',
    sup: 'Solo el ' + formatearFechaLarga(esp.fecha),
    listo: function () { return !btnOk.disabled || 'Elige por qué agrupación sale también y sus naves'; }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;

  const sel = document.getElementById('modal-doble-destino');
  const btnOk = document.getElementById('modal-confirm-btn');
  const errorEl = document.getElementById('modal-doble-error');

  function pintar() {
    const destino = sel.value;
    document.getElementById('modal-doble-naves').style.display = destino ? '' : 'none';
    const destCorto = destino ? parsearNombreAgrupacion(destino).titulo : '';
    document.getElementById('modal-doble-label-dest').textContent = 'Naves en ' + destCorto;
    custom.querySelectorAll('[data-fila="destino"] .plantilla-doble-pill').forEach(function (b) {
      b.classList.toggle('activa', enDestino.has(b.getAttribute('data-nave')));
    });
    custom.querySelectorAll('[data-fila="origen"] .plantilla-doble-pill').forEach(function (b) {
      const c = b.getAttribute('data-nave');
      // Si esa nave no va por la nueva, se queda sí o sí en la de siempre.
      const fija = !enDestino.has(c);
      b.classList.toggle('activa', fija || enLasDos.has(c));
      b.classList.toggle('fija', fija);
      b.title = fija ? 'No sale por la nueva, así que sale aquí' : 'Márcala si esta nave sale también por aquí (con el mismo número en las dos)';
    });
    const etq = function (c) { return NAVES.filter(function (n) { return n.c === c; })[0].e; };
    const lDest = NAVES.filter(function (n) { return enDestino.has(n.c); }).map(function (n) { return n.c; });
    const lOrig = NAVES.filter(function (n) { return !enDestino.has(n.c) || enLasDos.has(n.c); }).map(function (n) { return n.c; });
    const res = document.getElementById('modal-doble-resumen');
    res.innerHTML = (destino && lDest.length)
      ? '<div><b>' + escapeHtml(destCorto) + ':</b> ' + escapeHtml(lDest.map(etq).join(', ')) + '</div>' +
        '<div><b>' + escapeHtml(origenCorto) + ':</b> ' + escapeHtml(lOrig.length ? lOrig.map(etq).join(', ') : 'ninguna nave') + '</div>' +
        '<div class="nota">Las casillas especiales (sobrestock, peso…) se reparten después desde la fila «DOBLE».</div>'
      : (destino ? '<div class="nota">Marca al menos una nave para ' + escapeHtml(destCorto) + '.</div>' : '');
    btnOk.disabled = !destino || !lDest.length;
  }

  sel.onchange = pintar;
  custom.querySelectorAll('.plantilla-doble-pill').forEach(function (b) {
    b.onclick = function () {
      const c = b.getAttribute('data-nave');
      const fila = b.parentNode.getAttribute('data-fila');
      if (fila === 'destino') {
        if (enDestino.has(c)) enDestino.delete(c); else enDestino.add(c);
      } else {
        if (!enDestino.has(c)) return; // fija
        if (enLasDos.has(c)) enLasDos.delete(c); else enLasDos.add(c);
      }
      pintar();
    };
  });
  pintar();

  btnOk.onclick = function () {
    const destino = sel.value;
    const campos = ['c60', 'pta', 'cart'].filter(function (c) { return enDestino.has(c); });
    if (!destino || !campos.length) return;
    const compartidos = campos.filter(function (c) { return enLasDos.has(c); });
    btnOk.disabled = true;
    btnOk.textContent = 'Guardando…';
    errorEl.style.display = 'none';
    llamarApi_('guardarExcepcionTienda', [{
      fecha: esp.fecha,
      dia: PLANTILLA_ESTADO.dia,
      agrupacionOrigen: origen,
      tienda: tienda,
      agrupacionDestino: destino,
      transito: null,
      modo: 'doble',
      camposDestino: campos,
      camposCompartidos: compartidos,
      camposExtra: null
    }])
      .then(function () {
        cerrarModal();
        mostrarToast(tienda + ' también sale por ' + parsearNombreAgrupacion(destino).titulo);
        cargarPlantilla_({ silencioso: true });
      })
      .catch(function (err) {
        btnOk.disabled = false;
        btnOk.textContent = 'Guardar doble salida';
        errorEl.textContent = (err && err.message) ? err.message : 'No se ha podido guardar la doble salida.';
        errorEl.style.display = '';
      });
  };
}

/* ================= BLOQUEO DE EDICIÓN POR DÍA =================
 * En «Rutas y tiendas» cada día (LUNES..DOMINGO y cada conteo especial) lo
 * edita una sola persona a la vez:
 *  - Al entrar se ve en modo consulta; con «Editar <DÍA>» se coge el día
 *    (plantilla_bloqueo 'tomar') y con «Terminar edición» se suelta.
 *  - Mientras se edita se renueva cada 30 s. Con 3 minutos sin tocar nada
 *    (o si se cierra la app) el día se libera solo.
 *  - Si otra persona edita el día que se está viendo, la lista se refresca
 *    sola cada 10 s y, cuando termina, se avisa y ya se puede editar.
 *  - Solo un administrador puede quitar el bloqueo a otro; al que lo
 *    tenía le salta el aviso en cuanto su app se entera (≤ 30 s).
 *  - Al cambiar de día, de menú o salir editando, se pregunta antes.
 * El servidor también lo comprueba (_pl_exigir_bloqueo) cuando en
 * config_app está bloqueo_plantilla_obligatorio = 'true'. */
const PL_VIGIA_MS = 10000;
const PL_LATIDO_MS = 30000;
const PL_INACTIVIDAD_MS = 3 * 60 * 1000;
let PL_BLOQ = { mio: null, desde: null, bloqueos: {}, vigia: null, latido: null, actividad: Date.now(), firma: null, firmaDia: null, ocupado: false };

['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) {
  document.addEventListener(ev, function () { PL_BLOQ.actividad = Date.now(); }, { passive: true, capture: true });
});

function plEnPantalla_() {
  return typeof ESTADO !== 'undefined' && ESTADO.vista === 'configuracion' &&
    ESTADO_CONFIG.seccionActiva === 'plantilla' && !!document.getElementById('plantilla-lista');
}

function plHora_(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + 'h';
}

function plNombreDia_(dia) {
  const e = especialPlantilla_(dia);
  return e ? 'ESP. ' + fechaCortaEspecial_(e.fecha) : dia;
}

/** Bloqueo de otra persona en ese día (o null). */
function plBloqueoOtro_(dia) {
  const b = PL_BLOQ.bloqueos[dia];
  return (b && !b.mio && dia !== PL_BLOQ.mio) ? b : null;
}

const PL_ICO_CANDADO_ = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const PL_ICO_LAPIZ_ = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';
const PL_ICO_CHECK_ = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

/** Cabecera, candados de la fila de días y franja: se llama al pintar la
 *  fila de días y cada vez que cambia el estado de los bloqueos. */
function plPintarUIBloqueo_() {
  plPintarCabecera_();
  // Candados en la fila de días.
  document.querySelectorAll('.plantilla-dias button[data-dia]').forEach(function (btn) {
    const dia = btn.getAttribute('data-dia');
    const viejo = btn.querySelector('.pl-candado');
    if (viejo) viejo.remove();
    btn.classList.remove('pl-bloq-mio', 'pl-bloq-otro');
    if (!btn.hasAttribute('data-pl-title')) btn.setAttribute('data-pl-title', btn.getAttribute('title') || '');
    const otro = plBloqueoOtro_(dia);
    if (PL_BLOQ.mio === dia || otro) {
      btn.classList.add(otro ? 'pl-bloq-otro' : 'pl-bloq-mio');
      btn.insertAdjacentHTML('beforeend', '<span class="pl-candado">' + PL_ICO_CANDADO_ + '</span>');
      btn.title = otro
        ? 'Usuario ' + (otro.usuario || '?') + ' editando ' + plNombreDia_(dia) + ' desde las ' + plHora_(otro.desde)
        : 'Estás editando ' + plNombreDia_(dia);
    } else if (btn.getAttribute('data-pl-title')) {
      btn.title = btn.getAttribute('data-pl-title');
    } else {
      btn.removeAttribute('title');
    }
  });
  // Franja amarilla del conteo especial: el botón «Eliminar conteo
  // especial» solo sale editando, así que se repinta al empezar o
  // terminar la edición (antes se quedaba sin salir hasta cambiar de día).
  const wrapEsp = document.getElementById('pl-aviso-especial-wrap');
  if (wrapEsp) {
    const html = avisoDiaEspecialPlantillaHtml_();
    if (wrapEsp.innerHTML !== html) { wrapEsp.innerHTML = html; plEnlazarEliminarEspecial_(); }
  }
  // Franja bajo la fila de días.
  const wrap = document.getElementById('pl-bloq-franja-wrap');
  if (wrap) {
    const dia = PLANTILLA_ESTADO.dia;
    const otro = dia ? plBloqueoOtro_(dia) : null;
    if (dia && PL_BLOQ.mio === dia) {
      wrap.innerHTML = '<div class="pl-bloq-franja mio"><span class="ic">' + PL_ICO_LAPIZ_ + '</span>' +
        '<span class="tx"><b>Editando ' + escapeHtml(plNombreDia_(dia)) + ' desde las ' + escapeHtml(plHora_(PL_BLOQ.desde)) + '</b></span></div>';
    } else if (otro) {
      wrap.innerHTML = '<div class="pl-bloq-franja otro"><span class="ic">' + PL_ICO_CANDADO_ + '</span>' +
        '<span class="tx"><b>Usuario ' + escapeHtml(otro.usuario || '?') + ' editando ' + escapeHtml(plNombreDia_(dia)) +
          ' desde las ' + escapeHtml(plHora_(otro.desde)) + '</b></span>' +
        (esAdmin() && puedeEditarBasePlantilla_() ? '<button type="button" class="pl-bloq-btn quitar" id="pl-btn-quitar">' + PL_ICO_CANDADO_ + 'Quitar bloqueo</button>' : '') +
      '</div>';
      const q = document.getElementById('pl-btn-quitar');
      if (q) q.onclick = function () { plConfirmarQuitar_(dia, otro); };
    } else {
      wrap.innerHTML = '';
    }
  }
  ajustarAlturaListaScrollable_('plantilla-lista');
}

/** Botones de la cabecera: editando → los de siempre + «Terminar edición»;
 *  sin editar → «Editar <DÍA>» (en gris si lo edita otra persona). */
function plPintarCabecera_() {
  const acc = document.getElementById('plantilla-header-acciones');
  if (!acc) return;
  const dia = PLANTILLA_ESTADO.dia;
  if (!dia || !puedeEditarBasePlantilla_()) { acc.innerHTML = ''; return; }
  if (puedeEditarPlantilla_()) {
    acc.innerHTML = botonRutasDetalladasHtml_() + botonReordenarHoraHtml_() + botonSobrestockTodasHtml_() + botonAnadirRutaPlantillaHtml_() +
      '<button type="button" class="pl-bloq-btn terminar" id="pl-btn-terminar">' + PL_ICO_CHECK_ + 'Terminar edición</button>';
    refrescarBotonSobrestockTodas_();
    refrescarBotonReordenarHora_();
    const bR = document.getElementById('btn-plantilla-anadir-ruta');
    if (bR) bR.onclick = anadirRutaPlantilla_;
    const bS = document.getElementById('btn-plantilla-sobrestock-todas');
    if (bS) bS.onclick = abrirModalSobrestockRutas_;
    const bO = document.getElementById('btn-plantilla-reordenar-hora');
    if (bO) bO.onclick = abrirModalReordenarHora_;
    const bD = document.getElementById('btn-plantilla-rutas-detalladas');
    if (bD) bD.onclick = abrirModalRutasDetalladas_;
    document.getElementById('pl-btn-terminar').onclick = function () { plSoltar_(); };
    return;
  }
  const otro = plBloqueoOtro_(dia);
  acc.innerHTML = '<button type="button" class="pl-bloq-btn ' + (otro ? 'deshab' : 'editar') + '" id="pl-btn-editar"' +
    (otro ? ' disabled title="Usuario ' + escapeAttr(otro.usuario || '?') + ' lo está editando"' : '') + '>' +
    (otro ? PL_ICO_CANDADO_ : PL_ICO_LAPIZ_) + 'Editar ' + escapeHtml(plNombreDia_(dia)) + '</button>';
  if (!otro) document.getElementById('pl-btn-editar').onclick = function () { plEntrarEdicion_(false); };
}

/** Coge el día que se está viendo (o se lo quita a otro, si es admin). */
function plEntrarEdicion_(forzar) {
  const dia = PLANTILLA_ESTADO.dia;
  if (!dia || PL_BLOQ.ocupado) return;
  PL_BLOQ.ocupado = true;
  const btn = document.getElementById('pl-btn-editar');
  if (btn) btn.disabled = true;
  llamarApi_('plantillaBloqueo', [dia, forzar ? 'forzar' : 'tomar'])
    .then(function (r) {
      PL_BLOQ.ocupado = false;
      if (PLANTILLA_ESTADO.dia !== dia || !plEnPantalla_()) {
        if (r && r.ok) llamarApi_('plantillaBloqueo', [dia, 'soltar']).catch(function () {});
        return;
      }
      if (!r || !r.ok) {
        PL_BLOQ.bloqueos[dia] = { dia: dia, usuario: r && r.usuario, desde: r && r.desde, mio: false };
        mostrarToast('Usuario ' + ((r && r.usuario) || '?') + ' está editando ' + plNombreDia_(dia) + ' desde las ' + plHora_(r && r.desde), true);
        plPintarUIBloqueo_();
        return;
      }
      PL_BLOQ.mio = dia;
      PL_BLOQ.desde = r.desde;
      PL_BLOQ.actividad = Date.now();
      PL_BLOQ.bloqueos[dia] = { dia: dia, usuario: r.usuario, desde: r.desde, mio: true };
      clearInterval(PL_BLOQ.latido);
      PL_BLOQ.latido = setInterval(plLatido_, PL_LATIDO_MS);
      plPintarUIBloqueo_();
      // Se edita sobre lo último guardado.
      plRefrescar_(true);
    })
    .catch(function (err) {
      PL_BLOQ.ocupado = false;
      if (btn) btn.disabled = false;
      mostrarErrorServidor(err);
    });
}

/** Suelta el día que se está editando y vuelve a modo consulta.
 *  sinRepintar: cuando quien llama ya va a repintar (o se va de la pantalla). */
function plSoltar_(sinRepintar) {
  const dia = PL_BLOQ.mio;
  clearInterval(PL_BLOQ.latido);
  PL_BLOQ.latido = null;
  PL_BLOQ.mio = null;
  PL_BLOQ.desde = null;
  if (!dia) return;
  delete PL_BLOQ.bloqueos[dia];
  llamarApi_('plantillaBloqueo', [dia, 'soltar']).catch(function () { /* caduca solo */ });
  if (!sinRepintar && plEnPantalla_()) {
    plPintarUIBloqueo_();
    pintarPlantilla_();
  }
}

/** Para todo (cierre de sesión / sesión caducada). */
function plParar_() {
  if (PL_BLOQ.mio && SESSION_TOKEN) plSoltar_(true);
  clearInterval(PL_BLOQ.vigia);
  clearInterval(PL_BLOQ.latido);
  PL_BLOQ.vigia = null;
  PL_BLOQ.latido = null;
  PL_BLOQ.mio = null;
  PL_BLOQ.bloqueos = {};
}

/** Pierde la edición sin haberla soltado (se la han quitado o ha caducado):
 *  cierra lo que hubiera abierto, vuelve a consulta y avisa. */
function plPerderEdicion_(titulo, html) {
  clearInterval(PL_BLOQ.latido);
  PL_BLOQ.latido = null;
  PL_BLOQ.mio = null;
  PL_BLOQ.desde = null;
  cerrarModal();
  if (plEnPantalla_()) {
    plPintarUIBloqueo_();
    pintarPlantilla_();
    plRefrescar_(true);
  }
  plModal_(titulo, html, [{ texto: 'Entendido', clase: 'modal-confirm' }]);
}

/** Cada 30 s mientras se edita: comprueba la inactividad y renueva. */
function plLatido_() {
  const dia = PL_BLOQ.mio;
  if (!dia) { clearInterval(PL_BLOQ.latido); return; }
  if (!plEnPantalla_()) { plSoltar_(true); return; }
  if (Date.now() - PL_BLOQ.actividad >= PL_INACTIVIDAD_MS) {
    plSoltar_(true);
    plPerderEdicion_('Edición terminada',
      'Se ha terminado tu edición de <b>' + escapeHtml(plNombreDia_(dia)) + '</b> por llevar 3 minutos sin actividad. ' +
      'Lo que ya habías hecho está guardado. Pulsa «Editar» para seguir.');
    return;
  }
  llamarApi_('plantillaBloqueo', [dia, 'renovar'])
    .then(function (r) {
      if (PL_BLOQ.mio !== dia || (r && r.ok)) return;
      if (r && r.quitado) {
        PL_BLOQ.bloqueos[dia] = { dia: dia, usuario: r.usuario, desde: r.desde, mio: false };
        plPerderEdicion_('Te han quitado la edición de ' + plNombreDia_(dia),
          'El usuario <b>' + escapeHtml(r.por || '?') + '</b> ha desbloqueado ' + escapeHtml(plNombreDia_(dia)) +
          ' a las ' + escapeHtml(plHora_(r.en)) + ' y ahora lo está editando él.<br><br>' +
          'Los cambios que ya habías hecho están <b>guardados</b>. Solo se pierde lo que tuvieras a medias en una ventana sin pulsar Guardar.');
      } else {
        PL_BLOQ.bloqueos[dia] = { dia: dia, usuario: r && r.usuario, desde: r && r.desde, mio: false };
        plPerderEdicion_('Ya no estás editando ' + plNombreDia_(dia),
          'Tu edición había caducado y ahora la tiene el usuario <b>' + escapeHtml((r && r.usuario) || '?') + '</b>. ' +
          'Lo que ya habías hecho está guardado.');
      }
    })
    .catch(function () { /* sin conexión: se reintenta en el siguiente latido */ });
}

/** Cada 10 s en Rutas y tiendas: estado de los bloqueos y, si el día que
 *  se ve lo edita otra persona, se refresca la lista con sus cambios. */
function plIniciarVigia_() {
  clearInterval(PL_BLOQ.vigia);
  PL_BLOQ.firma = null;
  plVigia_();
  PL_BLOQ.vigia = setInterval(plVigia_, PL_VIGIA_MS);
}

function plVigia_() {
  if (!plEnPantalla_() || !SESSION_TOKEN) {
    clearInterval(PL_BLOQ.vigia);
    PL_BLOQ.vigia = null;
    return;
  }
  const dia = PLANTILLA_ESTADO.dia;
  const otroAntes = dia ? plBloqueoOtro_(dia) : null;
  llamarApi_('plantillaBloqueo', ['', 'estado'])
    .then(function (r) {
      if (!plEnPantalla_()) return;
      const nuevos = {};
      ((r && r.bloqueos) || []).forEach(function (b) { nuevos[b.dia] = b; });
      // El mío lo lleva el latido (no se pisa con un estado viejo).
      if (PL_BLOQ.mio) nuevos[PL_BLOQ.mio] = PL_BLOQ.bloqueos[PL_BLOQ.mio] || { dia: PL_BLOQ.mio, mio: true, desde: PL_BLOQ.desde };
      const antes = JSON.stringify(PL_BLOQ.bloqueos);
      PL_BLOQ.bloqueos = nuevos;
      if (antes !== JSON.stringify(nuevos)) plPintarUIBloqueo_();
      if (PLANTILLA_ESTADO.dia !== dia || !dia) return;
      const otroAhora = plBloqueoOtro_(dia);
      if (otroAntes && !otroAhora) {
        // Ha terminado (o caducado): última actualización y aviso.
        plRefrescar_(true);
        if (puedeEditarBasePlantilla_()) {
          mostrarToast('Usuario ' + (otroAntes.usuario || '?') + ' ha terminado de editar ' + plNombreDia_(dia) + ' · lista actualizada, ya puedes editarlo');
        }
      } else if (otroAhora) {
        plRefrescar_(false);
      }
    })
    .catch(function () { /* sin conexión: se reintenta */ });
}

/** Vuelve a pedir los datos del día sin la ventana de «Cargando…» y repinta
 *  solo si han cambiado (manteniendo el scroll). forzar: repinta siempre. */
function plRefrescar_(forzar) {
  const dia = PLANTILLA_ESTADO.dia;
  if (!dia || !plEnPantalla_()) return;
  // No se repinta debajo de una ventana abierta ni con el buscador abierto.
  const modalAbierto = document.getElementById('modal-overlay').style.display === 'flex';
  const A = SUPABASE_ACCIONES_;
  Promise.all([
    A.getPlantillaDia([dia]),
    especialPlantilla_(dia) ? A.getCambiosPuntualesDiaEspecial([dia]).catch(function () { return []; }) : Promise.resolve([]),
    A.getConteosEnEspera([dia]).catch(function () { return []; }),
    A.getRutasFacturar([dia]).catch(function () { return []; })
  ]).then(function (res) {
    if (PLANTILLA_ESTADO.dia !== dia || !plEnPantalla_()) return;
    const firma = JSON.stringify(res);
    const cambio = PL_BLOQ.firmaDia !== dia || PL_BLOQ.firma !== firma;
    PL_BLOQ.firma = firma;
    PL_BLOQ.firmaDia = dia;
    if (!forzar && !cambio) return;
    if (!forzar && (modalAbierto || document.getElementById('modal-overlay').style.display === 'flex')) {
      PL_BLOQ.firma = null; // se repinta en la siguiente vuelta
      return;
    }
    PLANTILLA_ESTADO.secciones = (res[0] && res[0].secciones) || [];
    PLANTILLA_ESTADO.puntuales = res[1] || [];
    PLANTILLA_ESTADO.enEspera = res[2] || [];
    const rutasFacturar = res[3] || [];
    PLANTILLA_ESTADO.secciones.forEach(function (s) { s.tieneFacturar = rutasFacturar.indexOf(s.nombre) !== -1; });
    const listaEl = document.getElementById('plantilla-lista');
    const scroller = contenedorScrollPlantilla_(listaEl);
    const y = scroller === window ? window.scrollY : scroller.scrollTop;
    pintarPlantilla_();
    if (scroller === window) window.scrollTo(0, y); else scroller.scrollTop = y;
  }).catch(function () { /* se reintenta en la siguiente vuelta */ });
}

/** Administrador: quitar el bloqueo a otro y editar él. */
function plConfirmarQuitar_(dia, otro) {
  appConfirm('Quitar el bloqueo de ' + plNombreDia_(dia),
    'El usuario ' + (otro.usuario || '?') + ' está editando ' + plNombreDia_(dia) + ' desde las ' + plHora_(otro.desde) +
    '. Si le quitas el bloqueo, lo que tenga a medias en una ventana sin guardar no se guardará y le saldrá un aviso. ¿Quitar el bloqueo y editar tú?',
    function () { plEntrarEdicion_(true); }, true, 'Quitar bloqueo y editar');
}

/** Antes de cambiar de día: si se está editando otro, se pregunta. */
function plAntesDeCambiarDia_(seguir, cancelar) {
  if (!PL_BLOQ.mio) { seguir(); return; }
  plPreguntarSalir_(function () { plSoltar_(true); seguir(); }, cancelar);
}

/** Antes de cambiar de menú o salir de la app (cambiarVista / cerrarSesion).
 *  Devuelve true si ha mostrado la pregunta (y quien llama debe parar). */
function plInterceptarSalida_(seguir, vista, seccion) {
  if (!PL_BLOQ.mio) return false;
  if (vista === 'configuracion' && (seccion || ESTADO_CONFIG.seccionActiva) === 'plantilla') return false;
  plPreguntarSalir_(function () { plSoltar_(true); seguir(); });
  return true;
}

function plPreguntarSalir_(alTerminar, alSeguir) {
  const dia = plNombreDia_(PL_BLOQ.mio);
  plModal_('Estás editando ' + dia,
    'Tienes la edición de <b>' + escapeHtml(dia) + '</b> abierta. Si sales, se termina la edición y el día queda libre para los demás.',
    [
      { texto: 'Seguir editando', clase: 'modal-cancel', fn: alSeguir },
      { texto: 'Terminar y salir', clase: 'modal-confirm', fn: alTerminar }
    ]);
}

/** Ventana sencilla con la del resto de la app. botones: [{ texto, clase, fn }] */
function plModal_(titulo, html, botones) {
  const box = document.getElementById('modal-box');
  ['ancho', 'peligro', 'usuario-form', 'anadir-tienda-modal'].forEach(function (c) { box.classList.remove(c); });
  box.classList.add('medio');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = titulo;
  const t = document.getElementById('modal-text');
  t.style.display = '';
  t.innerHTML = html;
  document.getElementById('modal-textarea').style.display = 'none';
  const c = document.getElementById('modal-custom');
  c.style.display = 'none';
  c.innerHTML = '';
  const acc = document.getElementById('modal-actions');
  acc.innerHTML = botones.map(function (b, i) {
    return '<button class="' + b.clase + '" data-pl-boton="' + i + '">' + escapeHtml(b.texto) + '</button>';
  }).join('');
  botones.forEach(function (b, i) {
    acc.querySelector('[data-pl-boton="' + i + '"]').onclick = function () {
      cerrarModal();
      if (b.fn) b.fn();
    };
  });
  document.getElementById('modal-overlay').style.display = 'flex';
}

// Al cerrar o recargar la app editando: se suelta el día en el momento
// (si no llega, caduca solo a los 3 minutos).
window.addEventListener('pagehide', function () {
  if (!PL_BLOQ.mio || !SESSION_TOKEN) return;
  try {
    fetch(SUPABASE_URL + '/rest/v1/rpc/plantilla_bloqueo', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY },
      body: JSON.stringify({ p_token: SESSION_TOKEN, p_dia: PL_BLOQ.mio, p_accion: 'soltar' })
    });
  } catch (e) { /* caduca solo */ }
});


/* ---------------- RUTAS DETALLADAS ----------------
 * Botón de la cabecera (solo editando): todas las rutas del día en una
 * tabla, con su ubicación y hora de carga, nº de tiendas y casillas
 * activas, y un lápiz en cada una para cambiar ubicación y hora (la misma
 * ventana que el lápiz de la ruta). Al pulsar «Terminar», si las rutas ya
 * no están en orden de hora de carga, se pregunta si ordenarlas y se abre
 * la ventana de «Reordenar por hora de carga». */
function botonRutasDetalladasHtml_() {
  return '<button type="button" class="btn-sobrestock-todas" id="btn-plantilla-rutas-detalladas" title="Ver todas las rutas de este día con su ubicación y hora de carga">' +
    '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/></svg>' +
    'Rutas detalladas</button>';
}

const CASILLAS_RUTA_DETALLE_ = [
  { flag: 'tienePeso', txt: 'PESO' }, { flag: 'tieneCExpress', txt: 'C.EXPRESS' }, { flag: 'tieneSobrestock', txt: 'SOBR.' },
  { flag: 'tieneViernes', txt: 'VIE' }, { flag: 'tieneCasillaDomingo', txt: 'DOM' }, { flag: 'tienePdfEspecial', txt: 'PDF' },
  { flag: 'tieneFacturar', txt: 'FACT.' }
];

function abrirModalRutasDetalladas_() {
  if (!puedeEditarPlantilla_()) return;
  const secciones = PLANTILLA_ESTADO.secciones || [];
  if (!secciones.length) { mostrarToast('No hay rutas en este día'); return; }
  const desordenado = rutasOrdenadasPorHora_(secciones).some(function (f, i) { return f.antes !== i + 1; });

  const box = document.getElementById('modal-box');
  ['medio', 'peligro', 'usuario-form', 'anadir-tienda-modal'].forEach(function (c) { box.classList.remove(c); });
  box.classList.add('ancho');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').innerHTML = 'Rutas detalladas' +
    '<span class="modal-titulo-sub">' + escapeHtml(plNombreDia_(PLANTILLA_ESTADO.dia)) + ' · ' + secciones.length + ' rutas</span>';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    (desordenado
      ? '<div class="rd-aviso">Las rutas no están en orden de hora de carga. Al terminar podrás ordenarlas.</div>'
      : '') +
    '<div class="rd-tabla">' +
      '<div class="rd-fila rd-cab"><span>Nº</span><span>Ruta</span><span>Ubicación</span><span>Hora</span><span>Tiendas</span><span>Casillas</span><span></span></div>' +
      secciones.map(function (s, i) {
        const p = dividirNombreRutaPlantilla_(s.nombre);
        const casillas = CASILLAS_RUTA_DETALLE_.filter(function (c) { return !!s[c.flag]; })
          .map(function (c) { return '<em>' + c.txt + '</em>'; }).join('');
        return '<div class="rd-fila">' +
          '<span class="rd-pos">' + (i + 1) + '</span>' +
          '<span class="rd-nombre">' + escapeHtml(p.nombre) + '</span>' +
          '<span>' + escapeHtml(p.ubicacion || '—') + '</span>' +
          '<span class="rd-hora">' + escapeHtml(p.hora || '—') + '</span>' +
          '<span class="rd-num">' + (s.tiendas || []).length + '</span>' +
          '<span class="rd-casillas">' + (casillas || '<i>—</i>') + '</span>' +
          '<button type="button" class="rd-editar" data-rd-ruta="' + escapeAttr(s.nombre) + '" title="Cambiar ubicación y hora de carga">' +
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>' +
          '</button>' +
        '</div>';
      }).join('') +
    '</div>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML = '<button class="modal-confirm" id="modal-confirm-btn">Terminar</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    titulo: 'Rutas detalladas',
    sup: plNombreDia_(PLANTILLA_ESTADO.dia) + ' · ' + secciones.length + ' rutas',
    soloCerrar: true
  });
  custom.querySelectorAll('[data-rd-ruta]').forEach(function (b) {
    b.onclick = function () {
      abrirEditarRutaEncima_(b.getAttribute('data-rd-ruta'), function () {
        // Se repinta la lista (sigue abierta detrás) manteniendo el scroll.
        if (!document.querySelector('#modal-custom .rd-tabla') || !puedeEditarPlantilla_()) return;
        const y = document.querySelector('#modal-custom .rd-tabla').scrollTop;
        abrirModalRutasDetalladas_();
        const t = document.querySelector('#modal-custom .rd-tabla');
        if (t) t.scrollTop = y;
      });
    };
  });
  document.getElementById('modal-confirm-btn').onclick = function () {
    cerrarModal();
    const sec = PLANTILLA_ESTADO.secciones || [];
    if (!rutasOrdenadasPorHora_(sec).some(function (f, i) { return f.antes !== i + 1; })) return;
    plModal_('¿Ordenar por hora de carga?',
      'Las rutas de <b>' + escapeHtml(plNombreDia_(PLANTILLA_ESTADO.dia)) + '</b> no están en orden de hora de carga. ¿Quieres ordenarlas?',
      [
        { texto: 'Dejar así', clase: 'modal-cancel' },
        { texto: 'Ordenar', clase: 'modal-confirm', fn: abrirModalReordenarHora_ }
      ]);
  };
}
