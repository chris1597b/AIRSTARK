/**
 * Progreso de la ruta integrada.
 *
 * Escribe en las tablas `learning_progress`, `learning_reviews` y
 * `learning_events` de Supabase, creadas aparte del módulo de Evaluación: este
 * servicio no lee ni escribe ninguna de sus tablas.
 *
 * Si el estudiante entra como invitado o Supabase no está configurado, todo se
 * guarda en el navegador con la misma forma de datos, y nada se pierde.
 */

import { supabase } from '../../../services/supabaseClient.ts';
import { newItem, next, streakFrom, type ReviewItem } from '../engine/review.ts';

const KEY = 'airstark.learning.v1';

export interface OrganProgress {
  organId: string;
  stagesDone: string[];
  casesDone: string[];
  scenariosDone: string[];
  structuresSeen: string[];
  seconds: number;
  correct: number;
  attempts: number;
  lastStage: string | null;
  updatedAt: string;
}

interface LocalState {
  progress: Record<string, OrganProgress>;
  reviews: Record<string, ReviewItem>;
  days: string[];
}

const empty = (organId: string): OrganProgress => ({
  organId, stagesDone: [], casesDone: [], scenariosDone: [], structuresSeen: [],
  seconds: 0, correct: 0, attempts: 0, lastStage: null, updatedAt: new Date().toISOString(),
});

function readLocal(): LocalState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { progress: {}, reviews: {}, days: [], ...JSON.parse(raw) };
  } catch { /* almacenamiento no disponible */ }
  return { progress: {}, reviews: {}, days: [] };
}

function writeLocal(s: LocalState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch { /* cuota llena o modo privado: el progreso se mantiene en memoria */ }
}

let userId: string | null = null;
let checked = false;

/** Id del estudiante si hay sesión de Supabase; null en modo invitado. */
async function uid(): Promise<string | null> {
  if (checked) return userId;
  checked = true;
  if (!supabase) return (userId = null);
  try {
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    userId = null;
  }
  return userId;
}

export function resetAuthCache() {
  checked = false;
  userId = null;
}

const uniq = (a: string[]) => [...new Set(a)];

const fromRow = (r: any): OrganProgress => ({
  organId: r.organ_id,
  stagesDone: r.stages_done ?? [],
  casesDone: r.cases_done ?? [],
  scenariosDone: r.scenarios_done ?? [],
  structuresSeen: r.structures_seen ?? [],
  seconds: r.seconds ?? 0,
  correct: r.correct ?? 0,
  attempts: r.attempts ?? 0,
  lastStage: r.last_stage ?? null,
  updatedAt: r.updated_at ?? new Date().toISOString(),
});

export async function loadProgress(): Promise<Record<string, OrganProgress>> {
  const id = await uid();
  const local = readLocal().progress;
  if (!id || !supabase) return local;
  try {
    const { data, error } = await supabase.from('learning_progress').select('*').eq('user_id', id);
    if (error) throw error;
    const out: Record<string, OrganProgress> = { ...local };
    for (const row of data ?? []) out[row.organ_id] = fromRow(row);
    return out;
  } catch (e) {
    console.warn('[AIRSTARK] Progreso desde el navegador:', (e as Error).message);
    return local;
  }
}

export interface ProgressPatch {
  stage?: string;
  caseId?: string;
  scenarioId?: string;
  structure?: string;
  seconds?: number;
  correct?: number;
  attempts?: number;
}

