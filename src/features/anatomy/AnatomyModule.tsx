import React from 'react';

interface AnatomyModuleProps {
  /** Vuelve al modo Explorar. */
  onClose: () => void;
}

/**
 * Módulo de Anatomía, al costado de Explorar.
 *
 * Muestra el atlas completo clonado de https://github.com/niuxito/human-body
 * tal cual, sin modificar su interfaz. El sitio estático vive en
 * `public/anatomy/` y se carga en un iframe a pantalla completa.
 *
 * Solo se añade un botón flotante para volver a Explorar.
 * La adaptación para integrarlo con el sistema queda pendiente.
 */
export const AnatomyModule: React.FC<AnatomyModuleProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-[80] w-screen h-screen bg-[#060b14] overflow-hidden font-sans">
      <iframe
        src="/anatomy/index.html"
        title="Anatomía en capas"
        className="w-full h-full border-0"
      />

      {/* Selector de modo estilo AIRSTARK (coherente con TopBar) */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 bg-gray-900/90 backdrop-blur-xl p-1 rounded-full border border-gray-700/80 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
        <button
          onClick={onClose}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-gray-300 hover:text-white hover:bg-white/10 transition-all"
          title="Volver al modo Explorar"
        >
          <svg className="w-3.5 h-3.5 text-teal-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span>Explorar</span>
        </button>
        <span className="px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold bg-emerald-600 text-white shadow-md flex items-center gap-1.5 select-none">
          <span className="w-1.5 h-1.5 rounded-full bg-teal-200 animate-pulse" />
          Anatomía
        </span>
      </div>
    </div>
  );
};
