import { useState, useEffect, useCallback, useRef } from 'react';
import { useAppStore } from '../../../store/useAppStore.ts';
import { ANATOMY_DATA, AppMode, AsyncState } from '../../../shared/types/index.ts';
import { getQuizQuestion } from '../../../shared/lib/geminiService.ts';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Encapsula el estado y la lógica de una ronda de quiz.
 * Si la IA falla, reintenta en segundo plano con el loader visible.
 */
export function useQuizRound(resetCamera: () => void) {
  const quizTarget = useAppStore((s) => s.quizTarget);
  const setQuizTarget = useAppStore((s) => s.setQuizTarget);
  const quizQuestion = useAppStore((s) => s.quizQuestion);
  const setQuizQuestion = useAppStore((s) => s.setQuizQuestion);
  const quizStatus = useAppStore((s) => s.quizStatus);
  const setQuizStatus = useAppStore((s) => s.setQuizStatus);
  const setSelectedPart = useAppStore((s) => s.setSelectedPart);
  const mode = useAppStore((s) => s.mode);

  const [quizLoadState, setQuizLoadState] = useState<AsyncState<void>>({ status: 'idle' });
  const quizRoundId = useRef(0);

  const startNewQuizRound = useCallback(async () => {
    if (quizStatus === 'LOADING') return;

    const roundId = ++quizRoundId.current;
    setQuizStatus('LOADING');
    setQuizLoadState({ status: 'loading' });
    setQuizQuestion(null);
    setSelectedPart(null);

    resetCamera();

    const randomIndex = Math.floor(Math.random() * ANATOMY_DATA.length);
    const target = ANATOMY_DATA[randomIndex];
    setQuizTarget(target);

    const isCancelled = () => {
      if (quizRoundId.current !== roundId) return true;
      const state = useAppStore.getState();
      return state.mode !== AppMode.QUIZ || !!state.quizQuestion || state.quizTarget !== target;
    };

    let attempt = 0;
    while (!isCancelled()) {
      attempt += 1;
      try {
        const question = await getQuizQuestion(target.label);
        if (isCancelled()) return;
        setQuizQuestion(question);
        setQuizStatus('WAITING_FOR_USER');
        setQuizLoadState({ status: 'success', data: undefined });
        return;
      } catch (err: any) {
        if (isCancelled()) return;
        console.warn(
          `[Quiz] Intento ${attempt} sin respuesta (${err?.message || err}). Reintentando...`
        );
        await sleep(2000);
      }
    }
  }, [quizStatus, setQuizStatus, setQuizQuestion, setSelectedPart, resetCamera, setQuizTarget]);

  // Inicia una ronda al entrar en modo QUIZ y limpia al salir.
  useEffect(() => {
    if (mode === AppMode.QUIZ) {
      startNewQuizRound();
    } else {
      quizRoundId.current += 1;
      setQuizTarget(null);
      setQuizQuestion(null);
      setQuizStatus('IDLE');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return { quizLoadState, setQuizLoadState, startNewQuizRound };
}
