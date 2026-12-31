import React, { useRef, useState } from 'react';
import { askTutor, type HintLevel, type TutorContext } from '../services/tutorService.ts';
import { Eyebrow } from './ui.tsx';

interface Msg { role: 'user' | 'ai'; text: string; level?: HintLevel }

/**
 * Tutor con pistas graduadas. Pide el intento del estudiante antes de ayudar y
 * sube de nivel solo cuando lo piden: así no reemplaza el razonamiento.
 */
export const TutorChat: React.FC<{ ctx: TutorContext; onClose: () => void }> = ({ ctx, onClose }) => {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [level, setLevel] = useState<HintLevel>(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const send = async (text: string, lvl: HintLevel) => {
    if (!text.trim() || busy) return;
    const history = msgs.map((m) => ({ role: m.role === 'user' ? 'user' : 'ai', text: m.text }));
    setMsgs((m) => [...m, { role: 'user', text }]);
    setInput('');
    setBusy(true);
    setErr(null);
    try {
      const reply = await askTutor(ctx, text, lvl, history);
      setMsgs((m) => [...m, { role: 'ai', text: reply, level: lvl }]);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (e: any) {
      setErr(e?.message || 'No se pudo consultar al tutor.');
    } finally {
      setBusy(false);
    }
  };

  const lastAttempt = [...msgs].reverse().find((m) => m.role === 'user')?.text;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start justify-between gap-2 border-b border-slate-700 px-4 py-3">
        <div>
          <Eyebrow>Tutor · {ctx.organ}</Eyebrow>
          <p className="m-0 mt-0.5 text-[12px] text-slate-400">Escribe tu intento. Te doy pistas, no la respuesta.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar tutor"
          className="rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">✕</button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {msgs.length === 0 && (
          <div className="rounded-xl border border-slate-700 bg-slate-800/40 p-3.5">
            <p className="m-0 text-[13px] leading-relaxed text-slate-300">
              Dime qué crees que pasa y por qué. Aunque no estés seguro, intentarlo primero es lo que hace
              que la pista sirva.
            </p>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
              m.role === 'user' ? 'rounded-tr-sm bg-cyan-700/70 text-white' : 'rounded-tl-sm border border-slate-700 bg-slate-800 text-slate-200'
            }`}>
              {m.role === 'ai' && <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-cyan-300">Pista {m.level} de 3</div>}
              <div className="whitespace-pre-wrap">{m.text}</div>
            </div>
          </div>
        ))}
        {busy && <p className="m-0 text-[12.5px] italic text-slate-400">Pensando…</p>}
        {err && (
          <div className="rounded-xl border border-rose-800/60 bg-rose-950/30 p-3 text-[12.5px] text-rose-200">
            {err}
            {lastAttempt && (
              <button type="button" onClick={() => send(lastAttempt, level)}
                className="mt-2 block rounded-lg border border-rose-500/40 px-2.5 py-1 text-[12px] font-semibold hover:bg-rose-500/20">
                Reintentar
              </button>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-slate-700 p-3">
        {msgs.length > 0 && level < 3 && (
          <button type="button" disabled={busy || !lastAttempt}
            onClick={() => { const n = (level + 1) as HintLevel; setLevel(n); send(lastAttempt || 'Necesito más ayuda.', n); }}
            className="mb-2 w-full rounded-xl border border-amber-500/40 bg-amber-600/15 px-3 py-2 text-[12.5px] font-semibold text-amber-100 hover:bg-amber-600/30 disabled:opacity-50">
            Necesito una pista más clara ({level + 1} de 3)
          </button>
        )}
        <form onSubmit={(e) => { e.preventDefault(); send(input, level); }} className="flex gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value)} disabled={busy}
            placeholder="Mi intento es…"
            className="flex-1 rounded-xl border border-slate-600 bg-slate-900 px-3 py-2 text-[13px] text-white outline-none focus:border-cyan-500" />
          <button type="submit" disabled={busy || !input.trim()}
            className="rounded-xl bg-cyan-600 px-3.5 py-2 text-[13px] font-bold text-white hover:bg-cyan-500 disabled:opacity-40">
            Enviar
          </button>
        </form>
        <p className="m-0 mt-2 text-[10.5px] leading-snug text-slate-500">
          Respuestas generadas por IA: pueden contener errores. Verifícalas con tus guías y tus docentes.
        </p>
      </div>
    </div>
  );
};
