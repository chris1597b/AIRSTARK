import { useState, useRef, useEffect } from 'react';
import { AppMode, AsyncState } from '../../../shared/types/index.ts';
import { useAppStore } from '../../../store/useAppStore.ts';

/**
 * Encapsula el estado y los efectos del visor 3D (modelo, carga, transparencia).
 * No cambia comportamiento: solo mueve la lógica fuera de App.tsx.
 */
export function useModelLoading(mode: AppMode, isAuthenticated: boolean) {
  const isTransparent = useAppStore((s) => s.isTransparent);
  const toggleTransparency = useAppStore((s) => s.toggleTransparency);

  const [modelSrc, setModelSrc] = useState<string>('/corazonfilial.glb');
  const [modelLoadState, setModelLoadState] = useState<AsyncState<void>>({ status: 'loading' });
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [isTransparencyLoading, setIsTransparencyLoading] = useState(false);

  const modelViewerRef = useRef<any>(null);
  const prevModelSrcRef = useRef<string>(modelSrc);
  const modelSrcRef = useRef<string>(modelSrc);
  modelSrcRef.current = modelSrc;

  // Adjunta listeners de carga al model-viewer cuando el usuario está autenticado.
  useEffect(() => {
    const viewer = modelViewerRef.current;
    if (!viewer || !isAuthenticated) return;

    const onProgress = (event: any) => {
      const progress = event.detail.totalProgress * 100;
      setLoadingProgress(Math.round(progress));
    };

    const onLoad = () => {
      setTimeout(() => {
        setModelLoadState({ status: 'success', data: undefined });
        setIsTransparencyLoading(false);
      }, 500);
    };

    const onError = (event: any) => {
      const detail = event?.detail || {};
      console.error('[AIRSTARK] Error al cargar modelo 3D:', { src: event?.target?.src || modelSrcRef.current, detail });
      const sourceError = detail?.sourceError || detail?.type;
      setModelLoadState({
        status: 'error',
        message: `No se pudo cargar el modelo 3D (${event?.target?.src || modelSrcRef.current}).${sourceError ? ` Detalle: ${sourceError}` : ''}`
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

  // Cambia la fuente del modelo según modo/transparencia y controla la animación.
  useEffect(() => {
    const nextSrc = mode === AppMode.NAVIGATION && isTransparent ? '/corazoncompleto.glb' : '/corazonfilial.glb';

    if (prevModelSrcRef.current !== nextSrc) {
      prevModelSrcRef.current = nextSrc;
      setModelSrc(nextSrc);
      setModelLoadState({ status: 'loading' });
      setLoadingProgress(0);
    }

    const viewer = modelViewerRef.current;
    if (viewer) {
      if (mode === AppMode.DRAW) {
        if (viewer.pause) viewer.pause();
        viewer.currentTime = 0;
      } else {
        if (viewer.play) viewer.play();
      }
    }
  }, [mode, isTransparent]);

  const handleToggleTransparency = () => {
    setIsTransparencyLoading(true);
    toggleTransparency();
  };

  return {
    modelSrc,
    modelLoadState,
    setModelLoadState,
    loadingProgress,
    setLoadingProgress,
    isTransparencyLoading,
    modelViewerRef,
    handleToggleTransparency,
  };
}
