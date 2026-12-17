import React, { useState, useEffect } from 'react';
import { EvaluationDraft, Student } from '../../types/evaluation.ts';
import { getSessionProgress, SessionStudentResult } from '../../../evaluation/services/studentResultsService.ts';

/** Intervalo de polling del tablero (Fase 2 MVP: sin sockets, §41). */
const RESULTS_POLL_MS = 4000;

export const EstadisticasView: React.FC<{ sessionId: string | null; config: EvaluationDraft }> = ({ sessionId, config }) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [connState, setConnState] = useState<'DISCONNECTED'|'CONNECTING'|'CONNECTED'>('DISCONNECTED');
  const [sessionStatus, setSessionStatus] = useState<string>('active');
  const [averageScore, setAverageScore] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // FASE 2: resultados REALES desde Supabase con polling (§40-42).
  // Sin mocks, sin WebSockets todavía: la capa studentResultsService ya
  // expone la forma que usará Realtime después, sin cambiar esta UI.
  useEffect(() => {
    if (!sessionId) return;
    let mounted = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    const fetchResults = async () => {
      if (mounted) setConnState((s) => (s === 'CONNECTED' ? s : 'CONNECTING'));
      try {
        const progress = await getSessionProgress(sessionId);
        if (!mounted) return;
        setSessionStatus(progress.sessionStatus);
        setAverageScore(progress.averageScore);
        setLoadError(null);
        setStudents(
          progress.students.map((r: SessionStudentResult) => ({
            studentId: r.studentId,
            studentName: r.studentName,
            status: r.status,
            score: r.score,
            answered: r.answered,
            totalQuestions: r.totalQuestions,
          }))
        );
        setConnState('CONNECTED');
      } catch (err: any) {
        if (!mounted) return;
        console.error('[AIRSTARK] Error cargando resultados:', err);
        setLoadError(err?.message ?? 'No se pudieron cargar los resultados.');
        setConnState('DISCONNECTED');
      }
    };

    fetchResults();
    timer = setInterval(fetchResults, RESULTS_POLL_MS);
    return () => {
      mounted = false;
      if (timer) clearInterval(timer);
    };
  }, [sessionId]);

  return (
    <div className="w-full max-w-6xl mx-auto flex-1 flex flex-col">
      {/* Context Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/10 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <span className="flex items-center justify-center w-8 h-8 rounded bg-cyan-400/20 text-cyan-400">
              <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>favorite</span>
            </span>
            <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">Sesión: {config.nombre || 'Evaluación'}</h1>
          </div>
          <div className="flex flex-wrap gap-4 text-gray-400 text-sm font-semibold">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-sm">timer</span>
              <span>Tiempo: {config.duracionMinutos} min</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-sm">groups</span>
              <span>Estudiantes: {students.length}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {connState === 'CONNECTED' ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/30">
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div>
              <span className="text-xs font-bold text-green-400 uppercase tracking-widest">Actualizado</span>
            </div>
          ) : connState === 'CONNECTING' ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-yellow-500/10 border border-yellow-500/30">
              <div className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse"></div>
              <span className="text-xs font-bold text-yellow-400 uppercase tracking-widest">Cargando</span>
            </div>
          ) : (
             <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-500/10 border border-red-500/30">
              <div className="w-2 h-2 rounded-full bg-red-400"></div>
              <span className="text-xs font-bold text-red-400 uppercase tracking-widest">Sin conexión</span>
            </div>
          )}
        </div>
      </header>

      {/* Live Table Dashboard */}
      <section className="bg-gray-800/60 backdrop-blur-xl border border-white/10 rounded-xl overflow-hidden shadow-2xl flex-1 flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-900/50 border-b border-white/10 text-xs font-bold text-gray-400 uppercase tracking-wider">
                <th className="p-5 font-semibold">Estudiante</th>
                <th className="p-5 font-semibold">Estado</th>
                <th className="p-5 font-semibold">Tiempo</th>
                <th className="p-5 font-semibold">Puntaje</th>
                <th className="p-5 font-semibold text-right">Nota Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {/* FASE 1: sin mocks. Estudiantes reales en Fase 2 (WebSockets). */}
              {students.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-gray-500 text-sm">
                    {loadError ?? 'Todavia no hay estudiantes conectados a esta sesion.'}
                    <span className="block mt-1 text-xs text-gray-600">
                      {loadError ? 'Reintentando automáticamente…' : 'Comparte el QR para que entren desde Unity.'}
                    </span>
                  </td>
                </tr>
              ) : (
                students.map((st) => (
                  <tr key={st.studentId} className="hover:bg-slate-700/30 transition-colors">
                    <td className="p-5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded bg-gray-900 flex items-center justify-center text-cyan-400 font-bold text-xs border border-white/5">
                          {st.studentName.slice(0, 2).toUpperCase()}
                        </div>
                        <span className="text-white font-medium text-sm">{st.studentName}</span>
                      </div>
                    </td>
                    <td className="p-5">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-cyan-400/10 text-cyan-400 text-[10px] font-bold uppercase tracking-wider">
                        {st.status}
                      </span>
                    </td>
                    <td className="p-5 text-gray-400 text-sm font-medium">--:--</td>
                    <td className="p-5 text-gray-400 text-sm font-medium">{st.answered}/{st.totalQuestions}</td>
                    <td className="p-5 text-right">
                      <span className="text-gray-500 font-bold text-lg">{st.status === 'completed' ? st.score : '--'}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Spacer to push footer down */}
        <div className="flex-1"></div>

        {/* Footer & Action */}
        <div className="bg-gray-900/50 p-6 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="text-gray-400 text-sm font-semibold uppercase tracking-wider">Promedio de la clase:</span>
            <span className="text-white font-bold text-xl">
              {averageScore !== null ? averageScore.toFixed(1) : '--'}
            </span>
          </div>
          <button className="w-full sm:w-auto h-12 px-6 bg-cyan-400 hover:bg-cyan-300 text-gray-900 text-sm font-bold rounded-lg flex items-center justify-center gap-2 transition-all duration-200 active:scale-95 shadow-[0_0_15px_rgba(0,255,255,0.3)] hover:shadow-[0_0_25px_rgba(0,255,255,0.5)]">
            <span className="material-symbols-outlined text-[20px]">download</span>
            Descargar Reporte PDF
          </button>
        </div>
      </section>
    </div>
  );
};
