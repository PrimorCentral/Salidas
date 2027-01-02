/* SALIDAS · js/usuarios.js — Administración: Usuarios y "Mi usuario" */

/* ---------------- ADMINISTRACIÓN: "Usuarios" ----------------
 * CRUD de las cuentas que pueden entrar en la app (tabla "usuarios" en
 * Supabase): usuario/contraseña, nombre completo (el que se muestra en la
 * topbar), rol (admin/operario) y permisos finos (jsonb, solo aplica a
 * Operarios -- ver CATALOGO_PERMISOS). El backend (verificar_permiso en
 * Supabase) es quien realmente aplica estos permisos en cada función RPC;
 * lo que se hace aquí en el cliente además de guardarlos es usarlos para
 * enseñar u ocultar secciones del menú (ver aplicarPermisosUI_).
 * Solo admin ve esta sección (todo el menú "Administración" ya está oculto
 * por CSS para quien no lo sea). El backend (crear_usuario / editar_usuario
 * / eliminar_usuario) protege además que siempre quede al menos un
 * administrador activo, así que no hace falta duplicar esa comprobación
 * aquí en el cliente. */
let ADMIN_USUARIOS_ESTADO = { datos: null, filtroTexto: '', buscado: false, rol: '', activo: '' };

/** Catálogo de permisos finos que se le pueden dar a un Operario. Cada
 *  "clave" tiene que coincidir exactamente con la que usa verificar_permiso
 *  en Supabase (ver crear_verificar_permiso / permiso_*.sql) — si se añade
 *  un permiso nuevo en el backend, hay que añadirlo aquí también para que
 *  se pueda activar/desactivar desde este formulario. Los Administradores
 *  siempre tienen acceso a todo (verificar_permiso los deja pasar sin
 *  mirar esta lista), así que este bloque solo se muestra para Operarios. */
const CATALOGO_PERMISOS = [
  {
    grupo: 'Gestión general',
    items: [
      { clave: 'notas', etiqueta: 'Notas y observaciones', desc: 'Añadir y quitar notas en la cuadrícula de conteos diarios.' },
      { clave: 'forzar_palets', etiqueta: 'Forzar palets (casillas "NO")', desc: 'Poner un número de palets en una casilla que trae "NO" (tienda que no debería recibir palets de esa nave). Sin este permiso, al tocar el "NO" sale el aviso de que no está permitido.' },
      { clave: 'cierres', etiqueta: 'Bloquear y desbloquear conteos', desc: 'Bloquear el conteo de una tienda (con una observación) o desbloquearlo en la cuadrícula de conteos.' },
      { clave: 'ver_cuadrante_completo', etiqueta: 'Ver cuadrante completo', desc: 'Ver los conteos de fechas lejanas (más allá de hoy + 1 día) con todos los datos, igual que un administrador, en vez de la versión reducida (solo tiendas y bloqueos, sin límites, celdas de conteo ni plazos de entrega).' },
    ],
  },
  {
    grupo: 'Envíos a agencias',
    items: [
      { clave: 'enviar_prevision', etiqueta: 'Enviar previsión', desc: 'Enviar por email la previsión de una agrupación a la agencia de transporte (el conteo sigue siendo editable).' },
      { clave: 'enviar_definitivo', etiqueta: 'Enviar definitivo', desc: 'Enviar por email el definitivo de una agrupación a la agencia de transporte (queda bloqueada y archivada).' },
      { clave: 'enviar_informatica', etiqueta: 'Enviar a informática', desc: 'Enviar por email la previsión de carga de una agrupación solo a transporte@primor.eu (el conteo sigue siendo editable).' },
      { clave: 'enviar_facturacion', etiqueta: 'Enviar facturación', desc: 'Enviar por email la facturación de una agrupación a contabilidad (opción «Facturar» del sobre, solo en las rutas que la tienen activada). Hace falta tener la carga ajustada y solo se puede enviar una vez.' },
      { clave: 'ajustar_carga', etiqueta: 'Ajustar carga', desc: 'Ajustar cuántos palets van en el camión por tienda (camioncito de la cabecera) sin enviar nada, volver a verificar la carga cuando cambia el conteo y quitar el candado de la carga (desbloquear el conteo o deshacer el definitivo del día), igual que un administrador. Sin este permiso la carga se puede ver, pero no modificar.' },
    ],
  },
  {
    grupo: 'Diseño (configuración)',
    items: [
      { clave: 'tiendas', etiqueta: 'Configuración de tiendas', desc: 'Editar email y notas de cada tienda, días de entrega y sincronizar tiendas.' },
      { clave: 'plantilla', etiqueta: 'Rutas y tiendas (plantilla)', desc: 'Límites, nombres, bloqueos y notas de carga de la plantilla de rutas y tiendas.' },
      { clave: 'agencias', etiqueta: 'Agencias y emails', desc: 'Editar emails y notas de cada agrupación de rutas, y sincronizar agrupaciones.' },
      { clave: 'config_hora_aviso_tiendas', etiqueta: 'Configuración hora aviso tiendas', desc: 'Configurar, día a día, la hora a partir de la cual se dispara el aviso automático a tiendas (y la hora límite de reintento, si la hay).' },
    ],
  },
  {
    grupo: 'Almacén',
    items: [
      { clave: 'hoja_notas_ver', etiqueta: 'Ver hoja de notas', desc: 'Entrar en Almacén › Hoja de notas (GAITE y PTA), consultarla e imprimirla, sin poder cambiar nada.' },
      { clave: 'hoja_notas', etiqueta: 'Editar hoja de notas', desc: 'Añadir, quitar, mover y editar tiendas y secciones de la hoja de notas, sus festivos y copiar hojas. Incluye poder verla.' },
    ],
  },
  {
    grupo: 'Administración',
    items: [
      { clave: 'usuarios', etiqueta: 'Gestión de usuarios', desc: 'Crear, editar, eliminar y cambiar la contraseña de otros usuarios.' },
      { clave: 'festivos', etiqueta: 'Bloqueos y cambios', desc: 'Bloqueos de conteo, notas y cambios puntuales de agrupación a nivel de día completo (no de una tienda o ruta concreta).' },
      { clave: 'palets_forzados', etiqueta: 'Palets forzados', desc: 'Ver el histórico de palets forzados manualmente.' },
      { clave: 'cola_emails', etiqueta: 'Cola de avisos a tiendas', desc: 'Ver la cola de envíos a tiendas y reintentar los que hayan fallado.' },
      { clave: 'aviso_tiendas', etiqueta: 'Simulación envío tiendas', desc: 'Lanzar la vista previa del barrido del día y el envío manual real de avisos a tiendas.' },
    ],
  },
];

