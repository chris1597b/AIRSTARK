/**
 * features/auth/hooks/useSupabaseAuth.ts
 * Hook para integrar Supabase Auth con el store Zustand existente.
 *
 * RESPONSABILIDAD:
 *   - Escuchar cambios de estado de Supabase Auth
 *   - Sincronizar el usuario de Supabase con el store existente
 *   - Proveer funciones de login/logout unificadas
 *
 * COEXISTENCIA:
 *   - Compatible con el flujo Google GIS existente
 *   - El store Zustand sigue siendo la fuente de verdad para la UI
 *   - Supabase Auth es la fuente de verdad para auth.uid() (RLS)
 */

import { useEffect } from 'react';
import { onSupabaseAuthStateChange, mapSupabaseUserToAuthenticatedUser, signInWithGoogleSupabase, signOutSupabase, verifyEmailLink } from '../services/supabaseAuth.ts';
import { cleanCallbackUrl, emailLink, LINK_EXPIRED } from '../services/authCallback.ts';
import { isSupabaseConfigured } from '../../../services/supabaseClient.ts';
import { useAppStore } from '../../../store/useAppStore.ts';

export function useSupabaseAuth() {
  const setUser = useAppStore((s) => s.setUser);
  const setAuthenticated = useAppStore((s) => s.setAuthenticated);
  const setAuthChecking = useAppStore((s) => s.setAuthChecking);
  const setPasswordRecovery = useAppStore((s) => s.setPasswordRecovery);
  const setAuthNotice = useAppStore((s) => s.setAuthNotice);

  useEffect(() => {
    // Suscribirse a cambios de estado de Supabase Auth
    let verifyingLink = Boolean(emailLink) && isSupabaseConfigured;
    const unsubscribe = onSupabaseAuthStateChange(({ event, user }) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (user) {
        const mappedUser = mapSupabaseUserToAuthenticatedUser(user);
        setUser(mappedUser);
        setAuthenticated(true);
      } else {
        setUser(null);
        setAuthenticated(false);
      }
      if (event === 'INITIAL_SESSION') cleanCallbackUrl();
      if (!verifyingLink) setAuthChecking(false);
    });

    if (emailLink && verifyingLink) {
      verifyEmailLink(emailLink)
        .catch(() => setAuthNotice(LINK_EXPIRED))
        .finally(() => {
          verifyingLink = false;
          setAuthChecking(false);
        });
    }

    return unsubscribe;
  }, [setUser, setAuthenticated, setAuthChecking, setPasswordRecovery, setAuthNotice]);

  const loginWithGoogle = async () => {
    try {
      await signInWithGoogleSupabase();
    } catch (err: any) {
      // §29: nunca exponer el error técnico crudo; el llamador lo muestra.
      const raw = err?.message ?? '';
      if (/provider/i.test(raw) && /not (enabled|found|supported)/i.test(raw)) {
        throw new Error(
          'No se pudo iniciar sesión con Google: el proveedor no está habilitado en el servidor de autenticación.'
        );
      }
      throw new Error('No se pudo iniciar sesión con Google. Verifica tu conexión e inténtalo de nuevo.');
    }
  };

  const logout = async () => {
    await signOutSupabase();
    setUser(null);
    setAuthenticated(false);
  };

  return { loginWithGoogle, logout };
}
