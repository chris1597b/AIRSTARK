import React, { useState, useRef, useEffect } from 'react';
import { ErrorBoundary } from './shared/ui/ErrorBoundary.tsx';
import { ANATOMY_DATA, AnatomicalPart, AppMode, AsyncState } from './shared/types/index.ts';
import { useHandControl } from './features/exploration/hooks/useHandControl.ts';
import { getFriendlyErrorMessage } from './shared/utils/errorUtils.ts';
import { InfoPanel } from './features/exploration/components/InfoPanel.tsx';
import { VoiceControl } from './features/exploration/components/VoiceControl.tsx';
import { ScreenRecorder } from './features/recording/components/ScreenRecorder.tsx';
import { getQuizQuestion } from './shared/lib/geminiService.ts';
const ExcalidrawEditor = React.lazy(() => import('./features/whiteboard/components/ExcalidrawEditor.tsx').then(m => ({ default: m.ExcalidrawEditor })));
import { Evaluation } from './features/quiz/components/Evaluation.tsx';
import { AuthScreen } from './features/auth/components/AuthScreen.tsx';
import { signOut } from './features/auth/services/googleAuth.ts';
import { logout } from './features/quiz/services/evaluationApi.ts';
import { AuthenticatedUser } from './features/quiz/types/evaluation.ts';
import { useAppStore } from './store/useAppStore.ts';
import { useModuleAccess } from './shared/hooks/useModuleAccess.ts';
import { useSupabaseAuth } from './features/auth/hooks/useSupabaseAuth.ts';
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
        'camera-target'?: string; // Added for focus support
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

