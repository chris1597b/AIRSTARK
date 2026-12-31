import { fileURLToPath } from "node:url";
import express from "express";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { applyCors, guardChatRequest } from "../api/_lib/chatGuard.js";

// Cargar variables de entorno
dotenv.config();
// Reutiliza VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY del frontend para validar sesiones.
dotenv.config({ path: fileURLToPath(new URL("../.env.local", import.meta.url)) });

const app = express();
const parsedPort = parseInt(process.env.PORT, 10);
const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3001;

// ──────────────────────────────────────────────────────────────────────────────
// OpenRouter: pool de modelos gratuitos con rotación automática
// ──────────────────────────────────────────────────────────────────────────────
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Pool de modelos Gemini — vigentes según https://ai.google.dev/gemini-api/docs/models (nov 2026)
const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",   // estable, el más rápido y económico
  "gemini-3.6-flash",        // estable, equilibrio velocidad/calidad
  "gemini-flash-latest",     // alias que apunta siempre a la última Flash
];

// Pool de modelos gratuitos en OpenRouter — verificados en vivo (dic 2026)
// Se rotan de forma secuencial para no gastar la cuota diaria en paralelo.
const FREE_MODELS = [
  "nvidia/nemotron-3.5-lightning:free",                  // Rápido y confiable
  "nvidia/nemotron-3.5-super-vl:free",                   // Vision + lenguaje
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",  // Bueno para razonamiento
  "recursive/flint-v1.1:free",                           // Respaldo
  "openrouter/free",                                     // Auto-router de respaldo
];

// Límites de tiempo: OpenRouter hasta 35 s; respaldo Pollinations hasta 35 s.
// El cliente espera hasta 100 s y reintenta si hace falta.
const OPENROUTER_REQUEST_TIMEOUT_MS = 25000;
const OPENROUTER_TOTAL_BUDGET_MS = 35000;
const POLLINATIONS_URL = "https://text.pollinations.ai/openai";
const POLLINATIONS_MODEL = "openai-fast";
const POLLINATIONS_TIMEOUT_MS = 35000;
// Si OpenRouter agota la cuota diaria gratuita, se omite un rato para no repetir 429.
let openRouterBlockedUntil = 0;

// Estado global de rotación
let currentModelIndex = 0;
// Set de modelos "muertos" temporalmente (quota agotada)
const exhaustedModels = new Set();
// Limpieza automática de modelos exhaustos cada 10 minutos
setInterval(() => {
  if (exhaustedModels.size > 0) {
    console.log(`♻️  Limpiando ${exhaustedModels.size} modelos exhaustos, re-intentando en próxima petición.`);
    exhaustedModels.clear();
  }
}, 10 * 60 * 1000);

/** Obtiene el siguiente modelo disponible (no exhausto) */
function getNextModel() {
  const total = FREE_MODELS.length;
  for (let i = 0; i < total; i++) {
    const idx = (currentModelIndex + i) % total;
    const model = FREE_MODELS[idx];
    if (!exhaustedModels.has(model)) {
      currentModelIndex = (idx + 1) % total;
      return model;
    }
  }
  // Si todos están exhaustos, limpiamos y empezamos de nuevo
  exhaustedModels.clear();
  const model = FREE_MODELS[currentModelIndex % total];
  currentModelIndex = (currentModelIndex + 1) % total;
  return model;
}

/** Determina si un error debe rotar al siguiente modelo */
function isQuotaError(error) {
  const msg = (error.message || "").toLowerCase();
  const code = error.status || error.statusCode || 0;
  return (
    code === 429 ||
    code === 503 ||
    code === 404 ||
    code === 408 ||
    error.name === "APIConnectionTimeoutError" ||
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("exceeded") ||
    msg.includes("billing") ||
    msg.includes("capacity") ||
    msg.includes("overloaded") ||
    msg.includes("too many requests") ||
    msg.includes("provider returned error") ||
    msg.includes("unavailable") ||
    msg.includes("not available")
  );
}

/** Errores que indican que el modelo no está disponible por cuota o retiro */
function isHardExhausted(error) {
  const msg = (error.message || "").toLowerCase();
  const code = error.status || error.statusCode || 0;
  return (
    code === 429 ||
    code === 404 ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("not available") ||
    msg.includes("no longer available")
  );
}

/** Respaldo gratuito sin clave: API compatible con OpenAI de Pollinations.
 * El plan anónimo permite 1 petición de texto cada ~45 s por IP; ante un 402
 * se respeta el encabezado Retry-After y se reintenta una vez. */
