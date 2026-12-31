/**
 * features/auth/services/supabaseAuth.ts
 * Capa de autenticación Supabase con Google OAuth.
 *
 * RESPONSABILIDAD:
 *   - Iniciar el flujo OAuth de Google via Supabase Auth
 *   - Obtener el usuario autenticado de Supabase (auth.uid())
 *   - Cerrar sesión en Supabase
 *   - Escuchar cambios de estado de autenticación
 *
 * SEPARACIÓN DE RESPONSABILIDADES:
 *   - Google GIS (googleAuth.ts) → gestiona el botón visual de Google y sessionStorage
 *   - Supabase Auth (este archivo) → gestiona auth.uid() para RLS y sesión persistente
 *   - Los dos sistemas coexisten en Fase 1
 *   - En Fase 2 se unificarán completamente
 *
 * REGLA: auth.uid() de Supabase = fuente de verdad para ownership en RLS
 */

import { supabase, supabaseUrl, supabaseAnonKey, isSupabaseConfigured, requireSupabase } from '../../../services/supabaseClient.ts';
import type { AuthChangeEvent, User, Session } from '@supabase/supabase-js';
import type { AuthenticatedUser } from '../../quiz/types/evaluation.ts';
import type { EmailLink } from './authCallback.ts';
import { toProfileColumns, type StudentDetails } from './profileService.ts';

// ── Tipos ─────────────────────────────────────────────────────────────────────

export interface SupabaseAuthState {
  event: AuthChangeEvent;
  user: User | null;
  session: Session | null;
}

// ── Conversión de Supabase User → AuthenticatedUser (para el store existente) ──

export function mapSupabaseUserToAuthenticatedUser(user: User): AuthenticatedUser {
  return {
    id: user.id,                                          // UUID de Supabase (auth.uid())
    email: user.email ?? '',
    name: user.user_metadata?.['full_name'] ?? user.email ?? 'Usuario',
    picture: user.user_metadata?.['avatar_url'] ?? '',
    given_name: user.user_metadata?.['given_name'] ?? '',
    role: 'teacher',                                      // En esta fase todos son profesores
  };
}

// ── Configuración del servidor de auth (detección de providers) ─────────────

/**
 * Consulta la configuración pública del servidor de auth de Supabase
 * (endpoint /auth/v1/settings — público, no expone secretos).
 *
 * Preflight para el login: si el provider de Google está deshabilitado en el
 * dashboard de Supabase, signInWithOAuth construye la URL pero el navegador
 * puede no navegar nunca ni reportar error (spinner infinito). Con esta
 * consulta mostramos el problema real: es configuración del dashboard.
 */
export async function isGoogleProviderEnabled(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const settingsUrl = new URL('/auth/v1/settings', supabaseUrl).toString();
    const res = await fetch(settingsUrl, { headers: { apikey: supabaseAnonKey } });
    if (!res.ok) return true; // endpoint caído → no bloquear el flujo normal
    const settings = (await res.json()) as { external?: Record<string, boolean> };
    return settings?.external?.google !== false;
  } catch {
    return true; // fallo de red → dejar que signInWithOAuth siga su curso
  }
}

// ── Sign In con Google OAuth via Supabase ────────────────────────────────────

/**
 * Inicia el flujo OAuth de Google via Supabase.
 * Redirige al usuario a Google y luego de vuelta a la app.
 *
 * El callback URL debe estar configurado en Supabase Auth:
 *   Authentication > URL Configuration > Redirect URLs
 *   → http://localhost:5173 (desarrollo)
 *
 * En producción, agregar el dominio de producción.
 *
 * NOTA: esta función SOLO lanza el error de la llamada en sí. Si el provider
 * está deshabilitado en el dashboard, la redirección puede no ocurrir nunca;
 * el llamador (AuthScreen) es responsable de: (1) preflight con
 * isGoogleProviderEnabled() y (2) un watchdog que restaure el estado si en
 * unos segundos no hubo navegación.
 */
export async function signInWithGoogleSupabase(): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      // Solicitar datos del perfil de Google
      queryParams: {
        access_type: 'offline',
        prompt: 'select_account',
      },
    },
  });

  if (error) {
    throw new Error(`Error al iniciar sesión con Google: ${error.message}`);
  }
}

