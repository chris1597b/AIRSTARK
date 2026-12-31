import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AtlasLearnConfig, AtlasPart, OrganRoute, SimResult, Stage } from '../types.ts';
import { structureFor } from '../data/index.ts';
import type { ReviewItem } from '../engine/review.ts';
import { StructureView } from './StructureView.tsx';
import { SimView } from './SimView.tsx';
import { CaseView } from './CaseView.tsx';
import { ReviewView } from './ReviewView.tsx';
import { TutorChat } from './TutorChat.tsx';
import { Pill } from './ui.tsx';

const STAGES: { id: Stage; label: string; sub: string }[] = [
  { id: 'estructura', label: 'Estructura', sub: 'Anatomía' },
  { id: 'simulacion', label: 'Simulación', sub: 'Fisiología' },
  { id: 'caso', label: 'Casos', sub: 'Patología' },
  { id: 'repaso', label: 'Repaso', sub: 'Memoria' },
];

interface Props {
  route: OrganRoute;
  stage: Stage;
  setStage: (s: Stage) => void;
  part: AtlasPart | null;
  clearPart: () => void;
  reviews: Record<string, ReviewItem>;
  organReady: boolean;
  onLearn: (cfg: AtlasLearnConfig) => void;
  onGoTo: (name: string) => void;
  onClose: () => void;
  onProgress: (patch: { stage?: string; caseId?: string; scenarioId?: string; structure?: string; correct?: number; attempts?: number }) => void;
  onGrade: (itemId: string, organId: string, axis: string, ok: boolean) => void;
  onScheduleReview: (itemId: string, organId: string, axis: string) => void;
  onAR: () => void;
}

