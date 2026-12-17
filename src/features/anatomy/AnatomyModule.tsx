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
    <div className="fixed inset-0 z-[80] w-screen h-screen bg-black overflow-hidden font-sans">
      <iframe
        src="/anatomy/index.html"
        title="Anatomía en capas"
        className="w-full h-full border-0"
      />

      <button
        onClick={onClose}
        className="absolute top-3 left-1/2 -translate-x-1/2 z-10 px-4 py-1.5 rounded-full text-sm font-semibold bg-gray-900/90 text-gray-200 border border-gray-700 hover:text-white hover:border-gray-500 transition-colors shadow-lg backdrop-blur"
      >
        ← Volver a Explorar
      </button>
    </div>
  );
};
