import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../../store/useAppStore.ts';

function describeRecorderError(err: any): string {
  const name = err?.name || '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Permiso denegado. Elige una pestaña/pantalla y acepta la captura de pantalla.';
    case 'NotFoundError':
      return 'No se encontró ninguna pantalla para compartir.';
    case 'NotReadableError':
      return 'La pantalla está siendo capturada por otra aplicación.';
    case 'NotSupportedError':
      return 'Este navegador no soporta la grabación de pantalla solicitada.';
    case 'SecurityError':
      return 'El navegador bloqueó la captura por política de seguridad.';
    default:
      return 'No se pudo iniciar la grabación. Asegúrate de dar los permisos necesarios.';
  }
}

export function formatRecordingTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Hook de grabación de pantalla para el módulo de Anatomía.
 * Reutiliza la misma lógica de MediaRecorder / getDisplayMedia del módulo
 * principal (ScreenRecorder.tsx) sin acoplarse a su UI.
 */
export function useAnatomyRecorder() {
  const mediaRecorderSupported = useAppStore((s) => s.mediaRecorder);
  const cameraSupported = useAppStore((s) => s.camera);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);

  const cleanupStreams = () => {
    streamsRef.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streamsRef.current = [];
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
    }
    audioContextRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignorar errores al desmontar
        }
      }
      cleanupStreams();
    };
  }, []);

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startRecording = async () => {
    if (
      !mediaRecorderSupported ||
      typeof MediaRecorder === 'undefined' ||
      !navigator.mediaDevices?.getDisplayMedia
    ) {
      alert(
        'Tu navegador no soporta grabación de pantalla (MediaRecorder / getDisplayMedia). Usa Chrome, Edge, Brave o Firefox actualizados.'
      );
      return;
    }

    try {
      let screenStream: MediaStream;
      try {
        screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30 } },
          audio: true,
        });
      } catch (audioErr: any) {
        if (audioErr?.name === 'NotAllowedError' || audioErr?.name === 'PermissionDeniedError') {
          throw audioErr;
        }
        screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30 } },
          audio: false,
        });
      }

      let micStream: MediaStream | null = null;
      if (cameraSupported && navigator.mediaDevices?.getUserMedia) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
          // continuar sin micrófono si el usuario no lo concede
        }
      }

      const tracks = [...screenStream.getVideoTracks()];
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;

      if (
        AudioCtx &&
        (screenStream.getAudioTracks().length > 0 || (micStream && micStream.getAudioTracks().length > 0))
      ) {
        const audioContext: AudioContext = new AudioCtx();
        audioContextRef.current = audioContext;
        if (audioContext.state === 'suspended') {
          try {
            await audioContext.resume();
          } catch {
            // ignorar
          }
        }
        const destination = audioContext.createMediaStreamDestination();

        if (screenStream.getAudioTracks().length > 0) {
          audioContext.createMediaStreamSource(screenStream).connect(destination);
        }
        if (micStream && micStream.getAudioTracks().length > 0) {
          audioContext.createMediaStreamSource(micStream).connect(destination);
        }

        const combinedAudioTrack = destination.stream.getAudioTracks()[0];
        if (combinedAudioTrack) {
          tracks.push(combinedAudioTrack);
        } else if (screenStream.getAudioTracks().length > 0) {
          tracks.push(screenStream.getAudioTracks()[0]);
        }
      } else if (screenStream.getAudioTracks().length > 0) {
        tracks.push(screenStream.getAudioTracks()[0]);
      }

      const combinedStream = new MediaStream(tracks);
      streamsRef.current = micStream ? [screenStream, micStream] : [screenStream];

      const possibleTypes = [
        'video/mp4;codecs=h264,aac',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const canCheckTypes = typeof (MediaRecorder as any).isTypeSupported === 'function';
      const mimeType = canCheckTypes
        ? possibleTypes.find((type) => MediaRecorder.isTypeSupported(type))
        : undefined;

      const options: MediaRecorderOptions = mimeType ? { mimeType } : {};
      const recorder = new MediaRecorder(combinedStream, options);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        const actualType = recorder.mimeType || mimeType || 'video/webm';
        const extension = actualType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: actualType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `AIRSTARK_Grabacion_${Date.now()}.${extension}`;
        a.click();
        URL.revokeObjectURL(url);
        cleanupStreams();
        setIsRecording(false);
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      timerRef.current = window.setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);

      screenStream.getVideoTracks()[0].onended = () => stopRecording();
    } catch (err: any) {
      console.error('Error starting recording:', err);
      cleanupStreams();
      alert(describeRecorderError(err));
    }
  };

  return {
    mediaRecorderSupported,
    isRecording,
    recordingTime,
    startRecording,
    stopRecording,
  };
}
