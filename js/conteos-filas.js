/* SALIDAS · js/conteos-filas.js — Conteos diarios: filas, celdas, cálculo/validación y recogerFilas */

// Evita que la rueda del ratón cambie el número cuando el cursor está
// encima de una casilla de conteo (comportamiento nativo del navegador en
// los <input type="number"> enfocados, no deseado aquí). Un único listener
// delegado en el documento, en captura y sin passive, para poder frenarlo;
// no afecta al scroll normal de la página en el resto de la pantalla.
document.addEventListener('wheel', function (e) {
  const el = e.target;
  if (el && el.tagName === 'INPUT' && el.type === 'number' && el.classList.contains('celda')) {
    e.preventDefault();
  }
}, { passive: false, capture: true });

/** Kilos por palet de cada nave, para el PESO automático (ver
 *  attachCalculoYValidacion): 60 = GAITE, pta = PTA, cart = CARTAMA. */
const PESO_PALET_KG = { c60: 200, pta: 300, cart: 250 };

/** Texto de la columna LÍMITE: el número si la tienda tiene uno
 *  configurado (en Configuración tiendas o, si lo tiene, el propio de
 *  ese día en Plantilla), o "NO" si no tiene límite. Se usa tanto para
 *  la celda en pantalla como para el atributo data-limite (que leen la
 *  validación de exceso, el modal de envío y los PDF/impresión) y para
 *  la hoja de impresión manual (conteos-impresion.js) -- así "NO" sale
 *  igual en todos los sitios en vez del "null" que salía antes cuando
 *  la tienda no tenía límite.
 */
/** Celda "Límite" de una tienda. Si ese día manda un límite especial
 *  (configurado por fechas en GIDT, ver t.limiteEspecial = { palets, desde,
 *  hasta } que manda el servidor; o { sinLimite: true, palets: null, ... }
 *  si en esas fechas la tienda va SIN LÍMITE: la celda sale "NO"), sale en naranja con una estrellita y al
 *  pasar el ratón: "Límite especial: X palets / Del dd/mm al dd/mm". La
 *  estrella va por CSS (::after) para que el texto de la celda siga siendo
 *  solo el número (lo leen el PDF y el Excel). */
function celdaLimiteHtml_(t) {
  // Límite cambiado solo para este día (Bloqueos y cambios · Límite de palets).
  if (t && t.limiteDia) {
    const txt = function (l) { return l == null || l === '' ? 'sin límite' : l + ' palets'; };
    return '<td class="limite lim-especial" title="' + escapeAttr('Límite solo este día: ' + txt(t.limiteDia.limite) + '\nEl de siempre: ' + txt(t.limiteDia.siempre) + (t.limiteDia.por ? '\nPuesto por ' + t.limiteDia.por : '')) + '">' + textoLimite_(t.limite) + '</td>';
  }
  const esp = t && t.limiteEspecial;
  if (!esp) return '<td class="limite">' + textoLimite_(t.limite) + '</td>';
  const ddmm = function (iso) { const p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; };
  const titulo = 'Límite especial: ' + (esp.sinLimite ? 'sin límite' : esp.palets + ' palets') + '\nDel ' + ddmm(esp.desde) + ' al ' + ddmm(esp.hasta);
  return '<td class="limite lim-especial" title="' + escapeAttr(titulo) + '">' + textoLimite_(t.limite) + '</td>';
}

function textoLimite_(limite) {
  return (limite == null || limite === '') ? 'NO' : limite;
}

/**
 * Celda de 60/PTA/CART. Si el valor es "NO", se muestra en rojo y no
 * editable (con un botón para forzar un número igualmente si hiciera
 * falta); si no, es el input numérico normal de siempre.
 */
function celdaConteoHtml(campo, valor, forzado) {
  if (forzado) {
    return '<input class="celda celda-forzada" data-campo="' + campo + '" data-forzado="1" type="number" value="' + valor + '" title="Forzado pese al &quot;NO&quot; original. Toca para volver a forzar/cambiar el número.">';
  }
  if (esValorNo(valor)) {
    return '<input class="celda celda-no" data-campo="' + campo + '" type="text" value="NO" readonly title="Esta tienda no debe recibir palets por esta vía. Toca para forzar un número igualmente.">';
  }
  return '<input class="celda" data-campo="' + campo + '" type="number" value="' + valor + '">';
}

/**
 * "Doble salida" (cambio puntual en el que la tienda sale ese día por DOS
 * agrupaciones, ver Gestión festivos > Cambio puntual): las columnas que
 * rellena la OTRA agrupación se pintan como una casilla vacía, gris
 * azulada y no editable. Sigue llevando data-campo para que el TOTAL, el
 * guardado y el PDF la traten como vacía; el backend (guardar_conteo)
 * ignora además lo que llegue en esas columnas desde esta agrupación.
 */
function celdaOtraAgrupacionHtml_(campo, otraAgrupacion) {
  const nombreOtra = parsearNombreAgrupacion(otraAgrupacion || '').titulo || 'la otra agrupación';
  return '<input class="celda celda-otra-agencia" data-campo="' + campo + '" type="text" value="" placeholder="—" readonly tabindex="-1" ' +
    'title="Doble salida: esta columna la rellena hoy ' + escapeAttr(nombreOtra) + '">';
}

/** Doble salida con una casilla especial bloqueada ese día (Bloqueos y
 *  cambios → Modificar doble salida → «Bloqueado»): vacía, no editable,
 *  con «NO» de fondo. Lleva data-campo (vacía) como celdaOtraAgrupacionHtml_. */
function celdaBloqueadaDobleHtml_(campo) {
  return '<input class="celda celda-otra-agencia celda-bloqueada-doble" data-campo="' + campo + '" type="text" value="" placeholder="NO" readonly tabindex="-1" ' +
    'title="Doble salida: esta casilla está bloqueada este día">';
}

