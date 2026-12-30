/* SALIDAS · js/acciones-supabase.js — SUPABASE_ACCIONES_: cada acción de la app -> función RPC de Supabase */

// Acciones ya migradas a Supabase: cada entrada es una función
// (args) => resultado (o Promise<resultado>) con la MISMA forma que
// devolvía Apps Script para esa acción, para no tener que tocar el resto
// del archivo. Se va rellenando bloque a bloque -- ver cada sección
// "-- Supabase: <bloque> --" según se va migrando.
const SUPABASE_ACCIONES_ = {
  // -- Supabase: getConteoDia --
  getConteoDia: function (args) {
    const fecha = args[0];
    // Además del conteo, se piden las verificaciones de ese día (quién ha
    // verificado 60/PTA/CART. en cada agrupación) y se cuelgan de cada
    // sección como seccion.verificaciones = { c60: {nombre, hora}, ... }.
    // Así entran en la "firma" del panel y el autorefresco en vivo pinta
    // también las verificaciones que hagan otros ordenadores. Si esa
    // segunda llamada fallara, el conteo se muestra igual (sin
    // verificaciones) para no bloquear el trabajo.
    // También los "cambios después de verificar" que siguen abiertos
    // (seccion.cambiosVerif = { c60: {verificadoPor, modificadoPor, hora,
    // cambios: [...]}, ... }), para la pastilla naranja del panel.
    //
    // Todo va en UNA sola petición (get_conteo_dia_completo) en vez de tres,
    // para reducir peticiones y Log Ingestion de Supabase: esta acción la
    // lanza el autorefresco de los conteos cada pocos segundos. Si esa
    // función no existiera en la base de datos (PGRST202), se vuelve a las
    // tres llamadas de siempre para no romper nada.
    //
    // Y la carga del camión de cada agrupación (seccion.carga = { origen:
    // 'ajuste'|'prevision'|'definitivo', hora, por, lista } o null si no
    // hay ninguna). Si el servidor todavía no la manda (versión antigua de
    // get_conteo_dia_completo), seccion.carga se queda sin definir y el
    // camioncito funciona como antes (ver htmlBotonListaCarga_).
    // Y las matrículas puestas sin ajustar la carga (seccion.matriculas =
    // [{matricula, remolque, ...}] o null), si el servidor ya las manda.
    // Y quién está ajustando AHORA la carga de cada agrupación
    // (seccion.ajusteEnCurso = { por, desde, mio } o null): mientras otra
    // persona la ajusta, el conteo de esa agrupación está bloqueado.
    // Y la facturación de cada agrupación con FACTURAR activo
    // (seccion.facturacion = { ajustada, lista, emails, enviada } o null).
    function unir_(data, verifs, cambios, cargas, matriculas, ajustes, facturacion) {
      verifs = verifs || {};
      cambios = cambios || {};
      if (data && data.secciones) {
        data.secciones.forEach(function (s) {
          s.verificaciones = verifs[s.nombre] || {};
          s.cambiosVerif = cambios[s.nombre] || {};
          if (cargas) s.carga = cargas[s.nombre] || null;
          if (matriculas) s.matriculas = matriculas[s.nombre] || null;
          if (ajustes) s.ajusteEnCurso = ajustes[s.nombre] || null;
          if (facturacion) s.facturacion = facturacion[s.nombre] || null;
        });
      }
      return data;
    }
    const pedir_ = function () { return llamarRpcSupabase_('get_conteo_dia_completo', { p_fecha: fecha }); };
    return pedir_()
      .then(function (res) {
        // Tienda repetida en otra agrupación cuando ya había números puestos:
        // se copian a las casillas vacías y se vuelve a pedir el día.
        const faltan = res && res.conteo && !res.conteo.soloLectura && !res.conteo.bloqueada &&
          Array.isArray(res.vinculadas) && res.vinculadas.some(function (v) { return v.copiar; });
        if (!faltan) return res;
        return llamarRpcSupabase_('vincular_dia', { p_fecha: fecha }).then(pedir_).catch(function () { return res; });
      })
      .then(function (res) {
        const data = unir_(res && res.conteo, res && res.verificaciones, res && res.cambios, res && res.cargas, res && res.matriculas, res && res.ajustes, res && res.facturacion);
        // Palets que una agrupación manda por otra al ajustar la carga
        // ([{origen, destino, tienda, palets, naves, por, hora}]).
        if (data && res && Array.isArray(res.otrasAgrupacion)) data.otrasAgrupacion = res.otrasAgrupacion;
        // Tiendas que salen también por otra agrupación con los mismos
        // palets: t.vinculada = [{agrupacion, cargado, campos}].
        if (data && res && Array.isArray(res.vinculadas)) {
          const porTienda = {};
          res.vinculadas.forEach(function (v) { porTienda[v.agrupacion + '|' + v.fila] = v.con; });
          (data.secciones || []).forEach(function (s) {
            (s.tiendas || []).forEach(function (t) { if (porTienda[s.nombre + '|' + t.row]) t.vinculada = porTienda[s.nombre + '|' + t.row]; });
          });
        }
        if (data) enlazarRepetidasMismaRuta_(data);
        // Hora y lugar de carga cambiados solo para ese día (Bloqueos y cambios).
        if (data && res && res.lugaresDia) {
          (data.secciones || []).forEach(function (s) { if (res.lugaresDia[s.nombre]) s.lugarDia = res.lugaresDia[s.nombre]; });
        }
        // Límites de palets cambiados solo para ese día (Bloqueos y cambios):
        // mandan sobre el límite de siempre de la tienda (null = sin límite).
        if (data && res && Array.isArray(res.limitesDia) && res.limitesDia.length) {
          const porFila = {};
          res.limitesDia.forEach(function (l) { porFila[l.agrupacion + '|' + l.fila] = l; });
          (data.secciones || []).forEach(function (s) {
            (s.tiendas || []).forEach(function (t) {
              const l = porFila[s.nombre + '|' + t.row];
              if (!l) return;
              t.limiteDia = { limite: l.limite, siempre: t.limite, por: l.por || '' };
              t.limite = l.limite;
            });
          });
        }
        return data;
      })
      .catch(function (err) {
        if (!err || err.code !== 'PGRST202') throw err;
        return Promise.all([
          llamarRpcSupabase_('get_conteo_dia', { p_fecha: fecha }),
          llamarRpcSupabase_('get_verificaciones_dia', { p_fecha: fecha }).catch(function () { return {}; }),
          llamarRpcSupabase_('get_cambios_tras_verificar_dia', { p_fecha: fecha }).catch(function () { return {}; })
        ]).then(function (r) { return unir_(r[0], r[1], r[2]); });
      });
  },
  // -- Ajuste de carga en curso: mientras está abierta la ventana de
  // "Ajustar carga", nadie más puede meter palets en esa agrupación. --
  empezarAjusteCarga: function (args) {
    return llamarRpcSupabase_('empezar_ajuste_carga', { p_dia: args[0], p_nombre_agrupacion: args[1], p_fecha: args[2] });
  },
  // -- Palets que salen por otra agrupación (desde «Ajustar carga») --
  // lista = [{ tienda, destino, naves: {c60, pta, cart} }] ([] = ninguno).
  // Devuelve la lista del día entera, como get_palets_otra_agrupacion.
  guardarPaletsOtraAgrupacion: function (args) {
    return llamarRpcSupabase_('guardar_palets_otra_agrupacion', { p_dia: args[0], p_nombre_ruta: args[1], p_fecha: args[2], p_lista: args[3] || [] });
  },
  terminarAjusteCarga: function (args) {
    return llamarRpcSupabase_('terminar_ajuste_carga', { p_dia: args[0], p_nombre_agrupacion: args[1], p_fecha: args[2] });
  },
  // -- Supabase: Verificar conteo por nave (60 / PTA / CART.) --
  verificarConteo: function (args) {
    const dia = args[0], nombreAgrupacion = args[1], fecha = args[2], campo = args[3];
    return llamarRpcSupabase_('verificar_conteo', { p_dia: dia, p_nombre_agrupacion: nombreAgrupacion, p_fecha: fecha, p_campo: campo });
  },
  // Avisos "conteo cambiado después de verificar" (campana de los
  // administradores, ver js/avisos-verificacion.js).
  getAvisosVerificacion: function () {
    return llamarRpcSupabase_('get_avisos_verificacion', {});
  },
  borrarAvisoVerificacion: function (args) {
    return llamarRpcSupabase_('borrar_aviso_verificacion', { p_id: args[0] });
  },
  marcarAvisosVerificacionVistos: function (args) {
    return llamarRpcSupabase_('marcar_avisos_verificacion_vistos', { p_ids: args[0] || null });
  },
  anularVerificacionConteo: function (args) {
    const dia = args[0], nombreAgrupacion = args[1], fecha = args[2], campo = args[3];
    return llamarRpcSupabase_('anular_verificacion_conteo', { p_dia: dia, p_nombre_agrupacion: nombreAgrupacion, p_fecha: fecha, p_campo: campo });
  },
  // -- Facturación (email aparte a contabilidad, opción «Facturar» del sobre) --
  // fechas: ['2026-11-24', ...]  lineas: { 'NOMBRE TIENDA': [palets por fecha] }
  // Facturación de todas las agrupaciones de un día ({ 'AGRUPACIÓN': { ajustada,
  // lista, emails, enviada } }): lo mismo que trae getConteoDia, pero solo
  // esto, para refrescar «Facturar» al ajustar o desbloquear la carga.
  getFacturacionDia: function (args) {
    return llamarRpcSupabase_('get_facturacion_dia', { p_fecha: args[0] });
  },
  enviarFacturacion: function (args) {
    return llamarRpcSupabase_('enviar_facturacion', { p_dia: args[0], p_nombre_ruta: args[1], p_fecha: args[2], p_fechas: args[3], p_lineas: args[4] });
  },
  activarFacturarRuta: function (args) {
    return llamarRpcSupabase_('activar_facturar_ruta', { p_dia: args[0], p_nombre_ruta: args[1] });
  },
  desactivarFacturarRuta: function (args) {
    return llamarRpcSupabase_('desactivar_facturar_ruta', { p_dia: args[0], p_nombre_ruta: args[1] });
  },
  getRutasFacturar: function (args) {
    return llamarRpcSupabase_('get_rutas_facturar', { p_dia: args[0] });
  },
  getEmailsFacturacion: function () {
    return llamarRpcSupabase_('get_emails_facturacion', {});
  },
  guardarEmailsFacturacion: function (args) {
    return llamarRpcSupabase_('guardar_emails_facturacion', { p_agrupacion: args[0], p_emails: args[1] });
  },
  // -- Supabase: enviarPrevisionAgencia / enviarDefinitivoAgencia --
  enviarPrevisionAgencia: function (args) {
    const dia = args[0], nombreAgrupacion = args[1], fecha = args[2], ajustes = args[3];
    const params = { p_dia: dia, p_nombre_ruta: nombreAgrupacion, p_fecha: fecha };
    // Palets confirmados en el modal de límite ({ 'NOMBRE TIENDA': n }):
    // solo se manda si hay alguno, así la llamada es igual que antes cuando
    // ninguna tienda va pasada.
    if (ajustes && Object.keys(ajustes).length) params.p_ajustes = ajustes;
    return llamarRpcSupabase_('enviar_prevision_agencia', params);
  },
  enviarDefinitivoAgencia: function (args) {
    const dia = args[0], nombreAgrupacion = args[1], fecha = args[2], ajustes = args[3];
    const params = { p_dia: dia, p_nombre_ruta: nombreAgrupacion, p_fecha: fecha };
    // Palets confirmados en el modal de límite ({ 'NOMBRE TIENDA': n }):
    // solo se manda si hay alguno, así la llamada es igual que antes cuando
    // ninguna tienda va pasada.
    if (ajustes && Object.keys(ajustes).length) params.p_ajustes = ajustes;
    return llamarRpcSupabase_('enviar_definitivo_agencia', params);
  },
  // Desbloquear un definitivo (candado de la cabecera, antes la papelera
  // "Deshacer envío"): recupera el conteo del historial y borra el envío
  // definitivo. La función SQL solo lo permite el mismo día.
  deshacerEnvioSeccion: function (args) {
    const dia = args[0], nombreAgrupacion = args[1], fecha = args[2];
    return llamarRpcSupabase_('deshacer_envio_seccion', { p_dia: dia, p_nombre_ruta: nombreAgrupacion, p_fecha: fecha });
  },
  // Candado de la cabecera (solo administradores): desbloquea el conteo
  // bloqueado por la carga ajustada o la previsión enviada. Borra la carga
  // ajustada si la hay y devuelve la carga vigente (con desbloqueada: true).
  // Matrícula/remolque de los camiones con el definitivo ya enviado (no toca palets).
  guardarMatriculasDefinitivo: function (args) {
    return llamarRpcSupabase_('guardar_matriculas_definitivo', {
      p_dia: args[0], p_nombre_ruta: args[1], p_fecha: args[2], p_camiones: args[3]
    });
  },
  // Matrícula/remolque en cualquier momento (sin ajustar la carga ni
  // bloquear el conteo; con el definitivo enviado, como la de arriba).
  // Devuelve { carga, matriculas }.
  guardarMatriculasCarga: function (args) {
    return llamarRpcSupabase_('guardar_matriculas_carga', {
      p_dia: args[0], p_nombre_ruta: args[1], p_fecha: args[2], p_camiones: args[3]
    });
  },
  desbloquearCarga: function (args) {
    const dia = args[0], nombreAgrupacion = args[1], fecha = args[2];
    return llamarRpcSupabase_('desbloquear_carga', { p_dia: dia, p_nombre_ruta: nombreAgrupacion, p_fecha: fecha });
  },
  // Lista de carga (camioncito junto a los palets): la que se guardó con el
  // último envío de esa ruta y fecha (el Definitivo si lo hay; si no, la
  // última Previsión).
  getListaCarga: function (args) {
    const dia = args[0], nombreAgrupacion = args[1], fecha = args[2];
    return llamarRpcSupabase_('get_lista_carga', { p_dia: dia, p_nombre_ruta: nombreAgrupacion, p_fecha: fecha });
  },
  // Carga del camión ajustada a mano sin enviar nada (camioncito de la
  // cabecera). cargas = { 'NOMBRE TIENDA': palets }. Requiere el permiso
  // "ajustar_carga" (el backend lo comprueba). Devuelve la carga vigente.
  // camiones (opcional) = [{ matricula, remolque, tiendas: ['NOMBRE TIENDA', ...] }]
  // ([] = sin camiones). Si viene, se usa guardar_carga_ajustada_v2, que los
  // guarda; el email de previsión/definitivo los saca de ahí agrupando las
  // tiendas por camión. Sin camiones, la llamada de siempre.
  guardarCargaAjustada: function (args) {
    const dia = args[0], nombreAgrupacion = args[1], fecha = args[2], cargas = args[3], camiones = args[4];
    const params = { p_dia: dia, p_nombre_ruta: nombreAgrupacion, p_fecha: fecha, p_cargas: cargas || {} };
    if (Array.isArray(camiones)) {
      params.p_camiones = camiones;
      return llamarRpcSupabase_('guardar_carga_ajustada_v2', params);
    }
    return llamarRpcSupabase_('guardar_carga_ajustada', params);
  },
  // "Enviar a informática": misma previsión, pero solo a transporte@primor.eu.
  enviarInformaticaAgencia: function (args) {
    const dia = args[0], nombreAgrupacion = args[1], fecha = args[2];
    return llamarRpcSupabase_('enviar_informatica_agencia', {
      p_dia: dia,
      p_nombre_ruta: nombreAgrupacion,
      p_fecha: fecha
    });
  },
  // -- Supabase: getMesCalendario --
  getMesCalendario: function (args) {
    const anioMes = args[0];
    return llamarRpcSupabase_('get_mes_calendario', { p_anio_mes: anioMes });
  },
  // -- Supabase: guardarConteo --
  guardarConteo: function (args) {
    const dia = args[0], filas = args[1], fecha = args[2], nombreAgrupacion = args[3], vinculado = args[4];
    const params = {
      p_dia: dia,
      p_filas: filas,
      p_fecha: fecha,
      p_nombre_agrupacion: nombreAgrupacion
    };
    // Con tiendas que salen también por otra agrupación: guarda igual y pone
    // el mismo número en la otra (solo si el servidor ya lo tiene).
    if (vinculado) return llamarRpcSupabase_('guardar_conteo_vinculado', params);
    return llamarRpcSupabase_('guardar_conteo', params);
  },
  // -- Supabase: resumen de la pantalla de Inicio (estado del conteo de
  // hoy y de mañana) --
  resumenInicio: function () {
    // v3: mismos checks que v2 (verde = la nave ha VERIFICADO su
    // columna), pero el estado de la ruta sigue el flujo de la carga:
    // Pendiente / En progreso / Carga sin ajustar / Carga ajustada /
    // Previsión enviada / Definitivo enviado. Las versiones anteriores
    // (get_resumen_inicio y _v2) se dejan intactas en Supabase.
    return llamarRpcSupabase_('get_resumen_inicio_v3', {});
  },
  // Naves que ve cada usuario en Inicio (se guarda en su usuario).
  getNavesInicio: function () {
    return llamarRpcSupabase_('get_naves_inicio', {});
  },
  guardarNavesInicio: function (args) {
    return llamarRpcSupabase_('guardar_naves_inicio', { p_naves: args[0] });
  },
  // -- Supabase: Configuración agencias (Config_Agrupaciones) --
  getAgrupacionesConfig: function () {
    return llamarRpcSupabase_('get_agrupaciones_config', {});
  },
  crearAgrupacionConfig: function (args) {
    return llamarRpcSupabase_('crear_agrupacion_config', { p_nombre: args[0] });
  },
  guardarEmailsAgrupacion: function (args) {
    const agrupacion = args[0], emails = args[1], notas = args[2], emailsPrevision = args[3];
    return llamarRpcSupabase_('guardar_emails_agrupacion', {
      p_agrupacion: agrupacion,
      p_emails: emails,
      p_notas: notas,
      p_emails_prevision: emailsPrevision
    });
  },
  eliminarAgrupacionConfig: function (args) {
    return llamarRpcSupabase_('eliminar_agrupacion_config', { p_agrupacion: args[0] });
  },
  sincronizarAgrupaciones: function () {
    return llamarRpcSupabase_('sincronizar_agrupaciones', {});
  },
  // -- Supabase: Rutas y tiendas (Plantilla) --
  getDiasPlantilla: function () {
    return llamarRpcSupabase_('get_dias_plantilla', {});
  },
  // -- Días especiales: plantilla propia para una fecha concreta --
  getDiasEspeciales: function () {
    return llamarRpcSupabase_('get_dias_especiales', {});
  },
  // args: [fecha, diaBase, anotaciones] — anotaciones: qué hacer con las
  // notas, bloqueos y cambios que ya tenga ese día ('pasar' al conteo
  // especial o 'borrar'); sin nada, si las hay, el servidor no lo crea.
  crearDiaEspecial: function (args) {
    const fecha = args[0], diaBase = args[1];
    return llamarRpcSupabase_('crear_dia_especial', { p_fecha: fecha, p_dia_base: diaBase, p_anotaciones: args[2] || null });
  },
  // Qué anotaciones tiene ya esa fecha (y cuántas no tendrían sitio en el
  // conteo especial con el día base elegido). args: [fecha, diaBase]
  getAnotacionesDiaEspecial: function (args) {
    return llamarRpcSupabase_('get_anotaciones_dia_especial', { p_fecha: args[0], p_dia_base: args[1] || '' });
  },
  eliminarDiaEspecial: function (args) {
    const nombre = args[0];
    return llamarRpcSupabase_('eliminar_dia_especial', { p_nombre: nombre });
  },
  // Bloqueo de edición por día de Rutas y tiendas. args: [dia, accion]
  // accion: 'estado' | 'tomar' | 'renovar' | 'soltar' | 'forzar' (admin).
  plantillaBloqueo: function (args) {
    return llamarRpcSupabase_('plantilla_bloqueo', { p_dia: args[0] || '', p_accion: args[1] });
  },
  getPlantillaDia: function (args) {
    const dia = args[0];
    return llamarRpcSupabase_('get_plantilla_dia', { p_dia: dia });
  },
  // Cambios puntuales de la fecha de un conteo especial (para marcarlos en
  // Rutas y tiendas). En un día normal devuelve [].
  getCambiosPuntualesDiaEspecial: function (args) {
    return llamarRpcSupabase_('get_cambios_puntuales_dia_especial', { p_dia: args[0] });
  },
  // Posición de la tienda puntual dentro de su agrupación de destino:
  // debajo de una tienda (row), debajo de otra puntual (id), o al principio.
  colocarCambioPuntual: function (args) {
    return llamarRpcSupabase_('colocar_cambio_puntual', {
      p_id: args[0], p_dia: args[1],
      p_debajo_row: args[2] != null ? args[2] : null,
      p_debajo_puntual: args[3] || null
    });
  },
  // Grupo de palets de la tienda puntual en la agrupación de destino (null = sin grupo).
  // Doble salida (Rutas y tiendas, conteo especial): dónde va cada casilla
  // especial. args: [ids de excepciones_tiendas_ruta, { clave: 'destino'|'ambas'|'bloqueado' }]
  setExtrasDobleExcepciones: function (args) {
    return llamarRpcSupabase_('set_extras_doble_excepciones', { p_ids: args[0] || [], p_campos_extra: args[1] || {} });
  },
  asignarGrupoCambioPuntual: function (args) {
    return llamarRpcSupabase_('asignar_grupo_cambio_puntual', { p_id: args[0], p_grupo_id: args[1] || null });
  },
  añadirTiendaPlantilla: function (args) {
    const dia = args[0], nombreSeccion = args[1], nombre = args[2], limite = args[3];
    return llamarRpcSupabase_('anadir_tienda_plantilla', {
      p_dia: dia,
      p_nombre_seccion: nombreSeccion,
      p_nombre: nombre,
      p_limite: limite
    });
  },
  // -- Supabase: añadir a una ruta/día una tienda que YA existe en
  // Configuración tiendas (sustituye a añadirTiendaPlantilla como forma de
  // "añadir tienda" desde Rutas y tiendas -- las tiendas nuevas de verdad
  // se dan de alta solo desde Configuración tiendas, ver crearTiendaConfig).
  // limite es un override opcional solo para esa ruta/día: vacío = usa el
  // límite general de la tienda.
  asignarTiendaExistentePlantilla: function (args) {
    const dia = args[0], nombreSeccion = args[1], clave = args[2], limite = args[3];
    return llamarRpcSupabase_('asignar_tienda_existente_plantilla', {
      p_dia: dia,
      p_nombre_seccion: nombreSeccion,
      p_clave: clave,
      p_limite: limite || null
    });
  },
  // Conteo especial: repetir una tienda en su misma ruta (otra vuelta).
  // args: [dia, row]
  repetirTiendaPlantilla: function (args) {
    return llamarRpcSupabase_('repetir_tienda_plantilla', { p_dia: args[0], p_row: Number(args[1]) });
  },
  diasRutaMismoNombre: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('dias_ruta_mismo_nombre', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  eliminarTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1], modo = args[2];
    return llamarRpcSupabase_('eliminar_tienda_plantilla', { p_dia: dia, p_row: row, p_modo: modo || null });
  },
  eliminarTiendaPlantillaTodosDias: function (args) {
    const dia = args[0], row = args[1];
    return llamarRpcSupabase_('eliminar_tienda_plantilla_todos_dias', { p_dia: dia, p_row: row });
  },
  otrasAparicionesTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1];
    return llamarRpcSupabase_('otras_apariciones_tienda_plantilla', { p_dia: dia, p_row: row });
  },
  // -- Supabase: Rutas y tiendas -- mover una tienda a otra agrupación
  // (ruta) del mismo día sin borrarla y volverla a crear, así que no
  // pierde su email/notas de "Configuración tiendas" (eso vive aparte,
  // en config_tiendas, ligado a la "clave" de la tienda, que no cambia).
  moverTiendaAgrupacionPlantilla: function (args) {
    const dia = args[0], row = args[1], destino = args[2];
    return llamarRpcSupabase_('mover_tienda_agrupacion_plantilla', { p_dia: dia, p_row: row, p_nombre_seccion_destino: destino });
  },
  moverTiendaAgrupacionPlantillaTodosDias: function (args) {
    const dia = args[0], row = args[1], destino = args[2];
    return llamarRpcSupabase_('mover_tienda_agrupacion_plantilla_todos_dias', { p_dia: dia, p_row: row, p_nombre_seccion_destino: destino });
  },
  // Qué pasaría en cada uno de los otros días donde está la tienda al
  // moverla a esa agrupación (ok / igual / falta / duplicada).
  simularMoverTiendaAgrupacionDias: function (args) {
    const dia = args[0], row = args[1], destino = args[2];
    return llamarRpcSupabase_('simular_mover_tienda_agrupacion_dias', { p_dia: dia, p_row: row, p_destino: destino });
  },
  // Mueve la tienda hoy y en los días elegidos; en los de "crear" crea
  // antes la agrupación (igual que en el día actual).
  moverTiendaAgrupacionPlantillaDias: function (args) {
    const dia = args[0], row = args[1], destino = args[2], dias = args[3], crear = args[4];
    return llamarRpcSupabase_('mover_tienda_agrupacion_plantilla_dias', { p_dia: dia, p_row: row, p_destino: destino, p_dias: dias || [], p_crear: crear || [] });
  },
  // -- Supabase: Configuración tiendas + Aviso a tiendas (barrido del día) --
  getConfigAvisoTiendas: function () {
    return llamarRpcSupabase_('get_config_aviso_tiendas', {});
  },
  guardarHoraAvisoTiendas: function (args) {
    const dias = args[0]; // [{dia, horaAutomatica, horaLimite}, ...] los 7 días
    return llamarRpcSupabase_('guardar_hora_aviso_tiendas', { p_dias: dias });
  },
  enviarAvisosTiendas: function (args) {
    const fecha = args[0], simulacion = args[1];
    return llamarRpcSupabase_('enviar_avisos_tiendas', { p_fecha: fecha, p_simulacion: simulacion });
  },
  getAvisosEnviadosTiendas: function (args) {
    const fecha = args[0];
    return llamarRpcSupabase_('get_avisos_enviados_tiendas', { p_fecha: fecha });
  },
  // -- Supabase: Cola de trabajo emails (envío de avisos a tiendas a ritmo controlado) --
  getColaEmailsTiendas: function (args) {
    const fecha = args[0];
    return llamarRpcSupabase_('get_cola_emails_tiendas', { p_fecha: fecha || null });
  },
  reintentarEmailCola: function (args) {
    const id = args[0];
    return llamarRpcSupabase_('reintentar_email_cola', { p_id: id });
  },
  reintentarTodosErroresCola: function (args) {
    const fecha = args[0];
    return llamarRpcSupabase_('reintentar_todos_errores_cola', { p_fecha: fecha || null });
  },
  getTiendasConfig: function () {
    return llamarRpcSupabase_('get_tiendas_config', {});
  },
  guardarEmailTienda: function (args) {
    const tienda = args[0], email = args[1], notas = args[2];
    return llamarRpcSupabase_('guardar_email_tienda', { p_tienda: tienda, p_email: email, p_notas: notas });
  },
  guardarTransitoTienda: function (args) {
    const tienda = args[0], transito = args[1];
    return llamarRpcSupabase_('guardar_transito_tienda', { p_tienda: tienda, p_transito: transito });
  },
  // -- Supabase: límite de palets "general" de la tienda (mismo patrón que
  // guardarTransitoTienda) -- se guarda en config_tiendas.limite_palets y
  // se usa en todos los días donde no haya un override propio de ese día.
  guardarLimiteTienda: function (args) {
    const tienda = args[0], limite = args[1];
    return llamarRpcSupabase_('guardar_limite_tienda', { p_tienda: tienda, p_limite: (limite === '' || limite == null) ? null : Number(limite) });
  },
  // -- Supabase: alta de una tienda nueva SOLO en Configuración tiendas
  // (clave + email/notas/tránsito/límite general), sin asignarla todavía a
  // ninguna ruta/día -- queda "SIN USO" hasta que se añade desde Rutas y
  // tiendas con asignarTiendaExistentePlantilla.
  crearTiendaConfig: function (args) {
    const tienda = args[0], email = args[1], notas = args[2], transito = args[3], limite = args[4];
    return llamarRpcSupabase_('crear_tienda_config', {
      p_tienda: tienda,
      p_email: email || null,
      p_notas: notas || null,
      p_transito: transito || 1,
      p_limite: (limite === '' || limite == null) ? null : Number(limite)
    });
  },
  eliminarTiendaConfig: function (args) {
    return llamarRpcSupabase_('eliminar_tienda_config', { p_tienda: args[0] });
  },
  // -- Supabase: renombrar una tienda desde "Configuración tiendas". Se
  // propaga a todas las filas de tiendas_ruta que compartan la clave
  // (o sea, a todos los días donde aparezca esa tienda) y a su fila en
  // config_tiendas. aparicionesTiendaConfig se usa antes, para avisar en
  // cuántos días aparece la tienda que se va a renombrar.
  aparicionesTiendaConfig: function (args) {
    return llamarRpcSupabase_('apariciones_tienda_config', { p_clave: args[0] });
  },
  renombrarTiendaConfig: function (args) {
    const claveActual = args[0], nombreNuevo = args[1];
    return llamarRpcSupabase_('renombrar_tienda_config', { p_clave_actual: claveActual, p_nombre_nuevo: nombreNuevo });
  },
  sincronizarTiendas: function () {
    return llamarRpcSupabase_('sincronizar_tiendas', {});
  },
  buscarPosiblesDuplicadosTiendas: function () {
    return llamarRpcSupabase_('buscar_posibles_duplicados_tiendas', {});
  },
  // -- Supabase: Rutas y tiendas — qué días de la semana recibe entrega
  // cada tienda. Afecta a la fecha de entrega prevista que se calcula al
  // enviar el aviso por email (ver _sumar_dias_habiles /
  // _enviar_avisos_tiendas_interna): los días desmarcados no cuentan como
  // día de entrega válido para esa tienda.
  activarDiaEntregaTienda: function (args) {
    const tienda = args[0], dia = args[1];
    return llamarRpcSupabase_('activar_dia_entrega_tienda', { p_tienda: tienda, p_dia: dia });
  },
  desactivarDiaEntregaTienda: function (args) {
    const tienda = args[0], dia = args[1];
    return llamarRpcSupabase_('desactivar_dia_entrega_tienda', { p_tienda: tienda, p_dia: dia });
  },
  // -- Supabase: Rutas y tiendas — casillas opcionales (PESO / C.EXPRESS / SOBRESTOCK / PDF ESPECIAL) --
  // Las 3 casillas comparten exactamente el mismo patrón en el backend
  // (activar_x_ruta / desactivar_x_ruta, con p_dia + p_nombre_ruta): solo
  // se pedía migrar C.EXPRESS y PDF ESPECIAL, pero PESO usaba el mismo
  // fallback sin configurar (SUPABASE_ACCIONES_ no la tenía todavía) y ya
  // existe como función SQL, así que se aprovecha para dejarla también
  // enganchada aquí mismo.
  activarPesoRuta: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('activar_peso_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  desactivarPesoRuta: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('desactivar_peso_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  activarCExpressRuta: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('activar_cexpress_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  desactivarCExpressRuta: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('desactivar_cexpress_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  activarSobrestockRuta: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('activar_sobrestock_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  // SOBRESTOCK en todas las rutas de lunes a domingo (botón de Rutas y tiendas).
  getEstadoSobrestockTodas: function () {
    return llamarRpcSupabase_('get_estado_sobrestock_todas', {});
  },
  cambiarSobrestockTodas: function (args) {
    return llamarRpcSupabase_('cambiar_sobrestock_todas', { p_activar: !!args[0] });
  },
  // Ventana «Sobrestocks»: rutas de lunes a domingo y cambiar las elegidas.
  getSobrestockRutas: function () {
    return llamarRpcSupabase_('get_sobrestock_rutas', {});
  },
  setSobrestockRutas: function (args) {
    return llamarRpcSupabase_('set_sobrestock_rutas', { p_activar: args[0] || [], p_desactivar: args[1] || [] });
  },
  desactivarSobrestockRuta: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('desactivar_sobrestock_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  // VIERNES: igual que SOBRESTOCK (por ruta y día), más la opción de
  // excluir tiendas concretas de esa ruta (tiendas_ruta.excluida_viernes).
  activarViernesRuta: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('activar_viernes_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  desactivarViernesRuta: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('desactivar_viernes_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  excluirViernesTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1];
    return llamarRpcSupabase_('excluir_viernes_tienda_plantilla', { p_dia: dia, p_row: row });
  },
  incluirViernesTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1];
    return llamarRpcSupabase_('incluir_viernes_tienda_plantilla', { p_dia: dia, p_row: row });
  },
  // DOMINGO: exactamente igual que VIERNES (rutas.tiene_casilla_domingo y
  // tiendas_ruta.excluida_domingo).
  activarDomingoRuta: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('activar_domingo_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  desactivarDomingoRuta: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('desactivar_domingo_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  excluirDomingoTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1];
    return llamarRpcSupabase_('excluir_domingo_tienda_plantilla', { p_dia: dia, p_row: row });
  },
  incluirDomingoTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1];
    return llamarRpcSupabase_('incluir_domingo_tienda_plantilla', { p_dia: dia, p_row: row });
  },
  activarPdfEspecial: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('activar_pdf_especial', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  desactivarPdfEspecial: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('desactivar_pdf_especial', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  // -- Supabase: Rutas y tiendas — bloqueo 60/PTA/CART por tienda --
  bloquearCampoTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1], campo = args[2];
    return llamarRpcSupabase_('bloquear_campo_tienda_plantilla', { p_dia: dia, p_row: row, p_campo: campo });
  },
  desbloquearCampoTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1], campo = args[2];
    return llamarRpcSupabase_('desbloquear_campo_tienda_plantilla', { p_dia: dia, p_row: row, p_campo: campo });
  },
  moverTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1], direccion = args[2];
    return llamarRpcSupabase_('mover_tienda_plantilla', { p_dia: dia, p_row: row, p_direccion: direccion });
  },
  // Arrastrar una tienda en "Rutas y tiendas": la coloca justo debajo de
  // otra tienda de su misma ruta (rowDebajo = null -> la primera), en el
  // día actual y, si se pide, en otros días de la misma ruta (se empareja
  // por clave de tienda). dias = null -> todos los días donde exista la
  // ruta. simular = true -> no cambia nada, solo dice qué pasaría.
  colocarTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1], rowDebajo = args[2], dias = args[3], simular = args[4];
    return llamarRpcSupabase_('colocar_tienda_plantilla', {
      p_dia: dia,
      p_row: row,
      p_row_debajo: rowDebajo == null ? null : rowDebajo,
      p_dias: dias == null ? null : dias,
      p_simular: !!simular
    });
  },
  // Tras añadir una tienda en uno o varios días: la coloca debajo de la
  // misma vecina y/o la mete en el mismo grupo de palets en todos ellos.
  colocarTiendaNuevaDias: function (args) {
    const o = args[0];
    return llamarRpcSupabase_('colocar_tienda_nueva_dias', {
      p_dia: o.dia,
      p_nombre_ruta: o.nombreRuta,
      p_clave: o.clave,
      p_dias: o.dias || [],
      p_row_debajo: o.rowDebajo == null ? null : o.rowDebajo,
      p_al_principio: !!o.alPrincipio,
      p_row_grupo: o.rowGrupo == null ? null : o.rowGrupo
    });
  },
  moverRutaPlantilla: function (args) {
    const dia = args[0], nombreRuta = args[1], direccion = args[2];
    return llamarRpcSupabase_('mover_ruta_plantilla', { p_dia: dia, p_nombre_ruta: nombreRuta, p_direccion: direccion });
  },
  // Colocar una agrupación de golpe: donde = 'arriba' | 'abajo' | 'debajo'
  // (debajoDe = nombre de la agrupación de ese día).
  colocarRutaPlantilla: function (args) {
    const dia = args[0], nombreRuta = args[1], donde = args[2], debajoDe = args[3];
    return llamarRpcSupabase_('colocar_ruta_plantilla', { p_dia: dia, p_nombre_ruta: nombreRuta, p_donde: donde, p_debajo_de: debajoDe || null });
  },
  // «Reordenar por hora de carga»: todas las rutas del día en ese orden.
  ordenarRutasPlantilla: function (args) {
    return llamarRpcSupabase_('ordenar_rutas_plantilla', { p_dia: args[0], p_nombres: args[1] || [] });
  },
  editarNombreRutaPlantilla: function (args) {
    const dia = args[0], nombreActual = args[1], nombreNuevo = args[2];
    return llamarRpcSupabase_('editar_nombre_ruta_plantilla', { p_dia: dia, p_nombre_actual: nombreActual, p_nombre_nuevo: nombreNuevo });
  },
  añadirNotaCargaPlantilla: function (args) {
    const dia = args[0], nombreRuta = args[1], texto = args[2];
    return llamarRpcSupabase_('anadir_nota_carga_plantilla', { p_dia: dia, p_nombre_ruta: nombreRuta, p_texto: texto });
  },
  eliminarRutaPlantilla: function (args) {
    const dia = args[0], nombreRuta = args[1], conteos = args[2];
    const params = { p_dia: dia, p_nombre_ruta: nombreRuta };
    // 'mover' | 'borrar': qué hacer con los palets ya contados (de hoy en
    // adelante) de esa agrupación. Sin él, el servidor no deja eliminarla
    // si tiene palets contados.
    if (conteos) params.p_conteos = conteos;
    return llamarRpcSupabase_('eliminar_ruta_plantilla', params);
  },
  getConteosEliminarRuta: function (args) {
    return llamarRpcSupabase_('get_conteos_eliminar_ruta', { p_dia: args[0], p_nombre_ruta: args[1] });
  },
  getConteosEnEspera: function (args) {
    return llamarRpcSupabase_('get_conteos_en_espera', { p_dia: args[0] });
  },
  recuperarConteosEnEspera: function (args) {
    return llamarRpcSupabase_('recuperar_conteos_en_espera', { p_ids: args[0] });
  },
  descartarConteosEnEspera: function (args) {
    return llamarRpcSupabase_('descartar_conteos_en_espera', { p_ids: args[0] });
  },
  editarNotaCargaPlantilla: function (args) {
    const dia = args[0], row = args[1], texto = args[2];
    return llamarRpcSupabase_('editar_nota_carga_plantilla', { p_dia: dia, p_row: row, p_texto: texto });
  },
  eliminarNotaCargaPlantilla: function (args) {
    const dia = args[0], row = args[1];
    return llamarRpcSupabase_('eliminar_nota_carga_plantilla', { p_dia: dia, p_row: row });
  },
  // Comentario libre de UNA sola tienda (sin grupo ni límite). Si la
  // tienda ya pertenece a un grupo de palets, el backend rechaza la
  // llamada -- ese caso se edita desde "Grupos de palets" de la ruta.
  editarNotaTiendaPlantilla: function (args) {
    const dia = args[0], fila = args[1], texto = args[2];
    return llamarRpcSupabase_('editar_nota_tienda_plantilla', { p_dia: dia, p_row: fila, p_texto: texto });
  },
  // Grupos de palets a nivel de ruta: reemplaza TODOS los grupos de esa
  // ruta de una vez. p_grupos es un array de { texto, limite, tipo, rows }
  // donde "rows" son las tiendas (mismo "row" que el resto de la app) que
  // forman ese grupo; el backend comprueba que todas pertenecen a la ruta.
  establecerGruposLimiteRuta: function (args) {
    const dia = args[0], nombreRuta = args[1], grupos = args[2];
    return llamarRpcSupabase_('set_grupos_limite_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta, p_grupos: grupos });
  },
  // Grupos de palets de la misma ruta en los OTROS días (para enseñar en
  // el modal qué cambiaría al copiarlos) + clave de cada fila de hoy.
  getGruposRutaDias: function (args) {
    const dia = args[0], nombreRuta = args[1];
    return llamarRpcSupabase_('get_grupos_ruta_dias', { p_dia: dia, p_nombre_ruta: nombreRuta });
  },
  // Copia los grupos de palets YA GUARDADOS de la ruta (día dia) a la
  // misma ruta en los días indicados (sustituye los grupos de esos días).
  copiarGruposRutaDias: function (args) {
    const dia = args[0], nombreRuta = args[1], dias = args[2];
    return llamarRpcSupabase_('copiar_grupos_ruta_dias', { p_dia: dia, p_nombre_ruta: nombreRuta, p_dias: dias });
  },
  // "Quitar en este orden" a nivel de ruta: reemplaza al viejo campo de
  // texto libre por tienda. p_filas es el array de "row" (en el orden en
  // que se deben quitar) de las tiendas elegidas en el modal; el backend
  // comprueba que todas pertenecen a esa misma ruta.
  establecerOrdenRetiradaRuta: function (args) {
    const dia = args[0], nombreRuta = args[1], filas = args[2];
    return llamarRpcSupabase_('set_orden_retirada_ruta', { p_dia: dia, p_nombre_ruta: nombreRuta, p_rows: filas });
  },
  // -- Supabase: Observaciones (notas generales, de agrupación y cierres) --
  guardarObservacion: function (args) {
    const obs = args[0];
    return llamarRpcSupabase_('guardar_observacion', {
      p_fecha: obs.fecha,
      p_dia: obs.dia,
      p_agrupacion: obs.agrupacion,
      p_tienda: obs.tienda,
      p_tipo: obs.tipo,
      // Las observaciones (notas y bloqueos de conteo) se guardan siempre
      // en MAYÚSCULAS, se escriban como se escriban.
      p_texto: String(obs.texto == null ? '' : obs.texto).toUpperCase()
    });
  },
  editarObservacion: function (args) {
    return llamarRpcSupabase_('editar_observacion', {
      p_id: args[0],
      p_texto: String(args[1] == null ? '' : args[1]).toUpperCase()
    });
  },
  // Editar una nota cambiando también dónde sale: del día (agrupación vacía)
  // o de una agrupación concreta. args: [id, texto, agrupacion, dia]
  editarNotaObservacion: function (args) {
    return llamarRpcSupabase_('editar_nota_observacion', {
      p_id: args[0],
      p_texto: String(args[1] == null ? '' : args[1]).toUpperCase(),
      p_agrupacion: args[2] || '',
      p_dia: args[3] || ''
    });
  },
  eliminarObservacion: function (args) {
    return llamarRpcSupabase_('eliminar_observacion', { p_id: args[0] });
  },
  // -- Supabase: Cambios puntuales de agrupación (excepciones por fecha) --
  guardarExcepcionTienda: function (args) {
    const c = args[0];
    return llamarRpcSupabase_('guardar_excepcion_tienda', {
      p_fecha: c.fecha,
      p_dia: c.dia,
      p_agrupacion_origen: c.agrupacionOrigen,
      p_tienda: c.tienda,
      p_agrupacion_destino: c.agrupacionDestino,
      p_transito: (c.transito != null ? c.transito : null),
      // Doble salida: la tienda sale ese día por las dos agrupaciones y la
      // de destino rellena solo las columnas de p_campos_destino.
      p_modo: c.modo === 'doble' ? 'doble' : 'mover',
      p_campos_destino: c.modo === 'doble' ? (c.camposDestino || []) : null,
      // Naves de p_campos_destino que TAMBIÉN rellena la agrupación de
      // origen (casilla en las dos agencias, cada una con su número).
      p_campos_compartidos: c.modo === 'doble' ? (c.camposCompartidos || []) : null,
      // Casillas especiales (PESO, C.EXPRESS, VIERNES, DOMINGO, SOBRESTOCK):
      // { clave: 'destino' | 'ambas' | 'bloqueado' }; lo que no va, se queda en la de
      // siempre. null = como antes (todas en la de siempre).
      p_campos_extra: c.modo === 'doble' ? (c.camposExtra || null) : null
    });
  },
  // Tienda puntual: una o varias tiendas que ese día no salen por ninguna
  // agrupación se añaden solo esa fecha a una agrupación (las que ya salen
  // por otra se guardan como cambio puntual). Todo o nada.
  guardarTiendaPuntual: function (args) {
    const c = args[0];
    return llamarRpcSupabase_('guardar_tienda_puntual', {
      p_fecha: c.fecha,
      p_agrupacion: c.agrupacion,
      p_tiendas: c.tiendas || [],
      p_limite: c.limite || null,
      p_posicion: c.posicion || 'final',
      p_debajo_tienda: c.debajoTienda || null,
      p_grupo_id: c.grupoId || null,
      // Grupo de palets nuevo solo para este día (si se crea desde aquí).
      p_grupo_nuevo_texto: c.grupoNuevoTexto || null,
      p_grupo_nuevo_limite: (c.grupoNuevoLimite != null && c.grupoNuevoLimite !== '') ? Number(c.grupoNuevoLimite) : null
    });
  },
  eliminarExcepcionTienda: function (args) {
    return llamarRpcSupabase_('eliminar_excepcion_tienda', { p_id: args[0] });
  },
  // Agrupación puntual: una agrupación que ese día no sale se añade solo
  // para esa fecha (copiada de la misma agrupación en otro día), con las
  // tiendas que se elijan. args: [fecha]
  getAgrupacionesPuntual: function (args) {
    return llamarRpcSupabase_('get_agrupaciones_puntual', { p_fecha: args[0] });
  },
  // args: [{ fecha, agrupacion, tiendas: [{ tienda, modo: 'mover'|'doble'|null }] }]
  crearAgrupacionPuntual: function (args) {
    const c = args[0];
    return llamarRpcSupabase_('crear_agrupacion_puntual', {
      p_fecha: c.fecha,
      p_agrupacion: c.agrupacion,
      p_tiendas: c.tiendas || [],
      // Posición en el conteo: '__inicio__', nombre de la agrupación de
      // encima, o vacío = al final.
      p_debajo: c.debajo || null,
      // Grupo de palets: vacío = cada tienda con el suyo de siempre;
      // '__ninguno__', el nombre de un grupo, o '__nuevo__' (+ nombre y límite).
      p_grupo: c.grupo || null,
      p_grupo_nuevo_texto: c.grupo === '__nuevo__' ? (c.grupoNuevoTexto || null) : null,
      p_grupo_nuevo_limite: (c.grupo === '__nuevo__' && c.grupoNuevoLimite) ? Number(c.grupoNuevoLimite) : null
    });
  },
  // Otra salida, solo para esa fecha, de una agrupación que ya sale ese día:
  // lugar = 'PTA 18:00' (otra hora u otra nave). Lo demás, como arriba.
  crearOtraSalidaPuntual: function (args) {
    const c = args[0];
    return llamarRpcSupabase_('crear_otra_salida_puntual', {
      p_fecha: c.fecha,
      p_agrupacion: c.agrupacion,
      p_lugar: c.lugar,
      p_tiendas: c.tiendas || [],
      p_debajo: c.debajo || null,
      p_grupo: c.grupo || null,
      p_grupo_nuevo_texto: c.grupo === '__nuevo__' ? (c.grupoNuevoTexto || null) : null,
      p_grupo_nuevo_limite: (c.grupo === '__nuevo__' && c.grupoNuevoLimite) ? Number(c.grupoNuevoLimite) : null
    });
  },
  // Modificar una tienda puntual. args: [{ id, agrupacion, limite, grupo,
  // grupoNuevoTexto, grupoNuevoLimite }] — grupo: '' no tocar, '__ninguno__',
  // '__nuevo__' o el id de un grupo de la agrupación.
  editarTiendaPuntual: function (args) {
    const c = args[0];
    return llamarRpcSupabase_('editar_tienda_puntual', {
      p_id: c.id,
      p_agrupacion: c.agrupacion,
      // null = no tocar el límite; '' = el general de la tienda.
      p_limite: c.limite == null ? null : String(c.limite),
      p_grupo: c.grupo || null,
      p_grupo_nuevo_texto: c.grupo === '__nuevo__' ? (c.grupoNuevoTexto || null) : null,
      p_grupo_nuevo_limite: (c.grupo === '__nuevo__' && c.grupoNuevoLimite) ? Number(c.grupoNuevoLimite) : null
    });
  },
  // Modificar una agrupación puntual (tiendas, grupo, posición).
  editarAgrupacionPuntual: function (args) {
    const c = args[0];
    return llamarRpcSupabase_('editar_agrupacion_puntual', {
      p_fecha: c.fecha,
      p_agrupacion: c.agrupacion,
      p_tiendas: c.tiendas || [],
      p_debajo: c.debajo == null ? null : c.debajo,
      p_grupo: c.grupo || null,
      p_grupo_nuevo_texto: c.grupo === '__nuevo__' ? (c.grupoNuevoTexto || null) : null,
      p_grupo_nuevo_limite: (c.grupo === '__nuevo__' && c.grupoNuevoLimite) ? Number(c.grupoNuevoLimite) : null
    });
  },
  // args: [fecha, agrupacion, debajo]
  moverAgrupacionPuntual: function (args) {
    return llamarRpcSupabase_('mover_agrupacion_puntual', { p_fecha: args[0], p_agrupacion: args[1], p_debajo: args[2] || null });
  },
  // args: [fecha, agrupacion]
  eliminarAgrupacionPuntual: function (args) {
    return llamarRpcSupabase_('eliminar_agrupacion_puntual', { p_fecha: args[0], p_agrupacion: args[1] });
  },
  // Grupos de palets puntuales (Bloqueos y cambios): los grupos de una
  // agrupación cambiados solo para una fecha, sin tocar la plantilla.
  getGruposPuntuales: function (args) {
    return llamarRpcSupabase_('get_grupos_puntuales', { p_fecha: args[0], p_agrupacion: args[1] });
  },
  guardarGruposPuntuales: function (args) {
    return llamarRpcSupabase_('guardar_grupos_puntuales', { p_fecha: args[0], p_agrupacion: args[1], p_grupos: args[2] || [] });
  },
  quitarGruposPuntuales: function (args) {
    return llamarRpcSupabase_('quitar_grupos_puntuales', { p_fecha: args[0], p_agrupacion: args[1] });
  },
  // Hora y lugar de carga de una agrupación solo para una fecha.
  // args: [fecha, agrupacion, 'GAITE 10:00 - 11:00' ('' = como siempre)]
  guardarLugarDia: function (args) {
    return llamarRpcSupabase_('guardar_lugar_dia', { p_fecha: args[0], p_agrupacion: args[1], p_lugar: args[2] || '' });
  },
  // Límite de palets de algunas tiendas cambiado solo para una fecha.
  // args[2] = [{ fila, limite: número o null (sin límite) }] ([] = como siempre)
  getLimitesDia: function (args) {
    return llamarRpcSupabase_('get_limites_dia', { p_fecha: args[0], p_agrupacion: args[1] });
  },
  guardarLimitesDia: function (args) {
    return llamarRpcSupabase_('guardar_limites_dia', { p_fecha: args[0], p_agrupacion: args[1], p_limites: args[2] || [] });
  },
  // -- Supabase: Administración: Registro de actividad (solo admin) --
  getRegistroActividad: function (args) {
    return llamarRpcSupabase_('get_registro_actividad', { p_desde: args[0], p_hasta: args[1] });
  },
  // -- Supabase: Administración: Palets forzados --
  getPaletsForzadosAdmin: function (args) {
    const fechaIni = args[0], fechaFin = args[1];
    return llamarRpcSupabase_('get_palets_forzados_admin', { p_fecha_ini: fechaIni, p_fecha_fin: fechaFin });
  },
  añadirRutaPlantilla: function (args) {
    const dia = args[0], nombreRuta = args[1];
    // args[2]: tiendas que pasan a la nueva salida (conteo especial, otra
    // salida de una agrupación que ya está ese día).
    return llamarRpcSupabase_('anadir_salida_plantilla', { p_dia: dia, p_nombre_ruta: nombreRuta, p_tiendas: args[2] || [] });
  },
  editarTiendaPlantilla: function (args) {
    const dia = args[0], row = args[1], nombre = args[2], limite = args[3];
    return llamarRpcSupabase_('editar_tienda_plantilla', { p_dia: dia, p_row: row, p_nombre: nombre, p_limite: limite });
  },
  // -- Supabase: Administración: Usuarios --
  getUsuarios: function () {
    return llamarRpcSupabase_('get_usuarios', {});
  },
  crearUsuario: function (args) {
    const usuario = args[0], nombreCompleto = args[1], password = args[2], rol = args[3], permisos = args[4];
    return llamarRpcSupabase_('crear_usuario', {
      p_usuario: usuario,
      p_nombre_completo: nombreCompleto,
      p_password: password,
      p_rol: rol,
      p_permisos: permisos || {}
    });
  },
  editarUsuario: function (args) {
    const id = args[0], usuario = args[1], nombreCompleto = args[2], rol = args[3], activo = args[4], permisos = args[5];
    return llamarRpcSupabase_('editar_usuario', {
      p_id: id,
      p_usuario: usuario,
      p_nombre_completo: nombreCompleto,
      p_rol: rol,
      p_activo: activo,
      p_permisos: permisos || {}
    });
  },
  // Nave del usuario (GAITE / PTA / CARTAMA / null). Va en una llamada
  // aparte de crear/editar usuario para no tener que cambiar esas dos
  // funciones del backend.
  asignarNaveUsuario: function (args) {
    const id = args[0], nave = args[1];
    return llamarRpcSupabase_('asignar_nave_usuario', { p_id: id, p_nave: nave || null });
  },
  cambiarPasswordUsuario: function (args) {
    const id = args[0], passwordNuevo = args[1];
    return llamarRpcSupabase_('cambiar_password_usuario', { p_id: id, p_password_nuevo: passwordNuevo });
  },
  cambiarMiPassword: function (args) {
    const passwordActual = args[0], passwordNuevo = args[1];
    return llamarRpcSupabase_('cambiar_mi_password', { p_password_actual: passwordActual, p_password_nuevo: passwordNuevo });
  },
  eliminarUsuario: function (args) {
    return llamarRpcSupabase_('eliminar_usuario', { p_id: args[0] });
  }
};
