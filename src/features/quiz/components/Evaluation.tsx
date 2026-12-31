import React, { useCallback, useEffect, useState } from 'react';
import { LoadingScreen } from '../../../shared/ui/LoadingScreen.tsx';
import { useAppStore } from '../../../store/useAppStore.ts';
import { EvaluationDraft } from '../types/evaluation.ts';
import { PanelView } from './views/PanelView.tsx';
import { InformacionView } from './views/InformacionView.tsx';
import { ModeloView } from './views/ModeloView.tsx';
import { CuestionarioView } from './views/CuestionarioView.tsx';
import { CodigoQRView } from './views/CodigoQRView.tsx';
import { EstadisticasView } from './views/EstadisticasView.tsx';

type Tab = 'panel' | 'informacion' | 'modelo' | 'cuestionario' | 'codigo_qr' | 'estadisticas';

const NAV_ITEMS: { tab: Tab; icon: string; label: string }[] = [
  { tab: 'panel',         icon: 'space_dashboard', label: 'Panel' },
  { tab: 'informacion',   icon: 'monitor_heart',   label: 'Información' },
  { tab: 'modelo',        icon: '3d_rotation',     label: 'Modelo' },
  { tab: 'cuestionario',  icon: 'quiz',            label: 'Cuestionario' },
  { tab: 'codigo_qr',     icon: 'qr_code_2',       label: 'Código QR' },
  { tab: 'estadisticas',  icon: 'query_stats',     label: 'Estadísticas' },
];

interface EvaluationProps {
  onExit: () => void;
}

