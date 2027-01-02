/* SALIDAS · js/changelog.js — Historial de versiones (pestaña "Novedades"
 * de la ventana "Acerca de", js/acerca-de.js). Igual que en GIDT.
 *
 * Con cada versión nueva: añadir una entrada ARRIBA del todo (la más
 * reciente primero) y subir version.json al mismo número.
 * tipo: 'nuevo' | 'mejora' | 'correccion'
 * fecha: 'AAAA-MM-DD'
 * Redacción en impersonal (la lee todo el equipo). */
const CHANGELOG_SALIDAS = [
  {
    version: '2.1.38',
    fecha: '2027-01-02',
    cambios: [
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: se pueden marcar varias tiendas con un check, también de distintas rutas, para eliminarlas o moverlas a otra agrupación de una vez. El check de los títulos marca toda la ruta. Las acciones salen junto a «Editando…» (en el móvil, abajo)' },
      { tipo: 'nuevo',      texto: 'Añadir ruta nueva: la hora de carga puede ser un intervalo, por ejemplo de 10:00 a 11:30' },
      { tipo: 'mejora',     texto: 'Añadir ruta nueva: ventana renovada, con buscador de agrupaciones, las ubicaciones en botones y un resumen de lo que falta o de cómo quedará la ruta. Si falla al guardar, no se pierde lo que se había puesto' },
      { tipo: 'mejora',     texto: 'Ventanas de Rutas y tiendas, Bloqueos y cambios, Hoja de notas, Usuarios, Tiendas, Agencias y matrículas: cabecera azul con los botones de guardar y cerrar arriba. Guardar sale en gris hasta que está todo puesto o hay algún cambio, y al pasar el ratón dice qué falta' },
      { tipo: 'mejora',     texto: 'Bloqueos y cambios: carga más rápida. Cada día sale en cuanto llega, empezando por hoy, sin esperar a toda la semana. Al guardar o borrar algo solo se actualiza ese día' },
      { tipo: 'correccion', texto: 'Bloqueos y cambios: si un día no se podía cargar, ponía «Sin ninguna anotación». Ahora avisa y deja reintentarlo' }
    ]
  },
  {
    version: '2.1.37',
    fecha: '2026-12-30',
    cambios: [
      { tipo: 'nuevo',       texto: 'Añadir observación: con «Agrupación puntual» se puede añadir también otra salida de una agrupación que ya sale ese día, a otra hora o en otra nave de carga. Va aparte, con sus tiendas y sus palets, y no cambia la que ya estaba' },
      { tipo: 'mejora',      texto: 'Bloqueos y cambios: la tarjeta de esa otra salida dice en qué nave y a qué hora carga' }
    ]
  },
  {
    version: '2.1.36',
    fecha: '2026-12-26',
    cambios: [
      { tipo: 'nuevo',       texto: 'Conteos: las tiendas repetidas están vinculadas, porque son los mismos palets. El número que se pone en una sale en las demás, en todas las casillas, y se cuenta una sola vez en el total. Vale para las repetidas en la misma agrupación y para las que salen también por otra (con un icono de enlace)' },
      { tipo: 'nuevo',       texto: 'Ajustar carga: los palets de una tienda repetida se reparten entre sus filas. Al bajar los de una, el resto pasa a la otra' },
      { tipo: 'nuevo',       texto: 'Conteos: al ajustar la carga, o enviar la previsión o el definitivo, lo que se lleva una agrupación se descuenta de las otras en las que sale la misma tienda, con la etiqueta «2 YA CARGADOS». Si se desbloquea o se deshace el envío, los palets vuelven' },
      { tipo: 'mejora',      texto: 'Conteos: mientras se ajusta la carga de una agrupación, sus tiendas vinculadas no se pueden cambiar desde otra agrupación. Sale un aviso con quién la está ajustando' },
      { tipo: 'nuevo',       texto: 'Añadir observación: «Hora y lugar de carga» cambia la hora y la ubicación de una agrupación solo para un día. En el conteo sale en naranja y se ve también en Inicio, el PDF, el Excel y la impresión' },
      { tipo: 'nuevo',       texto: 'Añadir observación: «Límite de palets» cambia el límite de las tiendas que se elijan solo para un día, o lo quita. En el conteo sale en naranja con una estrella y, al pasar el ratón, se ve también el de siempre' },
      { tipo: 'nuevo',       texto: 'Añadir observación: «Bloquear agrupación» bloquea de una vez todas las tiendas de una agrupación ese día, con el mismo motivo. En Bloqueos y cambios sale en una sola tarjeta, para cambiar el motivo o desbloquearlas todas' },
      { tipo: 'nuevo',       texto: 'Añadir observación: la nota de agrupación propone las fechas de entrega en tienda según el tránsito y los días de entrega de cada una, saltando los festivos nacionales. Se pueden cambiar a mano' },
      { tipo: 'nuevo',       texto: 'Añadir observación: frases rápidas para no tener que escribir las notas y los motivos más habituales' },
      { tipo: 'mejora',      texto: 'Añadir observación: ventana renovada, con los tipos ordenados en «Avisos» y «Cambios de ese día» y los botones de guardar y cerrar arriba. Al cerrarla con cambios sin guardar, avisa antes de perderlos' },
      { tipo: 'mejora',      texto: '«Bloquear conteo» de una tienda pasa a llamarse «Bloquear tienda»' },
      { tipo: 'nuevo',       texto: 'Doble salida: las casillas especiales (sobrestock, PESO, C.EXPRESS, VIERNES y DOMINGO) pueden salir «En ambas» agrupaciones, con el mismo número en las dos' },
      { tipo: 'mejora',      texto: 'Bloqueos y cambios: la cabecera va en una sola línea, con los contadores junto al título. Al pulsar la fecha se abre un calendario para ir directamente a cualquier semana' },
      { tipo: 'mejora',      texto: 'Bloqueos y cambios: el filtro se abre en una ventana pequeña y se aplica al momento, sin cerrarse. Al quitar los filtros ya no se vuelve a cargar todo' },
      { tipo: 'mejora',      texto: 'Bloqueos y cambios: al cambiar de semana la pantalla no se borra, solo se vacían los números y las anotaciones hasta que llegan los nuevos' },
      { tipo: 'mejora',      texto: 'Configuración tiendas y agencias: sin la caja de filtros de arriba, que repetía lo de las pestañas. Se busca pulsando una pestaña o la lupa, o escribiendo en el buscador' },
      { tipo: 'mejora',      texto: 'Configuración tiendas y agencias: en las fichas se quita el botón de la flecha, porque hacía lo mismo que la X' }
    ]
  },
  {
    version: '2.1.35',
    fecha: '2026-12-20',
    cambios: [
      { tipo: 'nuevo',      texto: 'Conteos: en la agrupación que recibe palets de otra, sus tiendas salen al final de la tabla en un bloque morado «↪ DE …» con quién lo puso y a qué hora, con sus palets de cada nave y su total. No se pueden cambiar aquí: al pulsar la fila se va a la agrupación de donde vienen' },
      { tipo: 'nuevo',      texto: 'Conteos: si la agrupación tiene un solo grupo de palets, los de otra agrupación suman en su recuadro, por ejemplo «GRUPO 1 — 27 + 6 = 33/33», con su aviso si se llena o se pasa' },
      { tipo: 'mejora',     texto: 'Conteos: la pastilla «+6 otra agrupación» enseña también el total del camión, por ejemplo «= 33 en el camión»' },
      { tipo: 'nuevo',      texto: 'Lista de carga (camioncito): las tiendas de otra agrupación salen en la tabla con la etiqueta «↪ De …» y se suman a lo que se carga. «A cargar» enseña el desglose (27 + 6 de otra agrupación) y cada nave sus palets de más. El «Máximo de ruta» sigue contando solo las tiendas propias' },
      { tipo: 'mejora',     texto: 'Lista de carga: al imprimir y al compartir por WhatsApp también salen las tiendas de otra agrupación, con «(de …)» al lado' },
      { tipo: 'mejora',     texto: 'Ajustar carga: los palets contados salen separados por nave (60, PTA y CART.) y su total, con el sobrestock de cada nave al lado («S2»). Al bajar lo que se carga, sale en rojo «−N» en la nave de donde se quitan' },
      { tipo: 'mejora',     texto: 'Ajustar carga: los grupos de palets salen con su límite, lo que se carga y si hay que quitar, está justo o caben más. Arriba se avisa de las tiendas y los grupos que se pasan (avisa, pero deja guardar)' },
      { tipo: 'mejora',     texto: 'Ajustar carga: recuadro «Palets a cargar por nave» que se actualiza al cambiar la carga, y fila TOTAL fija abajo. La ventana se ajusta para que quepa sin desplazarse, también en portátiles' },
      { tipo: 'mejora',     texto: 'Usuarios, Registro de actividad, Palets forzados, Cola de avisos, Configuración tiendas y Configuración agencias: las listas tienen el mismo estilo que en Gestor Flota. No buscan solas: se eligen los filtros y se pulsa «Buscar» («Limpiar» los quita)' },
      { tipo: 'mejora',     texto: 'Configuración tiendas y agencias: pasan a tabla, y cada una se edita en una ventana desde el menú de su fila, con los botones arriba (cancelar, guardar y cerrar)' },
      { tipo: 'mejora',     texto: 'Menú de arriba: con el ratón, los desplegables (Almacén, Diseño, Administración) se abren solos al pasar por encima. En el móvil y con el teclado se siguen abriendo al pulsar' }
    ]
  },
  {
    version: '2.1.34',
    fecha: '2026-12-18',
    cambios: [
      { tipo: 'correccion', texto: 'Bloqueos y cambios: a veces la semana salía vacía («Sin ninguna anotación» y todo a 0) aunque había notas, bloqueos y cambios guardados. Ahora los días se cargan de uno en uno y, si alguno no se puede cargar, sale un aviso en vez de quedarse vacío' }
    ]
  },
  {
    version: '2.1.33',
    fecha: '2026-12-16',
    cambios: [
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: al crear un conteo especial, en «Empezar desde» se puede elegir «CONTEO ESPECIAL» y copiar otro ya creado, próximo o pasado. Se copia todo lo de ese día: rutas, tiendas, límites, grupos, casillas, bloqueos, salidas dobles, cambios y notas. Los palets contados no se copian, y el conteo especial copiado no cambia' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: la lista para elegir el conteo especial a copiar tiene buscador por fecha, con los próximos arriba y los pasados por meses' },
      { tipo: 'nuevo',      texto: 'Inicio: los días con conteo especial llevan la etiqueta naranja «ESPECIAL» junto a la fecha, en la tarjeta de hoy y en la de mañana' },
      { tipo: 'nuevo',      texto: 'Lista de carga (camioncito): nuevo recuadro «Palets a cargar por nave» con los palets de la nave 60, PTA y Cartama, sobrestock incluido. Con la carga ajustada se ve también, en rojo, lo que se ha quitado de cada nave' },
      { tipo: 'correccion', texto: 'Rutas y tiendas: al crear un conteo especial no se copiaba la casilla FACTURAR. Ahora se copia como las demás' }
    ]
  },
  {
    version: '2.1.32',
    fecha: '2026-12-15',
    cambios: [
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: en la ventana «Grupos de palets» cada grupo tiene dos flechas para subirlo o bajarlo y dejarlos en el orden que se quiera. Ese orden es el que sale en el conteo diario, al imprimir y en el PDF Control responsables. Las tiendas sin grupo no se mueven de su sitio' },
      { tipo: 'nuevo',      texto: 'Bloqueos y cambios: en «Grupos de palets» también se pueden ordenar los grupos solo para un día, sin cambiar los de siempre' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: al aplicar los grupos de palets en otros días se copia también su orden, y antes de guardar se ve cómo quedará en cada día' },
      { tipo: 'mejora',     texto: 'Conteos: el aviso «Conteo bloqueado» enseña también el día en que se ajustó la carga o se envió la previsión, por ejemplo «14/12 - 13:25h»' },
      { tipo: 'mejora',     texto: 'Verificar conteo: la ventana avisa en rojo de que solo se verifique si es un conteo real, no una previsión' },
      { tipo: 'correccion', texto: 'Conteos: si la pantalla no se había actualizado, se podían cambiar palets de una agrupación con la carga ya ajustada. Ahora no se guardan: sale el aviso «Conteo bloqueado» y la pantalla se pone al día. Los administradores y quien tenga el permiso «Ajustar carga» pueden seguir guardando' },
      { tipo: 'correccion', texto: 'Conteos: al cambiar la ubicación o la hora de carga de una agrupación, o al crearla, borrarla o reordenarla, el conteo abierto en otros equipos no se actualizaba. Ahora se actualiza solo, sin interrumpir a quien esté escribiendo' }
    ]
  },
  {
    version: '2.1.31',
    fecha: '2026-12-12',
    cambios: [
      { tipo: 'nuevo',      texto: 'Ajustar carga: la columna «En nave» pasa a llamarse «NO CARGAR» (palets de la tienda que no van en este camión). Al lado sale «⋯» con la opción «Sacar los no cargados por otra agrupación…»: se elige la agrupación del día (hay que desplegar y marcarla) y de qué nave son los palets (60, PTA o CART.). Debajo se ve cómo sale la tienda, por ejemplo 3 por PTA 6:00 y 2 por GAITE 7:00' },
      { tipo: 'nuevo',      texto: 'Ajustar carga: en NO CARGAR queda el chip «↪ 2 → GAITE 7:00» y, si sobran palets que no se mandan, «+ 1 en nave». Con «⋯» se puede cambiar la agrupación o dejarlos en nave. Arriba se suma la tarjeta «Por otra agrupación», que se descuenta de «Quedan en nave». Lo que se carga en el camión no cambia, y la ventana es más ancha para que quepa todo' },
      { tipo: 'nuevo',      texto: 'Conteos: en la cabecera de la agrupación que recibe los palets sale «+6 otra agrupación», que no se suma a sus palets, y en la que los manda «−6 a otra agrupación». Al pulsarlas se ve de qué agrupación vienen o a cuál van, las tiendas con su nave, quién lo puso y el total del camión (66 + 6 = 72). Con «Ir a esa agrupación» se salta a la otra' },
      { tipo: 'nuevo',      texto: 'Emails a la agencia: en la previsión y el definitivo de la agrupación que recibe los palets, esas tiendas salen como una tienda más, con sus palets sumados al TOTAL PALETS. La agrupación que los manda solo envía lo que carga ella' },
      { tipo: 'mejora',     texto: 'Ajustar carga: si se desbloquea la carga con el candado o se restablece a lo contado, también se quita lo mandado a otra agrupación. No se pueden mandar palets a una agrupación que ya envió el definitivo' },
      { tipo: 'mejora',     texto: 'Inicio: el nombre de cada nave y su número de rutas salen centrados, y la fecha de cada tarjeta sale más grande' },
      { tipo: 'correccion', texto: 'Rutas y tiendas: el botón «Eliminar conteo especial» no salía al pulsar «Editar» hasta cambiar de día. Ahora sale en cuanto se empieza a editar' }
    ]
  },
  {
    version: '2.1.30',
    fecha: '2026-12-10',
    cambios: [
      { tipo: 'nuevo',      texto: 'Inicio: el estado del conteo de hoy y de mañana sale separado en tres columnas, GAITE, PTA y CARTAMA, cada una con su total de rutas. Las rutas que cargan en AMBAS NAVES salen debajo, en una franja propia con su total. Cada ruta enseña su hora de carga, los checks 60/PTA/CART. y su estado' },
      { tipo: 'nuevo',      texto: 'Inicio: si una nave tiene muchas rutas, se hace scroll dentro de su columna sin mover las demás; el título de la nave y la cabecera se quedan fijos' },
      { tipo: 'nuevo',      texto: 'Inicio: cada usuario elige qué naves ver con el botón de la derecha de cada tarjeta (GAITE, PTA, CARTAMA y AMBAS NAVES). Se guarda en el usuario, así sale igual en cualquier ordenador o móvil. Cuando no se ven todas, el botón sale en azul con las naves elegidas (por ejemplo «2/4») y los contadores de arriba cuentan solo esas rutas' },
      { tipo: 'nuevo',      texto: 'Inicio: la primera vez que se entra sale una bienvenida para elegir entre usar la pantalla por defecto o personalizarla eligiendo las naves. Luego se puede cambiar cuando se quiera' },
      { tipo: 'mejora',     texto: 'Inicio: la fecha de cada tarjeta sale en corto («Jueves, 10/12/2026»); la fecha completa se ve al pasar el ratón por encima' },
      { tipo: 'mejora',     texto: 'Conteos: quien tenga el permiso «Ajustar carga» puede quitar el candado de la carga igual que un administrador (desbloquear el conteo o deshacer el definitivo del día)' }
    ]
  },
  {
    version: '2.1.29',
    fecha: '2026-12-08',
    cambios: [
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: de lunes a domingo también se puede añadir otra salida de una agrupación que ya está ese día, siempre que cargue en otra ubicación (por ejemplo NIEVES en GAITE y otra NIEVES en PTA). Se elige en «Añadir ruta nueva» y se marcan las tiendas que pasan a la nueva salida; las tiendas no se duplican. Las ubicaciones que ya usa esa agencia ese día no se pueden elegir. Queda debajo de la otra y con sus mismas casillas' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: al cambiar la ubicación de una ruta con el lápiz, no deja poner la misma que otra salida de la misma agencia ese día' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: al mover o colocar una tienda en varios días, o copiar los grupos de palets a otros días, se usa la salida con el mismo nombre o la misma ubicación. Si ese día la agencia sale varias veces y ninguna encaja, ese día no se toca y se avisa para hacerlo a mano' }
    ]
  },
  {
    version: '2.1.28',
    fecha: '2026-12-05',
    cambios: [
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: en un conteo especial se puede repetir una tienda en la misma ruta (por ejemplo SORIANO, RONDA, SORIANO, RONDA). Con el botón morado de flechas de cada tienda se añade otra vez al final de la ruta, con sus propias casillas, y luego se arrastra a su sitio. Sale con la etiqueta «REPETIDA · 2ª» y la cabecera de la ruta dice cuántas hay' },
      { tipo: 'nuevo',      texto: 'Conteos: la tienda repetida sale con un icono de flechas al lado del nombre, en el conteo diario, la lista de carga, la hoja de imprimir, los PDF y el Excel. Cada vuelta tiene su fila y sus palets, y se le puede poner su propio grupo de palets' },
      { tipo: 'mejora',     texto: 'Aviso a tiendas: si una tienda sale repetida, le llega un solo correo con los palets de todas las vueltas sumados' }
    ]
  },
  {
    version: '2.1.27',
    fecha: '2026-12-05',
    cambios: [
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: cada día se edita de uno en uno. Al entrar se ve en modo consulta y con «Editar» se coge el día; «Terminar edición» lo suelta. Arriba sale «Editando LUNES desde las 08:05h» o, si lo tiene otra persona, «Usuario 123 editando LUNES desde las 07:50h» y un candado en ese día. Otro usuario puede editar a la vez otro día' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: mientras otra persona edita el día que se está viendo, la lista se actualiza sola con sus cambios y, cuando termina, se avisa y ya se puede editar. Con 3 minutos sin hacer nada el día se libera solo. Solo un administrador puede quitar el bloqueo a otro, y a esa persona le sale un aviso' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: si se está editando un día y se cambia de día, de menú o se sale de la app, se pregunta antes («Seguir editando» o «Terminar y salir»)' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: nuevo botón «Rutas detalladas» con todas las rutas del día (ubicación, hora de carga, tiendas y casillas) y un lápiz en cada una para cambiar la ubicación y la hora. Al terminar, si las rutas no están en orden de hora, se pregunta si ordenarlas' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: en un conteo especial, cada tienda tiene un botón para que salga también por otra agrupación ese día (doble salida), eligiendo qué naves van por cada una' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: el botón «Reordenar por hora de carga» se pone en naranja cuando las rutas del día no están en orden de hora' },
      { tipo: 'mejora',     texto: 'Bloqueos y cambios: los cambios puntuales, dobles salidas, tiendas y agrupaciones puntuales y grupos de palets se juntan por tipo cuando hay 2 o más el mismo día («Dobles salidas 11»). Al desplegarlos sale una línea por tienda, ordenadas por la agencia a la que van. Las notas y los bloqueos siguen saliendo sueltos' },
      { tipo: 'mejora',     texto: 'Añadir observación: en un conteo especial, Bloquear conteo, Cambio puntual, Tienda puntual, Agrupación puntual y Grupos de palets salen con candado y avisan de que se hacen directamente en Rutas y tiendas' },
      { tipo: 'mejora',     texto: 'Actualizaciones: además de «Actualizar ahora» se puede elegir «Actualizar dentro de 10 segundos», con una cuenta atrás arriba para dar tiempo a guardar lo que se esté haciendo' }
    ]
  },
  {
    version: '2.1.26',
    fecha: '2026-12-03',
    cambios: [
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: nuevo botón «Reordenar por hora de carga». Enseña cómo quedarían las rutas del día ordenadas por su hora de carga, de menos a más (5:00, 8:00, 9:00…), y se confirma o se cancela. Las rutas sin hora van al final, en el orden en que estaban' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: el botón «Sobrestocks» abre una ventana con todas las agrupaciones de lunes a domingo y un check en cada una, para ver cuáles tienen la casilla SOBRESTOCK y cambiarlas. También se puede cambiar día por día. Al quitarla se borra el sobrestock contado de hoy en adelante' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: en un conteo especial, las tiendas que entran por doble salida enseñan sus casillas especiales (SOBRESTOCK, PESO, C.EXPRESS…): en verde si se meten en esa ruta, en gris si se meten en la de siempre y en rojo si están bloqueadas. Al pulsarlas se cambia, y se puede aplicar a la vez a todas las tiendas que vienen de la misma agrupación' },
      { tipo: 'mejora',     texto: 'Grupos de palets: el texto del grupo ya no es obligatorio. Si se deja vacío se guarda como «GRUPO 1», «GRUPO 2»… (o «GRUPO MÁX. n» en un grupo nuevo de una tienda o agrupación puntual)' },
      { tipo: 'correccion', texto: 'Rutas y tiendas: el botón «Grupos de palets» no enseñaba el número de grupos cuando estaban hechos solo con tiendas puntuales' }
    ]
  },
  {
    version: '2.1.25',
    fecha: '2026-12-03',
    cambios: [
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: en un conteo especial se puede añadir otra salida de una agrupación que ya está ese día (por ejemplo ACCIONA CANARIAS con unas tiendas en PTA y otras en GAITE), para cuando cargan en otra ubicación o a otra hora. Se elige en «Añadir ruta nueva», con otra ubicación u hora, y se marcan las tiendas que pasan a la nueva salida. Queda debajo de la otra y con sus mismas casillas' },
      { tipo: 'nuevo',      texto: 'Doble salida: si la agrupación de siempre tiene casillas especiales (SOBRESTOCK, PESO, C.EXPRESS, VIERNES o DOMINGO), se elige quién pone cada una ese día: la agrupación destino, la de siempre o bloqueada. El sobrestock de cada nave va con su nave y solo se pregunta si la nave sale por las dos. En el conteo, la casilla bloqueada sale «NO»' },
      { tipo: 'nuevo',      texto: 'Bloqueos y cambios: los cambios puntuales y las dobles salidas tienen lápiz para modificarlos (agrupación destino, por dónde sale, naves, casillas especiales y plazo) sin tener que borrarlos y volver a crearlos' },
      { tipo: 'nuevo',      texto: 'Ventana de la carga: nueva columna «Límite» y recuadro «Máximo de ruta por límite de tiendas» con la suma de los límites de las tiendas, lo que se carga y cuánto cabe hasta el límite' },
      { tipo: 'mejora',     texto: 'Emails a la agencia: si la agencia sale dos o más veces ese día, el asunto y el texto llevan la ubicación y la hora de cada salida, por ejemplo «ACCIONA CANARIAS (GAITE 12:00)». En los conteos especiales el asunto lleva solo la fecha, sin «ESPECIAL dd/mm/aaaa» repetido' },
      { tipo: 'mejora',     texto: 'Ventana de doble salida: más compacta y sin scroll; el plazo de entrega pasa a la columna izquierda' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: en un conteo especial se pueden hacer grupos de palets solo con tiendas que entran por un cambio puntual' },
      { tipo: 'mejora',     texto: 'Conteo diario: «Facturar» se actualiza al momento al ajustar o desbloquear la carga, sin tener que recargar' },
      { tipo: 'correccion', texto: 'Conteo diario: la barra naranja de los grupos de palets no se veía y la tienda que va justo debajo de un grupo parecía estar dentro de él' },
      { tipo: 'correccion', texto: 'Rutas y tiendas: con dos rutas de la misma agencia el mismo día (por ejemplo RHENUS ITALIA el lunes), al añadir una tienda podía ir a la otra ruta' }
    ]
  },
  {
    version: '2.1.24',
    fecha: '2026-11-26',
    cambios: [
      { tipo: 'nuevo',      texto: 'Bloqueos y cambios: nueva opción «Grupos de palets» para cambiar los grupos de palets de una agrupación solo un día, sin tocar Rutas y tiendas. Se pueden crear o quitar grupos, cambiar el texto y el límite, y meter o sacar tiendas, también las tiendas puntuales y las que entran por un cambio puntual' },
      { tipo: 'nuevo',      texto: 'Grupos de palets: lo que cambia respecto a lo de siempre sale marcado en naranja (por ejemplo «LÍMITE 8 → 10», «+ FARO» o «GRUPO NUEVO SOLO ESTE DÍA») y con «Volver a los grupos de siempre» se deshace todo' },
      { tipo: 'nuevo',      texto: 'Bloqueos y cambios: los grupos de palets puntuales salen en su propia tarjeta, con lápiz para modificarlos y papelera para volver a los grupos de siempre. No se pueden cambiar en días pasados, ni si la agrupación ya envió el definitivo o tiene la carga ajustada' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: al crear un conteo especial, los grupos de palets puntuales de ese día también se pueden pasar al conteo especial o borrar' }
    ]
  },
  {
    version: '2.1.23',
    fecha: '2026-11-25',
    cambios: [
      { tipo: 'nuevo',      texto: 'Bloqueos y cambios: nueva opción «Agrupación puntual» para añadir solo un día una agrupación que ese día no sale, sin tener que crear un conteo especial. Se copia la de otro día (agencia, notas de carga y grupos de palets) y se eligen sus tiendas. Si una tienda ya sale ese día por otra agrupación, se elige si sale solo por la nueva o por las dos' },
      { tipo: 'nuevo',      texto: 'Agrupación puntual: al crearla se elige su posición en el conteo (al principio, al final o debajo de otra agrupación) y el grupo de palets de sus tiendas. En el conteo sale con la etiqueta «SOLO ESTE DÍA»' },
      { tipo: 'nuevo',      texto: 'Bloqueos y cambios: las agrupaciones puntuales se pueden cambiar de sitio (flechas), modificar (lápiz: tiendas, grupo de palets y posición) o quitar enteras (papelera)' },
      { tipo: 'nuevo',      texto: 'Bloqueos y cambios: las tiendas puntuales tienen un lápiz para cambiar la agrupación por la que salen, el límite o el grupo de palets, sin tener que borrarlas y volver a crearlas' },
      { tipo: 'nuevo',      texto: 'Tienda puntual y Agrupación puntual: se puede crear un grupo de palets nuevo solo para ese día (nombre y límite). No aparece en Rutas y tiendas' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: al crear un conteo especial en un día que ya tiene notas, bloqueos o cambios, se avisa y se elige si pasarlos al conteo especial, borrarlos o cancelar. Antes se quedaban en el día normal y dejaban de verse' },
      { tipo: 'mejora',     texto: 'Nueva ventana «Cargando…» igual que la de GIDT en todas las pantallas que cargan datos. Si tarda más de 10 segundos sale «Está tardando más de lo normal» con el botón «Cancelar consulta»' },
      { tipo: 'mejora',     texto: 'Bloqueos y cambios: el scroll va dentro de cada día y no en toda la pantalla; la cabecera de cada día se queda fija' }
    ]
  },
  {
    version: '2.1.22',
    fecha: '2026-11-25',
    cambios: [
      { tipo: 'nuevo',      texto: 'Conteo diario: nueva opción «Facturar» en el sobre de las rutas que la tienen activada. Envía a contabilidad (no a la agencia) los palets de la carga ajustada de cada tienda, y se pueden repartir en varias fechas de facturación. Hace falta tener la carga ajustada, no hace falta haber enviado previsión ni definitivo y solo se puede enviar una vez' },
      { tipo: 'nuevo',      texto: 'Conteo diario: una vez enviada la facturación, «Facturar» sale con un check verde y un ojo para ver el email que se mandó' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: nuevo interruptor «FACTURAR» en cada ruta para activar o quitar la opción Facturar' },
      { tipo: 'nuevo',      texto: 'Configuración agencias: nuevo campo «Emails Facturación» en cada agrupación, con el email de contabilidad al que se manda la facturación' },
      { tipo: 'nuevo',      texto: 'Nuevo permiso «Enviar facturación»' },
      { tipo: 'mejora',     texto: 'Carga ajustada: cada casilla ajustada lleva en la esquina un globo rojo con los palets que se quitan de esa nave (por ejemplo «−2»)' },
      { tipo: 'mejora',     texto: 'PDF y Excel: con la pestaña «Carga ajustada» abierta se descarga la carga ajustada; con «Conteo real», el conteo sin ajustar' },
      { tipo: 'mejora',     texto: 'Acceso rápido a agrupación: con la carga ajustada o bloqueada sale un candado del color del estado en vez del punto' },
      { tipo: 'mejora',     texto: 'Emails a la agencia: ya no sale la columna SOBRESTOCK; el sobrestock va sumado en el TOTAL' }
    ]
  },
  {
    version: '2.1.21',
    fecha: '2026-11-08',
    cambios: [
      { tipo: 'nuevo',      texto: 'Conteo diario: el SOBRESTOCK va separado por nave (SOBRESTOCK 60 / PTA / CART.), en columnas con fondo gris. El sobrestock de cada nave cuenta como palets de esa nave y suma al TOTAL' },
      { tipo: 'nuevo',      texto: 'Ajustar carga: al quitar palets de una tienda con sobrestock se pregunta si se quitan palets normales o de sobrestock. La elección sale debajo de la tienda y se puede cambiar' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: el sobrestock de cada nave se puede bloquear por tienda (botones «SOBR. 60 · PTA · CART.»). En el conteo sale «NO» y solo se puede forzar con el permiso «Forzar palets»' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: botón para activar o desactivar el SOBRESTOCK en todas las rutas de lunes a domingo a la vez. Al desactivar se borra el sobrestock contado de hoy en adelante' },
      { tipo: 'mejora',     texto: 'Conteo diario, PDF, Excel e impresión: PDTE y TOTAL van al final de la tabla' },
      { tipo: 'mejora',     texto: 'Conteo diario: al pasarse del límite solo se pinta la casilla TOTAL y debajo solo pone «+N sobre el límite»' },
      { tipo: 'mejora',     texto: 'Conteo diario: las tiendas bloqueadas ya no tienen el botón «Desbloquear»; se desbloquean desde Bloqueos y cambios' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: la cabecera (título, días y buscador) se queda fija y solo se desplaza la lista de agrupaciones, como en Configuración agencias' },
      { tipo: 'correccion', texto: 'Conteo diario: al forzar palets en una casilla «NO» ya no sale el aviso rojo «Ha fallado algo en la app» (los palets sí se ponían bien)' }
    ]
  },
  {
    version: '2.1.20',
    fecha: '2026-11-07',
    cambios: [
      { tipo: 'nuevo',      texto: 'Nuevo menú «Almacén» con la Hoja de notas de GAITE y PTA (de lunes a sábado), que sustituye a los Excel de notas: tiendas, plantas, refuerzos, observaciones y festivos. El nombre y el tránsito de las tiendas se actualizan solos y solo una persona puede editar cada hoja a la vez' },
      { tipo: 'nuevo',      texto: 'Nuevos permisos «Ver hoja de notas» y «Editar hoja de notas»' },
      { tipo: 'nuevo',      texto: 'Bloqueos y cambios: nueva opción «Tienda puntual» para añadir solo ese día a una agrupación una o varias tiendas que no salen por ninguna. En el conteo salen con la etiqueta «PUNTUAL»' },
      { tipo: 'nuevo',      texto: 'Límite especial de palets por fechas: se configura en GIDT y, entre esas fechas, manda sobre cualquier otro límite. En el conteo la tienda sale con una estrella y, al pasar el ratón, se ven los palets y las fechas' },
      { tipo: 'mejora',     texto: 'Configuración tiendas: se muestra el límite especial de cada tienda (solo lectura, viene de GIDT)' },
      { tipo: 'mejora',     texto: 'Solo se puede entrar desde el centro de trabajo, salvo los usuarios externos, que se marcan en Usuarios con el distintivo «Externo»' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: el desplegable «Grupo de palets» muestra el límite y las tiendas de cada grupo, para distinguir los que se llaman igual' },
      { tipo: 'correccion', texto: 'Grupos de palets: el botón «Guardar» ya no se queda apagado después de usar Bloqueos y cambios, y la lista ya no salta arriba al añadir o quitar una tienda' }
    ]
  },
  {
    version: '2.1.19',
    fecha: '2026-11-03',
    cambios: [
      { tipo: 'mejora',     texto: 'Cabecera nueva: los menús llevan icono, arriba sale el número de usuario (el nombre completo al pasar el ratón) y «Salir» es un botón de apagar en rojo' },
      { tipo: 'mejora',     texto: 'Conteos Diarios: la fecha va en una franja propia debajo de la barra, con Hoy / Mañana, el resumen, flechas de día anterior y siguiente, el calendario al pulsar la fecha, imprimir, el buscador y la cuenta atrás del autorefresco' },
      { tipo: 'nuevo',      texto: 'Inicio: al pulsar «Carga ajustada» o «Carga sin ajustar» se abre la carga del camión sin salir de Inicio. Al cerrarla, las tarjetas se actualizan solas' },
      { tipo: 'nuevo',      texto: 'Inicio: en la línea del título de cada tarjeta salen cuántas rutas hay en cada estado (Pendiente, En progreso, Sin ajustar, Ajustada…). Al pulsar uno, la lista se queda solo con esas rutas; pulsándolo otra vez vuelven todas' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: botón «Mover» en cada ruta para llevarla de una vez arriba del todo, abajo del todo o justo debajo de otra ruta del día, sin ir pulsando la flechita' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: al mover una tienda a otra agrupación, si está en más días se eligen con casillas en qué días moverla. Si algún día no tiene esa agrupación, se avisa y se puede crear ahí (igual que en el día actual y en el mismo sitio) para mover la tienda' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: el botón de los avisos dice lo que hace («Bloquear», «Quitar», «Excluir») en vez de «Eliminar»' },
      { tipo: 'mejora',     texto: 'Conteo diario: en cada agrupación los contadores (Viernes, Domingo, palets) van en una fila y los botones en otra' },
      { tipo: 'mejora',     texto: 'Móvil, inicio de sesión: la contraseña también saca el teclado de números, con un botón «ABC» al lado para cambiar al teclado con letras (y «123» para volver). El móvil recuerda el último que se usó' },
      { tipo: 'mejora',     texto: 'Móvil: la cabecera se queda quieta arriba y solo se desplaza lo de debajo, así la barra de desplazamiento ya no pasa por encima de la cabecera' },
      { tipo: 'correccion', texto: 'Lista de carga, botón WhatsApp en el ordenador: ya no sale el aviso rojo «Ha fallado algo en la app» cuando la lista se ha copiado bien' },
      { tipo: 'correccion', texto: 'Bloqueos y cambios: al editar una nota y elegir la agrupación, «Guardar» se enciende al momento (antes había que pinchar fuera)' },
      { tipo: 'correccion', texto: 'Móvil: la cabecera ya no se queda fuera de la pantalla al ir a una agrupación desde el resumen o al cerrar el teclado en el iPhone; y en el inicio de sesión, tocar el ojo de la contraseña ya no cierra el teclado' }
    ]
  },
  {
    version: '2.1.18',
    fecha: '2026-10-31',
    cambios: [
      { tipo: 'correccion', texto: 'Actualización menor. Móvil: en los iPhone con iOS 26 ya no sale una franja blanquecina y borrosa encima de la barra azul de arriba' },
      { tipo: 'correccion', texto: 'Móvil: la barra «Desliza para desbloquear» (y la de eliminar) ocupa todo el ancho de la ventana y se lee entera; «Cancelar» va debajo' }
    ]
  },
  {
    version: '2.1.17',
    fecha: '2026-10-31',
    cambios: [
      { tipo: 'nuevo',      texto: 'La app se puede usar en el móvil: todas las pantallas se ajustan al ancho del teléfono y ya no hay que mover la página de lado a lado. En el PC no cambia nada' },
      { tipo: 'mejora',     texto: 'Móvil: la barra de arriba se queda fija al bajar, ordenada en filas (marca y botones, el menú y la fecha con «CONTEO ESPECIAL» debajo). La cuenta atrás del autorefresco del conteo sale junto a la campana' },
      { tipo: 'mejora',     texto: 'Móvil, conteo diario: los botones de cada agrupación (palets, camión, email, descargas, verificar, candado) van en una fila debajo del nombre. La tabla de tiendas cabe entera; si una agrupación lleva más columnas, la tabla se desliza a los lados y la columna TIENDA se queda fija' },
      { tipo: 'mejora',     texto: 'Móvil, inicio: el nombre de la ruta se ve entero, con la ubicación debajo, sin montarse encima de las casillas 60, PTA y CART.' },
      { tipo: 'mejora',     texto: 'Móvil, Rutas y tiendas: el nombre de la ruta se ve entero, con sus botones debajo, y la fila de días ya no se queda pegada arriba ocupando media pantalla. En Configuración agencias y tiendas los contadores y los botones PDF, Excel y Sincronizar bajan de línea si no caben' },
      { tipo: 'mejora',     texto: 'Móvil: las ventanas ocupan casi toda la pantalla y sus botones son más grandes para pulsarlos con el dedo' },
      { tipo: 'mejora',     texto: 'Móvil: funciona como una app. No hace zoom (ni con dos dedos ni con doble toque), no se puede seleccionar ni copiar el texto de las pantallas, la página no se estira al arrastrar arriba o abajo y en el iPhone la barra de la hora va en negro sin la franja borrosa. En las casillas donde se escribe se puede seleccionar y pegar como siempre' },
      { tipo: 'mejora',     texto: 'Móvil, inicio de sesión: la casilla de usuario saca el teclado de números y, con el teclado abierto, la tarjeta se coloca encima de él y se ve entera hasta «Entrar»' }
    ]
  },
  {
    version: '2.1.16',
    fecha: '2026-10-30',
    cambios: [
      { tipo: 'nuevo',      texto: 'Ajustar carga: mientras alguien tiene abierta la ventana de ajustar la carga de una agrupación, nadie más puede meter palets en ella. Los demás ven la franja azul «Conteo bloqueado · … está ajustando la carga» y, si otro responsable intenta abrirla a la vez, le sale «Ya están ajustando esta carga». Se suelta al guardar o cancelar (y sola a los 2 minutos si se cierra el navegador). Al guardar queda el bloqueo de carga ajustada de siempre' },
      { tipo: 'mejora',     texto: 'La ventana de ajustar carga coge al abrirse los palets que hay guardados en ese momento, también los que hayan metido otros aunque la pantalla no se hubiera refrescado todavía' },
      { tipo: 'mejora',     texto: 'Ajustar carga: «MODO EDICIÓN» sale en grande en la cabecera de la ventana' },
      { tipo: 'correccion', texto: 'Al guardar el conteo solo se guardan las casillas que ha tocado cada persona. Una pantalla sin actualizar ya no borra los palets que haya metido otra persona en el mismo rato' },
      { tipo: 'nuevo',      texto: 'Si dos personas cambian la misma casilla a la vez, a quien guarda el último le sale un aviso con lo que había puesto el otro (quién y a qué hora) y lo que ha puesto él, con el botón «Dejar el …» para volver a lo del otro si era lo bueno' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: al eliminar una agrupación que ya tiene palets contados para hoy o los próximos días, avisa con la lista y hay que elegir: pasarlos a la agrupación donde está esa tienda ese día o borrarlos. Antes la agrupación eliminada seguía saliendo en el conteo diario' },
      { tipo: 'nuevo',      texto: 'Rutas y tiendas: si la tienda no está en ninguna otra agrupación ese día, sus palets quedan «en espera» (no salen en el conteo diario). Cuando se mete la tienda en otra agrupación, desde la franja «Palets en espera» se pasan con un botón, o se descartan. Todo queda en el registro de actividad' }
    ]
  },
  {
    version: '2.1.15',
    fecha: '2026-10-30',
    cambios: [
      { tipo: 'nuevo',      texto: 'Lista de carga (camioncito): con el permiso «Ajustar carga» se puede poner o cambiar la matrícula y el remolque en cualquier momento, sin ajustar la carga. Los palets no cambian y el conteo no se bloquea. Esa matrícula sale después en el email de la previsión y del definitivo, al imprimir y en el WhatsApp. Para repartir las tiendas en varios camiones se sigue usando «Ajustar carga»' },
      { tipo: 'mejora',     texto: 'Cuando falla algo importante (guardar el conteo, verificar…) sale un aviso claro en mitad de la pantalla, con qué ha pasado y qué hacer, en vez de quedarse cargando sin avisar. Si el servidor no contesta en 30 segundos, se avisa también' },
      { tipo: 'mejora',     texto: 'Usuarios: un operario puede tener la contraseña igual que su usuario (la regla de que no puede ser igual solo se aplica a los administradores)' },
      { tipo: 'correccion', texto: 'Verificar una nave se quedaba cargando sin terminar nunca en las agrupaciones con una tienda que ese día sale por otra agrupación (cambio puntual), como ONTIME ANDALUCÍA o TXT ANDALUCÍA. Ya se puede verificar con normalidad' }
    ]
  },
  {
    version: '2.1.14',
    fecha: '2026-10-30',
    cambios: [
      { tipo: 'nuevo',      texto: 'Administración → Registro de actividad: quién ha hecho qué en la app (conteos, envíos y desbloqueos, bloqueos y cambios, rutas y tiendas, usuarios, emails de tiendas y de agencias). Filtros por periodo, usuario, sección, tipo de acción y buscador, por páginas y sin scroll de página. No busca sola al entrar: se elige el periodo. Se guardan 6 meses' },
      { tipo: 'nuevo',      texto: 'Conteo diario: al añadir una observación importante pregunta si es del día o de una agrupación (con un desplegable de las agrupaciones de ese día)' },
      { tipo: 'nuevo',      texto: 'Bloqueos y cambios: al editar una nota se puede cambiar entre nota del día y nota de agrupación (si el texto nombra una agrupación, viene ya elegida)' },
      { tipo: 'mejora',     texto: 'Cambios puntuales: la nota automática sale una sola vez, como nota de la agrupación de destino, y ya no aparece repetida en Bloqueos y cambios' },
      { tipo: 'mejora',     texto: 'Bloqueos y cambios: el formulario de añadir se abre sin fecha ni tipo elegidos, y «Guardar» solo se enciende cuando está todo lo necesario' },
      { tipo: 'mejora',     texto: 'Al ajustar la carga, la agrupación queda verificada (60, PTA y CART.) por quien la ajusta y se quitan los avisos de «cambiado tras verificar». «Enviar a informática» manda la carga ajustada, no el conteo real' },
      { tipo: 'mejora',     texto: 'Lista y ajuste de carga: los camiones salen en fichas a la izquierda con su matrícula, remolque y palets (en rojo si pasan del máximo de un camión), y en la tabla una franja «CAMIÓN 2 · Matrícula … · Remolque …»' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: un solo buscador para agrupaciones y tiendas del día, «Añadir ruta nueva» arriba a la derecha, los interruptores de cada ruta (PESO, C.EXPRESS, SOBRESTOCK, VIERNES, DOMINGO, PDF ESPECIAL) en una franja aparte con un check cuando están activos y una fila de títulos encima de las tiendas' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: la papelera sale en rojo y para eliminar hay que deslizar, como al desbloquear un conteo. Si hay que elegir qué eliminar, la barra no se puede deslizar hasta elegirlo' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: un conteo especial ya pasado solo se puede consultar, no editar' },
      { tipo: 'mejora',     texto: 'Acceso rápido a agrupación: al volver a Conteos diarios el buscador conserva lo escrito y tiene una × para borrarlo' },
      { tipo: 'correccion', texto: 'Una agrupación con casillas a 0 ya sale «En progreso» y no «Pendiente», igual que en la pantalla de inicio' },
      { tipo: 'correccion', texto: 'Las cabeceras de agrupaciones con dos horas (p. ej. «14:00 - 19:00») ya no pasan el estado a otra línea' }
    ]
  },
  {
    version: '2.1.13',
    fecha: '2026-10-27',
    cambios: [
      { tipo: 'nuevo',      texto: 'Pantalla de inicio: la columna Estado sigue todo el camino de la carga: En progreso (falta algún check en verde), Carga sin ajustar (los 3 checks en verde), Carga ajustada, Previsión enviada y Definitivo enviado, cada uno con su color. El texto del estado se ve un poco más grande' },
      { tipo: 'nuevo',      texto: 'Aviso en rojo «CARGA NO AJUSTADA POR UN RESPONSABLE» en la cabecera cuando las 3 naves están verificadas y todavía no se ha ajustado la carga' },
      { tipo: 'mejora',     texto: 'La previsión y el definitivo enviados se ven en el sobre del email (azul la previsión, verde el definitivo, con una marca ✓); quién lo envió y a qué hora sale al pasar el ratón y al abrir el menú. Desaparecen de la cabecera los avisos «Previsión enviada por» y «Definitivo enviado por»' },
      { tipo: 'mejora',     texto: 'Cabeceras de las agrupaciones ordenadas e iguales en todas: el nombre más grande, con los checks de las naves justo debajo; ubicación, tiendas, estado y las pestañas de carga en un bloque alineado en el centro, y los botones a la derecha. Todas miden lo mismo y los nombres largos ya no se cortan' },
      { tipo: 'mejora',     texto: 'Las pestañas de la carga pasan a llamarse «Carga ajustada» (siempre, también después de enviar la previsión o el definitivo) y «Conteo real» (antes «Ver conteo real sin ajustar»)' },
      { tipo: 'mejora',     texto: 'Los días con conteo especial se indican con una etiqueta naranja «CONTEO ESPECIAL» en la barra azul, junto a la fecha (en lugar de la franja de aviso encima de las agrupaciones)' },
      { tipo: 'correccion', texto: 'Con la carga ajustada, el aviso de cada ruta («8P MAX. POR RUTA … x/8») cuenta los palets que se cargan y no los contados (antes salía pasada aunque no lo estuviera)' },
      { tipo: 'correccion', texto: 'El PDF especial respeta la pestaña que se está viendo: desde «Carga ajustada» sale la carga ajustada y desde «Conteo real», lo contado' },
      { tipo: 'mejora',     texto: 'El PDF especial pasa a llamarse «PDF Control responsables» y sale siempre en un folio A4 apaisado con sus márgenes (se ajusta para que quepa entero en una hoja)' },
      { tipo: 'mejora',     texto: 'PDF Control responsables: nueva columna NAVE CARGA (sale de la anotación «CARGA EN …»), sin las columnas SOBRAN y AGENCIA (la agencia ya va en el título) y más sitio para las firmas, la recogida y la zona. La fecha va a la derecha del título' },
      { tipo: 'mejora',     texto: 'PDF Control responsables: cada ruta se separa con un borde grueso; las tiendas sueltas llevan TOTAL RUTA rayado (no lleva dato) y su LÍMITE CAMIÓN sale de su propia nota (p. ej. «8P MAX.»). TOTAL, TOTAL RUTA y NAVE CARGA, con letra más grande' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: los conteos especiales ya pasados no llenan la fila de días; se consultan en «Pasados», agrupados por meses y con buscador por fecha' },
      { tipo: 'mejora',     texto: 'Rutas y tiendas: al editar la ubicación y hora de carga de una agrupación (y al añadir una ruta nueva), la ubicación se elige en un desplegable (GAITE, PTA, CARTAMA, AMBAS NAVES, NAVE RIO, ALBINONI) y la hora con un selector de hora (con «hasta» para las franjas)' }
    ]
  },
  {
    version: '2.1.12',
    fecha: '2026-10-26',
    cambios: [
      { tipo: 'nuevo',      texto: 'Conteo bloqueado con candado: en cuanto se ajusta la carga o se envía la previsión, el conteo queda bloqueado para los operarios (si hay que cambiar algo, se avisa a un responsable). Un responsable lo desbloquea arrastrando el candado hasta el final de la barra (al desbloquear se borra la carga ajustada; la previsión enviada no se deshace). Se vuelve a bloquear si se ajusta la carga o se envía la previsión otra vez' },
      { tipo: 'nuevo',      texto: 'Con el definitivo enviado, el mismo candado sirve para desbloquearlo el mismo día (sustituye a la papelera «Deshacer envío»)' },
      { tipo: 'nuevo',      texto: 'Pestañas «Carga ajustada» (o «Carga enviada») y «Ver conteo real sin ajustar» cuando lo que se carga no coincide con lo contado. La carga se ve limpia; los avisos de límite salen en el conteo real' },
      { tipo: 'mejora',     texto: 'Los envíos (previsión, definitivo e informática) pasan a un sobre junto al camioncito, y el PDF y el Excel a un botón de descarga' },
      { tipo: 'mejora',     texto: 'Verificar conteo pasa a ser un icono de check: verde cuando está verificado, naranja si hay que volver a verificar' },
      { tipo: 'mejora',     texto: 'Cabecera más limpia: sin el botón «Guardar conteo» (se guarda solo), sin el «+» de notas ni la X de bloquear tienda (se hace desde Bloqueo y cambios) y sin hueco en blanco cuando no hay nada que mostrar' },
      { tipo: 'mejora',     texto: 'La columna DOMINGO pasa a color rosa para no confundirse con el verde de verificado' }
    ]
  },
  {
    version: '2.1.11',
    fecha: '2026-10-24',
    cambios: [
      { tipo: 'mejora', texto: 'Inicio de sesión: se quitan el reflejo de luz que cruzaba la pantalla y el del botón Entrar; en el fondo quedan solo las partículas flotantes' }
    ]
  },
  {
    version: '2.1.10',
    fecha: '2026-10-20',
    cambios: [
      { tipo: 'nuevo',      texto: 'Pantalla de inicio de sesión renovada: la foto del almacén a la izquierda con lo que hace la app y el formulario en un panel blanco a la derecha (en el móvil, una tarjeta sobre la foto)' },
      { tipo: 'nuevo',      texto: 'Inicio de sesión animado: la foto se mueve despacio, pasa un reflejo de luz, flota polvo en el aire y un camioncito recorre GAITE, PTA y CARTAMA cargando un palet en cada nave. Se ve también en los equipos con las animaciones de Windows desactivadas' },
      { tipo: 'mejora',     texto: 'El navegador ya no rellena solo el campo Usuario del inicio de sesión' },
      { tipo: 'mejora',     texto: 'El navegador ya no avisa de «contraseña no segura / hay que cambiarla» ni ofrece guardarla: en el inicio de sesión, el cambio obligatorio de contraseña, Mi usuario y Usuarios' },
      { tipo: 'mejora',     texto: 'La contraseña no puede ser igual que el usuario: al cambiarla en Mi usuario, al crear un usuario y al cambiarle la contraseña desde Usuarios' }
    ]
  },
  {
    version: '2.1.9',
    fecha: '2026-10-20',
    cambios: [
      { tipo: 'mejora', texto: 'Imagen de la lista de carga para WhatsApp: ya no lleva la columna de sobrante y se destaca si es «PREVISIÓN DE CARGA» (en amarillo) o «CARGA DEFINITIVA» (en verde)' }
    ]
  },
  {
    version: '2.1.8',
    fecha: '2026-10-19',
    cambios: [
      { tipo: 'nuevo',      texto: 'Carga del camión: al ajustar la carga se pueden indicar los camiones que salen, con su matrícula y la del remolque (opcional). Con 2 o más camiones se elige en cuál va cada tienda y se ven las tiendas y los palets de cada camión. Un camión lleva como máximo 33 palets: si no caben, se avisa de cuántos camiones hacen falta y no deja guardar' },
      { tipo: 'nuevo',      texto: 'Carga del camión: una tienda se puede repartir entre varios camiones con la opción «Dividir…» (p. ej. 5 palets en un camión y 5 en otro). Lo repartido tiene que sumar lo que se carga para poder guardar' },
      { tipo: 'nuevo',      texto: 'El email de previsión y de definitivo a la agencia, la lista de carga impresa y la del camioncito salen agrupados por camión, con la matrícula, el remolque y el subtotal de cada uno. Sin camiones indicados, todo sale como antes' },
      { tipo: 'nuevo',      texto: 'Conteos especiales: desde Rutas y tiendas, al añadir una tienda que ese día ya está en otra agrupación, se ofrece hacerlo como cambio puntual solo para esa fecha. La tienda puntual se puede colocar arrastrando, meter en un grupo de palets, bloquear 60/PTA/CART., cambiar su límite de ese día o quitar el cambio' },
      { tipo: 'mejora',     texto: 'Los modales de la carga del camión se ven en dos columnas en pantalla ancha: a la izquierda los totales, avisos y camiones, y a la derecha la lista de tiendas' },
      { tipo: 'mejora',     texto: 'Carga del camión: se abre siempre como la ven los operadores (solo lectura); quien tiene el permiso «Ajustar carga» pasa a editarla con el lápiz junto a la X. Si nadie la ha ajustado, se indica que se cargará lo contado' },
      { tipo: 'mejora',     texto: 'Ajustar carga del camión: nuevo botón Imprimir y se indica quién ajustó la carga y a qué hora' },
      { tipo: 'mejora',     texto: 'Buscador de tiendas en Rutas y tiendas y en Conteos: una tienda con cambio puntual lleva a la agrupación por la que sale ese día' },
      { tipo: 'correccion', texto: 'Email a la agencia: cuando se cargan menos palets de los contados, el peso se calcula con los palets que se cargan de verdad (se quitan primero los de PTA, luego CARTAMA y por último GAITE)' }
    ]
  },
  {
    version: '2.1.7',
    fecha: '2026-10-17',
    cambios: [
      { tipo: 'mejora', texto: 'Calendario de conteos: ahora se puede abrir hoy y los 2 días siguientes (antes solo hoy y mañana), y en esos días se puede guardar, ajustar la carga y enviar a la agencia' }
    ]
  },
  {
    version: '2.1.6',
    fecha: '2026-10-16',
    cambios: [
      { tipo: 'nuevo',  texto: 'Las tiendas se sincronizan solas desde GIDT: el nombre, el límite de palets y el tránsito de cada tienda llegan de GIDT y se actualizan automáticamente; las altas y bajas de tiendas también se hacen en GIDT' },
      { tipo: 'nuevo',  texto: 'Ventana "Acerca de" renovada (se abre pulsando el logo o el nombre de la app), con una pestaña de Novedades donde se ve qué cambia en cada versión' },
      { tipo: 'mejora', texto: 'Nuevo aviso de actualización disponible, con los números de la versión actual y la nueva y una barra de progreso mientras se actualiza' },
      { tipo: 'mejora', texto: 'Configuración tiendas: el tránsito y el límite de palets se muestran como solo lectura, con la etiqueta "Solo lectura · GIDT"' },
      { tipo: 'mejora', texto: 'Configuración tiendas: se quita el botón "Buscar posibles duplicados"' },
      { tipo: 'mejora', texto: 'Los tránsitos de más de 5 días que vienen de GIDT (p. ej. 144H) se muestran con su etiqueta en los conteos' },
      { tipo: 'mejora', texto: 'Rutas y tiendas: los textos de ayuda indican que el número, el nombre y el límite general de la tienda se cambian en GIDT' }
    ]
  }
];
