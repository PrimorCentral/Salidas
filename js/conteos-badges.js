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
 */
function juntarGruposDePalets(tiendas) {
  const porGrupo = {};
  (tiendas || []).forEach(function (t) {
    if (!t.notaGrupoId) return;
    (porGrupo[t.notaGrupoId] = porGrupo[t.notaGrupoId] || []).push(t);
  });
  const puestos = {};
  const res = [];
  (tiendas || []).forEach(function (t) {
    if (!t.notaGrupoId) { res.push(t); return; }
    if (puestos[t.notaGrupoId]) return;
    puestos[t.notaGrupoId] = true;
    porGrupo[t.notaGrupoId].forEach(function (m) { res.push(m); });
  });
  return res;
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
