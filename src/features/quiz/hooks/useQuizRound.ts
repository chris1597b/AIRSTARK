import { useState, useEffect, useCallback } from 'react';
import { useAppStore } from '../../../store/useAppStore.ts';
import { ANATOMY_DATA, AppMode, AsyncState } from '../../../shared/types/index.ts';
import { getQuizQuestion } from '../../../shared/lib/geminiService.ts';
import { getFriendlyErrorMessage } from '../../../shared/utils/errorUtils.ts';

/**
 * Encapsula el estado y la lógica de una ronda de quiz.
 * No cambia comportamiento: solo mueve la lógica fuera de App.tsx.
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

  const startNewQuizRound = useCallback(async () => {
    if (quizStatus === 'LOADING') return;

    setQuizStatus('LOADING');
    setQuizLoadState({ status: 'loading' });
    setQuizQuestion(null);
    setSelectedPart(null);

    resetCamera();

    const randomIndex = Math.floor(Math.random() * ANATOMY_DATA.length);
    const target = ANATOMY_DATA[randomIndex];
    setQuizTarget(target);

    try {
      const question = await getQuizQuestion(target.label);
      setQuizQuestion(question);
      setQuizStatus('WAITING_FOR_USER');
      setQuizLoadState({ status: 'success', data: undefined });
    } catch (err: any) {
      setQuizLoadState({ status: 'error', message: getFriendlyErrorMessage(err) });
      setQuizStatus('IDLE');
    }
  }, [quizStatus, setQuizStatus, setQuizQuestion, setSelectedPart, resetCamera, setQuizTarget]);

  // Inicia una ronda al entrar en modo QUIZ y limpia al salir.
  useEffect(() => {
    if (mode === AppMode.QUIZ) {
      startNewQuizRound();
    } else {
      setQuizTarget(null);
      setQuizQuestion(null);
      setQuizStatus('IDLE');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return { quizLoadState, startNewQuizRound };
}
