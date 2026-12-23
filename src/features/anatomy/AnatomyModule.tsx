import React from 'react';
import { AppMode } from '../../shared/types/index.ts';
import { ModuleSelector } from '../../shared/ui/ModuleSelector.tsx';

interface AnatomyModuleProps {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
}

/**
 * Módulo de Anatomía, al costado de Explorar.
 *
 * Muestra el atlas completo clonado de https://github.com/niuxito/human-body
 * tal cual, sin modificar su interfaz. El sitio estático vive en
 * `public/anatomy/` y se carga en un iframe a pantalla completa.
 *
 * Encima se muestra el selector único de módulos de AIRSTARK.
 */
export const AnatomyModule: React.FC<AnatomyModuleProps> = ({ mode, setMode }) => {
  return (
    <div className="fixed inset-0 z-[80] w-screen h-screen bg-[#060b14] overflow-hidden font-sans">
      <iframe
        src="/anatomy/index.html"
        title="Anatomía en capas"
        className="w-full h-full border-0"
      />

      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 max-w-[calc(100vw-1rem)]">
        <ModuleSelector mode={mode} setMode={setMode} className="bg-gray-900/90 backdrop-blur-xl border-gray-700/80 shadow-[0_8px_30px_rgba(0,0,0,0.6)]" />
      </div>
    </div>
  );
};
