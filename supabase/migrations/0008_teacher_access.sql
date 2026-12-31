-- AIRSTARK · Evaluación solo para docentes autorizados
--
-- La autorización es student_profiles.is_teacher. La marca el administrador
-- (panel de Supabase o SQL); el usuario puede leerla pero no cambiarla: el
-- permiso de UPDATE de la migración 0007 es por columnas y no la incluye.
-- Elegir "Docente" como ciclo en el registro NO da acceso.
--
-- El flujo del estudiante (student_get_session, student_connect, student_answer,
-- student_disconnect) no cambia: responde sin necesitar esta autorización.

-- ── 1. Autorización ───────────────────────────────────────────────────────
alter table public.student_profiles
  add column if not exists is_teacher boolean not null default false;

comment on column public.student_profiles.is_teacher is
  'Docente autorizado por el administrador: da acceso al módulo de Evaluación.';

grant select (is_teacher) on public.student_profiles to authenticated;

create or replace function public.is_teacher()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.student_profiles p
     where p.user_id = (select auth.uid()) and p.is_teacher
  );
$$;

revoke all on function public.is_teacher() from public, anon;
grant execute on function public.is_teacher() to authenticated, service_role;

-- ── 2. Políticas restrictivas: se suman a las de "solo lo propio" ─────────
do $$
declare t text;
begin
  foreach t in array array['evaluations','questions','options','sessions',
                           'session_configs','session_students','student_answers'] loop
    execute format('drop policy if exists %I on public.%I', t || '_teacher_only', t);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
         using ((select public.is_teacher())) with check ((select public.is_teacher()))',
      t || '_teacher_only', t);
  end loop;
end $$;

-- ── 3. create_session_atomic es SECURITY DEFINER y se salta RLS ───────────
-- El trigger cubre esa función y cualquier otra que inserte en nombre de un usuario.
create or replace function public.require_teacher()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_teacher() then
    raise exception 'FORBIDDEN: se requiere una cuenta de docente autorizada'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.require_teacher() from public, anon, authenticated;

drop trigger if exists evaluations_require_teacher on public.evaluations;
create trigger evaluations_require_teacher
  before insert on public.evaluations
  for each row execute function public.require_teacher();

drop trigger if exists sessions_require_teacher on public.sessions;
create trigger sessions_require_teacher
  before insert on public.sessions
  for each row execute function public.require_teacher();
