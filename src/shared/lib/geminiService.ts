
import { ANATOMY_DATA, AnatomicalPart } from "../types/index.ts";

// Backend API URL (Usa la variable de entorno de Vercel o de lo contrario usa ruta relativa)
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "";

// Defines the structure of the medical data we expect
export interface MedicalData {
  physiology: string;
  pathology: string;
  symptoms: string;     // Clinical presentation
  diagnosis: string;    // Diagnostic modality
  treatment: string;    // Management
  pearl: string;        // High yield fact
}

const fetchWithTimeout = async (url: string, options: RequestInit, timeoutMs = 60000) => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return response;
  } catch (error: any) {
    clearTimeout(id);
    if (error.name === 'AbortError') {
      throw new Error("La solicitud tardó demasiado, por favor intenta de nuevo.");
    }
    throw error;
  }
};

/** Helper to create an error with an HTTP status code attached */
function backendError(statusText: string, status: number): Error {
  const err = new Error(`Backend error: ${statusText}`) as any;
  err.status = status;
  return err;
}

/** Lee el body JSON del backend ({ error, details }) para mostrar el mensaje real */
async function throwBackendError(response: Response): Promise<never> {
  let message = response.statusText || `Error ${response.status}`;
  try {
    const body = await response.json();
    if (body?.error) message = body.error;
    if (body?.details) message += ` — ${body.details}`;
  } catch {
    // Respuesta sin JSON válido; se usa el statusText genérico
  }
  const err = backendError(message, response.status);
  throw err;
}

export const getClinicalContext = async (partName: string): Promise<string> => {
  const prompt = `
    Actúa como un profesor experto en cardiología preparando a un estudiante para el examen MIR o USMLE.
    El estudiante está revisando la estructura: "${partName}".
    Genera un objeto JSON válido (sin markdown) con las siguientes claves en ESPAÑOL:
    {
      "physiology": "Función hemodinámica normal (conciso, máx 20 palabras).",
      "pathology": "2 patologías frecuentes (ej. Estenosis, Insuficiencia).",
      "symptoms": "Presentación clínica típica (ej. Disnea, Síncope, Angina).",
      "diagnosis": "Método diagnóstico principal o hallazgo físico (ej. Soplo sistólico en foco aórtico).",
      "treatment": "Manejo o tratamiento de primera línea general.",
      "pearl": "Un 'Dato Clave' (High Yield) indispensable para exámenes."
    }
  `;

  const systemInstruction = `Eres un profesor experto en cardiología. Responde siempre en formato JSON válido.`;

  try {
    const response = await fetchWithTimeout(`${BACKEND_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, systemInstruction, forceJson: true }),
    });

    if (!response.ok) await throwBackendError(response);
    const result = await response.json();
    if (!result.success) throw new Error(result.error || "Error desconocido");
    return result.data.text || JSON.stringify(result.data);

  } catch (error: any) {
    console.warn("Error de conexión con el backend:", error.message);
    throw error;
  }
};

export const getQuizQuestion = async (partName: string): Promise<string> => {
  const prompt = `
      Genera una viñeta clínica corta y desafiante (estilo examen MIR/USMLE) sobre un paciente con patología en: "${partName}".
      NO menciones el nombre de la estructura.
      Describe la edad del paciente, síntomas clave, y hallazgos a la auscultación o imagen.
      El objetivo es que el estudiante deduzca la estructura afectada.
      Longitud máxima: 50 palabras. Idioma: ESPAÑOL.
    `;

  const systemInstruction = `Eres un profesor de medicina que crea casos clínicos desafiantes.`;

  try {
    const response = await fetchWithTimeout(`${BACKEND_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, systemInstruction, forceJson: false }),
    }, 100000);

    if (!response.ok) await throwBackendError(response);
    const result = await response.json();
    if (!result.success) throw new Error(result.error || "Error desconocido");
    return result.data.text || "Identifica la estructura asociada con esta área basándote en la anatomía.";

  } catch (error: any) {
    console.warn("Error de conexión con el backend:", error.message);
    throw error;
  }
};

export interface CustomClinicalCase {
  caso: string;
  estructura: string;
}

const normalizeName = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Relaciona el nombre que devuelve la IA con una estructura del modelo 3D. */
export const matchAnatomyStructure = (name: string): AnatomicalPart | null => {
  const n = normalizeName(name);
  if (!n) return null;

  const exact = ANATOMY_DATA.find((p) => normalizeName(p.label) === n);
  if (exact) return exact;

  const partial = ANATOMY_DATA.find((p) => {
    const label = normalizeName(p.label);
    return label.includes(n) || n.includes(label);
  });
  if (partial) return partial;

  return ANATOMY_DATA.find((p) =>
    p.keywords.some((k) => n.includes(normalizeName(k)) || normalizeName(k).includes(n))
  ) ?? null;
};