/** Casilla que esta agrupación solo tiene hoy porque la trae una doble
 *  salida: el resto de tiendas de la agrupación no la pueden rellenar. */
function celdaNoAplicaHtml_(campo) {
  return '<input class="celda celda-otra-agencia celda-no-aplica" data-campo="' + campo + '" type="text" value="" placeholder="" readonly tabindex="-1" ' +
    'title="Esta agrupación no tiene esta casilla: hoy solo la usa la tienda de la doble salida">';
}

/** Clave de la casilla especial en la doble salida (camposExtra) según su data-campo. */
const CLAVE_EXTRA_DOBLE_ = {
  peso: 'peso', cexpress: 'cexpress', viernes: 'viernes', casillaDomingo: 'domingo', pdte: 'pdte',
  sobrestock60: 'sobrestock_60', sobrestockPta: 'sobrestock_pta', sobrestockCart: 'sobrestock_cart'
};

/** Columnas (60/PTA/CARTAMA) que le tocan a ESTA agrupación en una doble
 *  salida, como texto para el aviso de la fila: "60, CARTAMA". Las que
 *  salen por las dos agrupaciones (casilla compartida, cada una con su
 *  número) llevan "(en las dos)". */
function camposPropiosDobleTexto_(camposFuera, camposCompartidos) {
  const etiquetas = { c60: '60', pta: 'PTA', cart: 'CARTAMA' };
  return ['c60', 'pta', 'cart']
    .filter(function (c) { return (camposFuera || []).indexOf(c) === -1; })
    .map(function (c) { return etiquetas[c] + ((camposCompartidos || []).indexOf(c) !== -1 ? ' (en las dos)' : ''); })
    .join(', ');
}

/**
 * Celda de VIERNES (solo si la agrupación la tiene activada ese día, ver
 * seccion.tieneViernes). Si la tienda está excluida del viernes (desde
 * "Rutas y tiendas"), se pinta una casilla gris bloqueada con una X, como
 * en la hoja de Excel de siempre, y NO lleva data-campo: así recogerFilas
 * no manda "viernes" para esa tienda y el backend no la toca.
 */
function celdaViernesHtml_(t) {
  if (t.excluidaViernes) {
    return '<td><div class="celda-viernes-excluida" title="Esta tienda no lleva VIERNES">X</div></td>';
  }
  return '<td><input class="celda celda-viernes" data-campo="viernes" type="number" value="' + (t.viernes == null ? '' : t.viernes) + '" title="VIERNES: suma al TOTAL de la tienda, pero no al total de palets de la carga ni al envío a la agencia"></td>';
}

/**
 * Celda de DOMINGO: exactamente igual que la de VIERNES (ver
 * celdaViernesHtml_), pero con su propia columna en la base de datos
 * (conteos.casilla_domingo) y su propio interruptor por ruta
 * (seccion.tieneCasillaDomingo) y por tienda (t.excluidaDomingo).
 */
function celdaDomingoHtml_(t) {
  if (t.excluidaDomingo) {
    return '<td><div class="celda-domingo-excluida" title="Esta tienda no lleva DOMINGO">X</div></td>';
  }
  return '<td><input class="celda celda-domingo" data-campo="casillaDomingo" type="number" value="' + (t.casillaDomingo == null ? '' : t.casillaDomingo) + '" title="DOMINGO: suma al TOTAL de la tienda, pero no al total de palets de la carga ni al envío a la agencia"></td>';
}

/** Casillas de SOBRESTOCK, una por nave. "nave" es la columna de palets
 *  (data-campo) a la que corresponde cada una: el sobrestock de GAITE
 *  cuenta como palets de GAITE (60), el de PTA como PTA y el de CARTAMA
 *  como CART. Mismo nombre que espera guardar_conteo en el servidor. */
const CAMPOS_SOBRESTOCK_ = [
  { campo: 'sobrestock60', nave: 'c60', etiqueta: '60' },
  { campo: 'sobrestockPta', nave: 'pta', etiqueta: 'PTA' },
  { campo: 'sobrestockCart', nave: 'cart', etiqueta: 'CART.' }
];

/** Valor (número) de la casilla de sobrestock de una nave en una fila. */
function sobrestockDeNave_(tr, nave) {
  const s = CAMPOS_SOBRESTOCK_.find(function (x) { return x.nave === nave; });
  const inp = s ? tr.querySelector('input[data-campo="' + s.campo + '"]') : null;
  return inp ? (parseFloat(inp.value) || 0) : 0;
}

