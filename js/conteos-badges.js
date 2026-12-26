/* SALIDAS · js/conteos-badges.js — Conteos diarios: badges de estado/tránsito y helpers de nombres */

/** 'lunes, 19 de julio de 2026, 14:32' — usada solo como marca de tiempo de
 *  generación del PDF; no confundir con formatearFechaLarga(), que formatea
 *  la fecha del CONTEO (que puede ser distinta a hoy si se abre un día pasado). */
function Utilities_formatearFechaHora_(d) {
  const dd = pad2(d.getDate());
  const mm = MESES_ES[d.getMonth()];
  const yyyy = d.getFullYear();
  const hh = pad2(d.getHours());
  const min = pad2(d.getMinutes());
  return dd + ' de ' + mm + ' de ' + yyyy + ', ' + hh + ':' + min;
}

function badgeEstado(seccion) {
  if (seccion.estado === 'enviado') {
    const texto = seccion.enviadoPor ? ('Definitivo enviado por: ' + escapeHtml(seccion.enviadoPor)) : 'Definitivo enviado';
    const tooltip = seccion.horaEnvio ? ' title="' + escapeAttr(seccion.horaEnvio) + '"' : '';
    return '<span class="badge badge-enviado"' + tooltip + '><span class="badge-dot"></span>' + texto + '</span>';
  }
  if (seccion.estado === 'progreso') return '<span class="badge badge-progreso"><span class="badge-dot"></span>En progreso</span>';
  return ''; // ya no se muestra el badge "Pendiente" en la cabecera de la agrupación
}

/** Badge independiente para la previsión: a diferencia del estado principal
 *  (que solo refleja el envío DEFINITIVO), esto avisa de que ya se ha
 *  mandado una previsión, sin bloquear nada ni sustituir al badge de
 *  estado — ambos pueden verse a la vez. */
function badgePrevision(seccion) {
  if (!seccion.previsionEnviada) return '';
  const texto = seccion.previsionEnviadaPor ? ('Previsión enviada por: ' + escapeHtml(seccion.previsionEnviadaPor)) : 'Previsión enviada';
  const tooltip = ' title="' + escapeAttr(seccion.previsionEnviada) + '"';
  return '<span class="badge badge-prevision"' + tooltip + '><span class="badge-dot"></span>' + texto + '</span>';
}

/**
 * Fila-cabecera de un grupo de rutas: aparece UNA sola vez, justo encima de
 * la primera tienda del grupo. Dos variantes, según t.notaGrupoTipo:
 *
 *  - Ruta normal (tipo null, ej. "8P MAX. POR RUTA"): a la izquierda los
 *    nombres de las tiendas que comparten esa ruta, a la derecha el chip
 *    con el contador en vivo "texto — x/8" (comportamiento de siempre).
 *  - Total informativo (tipo 'total', ej. "TOTAL LISBOA"): a la izquierda
 *    se muestra la descripción tal cual la escribiste en el Excel (no la
 *    lista de tiendas), y a la derecha el chip con la suma de palets en
 *    vivo de esa agrupación, sin ningún aviso/alerta de límite (es solo
 *    información visual).
 */
/**
 * Junta las tiendas de cada grupo de palets: todas las del mismo grupo se
 * colocan seguidas, en el sitio de la primera de ellas, para que en el
 * conteo salga un solo bloque con una sola cabecera (y su contador) aunque
 * en Rutas y tiendas no estén todas seguidas (p. ej. una tienda puntual
 * colocada más abajo). El resto de tiendas no cambia de orden.
 * Si los grupos se han ordenado a mano (notaGrupoPos), salen en ese orden:
 * se reparten entre los mismos huecos que ya ocupaban los grupos, así que
 * las tiendas sin grupo se quedan donde estaban.
 */
