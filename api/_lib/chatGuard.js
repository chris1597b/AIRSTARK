/**
 * Protección de /api/chat, compartida por la función de Vercel (api/chat.js) y
 * el servidor local (server/server.js). Vercel no publica como endpoint las
 * carpetas de api/ que empiezan por "_".
 *
 * Las variables se leen en cada llamada: server.js carga dotenv después de
 * resolver sus imports.
 */

const MAX_PROMPT_CHARS = 24_000; // el chat reenvía hasta 5 respuestas previas
const MAX_SYSTEM_CHARS = 4_000;
const AUTH_TIMEOUT_MS = 8_000;
const QUOTA_TIMEOUT_MS = 4_000;

/**
 * Peticiones permitidas por usuario en cada ventana. El conteo principal está en
 * Supabase (consume_ai_quota, migración 0009), con estos mismos límites: si
 * cambias unos, cambia los otros.
 */
const RATE_LIMITS = [
  { windowMs: 60_000, max: 12 },
  { windowMs: 60 * 60_000, max: 120 },
];
const LONGEST_WINDOW_MS = Math.max(...RATE_LIMITS.map((l) => l.windowMs));

// Respaldo en memoria para cuando Supabase no puede llevar la cuenta. Es
// aproximado: cada instancia serverless tiene la suya.
const requestsByUser = new Map();

// ── CORS ─────────────────────────────────────────────────────────────────────

function allowedOrigins() {
  const { ALLOWED_ORIGINS = "", VERCEL_PROJECT_PRODUCTION_URL, VERCEL_BRANCH_URL, VERCEL_URL } = process.env;
  return [
    ...ALLOWED_ORIGINS.split(",").map((o) => o.trim().replace(/\/+$/, "")),
    ...[VERCEL_PROJECT_PRODUCTION_URL, VERCEL_BRANCH_URL, VERCEL_URL].filter(Boolean).map((host) => `https://${host}`),
  ].filter(Boolean);
}

/** Las peticiones del mismo origen no necesitan CORS; esto cubre solo las cruzadas. */
export function applyCors(req, res, extraOrigins = []) {
  res.setHeader("Vary", "Origin");
  const origin = req.headers.origin;
  if (!origin || ![...allowedOrigins(), ...extraOrigins].includes(origin)) return;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Expose-Headers", "Retry-After");
}

// ── Sesión ───────────────────────────────────────────────────────────────────

class GuardError extends Error {
  constructor(status, message, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

const unauthorized = () => new GuardError(401, "Tu sesión no es válida o ha caducado. Vuelve a iniciar sesión.");
const authUnavailable = () => new GuardError(503, "No pudimos comprobar tu sesión. Inténtalo de nuevo en unos segundos.");

/** Llama a Supabase en nombre del usuario, solo con la clave pública y su token. */
function supabaseFetch({ url, anonKey, token }, path, timeoutMs, init = {}) {
  return fetch(new URL(path, url), {
    ...init,
    headers: { ...init.headers, apikey: anonKey, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** Valida el token contra Supabase Auth y devuelve el usuario y sus credenciales. */
async function authenticate(req) {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || "")?.[1];
  if (!token) throw unauthorized();

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    console.error("[chat] Faltan SUPABASE_URL y SUPABASE_ANON_KEY (o sus equivalentes VITE_*).");
    throw authUnavailable();
  }

  const credentials = { url, anonKey, token };
  let response;
  let body;
  try {
    response = await supabaseFetch(credentials, "/auth/v1/user", AUTH_TIMEOUT_MS);
    body = await response.json();
  } catch (error) {
    console.error("[chat] Supabase Auth no responde:", error.message);
    throw authUnavailable();
  }

  if (response.ok && body?.id) return { userId: body.id, credentials };
  // Solo un rechazo de Auth trae error_code. Sin él, lo que falla es la clave
  // del proyecto o el servicio, y el usuario no lo arregla entrando otra vez.
  if ((response.status === 401 || response.status === 403) && body?.error_code) throw unauthorized();
  console.error(`[chat] Supabase Auth respondió ${response.status}:`, body?.message || body?.msg || "");
  throw authUnavailable();
}

// ── Cuerpo y límites ─────────────────────────────────────────────────────────

function validateBody(req) {
  let body;
  try {
    body = req.body; // En Vercel, leerlo lanza un error si el JSON está mal formado
  } catch {
    throw new GuardError(400, "La petición no es un JSON válido");
  }

  const { prompt, systemInstruction, forceJson = false } = body || {};
  if (!prompt) throw new GuardError(400, "El prompt es requerido");
  if (typeof prompt !== "string" || (systemInstruction && typeof systemInstruction !== "string")) {
    throw new GuardError(400, "El prompt debe ser texto");
  }
  if (prompt.length > MAX_PROMPT_CHARS || (systemInstruction || "").length > MAX_SYSTEM_CHARS) {
    throw new GuardError(413, "El texto es demasiado largo. Acórtalo e inténtalo de nuevo.");
  }
  return { prompt, systemInstruction, forceJson: Boolean(forceJson) };
}

/** Cuenta la petición en Supabase. Devuelve los segundos de espera (0 = permitida) o null si no se pudo. */
async function consumeSharedQuota(credentials) {
  try {
    const response = await supabaseFetch(credentials, "/rest/v1/rpc/consume_ai_quota", QUOTA_TIMEOUT_MS, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const body = await response.json();
    if (response.ok && Number.isInteger(body)) return body;
    console.error(`[chat] consume_ai_quota respondió ${response.status}; se usa el conteo en memoria:`, body?.message || "");
  } catch (error) {
    console.error("[chat] consume_ai_quota no responde; se usa el conteo en memoria:", error.message);
  }
  return null;
}

/** Igual que consumeSharedQuota, con la cuenta de esta instancia. */
function consumeLocalQuota(userId) {
  const now = Date.now();

  if (requestsByUser.size > 5_000) {
    for (const [id, times] of requestsByUser) {
      if (now - times[times.length - 1] >= LONGEST_WINDOW_MS) requestsByUser.delete(id);
    }
  }

  const times = (requestsByUser.get(userId) || []).filter((t) => now - t < LONGEST_WINDOW_MS);
  // La petición número `max` hacia atrás marca cuándo se libera un hueco.
  const freeAt = Math.max(...RATE_LIMITS.map(({ windowMs, max }) => (times[times.length - max] ?? -Infinity) + windowMs));
  if (freeAt > now) return Math.ceil((freeAt - now) / 1000);

  times.push(now);
  requestsByUser.set(userId, times);
  return 0;
}

async function enforceRateLimit({ userId, credentials }) {
  const seconds = (await consumeSharedQuota(credentials)) ?? consumeLocalQuota(userId);
  if (seconds <= 0) return;
  const wait = seconds < 60 ? `${seconds} s` : `${Math.ceil(seconds / 60)} min`;
  throw new GuardError(429, `Hiciste muchas consultas seguidas a la IA. Espera ${wait} y vuelve a intentarlo.`, seconds);
}

/**
 * Devuelve { prompt, systemInstruction, forceJson } si la petición puede
 * continuar. Si no, responde con el error y devuelve null.
 */
export async function guardChatRequest(req, res) {
  try {
    const user = await authenticate(req);
    const input = validateBody(req);
    await enforceRateLimit(user);
    return input;
  } catch (error) {
    if (!(error instanceof GuardError)) throw error;
    if (error.retryAfter) res.setHeader("Retry-After", String(error.retryAfter));
    res.status(error.status).json({ success: false, error: error.message });
    return null;
  }
}
