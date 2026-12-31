import React, { useEffect, useState } from 'react';

/** Tiempo que se ve la barra completa antes de retirar la pantalla. */
const EXIT_MS = 700;
/** Sin avance durante este tiempo se ofrece una salida, para no dejar a nadie atrapado. */
const STALL_MS = 25_000;

interface Props {
  /** Avance real de la carga, de 0 a 100. */
  progress: number;
  /** Al pasar a true la pantalla se completa, se desvanece y desaparece. */
  ready: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSkip?: () => void;
}

const ACTION =
  'rounded-2xl border px-5 py-2.5 text-[14px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400';

/** Pantalla de carga de AIRSTARK. Cubre un módulo hasta que está listo para usarse. */
export const LoadingScreen: React.FC<Props> = ({ progress, ready, error, onRetry, onSkip }) => {
  const [gone, setGone] = useState(false);
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    if (!ready) { setGone(false); return; }
    const t = window.setTimeout(() => setGone(true), EXIT_MS);
    return () => window.clearTimeout(t);
  }, [ready]);

  useEffect(() => {
    setStalled(false);
    if (ready) return;
    const t = window.setTimeout(() => setStalled(true), STALL_MS);
    return () => window.clearTimeout(t);
  }, [progress, ready]);

  if (ready && gone) return null;

  // El 100 % se reserva para cuando de verdad terminó.
  const pct = ready ? 100 : Math.min(99, Math.max(0, Math.round(progress)));
  const message = error ?? (stalled ? 'La carga está tardando más de lo normal. Revisa tu conexión.' : null);

  return (
    <div
      className={`fixed inset-0 z-[300] flex flex-col items-center justify-center overflow-hidden bg-gray-900 font-sans transition-opacity duration-300 ${ready ? 'pointer-events-none opacity-0 delay-[400ms]' : 'opacity-100'}`}
    >
      <div aria-hidden="true" className="absolute inset-0 opacity-20">
        <div className="absolute left-1/4 top-1/4 h-96 w-96 rounded-full bg-red-600 blur-[120px] motion-safe:animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 h-96 w-96 rounded-full bg-teal-600 blur-[120px] motion-safe:animate-pulse" />
      </div>

      <div className="relative z-10 flex w-full max-w-[420px] flex-col items-center px-6 text-center">
        <div className="relative mb-12 h-48 w-48">
          <img src="/logo_airstark.jpg" alt="AIRSTARK" className="h-full w-full rounded-full object-cover shadow-[0_0_80px_rgba(255,255,255,0.25)]" />
          <div aria-hidden="true" className="absolute inset-0 rounded-full border-4 border-white opacity-20 motion-safe:animate-ping" />
        </div>

        <p className="m-0 mb-8 text-sm font-medium uppercase tracking-widest text-gray-300">Sincronizando Sistema Anatómico</p>

        <div
          role="progressbar"
          aria-label="Cargando AIRSTARK"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="mb-4 h-2 w-full overflow-hidden rounded-full border border-white/5 bg-gray-800 shadow-inner"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-teal-500 via-red-500 to-blue-500 bg-[length:200%_auto] shadow-[0_0_15px_rgba(20,184,166,0.5)] transition-[width] duration-300 ease-out motion-safe:animate-[loading-bar_3s_linear_infinite]"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex w-full justify-between text-[11px] font-bold uppercase text-gray-400">
          <span>{ready ? 'Iniciando interfaz…' : 'Cargando estructuras…'}</span>
          <span className="tabular-nums">{pct}%</span>
        </div>

        {message && !ready && (
          <div role="alert" className="mt-8 flex flex-col items-center gap-4 text-[14px] leading-relaxed text-gray-200">
            <p className="m-0">{message}</p>
            <div className="flex flex-wrap justify-center gap-3">
              {onRetry && (
                <button type="button" onClick={onRetry} className={`${ACTION} border-teal-400 bg-teal-400 text-[#04121a] hover:bg-teal-300`}>Reintentar</button>
              )}
              {onSkip && (
                <button type="button" onClick={onSkip} className={`${ACTION} border-white/20 text-white hover:bg-white/10`}>Entrar de todos modos</button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