function filaHtml(t, esPrimeraDeGrupo, esUltimaDeGrupo, tienePeso, tieneCExpress, tieneSobrestock, tieneViernes, tieneDomingo) {
  // Tienda repetida en esta misma ruta (conteo especial): sin la marca
  // " (2ª)" y con el icono de repetida al lado del nombre.
  const nombreLimpio = quitarMarcadorNombre(quitarMarcaRepetida(t.nombre));
  const badge = badgeTransitoTienda(t.transito);
  const badgeHtml = iconoTiendaRepetidaHtml(t.nombre) + (badge
    ? '<span class="badge-plazo ' + badge.clase + '">' + badge.texto + '</span>'
    : '');
  const notaHtml = (t.nota && !t.notaGrupoId)
    ? '<div class="nota-tienda" data-nota-base="' + escapeAttr(t.nota) + '">' + escapeHtml(t.nota) + '</div>'
    : '';
  const atrGrupo = t.notaGrupoId
    ? ' data-nota-grupo="' + escapeAttr(t.notaGrupoId) + '" data-nota-limite="' + (t.notaLimite != null ? t.notaLimite : '') + '" data-nota-grupo-tipo="' + escapeAttr(t.notaGrupoTipo || '') + '"'
    : '';
  const claseGrupo = t.notaGrupoId
    ? ' fila-grupo-ruta' + (t.notaGrupoTipo === 'total' ? ' fila-grupo-total' : '') + (esPrimeraDeGrupo ? ' fila-grupo-primera' : '') + (esUltimaDeGrupo ? ' fila-grupo-ultima' : '')
    : '';
  if (t.cerrada) {
    return '<tr class="fila-cerrada' + claseGrupo + '" data-row="' + t.row + '" data-nombre="' + escapeAttr(t.nombre) + '" data-cierre-id="' + escapeAttr(t.cierreId) + '"' + atrGrupo + '>' +
      '<td class="nombre">' + escapeHtml(nombreLimpio) + badgeHtml + notaHtml + '</td>' +
      celdaLimiteHtml_(t) +
      '<td colspan="' + (5 + (tieneViernes ? 1 : 0) + (tieneDomingo ? 1 : 0) + (tienePeso ? 1 : 0) + (tieneCExpress ? 1 : 0) + (tieneSobrestock ? 3 : 0)) + '"><div class="motivo-cierre">' + escapeHtml(String(t.motivoCierre || 'CONTEO BLOQUEADO').toUpperCase()) + '</div></td>' +
      // Sin botón «Desbloquear»: el conteo de una tienda bloqueada solo se
      // desbloquea desde «Bloqueos y cambios».
      '<td></td>' +
      '</tr>';
  }
  // Tienda que HOY sale por otra agrupación por un "cambio puntual"
  // (excepción): se mantiene visible aquí, en su agrupación de siempre,
  // pero tachada y sin celdas de conteo — igual que una tienda cerrada,
  // pero dejando claro que no está cerrada: solo sale por otro sitio hoy.
  // Se gestiona (y se quita) desde "Gestión festivos", no desde aquí.
  if (t.salePorExcepcion) {
    return '<tr class="fila-sale-excepcion' + claseGrupo + '" data-row="' + t.row + '" data-nombre="' + escapeAttr(t.nombre) + '"' + atrGrupo + '>' +
      '<td class="nombre">' + escapeHtml(nombreLimpio) + badgeHtml + notaHtml + '</td>' +
      celdaLimiteHtml_(t) +
      '<td colspan="' + (5 + (tieneViernes ? 1 : 0) + (tieneDomingo ? 1 : 0) + (tienePeso ? 1 : 0) + (tieneCExpress ? 1 : 0) + (tieneSobrestock ? 3 : 0)) + '"><div class="motivo-cierre motivo-excepcion">POR EXCEPCIÓN SALE POR ' + escapeHtml(t.excepcionAgrupacionDestino || '') + '</div></td>' +
      '<td></td>' +
      '</tr>';
  }
  // Tienda que HOY entra aquí procedente de otra agrupación por un "cambio
  // puntual": se resalta toda la fila en amarillo suave para que no pase
  // desapercibida entre las tiendas de siempre de esta agrupación.
  const claseExcepcionEntrada = t.entraPorExcepcion ? ' fila-entra-excepcion' : '';
  // "Doble salida": la tienda sale hoy por esta agrupación Y por otra; cada
  // una rellena solo sus columnas (t.camposFuera = las que NO son de aquí;
  // las casillas especiales pueden ir a una, a otra o quedar bloqueadas).
  // Las casillas especiales van una a una (t.camposFuera trae su nombre,
  // p.ej. 'peso' o 'sobrestock60'); en las dobles salidas guardadas antes
  // de poder repartirlas sigue llegando 'extras' (todas en la de origen).
  // t.camposNoAplica: casillas que esta agrupación solo tiene hoy porque
  // las trae una doble salida (para esta tienda no se pueden rellenar).
  const esDoble = !!t.dobleSalida;
  const fuera = esDoble ? (t.camposFuera || []) : [];
  const esFuera = function (campo) { return fuera.indexOf(campo) !== -1; };
  const noAplica = t.camposNoAplica || [];
  const extraDoble = esDoble ? (t.camposExtra || null) : null;
  // HTML de la casilla especial si NO se rellena aquí; null si se rellena.
  const celdaExtraFuera = function (campo) {
    if (esFuera('extras') || esFuera(campo)) {
      if (extraDoble && extraDoble[CLAVE_EXTRA_DOBLE_[campo]] === 'bloqueado') return celdaBloqueadaDobleHtml_(campo);
      return celdaOtraAgrupacionHtml_(campo, otra);
    }
    if (noAplica.indexOf(campo) !== -1) return celdaNoAplicaHtml_(campo);
    return null;
  };
  const otra = t.dobleOtraAgrupacion || '';
  const claseDoble = (esDoble && !t.entraPorExcepcion) ? ' fila-doble-salida' : '';
  // Etiqueta corta "⇄ DOBLE" al lado del nombre (para no estrechar la fila);
  // el detalle (con qué agrupación y qué casillas) sale al pasar el ratón.
  const avisoDobleHtml = esDoble
    ? '<span class="aviso-doble-salida" title="' + escapeAttr(
        (t.entraPorExcepcion ? 'Doble salida con ' : 'También sale por ') +
        parsearNombreAgrupacion(otra).titulo +
        ' · aquí: ' + (camposPropiosDobleTexto_(fuera, t.camposCompartidos) || 'solo PDTE')
      ) + '">&#8644; DOBLE</span>'
    : '';
  // Tienda puntual: no es de ninguna agrupación ese día, solo sale hoy por
  // aquí. Etiqueta "PUNTUAL" al lado del nombre.
  const avisoPuntualHtml = t.tiendaPuntual
    ? '<span class="aviso-tienda-puntual" title="Tienda puntual: solo sale este día por aquí (se quita desde Bloqueos y cambios)">PUNTUAL</span>'
    : '';
  const tituloEntrada = t.tiendaPuntual
    ? ' title="Tienda puntual: solo sale este día por aquí, no está en la plantilla."'
    : t.entraPorExcepcion
    ? (esDoble
        ? ' title="Doble salida: hoy esta tienda sale por aquí y por ' + escapeAttr(otra) + '. Aquí solo se rellenan sus columnas."'
        : ' title="Sale por aquí hoy por un cambio puntual (excepción), no es de esta agrupación habitualmente."')
    : (esDoble ? ' title="Doble salida: hoy esta tienda también sale por ' + escapeAttr(otra) + '. Las columnas en gris las rellena esa agrupación."' : '');
  const celdaNave = function (campo) {
    if (esFuera(campo)) return celdaOtraAgrupacionHtml_(campo, otra);
    return celdaConteoHtml(campo, t[campo], !!(t.forzados && t.forzados[campo] !== undefined));
  };
  const celdaExtra = function (campo, valor, step) {
    const f = celdaExtraFuera(campo);
    if (f) return f;
    return '<input class="celda" data-campo="' + campo + '" type="number"' + (step ? ' step="' + step + '"' : '') + ' value="' + (valor == null ? '' : valor) + '">';
  };
  return '<tr class="' + (claseGrupo.trim() + claseExcepcionEntrada + claseDoble).trim() + '" data-row="' + t.row + '" data-limite="' + escapeAttr(textoLimite_(t.limite)) + '" data-nombre="' + escapeAttr(t.nombre) + '"' + (t.repetidaDe ? ' data-repetida-de="' + escapeAttr(t.repetidaDe) + '"' : '') + atrGrupo + tituloEntrada + '>' +
    '<td class="nombre">' + escapeHtml(nombreLimpio) + badgeHtml + avisoPuntualHtml + notaHtml + avisoDobleHtml + etiquetaVinculadaHtml_(t.vinculada) + '</td>' +
    celdaLimiteHtml_(t) +
    (tieneViernes ? (celdaExtraFuera('viernes') && !t.excluidaViernes ? '<td>' + celdaExtraFuera('viernes') + '</td>' : celdaViernesHtml_(t)) : '') +
    (tieneDomingo ? (celdaExtraFuera('casillaDomingo') && !t.excluidaDomingo ? '<td>' + celdaExtraFuera('casillaDomingo') + '</td>' : celdaDomingoHtml_(t)) : '') +
    '<td>' + celdaNave('c60') + '</td>' +
    '<td>' + celdaNave('pta') + '</td>' +
    '<td>' + celdaNave('cart') + '</td>' +
    (tienePeso ? '<td>' + celdaExtra('peso', t.peso, '0.01') + '</td>' : '') +
    (tieneCExpress ? '<td>' + celdaExtra('cexpress', t.cexpress, '0.01') + '</td>' : '') +
    // SOBRESTOCK separado por nave (60 / PTA / CART.): cada casilla cuenta
    // como palets de esa nave (suma al TOTAL igual que la casilla de la nave).
    // Bloqueado desde Rutas y tiendas: sale "NO" (se puede forzar con el
    // permiso "Forzar palets", igual que las naves).
    (tieneSobrestock ? CAMPOS_SOBRESTOCK_.map(function (s) {
      const f = celdaExtraFuera(s.campo);
      if (f) return '<td class="td-sobrestock">' + f + '</td>';
      return '<td class="td-sobrestock">' + celdaConteoHtml(s.campo, t[s.campo] == null ? '' : t[s.campo], !!(t.forzados && t.forzados[s.campo] !== undefined)) + '</td>';
    }).join('') : '') +
    // PDTE y TOTAL, a la derecha del todo (TOTAL el último).
    '<td>' + celdaExtra('pdte', t.pdte) + '</td>' +
    '<td>' +
      '<input class="celda celda-total" data-campo="total" type="number" value="' + t.total + '" readonly tabindex="-1" style="display:none">' +
      '<input class="celda celda-total-visual" data-campo="totalVisual" type="number" readonly tabindex="-1" title="Incluye el PDTE, el VIERNES y el DOMINGO. El límite del camión, la cabecera y el envío a agencia siguen contando solo 60+PTA+CART.">' +
      '<div class="diff-nota"></div>' +
    '</td>' +
    // La X para bloquear la tienda ya no sale aquí: se hace desde "Bloqueo y cambios".
    '<td></td>' +
    '</tr>';
}

