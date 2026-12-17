import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ErrorBoundary } from './shared/ui/ErrorBoundary.tsx';
import { ANATOMY_DATA, AnatomicalPart, AppMode } from './shared/types/index.ts';
import { useHandControl } from './features/exploration/hooks/useHandControl.ts';
import { InfoPanel } from './features/exploration/components/InfoPanel.tsx';
import { VoiceControl } from './features/exploration/components/VoiceControl.tsx';
const ExcalidrawEditor = React.lazy(() => import('./features/whiteboard/components/ExcalidrawEditor.tsx').then(m => ({ default: m.ExcalidrawEditor })));
import { Evaluation } from './features/quiz/components/Evaluation.tsx';
import { AnatomyModule } from './features/anatomy/AnatomyModule.tsx';
import { AuthScreen } from './features/auth/components/AuthScreen.tsx';
import { signOut } from './features/auth/services/googleAuth.ts';
import { logout } from './features/quiz/services/evaluationApi.ts';
import { AuthenticatedUser } from './features/quiz/types/evaluation.ts';
import { useAppStore } from './store/useAppStore.ts';
import { useSupabaseAuth } from './features/auth/hooks/useSupabaseAuth.ts';
import { useModelLoading } from './features/viewer/hooks/useModelLoading.ts';
import { useQuizRound } from './features/quiz/hooks/useQuizRound.ts';
import { useVoiceCommands } from './features/exploration/hooks/useVoiceCommands.ts';
import { TopBar } from './features/exploration/components/TopBar.tsx';
import { WebcamFeed } from './features/exploration/components/WebcamFeed.tsx';
import { ModelLoadingOverlay } from './features/viewer/components/ModelLoadingOverlay.tsx';
import "./index.css";

// Extend JSX for model-viewer
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        src?: string;
        ar?: boolean;
        'ar-modes'?: string;
        'camera-controls'?: boolean;
        'disable-pan'?: boolean;
        'camera-orbit'?: string;
        'camera-target'?: string;
        'tone-mapping'?: string;
        'shadow-intensity'?: string;
        autoplay?: boolean;
        exposure?: string;
        onError?: () => void;
        [key: string]: any;
      };
    }
  }
}