/** Devuelve el HTML de la cuadrícula de permisos, con las casillas ya
 *  marcadas según `permisosActuales` (objeto { clave: true/false, ... }
 *  tal cual viene/va en la columna jsonb "permisos" de la tabla usuarios). */
function renderPermisosCheckboxes_(permisosActuales) {
  const permisos = permisosActuales || {};
  return '<div class="permisos-grupos">' +
    CATALOGO_PERMISOS.map(function (grupo) {
      return '<div class="permiso-grupo">' +
        '<h4>' + escapeHtml(grupo.grupo) + '</h4>' +
        grupo.items.map(function (item) {
          const id = 'permiso-' + item.clave;
          const marcado = permisos[item.clave] ? ' checked' : '';
          return '<div class="permiso-item">' +
            '<input type="checkbox" id="' + id + '" data-permiso-clave="' + escapeAttr(item.clave) + '"' + marcado + '>' +
            '<div class="permiso-item-textos">' +
              '<label class="permiso-item-etiqueta" for="' + id + '">' + escapeHtml(item.etiqueta) + '</label>' +
              '<div class="permiso-item-desc">' + escapeHtml(item.desc) + '</div>' +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>';
    }).join('') +
  '</div>';
}

/** Lee las casillas marcadas del formulario y devuelve el objeto de
 *  permisos { clave: true, ... } listo para mandar a crear_usuario /
 *  editar_usuario (solo se incluyen las que están marcadas). */
function leerPermisosMarcados_(custom) {
  const permisos = {};
  custom.querySelectorAll('[data-permiso-clave]').forEach(function (chk) {
    if (chk.checked) permisos[chk.getAttribute('data-permiso-clave')] = true;
  });
  return permisos;
}

function renderAdminUsuarios() {
  const cont = document.getElementById('admin-contenido');
  if (!cont) return;

  ADMIN_USUARIOS_ESTADO.filtroTexto = '';

  // Mismo estilo que las listas de Gestor Flota (js/listas.js).
  const st = ADMIN_USUARIOS_ESTADO;
  cont.innerHTML =
    '<div class="lst-pagina">' +
      // Como en Gestor Flota: no se busca sola, hasta pulsar «Buscar».
      '<div class="lst-filtros">' +
        '<label>Rol<select id="admin-usuarios-rol"><option value="">Todos</option><option value="admin">Administrador</option><option value="operario">Operario</option></select></label>' +
        '<label>Estado<select id="admin-usuarios-activo"><option value="">Todos</option><option value="1">Activo</option><option value="0">Inactivo</option></select></label>' +
        lstBotonesFiltroHtml('btn-admin-usuarios-buscar', 'btn-admin-usuarios-limpiar') +
      '</div>' +
      '<div class="lst-caja">' +
        lstBarraHtml({
          titulo: 'Usuarios',
          mas: { id: 'btn-admin-usuarios-anadir', title: 'Añadir usuario' },
          botones: [{ id: 'btn-admin-usuarios-refrescar', txt: 'Refrescar', title: 'Volver a consultar la lista ahora mismo' }],
          buscador: { id: 'admin-usuarios-buscar', placeholder: 'Buscar usuario o nombre…' },
          totalId: 'admin-usuarios-total'
        }) +
        '<div class="lst-tabla" id="admin-usuarios-resultado"><div class="loader"><span class="spinner-navy"></span><div>Cargando…</div></div></div>' +
      '</div>' +
    '</div>';

  document.getElementById('admin-usuarios-rol').value = st.rol;
  document.getElementById('admin-usuarios-activo').value = st.activo;
  const buscarUsuarios = function () {
    st.rol = document.getElementById('admin-usuarios-rol').value;
    st.activo = document.getElementById('admin-usuarios-activo').value;
    st.buscado = true;
    cargarUsuariosAdmin_();
  };
  document.getElementById('btn-admin-usuarios-buscar').onclick = buscarUsuarios;
  document.getElementById('btn-admin-usuarios-limpiar').onclick = function () {
    st.rol = ''; st.activo = ''; st.buscado = false; st.filtroTexto = '';
    document.getElementById('admin-usuarios-rol').value = '';
    document.getElementById('admin-usuarios-activo').value = '';
    document.getElementById('admin-usuarios-buscar').value = '';
    pintarTablaUsuarios_();
  };
  document.getElementById('admin-usuarios-buscar').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !st.buscado) buscarUsuarios(); });
  document.getElementById('btn-admin-usuarios-refrescar').onclick = function () { if (st.buscado) cargarUsuariosAdmin_(true); else buscarUsuarios(); };
  document.getElementById('btn-admin-usuarios-anadir').onclick = function () { abrirModalUsuario_(null); };

  let temporizadorBusquedaUsuarios = null;
  document.getElementById('admin-usuarios-buscar').addEventListener('input', function (e) {
    clearTimeout(temporizadorBusquedaUsuarios);
    const valor = e.target.value;
    temporizadorBusquedaUsuarios = setTimeout(function () {
      ADMIN_USUARIOS_ESTADO.filtroTexto = valor.trim().toLowerCase();
      pintarTablaUsuarios_();
    }, 200);
  });

  // Si ya se había buscado en esta sesión, se pone al día; si no, vacía.
  if (st.buscado) cargarUsuariosAdmin_();
  else pintarTablaUsuarios_();
  lstAjustarAltura('admin-usuarios-resultado');
}

