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
  const [gestureOpen, setGestureOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [spin, setSpin] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const closeWhiteboard = () => setShowWhiteboard(false);

  // Envía una orden al atlas (iframe): gestos, vistas y acciones de la barra.
  const postToAtlas = (msg: Record<string, unknown>) => {
    iframeRef.current?.contentWindow?.postMessage(msg, '*');
  };

  const pickView = (view: string) => {
    postToAtlas({ type: 'airstark:view', view });
    setViewMenuOpen(false);
  };

  const runAction = (action: string) => {
    if (action === 'spin') setSpin((v) => !v);
    postToAtlas({ type: 'airstark:action', action });
    setViewMenuOpen(false);
  };

  useEffect(() => {
    if (!showWhiteboard) setViewMenuOpen(false);
  }, [showWhiteboard]);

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

          {/* Barra de iconos del atlas: pizarra, gestos y vistas. */}
          <div className="absolute top-3 right-4 z-50 flex items-center gap-2">
            <button
              type="button"
              onClick={closeWhiteboard}
              title="Pizarra"
              aria-label="Cerrar pizarra"
              className="grid place-items-center p-2 rounded-full border bg-gray-800/90 text-teal-300 border-teal-500/50 shadow-[0_10px_25px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-colors"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 1 1 3.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
            </button>
            <button
              type="button"
              onClick={() => {
                setGestureOpen((v) => !v);
                postToAtlas({ type: 'airstark:gesture-toggle' });
              }}
              aria-pressed={gestureOpen}
              title="Gestos"
              aria-label="Gestos"
              className={`grid place-items-center p-2 rounded-full border shadow-[0_10px_25px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-colors ${
                gestureOpen
                  ? 'bg-gray-800/98 text-teal-300 border-teal-500/50'
                  : 'bg-gray-800/90 text-white border-gray-700 hover:text-teal-200 hover:border-teal-500/50'
              }`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 11V6a2 2 0 0 0-4 0v5" /><path d="M14 10V4a2 2 0 0 0-4 0v6" /><path d="M10 10.5V6a2 2 0 0 0-4 0v8" /><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" /></svg>
            </button>
            <button
              type="button"
              onClick={() => setViewMenuOpen((v) => !v)}
              aria-expanded={viewMenuOpen}
              title="Vistas"
              aria-label="Vistas"
              className={`grid place-items-center p-2 rounded-full border shadow-[0_10px_25px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-colors ${
                viewMenuOpen
                  ? 'bg-gray-800/98 text-teal-300 border-teal-500/50'
                  : 'bg-gray-800/90 text-white border-gray-700 hover:text-teal-200 hover:border-teal-500/50'
              }`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
            </button>
          </div>

          {viewMenuOpen && (
            <div className="absolute top-14 right-4 z-50 flex flex-col gap-0.5 min-w-[172px] p-1.5 rounded-2xl bg-gray-900/95 border border-gray-700 backdrop-blur-xl shadow-[0_18px_40px_rgba(0,0,0,0.6)]">
              {[
                ['front', 'Anterior'],
                ['back', 'Posterior'],
                ['right', 'Lateral dcho.'],
                ['left', 'Lateral izq.'],
                ['top', 'Superior'],
              ].map(([view, label]) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => pickView(view)}
                  className="text-left rounded-[10px] px-3 py-2 text-[12.5px] font-semibold text-gray-300 hover:bg-white/10 hover:text-white transition-colors"
                >
                  {label}
                </button>
              ))}
              <div className="h-px bg-gray-700 my-1 mx-0.5" />
              <button
                type="button"
                onClick={() => runAction('spin')}
                aria-pressed={spin}
                className={`text-left rounded-[10px] px-3 py-2 text-[12.5px] font-semibold transition-colors ${spin ? 'bg-teal-600 text-white' : 'text-gray-300 hover:bg-white/10 hover:text-white'}`}
              >
                Girar
              </button>
              <button
                type="button"
                onClick={() => runAction('reset')}
                className="text-left rounded-[10px] px-3 py-2 text-[12.5px] font-semibold text-gray-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                Restablecer
              </button>
              <div className="h-px bg-gray-700 my-1 mx-0.5" />
              <button
                type="button"
                onClick={() => runAction('lang')}
                className="text-left rounded-[10px] px-3 py-2 text-[12.5px] font-semibold text-gray-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                Idioma
              </button>
            </div>
          )}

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
