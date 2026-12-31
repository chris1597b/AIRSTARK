-- AIRSTARK · Perfil del estudiante
--
-- Una fila por usuario de auth.users, creada por trigger al registrarse:
--   · Registro con correo → la fila nace completa con los datos del formulario
--     (viajan en raw_user_meta_data).
--   · Google → la fila nace solo con nombre y correo; la app pide el resto antes
--     de dejar entrar.
-- El cliente NO inserta ni borra filas, y no puede escribir email, fecha de
-- consentimiento ni nivel: los calcula la base de datos.

-- ── 1. Tabla ──────────────────────────────────────────────────────────────
create table if not exists public.student_profiles (
  user_id             uuid        primary key references auth.users(id) on delete cascade,
  email               text,
  full_name           text        check (char_length(btrim(full_name)) between 2 and 120),
  university          text        check (char_length(btrim(university)) between 2 and 160),
  career              text        check (char_length(btrim(career)) between 2 and 80),
  study_cycle         text        check (study_cycle in (
                                    '1','2','3','4','5','6','7','8','9','10','11','12',
                                    'internado','egresado','docente')),
  -- Nivel para adaptar explicaciones. Derivado del ciclo: nunca se desincroniza.
  learning_level      text        generated always as (
                                    case
                                      when study_cycle is null then null
                                      when study_cycle in ('1','2','3','4') then 'basico'
                                      when study_cycle in ('5','6','7','8') then 'intermedio'
                                      else 'avanzado'
                                    end) stored,
  privacy_version     text        check (char_length(privacy_version) between 1 and 20),
  privacy_accepted_at timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

comment on table public.student_profiles is
  'AIRSTARK: datos académicos y consentimiento de privacidad de cada usuario.';

-- ── 2. updated_at y fecha de consentimiento, puestas por el servidor ──────
create or replace function public.student_profiles_stamp()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' or new.privacy_version is distinct from old.privacy_version then
    new.privacy_accepted_at := case when new.privacy_version is null then null else now() end;
  else
    new.privacy_accepted_at := old.privacy_accepted_at;
  end if;
  return new;
end;
$$;

drop trigger if exists student_profiles_stamp on public.student_profiles;
create trigger student_profiles_stamp
  before insert or update on public.student_profiles
  for each row execute function public.student_profiles_stamp();

-- ── 3. Alta automática y sincronización del correo ────────────────────────
create or replace function public.handle_new_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  begin
    insert into public.student_profiles
      (user_id, email, full_name, university, career, study_cycle, privacy_version)
    values (
      new.id,
      new.email,
      nullif(btrim(coalesce(m->>'full_name', m->>'name')), ''),
      nullif(btrim(m->>'university'), ''),
      nullif(btrim(m->>'career'), ''),
      m->>'study_cycle',
      m->>'privacy_version'
    )
    on conflict (user_id) do nothing;
  exception when check_violation then
    -- Los metadatos los escribe el cliente: si no son válidos, el registro no
    -- falla; la app pedirá los datos en el primer ingreso.
    insert into public.student_profiles (user_id, email)
    values (new.id, new.email)
    on conflict (user_id) do nothing;
  end;
  return new;
end;
$$;

create or replace function public.sync_student_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.student_profiles set email = new.email where user_id = new.id;
  return new;
end;
$$;

revoke all on function public.student_profiles_stamp() from public, anon, authenticated;
revoke all on function public.handle_new_student()     from public, anon, authenticated;
revoke all on function public.sync_student_email()     from public, anon, authenticated;

drop trigger if exists on_auth_user_created_student on auth.users;
create trigger on_auth_user_created_student
  after insert on auth.users
  for each row execute function public.handle_new_student();

drop trigger if exists on_auth_user_email_changed_student on auth.users;
create trigger on_auth_user_email_changed_student
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.sync_student_email();

-- ── 4. Usuarios que ya existían ───────────────────────────────────────────
insert into public.student_profiles (user_id, email, full_name)
select u.id, u.email,
       case when char_length(btrim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name')))
                 between 2 and 120
            then btrim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name')) end
from auth.users u
on conflict (user_id) do nothing;

-- ── 5. RLS y permisos por columna ─────────────────────────────────────────
alter table public.student_profiles enable row level security;

revoke all on public.student_profiles from anon, authenticated;
grant select on public.student_profiles to authenticated;
grant update (full_name, university, career, study_cycle, privacy_version)
  on public.student_profiles to authenticated;

drop policy if exists student_profiles_select on public.student_profiles;
create policy student_profiles_select on public.student_profiles
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists student_profiles_update on public.student_profiles;
create policy student_profiles_update on public.student_profiles
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