function juntarGruposDePalets(tiendas) {
  const porGrupo = {};
  (tiendas || []).forEach(function (t) {
    if (!t.notaGrupoId) return;
    (porGrupo[t.notaGrupoId] = porGrupo[t.notaGrupoId] || []).push(t);
  });
  const puestos = {};
  const enOrden = []; // grupos según aparece su primera tienda
  (tiendas || []).forEach(function (t) {
    if (!t.notaGrupoId || puestos[t.notaGrupoId]) return;
    puestos[t.notaGrupoId] = true;
    enOrden.push({ id: t.notaGrupoId, posicion: t.notaGrupoPos });
  });
  const ordenados = ordenarGruposPorPosicion_(enOrden);
  const vistos = {};
  let hueco = 0;
  const res = [];
  (tiendas || []).forEach(function (t) {
    if (!t.notaGrupoId) { res.push(t); return; }
    if (vistos[t.notaGrupoId]) return;
    vistos[t.notaGrupoId] = true;
    porGrupo[ordenados[hueco++].id].forEach(function (m) { res.push(m); });
  });
  return res;
}

/** Ordena grupos de palets por la posición elegida a mano con las flechas
 *  de la ventana «Grupos de palets». Los que no tienen posición van detrás,
 *  en el orden en que venían; si ninguno tiene, no cambia nada. */
function ordenarGruposPorPosicion_(grupos) {
  return grupos
    .map(function (g, i) { return { g: g, i: i, p: g.posicion != null ? Number(g.posicion) : Infinity }; })
    .sort(function (a, b) { return a.p === b.p ? a.i - b.i : (a.p < b.p ? -1 : 1); })
    .map(function (x) { return x.g; });
}

/** Flechas de subir / bajar un grupo en la ventana «Grupos de palets»
 *  (la de Rutas y tiendas y la de Bloqueos y cambios). */
function flechasGrupoPaletsHtml_(idx, total) {
  function boton(dir, titulo, trazo, apagado) {
    return '<button type="button" data-grupo-mover="' + dir + '" data-grupo-mover-idx="' + idx + '" title="' + titulo + '" aria-label="' + titulo + '"' + (apagado ? ' disabled' : '') + '>' +
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + trazo + '"/></svg></button>';
  }
  return '<span class="grupos2-flechas">' +
    boton(-1, 'Subir grupo', 'm6 15 6-6 6 6', idx === 0) +
    boton(1, 'Bajar grupo', 'm6 9 6 6 6-6', idx === total - 1) +
  '</span>';
}

/** Conecta las flechas: alMover(desde, hasta) cambia el orden y repinta.
 *  Después se deja a la vista el grupo movido y el foco en su flecha, para
 *  poder subirlo o bajarlo varias veces seguidas. */
function conectarFlechasGrupoPalets_(raiz, alMover) {
  raiz.querySelectorAll('[data-grupo-mover]').forEach(function (btn) {
    // Sin esto, si se estaba escribiendo en un campo, al salir de él se
    // repinta la ventana y se pierde la pulsación de la flecha.
    btn.addEventListener('mousedown', function (ev) { ev.preventDefault(); });
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      const dir = Number(btn.getAttribute('data-grupo-mover'));
      const desde = Number(btn.getAttribute('data-grupo-mover-idx'));
      const hasta = desde + dir;
      alMover(desde, hasta);
      const nuevas = raiz.querySelectorAll('[data-grupo-mover-idx="' + hasta + '"]');
      if (!nuevas.length) return;
      const tarjeta = nuevas[0].closest('.grupos2-card');
      if (tarjeta) tarjeta.scrollIntoView({ block: 'nearest' });
      const misma = Array.prototype.filter.call(nuevas, function (b) { return b.getAttribute('data-grupo-mover') === String(dir); })[0];
      const foco = misma && !misma.disabled ? misma : Array.prototype.filter.call(nuevas, function (b) { return !b.disabled; })[0];
      if (foco) foco.focus({ preventScroll: true });
    });
  });
}

