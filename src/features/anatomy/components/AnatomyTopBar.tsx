import React from 'react';
import { BODY_PARTS_3D_SOURCE } from '../data/bodyParts3dMetadata.ts';

interface AnatomyTopBarProps {
  search: string;
  setSearch: (value: string) => void;
  onClose: () => void;
  source: typeof BODY_PARTS_3D_SOURCE;
}

export const AnatomyTopBar: React.FC<AnatomyTopBarProps> = ({
  search,
  setSearch,
  onClose,
  source,
}) => {
  return (
    <div className="absolute top-0 left-0 w-full p-4 z-30 flex justify-end items-center pointer-events-none">
      <div className="pointer-events-auto flex items-center gap-4">
        <div className="bg-gray-800 rounded-full p-1 flex shadow-lg border border-gray-700">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar parte o ID..."
            className="bg-gray-900 text-gray-200 text-sm px-3 py-1.5 rounded-full border border-gray-600 focus:outline-none focus:border-teal-500 w-48"
          />
        </div>

        <button
          onClick={onClose}
          className="px-4 py-1.5 rounded-full text-sm font-semibold transition-all bg-gray-700 text-gray-300 hover:text-white"
        >
          Volver a Explorar
        </button>
      </div>

      <div className="absolute top-12 right-4 text-[10px] text-gray-500 bg-gray-900/90 px-3 py-1 rounded border border-gray-700">
        <span className="font-semibold text-gray-400">Fuente:</span>{' '}
        {source.name}
      </div>
    </div>
  );
};
