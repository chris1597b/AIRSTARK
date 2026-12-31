import React, { useState } from 'react';
import { PASSWORD_MIN } from '../data/studentOptions.ts';
import { updatePassword } from '../services/supabaseAuth.ts';
import { Notice, PasswordField, PrimaryButton } from './ui.tsx';

/** Paso final de "¿Olvidaste tu contraseña?", ya con la sesión del enlace abierta. */
export const NewPasswordForm: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await updatePassword(password);
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <PasswordField
        label="Nueva contraseña"
        hint={`Mínimo ${PASSWORD_MIN} caracteres.`}
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        value={password}
        onChange={setPassword}
      />
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton type="submit" busy={busy}>Guardar contraseña</PrimaryButton>
    </form>
  );
};
