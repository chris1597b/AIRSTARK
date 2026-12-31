import React, { useState } from 'react';
import { PRIVACY_VERSION } from '../data/studentOptions.ts';
import { saveProfile, toDetails, type StudentProfile } from '../services/profileService.ts';
import { AcademicFields, NameField } from './StudentFields.tsx';
import { PrivacyConsent } from './PrivacyConsent.tsx';
import { Notice, PrimaryButton } from './ui.tsx';

interface Props {
  profile: StudentProfile;
  submitLabel: string;
  onSaved: (profile: StudentProfile) => void;
}

/** Completa los datos que faltan tras entrar con Google y edita el perfil después. */
export const ProfileForm: React.FC<Props> = ({ profile, submitLabel, onSaved }) => {
  const [details, setDetails] = useState(() => toDetails(profile));
  const alreadyAccepted = profile.privacy_version === PRIVACY_VERSION;
  const [accepted, setAccepted] = useState(alreadyAccepted);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onSaved(await saveProfile(profile.user_id, details));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <NameField value={details} onChange={setDetails} />
      <AcademicFields value={details} onChange={setDetails} />
      {!alreadyAccepted && <PrivacyConsent checked={accepted} onChange={setAccepted} />}
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton type="submit" busy={busy}>{submitLabel}</PrimaryButton>
    </form>
  );
};
