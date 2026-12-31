import React, { useState, useEffect, useCallback } from 'react';
import { ErrorBoundary } from './shared/ui/ErrorBoundary.tsx';
import { LoadingScreen } from './shared/ui/LoadingScreen.tsx';
import { usePreload } from './shared/hooks/usePreload.ts';
import { AppMode } from './shared/types/index.ts';
import { Evaluation } from './features/quiz/components/Evaluation.tsx';
import { AnatomyModule } from './features/anatomy/AnatomyModule.tsx';
import { HomeModule } from './features/home/HomeModule.tsx';
import type { Stage } from './features/learning/index.ts';
import { resetAuthCache } from './features/learning/services/progressService.ts';
import { AuthScreen } from './features/auth/components/AuthScreen.tsx';
import { AuthLayout, CardTitle } from './features/auth/components/AuthLayout.tsx';
import { NewPasswordForm } from './features/auth/components/NewPasswordForm.tsx';
import { ProfileDialog } from './features/auth/components/ProfileDialog.tsx';
import { ProfileForm } from './features/auth/components/ProfileForm.tsx';
import { LinkButton, Notice, PrimaryButton } from './features/auth/components/ui.tsx';
import { useStudentProfile } from './features/auth/hooks/useStudentProfile.ts';
import { clearProfileCache, isProfileComplete } from './features/auth/services/profileService.ts';
import { signOut } from './features/auth/services/googleAuth.ts';
import { logout } from './features/quiz/services/evaluationApi.ts';
import { useAppStore } from './store/useAppStore.ts';
import { useSupabaseAuth } from './features/auth/hooks/useSupabaseAuth.ts';
import "./index.css";

// Extend JSX for model-viewer
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        src?: string;
        ar?: boolean;
        'ar-modes'?: string;
        'camera-controls'?: boolean;
        'disable-pan'?: boolean;
        'camera-orbit'?: string;
        'camera-target'?: string;
        'tone-mapping'?: string;
        'shadow-intensity'?: string;
        autoplay?: boolean;
        exposure?: string;
        onError?: () => void;
        [key: string]: any;
      };
    }
  }
}

const App: React.FC = () => {
  const mode = useAppStore((s) => s.mode);
  const setMode = useAppStore((s) => s.setMode);

  // Auth State
  const currentUser = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthChecking = useAppStore((s) => s.isAuthChecking);

  const passwordRecovery = useAppStore((s) => s.passwordRecovery);
  const setPasswordRecovery = useAppStore((s) => s.setPasswordRecovery);
  const logoutAction = useAppStore((s) => s.logout);
  const checkAuthOnMount = useAppStore((s) => s.checkAuthOnMount);

  // Supabase Auth
  const { logout: supabaseLogout } = useSupabaseAuth();

  // Se entra a la app con sesión (correo confirmado o Google) y perfil completo.
  const { profile, setProfile, error: profileError, retry: retryProfile } = useStudentProfile(currentUser?.id ?? null);
  const canEnter = isAuthenticated && !passwordRecovery && profile !== null && isProfileComplete(profile);
  const [showProfile, setShowProfile] = useState(false);

  // Al ingresar, la pantalla de carga cubre la app hasta tener los modelos 3D y los datos de Inicio.
  const preload = usePreload(canEnter);
  const [homeReady, setHomeReady] = useState(false);
  const [skipLoading, setSkipLoading] = useState(false);
  const handleHomeReady = useCallback(() => setHomeReady(true), []);
  const entered = skipLoading || (preload.ready && homeReady);

  const initFeatureSupport = useAppStore((s) => s.initFeatureSupport);

  // Órgano con el que abrir la ruta integrada al entrar al módulo de Anatomía.
  const [startRoute, setStartRoute] = useState<{ organId: string; stage?: Stage } | null>(null);

  const openRoute = useCallback((organId: string, stage?: Stage) => {
    setStartRoute({ organId, stage });
    setMode(AppMode.ANATOMY);
  }, [setMode]);

  // Sin sesión se limpia todo: el siguiente ingreso empieza en Inicio, con su propia carga y sus datos.
  useEffect(() => {
    if (canEnter) return;
    setHomeReady(false);
    setSkipLoading(false);
    setStartRoute(null);
    setMode(AppMode.HOME);
    resetAuthCache();
  }, [canEnter, setMode]);

  // Restore session & detect feature support on mount
  useEffect(() => {
    checkAuthOnMount();
    initFeatureSupport();
  }, [checkAuthOnMount, initFeatureSupport]);

  const handleLogout = async () => {
    signOut(currentUser?.email);
    clearProfileCache();
    setShowProfile(false);
    logoutAction();
    await logout();
    await supabaseLogout();
  };

  if (isAuthChecking) {
    return <LoadingScreen progress={4} ready={false} />;
  }

  if (!isAuthenticated) {
    return <AuthScreen />;
  }

  if (passwordRecovery) {
    return (
      <AuthLayout>
        <CardTitle title="Crea una contraseña nueva">{currentUser?.email}</CardTitle>
        <NewPasswordForm onDone={() => setPasswordRecovery(false)} />
      </AuthLayout>
    );
  }

  if (!profile) {
    if (!profileError) return <LoadingScreen progress={8} ready={false} />;
    return (
      <AuthLayout>
        <div className="space-y-4 text-center">
          <Notice tone="error">{profileError}</Notice>
          <PrimaryButton type="button" onClick={retryProfile}>Reintentar</PrimaryButton>
          <LinkButton onClick={handleLogout}>Cerrar sesión</LinkButton>
        </div>
      </AuthLayout>
    );
  }

  if (!canEnter) {
    return (
      <AuthLayout wide>
        <CardTitle title="Completa tu perfil">
          Con tu ciclo adaptaremos las explicaciones a tu nivel. Entraste como {currentUser?.email}.{' '}
          <LinkButton onClick={handleLogout}>Usar otra cuenta</LinkButton>
        </CardTitle>
        <ProfileForm profile={profile} submitLabel="Entrar a AIRSTARK" onSaved={setProfile} />
      </AuthLayout>
    );
  }

  // Evaluación es solo para docentes autorizados; los demás vuelven a Inicio.
  const activeMode = mode === AppMode.EVALUATION && !profile.is_teacher ? AppMode.HOME : mode;

  return (
    <>
      <div className="relative w-screen h-screen bg-black overflow-hidden font-sans" inert={!entered}>

        {activeMode === AppMode.EVALUATION && <Evaluation onExit={() => setMode(AppMode.HOME)} />}

        {mode === AppMode.ANATOMY && (
          <AnatomyModule
            mode={mode}
            setMode={setMode}
            startRoute={startRoute}
            onRouteOpened={() => setStartRoute(null)}
          />
        )}

        {activeMode === AppMode.HOME && (
          <ErrorBoundary label="Inicio">
            <HomeModule mode={activeMode} setMode={setMode} onOpenRoute={openRoute} userName={profile.full_name} onOpenProfile={() => setShowProfile(true)} onReady={handleHomeReady} />
          </ErrorBoundary>
        )}

        {showProfile && (
          <ProfileDialog
            profile={profile}
            onSaved={setProfile}
            onClose={() => setShowProfile(false)}
            onLogout={handleLogout}
          />
        )}

      </div>

      <LoadingScreen
        progress={10 + preload.progress * 0.8 + (homeReady ? 9 : 0)}
        ready={entered}
        error={preload.error}
        onRetry={preload.retry}
        onSkip={() => setSkipLoading(true)}
      />
    </>
  );
};

export default App;
