import { useEffect, useState } from 'react';
import { useAppStore } from '../../../store/useAppStore.ts';
import { fetchProfile, type StudentProfile } from '../services/profileService.ts';

/** Carga el perfil del usuario con sesión y lo deja en el store. */
export function useStudentProfile(userId: string | null) {
  const stored = useAppStore((s) => s.studentProfile);
  const setProfile = useAppStore((s) => s.setStudentProfile);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setError(null);
    fetchProfile(userId)
      .then((p) => { if (active) setProfile(p); })
      .catch((e: Error) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [userId, attempt, setProfile]);

  // Nunca se muestra el perfil de un usuario anterior.
  const profile: StudentProfile | null = stored && stored.user_id === userId ? stored : null;
  return { profile, setProfile, error, retry: () => setAttempt((n) => n + 1) };
}
