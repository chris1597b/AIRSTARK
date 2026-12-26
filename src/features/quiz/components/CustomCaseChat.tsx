import React, { useState } from 'react';
import { createPortal } from 'react-dom';

interface CustomCaseChatProps {
    onClose: () => void;
    /** Se llama al enviar los datos; el panel del visor estructura y aplica el caso. */
    onSubmit: (input: string) => void;
}

export const CustomCaseChat: React.FC<CustomCaseChatProps> = ({ onClose, onSubmit }) => {
    const [input, setInput] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const text = input.trim();
        if (!text) return;
        onSubmit(text);
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label="Personalizar caso clínico"
        >
            <div className="w-full max-w-lg bg-gray-900 border border-red-900/60 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
                {/* Header */}
                <div className="p-4 border-b border-gray-700 bg-gradient-to-r from-red-900/40 to-transparent flex justify-between items-start">
                    <div>
                        <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-red-400">Casos clínicos</span>
                        <h3 className="text-xl font-bold text-white mt-1">Personalizar caso clínico</h3>
                        <p className="text-xs text-gray-400 mt-1">
                            Escribe los datos de tu caso y la IA lo estructurará como un caso clínico real.
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors shrink-0"
                        title="Cerrar"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                {/* Mensaje de bienvenida */}
                <div className="p-4 max-h-[55vh] overflow-y-auto">
                    <div className="bg-gray-800 text-gray-200 border border-gray-700 rounded-xl rounded-tl-sm p-3 text-sm">
                        <div className="text-[10px] font-bold text-red-400 uppercase mb-1">AIRSTARK IA</div>
                        <p className="whitespace-pre-wrap leading-relaxed">
                            Cuéntame los datos de tu caso y lo estructuraré como un caso clínico real estilo MIR/USMLE, con detalle de nivel último ciclo de medicina.
                        </p>
                        <ul className="mt-3 space-y-1 text-xs text-gray-400 list-disc pl-4">
                            <li>Edad, sexo y motivo de consulta.</li>
                            <li>Síntomas y tiempo de evolución.</li>
                            <li>Exploración física, ECG, ecocardiografía o imagen.</li>
                            <li>Antecedentes o factores de riesgo relevantes.</li>
                        </ul>
                        <p className="mt-3 text-xs text-gray-500">
                            Al enviar, este chat se cerrará y el caso aparecerá en el panel del visor vinculado a la estructura del corazón.
                        </p>
                    </div>
                </div>

                {/* Input */}
                <form onSubmit={handleSubmit} className="p-3 border-t border-gray-700 bg-gray-800/60 flex gap-2">
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Ej: Varón de 62 años con disnea y soplo sistólico..."
                        autoFocus
                        className="flex-1 bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-500 transition-colors"
                    />
                    <button
                        type="submit"
                        disabled={!input.trim()}
                        className="bg-red-600 hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed text-white p-2 px-3 rounded-lg transition-colors flex items-center justify-center"
                        title="Enviar"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
                    </button>
                </form>
            </div>
        </div>,
        document.body
    );
};
