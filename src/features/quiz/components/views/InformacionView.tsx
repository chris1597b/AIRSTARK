import React, { Dispatch, SetStateAction } from 'react';
import { EvaluationDraft } from '../../types/evaluation.ts';

export const InformacionView: React.FC<{ onNext: () => void; config: EvaluationDraft; setConfig: Dispatch<SetStateAction<EvaluationDraft>> }> = ({ onNext, config, setConfig }) => {
  return (
    <div className="w-full max-w-6xl mx-auto flex-1 flex flex-col">
      {/* Header */}
      <header className="mb-8">
        <div className="flex items-center gap-2 text-gray-400 mb-2">
          <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>medical_services</span>
          <span className="text-xs font-bold uppercase tracking-widest">Procedimientos / Evaluación</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white">Información General</h1>
        <p className="text-gray-400 mt-2">Datos iniciales de la sesión</p>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 flex-1">
        {/* Columna Izquierda */}
        <div className="xl:col-span-4 space-y-6">

          {/* Fecha de Creación / Programación */}
          <section className="relative overflow-hidden rounded-xl p-6" style={{ background: 'rgba(31,41,55,0.6)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div className="absolute top-0 left-0 w-1 h-full bg-cyan-400 rounded-l-xl" />
            <div className="mb-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 block" htmlFor="fecha-activacion">
                Fecha de Activación
              </label>
              <input 
                id="fecha-activacion"
                type="date"
                value={config.fechaActivacion}
                onChange={(e) => setConfig({ ...config, fechaActivacion: e.target.value })}
                className="w-full bg-gray-900/60 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 transition-all duration-200 [color-scheme:dark]"
              />
            </div>
          </section>

          {/* Duración */}
          <section className="relative rounded-xl p-6" style={{ background: 'rgba(31,41,55,0.6)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div className="absolute top-0 left-0 w-1 h-full bg-gray-600 rounded-l-xl" />
            <h2 className="text-xl font-semibold text-white mb-6 flex items-center gap-2">
              <span className="material-symbols-outlined text-gray-400" style={{ fontSize: '22px' }}>timer</span>
              Duración
            </h2>
            <div className="mb-4">
              <div className="flex justify-between items-end mb-3">
                <label className="text-gray-400 text-xs font-bold uppercase tracking-wider" htmlFor="duracion-minutos">Tiempo Límite (Minutos)</label>
                <div className="bg-gray-800/80 px-3 py-1 rounded border border-white/10 flex items-center gap-1">
                  <input 
                    id="duracion-minutos"
                    type="number"
                    min={3}
                    max={180}
                    value={config.duracionMinutos}
                    onChange={e => setConfig({ ...config, duracionMinutos: Number(e.target.value) })}
                    className="w-16 bg-transparent text-2xl font-bold text-cyan-400 text-right focus:outline-none appearance-none"
                    style={{ MozAppearance: 'textfield' }}
                  />
                  <span className="text-xs font-bold text-gray-400 ml-1">MIN</span>
                </div>
              </div>
              <div className="relative w-full">
                <input
                  className="w-full h-1 rounded-full appearance-none cursor-pointer"
                  type="range"
                  min={3}
                  max={180}
                  value={config.duracionMinutos}
                  onChange={e => setConfig({ ...config, duracionMinutos: Number(e.target.value) })}
                  style={{
                    background: `linear-gradient(to right, #22d3ee ${((config.duracionMinutos - 3) / 177) * 100}%, #374151 ${((config.duracionMinutos - 3) / 177) * 100}%)`
                  }}
                />
                <div className="flex justify-between text-xs text-gray-500 mt-2">
                  <span>3 min</span>
                  <span>180 min</span>
                </div>
              </div>
            </div>
          </section>

          {/* Estado de sesión */}
          <section className="relative overflow-hidden rounded-xl p-6" style={{ background: 'rgba(31,41,55,0.6)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div className="absolute top-0 left-0 w-1 h-full bg-cyan-400 rounded-l-xl" />
            <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 block">Estado de la Sesión</label>
            <div className="flex gap-4">
              <label className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg cursor-pointer border transition-all ${config.estado === 'ACTIVA' ? 'bg-cyan-400/20 border-cyan-400 text-cyan-400' : 'bg-gray-900/60 border-white/10 text-gray-400 hover:border-gray-400'}`}>
                <input 
                  type="radio" 
                  name="estado" 
                  value="ACTIVA" 
                  checked={config.estado === 'ACTIVA'} 
                  onChange={() => setConfig({ ...config, estado: 'ACTIVA' })} 
                  className="hidden" 
                />
                {config.estado === 'ACTIVA' && <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />}
                ACTIVA
              </label>
              <label className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg cursor-pointer border transition-all ${config.estado === 'DESACTIVA' ? 'bg-gray-700 border-gray-400 text-white' : 'bg-gray-900/60 border-white/10 text-gray-400 hover:border-gray-400'}`}>
                <input 
                  type="radio" 
                  name="estado" 
                  value="DESACTIVA" 
                  checked={config.estado === 'DESACTIVA'} 
                  onChange={() => setConfig({ ...config, estado: 'DESACTIVA' })} 
                  className="hidden" 
                />
                DESACTIVA
              </label>
            </div>
            <p className="text-[11px] text-gray-500 mt-3">Toda sesión nueva inicia en espera en Supabase; el estado cambia solo cuando hay actividad.</p>
          </section>
        </div>

        {/* Columna Derecha */}
        <div className="xl:col-span-8 flex flex-col">
          <section className="rounded-xl p-6 flex-1 flex flex-col relative" style={{ background: 'rgba(31,41,55,0.6)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div className="absolute top-0 left-0 w-1 h-full bg-gray-600 rounded-l-xl" />

            <div className="space-y-8 flex-1">
              {/* Nombre de la sesión */}
              <div className="group">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2" htmlFor="session-name">
                  Nombre de la Sesión
                </label>
                <div className="relative">
                  <input
                    id="session-name"
                    type="text"
                    value={config.nombre}
                    onChange={e => setConfig({ ...config, nombre: e.target.value })}
                    placeholder="Ej. Evaluación de Válvula Mitral"
                    className="w-full bg-gray-900/60 border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 transition-all duration-200"
                  />
                  <div className="absolute bottom-0 left-0 w-0 h-0.5 bg-cyan-400 transition-all duration-300 group-focus-within:w-full rounded-b-lg" />
                </div>
              </div>

              {/* Descripción de la sesión */}
              <div className="group">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2" htmlFor="session-desc">
                  Descripción de la Sesión
                </label>
                <div className="relative">
                  <textarea
                    id="session-desc"
                    rows={15}
                    value={config.descripcion}
                    onChange={e => setConfig({ ...config, descripcion: e.target.value })}
                    placeholder="Describa los objetivos y el contexto de esta evaluación..."
                    className="w-full bg-gray-900/60 border border-white/10 rounded-lg px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 transition-all duration-200 resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Acción */}
            <div className="flex justify-end mt-8 pt-4 border-t border-white/10">
              <button onClick={onNext} className="h-12 px-8 bg-cyan-400 text-gray-900 text-sm font-bold rounded-lg flex items-center gap-2 hover:bg-cyan-300 transition-colors shadow-[0_0_20px_rgba(0,255,255,0.3)] hover:shadow-[0_0_25px_rgba(0,255,255,0.5)] active:scale-95">
                <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>arrow_forward</span>
                Siguiente
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
