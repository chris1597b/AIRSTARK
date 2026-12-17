import { useCallback } from 'react';
import { AppMode, AnatomicalPart } from '../../../shared/types/index.ts';
import { ANATOMY_DATA } from '../../../shared/types/index.ts';

/**
 * Encapsula el manejo de comandos de voz.
 * No cambia comportamiento: solo mueve la lógica fuera de App.tsx.
 */
export function useVoiceCommands(deps: {
  setMode: (m: AppMode) => void;
  handleHotspotClick: (part: AnatomicalPart) => void;
  handleCloseInfo: () => void;
}) {
  const { setMode, handleHotspotClick, handleCloseInfo } = deps;

  const handleVoiceCommand = useCallback((command: string) => {
    const normalizedCmd = command.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    console.log('Voice Command Received:', normalizedCmd);

    if (normalizedCmd.includes('cerrar') || normalizedCmd.includes('ocultar')) {
      handleCloseInfo();
      return;
    }
    if (normalizedCmd.includes('explorar') || normalizedCmd.includes('modo explorar')) {
      setMode(AppMode.EXPLORE);
      return;
    }
    if (normalizedCmd.includes('quiz') || normalizedCmd.includes('examen') || normalizedCmd.includes('prueba')) {
      setMode(AppMode.QUIZ);
      return;
    }
    if (normalizedCmd.includes('navegacion') || normalizedCmd.includes('modo navegacion')) {
      setMode(AppMode.NAVIGATION);
      return;
    }

    let bestMatch: AnatomicalPart | null = null;
    let maxMatchLength = 0;

    ANATOMY_DATA.forEach((part) => {
      part.keywords.forEach((keyword) => {
        const normalizedKey = keyword.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        if (normalizedCmd.includes(normalizedKey)) {
          if (normalizedKey.length > maxMatchLength) {
            maxMatchLength = normalizedKey.length;
            bestMatch = part;
          }
        }
      });
    });

    if (bestMatch) {
      console.log('Voice Match Found:', bestMatch.label);
      handleHotspotClick(bestMatch);
    }
  }, [setMode, handleHotspotClick, handleCloseInfo]);

  return handleVoiceCommand;
}
