import React, { useEffect, useMemo, useState } from 'react';
import { AppMode } from '../../shared/types/index.ts';
import { ModuleSelector } from '../../shared/ui/ModuleSelector.tsx';
import {
  ROUTES, isDue, loadProgress, loadReviews, loadStreak,
  type OrganProgress, type OrganRoute, type ReviewItem, type Stage,
} from '../learning/index.ts';

interface Props {
  mode: AppMode;
  setMode: (m: AppMode) => void;
  /** Abre un órgano en la ruta integrada, dentro del módulo de Anatomía. */
  onOpenRoute: (organId: string, stage?: Stage) => void;
  userName?: string | null;
  onOpenProfile: () => void;
  /** Avisa cuando ya están el progreso, los repasos y la racha del estudiante. */
  onReady?: () => void;
}

const STAGE_LABEL: Record<string, string> = {
  estructura: 'Estructura', simulacion: 'Simulación', caso: 'Casos', repaso: 'Repaso',
};

const pct = (p: OrganProgress | undefined, r: OrganRoute) => {
  if (!p) return 0;
  const total = r.structures.length + r.sim.scenarios.length + r.cases.length + r.review.length;
  const done = p.structuresSeen.length + p.scenariosDone.length + p.casesDone.length
    + Math.min(r.review.length, Math.round(p.correct / 2));
  return Math.min(100, Math.round((done / Math.max(1, total)) * 100));
};

