import React from 'react';
import { AppMode, AnatomicalPart } from '../../../shared/types/index.ts';
import { ANATOMY_DATA } from '../../../shared/types/index.ts';
import { AuthenticatedUser } from '../../../features/quiz/types/evaluation.ts';
import { ScreenRecorder } from '../../../features/recording/components/ScreenRecorder.tsx';

interface TopBarProps {
  mode: AppMode;
  setMode: (m: AppMode) => void;
  isTransparent: boolean;
  handleToggleTransparency: () => void;
  currentUser: AuthenticatedUser | null;
  handleLogout: () => void;
  speechSupported: boolean;
  isVoiceActive: boolean;
  toggleVoice: () => void;
  cameraSupported: boolean;
  showWebcam: boolean;
  toggleWebcam: () => void;
  cameraError: string | null;
  isVoiceManual: boolean;
  setIsVoiceManual: (v: boolean) => void;
  selectedPart: AnatomicalPart | null;
  handleHotspotClick: (part: AnatomicalPart) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  mode,
  setMode,
  isTransparent,
  handleToggleTransparency,
  currentUser,
  handleLogout,
  speechSupported,
  isVoiceActive,
  toggleVoice,
  cameraSupported,
  showWebcam,
  toggleWebcam,
  cameraError,
  isVoiceManual,
  setIsVoiceManual,
  selectedPart,
  handleHotspotClick,
}) => {
  return (
    <div
      className={`absolute pointer-events-none z-[60] transition-all duration-500 ease-in-out flex ${mode === AppMode.DRAW
        ? 'top-3 right-32 flex-row items-start'
        : 'top-0 left-0 w-full p-4 justify-end items-center'
        }`}
    >
      <div className={`pointer-events-auto flex items-center gap-4 ${mode === AppMode.DRAW ? 'flex-row' : ''}`}>
        <ScreenRecorder />

        <div className={`bg-gray-800 rounded-full p-1 flex shadow-lg border border-gray-700 transition-opacity ${mode === AppMode.DRAW ? 'hidden' : 'opacity-100'}`}>
          <button
            onClick={() => setMode(AppMode.EXPLORE)}
            className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all ${mode === AppMode.EXPLORE ? 'bg-teal-600 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
          >
            Explorar
          </button>
          <button
            onClick={() => setMode(AppMode.ANATOMY)}
            className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all ${mode === AppMode.ANATOMY ? 'bg-emerald-600 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
          >
            Anatomía
          </button>
          <button
            onClick={() => setMode(AppMode.NAVIGATION)}
            className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all ${mode === AppMode.NAVIGATION ? 'bg-blue-500 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
          >
            Navegación
          </button>
          <button
            onClick={() => setMode(AppMode.QUIZ)}
            className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all ${mode === AppMode.QUIZ ? 'bg-red-600 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
          >
            Casos
          </button>
          <button
            onClick={() => setMode(AppMode.EVALUATION)}
            className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all ${mode === AppMode.EVALUATION ? 'bg-indigo-600 text-white shadow-md' : 'text-gray-400 hover:text-white'}`}
          >
            Evaluación
          </button>
        </div>

        {mode === AppMode.NAVIGATION && (
          <button
            onClick={handleToggleTransparency}
            className={`px-4 py-2 rounded-full border border-blue-500/50 transition-all font-semibold text-sm shadow-lg backdrop-blur-md
                ${isTransparent ? 'bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.5)]' : 'bg-black/40 text-blue-400 hover:bg-blue-900/30'}
              `}
          >
            {isTransparent ? 'Cara Interna' : 'Cara Externa'}
          </button>
        )}

        {mode !== AppMode.DRAW && (
          <div className="flex items-center gap-2">
            {currentUser ? (
              <>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
                  <img
                    src={currentUser.picture}
                    alt={currentUser.name}
                    className="w-6 h-6 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <span className="text-xs font-medium text-gray-300 max-w-[100px] truncate">{currentUser.given_name}</span>
                </div>
                <button
                  onClick={handleLogout}
                  className="w-7 h-7 rounded-full flex items-center justify-center bg-gray-800/80 border border-gray-700 text-gray-400 hover:text-red-400 hover:border-red-500/50 transition-all text-xs"
                  title="Cerrar sesión"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                </button>
              </>
            ) : (
              <span className="text-[10px] font-semibold uppercase tracking-widest text-gray-500 px-2 py-1 rounded-full bg-white/5 border border-white/10">Invitado</span>
            )}
          </div>
        )}

        <div className={`relative transition-opacity ${mode === AppMode.DRAW ? 'hidden' : 'opacity-100'}`}>
          {speechSupported ? (
            <button
              onClick={toggleVoice}
              className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all shadow-lg ${isVoiceActive ? 'bg-red-600 border-red-400 text-white animate-pulse' : 'bg-gray-800 border-gray-600 text-gray-400 hover:text-white'}`}
              title="Activar Voz"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
            </button>
          ) : (
            <div
              className="px-3 py-1.5 rounded-full bg-gray-800/80 border border-gray-700 text-gray-400 text-xs font-medium flex items-center gap-1.5 cursor-not-allowed select-none"
              title="El reconocimiento de voz requiere Chrome, Edge o Brave (Firefox no lo soporta)"
            >
              <svg className="w-3.5 h-3.5 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
              <span>Voz (Chrome/Edge/Brave)</span>
            </div>
          )}

          {speechSupported && isVoiceActive && (
            <div className="absolute top-12 right-0 w-64 max-h-[50vh] bg-gray-900/90 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300 z-[100]">
              <div className="p-4 border-b border-white/5 bg-white/5">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                  Comandos de Voz / Lista
                </h3>
              </div>
              <div className="overflow-y-auto max-h-[calc(50vh-4rem)] p-2 custom-scrollbar">
                {ANATOMY_DATA.map((part) => (
                  <button
                    key={part.id}
                    onClick={() => {
                      handleHotspotClick(part);
                      if (isVoiceManual) setIsVoiceManual(false);
                    }}
                    className={`w-full text-left px-4 py-3 rounded-xl transition-all flex items-center gap-3 group
                        ${selectedPart?.id === part.id
                        ? 'bg-red-600/20 text-red-400 border border-red-500/30'
                        : 'text-gray-300 hover:bg-white/5 border border-transparent'}`}
                  >
                    <div className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${selectedPart?.id === part.id ? 'bg-red-500 scale-125' : 'bg-gray-600 group-hover:bg-red-400'}`}></div>
                    <span className="text-sm font-medium">{part.label}</span>
                  </button>
                ))}
              </div>
              <div className="p-3 bg-black/40 text-[10px] text-gray-500 text-center italic border-t border-white/5">
                Menciona el nombre o selecciona de la lista
              </div>
            </div>
          )}
        </div>

        {cameraSupported && (
          <div className="relative group">
            <button
              onClick={toggleWebcam}
              className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all shadow-lg 
                  ${cameraError && showWebcam ? 'bg-red-900 border-red-500 text-red-300' :
                  showWebcam ? 'bg-blue-600 border-blue-400 text-white' : 'bg-gray-800 border-gray-600 text-gray-400 hover:text-white'}`}
              title={cameraError ? 'Error de cámara' : 'Gestos de Mano'}
            >
              ✋
            </button>
            {cameraError && showWebcam && (
              <div className="absolute top-12 right-0 bg-red-900 text-red-200 text-xs px-3 py-1 rounded shadow-lg whitespace-nowrap">
                {cameraError}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
