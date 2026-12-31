/**
 * Lee, una sola vez al cargar la página, lo que traen los enlaces de correo y el
 * regreso de Google en la URL. Se evalúa al importar, antes de que Supabase
 * limpie la dirección.
 */
import type { EmailOtpType } from '@supabase/supabase-js';

export interface EmailLink {
  tokenHash: string;
  type: EmailOtpType;
}

const params = new URLSearchParams(window.location.search);
new URLSearchParams(window.location.hash.slice(1)).forEach((value, key) => {
  if (!params.has(key)) params.set(key, value);
});

const tokenHash = params.get('token_hash');
const errorCode = params.get('error_code') ?? params.get('error');

/** Enlace `?token_hash=…&type=…`: funciona desde cualquier dispositivo. */
export const emailLink: EmailLink | null = tokenHash
  ? { tokenHash, type: (params.get('type') ?? 'email') as EmailOtpType }
  : null;

export const LINK_EXPIRED =
  'Ese enlace ya se usó o venció. Inicia sesión o pide uno nuevo desde aquí.';

/** Aviso para mostrar en la pantalla de acceso si el regreso no abrió sesión. */
export const callbackNotice: string | null = errorCode
  ? errorCode === 'otp_expired'
    ? LINK_EXPIRED
    : 'No se completó el acceso. Inténtalo de nuevo.'
  : params.has('code')
    // Un ?code= solo se puede canjear en el navegador que lo pidió.
    ? 'Abriste el enlace en otro navegador o dispositivo. Si era para confirmar tu correo, ya quedó confirmado: inicia sesión con tu contraseña.'
    : null;

export function cleanCallbackUrl(): void {
  if (emailLink || callbackNotice) window.history.replaceState(null, '', window.location.pathname);
}
