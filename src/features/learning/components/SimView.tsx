import React, { useEffect, useMemo, useState } from 'react';
import type { OrganRoute, SimResult, SimValues } from '../types.ts';
import { fmt } from '../engine/math.ts';
import { Chart } from './Chart.tsx';
import { Choices, Disclaimer, Eyebrow, Pill } from './ui.tsx';

interface Props {
  route: OrganRoute;
  scenarioId: string;
  onScenario: (id: string) => void;
  onResult: (r: SimResult) => void;
  onDone: (scenarioId: string, predictedOk: boolean | null) => void;
  backToCase?: { label: string; go: () => void };
}

/** Etapa 2: la función. Predecir, mover parámetros y ver el órgano responder. */
export const SimView: React.FC<Props> = ({ route, scenarioId, onScenario, onResult, onDone, backToCase }) => {
  const sim = route.sim;
  const scenario = sim.scenarios.find((s) => s.id === scenarioId) ?? sim.scenarios[0];
  const [values, setValues] = useState<SimValues>(scenario.values);
  const [picked, setPicked] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    setValues(scenario.values);
    setPicked(null);
    setTouched(false);
  }, [scenario.id]);

  const locked = !!scenario.predict && picked === null;
  const result = useMemo(() => sim.compute(values), [sim, values]);

  useEffect(() => {
    if (!locked) onResult(result);
  }, [result, locked, onResult]);

  const answer = (i: number) => {
    setPicked(i);
    const ok = !!scenario.predict?.options[i]?.ok;
    onDone(scenario.id, ok);
  };

  const set = (id: string, v: number) => {
    setTouched(true);
    setValues((prev) => ({ ...prev, [id]: v }));
  };

  return (
    <div className="space-y-4">
      <section>
        <Eyebrow>Escenario</Eyebrow>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {sim.scenarios.map((s) => (
            <button key={s.id} type="button" onClick={() => onScenario(s.id)} aria-pressed={s.id === scenario.id}
              className={`rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                s.id === scenario.id ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}>{s.label}</button>
          ))}
        </div>
      </section>

      {backToCase && (
        <button type="button" onClick={backToCase.go}
          className="w-full rounded-xl border border-rose-500/50 bg-rose-600/15 px-3 py-2 text-[13px] font-semibold text-rose-100 hover:bg-rose-600/30">
          ← {backToCase.label}
        </button>
      )}

      <section className="rounded-2xl border border-slate-700 bg-slate-800/50 p-4">
        <h3 className="mt-0 mb-1.5 text-[15px] font-bold text-white">{sim.title}</h3>
        <p className="m-0 text-[13px] leading-relaxed text-slate-300">{scenario.setup}</p>
      </section>

      {scenario.predict && (
        <section className={`rounded-2xl border p-4 ${picked === null ? 'border-amber-500/50 bg-amber-950/25' : 'border-slate-700 bg-slate-800/40'}`}>
          <Eyebrow tone="text-amber-300">Antes de ver el resultado</Eyebrow>
          <p className="mt-1.5 mb-3 text-[14px] font-medium leading-snug text-slate-100">{scenario.predict.q}</p>
          <Choices options={scenario.predict.options} picked={picked} onPick={answer} />
          {picked === null && (
            <p className="mt-2.5 mb-0 text-[11.5px] text-amber-200/80">
              Esta predicción no se califica. Sirve para que notes qué esperabas antes de ver los números.
            </p>
          )}
        </section>
      )}

      {locked ? (
        <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-center text-[13px] text-slate-500">
          Responde la predicción para abrir el simulador.
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-2">
            {result.outputs.map((o) => {
              const low = o.value < o.normal[0];
              const high = o.value > o.normal[1];
              const tone = low || high ? (o.value < o.normal[0] * 0.6 || o.value > o.normal[1] * 1.6 ? 'bad' : 'warn') : 'ok';
              return (
                <div key={o.id} className="rounded-xl border border-slate-700 bg-slate-900/70 p-3">
                  <div className="text-[11px] leading-tight text-slate-400">{o.label}</div>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className={`text-xl font-bold tabular-nums ${tone === 'bad' ? 'text-rose-300' : tone === 'warn' ? 'text-amber-300' : 'text-emerald-300'}`}>
                      {fmt(o.value, o.digits)}
                    </span>
                    <span className="text-[11px] text-slate-400">{o.unit}</span>
                  </div>
                  <div className="mt-1 text-[10.5px] text-slate-500">
                    {o.normalText ?? `Normal ${fmt(o.normal[0], o.digits)}–${fmt(o.normal[1], o.digits)}`}
                  </div>
                </div>
              );
            })}
          </section>

          <section className="rounded-2xl border border-slate-700 bg-slate-900/60 p-3">
            <Chart chart={result.chart} />
          </section>

          <section className="rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-4">
            <Eyebrow>Qué está pasando</Eyebrow>
            <ul className="mt-2 mb-0 list-none space-y-2 p-0">
              {result.reading.map((r, i) => (
                <li key={i} className="flex gap-2 text-[13px] leading-relaxed text-slate-200">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <Eyebrow>Mueve los parámetros</Eyebrow>
            <p className="mt-1 mb-2.5 text-[12px] text-slate-400">El modelo 3D responde en vivo a estos valores.</p>
            <div className="space-y-3">
              {sim.params.map((p) => {
                const v = values[p.id] ?? p.min;
                const pct = ((v - p.min) / (p.max - p.min)) * 100;
                const isBool = p.min === 0 && p.max === 1 && p.step === 1;
                return (
                  <div key={p.id} className="rounded-xl border border-slate-700/70 bg-slate-800/40 p-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <label htmlFor={`p-${p.id}`} className="text-[12.5px] font-semibold text-slate-200">{p.label}</label>
                      <output htmlFor={`p-${p.id}`} className="text-[12.5px] font-bold tabular-nums text-cyan-300">
                        {isBool ? (v ? 'Sí' : 'No') : `${fmt(v, p.digits ?? 0)} ${p.unit}`}
                      </output>
                    </div>
                    <input id={`p-${p.id}`} type="range" min={p.min} max={p.max} step={p.step} value={v}
                      onChange={(e) => set(p.id, Number(e.target.value))}
                      style={{ background: `linear-gradient(90deg,#22d3ee ${pct}%,#334155 ${pct}%)` }}
                      className="mt-2 w-full" />
                    <p className="m-0 mt-1.5 text-[11.5px] leading-snug text-slate-400">{p.help}</p>
                  </div>
                );
              })}
            </div>
            {touched && (
              <button type="button" onClick={() => { setValues(scenario.values); setTouched(false); }}
                className="mt-2.5 w-full rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-[12.5px] font-semibold text-slate-200 hover:bg-slate-700">
                Volver a los valores del escenario
              </button>
            )}
          </section>

          {picked !== null && (
            <section className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4">
              <Eyebrow tone="text-emerald-300">El mecanismo</Eyebrow>
              <p className="mt-1.5 mb-0 text-[13.5px] leading-relaxed text-slate-200">{scenario.mechanism}</p>
            </section>
          )}

          <details className="rounded-xl border border-slate-700/70 bg-slate-900/50 p-3">
            <summary className="cursor-pointer text-[12px] font-semibold text-slate-300">Qué calcula este modelo y qué no</summary>
            <p className="mt-2 mb-1 text-[12px] leading-relaxed text-slate-400">{sim.model}</p>
            <p className="m-0 flex items-start gap-2 text-[12px] leading-relaxed text-amber-200/90">
              <Pill tone="warn">Límite</Pill><span>{sim.limits}</span>
            </p>
          </details>
          <Disclaimer />
        </>
      )}
    </div>
  );
};
