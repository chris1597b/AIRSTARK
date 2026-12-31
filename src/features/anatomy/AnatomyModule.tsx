import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppMode } from '../../shared/types/index.ts';
import { ModuleSelector } from '../../shared/ui/ModuleSelector.tsx';
import { ErrorBoundary } from '../../shared/ui/ErrorBoundary.tsx';
import { LoadingScreen } from '../../shared/ui/LoadingScreen.tsx';
import { downloadAnatomyPng } from './captureAnatomy.ts';
import { formatRecordingTime, useAnatomyRecorder } from './hooks/useAnatomyRecorder.ts';
import {
  ARLauncher,
  ROUTES,
  RouteStation,
  gradeReview,
  loadReviews,
  routeById,
  routeForPart,
  saveProgress,
  scheduleReview,
  structureFor,
  useAtlasBridge,
  type OrganRoute,
  type ReviewItem,
  type Stage,
} from '../learning/index.ts';

const AnatomyWhiteboard = React.lazy(() =>
  import('./components/AnatomyWhiteboard.tsx').then((m) => ({ default: m.AnatomyWhiteboard }))
);

const ICON_BTN_BASE =
  'grid place-items-center w-[38px] h-[38px] p-0 rounded-full border shadow-[0_10px_25px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-colors';
const ICON_BTN_IDLE =
  'bg-gray-800/90 text-white border-gray-700 hover:text-teal-200 hover:border-teal-500/50';
const ICON_BTN_ACTIVE =
  'bg-gray-800/95 text-teal-300 border-teal-500/50';

/** Etapa que abre cada botón del atlas; elegir un órgano de la lista empieza por la estructura. */
const ROUTE_STAGES: Record<string, Stage> = { open: 'estructura', sim: 'simulacion', case: 'caso', review: 'repaso' };

/** Los mismos órganos de Inicio, para el botón «Órganos» del atlas. */
const ORGANS = ROUTES.map(({ id, name, system }) => ({ id, name, system }));

const ATLAS_LOADING = { progress: 0, ready: false, error: null as string | null };

interface AnatomyModuleProps {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  /** Órgano y etapa con que abrir la ruta integrada (desde Inicio). */
  startRoute?: { organId: string; stage?: Stage } | null;
  onRouteOpened?: () => void;
}

/**
 * Módulo de Anatomía.
 *
 * Muestra el atlas completo clonado de https://github.com/niuxito/human-body
 * tal cual, sin modificar su interfaz. El sitio estático vive en
 * `public/anatomy/` y se carga en un iframe a pantalla completa.
 *
 * Encima se muestra el selector único de módulos de AIRSTARK.
 * Incluye la pizarra de anotaciones (Excalidraw), captura y grabación de pantalla.
 */
