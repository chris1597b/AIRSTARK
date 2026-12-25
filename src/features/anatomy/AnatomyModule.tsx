import React, { useEffect, useRef, useState } from 'react';
import { AppMode } from '../../shared/types/index.ts';
import { ModuleSelector } from '../../shared/ui/ModuleSelector.tsx';
import { ErrorBoundary } from '../../shared/ui/ErrorBoundary.tsx';

const AnatomyWhiteboard = React.lazy(() =>
  import('./components/AnatomyWhiteboard.tsx').then((m) => ({ default: m.AnatomyWhiteboard }))
);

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
 * Incluye la pizarra de anotaciones (Excalidraw) sobre el visor 3D.
 */
export const AnatomyModule: React.FC<AnatomyModuleProps> = ({ mode, setMode }) => {
  const [showWhiteboard, setShowWhiteboard] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const closeWhiteboard = () => setShowWhiteboard(false);

  // Botón «Pizarra» del encabezado del iframe → abre/cierra la pizarra.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (event.data?.type === 'airstark:toggle-whiteboard') setShowWhiteboard((v) => !v);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Avisa al atlas si la pizarra está abierta para ocultar sus paneles.
  const syncWhiteboard = (open: boolean) => {
    iframeRef.current?.contentWindow?.postMessage({ type: 'airstark:whiteboard', open }, '*');
  };

  useEffect(() => {
    syncWhiteboard(showWhiteboard);
  }, [showWhiteboard]);

  return (
    <div className="fixed inset-0 z-[80] w-screen h-screen bg-[#060b14] overflow-hidden font-sans">
      <iframe
        ref={iframeRef}
        src="/anatomy/index.html"
        title="Anatomía en capas"
        className="w-full h-full border-0"
        onLoad={() => syncWhiteboard(showWhiteboard)}
      />

      {!showWhiteboard && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 max-w-[calc(100vw-1rem)]">
          <ModuleSelector mode={mode} setMode={setMode} className="bg-gray-900/90 backdrop-blur-xl border-gray-700/80 shadow-[0_8px_30px_rgba(0,0,0,0.6)]" />
        </div>
      )}

      {showWhiteboard && (
        <>
          <button
            type="button"
            onClick={closeWhiteboard}
            className="absolute top-3 left-3 z-50 flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold bg-gray-900/95 text-white border border-teal-500/50 shadow-[0_10px_25px_rgba(0,0,0,0.55)] backdrop-blur-xl hover:border-teal-400 hover:text-teal-200 transition-colors"
            title="Cerrar pizarra"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
            Cerrar pizarra
          </button>

          <ErrorBoundary label="Pizarra (Excalidraw)">
            <React.Suspense
              fallback={
                <div className="absolute inset-0 z-40 flex items-center justify-center bg-gray-900/80 backdrop-blur-sm text-white text-lg font-semibold tracking-wide">
                  Cargando pizarra...
                </div>
              }
            >
              <AnatomyWhiteboard onClose={closeWhiteboard} />
            </React.Suspense>
          </ErrorBoundary>
        </>
      )}
    </div>
  );
};