async function tryPollinations({ prompt, systemInstruction, forceJson }) {
  const messages = [];
  if (systemInstruction) messages.push({ role: "system", content: systemInstruction });
  messages.push({ role: "user", content: prompt });

  const startedAt = Date.now();
  const maxTotalMs = 60000;

  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = maxTotalMs - (Date.now() - startedAt);
    if (remaining <= 1000) break;

    const response = await fetch(POLLINATIONS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: POLLINATIONS_MODEL,
        messages,
        temperature: 0.4,
        ...(forceJson ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(Math.min(POLLINATIONS_TIMEOUT_MS, remaining)),
    });

    if (response.status === 402 && attempt === 0) {
      const retryAfter = parseFloat(response.headers.get("retry-after") || "");
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 20000;
      const budgetLeft = maxTotalMs - (Date.now() - startedAt);
      if (waitMs + 5000 < budgetLeft) {
        console.warn(`⏳ Pollinations 402; esperando ${Math.ceil(waitMs / 1000)} s (Retry-After)...`);
        await new Promise((resolve) => setTimeout(resolve, waitMs + 500));
        continue;
      }
    }

    if (!response.ok) throw new Error(`Pollinations HTTP ${response.status}`);
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content || "";
    if (!text.trim()) throw new Error("Respuesta vacía de Pollinations");

    let parsedData;
    try {
      const cleanText = text.replace(/```json/g, "").replace(/```/g, "").trim();
      parsedData = JSON.parse(cleanText);
    } catch {
      parsedData = { text };
    }

    console.log(`✅ Respuesta exitosa de ${POLLINATIONS_MODEL} (Pollinations) en ${Date.now() - startedAt} ms`);
    return { parsedData, model: POLLINATIONS_MODEL };
  }

  throw new Error("Pollinations agotó su cupo temporal");
}

// ──────────────────────────────────────────────────────────────────────────────
// Gemini: pool con rotación simple (mismo comportamiento que api/chat.js en Vercel)
// ──────────────────────────────────────────────────────────────────────────────
let geminiModelIndex = 0;

async function tryGemini({ prompt, systemInstruction, forceJson }) {
  if (!GEMINI_API_KEY) return null;

  for (let attempt = 0; attempt < GEMINI_MODELS.length; attempt++) {
    const model = GEMINI_MODELS[(geminiModelIndex + attempt) % GEMINI_MODELS.length];
    try {
      const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
      const result = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          ...(systemInstruction ? { systemInstruction } : {}),
          ...(forceJson ? { responseMimeType: "application/json" } : {}),
        },
      });

      const text = result.text || "";
      if (!text.trim()) throw new Error("Respuesta vacía de Gemini");

      geminiModelIndex = (geminiModelIndex + 1) % GEMINI_MODELS.length;
      return { text, model };
    } catch (error) {
      if (isQuotaError(error)) {
        console.warn(`🔄 [Gemini] ${model} no disponible (${error.message.slice(0, 80)}), rotando...`);
        continue;
      }
      // Error no recuperable (p.ej. key inválida): salir del pool de Gemini
      console.error(`❌ [Gemini] Error en ${model}:`, error.message);
      return null;
    }
  }
  console.warn("🔄 [Gemini] Todo el pool agotado, pasando a OpenRouter...");
  return null;
}

// Middleware
const DEV_ORIGINS = ["http://localhost:3000", "http://localhost:5173", "http://127.0.0.1:3000"];
app.use((req, res, next) => {
  applyCors(req, res, DEV_ORIGINS);
  if (req.method === "OPTIONS") return res.status(200).end();
  next();
});
app.use(express.json());

// Health endpoint
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    message: "Backend AIRSTARK funcionando",
    provider: "Gemini (principal) + OpenRouter + Pollinations (respaldo)",
    geminiAvailable: !!GEMINI_API_KEY,
    modelsAvailable: FREE_MODELS.length,
    modelsExhausted: exhaustedModels.size,
    currentModel: FREE_MODELS[currentModelIndex % FREE_MODELS.length],
  });
});

// GET /api/models — lista de modelos y estado
app.get("/api/models", (_req, res) => {
  res.json({
    models: FREE_MODELS.map((m) => ({
      id: m,
      exhausted: exhaustedModels.has(m),
    })),
    currentIndex: currentModelIndex,
  });
});

