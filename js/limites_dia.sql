-- SALIDAS: limite de palets solo para un dia. Se ejecuta entero o nada.
begin;
set local lock_timeout = '3s';
create table public.limites_dia (
  ruta_id uuid not null references public.rutas(id) on delete cascade,
  fecha date not null,
  clave text not null,
  ruta_nombre text not null,
  limite numeric check (limite is null or limite >= 1),
  creado_por text,
  creado_en timestamptz not null default now(),
  primary key (ruta_id, fecha, clave)
);
comment on table public.limites_dia is 'Limite de palets de una tienda solo para una fecha (Bloqueos y cambios). limite null = sin limite ese dia.';
create index limites_dia_fecha_idx on public.limites_dia (fecha);
alter table public.limites_dia enable row level security;

create function public._limites_dia(p_fecha date)
returns table (agrupacion text, fila uuid, clave text, limite numeric, por text)
language sql stable set search_path to 'public' as $f$
  select r.nombre, tr.id, l.clave, l.limite, l.creado_por
  from (
    select distinct on (rx.id, lx.clave) rx.id as ruta, lx.clave, lx.limite, lx.creado_por
    from limites_dia lx
    join rutas rx on rx.dia_id = _dia_id_fecha(p_fecha) and (rx.activa or rx.fecha_puntual = p_fecha)
      and (rx.id = lx.ruta_id or rx.nombre = lx.ruta_nombre)
    where lx.fecha = p_fecha
    order by rx.id, lx.clave, (rx.id = lx.ruta_id) desc, lx.creado_en desc
  ) l
  join rutas r on r.id = l.ruta
  join tiendas_ruta tr on tr.clave = l.clave
    and ((tr.ruta_id = l.ruta and (tr.activa or tr.es_puntual))
      or exists (select 1 from excepciones_tiendas_ruta e where e.tienda_ruta_id = tr.id and e.fecha = p_fecha and e.ruta_id_nuevo = l.ruta))
$f$;

create function public.get_limites_dia(p_fecha date, p_agrupacion text, p_token uuid)
returns json language plpgsql security definer set search_path to 'public', 'extensions' as $f$
declare v_ruta uuid; v_tiendas json;
begin
  perform verificar_permiso(p_token, array['notas', 'cierres', 'festivos']);
  v_ruta := _ruta_agrupacion_fecha(p_fecha, p_agrupacion);
  if v_ruta is null then raise exception '% no sale ese día.', p_agrupacion; end if;
  select coalesce(json_agg(json_build_object(
      'fila', x.id, 'nombre', x.nombre, 'siempre', x.siempre,
      'cambiado', (l.fila is not null), 'limite', l.limite) order by x.ord, x.nombre), '[]'::json)
  into v_tiendas
  from (
    select t.id, t.nombre, t.orden::numeric as ord,
      case when coalesce((le.p->>'sinLimite')::boolean, false) then null
           else coalesce((le.p->>'palets')::numeric, t.limite, ct.limite_palets) end as siempre
    from (
      select a.*, 0 as z from tiendas_ruta a
      where a.ruta_id = v_ruta and a.activa and not a.es_puntual
        and not exists (select 1 from excepciones_tiendas_ruta e where e.tienda_ruta_id = a.id and e.fecha = p_fecha and e.modo = 'mover')
      union all
      select b.*, 1 from tiendas_ruta b
      join excepciones_tiendas_ruta e on e.tienda_ruta_id = b.id and e.fecha = p_fecha and e.ruta_id_nuevo = v_ruta
    ) t
    left join config_tiendas ct on ct.clave = t.clave
    left join lateral (select _limite_especial(ct.limite_especial_activo, ct.limites_especiales, p_fecha) as p) le on true
  ) x
  left join lateral (select ld.fila, ld.limite from _limites_dia(p_fecha) ld where ld.agrupacion = p_agrupacion and ld.fila = x.id limit 1) l on true;
  return json_build_object('agrupacion', p_agrupacion, 'bloqueo', _bloqueo_grupos_puntuales(v_ruta, p_fecha), 'tiendas', v_tiendas);
end $f$;

