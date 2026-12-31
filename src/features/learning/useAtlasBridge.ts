import { useCallback, useEffect, useRef, useState } from 'react';
import type { AtlasLearnConfig, AtlasPart } from './types.ts';

/**
 * Puente con el atlas 3D (iframe `public/anatomy/index.html`).
 *
 * El atlas sigue siendo el mismo: el bloque añadido allí solo avisa qué
 * estructura se eligió y acepta órdenes para aislar, resaltar y animar un
 * órgano. Al cerrar la ruta, el atlas vuelve al estado en que estaba.
 */
export function useAtlasBridge(iframeRef: React.RefObject<HTMLIFrameElement>) {
  const [part, setPart] = useState<AtlasPart | null>(null);
  const [ready, setReady] = useState(false);
  const [organReady, setOrganReady] = useState(false);
  const routeHandler = useRef<((action: string, organ: string) => void) | null>(null);
  const lastCfg = useRef<string>('');
  /** Última orden enviada: el atlas puede no haber cargado todavía su escucha. */
  const pending = useRef<AtlasLearnConfig | null>(null);
  const lastCard = useRef<unknown>(undefined);
  /** Solo se vuelve a esperar al modelo cuando cambia el órgano, no al cambiar un color. */
  const lastOrgan = useRef<string>('');

  const send = useCallback((msg: Record<string, unknown>) => {
    iframeRef.current?.contentWindow?.postMessage(msg, window.location.origin);
  }, [iframeRef]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      const d = ev.data;
      if (!d || typeof d.type !== 'string') return;
      if (d.type === 'airstark:select') setPart(d.part as AtlasPart);
      else if (d.type === 'airstark:deselect') setPart(null);
      else if (d.type === 'airstark:ready' || d.type === 'airstark:hello') {
        setReady(true);
        // El atlas acaba de registrar su escucha: se repite lo que se perdió.
        if (pending.current) {
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'airstark:learn', open: true, cfg: pending.current }, window.location.origin,
          );
        }
        if (lastCard.current !== undefined) {
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'airstark:card', card: lastCard.current }, window.location.origin,
          );
        }
      }
      else if (d.type === 'airstark:organ-ready') setOrganReady(true);
      else if (d.type === 'airstark:route') routeHandler.current?.(d.action, d.organ);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [iframeRef]);

  const openLearn = useCallback((cfg: AtlasLearnConfig) => {
    const key = JSON.stringify(cfg);
    if (key === lastCfg.current) return;
    lastCfg.current = key;
    pending.current = cfg;
    const organKey = cfg.key + '|' + JSON.stringify(cfg.show);
    if (organKey !== lastOrgan.current) {
      lastOrgan.current = organKey;
      setOrganReady(false);
    }
    send({ type: 'airstark:learn', open: true, cfg });
  }, [send]);

  const closeLearn = useCallback(() => {
    lastCfg.current = '';
    pending.current = null;
    lastOrgan.current = '';
    setOrganReady(false);
    send({ type: 'airstark:learn', open: false });
  }, [send]);

  const goTo = useCallback((name: string) => send({ type: 'airstark:goto', name }), [send]);
  const setCard = useCallback((card: unknown) => {
    lastCard.current = card;
    send({ type: 'airstark:card', card });
  }, [send]);
  const onRoute = useCallback((fn: (action: string, organ: string) => void) => { routeHandler.current = fn; }, []);

  return { part, setPart, ready, organReady, openLearn, closeLearn, goTo, setCard, onRoute };
}
