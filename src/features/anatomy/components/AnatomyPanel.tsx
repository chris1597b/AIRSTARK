import React, { useState } from 'react';
import { BodyParts3dPartMetadata } from '../data/bodyParts3d.ts';
import { BODY_PARTS_3D_SOURCE } from '../data/bodyParts3dMetadata.ts';

interface AnatomyPanelProps {
  selectedPart: BodyParts3dPartMetadata | null;
  onClose: () => void;
  source: typeof BODY_PARTS_3D_SOURCE;
  isVisible: boolean;
  onToggleVisibility: (conceptId: string) => void;
}

export const AnatomyPanel: React.FC<AnatomyPanelProps> = ({
  selectedPart,
  onClose,
  source,
  isVisible,
  onToggleVisibility,
}) => {
  const [isMinimized, setIsMinimized] = useState(false);

  if (!selectedPart) return null;

  return (
    <div
      className="
        absolute top-24 right-4 z-40
        w-80
        max-h-[calc(100vh-7.5rem)]
        overflow-y-auto
        bg-gray-900/95 backdrop-blur-xl
        border border-gray-700
        rounded-2xl
        shadow-2xl
        flex flex-col
      "
    >
      <div
        className="p-4 border-b border-gray-700 sticky top-0 bg-gray-900/95 z-10 cursor-pointer"
        onClick={() => setIsMinimized(!isMinimized)}
      >
        <div className="flex justify-between items-start">
          <div className="flex-1">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-teal-400">
              FICHA ANATÓMICA
            </span>
            <h2 className="text-2xl font-bold text-white mt-1 truncate pr-2">
              {selectedPart.nameEs}
            </h2>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIsMinimized(!isMinimized);
              }}
              className="text-gray-400 hover:text-white p-2 rounded-full hover:bg-white/10"
              title={isMinimized ? 'Mostrar ficha' : 'Minimizar ficha'}
            >
              {isMinimized ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M20 8V4m0 0h-4M4 16v4m0 0h4M20 16v4m0 0h-4" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              )}
            </button>

            <button
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="text-gray-500 hover:text-white p-2 hover:bg-white/10 rounded-full"
              title="Cerrar ficha"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {!isMinimized && (
        <div className="p-5 space-y-4 animate-fade-in">
          <div className="text-gray-300 text-sm leading-relaxed">
            {selectedPart.description}
          </div>

          <button
            onClick={() => onToggleVisibility(selectedPart.conceptId)}
            className={`w-full px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
              isVisible
                ? 'bg-teal-600/20 text-teal-300 border-teal-600/40 hover:bg-teal-600/30'
                : 'bg-gray-800 text-gray-300 border-gray-700 hover:bg-gray-700'
            }`}
          >
            {isVisible
              ? `Ocultar en el modelo (${selectedPart.conceptId})`
              : `Mostrar en el modelo (${selectedPart.conceptId})`}
          </button>

          <div className="p-3 bg-gray-800/50 rounded-lg border border-gray-700">
            <span className="text-teal-400 font-bold text-xs uppercase block mb-1">
              Sistema
            </span>
            <span className="text-sm text-gray-200">{selectedPart.system}</span>
          </div>

          <div className="p-3 bg-gray-800/50 rounded-lg border border-gray-700">
            <span className="text-teal-400 font-bold text-xs uppercase block mb-1">
              IDs de parte
            </span>
            <span className="text-sm text-gray-200 font-mono">
              {selectedPart.conceptId} · {selectedPart.elementCount}{' '}
              {selectedPart.elementCount === 1 ? 'elemento FJ' : 'elementos FJ'}
            </span>
            <span className="block mt-1 text-gray-500 text-xs font-mono">
              Referencia PART-OF: {selectedPart.representativeElementId}
            </span>
          </div>

          <div className="p-3 bg-gray-800/50 rounded-lg border border-gray-700">
            <span className="text-teal-400 font-bold text-xs uppercase block mb-1">
              Nombre en inglés (fuente)
            </span>
            <span className="text-sm text-gray-200">{selectedPart.nameEn}</span>
          </div>

          <div className="p-3 bg-gray-800/50 rounded-lg border border-gray-700">
            <span className="text-teal-400 font-bold text-xs uppercase block mb-1">
              Fuente
            </span>
            <span className="text-sm text-gray-200">{source.name}</span>
            <span className="block mt-1 text-gray-400 text-xs">
              Atribución: {source.anatomyAttribution}
            </span>
            <span className="block mt-1 text-gray-500 text-xs">
              Licencia:{' '}
              <a
                href={source.licenseUrl}
                target="_blank"
                rel="noreferrer"
                className="text-teal-400 underline"
              >
                {source.licenseName}
              </a>
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