/** Estación de la ruta integrada: cuatro etapas sobre el mismo modelo 3D. */
export const RouteStation: React.FC<Props> = ({
  route, stage, setStage, part, clearPart, reviews, organReady,
  onLearn, onGoTo, onClose, onProgress, onGrade, onScheduleReview, onAR,
}) => {
  const [scenarioId, setScenarioId] = useState(route.sim.scenarios[0].id);
  const [caseId, setCaseId] = useState<string | null>(null);
  const [resumeStep, setResumeStep] = useState<number | undefined>(undefined);
  const [simVisual, setSimVisual] = useState<SimResult['visual'] | null>(null);
  const [focus, setFocus] = useState<string[] | null>(null);
  const [tutor, setTutor] = useState(false);
  const [sheet, setSheet] = useState(true);
  const back = useRef<{ caseId: string; step: number } | null>(null);

  useEffect(() => {
    setScenarioId(route.sim.scenarios[0].id);
    setCaseId(null);
    setResumeStep(undefined);
    setSimVisual(null);
    setFocus(null);
    back.current = null;
  }, [route.id]);

  const isWide = typeof window !== 'undefined' && window.innerWidth > 980;

  /* El atlas recibe qué mostrar, qué resaltar y a qué ritmo latir. */
  useEffect(() => {
    const highlight = focus ?? (stage === 'simulacion' ? simVisual?.highlight : undefined);
    const cfg: AtlasLearnConfig = {
      key: route.id,
      show: route.show,
      ghost: route.ghost,
      frame: route.frame,
      view: route.view,
      highlight,
      tint: stage === 'simulacion' ? simVisual?.tint : '#22d3ee',
      pulse: stage === 'simulacion' ? simVisual?.pulse : undefined,
      inset: isWide ? { right: 460 } : { bottom: sheet ? Math.round(window.innerHeight * 0.52) : 120 },
      hideNames: stage === 'caso' && !!caseId,
      clearSelection: stage === 'repaso',
      refocus: false,
    };
    onLearn(cfg);
  }, [route, stage, simVisual, focus, caseId, sheet, isWide, onLearn]);

  const progress = useCallback((p: Parameters<Props['onProgress']>[0]) => onProgress(p), [onProgress]);

  useEffect(() => {
    if (part && stage === 'estructura' && structureFor(route, part.name)) {
      progress({ stage: 'estructura', structure: part.name });
    }
  }, [part, stage, route, progress]);

  const openSimFromCase = (sid: string, cid: string, step: number) => {
    back.current = { caseId: cid, step };
    setScenarioId(sid);
    setStage('simulacion');
  };

  const returnToCase = back.current && stage === 'simulacion'
    ? {
        label: 'Volver al caso',
        go: () => {
          const b = back.current!;
          back.current = null;
          setCaseId(b.caseId);
          setResumeStep(b.step);
          setStage('caso');
        },
      }
    : undefined;

  const tutorCtx = useMemo(() => ({
    organ: route.name,
    stage: STAGES.find((s) => s.id === stage)?.label ?? stage,
    structure: part ? part.name : null,
    scenario: stage === 'simulacion' ? route.sim.scenarios.find((s) => s.id === scenarioId)?.label ?? null : null,
    caseTitle: stage === 'caso' && caseId ? route.cases.find((c) => c.id === caseId)?.title ?? null : null,
    question: stage === 'simulacion' ? route.sim.question : route.hook,
  }), [route, stage, part, scenarioId, caseId]);

  const panel = (
    <>
      <header className="flex items-start gap-2 border-b border-slate-700/80 px-4 py-3">
        <button type="button" onClick={onClose}
          className="mt-0.5 shrink-0 rounded-lg border border-slate-600 px-2 py-1 text-[12px] font-semibold text-slate-300 hover:bg-white/10 hover:text-white">
          ← Atlas
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 truncate text-[16px] font-bold leading-tight text-white">{route.name}</h2>
          <p className="m-0 text-[11.5px] text-slate-400">{route.system} · ruta integrada</p>
        </div>
        <button type="button" onClick={onAR} title="Ver en realidad aumentada"
          className="shrink-0 rounded-lg border border-slate-600 px-2 py-1 text-[12px] font-semibold text-slate-300 hover:bg-white/10 hover:text-white">
          RA
        </button>
        <button type="button" onClick={() => setTutor(true)} title="Tutor"
          className="shrink-0 rounded-lg border border-cyan-500/50 bg-cyan-600/20 px-2 py-1 text-[12px] font-semibold text-cyan-100 hover:bg-cyan-600/35">
          Tutor
        </button>
      </header>

      <nav className="flex gap-1 border-b border-slate-700/80 px-2 py-2" aria-label="Etapas de la ruta">
        {STAGES.map((s, i) => {
          const active = s.id === stage;
          return (
            <button key={s.id} type="button" onClick={() => setStage(s.id)} aria-current={active ? 'step' : undefined}
              className={`flex-1 rounded-xl px-1.5 py-1.5 text-center transition-colors ${
                active ? 'bg-slate-700/80 ring-1 ring-cyan-400/50' : 'hover:bg-white/5'
              }`}>
              <span className={`block text-[12px] font-bold leading-tight ${active ? 'text-white' : 'text-slate-300'}`}>
                <span className="mr-1 text-[10px] text-cyan-400">{i + 1}</span>{s.label}
              </span>
              <span className="block text-[10px] text-slate-500">{s.sub}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex-1 overflow-y-auto p-4">
        {!organReady && (
          <p className="mb-3 rounded-xl border border-slate-700 bg-slate-800/50 px-3 py-2 text-[12px] text-slate-400">
            Cargando el modelo del órgano…
          </p>
        )}
        {stage === 'estructura' && (
          <StructureView route={route} part={part} onPick={onGoTo}
            onGoSim={() => setStage('simulacion')} onGoCase={() => setStage('caso')} />
        )}
        {stage === 'simulacion' && (
          <SimView route={route} scenarioId={scenarioId} onScenario={setScenarioId}
            onResult={(r) => setSimVisual(r.visual)}
            onDone={(sid, ok) => progress({ stage: 'simulacion', scenarioId: sid, attempts: ok === null ? 0 : 1, correct: ok ? 1 : 0 })}
            backToCase={returnToCase} />
        )}
        {stage === 'caso' && (
          <CaseView route={route} caseId={caseId} onPickCase={(id) => { setCaseId(id); setResumeStep(undefined); }}
            part={part} clearPart={clearPart} onFocus={setFocus}
            onOpenSim={openSimFromCase} resumeStep={resumeStep}
            onStep={(cid, sid, ok) => {
              progress({ stage: 'caso', attempts: 1, correct: ok ? 1 : 0 });
              if (!ok) onScheduleReview(`${cid}:${sid}`, route.id, 'Clínica');
            }}
            onFinish={(cid) => progress({ stage: 'caso', caseId: cid })} />
        )}
        {stage === 'repaso' && (
          <ReviewView route={route} reviews={reviews} onFocus={setFocus}
            onGrade={(id, organId, axis, ok) => {
              onGrade(id, organId, axis, ok);
              progress({ stage: 'repaso', attempts: 1, correct: ok ? 1 : 0 });
            }} />
        )}
      </div>
    </>
  );

  return (
    <>
      {isWide ? (
        <aside className="pointer-events-auto fixed right-4 top-4 bottom-4 z-[90] flex w-[436px] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900/95 shadow-2xl backdrop-blur-xl">
          {tutor ? <TutorChat ctx={tutorCtx} onClose={() => setTutor(false)} /> : panel}
        </aside>
      ) : (
        <aside className={`pointer-events-auto fixed inset-x-0 bottom-0 z-[90] flex flex-col overflow-hidden rounded-t-2xl border-t border-slate-700 bg-slate-900/97 shadow-2xl backdrop-blur-xl transition-[height] duration-300 ${sheet ? 'h-[62vh]' : 'h-[88px]'}`}>
          <button type="button" onClick={() => setSheet(!sheet)} aria-expanded={sheet}
            className="mx-auto mt-1.5 h-1 w-10 shrink-0 rounded-full bg-slate-600" aria-label={sheet ? 'Contraer panel' : 'Expandir panel'} />
          {tutor ? <TutorChat ctx={tutorCtx} onClose={() => setTutor(false)} /> : panel}
        </aside>
      )}
      {!isWide && !sheet && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[88px] z-[89] flex justify-center">
          <Pill tone="plain">{route.name} · {STAGES.find((s) => s.id === stage)?.label}</Pill>
        </div>
      )}
    </>
  );
};
