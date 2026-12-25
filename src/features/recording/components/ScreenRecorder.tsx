import React, { useState, useRef } from 'react';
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

export const ScreenRecorder: React.FC = () => {
    const mediaRecorderSupported = useAppStore((s) => s.mediaRecorder);
    const cameraSupported = useAppStore((s) => s.camera);
    const [isRecording, setIsRecording] = useState(false);
    const [recordingTime, setRecordingTime] = useState(0);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const timerRef = useRef<number | null>(null);
    const streamsRef = useRef<MediaStream[]>([]);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    // --- Grabación de Pantalla ---
    const startRecording = async () => {
        if (!mediaRecorderSupported || typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
            alert("Tu navegador no soporta grabación de pantalla (MediaRecorder / getDisplayMedia). Usa Chrome, Edge, Brave o Firefox actualizados.");
            return;
        }

        let audioContext: AudioContext | null = null;
        try {
            // Firefox puede rechazar audio:true en getDisplayMedia; reintentar solo con video.
            let screenStream: MediaStream;
            try {
                screenStream = await navigator.mediaDevices.getDisplayMedia({
                    video: { frameRate: { ideal: 30 } },
                    audio: true
                });
            } catch (audioErr: any) {
                if (audioErr?.name === 'NotAllowedError' || audioErr?.name === 'PermissionDeniedError') throw audioErr;
                screenStream = await navigator.mediaDevices.getDisplayMedia({
                    video: { frameRate: { ideal: 30 } },
                    audio: false
                });
            }

            let micStream: MediaStream | null = null;
            if (cameraSupported && navigator.mediaDevices?.getUserMedia) {
                try {
                    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                } catch (e) {
                    console.warn("Microphone access denied or not available", e);
                }
            }

            const tracks = [...screenStream.getVideoTracks()];
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;

            if (AudioCtx && (screenStream.getAudioTracks().length > 0 || (micStream && micStream.getAudioTracks().length > 0))) {
                audioContext = new AudioCtx();
                if (audioContext.state === 'suspended') {
                    try { await audioContext.resume(); } catch { /* ignorar */ }
                }
                const destination = audioContext.createMediaStreamDestination();

                if (screenStream.getAudioTracks().length > 0) {
                    const source1 = audioContext.createMediaStreamSource(screenStream);
                    source1.connect(destination);
                }
                if (micStream && micStream.getAudioTracks().length > 0) {
                    const source2 = audioContext.createMediaStreamSource(micStream);
                    source2.connect(destination);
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
            streamsRef.current = [screenStream];
            if (micStream) streamsRef.current.push(micStream);

            // Elegir el primer formato soportado. Si ninguno lo está, dejar que el navegador use su valor por defecto.
            const possibleTypes = [
                'video/mp4;codecs=h264,aac',
                'video/mp4',
                'video/webm;codecs=vp9,opus',
                'video/webm;codecs=vp8,opus',
                'video/webm'
            ];
            const canCheckTypes = typeof (MediaRecorder as any).isTypeSupported === 'function';
            const mimeType = canCheckTypes
                ? possibleTypes.find(type => MediaRecorder.isTypeSupported(type))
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
                streamsRef.current.forEach(s => s.getTracks().forEach(t => t.stop()));
                streamsRef.current = [];
                if (audioContext && audioContext.state !== 'closed') audioContext.close();
            };

            mediaRecorderRef.current = recorder;
            recorder.start();
            setIsRecording(true);
            setRecordingTime(0);

            timerRef.current = window.setInterval(() => {
                setRecordingTime(prev => prev + 1);
            }, 1000);

            screenStream.getVideoTracks()[0].onended = () => stopRecording();

        } catch (err: any) {
            console.error("Error starting recording:", err);
            streamsRef.current.forEach(s => s.getTracks().forEach(t => t.stop()));
            streamsRef.current = [];
            if (audioContext && audioContext.state !== 'closed') audioContext.close();
            alert(describeRecorderError(err));
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
            if (timerRef.current) clearInterval(timerRef.current);
        }
    };

    return (
        <div className="flex items-center gap-3">
            {/* Indicador de tiempo de grabación */}
            {isRecording && (
                <div className="flex items-center gap-2 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-red-500/50 animate-pulse">
                    <div className="w-2 h-2 rounded-full bg-red-600 shadow-[0_0_8px_rgba(220,38,38,0.8)]"></div>
                    <span className="text-white text-xs font-mono font-bold">{formatTime(recordingTime)}</span>
                </div>
            )}

            {/* Botón Grabar Pantalla (Solo si MediaRecorder es soportado) */}
            {mediaRecorderSupported && (
                <button
                    onClick={isRecording ? stopRecording : startRecording}
                    className={`
                        flex items-center justify-center gap-2 px-4 py-2 rounded-full transition-all duration-300 font-bold text-sm shadow-lg
                        ${isRecording
                            ? 'bg-red-600 text-white hover:bg-red-700 shadow-[0_0_20px_rgba(220,38,38,0.4)]'
                            : 'bg-white/10 text-white hover:bg-white/20 border border-white/20 hover:border-white/40'}
                    `}
                >
                    <div className={`w-3 h-3 rounded-full ${isRecording ? 'bg-white' : 'bg-red-600'} transition-all`}></div>
                    {isRecording ? 'Detener' : 'Grabar Pantalla'}
                </button>
            )}
        </div>
    );
};