function cargarUsuariosAdmin_(esRefrescoManual) {
  if (ESTADO.vista !== 'administracion' || ESTADO_ADMIN.seccionActiva !== 'usuarios') return;
  const resultadoEl = document.getElementById('admin-usuarios-resultado');
  const btnRefrescar = document.getElementById('btn-admin-usuarios-refrescar');
  if (esRefrescoManual && btnRefrescar) { btnRefrescar.classList.add('girando'); btnRefrescar.disabled = true; }
  if (!esRefrescoManual && resultadoEl) resultadoEl.innerHTML = '<div class="loader"><span class="spinner-navy"></span><div>Cargando…</div></div>';

  llamarApi_('getUsuarios', [])
    .then(function (datos) {
      if (ESTADO.vista !== 'administracion' || ESTADO_ADMIN.seccionActiva !== 'usuarios') return;
      if (btnRefrescar) { btnRefrescar.classList.remove('girando'); btnRefrescar.disabled = false; }
      ADMIN_USUARIOS_ESTADO.datos = datos || [];
      pintarTablaUsuarios_();
    })
    .catch(function (err) {
      if (btnRefrescar) { btnRefrescar.classList.remove('girando'); btnRefrescar.disabled = false; }
      mostrarErrorServidor(err);
      if (resultadoEl) resultadoEl.innerHTML = '<div class="emails-config-vacio">No se ha podido cargar la lista de usuarios.</div>';
    });
}

/** El usuario "12942" es el administrador principal y no se puede editar,
 *  cambiar de contraseña ni eliminar salvo que quien esté conectado sea
 *  precisamente ese mismo usuario (SESSION_USUARIO). Además, desde ahora,
 *  ningún Operario (aunque tenga el permiso "usuarios") puede tocar
 *  ninguna cuenta con rol Administrador -- eso incluye asignar o quitar
 *  ese rol, solo lo puede hacer otro Administrador. El backend
 *  (editar_usuario / eliminar_usuario / cambiar_password_usuario) hace
 *  además las mismas comprobaciones por su cuenta, así que esto es solo
 *  para no mostrar botones que el servidor rechazaría igualmente. */
function esUsuarioProtegidoIntocable_(usuario) {
  if (usuario.usuario === '12942' && SESSION_USUARIO !== '12942') return true;
  if (usuario.rol === 'admin' && !esAdmin()) return true;
  return false;
}

