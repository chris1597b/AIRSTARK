import React from 'react';

interface ModelLoadingOverlayProps {
  loadingProgress: number;
}

export const ModelLoadingOverlay: React.FC<ModelLoadingOverlayProps> = ({ loadingProgress }) => {
  return (
    <div className="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-gray-900 overflow-hidden">
      <div className="absolute inset-0 opacity-20">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-red-600 rounded-full blur-[120px] animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-teal-600 rounded-full blur-[120px] animate-pulse delay-700"></div>
      </div>

      <div className="relative z-10 flex flex-col items-center max-w-sm w-full px-6 text-center">
        <div className="relative mb-12">
          <div className="w-48 h-48 flex items-center justify-center shadow-[0_0_80px_rgba(255,255,255,0.25)] rounded-full overflow-hidden">
            <img src="/logo_airstark.jpg" alt="AIRSTARK Logo" className="w-full h-full object-cover" />
          </div>
          <div className="absolute inset-0 w-48 h-48 border-4 border-white rounded-full animate-ping opacity-20"></div>
        </div>

        <p className="text-gray-400 text-sm font-medium uppercase tracking-widest mb-8">Sincronizando Sistema Anatómico</p>

        <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden border border-white/5 shadow-inner mb-4 relative">
          <div
            className="h-full bg-gradient-to-r from-teal-500 via-red-500 to-blue-500 bg-[length:200%_auto] animate-[gradient_3s_linear_infinite] transition-all duration-300 ease-out shadow-[0_0_15px_rgba(20,184,166,0.5)]"
            style={{ width: `${loadingProgress}%` }}
          ></div>
        </div>

        <div className="flex justify-between w-full text-[10px] font-bold text-gray-500">
          <span className="uppercase tracking-tighter">{loadingProgress < 100 ? 'Cargando Estructuras...' : 'Iniciando Interfaz...'}</span>
          <span>{loadingProgress}%</span>
        </div>
      </div>

      <style>{`
        @keyframes gradient {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
      `}</style>
    </div>
  );
};
