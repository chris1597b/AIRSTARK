# AIRSTARK — Compatibilidad de navegadores, permisos y carga 3D

> **Actualización (31 dic 2026):** se eliminaron los módulos Explorar, Navegación y Casos (visor del corazón, ficha de IA, voz, EKG) y el modo invitado. La app tiene Inicio, Anatomía y Evaluación. Lo que este documento dice de esos módulos es histórico.

Fecha de revisión: 2026-12-16

## 1. Arquitectura (resumen)

- **Frontend**: React 19 + TypeScript + Vite + Tailwind + Zustand.
- **Render 3D**: `<model-viewer 4.0.0>` (cargado desde `ajax.googleapis.com`) + archivos `.glb` en `public/`.
- **Gestos**: `useHandControl` → MediaPipe Hands (CDN `cdn.jsdelivr.net`) + cámara web (`getUserMedia`).
- **Voz**: Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`), `es-ES`.
- **Grabación**: `getDisplayMedia` + `MediaRecorder` + `html2canvas` + `model-viewer.toBlob()`.
- **Pizarra**: `@excalidraw/excalidraw` (lazy load).
- **Auth / datos**: Supabase (Google OAuth) + backend Express (`/api/chat`, etc.).
- **Documentos relacionados**: `ARCHITECTURE.md`, `REQUIREMENTS.md`, `docs/AIRSTARK_TECH_SPEC_v2.1.md`.

## 2. Matriz de soporte por navegador

| Función | Chrome | Edge | Brave | Firefox | Safari |
|---|---|---|---|---|---|
| Visor 3D `<model-viewer>` (WebGL) | Sí | Sí | Sí | Sí (WebGL activo) | Sí |
| Cámara / gestos MediaPipe | Sí | Sí | Sí (puede requerir desactivar Shields para el CDN) | Sí | Sí (HTTPS + gesto) |
| `getUserMedia` | Sí | Sí | Sí | Sí | Sí (HTTPS + gesto) |
| Voz (Web Speech API) | Sí | Sí | Sí (servicio de Google; Shields puede bloquearlo) | **No** (oculto con aviso) | Limitado (Safari 14.1+ `webkitSpeechRecognition`, requiere permiso) |
| Grabación pantalla `getDisplayMedia` | Sí | Sí | Sí | Sí (audio de pestaña limitado; hay fallback sin audio) | Sí (14.1+, solo si el usuario elige pestaña/ventana) |
| `MediaRecorder` | webm / mp4 | webm / mp4 | webm / mp4 | webm (vp8/vp9) | mp4 (h264) |
| Captura PNG (`html2canvas` + `toBlob`) | Sí | Sí | Sí | Sí | Sí (`ctx.filter` se ignora) |

## 3. Problemas encontrados y correciones aplicadas

### 3.1 Cámara / gestos (`src/features/exploration/hooks/useHandControl.ts`)
- **Error**: `camera.start()` de MediaPipe devuelve una Promesa y no se esperaba (`await`). Si el permiso se denegaba (`NotAllowedError`) o la cámara estaba ocupada (`NotReadableError`), el error quedaba como *unhandled rejection* y la UI no mostraba nada.
- **Corrección**: `await camera.start()` dentro de `try/catch`; función `describeCameraError()` traduce los errores de `getUserMedia` a mensajes claros.
- **Error**: `initMediaPipe` reintentaba cada 500 ms para siempre si el CDN de MediaPipe estaba bloqueado (Brave Shields, red corporativa, sin internet), y seguía ejecutándose aunque el componente se desmontara.
- **Corrección**: límite de espera de 15 s con mensaje de error y bandera `cancelled` en la limpieza.
- **Error**: faltaban `muted`/`autoPlay` en el `<video>` y atributos `playsinline`/`muted`; en iOS/Safari el video no arrancaba o entraba en pantalla completa.
- **Corrección**: atributos añadidos en JSX y en el elemento antes de iniciar la cámara; se liberan los tracks al desmontar.
- **Extra**: guardas para `drawConnectors`/`drawLandmarks` por si el CDN falla parcialmente.

### 3.2 Permisos y contextos embebidos (ESHARE / iframes)
- **Causa**: `getUserMedia`, `getDisplayMedia` y `MediaRecorder` solo funcionan en **HTTPS o localhost** (`window.isSecureContext`). Además, si AIRSTARK se abre dentro de otra aplicación (p. ej. el navegador integrado o un iframe de eShare), la cabecera `Permissions-Policy` del contenedor decide si la app hija puede usar cámara/micrófono/pantalla.
- **Corrección en `src/shared/lib/featureSupport.ts`**: `getCameraBlockReason()` detecta contexto inseguro, API ausente y bloqueo por `document.featurePolicy.allowsFeature('camera')`; el motivo se muestra en pantalla (`cameraReason` en el store).
- **Cabeceras**: `vercel.json` y `vite.config.ts` ahora envían
  `Permissions-Policy: camera=(self), microphone=(self), display-capture=(self), fullscreen=(self), autoplay=(self)`
  para que la app solicite los permisos al abrirse (después del login, `useHandControl` activa la cámara automáticamente) y para habilitar grabación de pantalla.
- **eShare**: si AIRSTARK se lanza desde eShare y la cámara aparece bloqueada ("NotReadableError" o "NotAllowedError"), eShare puede estar:
  1. Usando la cámara exclusivamente (ceámara en uso por otra aplicación) → cerrar eShare o su vista de cámara y reintentar.
  2. Embebiendo la web en un WebView/iframe sin delegar permisos → abrir AIRSTARK en una pestaña normal del navegador (Chrome/Edge/Brave/Firefox) o, si se controla el contenedor, añadir al iframe:
     `<iframe src="..." allow="camera; microphone; display-capture; fullscreen"></iframe>`
  3. Sirviendo la web por HTTP en red local → usar HTTPS (`ENABLE_BASIC_SSL=true` en dev o el dominio Vercel).

### 3.3 Grabación de pantalla y captura (`src/features/recording/components/ScreenRecorder.tsx`)
- **Error**: `allowTaint: true` en `html2canvas` contamina el canvas con el avatar externo de Google; `finalCanvas.toDataURL()` lanzaba `SecurityError` en Chrome/Firefox/Safari.
- **Corrección**: `allowTaint: false` (junto a `useCORS: true`).
- **Error**: si `MediaRecorder.isTypeSupported()` no devolvía ningún formato (Safari, que no soporta `video/webm`), se pasaba `'video/webm'` igualmente y `new MediaRecorder` lanzaba `NotSupportedError`.
- **Corrección**: se comprueba `isTypeSupported` y, si no hay formato, se crea el recorder sin `mimeType` (el navegador usa su formato por defecto, p. ej. mp4 en Safari); la extensión del archivo se toma de `recorder.mimeType`.
- **Error**: `getDisplayMedia({ audio: true })` puede fallar en Firefox; ahora hay reintento solo con video.
- **Error**: el `AudioContext` se creaba aunque no hubiera audio y no se cerraba si fallaba el inicio; ahora solo se crea si hay audio, se reanuda si está suspendido y se cierra en todos los caminos.
- **Error**: mensajes de error genéricos; ahora `describeRecorderError()` distingue permiso denegado, pantalla ocupada, etc.
- **Nota Safari**: `ctx.filter` no existe en versiones antiguas; se documenta y se degrada sin romper la captura.

### 3.4 Voz (`src/features/exploration/components/VoiceControl.tsx`)
- Firefox no implementa Web Speech API: el botón se oculta y se muestra "Voz (Chrome/Edge/Brave)".
- **Error**: Chrome corta la escucha tras silencios y no se reiniciaba; ahora `onend` reinicia si sigue activo.
- **Error**: solo se manejaba `not-allowed`; ahora se manejan `service-not-allowed`, `audio-capture`, `network`, `no-speech`, `aborted`, con bandera para no reiniciar en bucle tras un error fatal.
- **Nota Brave**: el reconocimiento de voz usa el servicio de Google; Brave Shields puede bloquearlo. Desactivar Shields para el sitio o usar Chrome/Edge.

### 3.5 Carga de objetos 3D (`src/App.tsx`, `public/`)
- **Tamaños actuales**:
  | Archivo | Tamaño |
  |---|---|
  | `public/corazonfilial.glb` (por defecto) | 26.9 MB |
  | `public/corazon.glb` | 17.5 MB |
  | `public/corazon-optimized-gltfpack.glb` | 16.4 MB |
  | `public/corazon_transparente.glb` | 16.3 MB |
  | `public/corazoncompleto.glb` (modo Navegación) | 11.6 MB |
- **Evaluación**: el modelo por defecto pesa 26.9 MB; con RNF-02 (carga < 5 s en banda ancha) el margen es muy justo. Existe `corazon-optimized-gltfpack.glb` (16.4 MB, comprimido con gltfpack/meshopt, que `model-viewer` decodifica de forma nativa) sin usar. Se recomienda validar que conserva los nombres de nodos/hotspots y usarlo como fuente por defecto, o recomprimir con Draco. No se cambió el `src` para no romper los hotspots sin validación visual.
- **Error**: el evento `error` de `<model-viewer>` (CustomEvent con `detail.sourceError`) no se registraba con detalle; ahora se escucha con `addEventListener('error')`, se registra en consola con `src` y detalle, y se muestra el archivo real que falló (antes siempre decía `corazonfilial.glb`).
- **Error (introducido y corregido en esta revisión)**: reiniciar el estado de carga en cada cambio de modo dejaba el overlay pegado porque `model-viewer` no reemite `load` si el `src` no cambia; ahora solo se reinicia el loader si el `src` cambia realmente.
- **Riesgo abierto**: `model-viewer` y MediaPipe se cargan desde CDNs externos (`ajax.googleapis.com`, `cdn.jsdelivr.net`). Si la red o un bloqueador los impide, el visor 3D no se define (`<model-viewer>` queda como etiqueta desconocida) y los gestos muestran el timeout de 15 s. Se recomienda autoalojar ambos scripts en `public/` para entornos sin internet o con Shields.

## 4. Cómo probar

1. `npm run build` (typecheck + build) debe terminar sin errores.
2. `npm run dev` en `http://localhost:3000` (contexto seguro para cámara) en Chrome, Edge, Brave y Firefox.
3. Entrar como invitado → verificar carga del corazón y progreso.
4. Botón ✋ → conceder cámara → mover, puño, índice, shaka.
5. Denegar cámara → debe verse el mensaje de permiso denegado (no error silencioso).
6. Botón Grabar Pantalla y Capturar → revisar descarga del archivo.
7. Modo Navegación → cambiar Cara Externa/Interna → el loader debe aparecer y desaparecer.
8. Voz: probar en Chrome/Edge/Brave; en Firefox debe verse el botón deshabilitado con aviso.
9. eShare: abrir desde eShare; si falta cámara, revisar el aviso superior y las instrucciones de la sección 3.2.