function pintarTablaUsuarios_() {
  const cont = document.getElementById('admin-usuarios-resultado');
  if (!cont) return;
  const st = ADMIN_USUARIOS_ESTADO;
  const cab0 = '<thead><tr><th class="lst-m"><span class="sr-only">Menú</span></th><th>Nombre completo</th><th>Usuario</th><th>Rol</th><th>Nave</th><th>Estado</th><th>Creado</th></tr></thead>';
  if (!st.buscado) {
    cont.innerHTML = '<table>' + cab0 + '<tbody>' + lstFilaVaciaHtml(7, 'Elige los filtros y pulsa «Buscar».') + '</tbody></table>';
    const t = document.getElementById('admin-usuarios-total');
    if (t) t.innerHTML = '';
    return;
  }
  const datos = st.datos || [];

  const filtro = st.filtroTexto;
  const items = datos.filter(function (it) {
    if (st.rol && it.rol !== st.rol) return false;
    if (st.activo !== '' && !!it.activo !== (st.activo === '1')) return false;
    if (!filtro) return true;
    const texto = (it.usuario + ' ' + (it.nombreCompleto || '')).toLowerCase();
    return texto.indexOf(filtro) !== -1;
  });

  const totalEl = document.getElementById('admin-usuarios-total');
  const totalAdmin = datos.filter(function (it) { return it.rol === 'admin' && it.activo; }).length;
  if (totalEl) {
    totalEl.innerHTML = lstTotalHtml(items.length, 'usuario', 'usuarios');
    totalEl.title = totalAdmin + (totalAdmin === 1 ? ' administrador activo' : ' administradores activos');
  }

  const cab = '<thead><tr><th class="lst-m"><span class="sr-only">Menú</span></th><th>Nombre completo</th><th>Usuario</th><th>Rol</th><th>Nave</th><th>Estado</th><th>Creado</th></tr></thead>';
  if (!items.length) {
    cont.innerHTML = '<table>' + cab + '<tbody>' +
      lstFilaVaciaHtml(7, datos.length ? 'Ningún usuario coincide con la búsqueda.' : 'No hay usuarios todavía.') + '</tbody></table>';
    return;
  }

  cont.innerHTML =
    '<table class="usuarios-tabla">' + cab +
      '<tbody>' + items.map(function (it) {
        return '<tr>' +
          '<td class="lst-m">' + lstBotonMenuHtml(' data-usuario-id="' + escapeAttr(it.id) + '"') + '</td>' +
          '<td class="lst-nom lst-fuerte" title="' + escapeAttr(it.nombreCompleto || '') + '">' + escapeHtml(it.nombreCompleto || '—') + '</td>' +
          '<td>' + escapeHtml(it.usuario) +
            (it.permisos && it.permisos.usuario_externo ? ' <span class="lst-etq azul" title="Usuario externo: puede entrar desde fuera del centro de trabajo">Externo</span>' : '') +
          '</td>' +
          '<td>' + (it.rol === 'admin' ? '<span class="lst-etq ambar">Administrador</span>' : 'Operario') + '</td>' +
          '<td>' + (it.nave && it.rol !== 'admin' ? escapeHtml(it.nave) : '<span class="lst-gris">—</span>') + '</td>' +
          '<td>' + lstPuntoHtml(it.activo ? 'Activo' : 'Inactivo', it.activo ? 'ok' : '') + '</td>' +
          '<td>' + escapeHtml(it.creadoEn || '') + '</td>' +
        '</tr>';
      }).join('') +
      '</tbody>' +
    '</table>';

  cont.querySelectorAll('[data-usuario-id]').forEach(function (btn) {
    btn.onclick = function () {
      const usuario = ADMIN_USUARIOS_ESTADO.datos.find(function (u) { return u.id === btn.getAttribute('data-usuario-id'); });
      if (!usuario) return;
      if (esUsuarioProtegidoIntocable_(usuario)) {
        lstAbrirMenuFila(btn, [{ txt: 'Este usuario no se puede modificar', icono: 'candado', desactivado: true }]);
        return;
      }
      lstAbrirMenuFila(btn, [
        { txt: 'Editar usuario', icono: 'editar', hacer: function () { abrirModalUsuario_(usuario); } },
        { txt: 'Cambiar contraseña', icono: 'clave', hacer: function () { abrirModalPasswordUsuario_(usuario); } },
        { txt: 'Eliminar usuario', icono: 'borrar', peligro: true, hacer: function () { confirmarEliminarUsuario_(usuario); } }
      ]);
    };
  });
}

/** Modal de "Añadir usuario" (usuarioExistente = null) o "Editar usuario"
 *  (usuarioExistente = fila de ADMIN_USUARIOS_ESTADO.datos). La contraseña
 *  se pide aquí solo al crear; para cambiarla en un usuario ya existente
 *  está el botón aparte (llave), vía abrirModalPasswordUsuario_. */
