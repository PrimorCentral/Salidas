/* SALIDAS · js/listas.js — LISTAS CON EL ESTILO DE GESTOR FLOTA (pieza común)
 *
 * Usuarios, Registro de actividad, Palets forzados, Cola de avisos,
 * Configuración tiendas y Configuración agencias se ven igual que las listas
 * de Gestor Flota (css: bloque "LISTAS" al final de styles.css):
 *   · arriba, si hace falta, la caja blanca de filtros (.lst-filtros)
 *   · debajo, la caja de la lista (.lst-caja) con su barra oscura: «+» rojo para
 *     añadir, título, botones, cuentas que filtran, buscador rápido y total
 *   · la tabla (.lst-tabla) con la cabecera oscura fija y filas alternas
 *   · el botón redondo azul de cada fila abre su menú (lstAbrirMenuFila).
 * Cada pantalla sigue con su propia lógica; aquí solo están las piezas.
 */

const LST_ICONOS_ = {
  editar: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  clave: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3"/><path d="M16 7l3 3"/><path d="M19 4l3 3"/>',
  borrar: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/>',
  candado: '<rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  reintentar: '<path d="M20 11a8 8 0 1 0-2.3 6M20 5v6h-6"/>',
  refrescar: '<path d="M21 2v6h-6M3 22v-6h6M3.5 9a9 9 0 0 1 15-4L21 8M20.5 15a9 9 0 0 1-15 4L3 16"/>',
  buscar: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  limpiar: '<path d="M18 6 6 18M6 6l12 12"/>',
  quitarFiltros: '<path d="M3 5h13l-5 6v6l-3 2v-8z"/><path d="M16 14l5 5M21 14l-5 5"/>',
  descargar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  ver: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'
};

function lstIcono(nombre, tam) {
  const t = tam || 18;
  return '<svg width="' + t + '" height="' + t + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (LST_ICONOS_[nombre] || '') + '</svg>';
}

/** Barra oscura de la lista.
 *  op = { titulo, info, mas: { id, title } | null, cuentasId, botones: [{ id, txt, title }],
 *         buscador: { id, placeholder, valor } | null, totalId } */
function lstBarraHtml(op) {
  return '<div class="lst-barra">' +
    (op.mas ? '<button type="button" class="lst-mas" id="' + op.mas.id + '" title="' + escapeAttr(op.mas.title || 'Añadir') + '" aria-label="' + escapeAttr(op.mas.title || 'Añadir') + '">+</button>' : '') +
    '<h2>' + escapeHtml(op.titulo) + '</h2>' +
    // La explicación de la lista va en un ⓘ (sale al pasar el ratón), sin franjas debajo de la barra.
    (op.info ? '<span class="lst-info" tabindex="0" title="' + escapeAttr(op.info) + '" aria-label="' + escapeAttr(op.info) + '">i</span>' : '') +
    (op.cuentasId ? '<div class="lst-cuentas" id="' + op.cuentasId + '"></div>' : '') +
    '<span class="lst-hueco"></span>' +
    (op.botones || []).map(function (b) {
      return '<button type="button" class="lst-acc" id="' + b.id + '"' + (b.title ? ' title="' + escapeAttr(b.title) + '"' : '') + '>' + escapeHtml(b.txt) + '</button>';
    }).join('') +
    // type="search", igual que en Gestor Flota: el navegador pone la ✕ para borrar.
    (op.buscador ? '<input type="search" class="lst-q" id="' + op.buscador.id + '" placeholder="' + escapeAttr(op.buscador.placeholder || 'Buscar…') + '" value="' + escapeAttr(op.buscador.valor || '') + '" aria-label="Buscar en la lista" autocomplete="off">' : '') +
    // Lupa dentro de la barra, para las listas que no llevan caja de filtros.
    (op.buscador && op.buscador.idBoton ? '<button type="button" class="lst-redondo buscar" id="' + op.buscador.idBoton + '" title="Buscar / actualizar la lista" aria-label="Buscar o actualizar la lista">' + lstIcono('buscar') + '</button>' : '') +
    (op.totalId ? '<span class="lst-total" id="' + op.totalId + '"></span>' : '') +
  '</div>';
}

