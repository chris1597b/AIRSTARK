import React, { useEffect, useMemo, useState } from 'react';
import type { OrganRoute, ReviewQuestion } from '../types.ts';
import { ROUTES } from '../data/index.ts';
import { BOX_DAYS, interleave, isDue, type ReviewItem } from '../engine/review.ts';
import { Choices, Eyebrow, Pill } from './ui.tsx';

interface Props {
  route: OrganRoute | null;
  reviews: Record<string, ReviewItem>;
  onGrade: (itemId: string, organId: string, axis: string, ok: boolean) => void;
  onFocus: (names: string[] | null) => void;
  /** Mezcla ítems de todos los órganos ya vistos, no solo del actual. */
  mixAll?: boolean;
}

interface Card { q: ReviewQuestion; organId: string; organName: string; due: boolean }

/** Etapa 4: repaso espaciado. Produce la respuesta en vez de releer. */
export const ReviewView: React.FC<Props> = ({ route, reviews, onGrade, onFocus, mixAll }) => {
  const pool = useMemo<Card[]>(() => {
    const src = mixAll ? ROUTES : route ? [route] : [];
    const all: Card[] = [];
    for (const r of src) {
      for (const q of r.review) {
        const item = reviews[q.id];
        all.push({ q, organId: r.id, organName: r.name, due: !item || isDue(item) });
      }
    }
    const due = all.filter((c) => c.due);
    const list = due.length ? due : all;
    if (!mixAll) return list;
    const items = list.map((c) => ({ itemId: c.q.id, organId: c.organId, axis: c.q.axis, box: 0, dueAt: '', reps: 0, lapses: 0, lastOk: null }));
    const order = interleave(items as ReviewItem[]).map((i) => i.itemId);
    return order.map((id) => list.find((c) => c.q.id === id)!).filter(Boolean);
  }, [route, reviews, mixAll]);

  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState({ ok: 0, n: 0 });

  useEffect(() => { setI(0); setPicked(null); setScore({ ok: 0, n: 0 }); }, [route?.id, mixAll]);

  const card = pool[i];
  useEffect(() => {
    if (card && picked !== null && card.q.focus) onFocus(card.q.focus);
    else onFocus(null);
  }, [card, picked, onFocus]);

  if (!card) {
    return (
      <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/20 p-6 text-center">
        <p className="m-0 text-[14px] font-semibold text-emerald-200">No hay repasos pendientes.</p>
        <p className="m-0 mt-1.5 text-[12.5px] text-slate-400">Vuelve mañana: los intervalos crecen a {BOX_DAYS.join(', ')} días.</p>
      </div>
    );
  }

  const answer = (k: number) => {
    setPicked(k);
    const ok = !!card.q.options[k].ok;
    setScore((s) => ({ ok: s.ok + (ok ? 1 : 0), n: s.n + 1 }));
    onGrade(card.q.id, card.organId, card.q.axis, ok);
  };

  const item = reviews[card.q.id];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Pill tone="plain">{card.q.axis}</Pill>
          {mixAll && <Pill tone="plain">{card.organName}</Pill>}
          {item && <Pill tone={item.box >= 3 ? 'ok' : 'warn'}>Caja {item.box + 1}</Pill>}
        </div>
        <span className="text-[11.5px] text-slate-400">{i + 1} / {pool.length}</span>
      </div>

      <section className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4">
        <Eyebrow>Responde sin mirar atrás</Eyebrow>
        <p className="mt-1.5 mb-3 text-[14.5px] font-medium leading-snug text-slate-100">{card.q.q}</p>
        <Choices options={card.q.options} picked={picked} onPick={answer} />
        {picked !== null && (
          <button type="button" onClick={() => { setI(i + 1); setPicked(null); }}
            className="mt-3 w-full rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 px-3 py-2.5 text-[13.5px] font-bold text-white hover:from-cyan-500 hover:to-emerald-500">
            {i + 1 >= pool.length ? 'Terminar repaso' : 'Siguiente'}
          </button>
        )}
      </section>

      {score.n > 0 && (
        <p className="m-0 text-center text-[12px] text-slate-400">
          {score.ok} de {score.n} en esta tanda. Fallar está bien: ese ítem vuelve mañana.
        </p>
      )}
    </div>
  );
};
