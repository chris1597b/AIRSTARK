import React, { useCallback, useEffect, useRef, useState } from 'react';

interface AnatomyViewerProps {
  /** IDs de concepto (FMA) que deben verse. */
  visibleIds: string[];
  /** Todos los IDs de concepto del GLB. */
  partIds: string[];
}

/** GLB con las partes de BodyParts3D; cada nodo lleva el ID de concepto FMA. */
export const ANATOMY_MODEL_SRC = '/models/anatomy/bodyparts3d.glb';

/**
 * Visor 3D del módulo Anatomía.
 *
 * Usa <model-viewer> (ya cargado en index.html) y activa/oculta partes por ID:
 * el GLB tiene un nodo por concepto FMA, y aquí se cambia su visibilidad en la escena.
 */
export const AnatomyViewer: React.FC<AnatomyViewerProps> = ({ visibleIds, partIds }) => {
  const viewerRef = useRef<any>(null);
  const sceneRef = useRef<any>(null);
  const nodesRef = useRef<Map<string, any[]>>(new Map());
  const visibleIdsRef = useRef<Set<string>>(new Set(visibleIds));
  const partIdsRef = useRef<Set<string>>(new Set(partIds));

  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  visibleIdsRef.current = new Set(visibleIds);
  partIdsRef.current = new Set(partIds);

  const applyVisibility = useCallback(() => {
    const scene = sceneRef.current;
    const nodes = nodesRef.current;
    if (!scene || nodes.size === 0) return;

    nodes.forEach((objects, id) => {
      const visible = visibleIdsRef.current.has(id);
      objects.forEach((obj) => {
        obj.visible = visible;
      });
    });

    if (typeof scene.queueRender === 'function') scene.queueRender();
    if (typeof scene.updateShadow === 'function') scene.updateShadow();
  }, []);

  useEffect(() => {
    applyVisibility();
  }, [visibleIds, applyVisibility]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;

    const onProgress = (event: any) => {
      const total = event?.detail?.totalProgress ?? 0;
      setProgress(Math.round(total * 100));
    };

    const onLoad = () => {
      try {
        const symbols = Object.getOwnPropertySymbols(viewer);
        const sceneSymbol = symbols.find((s) => s.description === 'scene');
        const scene = sceneSymbol ? (viewer as any)[sceneSymbol] : null;

        if (!scene) {
          setLoadState('error');
          setErrorMessage('No se pudo acceder a la escena del visor 3D.');
          return;
        }

        const found = new Map<string, any[]>();
        const wanted = partIdsRef.current;
        scene.traverse((obj: any) => {
          const name = obj?.name;
          if (!name || !wanted.has(name)) return;
          const list = found.get(name) ?? [];
          list.push(obj);
          found.set(name, list);
        });

        sceneRef.current = scene;
        nodesRef.current = found;
        applyVisibility();

        if (found.size === 0) {
          setLoadState('error');
          setErrorMessage('El modelo cargó, pero no se encontraron partes por ID.');
          return;
        }

        setLoadState('ready');
      } catch (error) {
        console.error('[AIRSTARK] Error al preparar el visor de Anatomía:', error);
        setLoadState('error');
        setErrorMessage('No se pudo preparar la visibilidad por ID.');
      }
    };

    const onError = () => {
      setLoadState('error');
      setErrorMessage(`No se pudo cargar el modelo 3D (${ANATOMY_MODEL_SRC}).`);
    };

    viewer.addEventListener('progress', onProgress);
    viewer.addEventListener('load', onLoad);
    viewer.addEventListener('error', onError);

    return () => {
      viewer.removeEventListener('progress', onProgress);
      viewer.removeEventListener('load', onLoad);
      viewer.removeEventListener('error', onError);
    };
  }, [applyVisibility]);

  return (
    <div className="absolute inset-0 z-0">
      <model-viewer
        id="anatomy-viewer"
        ref={viewerRef}
        src={ANATOMY_MODEL_SRC}
        camera-controls
        disable-pan
        touch-action="pan-y"
        camera-orbit="0deg 78deg 105%"
        field-of-view="30deg"
        tone-mapping="neutral"
        environment-image="neutral"
        exposure="0.75"
        shadow-intensity="0"
        interaction-prompt="none"
        style={{ width: '100%', height: '100%', backgroundColor: '#000' }}
      />

      {loadState === 'loading' && (
        <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center">
          <div className="bg-gray-900/80 border border-gray-700 rounded-xl px-4 py-3 text-center">
            <p className="text-gray-300 text-sm font-semibold">Cargando modelo 3D…</p>
            <p className="text-gray-500 text-xs mt-1">{progress}%</p>
          </div>
        </div>
      )}

      {loadState === 'error' && (
        <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center p-6">
          <div className="bg-gray-900/90 border border-red-800 rounded-xl px-4 py-3 text-center max-w-sm">
            <p className="text-red-400 text-sm font-semibold">Error en el visor 3D</p>
            <p className="text-gray-300 text-xs mt-1">{errorMessage}</p>
          </div>
        </div>
      )}
    </div>
  );
};