/** Extrae un campo de texto de un JSON malformado (p. ej. con basura al final). */
const extractJsonField = (raw: string, field: string): string => {
  const match = raw.match(new RegExp(`"${field}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`, 'i'));
  if (!match) return '';
  try {
    return JSON.parse(`"${match[1]}"`);
  } catch {
    return match[1];
  }
};

/** Interpreta la respuesta de la IA aunque el JSON venga con texto extra. */
const parseCustomCaseResponse = (raw: string): CustomClinicalCase => {
  const clean = raw.replace(/```json/g, '').replace(/```/g, '').trim();
  let data: any = null;
  try {
    data = JSON.parse(clean);
  } catch {
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        data = JSON.parse(clean.slice(start, end + 1));
      } catch {
        // Se intenta con extracción por campo
      }
    }
  }

  const caso = String(data?.caso ?? extractJsonField(clean, 'caso')).replace(/^["“]|["”]$/g, '').trim();
  const estructura = String(data?.estructura ?? extractJsonField(clean, 'estructura')).trim();
  return { caso, estructura };
};

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Patrón insensible a mayúsculas y tildes. */
const accentFlexiblePattern = (value: string) =>
  escapeRegex(value)
    .replace(/[aá]/gi, '[aá]')
    .replace(/[eé]/gi, '[eé]')
    .replace(/[ií]/gi, '[ií]')
    .replace(/[oó]/gi, '[oó]')
    .replace(/[uúü]/gi, '[uúü]');

/** Quita el nombre de la estructura afectada si la IA lo dejó escrito en la viñeta. */
const anonymizeCaseText = (text: string, target: AnatomicalPart): string => {
  const baseLabel = target.label.replace(/\s*\([^)]*\)\s*$/, '').trim();
  const variants = new Set<string>([baseLabel]);
  if (/\bIzq\b/i.test(baseLabel)) variants.add(baseLabel.replace(/\bIzq\b/i, 'Izquierda'));
  if (/\bDer\b/i.test(baseLabel)) variants.add(baseLabel.replace(/\bDer\b/i, 'Derecha'));
  if (/\bSup\b/i.test(baseLabel)) variants.add(baseLabel.replace(/\bSup\b/i, 'Superior'));
  if (/\bInf\b/i.test(baseLabel)) variants.add(baseLabel.replace(/\bInf\b/i, 'Inferior'));
  if (/^válvula/i.test(baseLabel)) {
    for (const keyword of target.keywords) {
      if (!keyword.includes(' ')) variants.add(`válvula ${keyword}`);
    }
  }
  for (const keyword of target.keywords) {
    if (keyword.includes(' ')) variants.add(keyword);
  }

  const lower = baseLabel.toLowerCase();
  // Sin artículo inicial para no duplicarlo si la frase ya dice "la" o "el".
  const replacement = lower.startsWith('válvula')
    ? 'válvula afectada'
    : lower.startsWith('ventrículo')
      ? 'ventrículo afectado'
      : lower.startsWith('aurícula')
        ? 'aurícula afectada'
        : lower.startsWith('arteria')
          ? 'arteria afectada'
          : lower.startsWith('vena')
            ? 'vaso afectado'
            : lower.startsWith('músculo')
              ? 'músculo afectado'
              : 'estructura afectada';

  return [...variants]
    .sort((a, b) => b.length - a.length)
    .reduce((result, variant) => {
      const regex = new RegExp(`(?<![\\p{L}])${accentFlexiblePattern(variant)}(?![\\p{L}])`, 'giu');
      return result.replace(regex, replacement);
    }, text);
};

