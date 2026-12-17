import React from 'react';

interface WebcamFeedProps {
  showWebcam: boolean;
  cameraSupported: boolean;
  cameraError: string | null;
  gestureState: { mode: string; active: boolean };
  videoRef: React.RefObject<HTMLVideoElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
}

export const WebcamFeed: React.FC<WebcamFeedProps> = ({
  showWebcam,
  cameraSupported,
  cameraError,
  gestureState,
  videoRef,
  canvasRef,
}) => {
  if (!cameraSupported) return null;

  return (
    <div className={`absolute bottom-6 right-6 transition-all duration-500 ease-in-out z-30 ${showWebcam ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'}`}>
      <div className={`relative rounded-lg overflow-hidden border-2 shadow-2xl w-64 h-48 bg-black transition-colors duration-300 ${gestureState.mode === 'ROTATING' ? 'border-teal-400' :
        gestureState.mode === 'LOCKED' ? 'border-red-500' :
          gestureState.mode === 'VOICE' ? 'border-pink-500' :
            gestureState.mode === 'ZOOMING' ? 'border-blue-400' : 'border-gray-600'
        }`}>
        <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover transform -scale-x-100" autoPlay muted playsInline></video>
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full transform -scale-x-100"></canvas>

        <div className="absolute bottom-0 w-full bg-black/60 backdrop-blur-sm p-2 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-white">
            {gestureState.mode === 'IDLE' ? 'Esperando Mano...' :
              gestureState.mode === 'ROTATING' ? 'Rotando' :
                gestureState.mode === 'ZOOMING' ? 'Zoom' :
                  gestureState.mode === 'LOCKED' ? 'Pausado' :
                    gestureState.mode === 'VOICE' ? 'Voz' : gestureState.mode}
          </p>
        </div>
      </div>

      {showWebcam && (
        <div className="mt-2 bg-black/50 backdrop-blur rounded p-2 text-xs text-gray-300 grid grid-cols-2 gap-2">
          <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-teal-400"></span> Mano (Rotar)</div>
          <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500"></span> Puño (Parar)</div>
          <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400"></span> Índice (Zoom)</div>
          <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-pink-500"></span> Shaka (Voz)</div>
        </div>
      )}
    </div>
  );
};
