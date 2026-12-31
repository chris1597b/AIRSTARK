/**
 * Perfil del estudiante (tabla student_profiles, migración 0007).
 *
 * La fila la crea un trigger al registrarse; aquí solo se lee y se actualiza.
 * RLS limita cada usuario a su propia fila.
 */
import { requireSupabase } from '../../../services/supabaseClient.ts';
import { PRIVACY_VERSION } from '../data/studentOptions.ts';

export type LearningLevel = 'basico' | 'intermedio' | 'avanzado';

export interface StudentProfile {
  user_id: string;
  email: string | null;
  full_name: string | null;
  university: string | null;
  career: string | null;
  study_cycle: string | null;
  /** Lo calcula la base de datos a partir del ciclo. */
  learning_level: LearningLevel | null;
  privacy_version: string | null;
  /** Autorización que solo marca el administrador; la base de datos también la exige. */
  is_teacher: boolean;
}

export interface StudentDetails {
  fullName: string;
  university: string;
  career: string;
  studyCycle: string;
}

export const EMPTY_DETAILS: StudentDetails = { fullName: '', university: '', career: '', studyCycle: '' };

const COLUMNS = 'user_id,email,full_name,university,career,study_cycle,learning_level,privacy_version,is_teacher';
const CACHE_KEY = 'airstark_student_profile';

/** Datos en el formato de columnas: sirve para el UPDATE y para los metadatos del registro. */
export const toProfileColumns = (d: StudentDetails) => ({
  full_name: d.fullName.trim(),
  university: d.university.trim(),
  career: d.career.trim(),
  study_cycle: d.studyCycle,
  privacy_version: PRIVACY_VERSION,
});

export const toDetails = (p: StudentProfile): StudentDetails => ({
  fullName: p.full_name ?? '',
  university: p.university ?? '',
  career: p.career ?? '',
  studyCycle: p.study_cycle ?? '',
});

export const isProfileComplete = (p: StudentProfile): boolean =>
  Boolean(p.full_name && p.university && p.career && p.study_cycle && p.privacy_version === PRIVACY_VERSION);

function readCache(userId: string): StudentProfile | null {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as StudentProfile | null;
    return cached?.user_id === userId ? cached : null;
  } catch {
    return null;
  }
}

function writeCache(profile: StudentProfile): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(profile));
  } catch { /* almacenamiento lleno o bloqueado: solo se pierde el respaldo sin conexión */ }
}

export function clearProfileCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch { /* sin almacenamiento no hay nada que limpiar */ }
}

/** Lee el perfil. Si no hay conexión, usa la última copia de este mismo usuario. */
export async function fetchProfile(userId: string): Promise<StudentProfile> {
  const { data, error } = await requireSupabase()
    .from('student_profiles')
    .select(COLUMNS)
    .eq('user_id', userId)
    .single();

  if (error) {
    console.error('[AIRSTARK] No se pudo leer el perfil:', error.message);
    const cached = readCache(userId);
    if (cached) return cached;
    throw new Error('No pudimos cargar tu perfil. Revisa tu conexión e inténtalo de nuevo.');
  }
  const profile = data as StudentProfile;
  writeCache(profile);
  return profile;
}

export async function saveProfile(userId: string, details: StudentDetails): Promise<StudentProfile> {
  const { data, error } = await requireSupabase()
    .from('student_profiles')
    .update(toProfileColumns(details))
    .eq('user_id', userId)
    .select(COLUMNS)
    .single();

  if (error) {
    console.error('[AIRSTARK] No se pudo guardar el perfil:', error.message);
    throw new Error('No pudimos guardar tus datos. Revisa tu conexión e inténtalo de nuevo.');
  }
  const profile = data as StudentProfile;
  writeCache(profile);
  return profile;
}