export async function saveProgress(organId: string, patch: ProgressPatch): Promise<OrganProgress> {
  const state = readLocal();
  const prev = state.progress[organId] ?? empty(organId);
  const merged: OrganProgress = {
    ...prev,
    stagesDone: patch.stage ? uniq([...prev.stagesDone, patch.stage]) : prev.stagesDone,
    casesDone: patch.caseId ? uniq([...prev.casesDone, patch.caseId]) : prev.casesDone,
    scenariosDone: patch.scenarioId ? uniq([...prev.scenariosDone, patch.scenarioId]) : prev.scenariosDone,
    structuresSeen: patch.structure ? uniq([...prev.structuresSeen, patch.structure]) : prev.structuresSeen,
    seconds: prev.seconds + (patch.seconds ?? 0),
    correct: prev.correct + (patch.correct ?? 0),
    attempts: prev.attempts + (patch.attempts ?? 0),
    lastStage: patch.stage ?? prev.lastStage,
    updatedAt: new Date().toISOString(),
  };
  state.progress[organId] = merged;
  const today = new Date().toISOString().slice(0, 10);
  if (!state.days.includes(today)) state.days = [...state.days, today].slice(-400);
  writeLocal(state);

  const id = await uid();
  if (id && supabase) {
    try {
      await supabase.from('learning_progress').upsert({
        user_id: id,
        organ_id: organId,
        stages_done: merged.stagesDone,
        cases_done: merged.casesDone,
        scenarios_done: merged.scenariosDone,
        structures_seen: merged.structuresSeen,
        seconds: merged.seconds,
        correct: merged.correct,
        attempts: merged.attempts,
        last_stage: merged.lastStage,
      }, { onConflict: 'user_id,organ_id' });
      if (patch.stage) {
        await supabase.from('learning_events').insert({ user_id: id, organ_id: organId, kind: patch.stage, payload: patch as any });
      }
    } catch (e) {
      console.warn('[AIRSTARK] El progreso quedó en el navegador:', (e as Error).message);
    }
  }
  return merged;
}

/* ── Repaso espaciado ── */

const reviewFromRow = (r: any): ReviewItem => ({
  itemId: r.item_id, organId: r.organ_id, axis: r.axis, box: r.box,
  dueAt: r.due_at, reps: r.reps, lapses: r.lapses, lastOk: r.last_ok,
});

export async function loadReviews(): Promise<Record<string, ReviewItem>> {
  const id = await uid();
  const local = readLocal().reviews;
  if (!id || !supabase) return local;
  try {
    const { data, error } = await supabase.from('learning_reviews').select('*').eq('user_id', id);
    if (error) throw error;
    const out: Record<string, ReviewItem> = { ...local };
    for (const row of data ?? []) out[row.item_id] = reviewFromRow(row);
    return out;
  } catch {
    return local;
  }
}

export async function gradeReview(itemId: string, organId: string, axis: string, ok: boolean): Promise<ReviewItem> {
  const state = readLocal();
  const prev = state.reviews[itemId] ?? newItem(itemId, organId, axis);
  const updated = next(prev, ok);
  state.reviews[itemId] = updated;
  writeLocal(state);

  const id = await uid();
  if (id && supabase) {
    try {
      await supabase.from('learning_reviews').upsert({
        user_id: id, item_id: itemId, organ_id: organId, axis: updated.axis,
        box: updated.box, due_at: updated.dueAt, reps: updated.reps,
        lapses: updated.lapses, last_ok: updated.lastOk,
      }, { onConflict: 'user_id,item_id' });
    } catch { /* queda en el navegador */ }
  }
  return updated;
}

/** Programa un ítem para mañana sin contarlo como repaso hecho (p. ej. un paso fallado en un caso). */
export async function scheduleReview(itemId: string, organId: string, axis: string) {
  const state = readLocal();
  if (state.reviews[itemId]) return;
  state.reviews[itemId] = newItem(itemId, organId, axis, Date.now() + 86_400_000);
  writeLocal(state);
  const id = await uid();
  if (id && supabase) {
    try {
      await supabase.from('learning_reviews').upsert({
        user_id: id, item_id: itemId, organ_id: organId, axis,
        box: 0, due_at: state.reviews[itemId].dueAt, reps: 0, lapses: 0, last_ok: null,
      }, { onConflict: 'user_id,item_id' });
    } catch { /* queda en el navegador */ }
  }
}

export async function loadStreak(): Promise<number> {
  const local = readLocal().days;
  const id = await uid();
  if (!id || !supabase) return streakFrom(local);
  try {
    const since = new Date(Date.now() - 120 * 86_400_000).toISOString();
    const { data } = await supabase.from('learning_events')
      .select('created_at').eq('user_id', id).gte('created_at', since)
      .order('created_at', { ascending: false }).limit(1000);
    return streakFrom([...(data ?? []).map((r: any) => r.created_at), ...local]);
  } catch {
    return streakFrom(local);
  }
}