function abrirModalUsuario_(usuarioExistente) {
  const esNuevo = !usuarioExistente;

  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-box').classList.remove('medio');
  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.add('usuario-form');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = esNuevo ? 'Añadir usuario' : 'Editar usuario';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const rolInicial = usuarioExistente ? usuarioExistente.rol : 'operario';
  const activoInicial = usuarioExistente ? !!usuarioExistente.activo : true;
  const permisosIniciales = (usuarioExistente && usuarioExistente.permisos) || {};
  const naveInicial = (usuarioExistente && usuarioExistente.nave) || '';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-usuario-grid">' +
      '<div class="modal-usuario-col-izq">' +
        '<div class="modal-campo">' +
          '<label for="modal-usuario-nombre">Nombre completo</label>' +
          '<input type="text" id="modal-usuario-nombre" placeholder="Ej: JOSE LUIS FRANCO FERNANDEZ" value="' + escapeAttr(usuarioExistente ? usuarioExistente.nombreCompleto : '') + '">' +
        '</div>' +
        '<div class="modal-campo">' +
          '<label for="modal-usuario-usuario">Usuario (para entrar en la app)</label>' +
          '<input type="text" id="modal-usuario-usuario" placeholder="Ej: 12942" value="' + escapeAttr(usuarioExistente ? usuarioExistente.usuario : '') + '">' +
        '</div>' +
        (esNuevo
          ? '<div class="modal-campo">' +
              '<label for="modal-usuario-password">Contraseña</label>' +
              '<input type="text" id="modal-usuario-password" class="campo-oculto" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other" placeholder="Mínimo 3 caracteres">' +
            '</div>'
          : '') +
        '<div class="modal-campo">' +
          '<label>Rol</label>' +
          '<div class="modal-pills" id="modal-usuario-rol-pills">' +
            (esAdmin()
              ? '<button type="button" class="modal-pill' + (rolInicial === 'admin' ? ' activo' : '') + '" data-rol="admin">Administrador</button>'
              : '') +
            '<button type="button" class="modal-pill' + (rolInicial === 'operario' || !esAdmin() ? ' activo' : '') + '" data-rol="operario">Operario</button>' +
          '</div>' +
          (!esAdmin() ? '<div class="modal-campo-ayuda">Solo un administrador puede asignar el rol de Administrador.</div>' : '') +
        '</div>' +
        '<div class="modal-campo" id="modal-usuario-nave-wrap"' + (rolInicial === 'operario' ? '' : ' style="display:none"') + '>' +
          '<label>Nave</label>' +
          '<div class="modal-pills" id="modal-usuario-nave-pills">' +
            '<button type="button" class="modal-pill' + (!naveInicial ? ' activo' : '') + '" data-nave="">Ninguna</button>' +
            NAVES_CONTEO.map(function (n) {
              return '<button type="button" class="modal-pill' + (naveInicial === n.nave ? ' activo' : '') + '" data-nave="' + n.nave + '">' + n.nave + ' <small>(' + n.etiqueta + ')</small></button>';
            }).join('') +
          '</div>' +
          '<div class="modal-campo-ayuda">Con nave, solo puede rellenar y verificar la columna de su nave; las demás las ve en solo lectura. Con «Ninguna» puede rellenar las tres columnas, pero no verificar.</div>' +
        '</div>' +
        '<div class="modal-campo">' +
          '<div class="modal-campo-check">' +
            '<input type="checkbox" id="modal-usuario-activo"' + (activoInicial ? ' checked' : '') + '>' +
            '<label for="modal-usuario-activo">Activo (puede entrar en la app)</label>' +
          '</div>' +
        '</div>' +

      '</div>' +
      '<div class="modal-usuario-col-der">' +
        '<div class="modal-campo" id="modal-usuario-permisos-wrap"' + (rolInicial === 'operario' ? '' : ' style="display:none"') + '>' +
          '<div class="modal-permisos-cabecera">' +
            '<label>Permisos</label>' +
            '<span class="modal-campo-ayuda modal-campo-ayuda-inline">Marca lo que este operario puede hacer. Lo que no esté marcado no lo verá ni podrá usarlo.</span>' +
          '</div>' +
          renderPermisosCheckboxes_(permisosIniciales) +
        '</div>' +
        '<div class="modal-campo" id="modal-usuario-permisos-admin-nota"' + (rolInicial === 'admin' ? '' : ' style="display:none"') + '>' +
          '<div class="permisos-admin-nota">Un Administrador tiene acceso a todo automáticamente, así que aquí no hay nada que marcar.</div>' +
        '</div>' +
      '</div>' +
    '</div>';

  custom.querySelectorAll('#modal-usuario-rol-pills .modal-pill').forEach(function (pill) {
    pill.onclick = function () {
      custom.querySelectorAll('#modal-usuario-rol-pills .modal-pill').forEach(function (p) { p.classList.remove('activo'); });
      pill.classList.add('activo');
      const esOperario = pill.getAttribute('data-rol') === 'operario';
      document.getElementById('modal-usuario-permisos-wrap').style.display = esOperario ? '' : 'none';
      document.getElementById('modal-usuario-permisos-admin-nota').style.display = esOperario ? 'none' : '';
      document.getElementById('modal-usuario-nave-wrap').style.display = esOperario ? '' : 'none';
    };
  });
  // Hoja de notas: editar incluye ver. Marcar "Editar" marca "Ver"; quitar
  // "Ver" quita también "Editar".
  const chkHnVer = custom.querySelector('[data-permiso-clave="hoja_notas_ver"]');
  const chkHnEditar = custom.querySelector('[data-permiso-clave="hoja_notas"]');
  if (chkHnVer && chkHnEditar) {
    chkHnEditar.addEventListener('change', function () { if (chkHnEditar.checked) chkHnVer.checked = true; });
    chkHnVer.addEventListener('change', function () { if (!chkHnVer.checked) chkHnEditar.checked = false; });
    if (chkHnEditar.checked) chkHnVer.checked = true;
  }
  custom.querySelectorAll('#modal-usuario-nave-pills .modal-pill').forEach(function (pill) {
    pill.onclick = function () {
      custom.querySelectorAll('#modal-usuario-nave-pills .modal-pill').forEach(function (p) { p.classList.remove('activo'); });
      pill.classList.add('activo');
    };
  });

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">' + (esNuevo ? 'Crear usuario' : 'Guardar cambios') + '</button>';
  const firmaUsuario = firmaCampos_(custom);
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    sup: esNuevo ? 'Usuarios' : (usuarioExistente.nombreCompleto || usuarioExistente.usuario),
    listo: function () {
      const usuario = document.getElementById('modal-usuario-usuario').value.trim();
      const rol = custom.querySelector('#modal-usuario-rol-pills .modal-pill.activo');
      if (!usuario) return 'Escribe el usuario';
      if (!rol) return 'Elige un rol';
      if (!esNuevo) return firmaCampos_(custom) !== firmaUsuario || 'No hay cambios que guardar';
      const clave = document.getElementById('modal-usuario-password').value;
      if (clave.length < 3) return 'La contraseña debe tener al menos 3 caracteres';
      if (rol.getAttribute('data-rol') === 'admin' && clave.trim().toLowerCase() === usuario.toLowerCase()) return 'La contraseña no puede ser igual que el usuario';
      return true;
    }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const inputNombre = document.getElementById('modal-usuario-nombre');
    const inputUsuario = document.getElementById('modal-usuario-usuario');
    const nombreCompleto = inputNombre.value.trim();
    const usuario = inputUsuario.value.trim();
    const rolElegido = custom.querySelector('#modal-usuario-rol-pills .modal-pill.activo');
    const rol = rolElegido ? rolElegido.getAttribute('data-rol') : null;
    const activo = document.getElementById('modal-usuario-activo').checked;

    if (!usuario) { inputUsuario.focus(); return; }
    if (!rol) { mostrarToast('Elige un rol', true); return; }

    // Los administradores tienen acceso a todo por su rol, así que no se
    // les guarda ningún permiso fino (el backend los deja pasar igual).
    const permisos = rol === 'operario' ? leerPermisosMarcados_(custom) : {};
    // "Usuario externo" (entrar desde fuera del trabajo) no se toca desde la
    // app: se da solo desde la base de datos y editar_usuario lo conserva.
    // Los administradores no llevan nave: verifican cualquier columna
    // desde el selector de VERIFICAR CONTEO.
    const naveElegida = custom.querySelector('#modal-usuario-nave-pills .modal-pill.activo');
    const nave = rol === 'operario' && naveElegida ? (naveElegida.getAttribute('data-nave') || null) : null;

    if (esNuevo) {
      const inputPassword = document.getElementById('modal-usuario-password');
      const password = inputPassword.value;
      if (!password || password.length < 3) { inputPassword.focus(); return; }
      // Solo los administradores no pueden tener la contraseña igual que el usuario.
      if (rol === 'admin' && String(password).trim().toLowerCase() === String(usuario || '').trim().toLowerCase()) {
        mostrarToast('La contraseña no puede ser igual que el usuario', true); inputPassword.focus(); return;
      }
      const btn = document.getElementById('modal-confirm-btn');
      btn.disabled = true;
      llamarApi_('crearUsuario', [usuario, nombreCompleto, password, rol, permisos])
        .then(function (res) {
          return (res && res.id) ? llamarApi_('asignarNaveUsuario', [res.id, nave]) : null;
        })
        .then(function () {
          cerrarModal();
          mostrarToast('Usuario creado');
          cargarUsuariosAdmin_(true);
        })
        .catch(function (err) { btn.disabled = false; mostrarErrorServidor(err); });
    } else {
      const btn = document.getElementById('modal-confirm-btn');
      btn.disabled = true;
      llamarApi_('editarUsuario', [usuarioExistente.id, usuario, nombreCompleto, rol, activo, permisos])
        .then(function () {
          if ((usuarioExistente.nave || null) === nave) return null;
          return llamarApi_('asignarNaveUsuario', [usuarioExistente.id, nave]);
        })
        .then(function () {
          cerrarModal();
          mostrarToast('Usuario actualizado' + (usuario === SESSION_USUARIO ? ' (vuelve a entrar para ver el nombre nuevo arriba)' : ''));
          cargarUsuariosAdmin_(true);
        })
        .catch(function (err) { btn.disabled = false; mostrarErrorServidor(err); });
    }
  };
  setTimeout(function () { document.getElementById('modal-usuario-nombre').focus(); }, 50);
}

