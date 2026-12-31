import React, { useEffect, useRef } from 'react';
import type { StudentProfile } from '../services/profileService.ts';
import { ProfileForm } from './ProfileForm.tsx';
import { LinkButton } from './ui.tsx';

interface Props {
  profile: StudentProfile;
  onSaved: (profile: StudentProfile) => void;
  onClose: () => void;
  onLogout: () => void;
}

/** Perfil del estudiante dentro de la app: consultar, corregir o cerrar sesión. */
export const ProfileDialog: React.FC<Props> = ({ profile, onSaved, onClose, onLogout }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="profile-title"
      className="m-auto max-h-[92dvh] w-[min(94vw,36rem)] overflow-y-auto rounded-3xl border border-white/10 bg-[#0b131c] p-6 font-sans text-white backdrop:bg-black/70"
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="profile-title" className="m-0 text-[24px] font-bold">Tu perfil</h2>
          <p className="m-0 truncate text-[14px] text-slate-400">{profile.email}</p>
        </div>
        <LinkButton onClick={onClose}>Cerrar</LinkButton>
      </div>
      <ProfileForm
        profile={profile}
        submitLabel="Guardar cambios"
        onSaved={(saved) => { onSaved(saved); onClose(); }}
      />
      <div className="mt-5 border-t border-slate-700/60 pt-4 text-center text-[14px]">
        <LinkButton onClick={onLogout}>Cerrar sesión</LinkButton>
      </div>
    </dialog>
  );
};
