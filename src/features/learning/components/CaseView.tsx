import React, { useEffect, useMemo, useState } from 'react';
import type { AtlasPart, ClinicalCase, OrganRoute } from '../types.ts';
import { Choices, Disclaimer, Eyebrow, Pill } from './ui.tsx';

interface Props {
  route: OrganRoute;
  caseId: string | null;
  onPickCase: (id: string | null) => void;
  part: AtlasPart | null;
  clearPart: () => void;
  onFocus: (names: string[] | null) => void;
  onOpenSim: (scenarioId: string, caseId: string, stepIndex: number) => void;
  onStep: (caseId: string, stepId: string, ok: boolean) => void;
  onFinish: (caseId: string) => void;
  resumeStep?: number;
}

/** Etapa 3: la clínica. El caso avanza por pasos y cada paso pide una decisión. */
export const CaseView: React.FC<Props> = ({
  route, caseId, onPickCase, part, clearPart, onFocus, onOpenSim, onStep, onFinish, resumeStep,
}) => {
  const current = route.cases.find((c) => c.id === caseId) ?? null;
  const [idx, setIdx] = useState(resumeStep ?? 0);
  const [picked, setPicked] = useState<number | null>(null);
  const [tapOk, setTapOk] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setIdx(resumeStep ?? 0);
    setPicked(null);
    setTapOk(null);
    setDone(false);
  }, [caseId, resumeStep]);

  const step = current?.steps[idx] ?? null;
  const solved = picked !== null || tapOk !== null;

  useEffect(() => {
    if (step?.focus && solved) onFocus(step.focus);
    else if (step?.tap && !solved) onFocus(null);
  }, [step, solved, onFocus]);

  // Respuesta tocando el modelo 3D.
  useEffect(() => {
    if (!step?.tap || !part || tapOk !== null) return;
    const ok = step.tap.names.includes(part.name);
    setTapOk(ok);
    onStep(current!.id, step.id, ok);
    if (ok) onFocus(step.tap.names);
  }, [part, step, tapOk, onStep, current, onFocus]);

  const answer = (i: number) => {
    if (!current || !step?.options) return;
    setPicked(i);
    onStep(current.id, step.id, !!step.options[i].ok);
  };

  const advance = () => {
    if (!current) return;
    if (idx + 1 >= current.steps.length) {
      setDone(true);
      onFinish(current.id);
      onFocus(null);
      return;
    }
    setIdx(idx + 1);
    setPicked(null);
    setTapOk(null);
    clearPart();
    onFocus(null);
  };

  const progress = useMemo(() => (current ? ((idx + (solved ? 1 : 0)) / current.steps.length) * 100 : 0), [current, idx, solved]);

  if (!current) {
    return (
      <div className="space-y-3">
        <Eyebrow tone="text-rose-300">Casos clínicos de este órgano</Eyebrow>
        <p className="mt-1 mb-2 text-[12.5px] leading-relaxed text-slate-400">
          Cada caso te hace señalar la estructura en el modelo, explicar el mecanismo y decidir el manejo.
        </p>
        <ul className="m-0 list-none space-y-2 p-0">
          {route.cases.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onPickCase(c.id)}
                className="w-full rounded-2xl border border-slate-700 bg-slate-800/50 p-4 text-left hover:border-rose-400/60 hover:bg-slate-800">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[14px] font-bold leading-snug text-white">{c.title}</span>
                  <Pill tone={c.level === 'Avanzado' ? 'bad' : c.level === 'Intermedio' ? 'warn' : 'ok'}>{c.level}</Pill>
                </div>
                <span className="mt-1.5 block text-[12px] text-slate-400">{c.steps.length} pasos</span>
              </button>
            </li>
          ))}
        </ul>
        <Disclaimer />
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-4">
        <section className="rounded-2xl border border-emerald-500/40 bg-emerald-950/25 p-4">
          <Eyebrow tone="text-emerald-300">Caso completado</Eyebrow>
          <h3 className="mt-1.5 mb-3 text-[17px] font-bold leading-tight text-white">{current.script.dx}</h3>
          <ol className="m-0 list-none space-y-0 p-0">
            {current.script.chain.map((c, i) => (
              <li key={i} className="relative pb-3.5 pl-6 last:pb-0">
                <span className="absolute left-0 top-1 grid h-4 w-4 place-items-center rounded-full bg-emerald-500/25 text-[9px] font-bold text-emerald-200">{i + 1}</span>
                {i < current.script.chain.length - 1 && <span className="absolute left-[7.5px] top-5 h-full w-px bg-emerald-500/30" />}
                <span className="text-[13px] leading-snug text-slate-200">{c}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="rounded-2xl border border-amber-500/35 bg-amber-950/20 p-4">
          <Eyebrow tone="text-amber-300">Para recordar</Eyebrow>
          <p className="mt-1.5 mb-0 text-[13.5px] leading-relaxed text-slate-200">{current.script.pearl}</p>
        </section>
        <p className="m-0 text-[11.5px] text-slate-500">Fuente: {current.source}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onPickCase(null)}
            className="rounded-xl border border-slate-600 bg-slate-800 px-3 py-2.5 text-[13px] font-semibold text-slate-200 hover:bg-slate-700">
            Otro caso
          </button>
          <button type="button" onClick={() => { setIdx(0); setPicked(null); setTapOk(null); setDone(false); }}
            className="rounded-xl border border-cyan-500/50 bg-cyan-600/20 px-3 py-2.5 text-[13px] font-semibold text-cyan-100 hover:bg-cyan-600/35">
            Repetir este caso
          </button>
        </div>
        <Disclaimer />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => onPickCase(null)} className="text-[12px] font-semibold text-slate-400 hover:text-white">← Casos</button>
          <span className="text-[11.5px] text-slate-400">Paso {idx + 1} de {current.steps.length}</span>
        </div>
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-800">
          <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-500" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <section className="rounded-2xl border border-slate-700 bg-slate-800/50 p-4">
        <h3 className="mt-0 mb-2 text-[15px] font-bold leading-snug text-white">{current.title}</h3>
        <p className="m-0 text-[13.5px] leading-relaxed text-slate-200">{current.vignette}</p>
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-700 pt-3">
          {current.vitals.map((v) => (
            <span key={v.k} className={`rounded-lg px-2 py-1 text-[11.5px] font-semibold tabular-nums ${v.alert ? 'bg-rose-500/15 text-rose-300' : 'bg-slate-700/60 text-slate-300'}`}>
              {v.k} {v.v}
            </span>
          ))}
        </div>
      </section>

      {current.steps.slice(0, idx).map((s) => (
        s.reveal ? (
          <p key={`r-${s.id}`} className="m-0 rounded-xl border-l-2 border-slate-600 bg-slate-900/50 py-2 pl-3 text-[12.5px] leading-relaxed text-slate-400">{s.reveal}</p>
        ) : null
      ))}

      {step?.reveal && (
        <p className="m-0 rounded-xl border-l-2 border-cyan-400 bg-cyan-950/20 py-2.5 pl-3 text-[13px] leading-relaxed text-slate-200">{step.reveal}</p>
      )}

      {step && (
        <section className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4">
          <Eyebrow tone="text-rose-300">{step.kind}</Eyebrow>
          <p className="mt-1.5 mb-3 text-[14.5px] font-medium leading-snug text-slate-100">{step.q}</p>

          {step.tap && (
            tapOk === null ? (
              <div className="rounded-xl border border-dashed border-cyan-500/50 bg-cyan-950/15 p-3.5 text-center">
                <p className="m-0 text-[13px] text-cyan-200">Toca la estructura en el modelo 3D.</p>
                {part && <p className="m-0 mt-1.5 text-[12px] text-slate-400">Elegido: {part.name}</p>}
              </div>
            ) : (
              <div className={`rounded-xl border p-3.5 ${tapOk ? 'border-emerald-400/60 bg-emerald-500/12' : 'border-rose-400/60 bg-rose-500/12'}`}>
                <p className="m-0 text-[13px] font-bold text-white">
                  {tapOk ? '✓ Correcto: ' : '✕ Era: '}{step.tap.answer}
                </p>
                <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-slate-200">{step.tap.why}</p>
              </div>
            )
          )}

          {step.options && <Choices options={step.options} picked={picked} onPick={answer} />}

          {solved && step.sim && (
            <button type="button" onClick={() => onOpenSim(step.sim!, current.id, idx)}
              className="mt-3 w-full rounded-xl border border-cyan-500/50 bg-cyan-600/20 px-3 py-2.5 text-left text-[13px] font-semibold text-cyan-100 hover:bg-cyan-600/35">
              Ver este mecanismo en el simulador →
              <span className="mt-0.5 block text-[11.5px] font-normal text-cyan-200/80">Vuelves a este mismo paso al cerrar.</span>
            </button>
          )}

          {solved && (
            <button type="button" onClick={advance}
              className="mt-3 w-full rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 px-3 py-2.5 text-[13.5px] font-bold text-white hover:from-cyan-500 hover:to-emerald-500">
              {idx + 1 >= current.steps.length ? 'Cerrar el caso' : 'Siguiente paso'}
            </button>
          )}
        </section>
      )}
      <Disclaimer />
    </div>
  );
};