/** Inicio: punto de partida del estudiante. Busca, continúa y repasa. */
export const HomeModule: React.FC<Props> = ({ mode, setMode, onOpenRoute, userName, onOpenProfile, onReady }) => {
  const [progress, setProgress] = useState<Record<string, OrganProgress>>({});
  const [reviews, setReviews] = useState<Record<string, ReviewItem>>({});
  const [streak, setStreak] = useState(0);
  const [q, setQ] = useState('');
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);

  useEffect(() => {
    void Promise.allSettled([
      loadProgress().then(setProgress),
      loadReviews().then(setReviews),
      loadStreak().then(setStreak),
    ]).then(() => onReady?.());
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [onReady]);

  const dueCount = useMemo(
    () => Object.values(reviews).filter((r) => isDue(r)).length,
    [reviews],
  );

  const resume = useMemo(() => {
    const entries = Object.values(progress).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const last = entries[0];
    const route = last ? ROUTES.find((r) => r.id === last.organId) : null;
    return route ? { route, p: last } : null;
  }, [progress]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return null;
    const out: { route: OrganRoute; label: string; kind: string; stage: Stage }[] = [];
    for (const r of ROUTES) {
      if (r.name.toLowerCase().includes(needle)) out.push({ route: r, label: r.name, kind: 'Órgano', stage: 'estructura' });
      for (const s of r.structures) {
        if (s.label.toLowerCase().includes(needle) || s.names.some((n) => n.toLowerCase().includes(needle))) {
          out.push({ route: r, label: s.label, kind: `Estructura · ${r.name}`, stage: 'estructura' });
        }
      }
      for (const c of r.cases) {
        if (c.title.toLowerCase().includes(needle) || c.script.dx.toLowerCase().includes(needle)) {
          out.push({ route: r, label: c.script.dx, kind: `Caso · ${r.name}`, stage: 'caso' });
        }
      }
    }
    return out.slice(0, 12);
  }, [q]);

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#060b14] font-sans">
      <div className="pointer-events-none sticky top-0 z-20 flex justify-center bg-gradient-to-b from-[#060b14] via-[#060b14]/90 to-transparent px-3 pb-6 pt-3">
        <div className="pointer-events-auto">
          <ModuleSelector mode={mode} setMode={setMode} className="bg-gray-900/90 backdrop-blur-xl border-gray-700/80 shadow-[0_8px_30px_rgba(0,0,0,0.6)]" />
        </div>
      </div>

      <main className="mx-auto w-full max-w-5xl px-4 pb-20">
        <header className="mb-5">
          <div className="flex items-center justify-between gap-4">
            <h1 className="m-0 text-[26px] font-bold leading-tight text-white">
              {userName ? `Hola, ${userName.split(' ')[0]}` : 'Hola'}
            </h1>
            <button
              onClick={onOpenProfile}
              className="shrink-0 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-[13px] font-semibold text-slate-200 hover:border-cyan-500 hover:text-white"
            >
              Tu perfil
            </button>
          </div>
          <p className="m-0 mt-1 text-[13.5px] text-slate-400">
            Cada órgano se estudia completo: estructura, cómo funciona y qué pasa cuando falla.
          </p>
        </header>

        <div className="mb-5 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[240px] flex-1">
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search"
              placeholder="Buscar órgano, estructura o diagnóstico"
              aria-label="Buscar"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2.5 pl-10 pr-3 text-[14px] text-white outline-none focus:border-cyan-500" />
            <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-2">
            <span aria-hidden="true">🔥</span>
            <span className="text-[13px] font-bold text-emerald-300">{streak}</span>
            <span className="text-[12px] text-emerald-200/80">{streak === 1 ? 'día' : 'días'} seguidos</span>
          </div>
          {!online && (
            <span className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[12px] font-semibold text-amber-200">
              Sin conexión · el contenido guardado sigue disponible
            </span>
          )}
        </div>

        {results && (
          <section className="mb-6">
            <h2 className="mb-2 text-[12px] font-bold uppercase tracking-wider text-cyan-300">Resultados</h2>
            {results.length === 0 ? (
              <p className="m-0 text-[13px] text-slate-400">Nada con ese nombre todavía.</p>
            ) : (
              <ul className="m-0 list-none space-y-1.5 p-0">
                {results.map((r, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => onOpenRoute(r.route.id, r.stage)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-800/50 px-3.5 py-2.5 text-left hover:border-cyan-400/60 hover:bg-slate-800">
                      <span className="block text-[13.5px] font-semibold text-white">{r.label}</span>
                      <span className="block text-[11.5px] text-slate-400">{r.kind}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {dueCount > 0 && (
          <button type="button" onClick={() => onOpenRoute(resume?.route.id ?? ROUTES[0].id, 'repaso')}
            className="mb-5 flex w-full items-center gap-3 rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-950/40 to-slate-900/30 p-4 text-left hover:border-amber-400">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-500/20 text-[16px]">↻</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-bold text-white">Tienes {dueCount} repaso{dueCount > 1 ? 's' : ''} pendiente{dueCount > 1 ? 's' : ''}</span>
              <span className="block text-[12.5px] text-slate-400">Cinco minutos ahora valen más que una hora la víspera del examen.</span>
            </span>
          </button>
        )}

        {resume && (
          <section className="mb-6">
            <h2 className="mb-2 text-[12px] font-bold uppercase tracking-wider text-cyan-300">Continuar estudiando</h2>
            <button type="button" onClick={() => onOpenRoute(resume.route.id, (resume.p.lastStage as Stage) ?? 'estructura')}
              className="group flex w-full items-center gap-4 overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/60 p-3.5 text-left shadow-[0_12px_32px_rgba(0,0,0,0.35)] transition-all duration-300 hover:-translate-y-0.5 hover:border-cyan-400/60 hover:shadow-[0_18px_44px_rgba(8,145,178,0.22)]">
              <span className="relative block h-[72px] w-[115px] shrink-0 overflow-hidden rounded-xl bg-[#060b14]">
                <img src={`/images/organs/${resume.route.id}.webp`} alt="" loading="lazy" decoding="async"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]" />
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 to-transparent" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[17px] font-bold text-white">{resume.route.name}</span>
                  <span className="shrink-0 rounded-full border border-slate-700/70 bg-slate-800/70 px-2 py-0.5 text-[11px] font-semibold text-cyan-100">{STAGE_LABEL[resume.p.lastStage ?? 'estructura']}</span>
                </span>
                <span className="mt-2.5 block h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <span className="block h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400" style={{ width: `${pct(resume.p, resume.route)}%` }} />
                </span>
                <span className="mt-1.5 block text-[11.5px] text-slate-400">{pct(resume.p, resume.route)} % de la ruta</span>
              </span>
            </button>
          </section>
        )}

        <section>
          <h2 className="mb-1 text-[12px] font-bold uppercase tracking-wider text-cyan-300">Órganos y sistemas 3D</h2>
          <p className="mb-3 mt-0 text-[12.5px] text-slate-400">
            Nueve rutas completas. Cada una abre el modelo del atlas y lo recorre en cuatro etapas.
          </p>
          <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {ROUTES.map((r) => {
              const p = progress[r.id];
              const done = pct(p, r);
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => onOpenRoute(r.id)}
                    className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/60 p-0 text-left shadow-[0_12px_32px_rgba(0,0,0,0.35)] transition-all duration-300 hover:-translate-y-0.5 hover:border-cyan-400/60 hover:shadow-[0_18px_44px_rgba(8,145,178,0.22)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70">
                    <span className="relative block aspect-[16/10] w-full overflow-hidden bg-[#060b14]">
                      <img
                        src={`/images/organs/${r.id}.webp`}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                      />
                      <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/15 to-transparent" />
                      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                      <span className="absolute right-3 top-3 rounded-full border border-white/10 bg-slate-950/70 px-2.5 py-1 text-[10.5px] font-semibold text-cyan-100 backdrop-blur-md">{r.system}</span>
                      {done > 0 && (
                        <span className="absolute left-3 top-3 rounded-full border border-cyan-400/30 bg-slate-950/70 px-2 py-1 text-[10.5px] font-bold text-cyan-200 tabular-nums backdrop-blur-md">{done} %</span>
                      )}
                    </span>
                    <span className="flex flex-1 flex-col p-4">
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-[16px] font-bold leading-tight text-white">{r.name}</span>
                        <span aria-hidden="true" className="mt-0.5 shrink-0 text-[14px] text-cyan-400/70 transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-cyan-300">→</span>
                      </span>
                      <span className="mt-1.5 flex-1 text-[12.5px] leading-snug text-slate-400">{r.hook}</span>
                      <span className="mt-3 flex flex-wrap gap-1 text-[10.5px] text-slate-400">
                        <span className="rounded-md border border-slate-700/70 bg-slate-800/70 px-1.5 py-0.5">{r.structures.length} estructuras</span>
                        <span className="rounded-md border border-slate-700/70 bg-slate-800/70 px-1.5 py-0.5">{r.sim.scenarios.length} escenarios</span>
                        <span className="rounded-md border border-slate-700/70 bg-slate-800/70 px-1.5 py-0.5">{r.cases.length} caso{r.cases.length > 1 ? 's' : ''}</span>
                      </span>
                      <span className="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <span className="block h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-[width] duration-500" style={{ width: `${done}%` }} />
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mt-6">
          <button type="button" onClick={() => setMode(AppMode.ANATOMY)}
            className="group flex w-full flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/60 p-0 text-left shadow-[0_12px_32px_rgba(0,0,0,0.35)] transition-all duration-300 hover:-translate-y-0.5 hover:border-cyan-400/60 hover:shadow-[0_18px_44px_rgba(8,145,178,0.22)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70">
            <span className="relative block aspect-video w-full overflow-hidden bg-[#060b14]">
              <img
                src="/images/atlas.webp"
                alt="Guía de funciones del atlas de anatomía interactiva 3D"
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/80 to-transparent" />
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
            </span>
            <span className="flex items-center justify-between gap-3 p-4">
              <span className="min-w-0">
                <span className="block text-[16px] font-bold leading-tight text-white">Atlas completo</span>
                <span className="mt-1 block text-[12.5px] text-slate-400">Todo el cuerpo por capas y sistemas, con búsqueda y pizarra.</span>
              </span>
              <span aria-hidden="true" className="shrink-0 text-[14px] text-cyan-400/70 transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-cyan-300">→</span>
            </span>
          </button>
        </section>

        <p className="mt-8 text-[11px] leading-relaxed text-slate-600">
          Contenido educativo para estudiantes de medicina. No sustituye la enseñanza clínica ni sirve para decidir
          sobre pacientes. Modelos 3D: BodyParts3D © DBCLS, CC BY-SA 2.1 JP.
        </p>
      </main>
    </div>
  );
};
