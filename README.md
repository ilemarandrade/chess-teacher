# Chess Teacher

Prototipo (laboratorio) de un tutor de ajedrez con IA que **habla y escucha**: curso básico en 5 módulos cortos, tablero 2D, prueba de opción múltiple con nota. Español e inglés según el navegador.

- `apps/web` — React + Vite (Cloudflare Pages)
- `apps/api` — Express + LangGraph + OpenAI vía LangChain (Railway)
- `content/{es,en}` — curso en `.md` y prueba en `exam.json`
- `docs/superpowers/` — diseño (`specs/`) y plan de implementación (`plans/`)

## Cómo funciona el agente

El flujo de la clase es un grafo de LangGraph (`apps/api/src/lesson/graph.ts`, con el recorrido comentado al inicio del archivo). El **código** decide el recorrido y el LLM solo habla dentro de algunos pasos (narrar, aclarar, responder). La API no guarda estado: el navegador envía `{segmentIdx, phase}` en cada petición y guarda el avance en `localStorage`.

## Requisitos y arranque local

Node 20+.

```bash
npm install
cp .env.example .env        # en la raíz; completa OPENAI_API_KEY (y LANGSMITH_* si quieres trazas)
npm run dev                 # API en :3001 y web en :5173 (Vite hace proxy de /api)
npm test                    # pruebas de api y web
```

Usa **Chrome o Edge** para probar la voz: el reconocimiento de voz (`SpeechRecognition`) no existe en Firefox; allí la clase funciona con botones y texto.

### Variables de entorno

| Variable | Dónde | Uso |
|---|---|---|
| `OPENAI_API_KEY` | api | obligatoria |
| `OPENAI_MODEL` | api | por defecto `gpt-4o-mini` |
| `LANGSMITH_TRACING`, `LANGSMITH_API_KEY`, `LANGSMITH_PROJECT` | api | trazas en LangSmith (opcional) |
| `PORT` | api | por defecto 3001 |
| `VITE_API_URL` | web (build) | URL pública de la API en producción |

### Verificación manual del LLM y LangSmith

```bash
cd apps/api && npx tsx --env-file=../../.env scripts/ping-llm.ts
```

Con `LANGSMITH_TRACING=true` deben aparecer dos trazas en LangSmith (clasificación y streaming).

## Cambiar de proveedor

El grafo solo conoce la interfaz `LessonLlm` (`apps/api/src/llm.ts`). Para usar Anthropic: instalar `@langchain/anthropic` y cambiar `ChatOpenAI` por `ChatAnthropic` en `createLessonLlm`.

## Despliegue

- **API (Railway):** desplegar el repo completo (la API lee `content/`). `railway.json` ya define `npm start` y el healthcheck `/health`. Configurar las variables de la tabla.
- **Web (Cloudflare Pages):** comando de build `npm run build`, directorio de salida `apps/web/dist`, variable `VITE_API_URL` con la URL de Railway.
- **Antes de compartir la demo:** CORS está abierto en v1 (`apps/api/src/app.ts`); restringirlo al dominio del frontend. Hay un límite de 60 peticiones/min por IP.

## Experimento: llamada con Gemini Live

Lección de voz a voz (`/live.html`), separada de la lección por turnos. La API emite una credencial temporal de Gemini bloqueada al tutor del módulo (`POST /api/live/token`); el navegador se conecta directo a Gemini y un controlador (`apps/web/src/live/controller.ts`) valida las herramientas `move`, `next_segment`, `off_topic` y `finish_module`, cuenta las faltas (3.ª falta = cierre) y aplica el límite de duración. Los eventos de texto (sin audio) van a `POST /api/trace` y de ahí a LangSmith.

- Variables (`.env`): `GEMINI_API_KEY` (sin ella el experimento queda desactivado), `LIVE_MODEL`, `LIVE_API_VERSION`, `LIVE_VOICE`, `LIVE_MAX_SESSION_SECONDS`, `LIVE_PER_IP_PER_DAY`, `LIVE_GLOBAL_PER_DAY`, `LIVE_COOLDOWN_SECONDS`. Pon además un tope de gasto en Google Cloud Billing.
- Probar con micrófono: `npm run dev` y abrir `http://localhost:5173/live.html` en Chrome.
- Probar sin micrófono (texto contra Gemini real, usa el controlador real): con la API en marcha, `cd apps/api && npx tsx scripts/live-probe.ts lesson|offtopic|chessq [moduleId] [lang]`. Cada corrida cuesta unos centavos.
- Hechos verificados y resultados: `docs/superpowers/notes/2026-12-03-gemini-live-facts.md` y `docs/superpowers/reports/2026-12-03-gemini-live-experiment-report.md`.

## Voz más natural (siguiente paso)

La voz sale por la interfaz `VoiceOutput` (`apps/web/src/voice/output.ts`). Para usar un TTS neural (por ejemplo Chatterbox en una GPU serverless) basta con escribir otro adaptador; el agente y la API no cambian.

## Verificación manual end-to-end (checklist)

Con claves reales, en Chrome: bienvenida → tour (permitir micrófono) → módulo 1 completo hablado con tablero → elegir otra voz en la cabecera y probarla → ver una demo del tablero jugada a jugada con la voz explicando cada una → decir "explícamelo con otras palabras" dos veces seguidas (debe sonar distinto) → decir "no entendí" tras la pregunta de comprobación (varía cada vez) → interrumpir con una pregunta → "no" en el cierre → mapa con 1 de 5 → recargar a mitad de módulo y probar Retomar / Empezar de nuevo → completar los 5 → la prueba se habilita → nota → repetir un módulo con el navegador en inglés → revisar una traza por paso en LangSmith.
