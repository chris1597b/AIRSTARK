import React from 'react';
import { AppMode } from '../types/index.ts';

interface ModuleSelectorProps {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  /** Clases extra para el contenedor (p. ej. posición o fondo). */
  className?: string;
}

const MODULES: { mode: AppMode; label: string; active: string }[] = [
  { mode: AppMode.HOME, label: 'Inicio', active: 'bg-cyan-600 text-white shadow-md' },
  { mode: AppMode.EXPLORE, label: 'Explorar', active: 'bg-teal-600 text-white shadow-md' },
  { mode: AppMode.ANATOMY, label: 'Anatomía', active: 'bg-emerald-600 text-white shadow-md' },
  { mode: AppMode.NAVIGATION, label: 'Navegación', active: 'bg-blue-500 text-white shadow-md' },
  { mode: AppMode.QUIZ, label: 'Casos', active: 'bg-red-600 text-white shadow-md' },
  { mode: AppMode.EVALUATION, label: 'Evaluación', active: 'bg-indigo-600 text-white shadow-md' },
];

/** Selector único de módulos de AIRSTARK. Lo usan TopBar y AnatomyModule. */
export const ModuleSelector: React.FC<ModuleSelectorProps> = ({ mode, setMode, className = '' }) => {
  return (
    <div
      className={`bg-gray-800 rounded-full p-1 flex items-center shadow-lg border border-gray-700 max-w-[calc(100vw-1rem)] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
      role="group"
      aria-label="Módulos"
    >
      {MODULES.map((m) => {
        const isActive = mode === m.mode;
        return (
          <button
            key={m.mode}
            onClick={() => setMode(m.mode)}
            aria-pressed={isActive}
            className={`px-2.5 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-sm font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${isActive ? m.active : 'text-gray-400 hover:text-white hover:bg-white/10'}`}
          >
            {m.mode === AppMode.HOME && (
              <svg className="w-3.5 h-3.5 text-cyan-300" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l9-9 9 9M5 10v10h14V10" />
              </svg>
            )}
            {m.mode === AppMode.EXPLORE && (
              <svg className="w-3.5 h-3.5 text-teal-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
            )}
            {isActive && m.mode !== AppMode.EXPLORE && m.mode !== AppMode.HOME && (
              <span className="w-1.5 h-1.5 rounded-full bg-white/80 animate-pulse" aria-hidden="true" />
            )}
            {m.label}
          </button>
        );
      })}
    </div>
  );
};
