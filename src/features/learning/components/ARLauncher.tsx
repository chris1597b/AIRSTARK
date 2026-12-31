import React, { useEffect, useRef, useState } from 'react';

/** Modelos .glb disponibles por órgano para realidad aumentada. */
const AR_MODELS: Record<string, string> = { corazon: '/corazonfilial.glb' };

export const hasAR = (organId: string) => Boolean(AR_MODELS[organId]);

/**
 * Lanza la vista en realidad aumentada del órgano, cuando existe un .glb para él.
 * Usa `model-viewer`, ya cargado por la app, y su soporte nativo de WebXR,
 * Scene Viewer y Quick Look. Si el dispositivo no lo soporta, lo dice.
 */
export const ARLauncher: React.FC<{ organId: string; organName: string; onClose: () => void }> = ({ organId, organName, onClose }) => {
  const ref = useRef<any>(null);
  const [state, setState] = useState<'checking' | 'ready' | 'unsupported' | 'none'>(
    AR_MODELS[organId] ? 'checking' : 'none',
  );

  useEffect(() => {
    if (!AR_MODELS[organId]) return;
    const el = ref.current;
    if (!el) return;
    const check = () => setState(el.canActivateAR ? 'ready' : 'unsupported');
    const t = setTimeout(check, 1200);
    el.addEventListener('load', check);
    return () => { clearTimeout(t); el.removeEventListener('load', check); };
  }, [organId]);

  return (
    <div className="fixed inset-0 z-[120] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-label="Realidad aumentada">
      <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <h3 className="m-0 text-[16px] font-bold text-white">Ver {organName} en tu espacio</h3>
        {state === 'none' && (
          <p className="mt-2 mb-0 text-[13px] leading-relaxed text-slate-300">
            Todavía no hay un modelo de realidad aumentada para este órgano. Por ahora está disponible para el corazón;
            el resto llega con los modelos optimizados de la fase 1.
          </p>
        )}
        {state === 'checking' && <p className="mt-2 mb-0 text-[13px] text-slate-400">Comprobando si tu dispositivo soporta RA…</p>}
        {state === 'unsupported' && (
          <p className="mt-2 mb-0 text-[13px] leading-relaxed text-slate-300">
            Este dispositivo o navegador no soporta realidad aumentada. Ábrelo desde un celular con Chrome en Android
            o Safari en iPhone. El modelo 3D sigue funcionando aquí.
          </p>
        )}
        {state === 'ready' && (
          <p className="mt-2 mb-0 text-[13px] leading-relaxed text-slate-300">
            Apunta la cámara a una superficie plana y coloca el modelo a tamaño real.
          </p>
        )}
        {AR_MODELS[organId] && (
          <model-viewer ref={ref} src={AR_MODELS[organId]} ar ar-modes="webxr scene-viewer quick-look"
            style={{ width: '1px', height: '1px', opacity: 0, position: 'absolute' }} />
        )}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose}
            className="flex-1 rounded-xl border border-slate-600 px-3 py-2 text-[13px] font-semibold text-slate-200 hover:bg-white/10">
            Cerrar
          </button>
          {state === 'ready' && (
            <button type="button" onClick={() => { ref.current?.activateAR?.(); onClose(); }}
              className="flex-1 rounded-xl bg-cyan-600 px-3 py-2 text-[13px] font-bold text-white hover:bg-cyan-500">
              Abrir RA
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
