import React, { useEffect, useRef, useState } from 'react';
import { PASSWORD_MIN } from '../data/studentOptions.ts';
import { EMPTY_DETAILS } from '../services/profileService.ts';
import {
  AuthFlowError, isGoogleProviderEnabled, resendConfirmation, sendPasswordReset,
  signInWithEmail, signInWithGoogleSupabase, signUpWithEmail,
} from '../services/supabaseAuth.ts';
import { isSupabaseConfigured } from '../../../services/supabaseClient.ts';
import { useAppStore } from '../../../store/useAppStore.ts';
import { AuthLayout, CardTitle } from './AuthLayout.tsx';
import { PrivacyConsent } from './PrivacyConsent.tsx';
import { AcademicFields, NameField } from './StudentFields.tsx';
import { LinkButton, Notice, PasswordField, PrimaryButton, TextField } from './ui.tsx';

type View = 'signup' | 'signin' | 'forgot' | 'confirm-sent' | 'reset-sent';

const RESEND_WAIT_S = 60;

const GoogleLogo = () => (
  <svg className="h-6 w-6 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 32 47 24.6z" />
    <path fill="#FBBC05" d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-8-6.2C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.9-6.2z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" />
  </svg>
);

/** Primera pantalla de AIRSTARK: inicio de sesión, registro y recuperación. */
export const AuthScreen: React.FC = () => {
  const authNotice = useAppStore((s) => s.authNotice);
  const setAuthNotice = useAppStore((s) => s.setAuthNotice);

  const [view, setView] = useState<View>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState<'form' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const googleTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(googleTimer.current), []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendIn]);

  const go = (next: View) => {
    setView(next);
    setError(null);
    setAuthNotice(null);
  };

  /** Ejecuta una acción de auth con estado de espera y mensaje de error. */
  const run = async (action: () => Promise<void>) => {
    setBusy('form');
    setError(null);
    setAuthNotice(null);
    try {
      await action();
    } catch (err) {
      if (err instanceof AuthFlowError && err.code === 'email_not_confirmed') go('confirm-sent');
      else setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (view === 'signup') {
        // Si no hace falta confirmar, la sesión ya está abierta y App avanza sola.
        if (await signUpWithEmail(email, password, details)) {
          go('confirm-sent');
          setResendIn(RESEND_WAIT_S);
        }
      } else if (view === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await sendPasswordReset(email);
        go('reset-sent');
      }
    });
  };

  const resend = () => run(async () => {
    await resendConfirmation(email);
    setResendIn(RESEND_WAIT_S);
    setAuthNotice('Listo, te enviamos otro correo.');
  });

  const continueWithGoogle = async () => {
    setBusy('google');
    setError(null);
    const fail = (message: string) => { setError(message); setBusy(null); };
    try {
      // Si Google está apagado en Supabase, la redirección nunca ocurre: se avisa antes.
      if (!(await isGoogleProviderEnabled())) {
        fail('El acceso con Google no está disponible por ahora. Usa tu correo.');
        return;
      }
      await signInWithGoogleSupabase();
      // Si en 8 s no hubo navegación, se libera el botón.
      googleTimer.current = window.setTimeout(
        () => fail('No se pudo abrir Google. Revisa tu conexión e inténtalo de nuevo.'), 8000);
    } catch (err) {
      console.error('[AIRSTARK] Error al iniciar con Google:', err);
      fail('No se pudo iniciar sesión con Google. Inténtalo de nuevo.');
    }
  };

  const messages = (
    <>
      {!isSupabaseConfigured && (
        <Notice tone="error">
          El acceso no está configurado: faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el entorno.
        </Notice>
      )}
      {authNotice && <Notice tone="info">{authNotice}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
    </>
  );

  const emailField = (
    <TextField
      label="Correo electrónico"
      placeholder="Correo electrónico"
      type="email"
      autoComplete="email"
      required
      value={email}
      onChange={setEmail}
    />
  );

  if (view === 'confirm-sent') {
    return (
      <AuthLayout>
        <CardTitle title="Confirma tu correo" />
        <div className="space-y-4 text-[15px] leading-relaxed text-gray-300">
          <p className="m-0">
            Para entrar, abre el enlace que enviamos a <strong className="break-all text-white">{email}</strong>. Si no
            lo ves, revisa la carpeta de spam.
          </p>
          {messages}
          <PrimaryButton type="button" busy={busy === 'form'} disabled={resendIn > 0} onClick={resend}>
            {resendIn > 0 ? `Reenviar en ${resendIn} s` : 'Reenviar correo'}
          </PrimaryButton>
          <p className="m-0 text-center text-[14px]">
            ¿Ya lo confirmaste o ya tenías cuenta? <LinkButton onClick={() => go('signin')}>Iniciar sesión</LinkButton>
            <br />
            ¿Correo equivocado? <LinkButton onClick={() => go('signup')}>Corregir datos</LinkButton>
          </p>
        </div>
      </AuthLayout>
    );
  }

  if (view === 'reset-sent') {
    return (
      <AuthLayout>
        <CardTitle title="Revisa tu correo" />
        <div className="space-y-4 text-[15px] leading-relaxed text-gray-300">
          <p className="m-0">
            Si hay una cuenta con <strong className="break-all text-white">{email}</strong>, te llegará un enlace para
            crear una contraseña nueva.
          </p>
          <LinkButton onClick={() => go('signin')}>Volver a iniciar sesión</LinkButton>
        </div>
      </AuthLayout>
    );
  }

  if (view === 'forgot') {
    return (
      <AuthLayout>
        <CardTitle title="Recupera tu acceso">Te enviaremos un enlace para crear una contraseña nueva.</CardTitle>
        <form onSubmit={submit} className="space-y-4">
          {emailField}
          {messages}
          <PrimaryButton type="submit" busy={busy === 'form'} disabled={!isSupabaseConfigured}>Enviar enlace</PrimaryButton>
          <p className="m-0 text-center text-[14px]">
            <LinkButton onClick={() => go('signin')}>Volver a iniciar sesión</LinkButton>
          </p>
        </form>
      </AuthLayout>
    );
  }

  const isSignup = view === 'signup';
  return (
    <AuthLayout
      wide={isSignup}
      intro={isSignup ? undefined : 'Explora la anatomía en 3D con IA generativa, control gestual y casos clínicos.'}
    >
      {isSignup && (
        <CardTitle title="Crea tu cuenta">
          ¿Ya tienes una cuenta? <LinkButton onClick={() => go('signin')}>Iniciar sesión</LinkButton>
        </CardTitle>
      )}

      <button
        type="button"
        onClick={continueWithGoogle}
        disabled={busy !== null || !isSupabaseConfigured}
        className="flex w-full items-center justify-center gap-3 rounded-2xl border border-teal-500/40 bg-gradient-to-br from-teal-500/25 to-teal-500/10 px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_0_20px_rgba(20,184,166,0.15)] transition-colors hover:border-teal-400/70 hover:from-teal-500/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <GoogleLogo />
        {busy === 'google' ? 'Abriendo Google…' : isSignup ? 'Registrarme con Google' : 'Iniciar sesión con Google'}
      </button>

      <div className="my-5 flex items-center gap-4 text-[12px] text-gray-400">
        <span className="h-px flex-1 bg-white/10" />
        o con tu correo
        <span className="h-px flex-1 bg-white/10" />
      </div>

      <form onSubmit={submit} className="space-y-4">
        {isSignup ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <NameField value={details} onChange={setDetails} />
            {emailField}
          </div>
        ) : emailField}
        <PasswordField
          key={view}
          label="Contraseña"
          placeholder="Contraseña"
          hint={isSignup ? `Mínimo ${PASSWORD_MIN} caracteres.` : undefined}
          autoComplete={isSignup ? 'new-password' : 'current-password'}
          required
          minLength={isSignup ? PASSWORD_MIN : undefined}
          value={password}
          onChange={setPassword}
        />
        {isSignup ? (
          <>
            <AcademicFields value={details} onChange={setDetails} />
            <PrivacyConsent checked={accepted} onChange={setAccepted} />
          </>
        ) : (
          <LinkButton className="text-[13px]" onClick={() => go('forgot')}>¿Olvidaste tu contraseña?</LinkButton>
        )}
        {messages}
        <PrimaryButton type="submit" busy={busy === 'form'} disabled={busy !== null || !isSupabaseConfigured}>
          {isSignup ? 'Crear cuenta' : 'Iniciar sesión'}
        </PrimaryButton>
      </form>

      {!isSignup && (
        <button
          type="button"
          onClick={() => go('signup')}
          className="mt-3 w-full rounded-2xl border border-white/10 py-3 text-[14px] text-gray-300 transition-colors hover:border-white/20 hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400"
        >
          ¿Aún no tienes cuenta? <span className="font-semibold text-white">Crear cuenta</span>
        </button>
      )}
    </AuthLayout>
  );
};
