import React, { useState, useRef, useEffect } from 'react';
import { EvaluationDraft, EvaluationQuestion } from '../../types/evaluation.ts';
import { listEvaluations, EvaluationListItem } from '../../../evaluation/services/sessionService.ts';

export const CuestionarioView: React.FC<{ onNext: () => void; config: EvaluationDraft; setConfig: React.Dispatch<React.SetStateAction<EvaluationDraft>> }> = ({ onNext, config, setConfig }) => {
  const [currentQIndex, setCurrentQIndex] = useState(0);
  // QA: error de validación visible en la vista (antes: alert() nativo).
  const [formError, setFormError] = useState<string | null>(null);
  // QA: confirmación visual de "Guardar Formulario" (antes: sin feedback).
  const [justSaved, setJustSaved] = useState(false);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (savedTimer.current) clearTimeout(savedTimer.current);
  }, []);

  // §16 FASE 1: el profesor debe poder seleccionar un cuestionario existente.
  // Editor completo de preguntas queda para una fase posterior; el editor del
  // borrador sigue disponible como origen alternativo ('borrador_nuevo').
  const [evaluations, setEvaluations] = useState<EvaluationListItem[]>([]);
  const [evaluationsLoading, setEvaluationsLoading] = useState(true);
  const [evaluationsError, setEvaluationsError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setEvaluationsLoading(true);
    setEvaluationsError(null);
    listEvaluations()
      .then((data) => { if (mounted) setEvaluations(data); })
      .catch((err: any) => {
        if (mounted) setEvaluationsError(err?.message ?? 'No se pudieron cargar las evaluaciones.');
      })
      .finally(() => { if (mounted) setEvaluationsLoading(false); });
    return () => { mounted = false; };
  }, []);

  // Si el profesor elegía 'evaluacion_existente' pero no hay ninguna (p. ej.
  // primer uso), degradar automáticamente al editor del borrador.
  useEffect(() => {
    if (!evaluationsLoading && evaluations.length === 0 && config.origenPreguntas === 'evaluacion_existente') {
      setConfig({ ...config, origenPreguntas: 'borrador_nuevo', evaluacionSeleccionadaId: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evaluationsLoading, evaluations.length]);

  const currentQ = config.preguntas[currentQIndex];

  const updateCurrentEvaluationQuestion = (updates: Partial<EvaluationQuestion>) => {
    const newPreguntas = [...config.preguntas];
    newPreguntas[currentQIndex] = { ...newPreguntas[currentQIndex], ...updates };
    setConfig({ ...config, preguntas: newPreguntas });
  };

  const updateOption = (optId: string, text: string) => {
    const newOptions = currentQ.options.map(o => o.id === optId ? { ...o, text } : o);
    updateCurrentEvaluationQuestion({ options: newOptions });
  };

  const setCorrectOption = (optId: string) => {
    const newOptions = currentQ.options.map(o => ({ ...o, isCorrect: o.id === optId }));
    updateCurrentEvaluationQuestion({ options: newOptions });
  };

  const handleAddEvaluationQuestion = () => {
    const newQ: EvaluationQuestion = {
      id: Date.now().toString(),
      prompt: '',
      options: [
        { id: 'A', text: '', isCorrect: true },
        { id: 'B', text: '', isCorrect: false },
        { id: 'C', text: '', isCorrect: false },
        { id: 'D', text: '', isCorrect: false }
      ]
    };
    setConfig({ ...config, preguntas: [...config.preguntas, newQ] });
    setCurrentQIndex(config.preguntas.length);
  };

  const handleDeleteEvaluationQuestion = () => {
    if (config.preguntas.length <= 1) return; // Prevent deleting last question
    const newPreguntas = config.preguntas.filter((_, i) => i !== currentQIndex);
    setConfig({ ...config, preguntas: newPreguntas });
    setCurrentQIndex(Math.max(0, currentQIndex - 1));
  };

  const handleSaveConfig = async () => {
    // TODO: Conectar con el Backend cuando el endpoint POST /api/v1/evaluations esté disponible.
    // Por ahora el estado vive en el componente padre (EvaluationDraft).
    // Se confirma visualmente para no dejar el botón sin feedback (QA).
    setJustSaved(true);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setJustSaved(false), 2000);
  };

  const handleGenerateQR = () => {
    setFormError(null);
    if (!config.nombre.trim()) {
      setFormError("Ponle un nombre a la sesión en la pestaña de Información antes de generar el QR.");
      return;
    }
    if (config.origenPreguntas === 'evaluacion_existente' && !config.evaluacionSeleccionadaId) {
      setFormError("Selecciona un cuestionario existente o cambia a 'Crear cuestionario nuevo'.");
      return;
    }
    if (config.origenPreguntas === 'borrador_nuevo') {
      if (config.preguntas.some(q => !q.prompt.trim() || q.options.some(o => !o.text.trim()))) {
        setFormError("Todas las preguntas y opciones deben tener texto.");
        return;
      }
      if (config.preguntas.some(q => !q.options.some(o => o.isCorrect))) {
        setFormError("Cada pregunta debe tener al menos una opción correcta.");
        return;
      }
    }
    onNext();
  };

  return (
    <div className="w-full max-w-6xl mx-auto flex-1 flex flex-col">
      <header className="mb-8">
        <div className="flex items-center gap-2 text-gray-400 mb-2">
          <span className="material-symbols-outlined text-sm">medical_services</span>
          <span className="text-[10px] font-bold uppercase tracking-[0.2em]">Procedures / Evaluation</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">Configuración de Cuestionario</h1>
        <p className="text-gray-400 mt-2 text-lg max-w-2xl">Adecue las preguntas para el examen</p>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 flex-1">
        <div className="xl:col-span-12 flex flex-col h-full">
          {/* Selector de origen de preguntas (FASE 1 §16) */}
          <section className="rounded-xl p-6 mb-6" style={{ background: 'rgba(31,41,55,0.6)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <span className="material-symbols-outlined text-gray-400">assignment</span>
                Origen de las preguntas
              </h2>
            </div>
            {evaluationsLoading ? (
              <div className="flex items-center gap-2 text-gray-500 text-sm py-2">
                <span className="material-symbols-outlined animate-spin" style={{ fontSize: '18px' }}>sync</span>
                Cargando cuestionarios...
              </div>
            ) : evaluationsError ? (
              <div className="flex items-center gap-2 text-red-400 text-sm py-2">
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>error</span>
                {evaluationsError}
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => setConfig({ ...config, origenPreguntas: 'evaluacion_existente', evaluacionSeleccionadaId: config.evaluacionSeleccionadaId ?? evaluations[0]?.id ?? null })}
                  disabled={evaluations.length === 0}
                  className={`flex-1 px-4 py-3 rounded-lg text-sm font-semibold border transition-all text-left disabled:opacity-40 disabled:cursor-not-allowed ${
                    config.origenPreguntas === 'evaluacion_existente'
                      ? 'bg-cyan-400/10 border-cyan-400/50 text-cyan-300'
                      : 'bg-gray-900/40 border-white/10 text-gray-400 hover:border-white/25'
                  }`}
                >
                  Usar cuestionario existente
                  <span className="block text-[10px] font-normal text-gray-500 mt-0.5">
                    {evaluations.length === 0 ? 'No tienes cuestionarios guardados' : `${evaluations.length} disponible(s) en Supabase`}
                  </span>
                </button>
                <button
                  onClick={() => setConfig({ ...config, origenPreguntas: 'borrador_nuevo', evaluacionSeleccionadaId: null })}
                  className={`flex-1 px-4 py-3 rounded-lg text-sm font-semibold border transition-all text-left ${
                    config.origenPreguntas === 'borrador_nuevo'
                      ? 'bg-cyan-400/10 border-cyan-400/50 text-cyan-300'
                      : 'bg-gray-900/40 border-white/10 text-gray-400 hover:border-white/25'
                  }`}
                >
                  Crear cuestionario nuevo
                  <span className="block text-[10px] font-normal text-gray-500 mt-0.5">Editar preguntas en el borrador</span>
                </button>
              </div>
            )}
            {config.origenPreguntas === 'evaluacion_existente' && evaluations.length > 0 && (
              <div className="mt-4">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2" htmlFor="evaluacion-existente">
                  Cuestionario
                </label>
                <select
                  id="evaluacion-existente"
                  value={config.evaluacionSeleccionadaId ?? ''}
                  onChange={(e) => setConfig({ ...config, evaluacionSeleccionadaId: e.target.value || null })}
                  className="w-full bg-gray-900/60 border border-white/10 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 transition-all [color-scheme:dark]"
                >
                  {evaluations.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name}{ev.description ? ` — ${ev.description}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          {config.origenPreguntas === 'borrador_nuevo' && currentQ ? (
          <section className="rounded-xl p-6 flex-1 flex flex-col relative" style={{ background: 'rgba(31,41,55,0.6)', backdropFilter: 'blur(16px)', borderTop: '1px solid rgba(255,255,255,0.1)', borderRight: '1px solid rgba(255,255,255,0.1)', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
              <div className="absolute top-0 left-0 w-1 h-full bg-gray-600 rounded-l-xl"></div>
              
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <span className="material-symbols-outlined text-gray-400">quiz</span>
                  Clinical EvaluationQuestions ({config.preguntas.length})
                </h2>
                <div className="text-xs font-bold text-gray-400 bg-gray-900/60 px-3 py-1.5 rounded-lg border border-white/5">
                  Q{currentQIndex + 1} of {config.preguntas.length}
                </div>
              </div>

              {/* EvaluationQuestion Editor */}
              <div className="space-y-6 flex-1">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">EvaluationQuestion Prompt</label>
                  <textarea 
                    value={currentQ.prompt}
                    onChange={(e) => updateCurrentEvaluationQuestion({ prompt: e.target.value })}
                    placeholder="Escriba la pregunta aquí..."
                    className="w-full bg-gray-900/60 border border-white/10 rounded-lg p-4 text-white focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 outline-none transition-all resize-none h-24" 
                  />
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Multiple Choice Options</label>
                  
                  {currentQ.options.map(opt => (
                    <label key={opt.id} className={`flex items-center gap-4 p-4 rounded-lg bg-gray-900/60 border cursor-pointer transition-all group ${opt.isCorrect ? 'border-cyan-400/50 shadow-[0_0_10px_rgba(0,255,255,0.1)]' : 'border-white/10 hover:border-cyan-400/30'}`}>
                      <input 
                        checked={opt.isCorrect} 
                        onChange={() => setCorrectOption(opt.id)}
                        className="w-5 h-5 text-cyan-400 bg-slate-800 border-white/20 focus:ring-cyan-400 focus:ring-offset-gray-900" 
                        name={`q${currentQ.id}`} 
                        type="radio" 
                      />
                      <div className="flex-1 flex gap-3 items-center">
                        <span className="flex items-center justify-center w-6 h-6 rounded bg-slate-700 text-xs font-bold text-gray-400">{opt.id}</span>
                        <input 
                          value={opt.text}
                          onChange={(e) => updateOption(opt.id, e.target.value)}
                          placeholder={`Opción ${opt.id}`}
                          className="bg-transparent border-none p-0 flex-1 text-white focus:ring-0 focus:outline-none" 
                          type="text" 
                        />
                      </div>
                      <span className={`material-symbols-outlined text-xl transition-opacity ${opt.isCorrect ? 'text-green-400 opacity-100' : 'text-gray-500 opacity-0 group-hover:opacity-50'}`}>
                        {opt.isCorrect ? 'check_circle' : 'radio_button_unchecked'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Navigation / Actions */}
              <div className="flex justify-between items-center mt-8 pt-6 border-t border-white/10">
                <div className="flex flex-col w-full gap-4">
                  <div className="flex justify-between items-center flex-wrap gap-4">
                    <button className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors group">
                      <span className="material-symbols-outlined text-lg group-hover:text-cyan-400 transition-colors">shuffle</span>
                      <span className="text-xs font-bold uppercase tracking-wider">Activar reordenación aleatoria de la pregunta</span>
                    </button>
                    <div className="flex gap-3">
                      <button onClick={handleSaveConfig} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-cyan-400/10 text-cyan-400 hover:bg-cyan-400/20 border border-cyan-400/30 transition-all">
                        <span className="material-symbols-outlined text-sm">{justSaved ? 'check_circle' : 'save'}</span>
                        <span className="text-xs font-bold uppercase tracking-wider">{justSaved ? 'Guardado' : 'Guardar Formulario'}</span>
                      </button>
                      <button 
                        onClick={handleDeleteEvaluationQuestion}
                        disabled={config.preguntas.length <= 1}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-900/60 hover:bg-red-500/10 text-gray-400 hover:text-red-400 border border-white/10 hover:border-red-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                        <span className="material-symbols-outlined text-sm">delete</span>
                        <span className="text-xs font-bold uppercase tracking-wider">Eliminar</span>
                      </button>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-center pt-4 border-t border-white/5">
                    <button onClick={handleAddEvaluationQuestion} className="flex items-center gap-2 text-gray-400 hover:text-cyan-400 transition-colors">
                      <span className="material-symbols-outlined text-lg">add</span>
                      <span className="text-xs font-bold uppercase tracking-wider">Añadir Pregunta</span>
                    </button>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => setCurrentQIndex(Math.max(0, currentQIndex - 1))}
                        disabled={currentQIndex === 0}
                        className="w-10 h-10 rounded-full bg-gray-900/60 flex items-center justify-center text-gray-600 border border-white/5 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed">
                        <span className="material-symbols-outlined">chevron_left</span>
                      </button>
                      <button 
                        onClick={() => setCurrentQIndex(Math.min(config.preguntas.length - 1, currentQIndex + 1))}
                        disabled={currentQIndex === config.preguntas.length - 1}
                        className="w-10 h-10 rounded-full bg-gray-900/60 hover:bg-slate-700/50 transition-colors flex items-center justify-center text-white border border-white/10 disabled:opacity-50 disabled:cursor-not-allowed">
                        <span className="material-symbols-outlined">chevron_right</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex justify-end mt-8 pt-6 border-t border-white/10">
        <div className="flex flex-col items-end gap-3 w-full sm:w-auto">
          {formError && (
            <div className="w-full px-4 py-3 rounded-xl text-xs text-red-300 text-center"
              style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)' }}>
              <span className="font-bold">Revisa el formulario:</span> {formError}
            </div>
          )}
          <button onClick={handleGenerateQR} className="h-12 px-8 bg-cyan-400 text-gray-900 text-sm font-bold rounded-lg flex items-center justify-center gap-3 hover:bg-cyan-300 transition-all shadow-[0_0_15px_rgba(0,255,255,0.3)] hover:shadow-[0_0_25px_rgba(0,255,255,0.5)] active:scale-95">
            <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>qr_code_2</span>
            Generar código QR
          </button>
        </div>
      </div>
    </div>
  );
};
