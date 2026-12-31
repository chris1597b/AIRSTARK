-- AIRSTARK · Cierra funciones que quedaron abiertas en la API pública
--
-- Supabase concede EXECUTE a anon y authenticated en cada función nueva de
-- `public`. Las migraciones 0004 y 0005 solo hicieron REVOKE ... FROM PUBLIC,
-- que no retira esos permisos.

-- Uso interno: la llaman student_get_session, student_connect, student_answer y
-- student_disconnect, que se ejecutan como su propietario y no se ven afectadas.
-- Abierta, permitía borrar los conteos de intentos o llenar student_rate_hits.
revoke all on function public.student_check_rate(text, text, int, int)
  from public, anon, authenticated;

-- Solo para usuarios con sesión. Ya rechazaba a los anónimos por dentro.
revoke all on function public.create_session_atomic(text, text, timestamptz, int, text, jsonb, uuid, uuid, text)
  from public, anon;