/** Pestañas encima de la lista (como «Por vehículo · Por chofer · Avisos» de
 *  Gestor Flota). lista = [{ clave, txt, n, activo, rojo }]: «n» va en un
 *  globito (rojo si «rojo» y hay alguno). */
function lstPestanasHtml(lista) {
  return lista.map(function (p) {
    return '<button type="button" role="tab" data-pest="' + escapeAttr(p.clave) + '" aria-selected="' + (p.activo ? 'true' : 'false') + '">' +
      escapeHtml(p.txt) + (p.n != null ? '<em' + (p.rojo && p.n > 0 ? ' class="rojo"' : '') + '>' + p.n + '</em>' : '') + '</button>';
  }).join('');
}

/** «<b>12</b> usuarios» para el total de la barra. */
function lstTotalHtml(n, singular, plural) {
  return '<b>' + n + '</b> ' + (n === 1 ? singular : plural);
}

/** Botones redondos Buscar y Limpiar de la caja de filtros. */
function lstBotonesFiltroHtml(idBuscar, idLimpiar) {
  // Como en Gestor Flota: a la derecha del todo, primero Limpiar y luego Buscar.
  return '<span class="lst-hueco"></span>' +
    (idLimpiar ? '<button type="button" class="lst-redondo limpiar" id="' + idLimpiar + '" title="Limpiar los filtros" aria-label="Limpiar los filtros">' + lstIcono('quitarFiltros') + '</button>' : '') +
    (idBuscar ? '<button type="button" class="lst-redondo buscar" id="' + idBuscar + '" title="Buscar" aria-label="Buscar">' + lstIcono('buscar') + '</button>' : '');
}

/** Botón redondo azul del menú de la fila (sus datos van en data-*). */
function lstBotonMenuHtml(atributos) {
  return '<button type="button" class="lst-menu" aria-label="Menú de la fila" aria-haspopup="menu"' + (atributos || '') + '><i></i><i></i><i></i></button>';
}

/** Punto de color con texto («● Activo»). tipo: ok | aviso | mal | '' (gris). */
function lstPuntoHtml(texto, tipo) {
  return '<span class="lst-p' + (tipo ? ' ' + tipo : '') + '">' + escapeHtml(texto) + '</span>';
}

/** Mensaje de lista vacía, dentro de la tabla. */
function lstFilaVaciaHtml(columnas, texto) {
  return '<tr><td class="lst-vacio" colspan="' + columnas + '">' + escapeHtml(texto) + '</td></tr>';
}

/* ── Menú de la fila ──────────────────────────────────────────────────────
 * opciones = [{ txt, icono, hacer, peligro, desactivado, title }] (lo falso se ignora).
 * Se coloca junto al botón sin salirse de la pantalla y se cierra al elegir,
 * al pulsar fuera, con Escape o al hacer scroll. */
let LST_MENU_ = null;
function lstCajaMenu_() {
  let caja = document.getElementById('lst-caja-menu');
  if (caja) return caja;
  caja = document.createElement('div');
  caja.id = 'lst-caja-menu';
  caja.setAttribute('role', 'menu');
  document.body.appendChild(caja);
  document.addEventListener('pointerdown', function (e) {
    if (!LST_MENU_) return;
    if (caja.contains(e.target) || LST_MENU_.boton.contains(e.target)) return;
    lstCerrarMenuFila();
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && LST_MENU_) lstCerrarMenuFila(true); });
  window.addEventListener('resize', function () { lstCerrarMenuFila(); });
  document.addEventListener('scroll', function (e) { if (LST_MENU_ && !caja.contains(e.target)) lstCerrarMenuFila(); }, true);
  return caja;
}