// ── Correo y contraseña ─────────────────────────────────────────────────────

/** Error con mensaje listo para mostrar; `code` es el código de Supabase Auth. */
export class AuthFlowError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
  }
}

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'El correo o la contraseña no son correctos.',
  email_not_confirmed: 'Falta confirmar tu correo.',
  user_already_exists: 'Ya existe una cuenta con este correo. Inicia sesión.',
  email_exists: 'Ya existe una cuenta con este correo. Inicia sesión.',
  weak_password: 'Esa contraseña es fácil de adivinar. Prueba con una más larga, con letras y números.',
  same_password: 'La nueva contraseña debe ser distinta de la anterior.',
  email_address_invalid: 'Ese correo no es válido. Revísalo.',
  email_address_not_authorized: 'Todavía no podemos enviar correos a esta dirección. Entra con Google por ahora.',
  over_email_send_rate_limit: 'Se enviaron demasiados correos. Espera unos minutos y vuelve a intentarlo.',
  over_request_rate_limit: 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.',
  signup_disabled: 'El registro está cerrado por el momento.',
};

/** §29: el detalle técnico va a la consola, nunca a la pantalla. */
function authFlowError(error: { message: string; code?: string }): AuthFlowError {
  console.error('[AIRSTARK] Error de autenticación:', error.code, error.message);
  return new AuthFlowError(
    AUTH_MESSAGES[error.code ?? ''] ?? 'No pudimos completar la operación. Revisa tu conexión e inténtalo de nuevo.',
    error.code,
  );
}

/**
 * Crea la cuenta. Los datos académicos viajan como metadatos y un trigger los
 * guarda en student_profiles. Devuelve true si falta confirmar el correo.
 */
export async function signUpWithEmail(email: string, password: string, details: StudentDetails): Promise<boolean> {
  const { data, error } = await requireSupabase().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: window.location.origin, data: toProfileColumns(details) },
  });
  if (error) throw authFlowError(error);
  return !data.session;
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const { error } = await requireSupabase().auth.signInWithPassword({ email, password });
  if (error) throw authFlowError(error);
}

export async function resendConfirmation(email: string): Promise<void> {
  const { error } = await requireSupabase().auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: window.location.origin },
  });
  if (error) throw authFlowError(error);
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });
  if (error) throw authFlowError(error);
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await requireSupabase().auth.updateUser({ password });
  if (error) throw authFlowError(error);
}

/** Canjea un enlace `?token_hash=…` de la plantilla de correo de AIRSTARK. */
export async function verifyEmailLink(link: EmailLink): Promise<void> {
  const { error } = await requireSupabase().auth.verifyOtp({ token_hash: link.tokenHash, type: link.type });
  if (error) throw authFlowError(error);
}

// ── Obtener sesión actual ────────────────────────────────────────────────────

/**
 * Retorna el usuario autenticado actual de Supabase.
 * IMPORTANTE: Usar getUser() en lugar de getSession() para verificación segura.
 */
export async function getSupabaseCurrentUser(): Promise<User | null> {
  if (!supabase) return null;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) {
    console.error('[AIRSTARK] Error al obtener usuario de Supabase:', error.message);
    return null;
  }
  return user;
}

/**
 * Retorna la sesión actual de Supabase (incluye access_token).
 * Usar solo cuando se necesite el token explícitamente.
 */
export async function getSupabaseSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}

// ── Sign Out ─────────────────────────────────────────────────────────────────

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error('[AIRSTARK] Error al cerrar sesión en Supabase:', error.message);
  }
}

// ── Listener de cambios de estado ────────────────────────────────────────────

/**
 * Suscribe a cambios de estado de autenticación de Supabase.
 * Devuelve una función para cancelar la suscripción.
 *
 * @param callback Se llama cuando cambia el estado de auth
 * @returns Función de cleanup para cancelar la suscripción
 */
export function onSupabaseAuthStateChange(
  callback: (state: SupabaseAuthState) => void
): () => void {
  if (!supabase) return () => {};
  const { data: { subscription } } = supabase.auth.onAuthStateChange(
    (event, session) => {
      callback({
        event,
        user: session?.user ?? null,
        session,
      });
    }
  );

  return () => subscription.unsubscribe();
}