/**
 * Calcula TOTAL = 60 + PTA + CART (+ C.EXPRESS + SOBRESTOCK de las tres
 * naves) automáticamente al escribir, y colorea la fila en ámbar (1-2
 * palets de más) o rojo (3 o más de más). Debajo solo sale "+N sobre el
 * límite".
 */
function attachCalculoYValidacion(tr) {
  const limite = Number(tr.getAttribute('data-limite'));
  const c60Input = tr.querySelector('input[data-campo="c60"]');
  const ptaInput = tr.querySelector('input[data-campo="pta"]');
  const cartInput = tr.querySelector('input[data-campo="cart"]');
  const cexpressInput = tr.querySelector('input[data-campo="cexpress"]');
  const sobrestockInputs = CAMPOS_SOBRESTOCK_.map(function (s) { return tr.querySelector('input[data-campo="' + s.campo + '"]'); }).filter(Boolean);
  const totalInput = tr.querySelector('input[data-campo="total"]');
  const pdteInput = tr.querySelector('input[data-campo="pdte"]');
  const totalVisualInput = tr.querySelector('input[data-campo="totalVisual"]');
  const viernesInput = tr.querySelector('input[data-campo="viernes"]');
  const domingoInput = tr.querySelector('input[data-campo="casillaDomingo"]');
  const nota = tr.querySelector('.diff-nota');

  // VIERNES: igual que el PDTE, se suma solo a lo que VE el usuario en el
  // TOTAL de la tienda y al aviso de límite de esta fila, pero NO al campo
  // "total" real (que es el que suman la cabecera de palets de la
  // agrupación, los grupos de palets y el envío a la agencia).
  function valorViernes() {
    return (viernesInput && viernesInput.value !== '') ? (parseFloat(viernesInput.value) || 0) : 0;
  }
  // DOMINGO: exactamente igual que VIERNES.
  function valorDomingo() {
    return (domingoInput && domingoInput.value !== '') ? (parseFloat(domingoInput.value) || 0) : 0;
  }

  // recalcTotalVisual: solo actualiza lo que VE el usuario en la columna
  // TOTAL (real + PDTE). No toca totalInput (el real), así que no afecta
  // al contador de cabecera de la agrupación ni a lo que se manda a la
  // agencia en previsión/definitivo — esos siguen leyendo solo el campo
  // "total" real, sin PDTE. El aviso de límite de esta fila (validar(),
  // más abajo) sí suma el PDTE.
  // Repetida en la misma agrupación: enseña los números de la principal,
  // pero su "total" real se queda vacío para que no se sumen dos veces.
  const esRepetida = tr.hasAttribute('data-repetida-de');
  function sumaCasillas() {
    return [c60Input, ptaInput, cartInput, cexpressInput].concat(sobrestockInputs)
      .reduce(function (a, i) { return a + (i ? (parseFloat(i.value) || 0) : 0); }, 0);
  }
  function recalcTotalVisual() {
    if (!totalVisualInput) return;
    if (esRepetida) {
      const suma = sumaCasillas() + (pdteInput ? (parseFloat(pdteInput.value) || 0) : 0) + valorViernes() + valorDomingo();
      const hay = [c60Input, ptaInput, cartInput].some(function (i) { return i.value !== '' && !i.classList.contains('celda-no'); });
      totalVisualInput.value = (hay || suma) ? suma : '';
      totalVisualInput.title = 'Tienda repetida: son los mismos palets que en su otra fila. No se vuelven a sumar.';
      return;
    }
    const real = totalInput.value === '' ? 0 : (parseFloat(totalInput.value) || 0);
    const pdte = (pdteInput && pdteInput.value !== '') ? (parseFloat(pdteInput.value) || 0) : 0;
    const vie = valorViernes();
    const dom = valorDomingo();
    if (totalInput.value === '' && pdte === 0 && vie === 0 && dom === 0) {
      totalVisualInput.value = '';
    } else {
      totalVisualInput.value = real + pdte + vie + dom;
    }
  }

  function recalcTotal() {
    if (esRepetida) {
      totalInput.value = '';
    } else if (c60Input.value === '' && ptaInput.value === '' && cartInput.value === '' && (!cexpressInput || cexpressInput.value === '') && sobrestockInputs.every(function (i) { return i.value === '' || i.classList.contains('celda-no'); })) {
      totalInput.value = '';
    } else {
      const m = parseFloat(c60Input.value) || 0;
      const p = parseFloat(ptaInput.value) || 0;
      const c = parseFloat(cartInput.value) || 0;
      const ce = cexpressInput ? (parseFloat(cexpressInput.value) || 0) : 0;
      const so = sobrestockInputs.reduce(function (a, i) { return a + (parseFloat(i.value) || 0); }, 0);
      totalInput.value = m + p + c + ce + so;
    }
    validar();
    recalcTotalVisual();
  }

  function validar() {
    tr.classList.remove('fila-aviso', 'fila-alerta');
    nota.textContent = '';
    nota.className = 'diff-nota';
    if (esRepetida) return; // el límite se mira en la fila principal

    const vie = valorViernes();
    const dom = valorDomingo();
    const totalReal = parseFloat(totalInput.value);
    if ((isNaN(totalReal) && vie === 0 && dom === 0) || !limite) return;
    const total = isNaN(totalReal) ? 0 : totalReal;

    const pdte = (pdteInput && pdteInput.value !== '') ? (parseFloat(pdteInput.value) || 0) : 0;
    const exceso = (total + pdte + vie + dom) - limite;
    if (exceso >= 3) {
      tr.classList.add('fila-alerta');
      nota.textContent = '+' + exceso + ' sobre el límite';
      nota.classList.add('alerta');
    } else if (exceso >= 1) {
      tr.classList.add('fila-aviso');
      nota.textContent = '+' + exceso + ' sobre el límite';
      nota.classList.add('aviso');
    }
  }

  // PESO automático (solo si la ruta tiene la casilla PESO activada y la
  // casilla es de esta agrupación, no de la otra en una doble salida):
  // cada palet pesa según su nave -> 60 (GAITE) 200 kg, PTA 300 kg,
  // CART. (CARTAMA) 250 kg. Se recalcula cada vez que cambian 60/PTA/CART.
  // La casilla sigue siendo editable por si hubiera que corregirla a mano,
  // pero el siguiente cambio en 60/PTA/CART la vuelve a calcular.
  const pesoInput = tr.querySelector('input[data-campo="peso"]');
  const pesoAuto = pesoInput && !pesoInput.classList.contains('celda-otra-agencia');
  function recalcPeso() {
    if (!pesoAuto) return;
    // "NO" sin forzar o casilla vacía cuentan como 0.
    const n = function (input) { return input ? (parseFloat(input.value) || 0) : 0; };
    const vacias = c60Input.value === '' && ptaInput.value === '' && cartInput.value === '' && sobrestockInputs.every(function (i) { return i.value === '' || i.classList.contains('celda-no'); });
    // El sobrestock de cada nave pesa como un palet de esa nave.
    const kg = (n(c60Input) + sobrestockDeNave_(tr, 'c60')) * PESO_PALET_KG.c60 +
      (n(ptaInput) + sobrestockDeNave_(tr, 'pta')) * PESO_PALET_KG.pta +
      (n(cartInput) + sobrestockDeNave_(tr, 'cart')) * PESO_PALET_KG.cart;
    pesoInput.value = (vacias || kg === 0) ? '' : kg;
  }
  if (pesoAuto) {
    pesoInput.title = 'Calculado automáticamente: 60 × 200 kg + PTA × 300 kg + CART. × 250 kg';
    c60Input.addEventListener('input', recalcPeso);
    ptaInput.addEventListener('input', recalcPeso);
    cartInput.addEventListener('input', recalcPeso);
    sobrestockInputs.forEach(function (i) { i.addEventListener('input', recalcPeso); });
    // Al abrir el conteo, si aún no hay peso guardado pero sí palets, se rellena.
    if (pesoInput.value === '') recalcPeso();
  }

  c60Input.addEventListener('input', recalcTotal);
  ptaInput.addEventListener('input', recalcTotal);
  cartInput.addEventListener('input', recalcTotal);
  if (cexpressInput) cexpressInput.addEventListener('input', recalcTotal);
  sobrestockInputs.forEach(function (i) { i.addEventListener('input', recalcTotal); });
  if (pdteInput) pdteInput.addEventListener('input', function () { validar(); recalcTotalVisual(); });
  if (viernesInput) viernesInput.addEventListener('input', function () { validar(); recalcTotalVisual(); });
  if (domingoInput) domingoInput.addEventListener('input', function () { validar(); recalcTotalVisual(); });
  validar();
  recalcTotalVisual();
  tr._recalcTotalVisual = recalcTotalVisual;
}