export const Evaluation: React.FC<EvaluationProps> = ({ onExit }) => {
  const [activeTab, setActiveTab] = useState<Tab>('panel');
  // Perfil desde el store (sincronizado con Supabase Auth), no solo sessionStorage GIS.
  const currentUser = useAppStore((s) => s.user);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  // Pantalla de carga hasta tener las sesiones del docente y la fuente de iconos.
  const [sessionsReady, setSessionsReady] = useState(false);
  const [iconsReady, setIconsReady] = useState(false);
  const [skipLoading, setSkipLoading] = useState(false);
  const handleSessionsLoaded = useCallback(() => setSessionsReady(true), []);
  useEffect(() => {
    document.fonts.load("24px 'Material Symbols Outlined'").catch(() => null).then(() => setIconsReady(true));
  }, []);

  /** Iniciar flujo de NUEVA sesión: limpiar cualquier preset anterior (§21). */
  const handleNewSession = () => {
    setActiveSessionId(null);
    setActiveTab('informacion');
  };
  
  // Estado global para la configuración de la sesión
  const [sessionConfig, setEvaluationDraft] = useState<EvaluationDraft>({
    nombre: '',
    descripcion: '',
    estado: 'ACTIVA',
    fechaActivacion: new Date().toISOString().split('T')[0],
    duracionMinutos: 30,
    modeloSeleccionado: 'heart',
    // FASE 1: por defecto se reutiliza un cuestionario existente de Supabase;
    // el editor de preguntas nuevas del borrador queda disponible si no hay
    // cuestionarios o el profesor lo elige explícitamente.
    origenPreguntas: 'evaluacion_existente',
    evaluacionSeleccionadaId: null,
    preguntas: [
      {
        id: '1',
        prompt: 'Un paciente con insuficiencia mitral presenta disnea de esfuerzo. En el examen ecocardiográfico, ¿cuál es la estructura anatómica primariamente afectada?',
        options: [
          { id: 'A', text: 'Válvula auriculoventricular izquierda', isCorrect: true },
          { id: 'B', text: 'Válvula semilunar aórtica', isCorrect: false },
          { id: 'C', text: 'Músculo papilar del ventrículo derecho', isCorrect: false },
          { id: 'D', text: 'Tabique interventricular', isCorrect: false }
        ]
      }
    ]
  });

  return (
    <div className="fixed inset-0 z-[100] bg-gray-900 flex">
      {/* ── SideNavBar (desktop) ── */}
      <nav className="hidden lg:flex flex-col fixed left-0 top-0 h-full w-64 bg-slate-900 border-r border-white/10 z-40">
        {/* Logo */}
        <div className="p-6 border-b border-white/10 h-16 flex items-center justify-between">
          <div className="text-2xl font-bold text-cyan-400">AIRSTARK</div>
          <button
            onClick={onExit}
            className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-gray-400 hover:text-white"
            title="Volver"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '22px' }}>arrow_back</span>
          </button>
        </div>

        {/* Perfil */}
        <div className="p-6 flex items-center gap-4 border-b border-white/10">
          <div className="w-12 h-12 rounded-full bg-slate-800 overflow-hidden border border-white/10 flex items-center justify-center">
            {currentUser?.picture ? (
              <img
                alt="Teacher Profile"
                className="w-full h-full object-cover"
                src={currentUser.picture}
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="material-symbols-outlined text-gray-400" style={{ fontSize: '24px' }}>account_circle</span>
            )}
          </div>
          <div>
            <h3 className="text-sm font-bold text-white max-w-[130px] truncate" title={currentUser?.name || 'Dr. Miller'}>
              {currentUser?.name || 'Dr. Miller'}
            </h3>
            <p className="text-xs text-gray-400">Docente</p>
          </div>
        </div>

        {/* Nav items */}
        <div className="flex flex-col py-4">
          {NAV_ITEMS.map(({ tab, icon, label }) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex items-center gap-4 px-6 py-3 transition-all duration-150 text-left w-full ${
                  isActive
                    ? 'text-cyan-400 font-bold bg-white/5 border-r-2 border-cyan-400'
                    : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
                }`}
              >
                <span
                  className="material-symbols-outlined"
                  style={{
                    fontSize: '22px',
                    fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0",
                  }}
                >
                  {icon}
                </span>
                <span className="text-sm font-semibold">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ── Mobile top bar ── */}
      <header className="lg:hidden fixed top-0 left-0 w-full z-50 flex justify-between items-center px-4 h-14 bg-slate-900/90 backdrop-blur-xl border-b border-white/10">
        <div className="text-xl font-bold text-cyan-400">AIRSTARK</div>
        <button onClick={onExit} className="p-1.5 text-gray-400 hover:text-white">
          <span className="material-symbols-outlined" style={{ fontSize: '22px' }}>arrow_back</span>
        </button>
      </header>

      {/* ── Mobile bottom nav ── */}
      <nav className="lg:hidden fixed bottom-0 left-0 w-full z-50 flex justify-around items-center px-2 py-2 bg-slate-900/90 backdrop-blur-md border-t border-white/10">
        {NAV_ITEMS.map(({ tab, icon, label }) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl transition-all ${
                isActive ? 'text-cyan-400 bg-cyan-400/10' : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              <span
                className="material-symbols-outlined"
                style={{
                  fontSize: '22px',
                  fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0",
                }}
              >
                {icon}
              </span>
              <span className="text-[10px] font-semibold">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* ── Main Content ── */}
      <main className="flex-1 w-full lg:ml-64 bg-gray-900 overflow-y-auto pt-20 lg:pt-12 pb-24 lg:pb-12 px-4 md:px-8 flex flex-col">
        {/* Glow decorativo */}
        <div className="fixed top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-cyan-400/5 rounded-full blur-[120px] pointer-events-none -z-10" />

        {activeTab === 'panel'        && <PanelView onNewSession={handleNewSession} onOpenSessionQR={(sessionId) => { setActiveSessionId(sessionId); setActiveTab('codigo_qr'); }} onLoaded={handleSessionsLoaded} />}
        {activeTab === 'informacion'  && <InformacionView onNext={() => setActiveTab('modelo')} config={sessionConfig} setConfig={setEvaluationDraft} />}
        {activeTab === 'modelo'       && <ModeloView onNext={() => setActiveTab('cuestionario')} onCancel={() => setActiveTab('informacion')} config={sessionConfig} setConfig={setEvaluationDraft} />}
        {/* Nueva creación: limpiar preset para que CodigoQRView cree (no reutilice) la sesión (§21). */}
        {activeTab === 'cuestionario' && <CuestionarioView onNext={() => { setActiveSessionId(null); setActiveTab('codigo_qr'); }} config={sessionConfig} setConfig={setEvaluationDraft} />}
        {activeTab === 'codigo_qr'    && <CodigoQRView onNavigateToStats={() => setActiveTab('estadisticas')} config={sessionConfig} onRetry={() => setActiveTab('cuestionario')} onSessionCreated={setActiveSessionId} presetSessionId={activeSessionId} />}
        {activeTab === 'estadisticas' && <EstadisticasView sessionId={activeSessionId} config={sessionConfig} />}
      </main>

      <LoadingScreen
        progress={20 + (sessionsReady ? 40 : 0) + (iconsReady ? 40 : 0)}
        ready={skipLoading || (sessionsReady && iconsReady)}
        onSkip={() => setSkipLoading(true)}
      />
    </div>
  );
};
