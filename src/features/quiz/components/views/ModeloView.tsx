import React, { useState, useEffect } from 'react';
import { EvaluationDraft } from '../../types/evaluation.ts';
import { listModels3D } from '../../../evaluation/services/sessionService.ts';

export const ModeloView: React.FC<{ onNext: () => void; onCancel: () => void; config: EvaluationDraft; setConfig: React.Dispatch<React.SetStateAction<EvaluationDraft>> }> = ({ onNext, onCancel, config, setConfig }) => {
  // §17: catálogo real desde Supabase (models_3d). Fallback local si falla la red.
  const [models, setModels] = useState<{ id: string; icon: string; label: string }[]>([
    { id: 'heart', icon: 'cardiology', label: 'Heart' },
    { id: 'brain', icon: 'neurology', label: 'Brain' },
    { id: 'lungs', icon: 'pulmonology', label: 'Lungs' },
    { id: 'kidneys', icon: 'nephrology', label: 'Kidneys' }
  ]);

  useEffect(() => {
    let mounted = true;
    listModels3D()
      .then((rows) => {
        if (!mounted || rows.length === 0) return;
        const iconByKey: Record<string, string> = {
          heart: 'cardiology',
          brain: 'neurology',
          lungs: 'pulmonology',
          kidneys: 'nephrology',
        };
        setModels(rows.map((r) => ({
          id: r.asset_key,
          icon: iconByKey[r.asset_key] ?? 'biotech',
          label: r.name,
        })));
      })
      .catch((err) => console.error('[AIRSTARK] Error cargando modelos 3D:', err));
    return () => { mounted = false; };
  }, []);

  return (
    <div className="w-full max-w-6xl mx-auto flex-1 flex flex-col">
      <header className="mb-10">
        <div className="flex items-center gap-2 text-gray-400 mb-3">
          <span className="material-symbols-outlined text-sm">medical_services</span>
          <span className="text-[10px] font-bold uppercase tracking-[0.2em]">Procedures / Evaluation</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">Selección del Modelo</h1>
        <p className="text-gray-400 mt-2 text-lg max-w-2xl">Seleccione el modelo anatómico para la visualización AR.</p>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 flex-1">
        {/* Left Column: Model Selection */}
        <div className="xl:col-span-12 flex flex-col gap-6">
          <section className="rounded-xl p-6 border-l-4 border-l-cyan-400 flex-1" style={{ background: 'rgba(31,41,55,0.6)', backdropFilter: 'blur(16px)', borderTop: '1px solid rgba(255,255,255,0.1)', borderRight: '1px solid rgba(255,255,255,0.1)', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
            <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-3">
              <span className="material-symbols-outlined text-cyan-400">biotech</span>
              Modelos Disponibles
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              {models.map(m => (
                <button 
                  key={m.id}
                  onClick={() => setConfig({ ...config, modeloSeleccionado: m.id })}
                  className={`flex flex-col items-center justify-center p-8 rounded-lg transition-all group ${
                    config.modeloSeleccionado === m.id 
                    ? 'bg-cyan-400/20 border-2 border-cyan-400 text-cyan-400 shadow-[0_0_15px_rgba(0,255,255,0.2)]' 
                    : 'bg-slate-800/50 border-2 border-transparent border-white/10 text-gray-400 hover:border-gray-400 hover:text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-5xl mb-4 group-hover:scale-110 transition-transform" style={{ fontVariationSettings: config.modeloSeleccionado === m.id ? "'FILL' 1" : "'FILL' 0" }}>{m.icon}</span>
                  <span className="text-sm font-bold uppercase tracking-tight">{m.label}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row justify-end items-center gap-4 mt-8 pt-6 border-t border-white/10">
        <button
          onClick={onCancel}
          className="w-full sm:w-auto h-12 px-8 text-gray-400 font-bold text-xs uppercase tracking-widest hover:text-white transition-colors"
        >
          Cancelar
        </button>
        <button onClick={onNext} className="w-full sm:w-auto h-12 px-8 bg-cyan-400 text-gray-900 font-bold rounded-lg flex items-center justify-center gap-3 hover:bg-cyan-300 transition-all shadow-[0_0_15px_rgba(0,255,255,0.3)] hover:shadow-[0_0_25px_rgba(0,255,255,0.5)] group active:scale-95">
          Continuar
          <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform" style={{ fontSize: '20px' }}>arrow_forward</span>
        </button>
      </div>
    </div>
  );
};
