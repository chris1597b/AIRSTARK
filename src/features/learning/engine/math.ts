export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Muestrea una función en n+1 puntos entre a y b. */
export const sample = (f: (x: number) => number, a: number, b: number, n = 60): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const x = a + ((b - a) * i) / n;
    return [x, f(x)];
  });

/** Raíz por bisección de una función monótona. */
export const solve = (f: (x: number) => number, lo: number, hi: number, it = 60) => {
  let a = lo;
  let b = hi;
  const up = f(hi) > f(lo);
  for (let i = 0; i < it; i++) {
    const m = (a + b) / 2;
    if (f(m) > 0 === up) b = m;
    else a = m;
  }
  return (a + b) / 2;
};

export const fmt = (x: number, digits = 0) =>
  x.toLocaleString('es-PE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const TINT = { ok: '#22d3ee', warn: '#fbbf24', bad: '#fb3b5c', pale: '#cbd5e1', blue: '#4f7cff', bile: '#d6a300' };
