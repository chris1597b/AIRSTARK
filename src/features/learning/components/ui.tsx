import React from 'react';
import type { Option } from '../types.ts';

export const Eyebrow: React.FC<{ children: React.ReactNode; tone?: string }> = ({ children, tone = 'text-cyan-300' }) => (
  <div className={`text-[10px] font-bold uppercase tracking-[0.18em] ${tone}`}>{children}</div>
);

/** Pregunta de opción múltiple con explicación de cada alternativa. */
export const Choices: React.FC<{
  options: Option[];
  picked: number | null;
  onPick: (i: number) => void;
  disabled?: boolean;
}> = ({ options, picked, onPick, disabled }) => (
  <ul className="space-y-2 list-none p-0 m-0">
    {options.map((o, i) => {
      const chosen = picked === i;
      const reveal = picked !== null;
      const state = !reveal ? 'idle' : o.ok ? 'ok' : chosen ? 'bad' : 'off';
      return (
        <li key={i}>
          <button
            type="button"
            disabled={disabled || reveal}
            onClick={() => onPick(i)}
            aria-pressed={chosen}
            className={`w-full text-left rounded-xl border px-3.5 py-2.5 transition-colors ${
              state === 'ok' ? 'border-emerald-400/70 bg-emerald-500/15'
                : state === 'bad' ? 'border-rose-400/70 bg-rose-500/15'
                : state === 'off' ? 'border-slate-700/80 bg-slate-800/30 opacity-70'
                : 'border-slate-700 bg-slate-800/60 hover:border-cyan-400/60 hover:bg-slate-800'
            }`}
          >
            <span className="flex gap-2.5">
              <span className={`mt-0.5 grid place-items-center w-5 h-5 shrink-0 rounded-full border text-[11px] font-bold ${
                state === 'ok' ? 'border-emerald-400 text-emerald-300'
                  : state === 'bad' ? 'border-rose-400 text-rose-300'
                  : 'border-slate-500 text-slate-400'
              }`}>
                {reveal ? (o.ok ? '✓' : chosen ? '✕' : String.fromCharCode(65 + i)) : String.fromCharCode(65 + i)}
              </span>
              <span className="text-[13.5px] leading-snug text-slate-100">{o.t}</span>
            </span>
            {reveal && (
              <span className="mt-2 block pl-7.5 text-[12.5px] leading-relaxed text-slate-300">{o.why}</span>
            )}
          </button>
        </li>
      );
    })}
  </ul>
);

export const Pill: React.FC<{ children: React.ReactNode; tone?: 'ok' | 'warn' | 'bad' | 'plain' }> = ({ children, tone = 'plain' }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
    tone === 'ok' ? 'bg-emerald-500/15 text-emerald-300'
      : tone === 'warn' ? 'bg-amber-500/15 text-amber-300'
      : tone === 'bad' ? 'bg-rose-500/15 text-rose-300'
      : 'bg-slate-700/60 text-slate-300'
  }`}>{children}</span>
);

/** Aviso de que la IA puede equivocarse y de que el contenido es educativo. */
export const Disclaimer: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
    {children ?? 'Material educativo, no para decisiones con pacientes. Contrasta siempre con tus guías y tus docentes.'}
  </p>
);