/** Modal pequeño solo para cambiar la contraseña de un usuario existente
 *  (separado del formulario de editar, para no pedir la contraseña cada
 *  vez que se toca el nombre o el rol). */
function abrirModalPasswordUsuario_(usuarioExistente) {
  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-box').classList.add('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Cambiar contraseña';
  document.getElementById('modal-text').style.display = 'block';
  document.getElementById('modal-text').textContent = 'Nueva contraseña para "' + (usuarioExistente.nombreCompleto || usuarioExistente.usuario) + '" (usuario ' + usuarioExistente.usuario + ').';
  document.getElementById('modal-textarea').style.display = 'none';

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-campo">' +
      '<label for="modal-usuario-password-nueva">Contraseña nueva</label>' +
      '<input type="text" id="modal-usuario-password-nueva" class="campo-oculto" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other" placeholder="Mínimo 3 caracteres">' +
    '</div>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cancelar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Cambiar contraseña</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    sup: usuarioExistente.nombreCompleto || usuarioExistente.usuario,
    listo: function () {
      const clave = document.getElementById('modal-usuario-password-nueva').value;
      if (clave.length < 3) return 'La contraseña debe tener al menos 3 caracteres';
      if (usuarioExistente.rol === 'admin' && clave.trim().toLowerCase() === String(usuarioExistente.usuario || '').trim().toLowerCase()) return 'La contraseña no puede ser igual que el usuario';
      return true;
    }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const input = document.getElementById('modal-usuario-password-nueva');
    const password = input.value;
    if (!password || password.length < 3) { input.focus(); return; }
    // Solo los administradores no pueden tener la contraseña igual que el usuario.
    if (usuarioExistente.rol === 'admin' && String(password).trim().toLowerCase() === String(usuarioExistente.usuario || '').trim().toLowerCase()) {
      mostrarToast('La contraseña no puede ser igual que el usuario', true); input.focus(); return;
    }
    const btn = document.getElementById('modal-confirm-btn');
    btn.disabled = true;
    llamarApi_('cambiarPasswordUsuario', [usuarioExistente.id, password])
      .then(function () {
        cerrarModal();
        mostrarToast('Contraseña actualizada');
      })
      .catch(function (err) { btn.disabled = false; mostrarErrorServidor(err); });
  };
  setTimeout(function () { document.getElementById('modal-usuario-password-nueva').focus(); }, 50);
}