const App: React.FC = () => {
  const mode = useAppStore((s) => s.mode);
  const setMode = useAppStore((s) => s.setMode);

  const selectedPart = useAppStore((s) => s.selectedPart);
  const setSelectedPart = useAppStore((s) => s.setSelectedPart);

  // Auth State
  const currentUser = useAppStore((s) => s.user);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthChecking = useAppStore((s) => s.isAuthChecking);

  const setAuthenticated = useAppStore((s) => s.setAuthenticated);
  const setUser = useAppStore((s) => s.setUser);
  const logoutAction = useAppStore((s) => s.logout);
  const checkAuthOnMount = useAppStore((s) => s.checkAuthOnMount);

  // Supabase Auth
  const { logout: supabaseLogout } = useSupabaseAuth();

  // Feature Support State
  const cameraSupported = useAppStore((s) => s.camera);
  const cameraReason = useAppStore((s) => s.cameraReason);
  const speechSupported = useAppStore((s) => s.speechRecognition);
  const initFeatureSupport = useAppStore((s) => s.initFeatureSupport);

  // Quiz state from store
  const quizTarget = useAppStore((s) => s.quizTarget);
  const setQuizTarget = useAppStore((s) => s.setQuizTarget);
  const quizQuestion = useAppStore((s) => s.quizQuestion);
  const setQuizQuestion = useAppStore((s) => s.setQuizQuestion);
  const quizStatus = useAppStore((s) => s.quizStatus);
  const setQuizStatus = useAppStore((s) => s.setQuizStatus);

  const [cameraOrbit, setCameraOrbit] = useState("0deg 75deg 105%");
  const [cameraTarget, setCameraTarget] = useState("auto");
  const [showWebcam, setShowWebcam] = useState(true);
  const [isVoiceManual, setIsVoiceManual] = useState(false);
  const isTransparent = useAppStore((s) => s.isTransparent);
  const setIsTransparent = useAppStore((s) => s.setIsTransparent);
  const [lockedOrbit, setLockedOrbit] = useState<{ theta: number, phi: number } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const { modelSrc, modelLoadState, setModelLoadState, loadingProgress, setLoadingProgress, isTransparencyLoading, modelViewerRef, handleToggleTransparency } = useModelLoading(mode, isAuthenticated);

  const { gestureState, orbitOutput, cameraError } = useHandControl(videoRef, canvasRef, isAuthenticated && showWebcam && cameraSupported);

  const resetCamera = useCallback(() => {
    setCameraOrbit("0deg 75deg 105%");
    setCameraTarget("auto");
    setLockedOrbit(null);
  }, []);

  const { quizLoadState, startNewQuizRound } = useQuizRound(resetCamera);

  // Sync React camera-orbit state only when gesture MODE changes
  useEffect(() => {
    if (!showWebcam || !isAuthenticated || !cameraSupported) return;
    if (gestureState.mode === 'IDLE' || gestureState.mode === 'VOICE' || gestureState.mode === 'LOCKED') {
      setCameraOrbit(orbitOutput.current);
    }
  }, [gestureState.mode, showWebcam, isAuthenticated, cameraSupported]);

  // Restore session & detect feature support on mount
  useEffect(() => {
    checkAuthOnMount();
    initFeatureSupport();
  }, [checkAuthOnMount, initFeatureSupport]);

  const handleAuthenticated = (user: AuthenticatedUser) => {
    setUser(user);
    setAuthenticated(true);
    setModelLoadState({ status: 'loading' });
    setLoadingProgress(0);
  };

  const handleGuest = () => {
    setUser(null);
    setAuthenticated(true);
    setModelLoadState({ status: 'loading' });
    setLoadingProgress(0);
  };

  const handleLogout = async () => {
    signOut(currentUser?.email);
    logoutAction();
    await logout();
    await supabaseLogout();
  };

  const handleCloseInfo = useCallback(() => {
    setSelectedPart(null);
    setCameraOrbit("0deg 75deg 105%");
    setCameraTarget("auto");
    setLockedOrbit(null);
  }, [setSelectedPart]);

  const handleHotspotClick = useCallback((clickedPart: AnatomicalPart) => {
    if (mode === AppMode.EXPLORE) {
      setSelectedPart(clickedPart);
    } else if (mode === AppMode.QUIZ) {
      if (quizStatus !== 'WAITING_FOR_USER' && quizStatus !== 'INCORRECT') return;

      if (quizTarget && clickedPart.id === quizTarget.id) {
        setQuizStatus('CORRECT');
        setSelectedPart(clickedPart);
      } else {
        setQuizStatus('INCORRECT');
      }
    }

    if (mode === AppMode.QUIZ) return;

    const viewer = document.getElementById('heart-viewer') as any;
    if (!viewer) return;
    const hotspotData = viewer.queryHotspot(clickedPart.id);
    if (!hotspotData) return;

    const pos = hotspotData.position;
    const norm = hotspotData.normal;

    const nx = norm?.x ?? 0;
    const ny = norm?.y ?? 0;
    const nz = norm?.z ?? 0;

    const theta = Math.atan2(nx, nz) * (180 / Math.PI);
    const phiRad = Math.atan2(ny, Math.sqrt(nx * nx + nz * nz));
    const phi = 90 - phiRad * (180 / Math.PI);

    setCameraTarget(`${pos.x}m ${pos.y}m ${pos.z}m`);
    const distance = clickedPart.isInternal ? "0.15m" : "105%";
    setCameraOrbit(`${theta}deg ${phi}deg ${distance}`);

    if (mode === AppMode.EXPLORE) {
      setLockedOrbit({ theta, phi });
    }
  }, [mode, quizStatus, quizTarget, setSelectedPart, setQuizStatus]);

  const handleVoiceCommand = useVoiceCommands({ setMode, handleHotspotClick, handleCloseInfo });

  // Effect to reset camera and selections when switching modes
  useEffect(() => {
    setCameraOrbit("0deg 75deg 105%");
    setCameraTarget("auto");
    setLockedOrbit(null);
    setSelectedPart(null);

    if (mode !== AppMode.NAVIGATION) {
      setIsTransparent(false);
    }
  }, [mode, setSelectedPart, setIsTransparent]);

  const toggleWebcam = () => setShowWebcam(!showWebcam);
  const toggleVoice = () => setIsVoiceManual(!isVoiceManual);

  const isVoiceActive = gestureState.mode === 'VOICE' || isVoiceManual;

  if (isAuthChecking) {
    return <div className="w-screen h-screen bg-gray-900" />;
  }

  if (!isAuthenticated) {
    return (
      <AuthScreen
        onAuthenticated={handleAuthenticated}
        onGuest={handleGuest}
      />
    );
  }

  return (
    <div className="relative w-screen h-screen bg-black overflow-hidden font-sans">

      <ErrorBoundary label="Visor 3D">
      <model-viewer
        id="heart-viewer"
        ref={modelViewerRef}
        {...(modelSrc ? { src: modelSrc } : {})}
        ar
        ar-modes="webxr scene-viewer quick-look"
        camera-controls
        disable-pan
        camera-orbit={cameraOrbit}
        camera-target={cameraTarget}
        tone-mapping="legacy"
        shadow-intensity="8"
        {...(mode !== AppMode.DRAW ? { autoplay: true } : {})}
        exposure="0.2"
        min-camera-orbit={lockedOrbit ? `${lockedOrbit.theta}deg ${lockedOrbit.phi}deg 0m` : "auto auto 0m"}
        max-camera-orbit={lockedOrbit ? `${lockedOrbit.theta}deg ${lockedOrbit.phi}deg auto` : "auto auto auto"}
        style={{ width: '100%', height: '100%' }}
      >
        {modelSrc && mode !== AppMode.NAVIGATION && ANATOMY_DATA.map((part) => {
          const isSelected = selectedPart?.id === part.id;
          return (
            <button
              key={part.id}
              className={`
                hotspot group relative w-5 h-5 rounded-full border-2 transition-all duration-500
                ${isSelected
                  ? 'bg-red-500 border-white scale-150 z-50 shadow-[0_0_20px_rgba(239,68,68,0.9)] opacity-100'
                  : 'bg-white/30 border-white/40 opacity-60 data-[visible]:bg-green-100 data-[visible]:opacity-100 data-[visible]:border-green-200'
                }
                ${mode === AppMode.QUIZ && !isSelected ? 'bg-white/20 border-white/40' : ''}
              `}
              slot={part.id}
              data-position={part.position}
              data-normal={part.normal}
              data-visibility-attribute="visible"
              onClick={() => handleHotspotClick(part)}
            >
              <div className={`pulse-ring ${isSelected ? 'border-red-500' : 'border-white opacity-0'}`}></div>

              <div className={`
                absolute left-full ml-4 top-1/2 -translate-y-1/2 
                bg-gray-950/90 backdrop-blur-md text-white 
                px-4 py-2 rounded-xl border border-white/20 
                shadow-[0_10px_30px_rgba(0,0,0,0.5)] 
                text-sm font-bold whitespace-nowrap 
                pointer-events-none transition-all duration-300 transform
                ${isSelected ? 'opacity-100 translate-x-0 scale-100' : 'opacity-0 -translate-x-4 scale-90'}
                z-[60]
              `}>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${isSelected ? 'bg-red-500 animate-pulse' : 'bg-red-400'}`}></div>
                  {part.label}
                </div>
                <div className="absolute right-full top-1/2 -translate-y-1/2 border-[6px] border-transparent border-r-gray-950/90"></div>
              </div>
            </button>
          );
        })}
      </model-viewer>
      </ErrorBoundary>

      {modelLoadState.status === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-950 z-50">
          <div className="relative w-full max-w-md p-8 rounded-2xl border border-red-800 bg-gray-900/90 backdrop-blur-xl shadow-2xl text-center">
            <h2 className="text-2xl text-red-500 font-bold mb-2">Error de Carga</h2>
            <p className="text-gray-300">{modelLoadState.message}</p>
            <p className="text-gray-500 text-sm mt-2">Asegúrate de que el archivo existe en la carpeta del proyecto.</p>
          </div>
        </div>
      )}

      <div className="hidden" id="camera-error-handler"></div>

      {cameraReason && (
        <div className="absolute top-4 left-4 z-[70] max-w-xs px-4 py-2 rounded-xl bg-amber-950/90 border border-amber-500/50 text-amber-200 text-xs shadow-lg">
          <span className="font-bold">Cámara no disponible: </span>{cameraReason}
        </div>
      )}

      <TopBar
        mode={mode}
        setMode={setMode}
        isTransparent={isTransparent}
        handleToggleTransparency={handleToggleTransparency}
        currentUser={currentUser}
        handleLogout={handleLogout}
        speechSupported={speechSupported}
        isVoiceActive={isVoiceActive}
        toggleVoice={toggleVoice}
        cameraSupported={cameraSupported}
        showWebcam={showWebcam}
        toggleWebcam={toggleWebcam}
        cameraError={cameraError}
        isVoiceManual={isVoiceManual}
        setIsVoiceManual={setIsVoiceManual}
        selectedPart={selectedPart}
        handleHotspotClick={handleHotspotClick}
      />

      {mode !== AppMode.DRAW && (
        <ErrorBoundary label="Panel de IA">
          <InfoPanel
            selectedPart={selectedPart}
            mode={mode}
            onClose={handleCloseInfo}
            quizQuestion={quizQuestion}
            quizStatus={quizStatus}
            onNextQuestion={startNewQuizRound}
            correctAnswerName={quizTarget?.label}
            quizLoadState={quizLoadState}
          />
        </ErrorBoundary>
      )}

      <VoiceControl isActive={isVoiceActive} onCommand={handleVoiceCommand} />

      <WebcamFeed
        showWebcam={showWebcam}
        cameraSupported={cameraSupported}
        cameraError={cameraError}
        gestureState={gestureState}
        videoRef={videoRef}
        canvasRef={canvasRef}
      />

      <div className="absolute bottom-28 left-6 z-50">
        <button
          onClick={() => setMode(mode === AppMode.DRAW ? AppMode.EXPLORE : AppMode.DRAW)}
          className={`px-6 py-3 rounded-2xl flex items-center justify-center gap-2 font-bold transition-all shadow-2xl backdrop-blur-md border ${mode === AppMode.DRAW
            ? 'bg-red-600/90 border-red-400 text-white shadow-[0_0_20px_rgba(220,38,38,0.5)]'
            : 'bg-indigo-600/90 border-indigo-400 text-white hover:bg-indigo-500/90 hover:scale-105'
            }`}
          title="Modo Pizarra (Anotaciones)"
        >
          {mode === AppMode.DRAW ? (
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          ) : (
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
          )}
        </button>
      </div>

      {mode === AppMode.DRAW && (
        <ErrorBoundary label="Pizarra (Excalidraw)">
          <React.Suspense fallback={<div className="absolute inset-0 z-40 flex items-center justify-center bg-gray-900/80 backdrop-blur-sm text-white text-lg font-semibold tracking-wide">Cargando pizarra...</div>}>
            <ExcalidrawEditor onClose={() => setMode(AppMode.EXPLORE)} />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {isTransparencyLoading && (
        <div className="transparency-loader-overlay">
          <div className="loading">
            <svg width="128px" height="96px" viewBox="0 0 64 48">
              <polyline points="0.157 23.954, 14 23.954, 21.843 48, 43 0, 50 24, 64 24" id="back"></polyline>
              <polyline points="0.157 23.954, 14 23.954, 21.843 48, 43 0, 50 24, 64 24" id="front"></polyline>
              <polyline points="0.157 23.954, 14 23.954, 21.843 48, 43 0, 50 24, 64 24" id="front2"></polyline>
            </svg>
          </div>
        </div>
      )}

      {modelLoadState.status === 'loading' && mode !== AppMode.ANATOMY && (
        <ModelLoadingOverlay loadingProgress={loadingProgress} />
      )}

      {mode === AppMode.EVALUATION && <Evaluation onExit={() => setMode(AppMode.EXPLORE)} />}

      {mode === AppMode.ANATOMY && <AnatomyModule onClose={() => setMode(AppMode.EXPLORE)} />}

    </div>
  );
};

export default App;
