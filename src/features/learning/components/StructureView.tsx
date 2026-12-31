import React from 'react';
import type { AtlasPart, OrganRoute } from '../types.ts';
import { structureFor } from '../data/index.ts';
import { Eyebrow } from './ui.tsx';

interface Props {
  route: OrganRoute;
  part: AtlasPart | null;
  onPick: (name: string) => void;
  onGoSim: () => void;
  onGoCase: () => void;
}

/** Etapa 1: la estructura, siempre con su función y su consecuencia clínica al lado. */
export const StructureView: React.FC<Props> = ({ route, part, onPick, onGoSim, onGoCase }) => {
  const current = part ? structureFor(route, part.name) : null;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-cyan-500/30 bg-gradient-to-b from-cyan-950/40 to-slate-900/30 p-4">
        <Eyebrow>Pregunta que guía el órgano</Eyebrow>
        <p className="mt-1.5 mb-0 text-[15px] font-medium leading-snug text-slate-100">{route.hook}</p>
      </section>

      {part && !current && (
        <p className="rounded-xl border border-slate-700 bg-slate-800/50 p-3 text-[13px] text-slate-300">
          <strong className="text-white">{part.name}</strong> está en el atlas, pero todavía no tiene ficha clínica
          dentro de esta ruta. Elige una de las estructuras de la lista.
        </p>
      )}

      {current && (
        <section className="rounded-2xl border border-slate-700 bg-slate-800/50 p-4">
          <Eyebrow tone="text-emerald-300">Estructura seleccionada</Eyebrow>
          <h3 className="mt-1 mb-3 text-lg font-bold leading-tight text-white">{current.label}</h3>
          <dl className="m-0 grid gap-3">
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">Qué hace</dt>
              <dd className="m-0 mt-0.5 text-[13.5px] leading-relaxed text-slate-200">{current.fn}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-rose-300">Si falla</dt>
              <dd className="m-0 mt-0.5 text-[13.5px] leading-relaxed text-slate-200">{current.path}</dd>
            </div>
          </dl>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={onGoSim}
              className="rounded-xl border border-cyan-500/50 bg-cyan-600/20 px-3 py-2 text-[13px] font-semibold text-cyan-100 hover:bg-cyan-600/35">
              Ver cómo funciona
            </button>
            <button type="button" onClick={onGoCase}
              className="rounded-xl border border-rose-500/50 bg-rose-600/20 px-3 py-2 text-[13px] font-semibold text-rose-100 hover:bg-rose-600/35">
              Ver un caso real
            </button>
          </div>
        </section>
      )}

      <section>
        <Eyebrow>Estructuras de la ruta</Eyebrow>
        <p className="mt-1 mb-2 text-[12px] text-slate-400">
          Tócalas en el modelo 3D o elígelas aquí. Cada una trae su función y lo que ocurre cuando falla.
        </p>
        <ul className="m-0 list-none space-y-1.5 p-0">
          {route.structures.map((s) => {
            const active = current?.label === s.label;
            return (
              <li key={s.label}>
                <button type="button" onClick={() => onPick(s.names[0])}
                  className={`w-full rounded-xl border px-3 py-2 text-left transition-colors ${
                    active ? 'border-cyan-400/70 bg-cyan-500/15' : 'border-slate-700/80 bg-slate-800/40 hover:border-slate-500 hover:bg-slate-800'
                  }`}>
                  <span className="block text-[13.5px] font-semibold text-slate-100">{s.label}</span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-slate-400">{s.fn}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};