/**
 * Engancha el botón "+" de las casillas que traen "NO". Al pulsarlo, tras
 * confirmar, deja escribir un número igualmente: la misma casilla pasa a
 * ser un input numérico normal (marcado en ámbar) y se manda al backend
 * como campoForzado, así el "NO" original de la hoja no se borra (ver
 * guardarConteo / escribirCeldaConteo_ en el backend).
 */
function attachForzarNo(tr) {
  tr.querySelectorAll('input.celda-no').forEach(function (input) {
    input.addEventListener('click', function () {
      // Repetida: se fuerza en la fila principal (la que se guarda).
      if (tr.hasAttribute('data-repetida-de')) {
        const principal = tr.parentNode.querySelector('tr[data-row="' + tr.getAttribute('data-repetida-de') + '"] input[data-campo="' + input.getAttribute('data-campo') + '"]');
        if (principal && principal.classList.contains('celda-no')) principal.click();
        return;
      }
      // Forzar palets en una casilla "NO" requiere el permiso
      // "forzar_palets" (los administradores siempre pueden). El servidor
      // (guardar_conteo) también lo comprueba, así que esto es solo para
      // avisar al momento en vez de dejar escribir el número y fallar al guardar.
      if (!tienePermiso('forzar_palets')) {
        mostrarModalSinPermiso('NO ESTÁ PERMITIDO MANDAR PALETS DE ESTA NAVE, HABLE CON SU RESPONSABLE');
        return;
      }
      appConfirm('FORZAR SALIDA DE PALETS', 'Esta casilla trae "NO" configurado.\nSignifica que esta tienda no debería recibir palets de esta nave\n¿Quieres forzar el envio de palets de esta nave?.',
        function () {
          appPrompt('Número de palets a forzar', 'Ej: 2', function (texto) {
            const numero = Number(String(texto).replace(',', '.'));
            if (isNaN(numero)) { mostrarToast('Introduce un número válido', true); return; }
            input.type = 'number';
            input.readOnly = false;
            input.value = numero;
            input.classList.remove('celda-no');
            input.classList.add('celda-forzada');
            input.setAttribute('data-forzado', '1');
            input.title = 'Forzado pese al "NO" original';
            // El evento "input" ya actualiza el TOTAL y el contador de palets
            // de la agrupación (actualizarTotalPalets es interna del panel).
            input.dispatchEvent(new Event('input', { bubbles: true }));
            if (typeof actualizarTotalPalets === 'function') actualizarTotalPalets();
          }, false);
        }
      );
    });
  });
}