export const AnatomyModule: React.FC<AnatomyModuleProps> = ({ mode, setMode, startRoute, onRouteOpened }) => {
  const [showWhiteboard, setShowWhiteboard] = useState(false);
  const [gestureOpen, setGestureOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [spin, setSpin] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [atlas, setAtlas] = useState(ATLAS_LOADING);

  /* ── Ruta integrada: estructura → función → clínica → repaso ───────────── */
  const bridge = useAtlasBridge(iframeRef);
  const [route, setRoute] = useState<OrganRoute | null>(null);
  const [stage, setStage] = useState<Stage>('estructura');
  const [reviews, setReviews] = useState<Record<string, ReviewItem>>({});
  const [arOpen, setArOpen] = useState(false);

  useEffect(() => { loadReviews().then(setReviews); }, []);

  // Abrir una ruta desde Inicio.
  useEffect(() => {
    if (!startRoute) return;
    const r = routeById(startRoute.organId);
    if (r) {
      setRoute(r);
      setStage(startRoute.stage ?? 'estructura');
      setShowWhiteboard(false);
    }
    onRouteOpened?.();
  }, [startRoute, onRouteOpened]);

  // Al elegir una estructura en el atlas, se le ofrecen las acciones de su ruta.
  useEffect(() => {
    const part = bridge.part;
    if (!part || route) return;
    const r = routeForPart(part);
    if (!r) {
      bridge.setCard(null);
      return;
    }
    const st = structureFor(r, part.name);
    bridge.setCard({
      name: part.name,
      organ: r.id,
      title: `Ruta integrada · ${r.name}`,
      fn: st?.fn ?? '',
      path: st?.path ?? '',
      sim: r.sim.title,
      cases: `${r.cases.length} caso${r.cases.length > 1 ? 's' : ''} con esta estructura`,
      review: `Repaso de ${r.name}`,
      ar: true,
    });
  }, [bridge.part, route, bridge]);

  const openRoute = useCallback((organId: string, next: Stage) => {
    const r = routeById(organId);
    if (!r) return;
    setRoute(r);
    setStage(next);
  }, []);

  useEffect(() => {
    bridge.onRoute((action, organ) => {
      if (action === 'ar') { setArOpen(true); return; }
      openRoute(organ, ROUTE_STAGES[action] ?? 'estructura');
    });
  }, [bridge, openRoute]);

  const closeRoute = useCallback(() => {
    setRoute(null);
    bridge.closeLearn();
    bridge.setCard(null);
  }, [bridge]);

  const handleProgress = useCallback((patch: Parameters<typeof saveProgress>[1]) => {
    if (route) void saveProgress(route.id, patch);
  }, [route]);

  const handleGrade = useCallback(async (itemId: string, organId: string, axis: string, ok: boolean) => {
    const updated = await gradeReview(itemId, organId, axis, ok);
    setReviews((prev) => ({ ...prev, [itemId]: updated }));
  }, []);

  const handleSchedule = useCallback((itemId: string, organId: string, axis: string) => {
    void scheduleReview(itemId, organId, axis);
  }, []);

  const {
    mediaRecorderSupported,
    isRecording,
    recordingTime,
    startRecording,
    stopRecording,
  } = useAnatomyRecorder();

  const closeWhiteboard = () => setShowWhiteboard(false);

  // Captura de pantalla del módulo: guarda un PNG con atlas, pizarra y botones.
  const takeScreenshot = async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    try {
      await downloadAnatomyPng(iframeRef.current);
    } catch (e) {
      console.error('Error al tomar captura:', e);
    } finally {
      setIsCapturing(false);
    }
  };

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

  // Mensajes del atlas: avance de la carga, botón «Pizarra» y lista de órganos.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (event.data?.type === 'airstark:toggle-whiteboard') setShowWhiteboard((v) => !v);
      if (event.data?.type === 'airstark:hello') {
        iframeRef.current?.contentWindow?.postMessage({ type: 'airstark:organs', organs: ORGANS }, window.location.origin);
      }
      if (event.data?.type === 'airstark:progress') {
        const { progress, error } = event.data;
        setAtlas((a) => (a.ready ? a : { progress, ready: false, error: error || null }));
      }
      if (event.data?.type === 'airstark:ready') setAtlas({ progress: 100, ready: true, error: null });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const reloadAtlas = () => {
    setAtlas(ATLAS_LOADING);
    iframeRef.current?.contentWindow?.location.reload();
  };

  // Avisa al atlas si la pizarra está abierta para ocultar sus paneles.
  const syncWhiteboard = (open: boolean) => {
    iframeRef.current?.contentWindow?.postMessage({ type: 'airstark:whiteboard', open }, '*');
  };

  useEffect(() => {
    syncWhiteboard(showWhiteboard);
  }, [showWhiteboard]);

  const renderMediaControls = () => (
    <>
      {isRecording && (
        <div className="flex items-center gap-1.5 h-[38px] px-3 rounded-full bg-gray-900/90 border border-red-500/50 backdrop-blur-xl shadow-[0_10px_25px_rgba(0,0,0,0.45)]">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span className="text-xs font-mono font-bold text-white tabular-nums">
            {formatRecordingTime(recordingTime)}
          </span>
        </div>
      )}
      {mediaRecorderSupported && (
        <button
          type="button"
          onClick={isRecording ? stopRecording : startRecording}
          title={isRecording ? 'Detener grabación' : 'Grabar pantalla'}
          aria-label={isRecording ? 'Detener grabación' : 'Grabar pantalla'}
          aria-pressed={isRecording}
          className={`${ICON_BTN_BASE} ${
            isRecording
              ? 'bg-red-600 text-white border-red-400 shadow-[0_0_20px_rgba(220,38,38,0.45)] hover:bg-red-500'
              : ICON_BTN_IDLE
          }`}
        >
          {isRecording ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="7" y="7" width="10" height="10" rx="2" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" />
              <circle cx="12" cy="12" r="3.5" fill="#ef4444" stroke="none" />
            </svg>
          )}
        </button>
      )}
      <button
        type="button"
        onClick={takeScreenshot}
        disabled={isCapturing}
        title="Capturar pantalla"
        aria-label="Capturar pantalla"
        className={`${ICON_BTN_BASE} ${
          isCapturing
            ? 'bg-indigo-600 text-white border-indigo-400 animate-pulse'
            : ICON_BTN_IDLE
        }`}
      >
        {isCapturing ? (
          <svg width="20" height="20" className="animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4v1m6.364 1.636l-.707.707M20 12h-1M17.657 17.657l-.707.707M12 19v1M6.343 17.657l-.707.707M4 12H3M6.343 6.343l.707.707" />
          </svg>
        ) : (
          <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
            <path d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        )}
      </button>
    </>
  );

  return (
    <div className="anatomy-root fixed inset-0 z-[80] w-screen h-screen bg-[#060b14] overflow-hidden font-sans">
      <iframe
        ref={iframeRef}
        src="/anatomy/index.html"
        title="Anatomía en capas"
        className="w-full h-full border-0"
        onLoad={() => syncWhiteboard(showWhiteboard)}
      />

      {!showWhiteboard && !route && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 max-w-[calc(100vw-1rem)]">
          <ModuleSelector mode={mode} setMode={setMode} className="bg-gray-900/90 backdrop-blur-xl border-gray-700/80 shadow-[0_8px_30px_rgba(0,0,0,0.6)]" />
        </div>
      )}

      {/* Botones Grabar pantalla y Capturar pantalla (mismo tamaño y estilo que los iconos del atlas). */}
      {!showWhiteboard && !route && (
        <div className="absolute top-3 right-[154px] max-[1540px]:top-14 max-[900px]:top-[100px] z-50 flex items-center gap-2">
          {renderMediaControls()}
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

          {/* Barra de iconos del atlas: grabar, capturar, pizarra, gestos y vistas. */}
          <div className="absolute top-3 right-4 z-50 flex items-center gap-2">
            {renderMediaControls()}
            <button
              type="button"
              onClick={closeWhiteboard}
              title="Pizarra"
              aria-label="Cerrar pizarra"
              className={`${ICON_BTN_BASE} ${ICON_BTN_ACTIVE}`}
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
              className={`${ICON_BTN_BASE} ${gestureOpen ? ICON_BTN_ACTIVE : ICON_BTN_IDLE}`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 11V6a2 2 0 0 0-4 0v5" /><path d="M14 10V4a2 2 0 0 0-4 0v6" /><path d="M10 10.5V6a2 2 0 0 0-4 0v8" /><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" /></svg>
            </button>
            <button
              type="button"
              onClick={() => setViewMenuOpen((v) => !v)}
              aria-expanded={viewMenuOpen}
              title="Vistas"
              aria-label="Vistas"
              className={`${ICON_BTN_BASE} ${viewMenuOpen ? ICON_BTN_ACTIVE : ICON_BTN_IDLE}`}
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

      {route && !showWhiteboard && (
        <ErrorBoundary label="Ruta integrada">
          <RouteStation
            route={route}
            stage={stage}
            setStage={setStage}
            part={bridge.part}
            clearPart={() => bridge.setPart(null)}
            reviews={reviews}
            organReady={bridge.organReady}
            onLearn={bridge.openLearn}
            onGoTo={bridge.goTo}
            onClose={closeRoute}
            onProgress={handleProgress}
            onGrade={handleGrade}
            onScheduleReview={handleSchedule}
            onAR={() => setArOpen(true)}
          />
        </ErrorBoundary>
      )}

      {arOpen && route && (
        <ARLauncher organId={route.id} organName={route.name} onClose={() => setArOpen(false)} />
      )}

      <LoadingScreen
        progress={atlas.progress}
        ready={atlas.ready}
        error={atlas.error}
        onRetry={reloadAtlas}
        onSkip={() => setAtlas((a) => ({ ...a, ready: true }))}
      />
    </div>
  );
};