// Helper for fuzzy matching text (removes accents/diacritics)
const normalizeText = (text: string) => {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
};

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

  // ── Supabase Auth: sincroniza el estado de Supabase con el store Zustand ──
  // Este hook escucha onAuthStateChange y actualiza user/isAuthenticated
  // cuando Supabase completa el OAuth callback de Google.
  const { logout: supabaseLogout } = useSupabaseAuth();

  // Feature Support State
  const cameraSupported = useAppStore((s) => s.camera);
  const cameraReason = useAppStore((s) => s.cameraReason);
  const speechSupported = useAppStore((s) => s.speechRecognition);
  const initFeatureSupport = useAppStore((s) => s.initFeatureSupport);

  // Quiz State
  const quizTarget = useAppStore((s) => s.quizTarget);
  const setQuizTarget = useAppStore((s) => s.setQuizTarget);
  
  const quizQuestion = useAppStore((s) => s.quizQuestion);
  const setQuizQuestion = useAppStore((s) => s.setQuizQuestion);
  
  const quizStatus = useAppStore((s) => s.quizStatus);
  const setQuizStatus = useAppStore((s) => s.setQuizStatus);
  
  const [quizLoadState, setQuizLoadState] = useState<AsyncState<void>>({ status: 'idle' });

  const [cameraOrbit, setCameraOrbit] = useState("0deg 75deg 105%");
  const [cameraTarget, setCameraTarget] = useState("auto");
  const [showWebcam, setShowWebcam] = useState(true);
  const [isVoiceManual, setIsVoiceManual] = useState(false);
  const isTransparent = useAppStore((s) => s.isTransparent);
  const toggleTransparency = useAppStore((s) => s.toggleTransparency);
  const setIsTransparent = useAppStore((s) => s.setIsTransparent);
  const [modelSrc, setModelSrc] = useState<string>('/corazonfilial.glb');
  const [lockedOrbit, setLockedOrbit] = useState<{ theta: number, phi: number } | null>(null);
  
  // Loader runs when model starts downloading (after auth)
  const [modelLoadState, setModelLoadState] = useState<AsyncState<void>>({ status: 'loading' });
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [isTransparencyLoading, setIsTransparencyLoading] = useState(false);

  const modelViewerRef = useRef<any>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Custom Hook handles MediaPipe logic (only active if user is authenticated, camera supported, and webcam shown)
  const { gestureState, orbitOutput, cameraError } = useHandControl(videoRef, canvasRef, isAuthenticated && showWebcam && cameraSupported);

  // Sync React camera-orbit state only when gesture MODE changes (not every frame).
  // The actual per-frame orbit updates are now written directly to the DOM inside
  // useHandControl via requestAnimationFrame, bypassing React state for zero-lag rendering.
  useEffect(() => {
    if (!showWebcam || !isAuthenticated || !cameraSupported) return;
    if (gestureState.mode === 'IDLE' || gestureState.mode === 'VOICE' || gestureState.mode === 'LOCKED') {
      // When gesture stops, sync React state to the last value the hook wrote
      // so subsequent camera-controls clicks are consistent.
      setCameraOrbit(orbitOutput.current);
    }
  }, [gestureState.mode, showWebcam, isAuthenticated, cameraSupported]);

  // Restore session & detect feature support on mount
  useEffect(() => {
    checkAuthOnMount();
    initFeatureSupport();
  }, [checkAuthOnMount, initFeatureSupport]);

  // Handle Model Loading Events
  // Runs whenever isAuthenticated changes (since the viewer is rendered conditionally on isAuthenticated)
  useEffect(() => {
    const viewer = modelViewerRef.current;
    if (!viewer) return;

    const onProgress = (event: any) => {
      const progress = event.detail.totalProgress * 100;
      setLoadingProgress(Math.round(progress));
    };

    const onLoad = () => {
      // Small delay for smooth transition after model is fully loaded
      setTimeout(() => {
        setModelLoadState({ status: 'success', data: undefined });
        setIsTransparencyLoading(false);
      }, 500);
    };

    const onError = (event: any) => {
      const detail = event?.detail || {};
      console.error('[AIRSTARK] Error al cargar modelo 3D:', { src: event?.target?.src || modelSrc, detail });
      const sourceError = detail?.sourceError || detail?.type;
      setModelLoadState({
        status: 'error',
        message: `No se pudo cargar el modelo 3D (${event?.target?.src || modelSrc}).${sourceError ? ` Detalle: ${sourceError}` : ''}`
      });
    };

    viewer.addEventListener('progress', onProgress);
    viewer.addEventListener('load', onLoad);
    viewer.addEventListener('error', onError);

    return () => {
      viewer.removeEventListener('progress', onProgress);
      viewer.removeEventListener('load', onLoad);
      viewer.removeEventListener('error', onError);
    };
  }, [isAuthenticated]);

  const handleAuthenticated = (user: AuthenticatedUser) => {
    setUser(user);
    setAuthenticated(true);
    // Restart model loading state
    setModelLoadState({ status: 'loading' });
    setLoadingProgress(0);
  };

  const handleGuest = () => {
    setUser(null);
    setAuthenticated(true); // guest access allowed
    // Restart model loading state
    setModelLoadState({ status: 'loading' });
    setLoadingProgress(0);
  };

  const handleLogout = async () => {
    signOut(currentUser?.email);
    logoutAction();
    await logout();
    await supabaseLogout();
  };

  // --- QUIZ LOGIC ---

  const startNewQuizRound = async () => {
    // Guard: prevent duplicate concurrent requests (e.g. double-click on Reintentar)
    if (quizStatus === 'LOADING') return;

    setQuizStatus('LOADING');
    setQuizLoadState({ status: 'loading' });
    setQuizQuestion(null);
    setSelectedPart(null); // Clear any previous selection

    // Reset camera for the new question
    setCameraOrbit("0deg 75deg 105%");
    setCameraTarget("auto");
    setLockedOrbit(null);

    // Pick random part
    const randomIndex = Math.floor(Math.random() * ANATOMY_DATA.length);
    const target = ANATOMY_DATA[randomIndex];
    setQuizTarget(target);

    // Get vignette from Gemini
    try {
      const question = await getQuizQuestion(target.label);
      setQuizQuestion(question);
      setQuizStatus('WAITING_FOR_USER');
      setQuizLoadState({ status: 'success', data: undefined });
    } catch (err: any) {
      setQuizLoadState({ status: 'error', message: getFriendlyErrorMessage(err) });
      setQuizStatus('IDLE');
    }
  };

  // Trigger quiz start when mode changes to QUIZ
  useEffect(() => {
    if (mode === AppMode.QUIZ) {
      startNewQuizRound();
    } else {
      // Reset quiz state when leaving quiz mode
      setQuizTarget(null);
      setQuizQuestion(null);
      setQuizStatus('IDLE');
    }
  }, [mode]);


  const handleHotspotClick = (clickedPart: AnatomicalPart) => {
    if (mode === AppMode.EXPLORE) {
      setSelectedPart(clickedPart);
    } else if (mode === AppMode.QUIZ) {
      // Evaluate answer
      if (quizStatus !== 'WAITING_FOR_USER' && quizStatus !== 'INCORRECT') return;

      if (quizTarget && clickedPart.id === quizTarget.id) {
        setQuizStatus('CORRECT');
        setSelectedPart(clickedPart); // Show info for the correct part
      } else {
        setQuizStatus('INCORRECT');
        // Do not set selectedPart so the panel doesn't switch to explore mode logic
      }
    }

    // --- CAMERA: Rotate to face the exact hotspot location ---
    // User request: No camera movement when clicking hotspots in QUIZ mode
    if (mode === AppMode.QUIZ) return;

    const viewer = document.getElementById('heart-viewer') as any;
    if (!viewer) return;
    const hotspotData = viewer.queryHotspot(clickedPart.id);
    if (!hotspotData) return;

    // Use real world-space position and normal returned by model-viewer
    const pos = hotspotData.position;   // {x, y, z} world coords
    const norm = hotspotData.normal;    // {x, y, z} surface normal in world space

    const nx = norm?.x ?? 0;
    const ny = norm?.y ?? 0;
    const nz = norm?.z ?? 0;

    // Convert surface normal to model-viewer spherical orbit angles
    // Camera should be ALONG the normal direction from the hotspot position
    const theta = Math.atan2(nx, nz) * (180 / Math.PI);
    const phiRad = Math.atan2(ny, Math.sqrt(nx * nx + nz * nz));
    const phi = 90 - phiRad * (180 / Math.PI);

    // Set camera-target to exact hotspot world position (camera looks AT the hotspot)
    setCameraTarget(`${pos.x}m ${pos.y}m ${pos.z}m`);
    // Orbit around that point from the direction the normal points, at a very close distance 
    const distance = clickedPart.isInternal ? "0.15m" : "105%";
    setCameraOrbit(`${theta}deg ${phi}deg ${distance}`);

    // Lock rotation ONLY in Explore mode
    if (mode === AppMode.EXPLORE) {
      setLockedOrbit({ theta, phi });
    }
  };

  const handleVoiceCommand = (command: string) => {
    const normalizedCmd = normalizeText(command);
    console.log("Voice Command Received:", normalizedCmd);

    // 1. Check for commands
    if (normalizedCmd.includes('cerrar') || normalizedCmd.includes('ocultar')) {
      handleCloseInfo();
      return;
    }
    if (normalizedCmd.includes('explorar') || normalizedCmd.includes('modo explorar')) {
      setMode(AppMode.EXPLORE);
      return;
    }
    if (normalizedCmd.includes('quiz') || normalizedCmd.includes('examen') || normalizedCmd.includes('prueba')) {
      setMode(AppMode.QUIZ);
      return;
    }
    if (normalizedCmd.includes('navegacion') || normalizedCmd.includes('modo navegacion')) {
      setMode(AppMode.NAVIGATION);
      return;
    }

    // 2. Check for anatomical parts
    // Improved Logic: Find the "best" match (longest keyword found)
    // This prevents generic keywords like "pulmonar" from shadowing specific ones like "venas pulmonares"
    let bestMatch: AnatomicalPart | null = null;
    let maxMatchLength = 0;

    ANATOMY_DATA.forEach(part => {
      part.keywords.forEach(keyword => {
        const normalizedKey = normalizeText(keyword);
        if (normalizedCmd.includes(normalizedKey)) {
          // If this match is more specific (longer), prefer it
          if (normalizedKey.length > maxMatchLength) {
            maxMatchLength = normalizedKey.length;
            bestMatch = part;
          }
        }
      });
    });

    if (bestMatch) {
      console.log("Voice Match Found:", bestMatch.label);
      handleHotspotClick(bestMatch);
    }
  };

  const handleCloseInfo = () => {
    setSelectedPart(null);
    setCameraOrbit("0deg 75deg 105%");
    setCameraTarget("auto");
    setLockedOrbit(null);
  };

  // Effect to reset camera and selections when switching modes
  useEffect(() => {
    setCameraOrbit("0deg 75deg 105%");
    setCameraTarget("auto");
    setLockedOrbit(null);
    setSelectedPart(null);

    // Reset transparency when leaving navigation mode
    if (mode !== AppMode.NAVIGATION) {
      setIsTransparent(false);
    }
  }, [mode]);

  // Effect to handle model source changes based on mode and transparency
  const prevModelSrcRef = useRef<string>(modelSrc);
  useEffect(() => {
    const nextSrc = mode === AppMode.NAVIGATION && isTransparent ? '/corazoncompleto.glb' : '/corazonfilial.glb';

    // Solo reiniciar el loader si el archivo cambia de verdad; si no, model-viewer
    // no vuelve a emitir 'load' y el overlay de carga quedaría pegado.
    if (prevModelSrcRef.current !== nextSrc) {
      prevModelSrcRef.current = nextSrc;
      setModelSrc(nextSrc);
      setModelLoadState({ status: 'loading' });
      setLoadingProgress(0);
    }

    // Imperative control of model animation (autoplay)
    const viewer = modelViewerRef.current;
    if (viewer) {
      if (mode === AppMode.DRAW) {
        if (viewer.pause) viewer.pause();
        viewer.currentTime = 0; // Cut off the animation completely
      } else {
        if (viewer.play) viewer.play();
      }
    }
  }, [mode, isTransparent]);

  // Function specifically to toggle transparency with loading feedback
  const handleToggleTransparency = () => {
    setIsTransparencyLoading(true);
    toggleTransparency();
  };
  const toggleWebcam = () => setShowWebcam(!showWebcam);
  const toggleVoice = () => setIsVoiceManual(!isVoiceManual);



  // Determine if voice is active (either via Hand Gesture OR Manual Toggle)
  const isVoiceActive = gestureState.mode === 'VOICE' || isVoiceManual;

  // Module Access Stubs (called unconditionally before any early return)
  const hasExploreAccess = useModuleAccess('exploration');
  const hasQuizAccess = useModuleAccess('quiz');
  const hasNavigationAccess = useModuleAccess('navigation');
  // const hasClinicalCaseAccess = useModuleAccess('clinical-case'); // Not explicitly matched to a mode yet, but available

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

      {/* 3D Viewer — Error Boundary */}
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
              {/* Pulse Ring for selected/hovered hotspots */}
              {(isSelected || true) && (
                <div className={`pulse-ring ${isSelected ? 'border-red-500' : 'border-white opacity-0'}`}></div>
              )}

              {/* Tooltip Label - VISIBLE ON HOVER OR SELECTION */}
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
                {/* Decorative Indicator */}
                <div className="absolute right-full top-1/2 -translate-y-1/2 border-[6px] border-transparent border-r-gray-950/90"></div>
              </div>
            </button>
          );
        })}
      </model-viewer>
      </ErrorBoundary>

      {/* Error Message if Model Fails */}
      {modelLoadState.status === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-950 z-50">
          <div className="relative w-full max-w-md p-8 rounded-2xl border border-red-800 bg-gray-900/90 backdrop-blur-xl shadow-2xl text-center">
            <h2 className="text-2xl text-red-500 font-bold mb-2">Error de Carga</h2>
            <p className="text-gray-300">{modelLoadState.message}</p>
            <p className="text-gray-500 text-sm mt-2">Asegúrate de que el archivo existe en la carpeta del proyecto.</p>
          </div>
        </div>
      )}

      {/* Camera Error Info */}
      <div className="hidden" id="camera-error-handler">
        {/* Este div podría ser usado para inyectar errores de MediaPipe si fuera necesario */}
      </div>

      {/* Aviso cuando la cámara no está disponible (HTTP, navegador o app externa como eShare) */}
      {cameraReason && (
        <div className="absolute top-4 left-4 z-[70] max-w-xs px-4 py-2 rounded-xl bg-amber-950/90 border border-amber-500/50 text-amber-200 text-xs shadow-lg">
          <span className="font-bold">Cámara no disponible: </span>{cameraReason}
        </div>
      )}



      {/* UI Overlay: Top Bar (Reubica botones grabando y cámara cuando está en DRAW) */}
      <div
        className={`absolute pointer-events-none z-[60] transition-all duration-500 ease-in-out flex ${mode === AppMode.DRAW
            ? 'top-3 right-32 flex-row items-start'
            : 'top-0 left-0 w-full p-4 justify-end items-center'
          }`}
      >
        <div className={`pointer-events-auto flex items-center gap-4 ${mode === AppMode.DRAW ? 'flex-row' : ''}`}>
          {/* Screen Recorder */}
          <ScreenRecorder />

          {/* Mode Toggle (Hidden in DRAW mode) */}
          <div className={`bg-gray-800 rounded-full p-1 flex shadow-lg border border-gray-700 transition-opacity ${mode === AppMode.DRAW ? 'hidden' : 'opacity-100'}`}>
            <button
              onClick={() => setMode(AppMode.EXPLORE)}
              className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all ${mode === AppMode.EXPLORE ? 'bg-teal-600 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
            >
              Explorar
            </button>
            <button
              onClick={() => setMode(AppMode.NAVIGATION)}
              className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all ${mode === AppMode.NAVIGATION ? 'bg-blue-500 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
            >
              Navegación
            </button>
            <button
              onClick={() => setMode(AppMode.QUIZ)}
              className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all ${mode === AppMode.QUIZ ? 'bg-red-600 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
            >
              Casos
            </button>
            <button
              onClick={() => setMode(AppMode.EVALUATION)}
              className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all ${mode === AppMode.EVALUATION ? 'bg-indigo-600 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
            >
              Evaluación
            </button>
          </div>

          {/* Transparency Toggle - ONLY IN NAVIGATION MODE */}
          {mode === AppMode.NAVIGATION && (
            <button
              onClick={handleToggleTransparency}
              className={`px-4 py-2 rounded-full border border-blue-500/50 transition-all font-semibold text-sm shadow-lg backdrop-blur-md
                ${isTransparent ? 'bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.5)]' : 'bg-black/40 text-blue-400 hover:bg-blue-900/30'}
              `}
            >
              {isTransparent ? 'Cara Interna' : 'Cara Externa'}
            </button>
          )}



          {/* User Avatar + Logout (Hidden in DRAW) */}
          {mode !== AppMode.DRAW && (
            <div className="flex items-center gap-2">
              {currentUser ? (
                <>
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
                    <img
                      src={currentUser.picture}
                      alt={currentUser.name}
                      className="w-6 h-6 rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <span className="text-xs font-medium text-gray-300 max-w-[100px] truncate">{currentUser.given_name}</span>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-7 h-7 rounded-full flex items-center justify-center bg-gray-800/80 border border-gray-700 text-gray-400 hover:text-red-400 hover:border-red-500/50 transition-all text-xs"
                    title="Cerrar sesión"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                  </button>
                </>
              ) : (
                <span className="text-[10px] font-semibold uppercase tracking-widest text-gray-500 px-2 py-1 rounded-full bg-white/5 border border-white/10">Invitado</span>
              )}
            </div>
          )}

          {/* Manual Voice Toggle & Hotspot List Dropdown (Hidden in DRAW) */}
          <div className={`relative transition-opacity ${mode === AppMode.DRAW ? 'hidden' : 'opacity-100'}`}>
            {speechSupported ? (
              <button
                onClick={toggleVoice}
                className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all shadow-lg ${isVoiceActive ? 'bg-red-600 border-red-400 text-white animate-pulse' : 'bg-gray-800 border-gray-600 text-gray-400 hover:text-white'}`}
                title="Activar Voz"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
              </button>
            ) : (
              <div
                className="px-3 py-1.5 rounded-full bg-gray-800/80 border border-gray-700 text-gray-400 text-xs font-medium flex items-center gap-1.5 cursor-not-allowed select-none"
                title="El reconocimiento de voz requiere Chrome, Edge o Brave (Firefox no lo soporta)"
              >
                <svg className="w-3.5 h-3.5 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
                <span>Voz (Chrome/Edge/Brave)</span>
              </div>
            )}

            {/* Hotspot Dropdown List */}
            {speechSupported && isVoiceActive && (
              <div className="absolute top-12 right-0 w-64 max-h-[50vh] bg-gray-900/90 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300 z-[100]">
                <div className="p-4 border-b border-white/5 bg-white/5">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                    Comandos de Voz / Lista
                  </h3>
                </div>
                <div className="overflow-y-auto max-h-[calc(50vh-4rem)] p-2 custom-scrollbar">
                  {ANATOMY_DATA.map((part) => (
                    <button
                      key={part.id}
                      onClick={() => {
                        handleHotspotClick(part);
                        if (isVoiceManual) setIsVoiceManual(false); // Close if manual
                      }}
                      className={`
                        w-full text-left px-4 py-3 rounded-xl transition-all flex items-center gap-3 group
                        ${selectedPart?.id === part.id
                          ? 'bg-red-600/20 text-red-400 border border-red-500/30'
                          : 'text-gray-300 hover:bg-white/5 border border-transparent'}
                      `}
                    >
                      <div className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${selectedPart?.id === part.id ? 'bg-red-500 scale-125' : 'bg-gray-600 group-hover:bg-red-400'}`}></div>
                      <span className="text-sm font-medium">{part.label}</span>
                    </button>
                  ))}
                </div>
                <div className="p-3 bg-black/40 text-[10px] text-gray-500 text-center italic border-t border-white/5">
                  Menciona el nombre o selecciona de la lista
                </div>
              </div>
            )}
          </div>

          {/* Webcam Toggle (Hidden if camera is not supported) */}
          {cameraSupported && (
            <div className="relative group">
              <button
                onClick={toggleWebcam}
                className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all shadow-lg 
                  ${cameraError && showWebcam ? 'bg-red-900 border-red-500 text-red-300' :
                  showWebcam ? 'bg-blue-600 border-blue-400 text-white' : 'bg-gray-800 border-gray-600 text-gray-400 hover:text-white'}`}
                title={cameraError ? 'Error de cámara' : 'Gestos de Mano'}
              >
                ✋
              </button>
              {cameraError && showWebcam && (
                <div className="absolute top-12 right-0 bg-red-900 text-red-200 text-xs px-3 py-1 rounded shadow-lg whitespace-nowrap">
                  {cameraError}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Info Sidebar (Se oculta durante la Pizarra para evitar superposición) — Error Boundary */}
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

      {/* Voice Control Component (Headless but functional) */}
      <VoiceControl isActive={isVoiceActive} onCommand={handleVoiceCommand} />

      {/* Gesture Status & Webcam Feed (Only if camera is supported) */}
      {cameraSupported && (
        <div className={`absolute bottom-6 right-6 transition-all duration-500 ease-in-out z-30 ${showWebcam ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'}`}>
          <div className={`relative rounded-lg overflow-hidden border-2 shadow-2xl w-64 h-48 bg-black transition-colors duration-300 ${gestureState.mode === 'ROTATING' ? 'border-teal-400' :
            gestureState.mode === 'LOCKED' ? 'border-red-500' :
              gestureState.mode === 'VOICE' ? 'border-pink-500' :
                gestureState.mode === 'ZOOMING' ? 'border-blue-400' : 'border-gray-600'
            }`}>
            <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover transform -scale-x-100" autoPlay muted playsInline></video>
            <canvas ref={canvasRef} className="absolute inset-0 w-full h-full transform -scale-x-100"></canvas>

            {/* Status Text */}
            <div className="absolute bottom-0 w-full bg-black/60 backdrop-blur-sm p-2 text-center">
              <p className="text-xs font-bold uppercase tracking-widest text-white">
                {gestureState.mode === 'IDLE' ? 'Esperando Mano...' :
                  gestureState.mode === 'ROTATING' ? 'Rotando' :
                    gestureState.mode === 'ZOOMING' ? 'Zoom' :
                      gestureState.mode === 'LOCKED' ? 'Pausado' :
                        gestureState.mode === 'VOICE' ? 'Voz' : gestureState.mode}
              </p>
            </div>
          </div>

          {/* Gesture Legend */}
          {showWebcam && (
            <div className="mt-2 bg-black/50 backdrop-blur rounded p-2 text-xs text-gray-300 grid grid-cols-2 gap-2">
              <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-teal-400"></span> Mano (Rotar)</div>
              <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500"></span> Puño (Parar)</div>
              <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400"></span> Índice (Zoom)</div>
              <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-pink-500"></span> Shaka (Voz)</div>
            </div>
          )}
        </div>
      )}

      {/* Excalidraw Overlay Toggle Button (Bottom-Left shifted up) */}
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
            <>
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
             
            </>
          ) : (
            <>
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
              
            </>
          )}
        </button>
      </div>

      {/* Excalidraw Editor Overlay — Error Boundary */}
      {mode === AppMode.DRAW && (
        <ErrorBoundary label="Pizarra (Excalidraw)">
          <React.Suspense fallback={<div className="absolute inset-0 z-40 flex items-center justify-center bg-gray-900/80 backdrop-blur-sm text-white text-lg font-semibold tracking-wide">Cargando pizarra...</div>}>
            <ExcalidrawEditor onClose={() => setMode(AppMode.EXPLORE)} />
          </React.Suspense>
        </ErrorBoundary>
      )}

      {/* Transparency transition loader Overlay */}
      {isTransparencyLoading && (
        <div className="transparency-loader-overlay">
          <div className="loading">
            <svg width="128px" height="96px" viewBox="0 0 64 48">
              <polyline
                points="0.157 23.954, 14 23.954, 21.843 48, 43 0, 50 24, 64 24"
                id="back"
              ></polyline>
              <polyline
                points="0.157 23.954, 14 23.954, 21.843 48, 43 0, 50 24, 64 24"
                id="front"
              ></polyline>
              <polyline
                points="0.157 23.954, 14 23.954, 21.843 48, 43 0, 50 24, 64 24"
                id="front2"
              ></polyline>
            </svg>
          </div>
        </div>
      )}

      {/* Premium Loading Screen Overlay */}
      {modelLoadState.status === 'loading' && (
        <div className="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-gray-900 overflow-hidden">
          {/* Background Decorative Elements */}
          <div className="absolute inset-0 opacity-20">
            <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-red-600 rounded-full blur-[120px] animate-pulse"></div>
            <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-teal-600 rounded-full blur-[120px] animate-pulse delay-700"></div>
          </div>

          <div className="relative z-10 flex flex-col items-center max-w-sm w-full px-6 text-center">
            {/* Official Logo Animation - No Bounce */}
            <div className="relative mb-12">
              <div className="w-48 h-48 flex items-center justify-center shadow-[0_0_80px_rgba(255,255,255,0.25)] rounded-full overflow-hidden">
                <img src="/logo_airstark.jpg" alt="AIRSTARK Logo" className="w-full h-full object-cover" />
              </div>
              <div className="absolute inset-0 w-48 h-48 border-4 border-white rounded-full animate-ping opacity-20"></div>
            </div>

            <p className="text-gray-400 text-sm font-medium uppercase tracking-widest mb-8">Sincronizando Sistema Anatómico</p>

            {/* Progress Bar */}
            <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden border border-white/5 shadow-inner mb-4 relative">
              <div
                className="h-full bg-gradient-to-r from-teal-500 via-red-500 to-blue-500 bg-[length:200%_auto] animate-[gradient_3s_linear_infinite] transition-all duration-300 ease-out shadow-[0_0_15px_rgba(20,184,166,0.5)]"
                style={{ width: `${loadingProgress}%` }}
              ></div>
            </div>

            <div className="flex justify-between w-full text-[10px] font-bold text-gray-500">
              <span className="uppercase tracking-tighter">{loadingProgress < 100 ? 'Cargando Estructuras...' : 'Iniciando Interfaz...'}</span>
              <span>{loadingProgress}%</span>
            </div>
          </div>

          {/* Style for the animated gradient progress bar */}
          <style>{`
            @keyframes gradient {
              0% { background-position: 0% 50%; }
              50% { background-position: 100% 50%; }
              100% { background-position: 0% 50%; }
            }
          `}</style>
        </div>
      )}

      {mode === AppMode.EVALUATION && <Evaluation onExit={() => setMode(AppMode.EXPLORE)} />}

    </div >
  );
};

export default App;