/** Modal "Mi usuario": abre el icono de persona en la topbar. Muestra los
 *  datos de la sesión actual (nombre, usuario, rol, permisos) en solo
 *  lectura -- ya vienen en memoria desde el login (SESSION_*), no hace
 *  falta pedirlos otra vez al servidor -- y debajo deja cambiar la propia
 *  contraseña (pidiendo la actual, a diferencia del cambio de contraseña
 *  de OTRO usuario desde Administración, que no la pide). */
function abrirModalMiUsuario_() {
  document.getElementById('modal-box').classList.remove('ancho');
  document.getElementById('modal-box').classList.remove('usuario-form');
  document.getElementById('modal-box').classList.add('medio');
  document.getElementById('modal-box').classList.remove('peligro');
  document.getElementById('modal-title').style.display = '';
  document.getElementById('modal-title').textContent = 'Mi usuario';
  document.getElementById('modal-text').style.display = 'none';
  document.getElementById('modal-textarea').style.display = 'none';

  const esAdministrador = esAdmin();
  const clavesPermisos = Object.keys(SESSION_PERMISOS || {}).filter(function (c) { return SESSION_PERMISOS[c]; });
  const etiquetasPermisos = [];
  CATALOGO_PERMISOS.forEach(function (grupo) {
    grupo.items.forEach(function (item) {
      if (clavesPermisos.indexOf(item.clave) !== -1) etiquetasPermisos.push(item.etiqueta);
    });
  });
  const permisosHtml = esAdministrador
    ? '<div class="modal-pills"><span class="modal-pill activo">Acceso a todo (Administrador)</span></div>'
    : (etiquetasPermisos.length
        ? '<div class="modal-pills">' + etiquetasPermisos.map(function (e) { return '<span class="modal-pill activo">' + escapeHtml(e) + '</span>'; }).join('') + '</div>'
        : '<div class="mi-usuario-permisos-vacio">Sin permisos adicionales asignados.</div>');

  const custom = document.getElementById('modal-custom');
  custom.style.display = 'block';
  custom.innerHTML =
    '<div class="modal-campo">' +
      '<label>Nombre completo</label>' +
      '<input type="text" readonly value="' + escapeAttr(SESSION_NOMBRE || '') + '">' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label>Usuario</label>' +
      '<input type="text" readonly value="' + escapeAttr(SESSION_USUARIO || '') + '">' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label>Rol</label>' +
      '<input type="text" readonly value="' + (esAdministrador ? 'Administrador' : 'Operario') + '">' +
    '</div>' +
    (!esAdministrador
      ? '<div class="modal-campo">' +
          '<label>Nave</label>' +
          '<input type="text" readonly value="' + escapeAttr(SESSION_NAVE ? (SESSION_NAVE + ' (' + (naveDeCampo_(campoNaveSesion_()) || {}).etiqueta + ')') : 'Ninguna') + '">' +
        '</div>'
      : '') +
    '<div class="modal-campo">' +
      '<label>Permisos</label>' +
      permisosHtml +
    '</div>' +
    '<hr class="mi-usuario-separador">' +
    '<div class="modal-campo">' +
      '<label for="mi-usuario-password-actual">Contraseña actual</label>' +
      '<input type="text" id="mi-usuario-password-actual" class="campo-oculto" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other">' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label for="mi-usuario-password-nueva">Contraseña nueva</label>' +
      '<input type="text" id="mi-usuario-password-nueva" class="campo-oculto" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other" placeholder="Mínimo 3 caracteres">' +
    '</div>' +
    '<div class="modal-campo">' +
      '<label for="mi-usuario-password-repetir">Repetir contraseña nueva</label>' +
      '<input type="text" id="mi-usuario-password-repetir" class="campo-oculto" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other">' +
    '</div>';

  const actions = document.getElementById('modal-actions');
  actions.innerHTML =
    '<button class="modal-cancel" id="modal-cancel-btn">Cerrar</button>' +
    '<button class="modal-confirm" id="modal-confirm-btn">Cambiar contraseña</button>';
  document.getElementById('modal-overlay').style.display = 'flex';
  ventanaConCabecera_({
    sup: SESSION_NOMBRE || '',
    listo: function () {
      const nueva = document.getElementById('mi-usuario-password-nueva').value;
      if (!document.getElementById('mi-usuario-password-actual').value) return 'Para cambiar la contraseña, escribe la actual y la nueva';
      if (nueva.length < 3) return 'La contraseña nueva debe tener al menos 3 caracteres';
      if (SESSION_ROL === 'admin' && nueva.trim().toLowerCase() === String(SESSION_USUARIO || '').trim().toLowerCase()) return 'La contraseña no puede ser igual que el usuario';
      return document.getElementById('mi-usuario-password-repetir').value === nueva || 'Las dos contraseñas nuevas no coinciden';
    }
  });
  document.getElementById('modal-cancel-btn').onclick = cerrarModal;
  document.getElementById('modal-confirm-btn').onclick = function () {
    const inputActual = document.getElementById('mi-usuario-password-actual');
    const inputNueva = document.getElementById('mi-usuario-password-nueva');
    const inputRepetir = document.getElementById('mi-usuario-password-repetir');

    if (!inputActual.value) { mostrarToast('Escribe tu contraseña actual', true); inputActual.focus(); return; }
    if (!inputNueva.value || inputNueva.value.length < 3) { mostrarToast('La contraseña nueva debe tener al menos 3 caracteres', true); inputNueva.focus(); return; }
    // Solo los administradores no pueden tener la contraseña igual que el usuario.
    if (SESSION_ROL === 'admin' && inputNueva.value.trim().toLowerCase() === String(SESSION_USUARIO || '').trim().toLowerCase()) {
      mostrarToast('La contraseña no puede ser igual que el usuario', true); inputNueva.focus(); return;
    }
    if (inputRepetir.value !== inputNueva.value) { mostrarToast('Las dos contraseñas nuevas no coinciden', true); inputRepetir.focus(); return; }

    const btn = document.getElementById('modal-confirm-btn');
    btn.disabled = true;
    llamarApi_('cambiarMiPassword', [inputActual.value, inputNueva.value])
      .then(function () {
        cerrarModal();
        mostrarToast('Contraseña actualizada');
      })
      .catch(function (err) { btn.disabled = false; mostrarErrorServidor(err); });
  };
}

function confirmarEliminarUsuario_(usuarioExistente) {
  appConfirm(
    'Eliminar usuario',
    '¿Seguro que quieres eliminar a "' + (usuarioExistente.nombreCompleto || usuarioExistente.usuario) + '" (usuario ' + usuarioExistente.usuario + ')? No podrá volver a entrar en la app.',
    function () {
      llamarApi_('eliminarUsuario', [usuarioExistente.id])
        .then(function () {
          mostrarToast('Usuario eliminado');
          cargarUsuariosAdmin_(true);
        })
        .catch(mostrarErrorServidor);
    },
    true
  );
}
