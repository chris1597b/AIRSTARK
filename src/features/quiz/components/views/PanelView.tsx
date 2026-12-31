import React, { useState, useEffect } from 'react';
import { listSessions, SessionListItem } from '../../../evaluation/services/sessionService.ts';
import { getSupabaseCurrentUser } from '../../../auth/services/supabaseAuth.ts';

const STATUS_COLORS: Record<string, string> = {
  waiting: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  active: 'bg-green-500/20 text-green-400 border-green-500/30',
  completed: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
  expired: 'bg-red-500/20 text-red-400 border-red-500/30',
  cancelled: 'bg-gray-700/40 text-gray-500 border-gray-700/30',
};

export const PanelView: React.FC<{ onNewSession: () => void; onOpenSessionQR: (sessionId: string) => void; onLoaded?: () => void }> = ({ onNewSession, onOpenSessionQR, onLoaded }) => {
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setSessionsLoading(true);
    // QA warm-up: valida la sesión de auth al entrar al módulo (calienta la
    // conexión TLS con Supabase Auth para que la creación posterior sea más
    // rápida) y detecta sesión expirada antes de configurar nada.
    getSupabaseCurrentUser().catch(() => null);
    listSessions()
      .then((data) => { if (mounted) setSessions(data); })
      .catch((err) => { console.error('[AIRSTARK] Error cargando sesiones:', err); })
      .finally(() => {
        if (!mounted) return;
        setSessionsLoading(false);
        onLoaded?.();
      });
    return () => { mounted = false; };
  }, [onLoaded]);

  return (
  <div className="w-full max-w-6xl mx-auto flex-1 flex flex-col">
    {/* Header */}
    <div className="flex justify-between items-end mb-12">
      <div>
        <h1 className="text-4xl font-bold text-white mb-2">Panel de Profesor</h1>
        <p className="text-lg text-gray-400">Gestiona tus simulaciones médicas en realidad aumentada.</p>
      </div>
    </div>

    {/* Bento Grid */}
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
      {/* Primary */}
      <div className="col-span-1 lg:col-span-8 flex flex-col gap-6">
        <div className="bg-slate-800/60 backdrop-blur-xl border border-white/10 rounded-xl p-8 flex flex-col justify-center items-center text-center relative overflow-hidden group min-h-[300px]">
          <div className="absolute inset-0 opacity-20 pointer-events-none">
            <div className="absolute w-[500px] h-[500px] bg-indigo-600 rounded-full blur-[100px] -top-1/2 -right-1/4 mix-blend-screen transition-opacity group-hover:opacity-40 duration-700" />
          </div>
          <div className="relative z-10 w-full max-w-md flex flex-col items-center">
            <span className="material-symbols-outlined text-6xl text-cyan-400 mb-6" style={{ fontVariationSettings: "'FILL' 1", fontSize: '64px' }}>add_circle</span>
            <button onClick={onNewSession} className="w-full h-16 bg-cyan-400 text-gray-900 text-sm font-bold rounded-lg flex items-center justify-center gap-3 hover:bg-indigo-600 hover:text-white transition-colors duration-300 shadow-[0_0_15px_rgba(0,255,255,0.4)] active:scale-95">
              <span className="material-symbols-outlined">cast</span>
              Crear Nueva Sesión AR
            </button>
            <p className="mt-6 text-sm text-gray-400 max-w-xs mx-auto">
              Proyecta el código QR en clase para que los estudiantes entren
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="bg-slate-800/60 backdrop-blur-xl border border-white/10 rounded-xl p-6 flex flex-col gap-4">
            <div className="flex justify-between items-start">
              <div className="w-10 h-10 rounded-full bg-indigo-600/20 flex items-center justify-center border border-indigo-600/30">
                <span className="material-symbols-outlined text-indigo-400" style={{ fontSize: '20px' }}>sensors</span>
              </div>
              <span className="px-2 py-1 bg-green-500/20 text-green-400 text-[10px] font-bold uppercase tracking-wider rounded border border-green-500/30 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse inline-block" />
                Live
              </span>
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase mb-1 font-bold">Sesiones Totales</p>
              <h2 className="text-4xl font-bold text-white">{sessionsLoading ? '...' : sessions.length}</h2>
            </div>
          </div>

          <div className="bg-slate-800/60 backdrop-blur-xl border border-white/10 rounded-xl p-6 flex flex-col gap-4">
            <div className="flex justify-between items-start">
              <div className="w-10 h-10 rounded-full bg-slate-700/40 flex items-center justify-center border border-white/10">
                <span className="material-symbols-outlined text-gray-400" style={{ fontSize: '20px' }}>pending_actions</span>
              </div>
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase mb-1 font-bold">Sesiones Activas</p>
              <h2 className="text-4xl font-bold text-white">
                {sessionsLoading ? '...' : sessions.filter(s => s.status === 'active' || s.status === 'waiting').length}
              </h2>
            </div>
          </div>
        </div>
      </div>

      {/* Sidebar: Sesiones reales de Supabase */}
      <div className="col-span-1 lg:col-span-4 flex flex-col gap-6">
        <div className="bg-slate-800/60 backdrop-blur-xl border border-white/10 rounded-xl p-6 h-full flex flex-col">
          <h3 className="text-xl font-semibold text-white mb-6 flex items-center gap-2 border-b border-white/10 pb-4">
            <span className="material-symbols-outlined text-cyan-400" style={{ fontSize: '20px' }}>history</span>
            Sesiones Recientes
          </h3>
          <div className="flex flex-col gap-4 flex-1 overflow-y-auto">
            {sessionsLoading ? (
              <div className="flex items-center justify-center py-8 text-gray-500">
                <span className="material-symbols-outlined animate-spin mr-2">sync</span>
                Cargando...
              </div>
            ) : sessions.length === 0 ? (
              <div className="text-center py-8 text-gray-500 text-sm">
                No hay sesiones todavía.
                <br />Crea tu primera sesión AR.
              </div>
            ) : sessions.slice(0, 5).map((s) => (
              <div
                key={s.id}
                onClick={() => onOpenSessionQR(s.id)}
                className="p-4 rounded-lg bg-slate-700/50 border border-white/10 hover:bg-slate-600/50 transition-colors group cursor-pointer"
              >
                <div className="flex justify-between items-start mb-2">
                  <h4 className="text-sm font-semibold text-white group-hover:text-cyan-400 transition-colors truncate max-w-[120px]" title={s.name}>{s.name}</h4>
                  <span className={`px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded border ${STATUS_COLORS[s.status] ?? 'bg-gray-700/40 text-gray-500 border-gray-700/30'}`}>
                    {s.status}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-400">
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>timer</span>
                    {s.duration_minutes}m
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>calendar_today</span>
                    {new Date(s.activation_date).toLocaleDateString('es-ES', { month: 'short', day: 'numeric' })}
                  </span>
                </div>
                <div className="mt-2 text-[10px] text-gray-600 font-mono truncate" title={s.id}>
                  {s.id.split('-')[0]}...
                </div>
              </div>
            ))}
          </div>
          <button className="w-full py-3 mt-4 text-center text-cyan-400 text-sm font-semibold border border-cyan-400/30 rounded-lg hover:bg-indigo-600/20 hover:text-cyan-300 transition-colors">
            Ver Historial Completo
          </button>
        </div>
      </div>
    </div>
  </div>
);
};