// ──────────────────────────────────────────────────────────────────────────────
// POST /api/chat — endpoint principal con rotación automática
// ──────────────────────────────────────────────────────────────────────────────
app.post("/api/chat", async (req, res) => {
  try {
    const input = await guardChatRequest(req, res);
    if (!input) return;

    if (!GEMINI_API_KEY && !OPENROUTER_API_KEY) {
      return res.status(500).json({
        success: false,
        error: "Ni GEMINI_API_KEY ni OPENROUTER_API_KEY están configuradas en server/.env",
      });
    }

    const { prompt, systemInstruction, forceJson } = input;

    // 1) Gemini primero (igual que en Vercel)
    const geminiResult = await tryGemini({ prompt, systemInstruction, forceJson });
    if (geminiResult) {
      let parsedData;
      try {
        const cleanText = geminiResult.text.replace(/```json/g, "").replace(/```/g, "").trim();
        parsedData = JSON.parse(cleanText);
      } catch {
        parsedData = { text: geminiResult.text };
      }
      console.log(`✅ Respuesta exitosa de ${geminiResult.model} (Gemini)`);
      return res.json({
        success: true,
        data: parsedData,
        metadata: { model: geminiResult.model, provider: "gemini" },
      });
    }

    let lastError = null;

    // 2) OpenRouter como respaldo (rotación secuencial con presupuesto de tiempo)
    if (OPENROUTER_API_KEY && Date.now() >= openRouterBlockedUntil) {
      const openai = new OpenAI({
        baseURL: "https://openrouter.ai/api/v1",
        apiKey: OPENROUTER_API_KEY,
        timeout: OPENROUTER_REQUEST_TIMEOUT_MS,
        maxRetries: 0,
      });

      const messages = [];
      if (systemInstruction) {
        messages.push({ role: "system", content: systemInstruction });
      }
      messages.push({ role: "user", content: prompt });

      // Se omite temporalmente lo que falló por cuota; si todo está exhausto, se reintenta el pool completo.
      let modelsToTry = FREE_MODELS.filter((m) => !exhaustedModels.has(m));
      if (modelsToTry.length === 0) {
        exhaustedModels.clear();
        modelsToTry = [...FREE_MODELS];
      }

      const startedAt = Date.now();

      for (const model of modelsToTry) {
        const remaining = OPENROUTER_TOTAL_BUDGET_MS - (Date.now() - startedAt);
        if (remaining <= 2000) break;

        console.log(`🤖 OpenRouter → modelo: ${model}`);
        try {
          const result = await openai.chat.completions.create(
            {
              model,
              messages,
              ...(forceJson ? { response_format: { type: "json_object" } } : {}),
            },
            { timeout: Math.min(OPENROUTER_REQUEST_TIMEOUT_MS, remaining) }
          );

          const text = result.choices?.[0]?.message?.content || "";
          if (!text.trim()) throw new Error("Respuesta vacía del modelo");

          let parsedData;
          try {
            const cleanText = text.replace(/```json/g, "").replace(/```/g, "").trim();
            parsedData = JSON.parse(cleanText);
          } catch {
            parsedData = { text };
          }

          const elapsedMs = Date.now() - startedAt;
          console.log(`✅ Respuesta exitosa de ${model} (OpenRouter) en ${elapsedMs} ms`);
          return res.json({
            success: true,
            data: parsedData,
            metadata: { model, provider: "openrouter", elapsedMs },
          });
        } catch (error) {
          lastError = error;
          console.warn(`⚠️  Modelo ${model} falló: ${error.message}`);
          if (isHardExhausted(error)) exhaustedModels.add(model);
          if ((error.message || "").toLowerCase().includes("free-models-per-day")) {
            openRouterBlockedUntil = Date.now() + 10 * 60 * 1000;
            console.warn("⏸️  Cuota diaria gratuita de OpenRouter agotada; se usará el respaldo por 10 min.");
            break;
          }
        }
      }
    }

    // 3) Respaldo gratuito sin clave (Nemotron Lightning en Azure)
    console.warn("OpenRouter no respondió; usando respaldo Pollinations...");
    try {
      const fallback = await tryPollinations({ prompt, systemInstruction, forceJson });
      return res.json({
        success: true,
        data: fallback.parsedData,
        metadata: { model: fallback.model, provider: "pollinations" },
      });
    } catch (fallbackError) {
      lastError = fallbackError;
      console.error("❌ Respaldo Pollinations falló:", fallbackError.message);
    }

    return res.status(503).json({
      success: false,
      error: "Todos los modelos gratuitos están temporalmente agotados. Intenta de nuevo en unos minutos.",
      details: lastError?.message || "Unknown error",
    });

  } catch (error) {
    console.error("❌ Error general del servidor:", error);
    return res.status(500).json({
      success: false,
      error: "Error interno del servidor",
      details: error.message,
    });
  }
});

// Cuerpo ilegible o demasiado grande para express.json(): responder en JSON, no en HTML
app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status || 500;
  if (status >= 500) console.error("❌ Error no controlado:", error);
  const message = status === 413
    ? "El texto es demasiado largo. Acórtalo e inténtalo de nuevo."
    : status < 500 ? "La petición no es válida" : "Error interno del servidor";
  res.status(status).json({ success: false, error: message });
});

// Start server
app.listen(PORT, () => {
  console.log(`\n🚀 Backend AIRSTARK corriendo en http://localhost:${PORT}`);
  console.log(`🔑 OpenRouter API Key: ${OPENROUTER_API_KEY ? "✅ Configurada" : "❌ NO CONFIGURADA"} (respaldo Gemini principal)`);
  console.log(`🤖 Pool de ${FREE_MODELS.length} modelos gratuitos:`);
  FREE_MODELS.forEach((m, i) => console.log(`   ${i + 1}. ${m}`));
  console.log("");
});