function lstAbrirMenuFila(boton, opciones) {
  const caja = lstCajaMenu_();
  const yaEra = LST_MENU_ && LST_MENU_.boton === boton;
  lstCerrarMenuFila();
  if (yaEra) return;
  const lista = (opciones || []).filter(Boolean);
  if (!lista.length) return;
  caja.innerHTML = lista.map(function (o, i) {
    return '<button type="button" role="menuitem" data-i="' + i + '"' +
      (o.peligro ? ' class="peligro"' : '') + (o.desactivado ? ' disabled' : '') +
      (o.title ? ' title="' + escapeAttr(o.title) + '"' : '') + '>' +
      lstIcono(o.icono || 'editar') + '<span>' + escapeHtml(o.txt) + '</span></button>';
  }).join('');
  caja.querySelectorAll('button').forEach(function (b) {
    b.onclick = function () {
      const o = lista[+b.dataset.i];
      lstCerrarMenuFila();
      if (o && !o.desactivado && o.hacer) o.hacer();
    };
  });
  const tr = boton.closest('tr');
  if (tr) tr.classList.add('sel');
  boton.setAttribute('aria-expanded', 'true');
  LST_MENU_ = { boton: boton, tr: tr };
  // Debajo del botón, alineado a su izquierda; si no cabe, encima.
  const r = boton.getBoundingClientRect();
  caja.style.left = '0px'; caja.style.top = '0px';
  caja.classList.add('ver');
  const w = caja.offsetWidth, h = caja.offsetHeight;
  let x = Math.min(r.left, window.innerWidth - w - 8);
  let y = r.bottom + 4;
  if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 4);
  caja.style.left = Math.max(8, Math.round(x)) + 'px';
  caja.style.top = Math.round(y) + 'px';
  const primero = caja.querySelector('button:not([disabled])');
  if (primero) primero.focus({ preventScroll: true });
}

function lstCerrarMenuFila(devolverFoco) {
  const caja = document.getElementById('lst-caja-menu');
  if (caja) { caja.classList.remove('ver'); caja.innerHTML = ''; }
  if (!LST_MENU_) return;
  if (LST_MENU_.tr) LST_MENU_.tr.classList.remove('sel');
  LST_MENU_.boton.removeAttribute('aria-expanded');
  if (devolverFoco) LST_MENU_.boton.focus();
  LST_MENU_ = null;
}

/** Alto de la tabla para que la lista llegue justo al final de la ventana
 *  (es la tabla la que hace scroll, con la cabecera fija). */
function lstAjustarAltura(idTabla) {
  const el = document.getElementById(idTabla);
  if (!el) return;
  const top = el.getBoundingClientRect().top;
  if (top <= 0) return;
  el.style.maxHeight = Math.max(180, Math.round(window.innerHeight - top - 34)) + 'px';
}

/* ── Ficha (ventana de editar) como en Gestor Flota ─────────────────────────
 * Cabecera oscura con el título y, arriba a la derecha, los botones SOLO con
 * icono (Cancelar, Guardar en verde y la ✕). Abajo no va ningún botón.
 * op = { sup, titulo, html, guardar: function (boton) {} | null } */
const LST_FICHA_ICONOS_ = {
  guardar: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/>',
  cancelar: '<path d="M9 14l-5-5 5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  cerrar: '<path d="M18 6 6 18M6 6l12 12"/>',
  espera: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'
};
function lstFichaIcono_(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + LST_FICHA_ICONOS_[k] + '</svg>'; }

function lstAbrirFicha(op) {
  const box = document.getElementById('modal-box');
  box.classList.remove('ancho', 'medio', 'peligro', 'usuario-form');
  box.classList.add('lst-editar');
  document.getElementById('modal-title').textContent = op.titulo;
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';
  document.getElementById('modal-actions').innerHTML = '';
  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="lst-ficha-cab">' +
      '<div class="lst-ficha-tit">' + (op.sup ? '<div class="lst-ficha-sup">' + escapeHtml(op.sup) + '</div>' : '') + '<h2>' + escapeHtml(op.titulo) + '</h2></div>' +
      (op.guardar ? '<button type="button" class="lst-ficha-btn guardar" id="lst-ficha-guardar" title="Guardar" aria-label="Guardar">' + lstFichaIcono_('guardar') + '</button>' : '') +
      '<button type="button" class="lst-ficha-btn" id="lst-ficha-cerrar" title="Cerrar" aria-label="Cerrar">' + lstFichaIcono_('cerrar') + '</button>' +
    '</div>' +
    '<div class="lst-ficha-cuerpo">' + op.html + '</div>';
  document.getElementById('lst-ficha-cerrar').onclick = cerrarModal;
  if (op.guardar) {
    const g = document.getElementById('lst-ficha-guardar');
    g.onclick = function () { if (!g.disabled) op.guardar(g); };
    // En gris hasta que haya algo que guardar (op.listo, o que se cambie algún campo).
    const cuerpoFicha = custom.querySelector('.lst-ficha-cuerpo');
    let inicial = null; // se mira al terminar de montarse la ficha
    vigilarVentana_(cuerpoFicha, function () {
      if (inicial === null) inicial = firmaCampos_(cuerpoFicha);
      if (g.dataset.guardando === 'true') return;
      const r = op.listo ? op.listo() : (firmaCampos_(cuerpoFicha) !== inicial || 'No hay cambios que guardar');
      g.disabled = r !== true;
      g.title = r === true ? 'Guardar' : r;
    });
  }
  document.getElementById('modal-overlay').style.display = 'flex';
  return custom.querySelector('.lst-ficha-cuerpo');
}

