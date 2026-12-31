import React from 'react';
import type { SimChart } from '../types.ts';

const W = 560;
const H = 290;
const PAD = { l: 54, r: 16, t: 14, b: 38 };

const TONE: Record<string, string> = { main: '#22d3ee', alt: '#a78bfa', ref: '#64748b' };
const BAND: Record<string, string> = { ok: 'rgba(34,197,94,.13)', warn: 'rgba(251,191,36,.15)', bad: 'rgba(244,63,94,.15)' };

/** Gráfica del simulador. SVG propio: sin dependencias y legible en móvil. */
export const Chart: React.FC<{ chart: SimChart }> = ({ chart }) => {
  const [x0, x1] = chart.xRange;
  const [y0, y1] = chart.yRange;
  const sx = (x: number) => PAD.l + ((x - x0) / (x1 - x0 || 1)) * (W - PAD.l - PAD.r);
  const sy = (y: number) => H - PAD.b - ((y - y0) / (y1 - y0 || 1)) * (H - PAD.t - PAD.b);
  const ticks = (a: number, b: number, n = 4) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const path = (pts: [number, number][], closed?: boolean) =>
    pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(' ') + (closed ? ' Z' : '');

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={chart.title}>
        <title>{chart.title}</title>
        {chart.bands?.map((b, i) => {
          const yA = sy(Math.min(b.to, y1));
          const yB = sy(Math.max(b.from, y0));
          return (
            <g key={i}>
              <rect x={PAD.l} y={yA} width={W - PAD.l - PAD.r} height={Math.max(0, yB - yA)} fill={BAND[b.tone]} />
              <text x={W - PAD.r - 4} y={yA + 12} textAnchor="end" className="fill-slate-400" fontSize="10">{b.label}</text>
            </g>
          );
        })}
        {ticks(y0, y1).map((t) => (
          <g key={`y${t}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(t)} y2={sy(t)} stroke="#1e293b" strokeWidth="1" />
            <text x={PAD.l - 8} y={sy(t) + 4} textAnchor="end" className="fill-slate-500" fontSize="10">
              {Math.abs(t) >= 100 ? Math.round(t) : Number(t.toFixed(1))}
            </text>
          </g>
        ))}
        {ticks(x0, x1).map((t) => (
          <text key={`x${t}`} x={sx(t)} y={H - PAD.b + 16} textAnchor="middle" className="fill-slate-500" fontSize="10">
            {Math.abs(t) >= 100 ? Math.round(t) : Number(t.toFixed(1))}
          </text>
        ))}
        <line x1={PAD.l} x2={PAD.l} y1={PAD.t} y2={H - PAD.b} stroke="#334155" />
        <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} stroke="#334155" />
        {chart.series.map((s, i) => (
          <path key={i} d={path(s.points, s.closed)} fill="none"
            stroke={TONE[s.tone]} strokeWidth={s.tone === 'main' ? 2.4 : 1.6}
            strokeDasharray={s.tone === 'ref' ? '5 4' : s.tone === 'alt' ? '2 3' : undefined}
            strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {chart.marker && (
          <g>
            <circle cx={sx(chart.marker.x)} cy={sy(chart.marker.y)} r="5.5" fill="#f8fafc" stroke="#22d3ee" strokeWidth="2.5" />
            <text x={sx(chart.marker.x)} y={sy(chart.marker.y) - 12} textAnchor="middle" className="fill-cyan-200" fontSize="11" fontWeight="700">
              {chart.marker.label}
            </text>
          </g>
        )}
        <text x={PAD.l} y={H - 4} className="fill-slate-400" fontSize="10.5">{chart.x}</text>
        <text x={10} y={PAD.t + 4} className="fill-slate-400" fontSize="10.5" transform={`rotate(-90 10 ${PAD.t + 4})`}>{chart.y}</text>
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
        {chart.series.map((s, i) => (
          <span key={i} className="inline-flex items-center gap-1.5">
            <span className="inline-block w-4 h-0.5 rounded" style={{ background: TONE[s.tone] }} />
            {s.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
};