/** Estructura los datos que da el usuario como un caso clínico real (MIR/USMLE). */
export const structureCustomClinicalCase = async (
  userInput: string,
  history: { role: string; text: string }[] = []
): Promise<CustomClinicalCase> => {
  const availableStructures = ANATOMY_DATA.map((p) => p.label).join(", ");
  const historyText = history
    .map((m) => `${m.role === 'user' ? 'Estudiante' : 'IA'}: ${m.text}`)
    .join('\n');

  const prompt = `
    Eres un médico docente que redacta casos clínicos estilo MIR/USMLE para estudiantes del último ciclo de medicina (internado).
    El estudiante aporta datos sobre un caso cardíaco. Ordena, amplía y completa esos datos como una viñeta clínica real, detallada y coherente, con la calidad con que un doctor prepararía un caso para una clase de internado.

    La viñeta debe incluir SIEMPRE, narrado en un solo párrafo fluido y sin títulos ni viñetas:
    1) Edad, sexo y motivo de consulta.
    2) Enfermedad actual: tiempo de evolución, síntomas acompañantes y factores desencadenantes o de alivio.
    3) Antecedentes personales: al menos un factor de riesgo o antecedente relevante.
    4) Exploración física: signos vitales (TA, FC, FR y SatO2) y hallazgos cardiopulmonares concretos.
    5) Estudios: ECG y ecocardiografía o imagen, con hallazgos y cifras específicas.
    6) Cierre con una pregunta de examen del tipo "¿Cuál es la estructura cardíaca afectada?" o "¿Cuál es el diagnóstico más probable?", sin nombrar la estructura ni usar adjetivos que la delaten en la pregunta (evita "aórtico", "mitral", "pulmonar", "tricuspídeo").

    Reglas obligatorias:
    - No contradigas los datos que aporta el estudiante; completa con datos verosímiles lo que no haya aportado.
    - PROHIBIDO que el nombre de la estructura cardíaca afectada aparezca en la viñeta, aunque el estudiante lo haya escrito. Reescríbelo siempre de forma indirecta (ejemplos: "una válvula semilunar calcificada con gradiente elevado" en lugar de "válvula aórtica calcificada"; "una válvula atrioventricular con prolapso y regurgitación severa" en lugar de "válvula mitral con prolapso y regurgitación severa").
    - Antes de responder, revisa que el campo "caso" NO contenga el nombre de la estructura ni palabras de la lista de estructuras disponibles.
    - La viñeta debe leerse como un caso real de examen MIR/USMLE de último ciclo: datos concretos, precisos y sin frases genéricas.
    - Cuida la ortografía y la redacción: tildes correctas y sin redundancias (no escribas "síncope sincopal").
    - Sé clínicamente riguroso: usa hallazgos y conductas coherentes con la práctica actual y no agregues estudios invasivos innecesarios.
    - Extensión obligatoria: 130 a 180 palabras. Idioma: ESPAÑOL.
    - Estructuras disponibles (elige SOLO una de esta lista, con el nombre EXACTO): ${availableStructures}.
    ${historyText ? `Conversación previa:\n${historyText}\n` : ''}
    Datos del estudiante: ${userInput}

    Devuelve SOLO un objeto JSON válido con este formato exacto (primero "estructura", luego "caso"):
    {
      "estructura": "Nombre exacto de la estructura afectada tomado de la lista.",
      "caso": "Viñeta clínica detallada en ESPAÑOL, un solo párrafo, 130-180 palabras, nivel último ciclo de medicina, sin nombrar la estructura afectada."
    }
  `;

  const systemInstruction = `Eres un médico docente experto en cardiología que redacta casos clínicos MIR/USMLE detallados para estudiantes del último ciclo. Responde siempre en JSON válido con las claves "estructura" y "caso".`;

  try {
    const response = await fetchWithTimeout(`${BACKEND_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, systemInstruction, forceJson: true }),
    }, 100000);

    if (!response.ok) await throwBackendError(response);
    const result = await response.json();
    if (!result.success) throw new Error(result.error || "Error desconocido");

    let data: any = result.data;
    let caso = "";
    let estructura = "";

    if (typeof data === "string") {
      ({ caso, estructura } = parseCustomCaseResponse(data));
    } else if (data?.caso || data?.estructura) {
      caso = String(data.caso ?? "").trim();
      estructura = String(data.estructura ?? "").trim();
    } else if (typeof data?.text === "string") {
      ({ caso, estructura } = parseCustomCaseResponse(data.text));
    }

    if (!caso) throw new Error("La IA no devolvió un caso clínico.");

    // Red de seguridad: borra el nombre de la estructura si el modelo lo dejó en la viñeta.
    const matchedTarget = matchAnatomyStructure(estructura);
    if (matchedTarget) caso = anonymizeCaseText(caso, matchedTarget);

    return { caso, estructura };
  } catch (error: any) {
    console.warn("Error de conexión con el backend:", error.message);
    throw error;
  }
};

export const sendChatMessage = async (partName: string, message: string, history: { role: string, text: string }[]): Promise<string> => {
  const historyText = history.map(m => `${m.role === 'user' ? 'Usuario' : 'IA'}: ${m.text}`).join('\n');
  const prompt = `Historial de conversación:\n${historyText}\n\nUsuario: ${message}`;

  const systemInstruction = `Eres un asistente médico experto de IA, especializado en cardiología. Tu objetivo es proporcionar información científica validada, precisa y educativa sobre la estructura anatómica seleccionada: "${partName}". Responde de forma profesional, como si fueras un tutor clínico. Si el usuario hace preguntas fuera del ámbito médico, declina responder cortésmente recordando tu rol.`;

  try {
    const response = await fetchWithTimeout(`${BACKEND_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, systemInstruction, forceJson: false }),
    });

    if (!response.ok) await throwBackendError(response);
    const result = await response.json();
    if (!result.success) throw new Error(result.error || "Error desconocido");
    return result.data.text || "Sin respuesta";
  } catch (error: any) {
    console.warn("Error de conexión con el backend:", error.message);
    throw error;
  }
};