/** Pone el botón Guardar de la ficha «guardando» (reloj) o lo deja como estaba. */
function lstFichaGuardando(boton, si) {
  if (!boton) return;
  boton.disabled = !!si;
  boton.dataset.guardando = String(!!si);
  boton.innerHTML = lstFichaIcono_(si ? 'espera' : 'guardar');
  boton.title = si ? 'Guardando…' : 'Guardar';
}

/* ── Cabecera azul para las ventanas de formulario ─────────────────────────
 * La misma cabecera que las fichas, para las ventanas que usan el modal de
 * siempre (#modal-box con #modal-title y #modal-actions): título a la
 * izquierda y, arriba a la derecha, guardar y la X. Los botones de abajo
 * siguen existiendo, ocultos por CSS: la cabecera los pulsa y copia su estado
 * (apagado, «Guardando…»), así que cada ventana guarda igual que siempre.
 *
 * Se llama después de pintar los botones de la ventana (y otra vez si la
 * ventana los vuelve a pintar). Si otra ventana ocupa su sitio, la cabecera se
 * quita sola.
 * op = {
 *   titulo:     por defecto, el de #modal-title,
 *   sup:        línea pequeña de encima (texto o function que lo devuelve),
 *   listo:      function: true si ya se puede guardar, o el motivo por el que
 *               no. Mientras no, el botón sale en gris; con true, en verde,
 *   soloCerrar: sin botón de guardar (la X pulsa el único botón que haya),
 *   caja:       otra caja que no sea #modal-box
 * } */