function filaGrupoHeaderHtml(t, nombresGrupo, tienePeso, tieneCExpress, tieneSobrestock, tieneViernes, tieneDomingo) {
  const esTotal = t.notaGrupoTipo === 'total';
  const tiendas = (nombresGrupo || []).map(quitarCodigoTienda).join(' + ');
  const textoIzquierda = esTotal ? t.nota : tiendas;
  const chipInicial = esTotal ? '0 palets' : t.nota;
  return '<tr class="fila-grupo-header' + (esTotal ? ' fila-grupo-header-total' : '') + '" data-nota-grupo-header="' + escapeAttr(t.notaGrupoId) + '" data-nota-grupo-tipo="' + escapeAttr(t.notaGrupoTipo || '') + '">' +
    '<td colspan="' + (8 + (tieneViernes ? 1 : 0) + (tieneDomingo ? 1 : 0) + (tienePeso ? 1 : 0) + (tieneCExpress ? 1 : 0) + (tieneSobrestock ? 3 : 0)) + '">' +
    '<div class="grupo-header">' +
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13"/><path d="M16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>' +
    '<span class="grupo-header-tiendas">' + escapeHtml(textoIzquierda) + '</span>' +
    '<span class="grupo-header-chip' + (esTotal ? ' grupo-header-chip-total' : '') + '" data-nota-base="' + escapeAttr(t.nota) + '">' + escapeHtml(chipInicial) + '</span>' +
    '</div></td></tr>';
}

/** "127- NERVIÓN" -> "NERVIÓN" (quita el código numérico de tienda, solo para el
 *  texto de la fila-cabecera del grupo; el nombre completo se sigue mostrando
 *  tal cual en la fila individual de cada tienda). */
function quitarCodigoTienda(nombre) {
  return String(nombre).replace(/^\s*\d+\s*-\s*/, '').trim();
}

/** Quita un "*"/"^" residual del final del nombre, si lo hubiera (nombres
 *  antiguos de antes de mover el tránsito a config_tiendas.transito_dias).
 *  Es solo cosmético para lo que se pinta en pantalla; el badge de plazo
 *  ya no depende de esto, ver badgeTransitoTienda(). */
function quitarMarcadorNombre(nombre) {
  return String(nombre || '').replace(/\s*[*^]\s*$/, '');
}

/* -- Tienda repetida en la misma agrupación (solo conteos especiales) --
 * La fila repetida se guarda con el nombre de la tienda y la marca
 * " (2ª)", " (3ª)"... al final (ver repetir_tienda_plantilla). Al
 * enseñarla se quita la marca y se pone el icono de repetida. */
const RE_TIENDA_REPETIDA_ = /\s*\((\d+)ª\)\s*$/;

/** Nº de vuelta de una tienda repetida (2, 3...) o 0 si no es repetida. */
function vueltaTiendaRepetida(nombre) {
  const m = String(nombre || '').match(RE_TIENDA_REPETIDA_);
  return m ? Number(m[1]) : 0;
}

/** Nombre sin la marca de repetida. */
function quitarMarcaRepetida(nombre) {
  return String(nombre || '').replace(RE_TIENDA_REPETIDA_, '');
}

/* -- Tiendas repetidas VINCULADAS --
 * Son los mismos palets: el número que se pone en una sale en las demás.
 *  - En la misma agrupación: solo se guarda en la 1ª vez (la "principal") y
 *    las demás la copian en pantalla (t.repetidaDe = fila de la principal).
 *    Su TOTAL no se vuelve a sumar.
 *  - En otra agrupación: las enlaza el servidor (t.vinculada). */

/** Enlaza en los datos del día las repetidas de una misma agrupación. Las
 *  que ya tienen números propios (conteos de antes) se dejan como están. */
