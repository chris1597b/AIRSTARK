import { supabase } from '../../services/supabaseClient.ts';

/**
 * Único punto de acceso a `/api/chat`: adjunta el token de la sesión y traduce
 * los fallos a mensajes que se pueden mostrar tal cual.
 */

// En Vercel y en desarrollo basta la ruta relativa; VITE_BACKEND_URL apunta a otro dominio.
const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL as string | undefined) || '';

const SESSION_EXPIRED = 'Tu sesión ha caducado. Vuelve a iniciar sesión para usar la IA.';
const TOO_MANY_REQUESTS = 'Hiciste muchas consultas seguidas a la IA. Espera un momento y vuelve a intentarlo.';

export interface ChatRequest {
  prompt: string;
  systemInstruction?: string;
  forceJson?: boolean;
}

export class ChatError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ChatError';
  }
}

async function toChatError(response: Response): Promise<ChatError> {
  let body: { error?: string; details?: string } = {};
  try {
    body = await response.json();
  } catch {
    // Respuesta sin JSON; se usa el mensaje genérico
  }
  if (body?.details) console.warn('[chat] Detalle del servidor:', body.details);

  if (response.status === 401) return new ChatError(SESSION_EXPIRED, 401);
  const fallback = response.status === 429
    ? TOO_MANY_REQUESTS
    : response.statusText || `Error ${response.status}`;
  return new ChatError(body?.error || fallback, response.status);
}

/** Envía la consulta a la IA y devuelve el campo `data` de la respuesta. */
export async function postChat(request: ChatRequest, timeoutMs = 60_000): Promise<any> {
  // getSession() renueva el token si está por caducar.
  const session = supabase ? (await supabase.auth.getSession()).data.session : null;
  if (!session) throw new ChatError(SESSION_EXPIRED, 401);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${BACKEND_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
    if (!response.ok) throw await toChatError(response);

    const result = await response.json();
    if (!result.success) throw new Error(result.error || 'Error desconocido');
    return result.data;
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error('La solicitud tardó demasiado, por favor intenta de nuevo.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
