import { useEffect, useState } from 'react';

/**
 * Archivos del atlas 3D (`public/anatomy/`) y su tamaño aproximado en KB. El
 * tamaño solo reparte la barra de progreso: no pasa nada si cambia un poco.
 */
const ATLAS_FILES: Record<string, number> = {
  'index.html': 40,
  'app.js': 1614,
  'data/anatomia.js': 262,
  'models/esq.js': 2104,
  'models/mus.js': 5805,
  'models/ner.js': 2305,
  'models/dig.js': 857,
  'models/car.js': 768,
  'models/end.js': 71,
  'models/uri.js': 90,
  'models/rep.js': 84,
  'models/res.js': 320,
  'models/teg.js': 685,
  'models/lin.js': 97,
};
const TOTAL_KB = Object.values(ATLAS_FILES).reduce((a, b) => a + b, 0);

/** Descarga un archivo entero para dejarlo en la caché del navegador. */
async function download(file: string, signal: AbortSignal, onKb: (kb: number) => void) {
  const response = await fetch(`/anatomy/${file}`, { signal });
  if (!response.ok || !response.body) throw new Error(`${file}: HTTP ${response.status}`);
  const reader = response.body.getReader();
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    onKb(Math.min(bytes / 1024, ATLAS_FILES[file]));
  }
  onKb(ATLAS_FILES[file]);
}

const INITIAL = { progress: 0, ready: false, error: null as string | null };

/**
 * Descarga los modelos 3D mientras el estudiante ve la pantalla de carga, para
 * que el módulo de Anatomía los encuentre ya en la caché.
 */
export function usePreload(enabled: boolean) {
  const [state, setState] = useState(INITIAL);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setState(INITIAL);
    if (!enabled) return;
    const controller = new AbortController();
    const kb: Record<string, number> = {};

    Promise.all(Object.keys(ATLAS_FILES).map((file) => download(file, controller.signal, (n) => {
      kb[file] = n;
      const progress = Math.floor((Object.values(kb).reduce((a, b) => a + b, 0) / TOTAL_KB) * 100);
      setState((s) => (s.progress === progress ? s : { ...s, progress }));
    })))
      .then(() => setState({ progress: 100, ready: true, error: null }))
      .catch((error: Error) => {
        if (controller.signal.aborted) return;
        console.error('[AIRSTARK] Error al descargar el atlas:', error.message);
        controller.abort();
        setState((s) => ({ ...s, error: 'No se pudieron descargar todos los modelos 3D. Revisa tu conexión.' }));
      });

    return () => controller.abort();
  }, [enabled, attempt]);

  return { ...state, retry: () => setAttempt((n) => n + 1) };
}
