-- AIRSTARK · Límite de consultas a la IA por usuario
--
-- /api/chat llama a consume_ai_quota() con el token del propio usuario, antes de
-- gastar una consulta en Gemini u OpenRouter. Al vivir aquí, el conteo es el
-- mismo para todas las instancias de Vercel. No hace falta la service_role.
--
-- Si un usuario invoca la función por su cuenta, solo gasta su propio cupo: los
-- límites están fijos dentro y el usuario sale de auth.uid().

-- ── 1. Tabla: una fila por usuario con sus consultas de la última hora ────
create table if not exists public.ai_usage (
  user_id  uuid          primary key references auth.users(id) on delete cascade,
  requests timestamptz[] not null default '{}'
);

comment on table public.ai_usage is
  'AIRSTARK: consultas a la IA de cada usuario en la última hora. Solo la usa consume_ai_quota().';

-- Sin políticas: nadie la lee ni la escribe directamente.
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- ── 2. Consumir una consulta ──────────────────────────────────────────────
-- Devuelve 0 si se permite (y la cuenta) o los segundos que faltan para poder
-- volver a consultar. Los límites se repiten en api/_lib/chatGuard.js, que los
-- aplica en memoria si esta función no responde: cámbialos en los dos sitios.
create or replace function public.consume_ai_quota()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_per_minute constant integer := 12;
  c_per_hour   constant integer := 120;
  v_user_id  uuid := auth.uid();
  v_requests timestamptz[];
  v_count    integer;
  v_now      timestamptz;
  v_free_at  timestamptz;
begin
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;

  insert into public.ai_usage (user_id) values (v_user_id) on conflict (user_id) do nothing;

  -- El bloqueo de la fila pone en cola las consultas simultáneas del usuario.
  select u.requests into v_requests from public.ai_usage u where u.user_id = v_user_id for update;
  v_now := clock_timestamp(); -- después de esperar el bloqueo, no al abrir la transacción

  v_requests := array(
    select t from unnest(v_requests) as t where t > v_now - interval '1 hour' order by t
  );
  v_count := cardinality(v_requests);

  -- La consulta número N hacia atrás marca cuándo se libera un hueco. Fuera de
  -- rango el array da null, y greatest() ignora los null.
  v_free_at := greatest(
    v_requests[v_count - c_per_minute + 1] + interval '1 minute',
    v_requests[v_count - c_per_hour + 1] + interval '1 hour'
  );
  if v_free_at > v_now then
    return ceil(extract(epoch from v_free_at - v_now))::integer;
  end if;

  update public.ai_usage set requests = v_requests || v_now where user_id = v_user_id;
  return 0;
end;
$$;

revoke all on function public.consume_ai_quota() from public, anon, authenticated;
grant execute on function public.consume_ai_quota() to authenticated;