/**
 * Tiendas repetidas en la misma agrupación: lo que se escribe en una fila
 * sale en todas. La fila principal es la que se guarda; las demás la copian.
 */
function attachRepetidas(tableWrap) {
  const porPrincipal = {};
  tableWrap.querySelectorAll('table.conteo tbody tr[data-repetida-de]').forEach(function (tr) {
    const k = tr.getAttribute('data-repetida-de');
    (porPrincipal[k] = porPrincipal[k] || []).push(tr);
  });
  const copiable = function (inp) { return inp && !inp.classList.contains('celda-no') && !inp.classList.contains('celda-otra-agencia'); };
  const SEL = 'input.celda[data-campo]:not(.celda-total):not(.celda-total-visual)';
  Object.keys(porPrincipal).forEach(function (k) {
    const principal = tableWrap.querySelector('tr[data-row="' + k + '"]:not([data-repetida-de])');
    if (!principal) return;
    const copias = porPrincipal[k];
    const copiar = function () {
      copias.forEach(function (tr) {
        principal.querySelectorAll(SEL).forEach(function (inp) {
          const c = tr.querySelector('input[data-campo="' + inp.getAttribute('data-campo') + '"]');
          if (copiable(inp) && copiable(c) && c.value !== inp.value) c.value = inp.value;
        });
        if (tr._recalcTotalVisual) tr._recalcTotalVisual();
      });
    };
    principal.querySelectorAll(SEL).forEach(function (inp) { inp.addEventListener('input', copiar); });
    copias.forEach(function (tr) {
      tr.querySelectorAll(SEL).forEach(function (inp) {
        inp.addEventListener('input', function () {
          const p = principal.querySelector('input[data-campo="' + inp.getAttribute('data-campo') + '"]');
          if (!copiable(p) || p.value === inp.value) return;
          p.value = inp.value;
          p.dispatchEvent(new Event('input', { bubbles: true }));
        });
      });
    });
    copiar();
  });
}

