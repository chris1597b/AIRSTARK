import { StateCreator } from 'zustand';
import { AuthenticatedUser } from '../../features/quiz/types/evaluation.ts';
import { supabase } from '../../services/supabaseClient.ts';
import { callbackNotice } from '../../features/auth/services/authCallback.ts';
import type { StudentProfile } from '../../features/auth/services/profileService.ts';

export interface AuthSlice {
  user: AuthenticatedUser | null;
  isAuthenticated: boolean;
  isAuthChecking: boolean;
  setUser: (user: AuthenticatedUser | null) => void;
  setAuthenticated: (isAuthenticated: boolean) => void;
  setAuthChecking: (isAuthChecking: boolean) => void;
  logout: () => void;
  checkAuthOnMount: () => void;
  /** Perfil académico; `learning_level` sirve para adaptar el contenido. */
  studentProfile: StudentProfile | null;
  setStudentProfile: (profile: StudentProfile | null) => void;
  /** El usuario llegó desde el enlace "restablecer contraseña". */
  passwordRecovery: boolean;
  setPasswordRecovery: (passwordRecovery: boolean) => void;
  /** Aviso para la pantalla de acceso (p. ej. enlace vencido). */
  authNotice: string | null;
  setAuthNotice: (notice: string | null) => void;
}

export const createAuthSlice: StateCreator<AuthSlice> = (set) => ({
  user: null,
  isAuthenticated: false,
  isAuthChecking: true,
  setUser: (user) => set({ user }),
  setAuthenticated: (isAuthenticated) => set({ isAuthenticated }),
  setAuthChecking: (isAuthChecking) => set({ isAuthChecking }),
  logout: () => set({ user: null, isAuthenticated: false, studentProfile: null, passwordRecovery: false, authNotice: null }),
  checkAuthOnMount: () => {
    // Con Supabase, useSupabaseAuth restaura la sesión (evento INITIAL_SESSION)
    // y apaga isAuthChecking. Sin Supabase no hay forma de identificarse.
    if (!supabase) set({ isAuthChecking: false });
  },
  studentProfile: null,
  setStudentProfile: (studentProfile) => set({ studentProfile }),
  passwordRecovery: false,
  setPasswordRecovery: (passwordRecovery) => set({ passwordRecovery }),
  authNotice: callbackNotice,
  setAuthNotice: (authNotice) => set({ authNotice }),
});
