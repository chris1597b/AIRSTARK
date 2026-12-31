# Backend AIRSTARK - OpenRouter con Rotación de Modelos Gratuitos

Este backend maneja de forma segura las llamadas a la IA usando **OpenRouter**, con un pool de modelos gratuitos y rotación automática cuando se agotan los tokens.

## 🚀 Inicio Rápido

### 1. Obtener API Key de OpenRouter (GRATIS)

1. Ve a [openrouter.ai](https://openrouter.ai) → **Sign In** (puedes usar Google)
2. Ve a [openrouter.ai/keys](https://openrouter.ai/keys)
3. Click en **Create Key** → nombra tu key "AIRSTARK"
4. Copia la key (`sk-or-v1-...`)

> **No necesitas agregar créditos.** Los modelos gratuitos funcionan sin billing.

### 2. Configurar Variables de Entorno

```bash
cd server
cp .env.example .env
```

Edita `.env` y agrega tu API key de OpenRouter:

```env
OPENROUTER_API_KEY=sk-or-v1-TU_API_KEY_AQUI
PORT=3001
```

`/api/chat` solo responde a usuarios con sesión de Supabase. Estas variables sirven igual en `server/.env` y en Vercel (Settings → Environment Variables):

| Variable | Obligatoria | Uso |
|---|---|---|
| `SUPABASE_URL` | No, si existe `VITE_SUPABASE_URL` | Proyecto contra el que se valida el token. |
| `SUPABASE_ANON_KEY` | No, si existe `VITE_SUPABASE_ANON_KEY` | Clave pública (publishable). **Nunca** la `service_role`. |
| `ALLOWED_ORIGINS` | Solo si el frontend está en otro dominio | Orígenes permitidos por CORS, separados por comas: `https://app.ejemplo.com,https://ejemplo.com`. |

En local, el servidor lee las `VITE_*` del `.env.local` de la raíz. En Vercel, el propio dominio del despliegue ya está permitido.

### 3. Instalar Dependencias & Iniciar

```bash
npm install
npm start
```

El backend estará corriendo en `http://localhost:3001`

## 📋 Ejecutar el Proyecto Completo

Opción A — **Dos terminales:**

```bash
# Terminal 1 - Backend
cd server && npm start

# Terminal 2 - Frontend
npm run dev
```

Opción B — **Un solo comando:**

```bash
npm run dev:all
```

## 🤖 Modelos Gratuitos Disponibles

| # | Modelo | Provider |
|---|--------|----------|
| 1 | `google/gemini-2.0-flash-exp:free` | Google |
| 2 | `meta-llama/llama-3.1-8b-instruct:free` | Meta |
| 3 | `mistralai/mistral-7b-instruct:free` | Mistral |
| 4 | `qwen/qwen-2.5-7b-instruct:free` | Alibaba |
| 5 | `huggingfaceh4/zephyr-7b-beta:free` | Hugging Face |

### Rotación Automática

- Cuando un modelo agota su cuota (error 429), el servidor **rota automáticamente** al siguiente.
- Cada 10 minutos los modelos "exhaustos" se rehabilitan.
- Si todos fallan, retorna error 503 con mensaje descriptivo.

## 📡 API Endpoints

### `POST /api/chat`
Procesa consultas usando el pool de modelos de OpenRouter. Requiere `Authorization: Bearer <access_token>` de Supabase Auth; en el frontend lo añade `src/shared/lib/chatClient.ts`.

**Request:**
```json
{
  "prompt": "Explica la válvula aórtica",
  "systemInstruction": "Eres un experto en cardiología",
  "forceJson": false
}
```

**Response:**
```json
{
  "success": true,
  "data": { "text": "..." },
  "metadata": { "model": "google/gemini-2.0-flash-exp:free", "attempt": 1 }
}
```

**Errores** (`{ "success": false, "error": "..." }`):

| Código | Motivo |
|---|---|
| 400 | Falta el prompt o la petición no es válida. |
| 401 | Falta el token, no es válido o caducó. |
| 413 | `prompt` supera 24 000 caracteres o `systemInstruction` 4 000. |
| 429 | Más de 12 consultas por minuto o 120 por hora. `Retry-After` indica los segundos de espera. |
| 503 | Ningún modelo disponible, o no se pudo comprobar la sesión. |

El conteo por usuario vive en Supabase (`consume_ai_quota()`, `supabase/migrations/0009_ai_usage.sql`) y es común a todas las instancias. Si la función no existe o no responde, `api/_lib/chatGuard.js` cuenta en memoria, que en Vercel es aproximado. Los límites de consultas están en los dos archivos: cámbialos a la vez.

### `GET /api/models`
Lista los modelos del pool y su estado actual.

### `GET /health`
Health check con estado de los modelos.

## 🔒 Seguridad

✅ **API key protegida**: Solo existe en el servidor, nunca se expone al navegador
✅ **Sesión obligatoria**: Sin un token válido de Supabase, `/api/chat` responde 401
✅ **CORS configurado**: Solo acepta el frontend local y los orígenes de `ALLOWED_ORIGINS`
✅ **.env en .gitignore**: Tu API key nunca se subirá a GitHub

## ⚠️ Importante

- **NO** subas el archivo `.env` a GitHub
- **NO** compartas tu API key en chats o código público
- Para **Vercel**, configura `OPENROUTER_API_KEY` en Settings → Environment Variables