## 5. Resultados de las pruebas (16 dic 2026)

Pruebas automatizadas con Chrome 159 y Edge 159 reales en modo headless (perfil aislado, `--use-fake-ui-for-media-stream` para conceder permisos) contra `npm run dev` en `http://127.0.0.1:3000`. Gestos y voz simulados con video Y4M de fotos de manos y un `SpeechRecognition` de prueba.

| Prueba | Chrome 159 | Edge 159 | Notas |
|---|---|---|---|
| Login / Invitado | OK | OK | — |
| Carga del modelo (`corazonfilial.glb`, 26.9 MB) | OK, ~31 s | OK, ~37 s | Lento por WebGL por software en headless; sin errores de red |
| Cámara real (vídeo 320×240) y MediaPipe | OK | OK | Sin errores; lienzo de guías dibujado |
| Gesto rotar (palma descentrada) | OK | OK | `camera-orbit` cambia de forma continua |
| Gesto zoom (índice) | OK | OK | Fórmula original: baja hasta 2% para ver el interior del modelo |
| Gesto voz (shaka) | OK | OK | Estado “VOZ” y lista de comandos visibles |
| Gesto puño (parar) | No verificado | No verificado | La foto de puño sintética no fue detectada por MediaPipe |
| Voz: botón y estado “ESCUCHANDO...” | OK | OK | Sin errores en pantalla |
| Voz: comando “aorta” reconocido y ejecutado | OK (simulado) | OK (simulado) | No se pudo validar el reconocimiento real con audio simulado en headless |
| Captura de pantalla (PNG) | OK, ~479 KB | OK | Imagen válida 1384×749 |
| Grabación de pantalla (MP4) | OK, ~140 KB | OK | `getDisplayMedia` + `MediaRecorder` funcionan |
| Errores de consola / peticiones fallidas | 0 | 0 | Hay avisos internos de TensorFlow Lite (inalofensivos) |

**Nota sobre el zoom** (`useHandControl.ts`): se mantiene la fórmula original `zoomTarget = 220 - (dPinch * 600)`, con radio mínimo 2%. Permite acercar la cámara hasta el interior del modelo. Si el gesto de índice se mantiene extendido (sin pinza), el zoom baja hasta el mínimo en ~1,5 s.

**Pendiente de validar con hardware real**: reconocimiento de voz con micrófono real y gesto de puño con una mano real (los apuntes de MediaPipe sobre fotos no son fiables), y el tiempo de carga del modelo con GPU y en producción.
