/** Repaso espaciado con cajas de intervalo creciente. */
export const BOX_DAYS = [1, 3, 7, 16, 35];

export interface ReviewItem {
  itemId: string;
  organId: string;
  axis: string;
  box: number;
  dueAt: string;
  reps: number;
  lapses: number;
  lastOk: boolean | null;
}

const DAY = 86_400_000;

/** Un acierto sube de caja; un fallo vuelve a la primera y se repasa mañana. */
export function next(item: ReviewItem, ok: boolean, now = Date.now()): ReviewItem {
  const box = ok ? Math.min(BOX_DAYS.length - 1, item.box + 1) : 0;
  return {
    ...item,
    box,
    reps: item.reps + 1,
    lapses: item.lapses + (ok ? 0 : 1),
    lastOk: ok,
    dueAt: new Date(now + BOX_DAYS[box] * DAY).toISOString(),
  };
}

export const isDue = (item: ReviewItem, now = Date.now()) => new Date(item.dueAt).getTime() <= now;

export const newItem = (itemId: string, organId: string, axis: string, now = Date.now()): ReviewItem => ({
  itemId, organId, axis, box: 0, reps: 0, lapses: 0, lastOk: null,
  dueAt: new Date(now).toISOString(),
});

/** Mezcla órganos para que el repaso no venga agrupado por tema. */
export function interleave(items: ReviewItem[]): ReviewItem[] {
  const byOrgan = new Map<string, ReviewItem[]>();
  for (const it of items) {
    const list = byOrgan.get(it.organId) ?? [];
    list.push(it);
    byOrgan.set(it.organId, list);
  }
  const queues = [...byOrgan.values()];
  const out: ReviewItem[] = [];
  let i = 0;
  while (out.length < items.length) {
    const q = queues[i % queues.length];
    if (q.length) out.push(q.shift()!);
    i++;
    if (queues.every((x) => !x.length)) break;
  }
  return out;
}

/** Días consecutivos de estudio, contando hacia atrás desde hoy. */
export function streakFrom(dates: string[], now = new Date()): number {
  const days = new Set(dates.map((d) => new Date(d).toISOString().slice(0, 10)));
  const today = new Date(now);
  let streak = 0;
  for (let i = 0; i < 400; i++) {
    const key = new Date(today.getTime() - i * DAY).toISOString().slice(0, 10);
    if (days.has(key)) streak++;
    else if (i > 0) break;
  }
  return streak;
}