function enlazarRepetidasMismaRuta_(data) {
  const CAMPOS = ['c60', 'pta', 'cart', 'sobrestock60', 'sobrestockPta', 'sobrestockCart', 'cexpress', 'peso', 'viernes', 'casillaDomingo', 'pdte'];
  const vacio = function (v) { return v === null || v === undefined || v === '' || String(v).toUpperCase() === 'NO'; };
  (data.secciones || []).forEach(function (s) {
    const tiendas = (s.tiendas || []).filter(function (t) { return !t.cerrada && !t.salePorExcepcion; });
    if (!tiendas.some(function (t) { return vueltaTiendaRepetida(t.nombre); })) return;
    const grupos = {};
    tiendas.forEach(function (t) { const n = quitarMarcaRepetida(t.nombre); (grupos[n] = grupos[n] || []).push(t); });
    Object.keys(grupos).forEach(function (n) {
      const g = grupos[n].sort(function (a, b) { return vueltaTiendaRepetida(a.nombre) - vueltaTiendaRepetida(b.nombre); });
      const principal = g[0];
      g.slice(1).forEach(function (t) {
        if (!CAMPOS.every(function (c) { return vacio(t[c]); })) return;
        t.repetidaDe = principal.row;
        t.total = '';
        CAMPOS.forEach(function (c) { t[c] = principal[c]; });
        t.forzados = principal.forzados;
      });
    });
  });
}

/** Etiqueta al lado del nombre cuando los palets son los mismos que en otra
 *  agrupación: icono de enlace y, si la otra ya se lleva parte, cuántos. */
function etiquetaVinculadaHtml_(vinculada) {
  if (!vinculada || !vinculada.length) return '';
  const cargados = vinculada.reduce(function (s, v) { return s + (Number(v.cargado) || 0); }, 0);
  const titulo = vinculada.map(function (v) {
    const n = parsearNombreAgrupacion(v.agrupacion);
    const nombre = n.titulo + (n.ubicacion ? ' (' + n.ubicacion + ')' : '');
    return v.cargado == null ? 'Mismos palets que en ' + nombre + ': lo que se ponga aquí sale también allí'
      : Number(v.cargado) === 1 ? '1 palet ya va cargado en ' + nombre + ': aquí queda el resto'
      : v.cargado + ' palets ya van cargados en ' + nombre + ': aquí queda el resto';
  }).join('\n');
  return '<span class="aviso-vinculada' + (cargados ? ' con-carga' : '') + '" title="' + escapeAttr(titulo) + '">' +
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>' +
    (cargados ? cargados + (cargados === 1 ? ' YA CARGADO' : ' YA CARGADOS') : '') + '</span>';
}

/** Icono de flechas en círculo (repetida). */
function svgTiendaRepetida_(tam) {
  tam = tam || 12;
  return '<svg width="' + tam + '" height="' + tam + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>';
}

/** Solo el icono, para el conteo diario y la hoja de impresión. */
function iconoTiendaRepetidaHtml(nombre) {
  const n = vueltaTiendaRepetida(nombre);
  if (!n) return '';
  return '<span class="icono-tienda-repetida" title="Tienda repetida: es la ' + n + 'ª vez que sale en esta ruta">' + svgTiendaRepetida_(13) + '</span>';
}

/**
 * Devuelve el badge de plazo de tránsito a partir del campo `transito`
 * (1 a 5, ver config_tiendas.transito_dias) que ya viene en los datos de
 * la tienda desde get_conteo_dia. transito=1 (24h) es el caso normal y no
 * muestra badge, igual que antes cuando el nombre no llevaba marcador.
 * Sustituye al viejo sistema de "*"/"^" al final del nombre de la tienda.
 */
var TRANSITO_BADGES = {
  2: { texto: '48H', clase: 'badge-48h' },
  3: { texto: '72H', clase: 'badge-72h' },
  4: { texto: '96H', clase: 'badge-96h' },
  5: { texto: '120H', clase: 'badge-120h' }
};
function badgeTransitoTienda(transito) {
  const d = Number(transito);
  if (TRANSITO_BADGES[d]) return TRANSITO_BADGES[d];
  // Más de 5 días (p.ej. MADEIRA o AZORES, 144H desde GIDT): mismo estilo que 120H.
  if (d > 5) return { texto: (d * 24) + 'H', clase: 'badge-120h' };
  return null;
}