/**
 * Algunas anotaciones de carga (ej. "8P MAX. POR RUTA") no son un límite de
 * cada tienda por separado, sino de varias tiendas juntas (mismo camión/
 * ruta). Esas filas comparten "data-nota-grupo" (mismo id = misma celda
 * combinada en el Excel) y "data-nota-limite" (el número sacado del texto,
 * ej. 8). Aquí se agrupan esas filas, se suma su TOTAL en vivo cada vez que
 * cambia cualquiera de ellas, y se pinta el aviso en el chip ÚNICO de la
 * fila-cabecera del grupo (ya no se repite en cada tienda).
 */
function attachValidacionGrupos(tableWrap) {
  const grupos = {};
  tableWrap.querySelectorAll('table.conteo tbody tr[data-nota-grupo]').forEach(function (tr) {
    const id = tr.getAttribute('data-nota-grupo');
    if (!grupos[id]) grupos[id] = [];
    grupos[id].push(tr);
  });

  Object.keys(grupos).forEach(function (id) {
    const filas = grupos[id];
    const limiteStr = filas[0].getAttribute('data-nota-limite');
    const limite = limiteStr ? Number(limiteStr) : null;
    const esTotal = filas[0].getAttribute('data-nota-grupo-tipo') === 'total';
    const headerRow = tableWrap.querySelector('tr[data-nota-grupo-header="' + id + '"]');
    const chip = headerRow ? headerRow.querySelector('.grupo-header-chip') : null;

    function recalcGrupo() {
      let suma = 0;
      filas.forEach(function (tr) {
        const totalInput = tr.querySelector('input[data-campo="total"]');
        const v = totalInput ? parseFloat(totalInput.value) : NaN;
        if (!isNaN(v)) suma += v;
      });

      // Los grupos "total" son solo informativos: nunca se marcan en
      // amarillo/rojo, sea cual sea la suma (no hay límite que comprobar).
      if (!esTotal) {
        filas.forEach(function (tr) {
          tr.classList.remove('fila-grupo-aviso', 'fila-grupo-alerta');
          if (limite) {
            if (suma > limite) tr.classList.add('fila-grupo-alerta');
            else if (suma === limite) tr.classList.add('fila-grupo-aviso');
          }
        });
      }

      if (headerRow) headerRow.classList.remove('fila-grupo-header-aviso', 'fila-grupo-header-alerta');
      if (chip) {
        const base = chip.getAttribute('data-nota-base') || '';
        chip.classList.remove('nota-grupo-aviso', 'nota-grupo-alerta');
        if (esTotal) {
          chip.textContent = suma + ' ' + (suma === 1 ? 'palet' : 'palets');
        } else if (limite) {
          // Palets de otra agrupación que van en este camión (ver
          // pintarFilasOtraAgrupacion_): cuentan para el límite del grupo.
          const otra = headerRow ? (Number(headerRow.getAttribute('data-otra-agr')) || 0) : 0;
          const propios = suma;
          suma += otra;
          chip.textContent = base + ' — ' + (otra ? propios + ' + ' + otra + ' = ' : '') + suma + '/' + limite;
          if (suma > limite) { chip.classList.add('nota-grupo-alerta'); if (headerRow) headerRow.classList.add('fila-grupo-header-alerta'); }
          else if (suma === limite) { chip.classList.add('nota-grupo-aviso'); if (headerRow) headerRow.classList.add('fila-grupo-header-aviso'); }
        } else {
          chip.textContent = base;
        }
      }
    }

    // Para volver a calcular el chip desde fuera (palets de otra agrupación).
    if (headerRow) headerRow._recalcGrupo = recalcGrupo;
    filas.forEach(function (tr) {
      tr.querySelectorAll('input.celda:not(.celda-total):not(.celda-total-visual)').forEach(function (input) {
        input.addEventListener('input', recalcGrupo);
      });
    });
    recalcGrupo();
  });
}

// Casillas que se guardan en el conteo (mismo nombre que espera
// guardar_conteo en el servidor).
const CAMPOS_CONTEO_GUARDABLES_ = ['c60', 'pta', 'cart', 'pdte', 'peso', 'cexpress', 'sobrestock60', 'sobrestockPta', 'sobrestockCart', 'viernes', 'casillaDomingo'];

/** Apunta en cada casilla (data-original) el valor que tiene ahora, que es
 *  el que hay guardado en el servidor. Al guardar solo se mandan como
 *  "cambiadas" las que el usuario haya tocado desde entonces: así una
 *  pantalla sin refrescar no borra lo que hayan metido otros en las
 *  casillas que no ha tocado. */
function marcarOriginalesConteo_(tableWrap) {
  tableWrap.querySelectorAll('table.conteo tbody input.celda[data-campo]').forEach(function (input) {
    if (CAMPOS_CONTEO_GUARDABLES_.indexOf(input.getAttribute('data-campo')) === -1) return;
    input.setAttribute('data-original', input.value);
  });
}