-- p_limites = lista completa de tiendas cambiadas de esa agrupacion:
-- [{fila: tienda_ruta_id, limite: numero o null (sin limite)}]. Vacia = todas como siempre.
create function public.guardar_limites_dia(p_fecha date, p_agrupacion text, p_limites jsonb, p_token uuid)
returns json language plpgsql security definer set search_path to 'public', 'extensions' as $f$
declare v_ruta uuid; v_dia text; v_bloqueo text; v_n int; v_antes int; v_detalle text; v_pedidas int;
begin
  perform verificar_permiso(p_token, array['notas', 'cierres', 'festivos']);
  v_ruta := _ruta_agrupacion_fecha(p_fecha, p_agrupacion);
  if v_ruta is null then raise exception '% no sale ese día.', p_agrupacion; end if;
  if p_limites is null or jsonb_typeof(p_limites) <> 'array' then raise exception 'Faltan los límites.'; end if;
  v_bloqueo := _bloqueo_grupos_puntuales(v_ruta, p_fecha);
  if v_bloqueo is not null then raise exception '%', v_bloqueo; end if;
  if exists (select 1 from jsonb_array_elements(p_limites) x
             where jsonb_typeof(x->'limite') = 'number' and ((x->>'limite')::numeric < 1 or (x->>'limite')::numeric > 999)) then
    raise exception 'El límite tiene que ser un número de 1 a 999.';
  end if;
  select d.nombre into v_dia from rutas r join dias_semana d on d.id = r.dia_id where r.id = v_ruta;

  delete from limites_dia where fecha = p_fecha and (ruta_id = v_ruta or ruta_nombre = p_agrupacion);
  get diagnostics v_antes = row_count;

  select count(distinct x->>'fila') into v_pedidas from jsonb_array_elements(p_limites) x;
  if (select count(*) from tiendas_ruta t
      where t.id in (select (x->>'fila')::uuid from jsonb_array_elements(p_limites) x)
        and (t.ruta_id = v_ruta or exists (select 1 from excepciones_tiendas_ruta e
              where e.tienda_ruta_id = t.id and e.fecha = p_fecha and e.ruta_id_nuevo = v_ruta))) <> v_pedidas then
    raise exception 'Alguna de esas tiendas ya no sale por % ese día. Vuelve a abrir la ventana.', p_agrupacion;
  end if;

  insert into limites_dia (ruta_id, fecha, clave, ruta_nombre, limite, creado_por)
  select distinct on (t.clave) v_ruta, p_fecha, t.clave, p_agrupacion, (x->>'limite')::numeric, nullif(current_setting('salidas.usuario', true), '')
  from jsonb_array_elements(p_limites) x join tiendas_ruta t on t.id = (x->>'fila')::uuid
  order by t.clave;
  get diagnostics v_n = row_count;

  if v_n > 0 or v_antes > 0 then
    select string_agg(l.clave || ': ' || coalesce(l.limite::text, 'SIN LÍMITE'), ' · ' order by l.clave) into v_detalle
    from limites_dia l where l.ruta_id = v_ruta and l.fecha = p_fecha;
    perform _registrar_actividad('Bloqueos y cambios',
      case when v_n = 0 then 'Quitados límites de palets del día' else 'Límites de palets del día' end,
      p_fecha, p_agrupacion, p_agrupacion, null, coalesce(v_detalle, 'Vuelve a los límites de siempre'), null, v_dia);
  end if;
  return json_build_object('ok', true, 'tiendas', v_n);
end $f$;

do $m$
declare d text; n text;
begin
  insert into _respaldo_funciones (motivo, nombre, definicion)
  select 'limites_dia', p.proname, pg_get_functiondef(p.oid) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
  where s.nspname = 'public' and p.proname in ('get_conteo_dia_completo', 'get_mes_calendario');

  d := pg_get_functiondef('public.get_conteo_dia_completo(uuid,date)'::regprocedure);
  n := replace(d, E'  v_otras json := ''[]''::json;\nbegin', E'  v_otras json := ''[]''::json;\n  v_limites json := ''[]''::json;\nbegin');
  if n = d then raise exception 'ancla 1'; end if; d := n;
  n := replace(d, E'\n  return json_build_object(''conteo'', v_conteo,', E'\n  begin\n    select coalesce(json_agg(json_build_object(''agrupacion'', l.agrupacion, ''fila'', l.fila, ''limite'', l.limite, ''por'', l.por)), ''[]''::json) into v_limites from _limites_dia(p_fecha) l;\n  exception when others then\n    v_limites := ''[]''::json;\n  end;\n\n  return json_build_object(''conteo'', v_conteo,');
  if n = d then raise exception 'ancla 2'; end if; d := n;
  n := replace(d, '''otrasAgrupacion'', v_otras)', '''otrasAgrupacion'', v_otras, ''limitesDia'', v_limites)');
  if n = d then raise exception 'ancla 3'; end if;
  execute n;

  d := pg_get_functiondef('public.get_mes_calendario(text,uuid)'::regprocedure);
  n := replace(d, '(select count(*) from grupos_puntuales_dia gpx where gpx.fecha = d.fecha) as n', '(select count(*) from grupos_puntuales_dia gpx where gpx.fecha = d.fecha) + (select count(*) from limites_dia ldx where ldx.fecha = d.fecha) as n');
  if n = d then raise exception 'ancla 4'; end if;
  execute n;
end $m$;
commit;
