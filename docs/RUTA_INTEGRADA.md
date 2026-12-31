# Ruta integrada por órgano

Documenta lo que se añadió a la fase 1 para que la anatomía, la fisiología y la
patología se estudien juntas y no por separado.

## 1. La idea

Cada órgano tiene **una sola ruta de cuatro etapas, sobre el mismo modelo 3D**:

| Etapa | Materia | Qué hace el estudiante |
|---|---|---|
| 1. Estructura | Anatomía | Toca una estructura y ve, al lado, qué hace y qué pasa si falla |
| 2. Simulación | Fisiología | Predice, mueve parámetros y ve responder al órgano |
| 3. Casos | Patología | Resuelve un caso por pasos: señala, explica, diagnostica, decide |
| 4. Repaso | Memoria | Responde de nuevo, con intervalos crecientes |

El modelo 3D nunca se cambia de pantalla: es el mismo cuerpo del atlas,
aislado en el órgano que toca. Eso es lo que une las tres materias.

Órganos cubiertos: corazón, pulmones, hígado y vía biliar, riñón, estómago y
duodeno, páncreas, encéfalo, apéndice y hombro.

## 2. Qué se tocó y qué no

**Intacto, byte por byte**: todo el módulo de Evaluación docente
(`src/features/quiz/components/Evaluation.tsx` y sus seis vistas,
`src/features/quiz/types/evaluation.ts`, `src/features/quiz/services/evaluationApi.ts`,
`src/features/evaluation/services/*`), las migraciones 0001 a 0005 y `api/chat.js`.

**Archivos nuevos**

```
src/features/learning/          la ruta completa
  types.ts                      contrato de datos de una ruta
  useAtlasBridge.ts             puente con el atlas 3D
  engine/math.ts                utilidades numéricas
  engine/review.ts              repaso espaciado y racha
  data/index.ts                 registro de rutas y emparejado con el atlas
  data/routes/*.ts              nueve órganos: estructuras, simulador, casos, repaso
  services/progressService.ts   Supabase con respaldo en el navegador
  services/tutorService.ts      tutor con pistas graduadas
  components/*.tsx              estación, etapas, gráfica, tutor, RA
src/features/home/HomeModule.tsx  pantalla de Inicio
supabase/migrations/0006_learning_route.sql
```

**Archivos existentes, solo con añadidos**

| Archivo | Cambio |
|---|---|
| `public/anatomy/app.js` | Bloque aditivo al final: avisa qué estructura se eligió y acepta órdenes para aislar, resaltar y animar. Envuelve `renderInfo`, `select`, `deselect` y `fitView` conservando el comportamiento original |
| `public/anatomy/index.html` | Estilos del modo ruta y de los botones de la ficha |
| `src/App.tsx` | Modo `HOME` y paso del órgano inicial al módulo de Anatomía |
| `src/features/anatomy/AnatomyModule.tsx` | Monta la estación de la ruta sobre el iframe |
| `src/shared/types/index.ts` | `AppMode.HOME` |
| `src/shared/ui/ModuleSelector.tsx` | Pestaña «Inicio» |
| `src/store/slices/appModeSlice.ts` | La app arranca en Inicio |
| `package.json` | Declara `three`, que ya se usaba sin estar listado |

Al cerrar la ruta, el atlas vuelve exactamente al estado en que estaba:
selección, capas, cámara y rotación automática.

## 3. Cómo añadir un órgano

Crea `src/features/learning/data/routes/<organo>.ts` siguiendo el tipo
`OrganRoute` y regístralo en `data/index.ts`. Lo único delicado son los nombres
de estructura: deben existir tal cual en `public/anatomy/data/anatomia.js`.
Un nombre con `@` delante designa un grupo completo del atlas.

Para comprobarlos, `npm run check:atlas` recorre las rutas y avisa de los
nombres que no existen.

## 4. Base de datos

Tres tablas nuevas, con RLS por `auth.uid()`:

- `learning_progress`: avance por órgano (etapas, casos, escenarios, aciertos).
- `learning_reviews`: cola de repaso. Cajas 0 a 4 → 1, 3, 7, 16 y 35 días.
- `learning_events`: bitácora para la racha diaria y la analítica.

En modo invitado, o si falla la red, todo se guarda en `localStorage` con la
misma forma de datos y nada se pierde.

## 5. El tutor

`services/tutorService.ts` usa el mismo `/api/chat` que ya existe (Gemini con
respaldo en OpenRouter). El contrato es distinto al de un chat libre:

1. Pide primero el intento del estudiante.
2. Responde en tres niveles: orientación, mecanismo, respuesta completa.
3. El contexto (órgano, etapa, estructura, caso) lo fija la app, no el usuario.
4. Cada respuesta lleva el aviso de que la IA puede equivocarse.

## 6. Límites declarados

Los simuladores son modelos didácticos, no clínicos. Cada uno muestra en
pantalla qué calcula y qué deja fuera. Dos ejemplos que conviene conocer:

- **Corazón**: resistencia fija, sin barorreflejo. Si subes mucho la
  contractilidad, la presión se dispara; el simulador lo avisa.
- **Apéndice**: la secuencia obstrucción → presión → isquemia es el modelo
  clásico y está discutida. Aparece rotulada como tal.

El contenido clínico debe ser revisado por un docente médico antes de usarse
con estudiantes. El informe de investigación que acompaña a este trabajo lista
qué quedó verificado contra guías y qué sigue pendiente.