function recogerFilas(tableWrap) {
  const filas = [];
  // Lo que se manda como cambiado, para apuntarlo como "original" cuando el
  // servidor confirme que se ha guardado (ver confirmarOriginalesConteo_).
  const enviados = [];
  tableWrap.querySelectorAll('table.conteo tbody tr').forEach(function (tr) {
    if (tr.classList.contains('fila-cerrada') || tr.classList.contains('fila-grupo-header')) return; // tiendas cerradas y fila-resumen del grupo no se guardan
    // Tienda que hoy sale por otra agrupación (cambio puntual): su fila aquí
    // no tiene casillas y su conteo se guarda desde la agrupación de
    // destino. Si no se salta, al no encontrar las casillas el guardado
    // fallaba y el botón de verificar se quedaba cargando para siempre.
    if (tr.classList.contains('fila-sale-excepcion')) return;
    // Repetida en la misma agrupación: sus números son los de la fila
    // principal, que es la única que se guarda.
    if (tr.hasAttribute('data-repetida-de')) return;
    // "row" es ahora el UUID de tiendas_ruta (antes era el nº de fila de
    // la hoja de Google Sheets), así que NO se convierte con Number().
    const row = tr.getAttribute('data-row');
    // Para 60/PTA/CART: si la casilla se forzó pese a traer "NO", se manda
    // "NO" en el campo normal (para que el backend NO sobrescriba esa
    // celda) y el número escrito va aparte en xxxForzado, tal como espera
    // guardarConteo() en el backend.
    // "borrado" avisa al backend de que la casilla estaba forzada y se ha
    // dejado vacía, para que quite el forzado guardado en palets_forzados
    // (si no, al recargar volvería a aparecer el número). Una casilla que
    // sigue en "NO" sin forzar NO manda esta marca, así una pantalla
    // desactualizada no puede borrar un forzado que puso otra persona.
    const getConEscape = function (campo) {
      const input = tr.querySelector('input[data-campo="' + campo + '"]');
      if (input.getAttribute('data-forzado') === '1') {
        const vacio = input.value === '';
        return { valor: 'NO', forzado: vacio ? '' : input.value, borrado: vacio };
      }
      return { valor: input.value === '' ? '' : input.value, forzado: '', borrado: false };
    };
    const get = function (campo) {
      const input = tr.querySelector('input[data-campo="' + campo + '"]');
      if (!input) return undefined;
      return input.value === '' ? '' : input.value;
    };
    const c60 = getConEscape('c60');
    const pta = getConEscape('pta');
    const cart = getConEscape('cart');
    const fila = {
      row: row,
      c60: c60.valor, c60Forzado: c60.forzado, c60ForzadoBorrado: c60.borrado,
      pta: pta.valor, ptaForzado: pta.forzado, ptaForzadoBorrado: pta.borrado,
      cart: cart.valor, cartForzado: cart.forzado, cartForzadoBorrado: cart.borrado,
      total: get('total'), pdte: get('pdte')
    };
    // El campo "peso" solo existe en las tiendas de rutas que lo tengan
    // activado (ver seccion.tienePeso); si no hay casilla, no se manda nada.
    const peso = get('peso');
    if (peso !== undefined) fila.peso = peso;
    // Igual que "peso", "cexpress" solo existe si la ruta lo tiene activado
    // (ver seccion.tieneCExpress).
    const cexpress = get('cexpress');
    if (cexpress !== undefined) fila.cexpress = cexpress;
    // Igual que "peso" y "cexpress", el SOBRESTOCK (una casilla por nave)
    // solo existe si la ruta lo tiene activado (ver seccion.tieneSobrestock).
    // Con "NO" (bloqueado) se manda "NO" y, si se ha forzado, el número va
    // en xxxForzado, igual que en 60/PTA/CART.
    CAMPOS_SOBRESTOCK_.forEach(function (s) {
      const inp = tr.querySelector('input[data-campo="' + s.campo + '"]');
      if (!inp) return;
      if (inp.classList.contains('celda-otra-agencia')) { fila[s.campo] = ''; return; }
      const v = getConEscape(s.campo);
      fila[s.campo] = v.valor;
      fila[s.campo + 'Forzado'] = v.forzado;
      fila[s.campo + 'ForzadoBorrado'] = v.borrado;
    });
    // "viernes" solo existe si la agrupación lo tiene activado ese día (ver
    // seccion.tieneViernes) y la tienda no está excluida. Si no hay
    // casilla, no se manda nada y el backend deja el valor como estaba.
    const viernes = get('viernes');
    if (viernes !== undefined) fila.viernes = viernes;
    // "casillaDomingo": igual que "viernes" (solo si la agrupación tiene la
    // casilla DOMINGO activada y la tienda no está excluida).
    const casillaDomingo = get('casillaDomingo');
    if (casillaDomingo !== undefined) fila.casillaDomingo = casillaDomingo;
    // Casillas que este usuario ha cambiado: el servidor solo toca esas.
    // Y, de 60/PTA/CART., lo que había en pantalla antes de cambiarlo: si
    // en el servidor ya no es eso (otra persona lo cambió mientras tanto),
    // el servidor lo devuelve para avisar (ver avisarConflictosConteo_).
    fila.cambiados = [];
    fila.originales = {};
    CAMPOS_CONTEO_GUARDABLES_.forEach(function (campo) {
      const input = tr.querySelector('input[data-campo="' + campo + '"]');
      if (!input) return;
      if (!input.hasAttribute('data-original') || input.value !== input.getAttribute('data-original')) {
        fila.cambiados.push(campo);
        enviados.push({ input: input, valor: input.value });
        if ((campo === 'c60' || campo === 'pta' || campo === 'cart') && input.hasAttribute('data-original') &&
            input.getAttribute('data-forzado') !== '1') {
          fila.originales[campo] = input.getAttribute('data-original');
        }
      }
    });
    filas.push(fila);
  });
  // No viaja al servidor (JSON no incluye propiedades extra de un array).
  filas.enviados = enviados;
  return filas;
}

/** Tras guardar bien: lo que se mandó pasa a ser el valor "original". */
function confirmarOriginalesConteo_(filas) {
  (filas && filas.enviados || []).forEach(function (e) { e.input.setAttribute('data-original', e.valor); });
}
