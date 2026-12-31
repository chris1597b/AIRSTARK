/**
 * Tutor de la ruta integrada.
 *
 * Usa el mismo backend `/api/chat` que ya existe (Gemini con respaldo en
 * OpenRouter). La diferencia con un chat libre es el contrato: el tutor pide
 * primero el intento del estudiante y responde con pistas graduadas, sin
 * entregar la respuesta completa de entrada.
 */

import { postChat } from '../../../shared/lib/chatClient.ts';

export interface TutorContext {
  organ: string;
  stage: string;
  structure?: string | null;
  scenario?: string | null;
  caseTitle?: string | null;
  question?: string | null;
}

export type HintLevel = 1 | 2 | 3;

const LEVELS: Record<HintLevel, string> = {
  1: 'Da solo una pista orientadora: señala qué principio o estructura conviene mirar. No des la respuesta ni la nombres.',
  2: 'Da una pista más concreta: describe el mecanismo paso a paso, pero deja que el estudiante saque la conclusión final.',
  3: 'Ahora sí explica la respuesta completa y por qué las alternativas razonables quedan descartadas.',
};

export async function askTutor(
  ctx: TutorContext,
  studentAttempt: string,
  level: HintLevel,
  history: { role: string; text: string }[] = [],
): Promise<string> {
  const systemInstruction = [
    'Eres un docente de medicina peruano que acompaña a un estudiante dentro de la app AIRSTARK.',
    'Tu método es socrático: nunca entregas la respuesta antes de que el estudiante intente.',
    'Conectas siempre anatomía, fisiología y clínica: si explicas una estructura, di qué hace y qué pasa cuando falla.',
    'Respondes en español, en 120 palabras o menos, sin listas largas ni encabezados.',
    'Te ciñes al órgano y la etapa que te indica el contexto. Si preguntan otra cosa, lo dices y rediriges.',
    'No das dosis ni indicaciones para pacientes reales; recuerdas que esto es material de estudio.',
    'Si no estás seguro de un dato, lo dices en lugar de inventarlo.',
  ].join(' ');

  const contexto = [
    `Órgano: ${ctx.organ}`,
    `Etapa: ${ctx.stage}`,
    ctx.structure ? `Estructura seleccionada: ${ctx.structure}` : '',
    ctx.scenario ? `Escenario del simulador: ${ctx.scenario}` : '',
    ctx.caseTitle ? `Caso clínico abierto: ${ctx.caseTitle}` : '',
    ctx.question ? `Pregunta en pantalla: ${ctx.question}` : '',
  ].filter(Boolean).join('\n');

  const historyText = history.slice(-4).map((m) => `${m.role === 'user' ? 'Estudiante' : 'Tutor'}: ${m.text}`).join('\n');

  const prompt = `Contexto de la app (no lo repitas literalmente):
${contexto}

${historyText ? `Conversación previa:\n${historyText}\n` : ''}
Intento o duda del estudiante: ${studentAttempt}

Nivel de ayuda solicitado: ${level} de 3. ${LEVELS[level]}`;

  const data = await postChat({ prompt, systemInstruction, forceJson: false }, 45_000);
  return data?.text || (typeof data === 'string' ? data : 'Sin respuesta.');
}
