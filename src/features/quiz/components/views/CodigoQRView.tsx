import React, { useState, useRef, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { EvaluationDraft } from '../../types/evaluation.ts';
import { AsyncState } from '../../../../shared/types/index.ts';
import { createSession, getSession, CreateSessionStage } from '../../../evaluation/services/sessionService.ts';

/** Etiquetas de progreso por etapa de creación (QA: feedback visible de la espera). */
const STAGE_LABELS: Record<CreateSessionStage, string> = {
  auth: 'Verificando tu sesión…',
  evaluation: 'Guardando cuestionario…',
  questions: 'Guardando preguntas…',
  session: 'Creando sesión y código QR…',
};

const CopyIdButton: React.FC<{ sessionId: string }> = ({ sessionId }) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sessionId);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback para navegadores sin Clipboard API
      const el = document.createElement('textarea');
      el.value = sessionId;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2000);
    }
  };

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  return (
    <button
      onClick={handleCopy}
      className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
        copied
          ? 'bg-green-500/20 text-green-400 border border-green-500/30'
          : 'bg-cyan-400/10 text-cyan-400 border border-cyan-400/30 hover:bg-cyan-400/20'
      }`}
    >
      <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
        {copied ? 'check' : 'content_copy'}
      </span>
      {copied ? '¡Copiado!' : 'Copiar'}
    </button>
  );
};

export const CodigoQRView: React.FC<{ 
  onNavigateToStats: () => void;
  config: EvaluationDraft;
  onRetry: () => void;
  onSessionCreated?: (sessionId: string) => void;
  /** §21: sessionId de una sesión YA creada (reabrir QR desde el Panel). */
  presetSessionId?: string | null;
}> = ({ onNavigateToStats, config, onRetry, onSessionCreated, presetSessionId }) => {
  const [sessionState, setSessionState] = useState<AsyncState<{ sessionId: string, expiresAt: Date }> | { status: 'expired' }>({ status: 'idle' });
  // QA: etapa actual de la creación (se muestra bajo el spinner).
  const [stage, setStage] = useState<CreateSessionStage | null>(null);

  // IDEMPOTENCY: Generar idempotency_key UNA VEZ al montar este componente.
  // Si el profesor reintenta, reutilizamos el mismo key para NO crear una sesión duplicada.
  // Si quiere crear una NUEVA sesión distinta, debe volver al Panel (que resetea el config).
  const idempotencyKeyRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString()
  );

  const hasInitializedRef = useRef(false);

  // NOTA (fix spinner infinito): NO usar flag `mounted` por ejecución del
  // efecto. El `setSessionState({loading})` provoca un re-render que ejecuta
  // el cleanup antes de que resuelva `createSession`, y el guard post-`await`
  // descartaba el `success` en el 100% de los casos. En React 18+ un setState
  // tras desmontar es no-op sin warnings; `hasInitializedRef` es la única
  // protección single-flight necesaria.
  useEffect(() => {
    const initSession = async () => {
      // Prevenir ejecución doble
      if (hasInitializedRef.current) return;
      hasInitializedRef.current = true;

      // §21 REUTILIZACIÓN DEL QR: si llega un sessionId de una sesión YA creada
      // (reabierta desde el Panel), NO se crea otra sesión: se recupera de
      // Supabase y se muestra el MISMO sessionId → mismo QR.
      if (presetSessionId) {
        setSessionState({ status: 'loading' });
        try {
          const existing = await getSession(presetSessionId);
          if (existing) {
            setSessionState({
              status: 'success',
              data: {
                sessionId: existing.id,
                expiresAt: existing.expires_at ? new Date(existing.expires_at) : new Date(Date.now() + 3600_000),
              },
            });
          } else {
            setSessionState({ status: 'error', message: 'La sesión no existe o ya no está disponible.' });
          }
        } catch (err: any) {
          setSessionState({ status: 'error', message: err?.message ?? 'No se pudo recuperar la sesión.' });
        }
        return;
      }

      setSessionState({ status: 'loading' });
      try {
        // createSession conecta con Supabase real.
        // El sessionId es generado por PostgreSQL (gen_random_uuid()).
        // El QR contendrá SOLO este UUID.
        const response = await createSession(config, {
          idempotencyKey: idempotencyKeyRef.current,
          existingEvaluationId: config.origenPreguntas === 'evaluacion_existente' ? config.evaluacionSeleccionadaId : null,
          onProgress: (s) => setStage(s),
        });
        setSessionState({ status: 'success', data: { sessionId: response.sessionId, expiresAt: new Date(response.expiresAt) } });
        if (onSessionCreated) onSessionCreated(response.sessionId);
      } catch (err: any) {
        console.error('[AIRSTARK] Error al crear sesión:', err);
        setSessionState({ status: 'error', message: err.message || 'No se pudo crear la sesión. Verifica tu autenticación.' });
      }
    };

    initSession();
    // §21: 'config' intencionalmente fuera de las dependencias — re-ejecutar
    // este efecto con el draft cambiado crearía una sesión nueva. La creación
    // es una sola por visita al tab (idempotencyKeyRef), y una sesión ya
    // creada se reabre vía presetSessionId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionState.status, presetSessionId]);

  useEffect(() => {
    if (sessionState.status !== 'success') return;
    
    const checkExpiration = setInterval(() => {
      if (new Date() > sessionState.data.expiresAt) {
        setSessionState({ status: 'expired' });
      }
    }, 1000);
    
    return () => clearInterval(checkExpiration);
  }, [sessionState]);

  return (
    <div className="w-full flex-1 flex flex-col lg:flex-row gap-8 -mx-4 md:-mx-8 px-4 md:px-8">
      {/* Main Content Area */}
      <div className="flex-1 flex flex-col items-center justify-center relative">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-[100px] pointer-events-none z-0"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-cyan-400/10 rounded-full blur-[100px] pointer-events-none z-0"></div>
        
        <div className="w-full max-w-2xl flex flex-col items-center text-center space-y-8 relative z-10">
          <div className="flex flex-col items-center space-y-4">
            <span className="material-symbols-outlined text-green-400 text-5xl drop-shadow-[0_0_15px_rgba(46,204,113,0.3)]" style={{ fontVariationSettings: "'FILL' 1" }}>
              {sessionState.status === 'success' ? 'check_circle' : sessionState.status === 'loading' ? 'sync' : 'error'}
            </span>
            <h1 className="text-4xl font-bold text-white tracking-tight">{config.nombre || 'Sesión'}</h1>
            {sessionState.status === 'success' && <p className="text-xl font-bold text-white md:hidden">Sesión Lista para la Clase</p>}
          </div>
          
          {sessionState.status === 'success' && (
            <div className="inline-flex items-center space-x-2 bg-indigo-500/10 border border-indigo-500/30 backdrop-blur-md px-4 py-2 rounded-full">
              <span className="material-symbols-outlined text-indigo-400 text-sm">schedule</span>
              <span className="text-sm font-bold text-indigo-400">Válido hasta {sessionState.data.expiresAt.toLocaleTimeString()}</span>
            </div>
          )}
          
          <div className="flex items-center justify-center gap-6 mt-2">
            <div className="flex flex-col items-center">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest opacity-80">tiempo limite</span>
              <span className="text-2xl font-bold text-cyan-400 drop-shadow-[0_0_10px_rgba(0,255,255,0.2)]">{config.duracionMinutos} MIN</span>
            </div>
            <div className="w-px h-8 bg-white/10"></div>
            <div className="flex flex-col items-center">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest opacity-80">preguntas</span>
              <span className="text-2xl font-bold text-cyan-400 drop-shadow-[0_0_10px_rgba(0,255,255,0.2)]">{config.preguntas.length}</span>
            </div>
          </div>
          
          <div className="bg-gray-800/60 backdrop-blur-xl border border-white/10 p-6 rounded-xl shadow-2xl relative group min-h-[350px] flex items-center justify-center">
            <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent rounded-xl pointer-events-none"></div>
            
            {sessionState.status === 'loading' && (
              <div className="flex flex-col items-center justify-center text-cyan-400 animate-pulse">
                <span className="material-symbols-outlined text-6xl animate-spin mb-4">sync</span>
                <p className="font-bold tracking-widest uppercase">Generando Sesión...</p>
                <p className="text-sm text-cyan-300/80 mt-2 font-semibold">
                  {stage ? STAGE_LABELS[stage] : 'Conectando con Supabase…'}
                </p>
                <p className="text-xs text-gray-500 mt-1 font-normal">Guardando en Supabase, puede tardar unos segundos.</p>
              </div>
            )}

            {sessionState.status === 'error' && (
              <div className="flex flex-col items-center justify-center text-red-400">
                <span className="material-symbols-outlined text-6xl mb-4">error</span>
                <p className="font-bold mb-4">{sessionState.message}</p>
                <button onClick={onRetry} className="px-6 py-2 bg-red-500/20 rounded-lg hover:bg-red-500/30 transition-colors">Volver y Reintentar</button>
              </div>
            )}

            {sessionState.status === 'expired' && (
              <div className="flex flex-col items-center justify-center text-orange-400">
                <span className="material-symbols-outlined text-6xl mb-4">timer_off</span>
                <p className="font-bold mb-4">El código QR ha expirado.</p>
                <button onClick={onRetry} className="px-6 py-2 bg-orange-500/20 rounded-lg hover:bg-orange-500/30 transition-colors">Generar Nueva Sesión</button>
              </div>
            )}

            {sessionState.status === 'success' && (
              <div className="w-[300px] h-[300px] bg-white rounded-lg p-4 flex items-center justify-center relative overflow-hidden ring-1 ring-white/20 shadow-[0_0_30px_rgba(0,255,255,0.1)] group-hover:shadow-[0_0_40px_rgba(0,255,255,0.2)] transition-shadow duration-500">
                <QRCodeSVG value={sessionState.data.sessionId} size={260} level="H" includeMargin={false} />
                <div className="absolute top-2 left-2 w-8 h-8 border-t-4 border-l-4 border-indigo-500 rounded-tl-md pointer-events-none"></div>
                <div className="absolute top-2 right-2 w-8 h-8 border-t-4 border-r-4 border-indigo-500 rounded-tr-md pointer-events-none"></div>
                <div className="absolute bottom-2 left-2 w-8 h-8 border-b-4 border-l-4 border-indigo-500 rounded-bl-md pointer-events-none"></div>
                <div className="absolute bottom-2 right-2 w-8 h-8 border-b-4 border-r-4 border-indigo-500 rounded-br-md pointer-events-none"></div>
              </div>
            )}
          </div>
          
          {/* Session ID visible + acciones */}
          {sessionState.status === 'success' && (
            <div className="bg-gray-900/60 border border-white/10 rounded-lg px-4 py-3 flex items-center justify-between gap-3 w-full max-w-xl mx-auto">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider shrink-0">ID:</span>
                <code className="text-xs text-cyan-400 font-mono truncate select-all">{sessionState.data.sessionId}</code>
              </div>
              <CopyIdButton sessionId={sessionState.data.sessionId} />
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full pt-4">
            <button 
              disabled={sessionState.status !== 'success'}
              onClick={() => { if(sessionState.status === 'success') navigator.clipboard.writeText(sessionState.data.sessionId); }}
              className="w-full sm:w-auto h-12 px-8 bg-cyan-400 text-gray-900 text-sm font-bold rounded-lg flex items-center justify-center space-x-2 hover:bg-cyan-300 hover:shadow-[0_0_20px_rgba(0,255,255,0.4)] transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed">
              <span className="material-symbols-outlined text-lg">content_copy</span>
              <span>Copiar ID de Sesión</span>
            </button>
            <button 
              disabled={sessionState.status !== 'success'}
              onClick={onNavigateToStats} 
              className="w-full sm:w-auto h-12 px-8 bg-transparent border-2 border-indigo-500 text-indigo-400 text-sm font-bold rounded-lg flex items-center justify-center space-x-2 hover:bg-indigo-500/10 transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed">
              <span className="material-symbols-outlined text-lg">monitoring</span>
              <span>Ir a Resultados en Vivo</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right Sidebar: Live Status */}
      <aside className="w-full lg:w-80 bg-gray-800/80 backdrop-blur-xl border border-white/10 rounded-xl flex flex-col z-20 overflow-hidden">
        <div className="p-6 flex-1 flex flex-col">
          <div className="flex items-center justify-between mb-8 pb-4 border-b border-white/10">
            <h2 className="text-2xl font-bold text-white">Estado</h2>
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse shadow-[0_0_8px_#2ECC71]"></div>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6">
            <div className="text-gray-400 text-sm px-4 py-8 bg-gray-900/50 rounded-xl border border-white/5 border-dashed">
              Los estudiantes conectados aparecerán aquí en Fase 2 (WebSockets).
            </div>
            
            <div className="relative w-48 h-48 rounded-full border border-white/10 bg-gray-900/50 flex flex-col items-center justify-center shadow-inner">
              <div className="absolute inset-2 rounded-full border-2 border-dashed border-indigo-500/30 animate-[spin_20s_linear_infinite]"></div>
              <span className="text-[72px] leading-none text-cyan-400 drop-shadow-[0_0_15px_rgba(0,255,255,0.2)] font-bold tracking-tighter">0</span>
              <span className="text-xs font-bold text-gray-400 mt-2 uppercase tracking-[0.15em]">Estudiantes<br/>Conectados</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
