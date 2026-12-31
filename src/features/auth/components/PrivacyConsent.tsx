import React, { useId, useRef } from 'react';
import { PRIVACY_VERSION } from '../data/studentOptions.ts';
import { LinkButton, PrimaryButton } from './ui.tsx';

/** Correo público para ejercer derechos sobre los datos (VITE_PRIVACY_CONTACT). */
const CONTACT = (import.meta.env.VITE_PRIVACY_CONTACT as string | undefined) ?? '';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h3 className="mb-1 mt-4 text-[15px] font-bold text-white">{title}</h3>
    <p className="m-0">{children}</p>
  </section>
);

/** Enlace que abre la política completa en un diálogo. */
export const PrivacyPolicyLink: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <LinkButton onClick={() => dialog.current?.showModal()}>{children}</LinkButton>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto max-h-[85dvh] w-[min(92vw,40rem)] overflow-y-auto rounded-2xl border border-slate-700 bg-[#0a141e] p-6 text-left text-[14px] leading-relaxed text-slate-300 backdrop:bg-black/70"
      >
        <h2 id={titleId} className="m-0 text-[20px] font-bold text-white">Política de Privacidad de AIRSTARK</h2>
        <p className="m-0 mt-1 text-[13px] text-slate-400">Versión {PRIVACY_VERSION}</p>

        <Section title="Qué datos guardamos">
          Tu nombre, correo, universidad, carrera y ciclo; si entras con Google, también tu foto de perfil. Además, tu
          avance de estudio: órganos vistos, respuestas, repasos y actividad.
        </Section>
        <Section title="Para qué los usamos">
          Para crear y proteger tu cuenta, guardar tu avance y adaptar las explicaciones a tu nivel de estudios.
        </Section>
        <Section title="Quién los procesa">
          Los datos de tu cuenta se almacenan en Supabase, en servidores de Estados Unidos. Lo que escribes al tutor y a
          los casos clínicos se envía a servicios de inteligencia artificial (Google Gemini u OpenRouter) para generar la
          respuesta: no incluyas datos de pacientes reales.
        </Section>
        <Section title="Cámara y micrófono">
          Son opcionales. La imagen de la cámara se procesa en tu dispositivo para reconocer gestos. Si grabas la
          pantalla, el video (con el audio de tu micrófono) se descarga en tu equipo y no se envía a AIRSTARK.
        </Section>
        <Section title="Tus derechos">
          Puedes acceder a tus datos, corregirlos, pedir que se eliminen u oponerte a su uso. Desde tu perfil los
          consultas y corriges{CONTACT ? <>; para lo demás, escribe a {CONTACT}</> : null}. Conservamos tus datos mientras
          tu cuenta exista.
        </Section>

        <div className="mt-6">
          <PrimaryButton type="button" onClick={() => dialog.current?.close()}>Entendido</PrimaryButton>
        </div>
      </dialog>
    </>
  );
};

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Casilla de consentimiento con acceso al texto de la política. */
export const PrivacyConsent: React.FC<Props> = ({ checked, onChange }) => (
  <div className="flex items-start gap-3 text-[14px] leading-relaxed text-slate-200">
    <input
      id="privacy-consent"
      type="checkbox"
      required
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-teal-400"
    />
    <span>
      <label htmlFor="privacy-consent" className="cursor-pointer">
        Acepto la Política de Privacidad y el tratamiento de mis datos personales conforme a la Ley N.° 29733 (Perú).
      </label>{' '}
      <PrivacyPolicyLink>Leer la política</PrivacyPolicyLink>
    </span>
  </div>
);
