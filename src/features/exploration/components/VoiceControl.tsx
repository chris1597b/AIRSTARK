import React, { useEffect, useState, useRef } from 'react';
import { useAppStore } from '../../../store/useAppStore.ts';

interface VoiceControlProps {
  isActive: boolean;
  onCommand: (text: string) => void;
}

export const VoiceControl: React.FC<VoiceControlProps> = ({ isActive, onCommand }) => {
  const speechSupported = useAppStore((s) => s.speechRecognition);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const onCommandRef = useRef(onCommand);
  const isActiveRef = useRef(isActive);
  // Marca errores fatales (permiso denegado/servicio no disponible) para no reintentar en bucle
  const fatalErrorRef = useRef(false);

  // Keep refs updated to avoid stale closures
  onCommandRef.current = onCommand;
  isActiveRef.current = isActive;

  useEffect(() => {
    if (!speechSupported) return;

    // Browser compatibility check (Chrome, Edge, Brave, Opera; Firefox no lo soporta)
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError("Tu navegador no soporta reconocimiento de voz.");
      console.error("Speech Recognition not supported in this browser.");
      return;
    }

    const rec = new SpeechRecognition();
    rec.continuous = true; // Keep listening
    rec.lang = 'es-ES';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event: any) => {
      const last = event.results.length - 1;
      const text = event.results[last][0].transcript.toLowerCase().trim();
      if (text) {
        console.log("Speech recognized:", text);
        onCommandRef.current(text);
      }
    };

    rec.onerror = (event: any) => {
      console.warn("Speech Recognition Error:", event.error);
      switch (event.error) {
        case 'not-allowed':
        case 'service-not-allowed':
          fatalErrorRef.current = true;
          setError("Permiso de micrófono denegado o servicio de voz bloqueado por el navegador.");
          break;
        case 'audio-capture':
          fatalErrorRef.current = true;
          setError("No se encontró ningún micrófono disponible.");
          break;
        case 'network':
          setError("El reconocimiento de voz requiere conexión a internet.");
          break;
        case 'no-speech':
        case 'aborted':
          // Normal en modo continuo, no mostrar error
          break;
        default:
          break;
      }
    };

    // Chrome corta la escucha tras silencios: reiniciar si sigue activo.
    rec.onend = () => {
      if (isActiveRef.current && !fatalErrorRef.current) {
        try {
          rec.start();
        } catch {
          /* ya iniciado o bloqueado */
        }
      }
    };

    recognitionRef.current = rec;

    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (e) { /* ignorar */ }
      }
    };
  }, []);

  // Toggle logic
  useEffect(() => {
    const rec = recognitionRef.current;
    if (!rec) return;

    if (isActive) {
      fatalErrorRef.current = false;
      setError(null);
      try {
        rec.start();
        console.log("Microphone started");
      } catch (e) {
        // Usually means it's already started, which is fine
        console.log("Mic start request ignored (already active or busy)");
      }
    } else {
      try {
        rec.stop();
        console.log("Microphone stopped");
      } catch (e) {
        // Ignore
      }
    }
  }, [isActive]);

  if (!speechSupported || !isActive) return null;

  return (
    <div className="absolute top-20 left-1/2 transform -translate-x-1/2 z-50 pointer-events-none">
      {error ? (
        <div className="bg-red-900/90 text-red-200 px-4 py-2 rounded-lg shadow-lg backdrop-blur text-sm border border-red-500">
          ⚠️ {error}
        </div>
      ) : (
        <div className="bg-red-600/90 text-white px-6 py-2 rounded-full shadow-lg backdrop-blur-sm animate-pulse flex items-center gap-2">
          <span className="text-xl">🎙️</span>
          <span className="font-bold tracking-wide text-sm">ESCUCHANDO...</span>
        </div>
      )}
    </div>
  );
};
