import React from 'react';
import { PrivacyPolicyLink } from './PrivacyConsent.tsx';

const Rule: React.FC = () => (
  <div className="my-6 h-px w-full bg-gradient-to-r from-transparent via-white/15 to-transparent" />
);

interface Props {
  /** Texto de presentación; solo en la primera pantalla. */
  intro?: string;
  /** Tarjeta ancha y cabecera compacta, para los formularios largos. */
  wide?: boolean;
  children: React.ReactNode;
}

/** Marco de las pantallas previas a la app: fondo, marca y tarjeta de vidrio. */
export const AuthLayout: React.FC<Props> = ({ intro, wide = false, children }) => (
  <div className="fixed inset-0 z-[200] overflow-y-auto bg-[#060b14] font-sans text-white">
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_30%_40%,rgba(20,184,166,0.14)_0%,transparent_60%),radial-gradient(ellipse_at_70%_60%,rgba(239,68,68,0.11)_0%,transparent_60%)]">
      <div className="absolute left-[15%] top-[20%] h-[500px] w-[500px] rounded-full bg-[radial-gradient(circle,#14b8a6,transparent_70%)] opacity-20 blur-[140px]" />
      <div className="absolute bottom-[15%] right-[15%] h-[400px] w-[400px] rounded-full bg-[radial-gradient(circle,#ef4444,transparent_70%)] opacity-15 blur-[120px]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.5)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.5)_1px,transparent_1px)] bg-[length:60px_60px] opacity-[0.03]" />
    </div>

    <div className="relative flex min-h-full items-center justify-center px-4 py-8">
      <main
        className={`w-full rounded-3xl border border-white/10 bg-white/[0.035] px-6 py-10 shadow-[0_32px_80px_rgba(0,0,0,0.6),inset_0_0_0_1px_rgba(255,255,255,0.05)] backdrop-blur-[32px] motion-safe:animate-[card-in_0.6s_cubic-bezier(0.22,1,0.36,1)_both] sm:px-10 ${wide ? 'max-w-[600px]' : 'max-w-[450px]'}`}
      >
        <header className="flex flex-col items-center text-center">
          <div className={`relative ${wide ? 'mb-7 h-[72px] w-[72px]' : 'mb-8 h-24 w-24'}`}>
            <img src="/logo_airstark.jpg" alt="" className="h-full w-full rounded-full object-cover shadow-[0_0_50px_rgba(20,184,166,0.35),0_0_0_1px_rgba(255,255,255,0.1)]" />
            <div className="absolute -inset-2 rounded-full border border-teal-500/50" />
            <div className="absolute -inset-4 rounded-full border border-red-500/20" />
          </div>
          <h1 className="m-0 text-3xl font-black tracking-wider">
            AIR<span className="text-teal-400">STARK</span>
          </h1>
          <p className="m-0 mt-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-gray-400 sm:text-xs sm:tracking-[0.3em]">
            Plataforma Anatómica Avanzada
          </p>
        </header>

        <Rule />
        {intro && (
          <>
            <p className="m-0 text-center text-[15px] leading-relaxed text-gray-300">{intro}</p>
            <Rule />
          </>
        )}

        {children}

        <div className="mt-7 text-center text-[12px] leading-relaxed text-gray-400">
          Tratamos tus datos según nuestra <PrivacyPolicyLink>Política de Privacidad</PrivacyPolicyLink>.
        </div>
      </main>
    </div>
  </div>
);

export const CardTitle: React.FC<{ title: string; children?: React.ReactNode }> = ({ title, children }) => (
  <header className="mb-5 text-center">
    <h2 className="m-0 text-[22px] font-bold leading-tight">{title}</h2>
    {children && <p className="m-0 mt-1.5 text-[14px] leading-relaxed text-gray-400">{children}</p>}
  </header>
);