function ventanaConCabecera_(op) {
  const caja = op.caja || document.getElementById('modal-box');
  quitarCabeceraVentana_(caja);
  const acciones = Array.prototype.find.call(caja.children, function (e) { return e.classList.contains('modal-actions'); });
  const tituloEl = caja.querySelector('h3');
  const SEL_CERRAR = '#modal-cancel-btn, [data-encima="cancelar"]';
  const confirmar = function () { return acciones.querySelector('.modal-confirm[data-cab]'); };
  const extras = [];
  acciones.querySelectorAll('button').forEach(function (b) {
    b.dataset.cab = '1';
    if (!b.matches('.modal-confirm') && !b.matches(SEL_CERRAR)) extras.push(b);
  });

  const cab = document.createElement('div');
  cab.className = 'lst-ficha-cab ventana-cab';
  cab.innerHTML =
    '<div class="lst-ficha-tit"><div class="lst-ficha-sup"></div><h2></h2></div>' +
    extras.map(function (b, i) {
      return '<button type="button" class="lst-ficha-btn" data-cab-extra="' + i + '" title="' + escapeAttr(b.textContent) + '" aria-label="' + escapeAttr(b.textContent) + '">' + lstIcono('borrar', 19) + '</button>';
    }).join('') +
    (op.soloCerrar ? '' : '<button type="button" class="lst-ficha-btn guardar" disabled aria-label="Guardar">' + lstFichaIcono_('guardar') + '</button>') +
    '<button type="button" class="lst-ficha-btn cerrar" title="Cerrar" aria-label="Cerrar">' + lstFichaIcono_('cerrar') + '</button>';
  caja.insertBefore(cab, caja.firstChild);
  caja.classList.add('con-cab');
  const supEl = cab.querySelector('.lst-ficha-sup');
  const h2 = cab.querySelector('h2');
  const guardar = cab.querySelector('.guardar');
  cab.querySelectorAll('[data-cab-extra]').forEach(function (b) {
    b.onclick = function () { extras[Number(b.dataset.cabExtra)].click(); };
  });
  cab.querySelector('.cerrar').onclick = function () {
    const b = acciones.querySelector(SEL_CERRAR) || (op.soloCerrar ? confirmar() : null);
    if (b) b.click(); else cerrarModal();
  };
  if (guardar) guardar.onclick = function () {
    copiar(); // por si se acaba de cambiar algo
    const b = confirmar();
    if (b && !guardar.disabled) b.click();
  };

  function copiar() {
    if (!cab.isConnected) return;
    // Los botones ya no son los de esta ventana: hay otra en su sitio.
    if (!acciones.querySelector('[data-cab]')) { quitarCabeceraVentana_(caja); return; }
    // Paso intermedio con sus propios botones (p. ej. «¿también en otras
    // hojas?»): se ven abajo, con su texto, y el de guardar se esconde.
    const paso = Array.prototype.some.call(acciones.children, function (b) { return !b.dataset.cab; });
    caja.classList.toggle('cab-paso', paso);
    const poner = function (el, t) { if (el.textContent !== t) el.textContent = t; };
    poner(h2, op.titulo && !paso ? op.titulo : tituloEl.textContent);
    poner(supEl, String((typeof op.sup === 'function' ? op.sup() : op.sup) || ''));
    if (!guardar) return;
    const b = confirmar();
    const texto = b ? b.textContent : '';
    const guardando = !!b && b.disabled && /…$/.test(texto);
    const r = guardando ? texto : (op.listo ? op.listo() : true);
    const apagado = !b || b.disabled || r !== true;
    if (guardar.disabled !== apagado) guardar.disabled = apagado;
    if (guardar.dataset.guardando !== String(guardando)) {
      guardar.dataset.guardando = String(guardando);
      guardar.innerHTML = lstFichaIcono_(guardando ? 'espera' : 'guardar');
    }
    const ayuda = r !== true ? String(r) : ((b && b.title) || texto || 'Completa los datos para guardar');
    if (guardar.title !== ayuda) guardar.title = ayuda;
  }
  const vigia = new MutationObserver(copiar);
  vigia.observe(acciones, { attributes: true, childList: true, characterData: true, subtree: true });
  vigia.observe(tituloEl, { childList: true, characterData: true, subtree: true });
  cab._vigia = vigia;
  vigilarVentana_(caja, copiar, cab);
}

/** Quita la cabecera azul y deja la caja como estaba. */
function quitarCabeceraVentana_(caja) {
  Array.prototype.slice.call(caja.children).forEach(function (e) {
    if (!e.classList.contains('ventana-cab')) return;
    if (e._vigia) e._vigia.disconnect();
    e.remove();
  });
  caja.classList.remove('con-cab', 'cab-paso');
}

/** Llama a «mirar» cada vez que se toca algo dentro de la caja, hasta que
 *  desaparece «testigo». También cada poco: en algunos equipos los
 *  desplegables no avisan al elegir hasta que se pincha fuera. */
function vigilarVentana_(caja, mirar, testigo) {
  const t = testigo || caja;
  const eventos = ['input', 'change', 'click', 'keyup'];
  const ver = function () {
    if (t.isConnected) { mirar(); return; }
    clearInterval(reloj);
    eventos.forEach(function (ev) { caja.removeEventListener(ev, ver); });
  };
  eventos.forEach(function (ev) { caja.addEventListener(ev, ver); });
  const reloj = setInterval(ver, 250);
  // Al terminar de montarse la ventana, antes de que se vea.
  Promise.resolve().then(ver);
}

/** Lo que hay puesto en un formulario (campos y botones marcados), para
 *  saber si ha cambiado algo. */
function firmaCampos_(caja) {
  return JSON.stringify(Array.prototype.map.call(
    caja.querySelectorAll('input, select, textarea, button'), function (e) {
      if (e.tagName === 'BUTTON') return e.classList.contains('activo') || e.classList.contains('activa') ? 1 : 0;
      return e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value;
    }));
}
