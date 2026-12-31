-- AIRSTARK · Ruta integrada por órgano (Estructura → Función → Clínica → Repaso)
--
-- Aplicada en el proyecto iuswvraqdbbvvznhlxla el 2026-12-31.
-- Tablas NUEVAS y aisladas del módulo de Evaluación docente: nada de lo
-- existente (evaluations, questions, options, sessions, session_configs,
-- session_students, student_answers, student_rate_hits, models_3d) se modifica
-- ni se referencia. Cada fila se llava por auth.uid().

-- ── 1. Progreso por órgano ────────────────────────────────────────────────
create table if not exists public.learning_progress (
  user_id        uuid        not null references auth.users(id) on delete cascade,
  organ_id       text        not null,
  stages_done    text[]      not null default '{}',
  cases_done     text[]      not null default '{}',
  scenarios_done text[]      not null default '{}',
  structures_seen text[]     not null default '{}',
  seconds        integer     not null default 0 check (seconds >= 0),
  correct        integer     not null default 0 check (correct >= 0),
  attempts       integer     not null default 0 check (attempts >= 0),
  last_stage     text,
  updated_at     timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  primary key (user_id, organ_id)
);

comment on table public.learning_progress is
  'AIRSTARK ruta integrada: avance del estudiante por órgano. Independiente del módulo de Evaluación.';

-- ── 2. Repaso espaciado (cajas 0-4 = 1, 3, 7, 16 y 35 días) ───────────────
create table if not exists public.learning_reviews (
  user_id    uuid        not null references auth.users(id) on delete cascade,
  item_id    text        not null,
  organ_id   text        not null,
  axis       text        not null default 'Función',
  box        smallint    not null default 0 check (box between 0 and 4),
  due_at     timestamptz not null default now(),
  reps       integer     not null default 0 check (reps >= 0),
  lapses     integer     not null default 0 check (lapses >= 0),
  last_ok    boolean,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create index if not exists learning_reviews_due_idx
  on public.learning_reviews (user_id, due_at);

comment on table public.learning_reviews is
  'AIRSTARK ruta integrada: cola de repaso espaciado.';

-- ── 3. Bitácora de actividad (racha y analítica) ──────────────────────────
create table if not exists public.learning_events (
  id         bigserial   primary key,
  user_id    uuid        not null references auth.users(id) on delete cascade,
  organ_id   text,
  kind       text        not null,
  payload    jsonb       not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists learning_events_user_idx
  on public.learning_events (user_id, created_at desc);

comment on table public.learning_events is
  'AIRSTARK ruta integrada: bitácora de eventos de estudio.';

-- ── 4. updated_at automático ──────────────────────────────────────────────
create or replace function public.learning_touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists learning_progress_touch on public.learning_progress;
create trigger learning_progress_touch
  before update on public.learning_progress
  for each row execute function public.learning_touch_updated_at();

drop trigger if exists learning_reviews_touch on public.learning_reviews;
create trigger learning_reviews_touch
  before update on public.learning_reviews
  for each row execute function public.learning_touch_updated_at();

-- ── 5. RLS: cada estudiante, solo sus filas ───────────────────────────────
alter table public.learning_progress enable row level security;
alter table public.learning_reviews  enable row level security;
alter table public.learning_events   enable row level security;

drop policy if exists learning_progress_select on public.learning_progress;
create policy learning_progress_select on public.learning_progress
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists learning_progress_insert on public.learning_progress;
create policy learning_progress_insert on public.learning_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists learning_progress_update on public.learning_progress;
create policy learning_progress_update on public.learning_progress
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists learning_progress_delete on public.learning_progress;
create policy learning_progress_delete on public.learning_progress
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists learning_reviews_select on public.learning_reviews;
create policy learning_reviews_select on public.learning_reviews
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists learning_reviews_insert on public.learning_reviews;
create policy learning_reviews_insert on public.learning_reviews
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists learning_reviews_update on public.learning_reviews;
create policy learning_reviews_update on public.learning_reviews
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists learning_reviews_delete on public.learning_reviews;
create policy learning_reviews_delete on public.learning_reviews
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists learning_events_select on public.learning_events;
create policy learning_events_select on public.learning_events
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists learning_events_insert on public.learning_events;
create policy learning_events_insert on public.learning_events
  for insert to authenticated with check ((select auth.uid()) = user_id);
