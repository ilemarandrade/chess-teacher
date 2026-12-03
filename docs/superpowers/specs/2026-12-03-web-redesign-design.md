# Rediseño del frontend: diseño neo-brutalista sobre Gemini Live

Fecha: 2026-12-03. Rama: `feat/gemini-live-experiment`. Parte de `2026-12-03-gemini-live-experiment-design.md` (lógica de la llamada) y de su informe (`reports/2026-12-03-gemini-live-experiment-report.md`, resultado: *conditional go*).

Diseño de referencia (canvas, público): https://claude.ai/artifact/78q2uFg6jLaPUh2uMRoiGN

## Intención

El experimento de Gemini Live demostró que la llamada de voz funciona, pero solo existe como página desechable (`live.html`, sin estilos). Se quiere convertir la app real en la experiencia del diseño: inicio, tour, mapa de módulos, **lección en llamada con tablero** y prueba final, con `react-router` y construida en pasos pequeños que siempre dejan la app funcionando. Es una demo de portafolio.

Regla de contenido: **cada elemento de una vista corresponde a una función real del backend o de Gemini Live.** Lo que el diseño muestra y no tiene respaldo se oculta, no se inventa.

## Objetivos

1. Rutas con `react-router`: `/`, `/tour`, `/modulos`, `/leccion/:moduleId`, `/prueba`, con guardas (sin nombre → `/`; módulo bloqueado o prueba bloqueada → `/modulos`).
2. Sistema visual del canvas (tokens en `@theme` de Tailwind; botones, tarjetas, chips, barras segmentadas, encabezado) como componentes React reutilizables, responsive (escritorio y móvil del canvas).
3. Pantalla de lección conectada a `startLiveSession`: tablero, subtítulos, contador de avisos, tiempo restante, silenciar, ocultar tablero, colgar, y los estados de conexión, error, límite y cierre.
4. Prueba final con resultado (aprobado, reprobado, errores de carga y calificación).
5. Pasos atómicos: cada uno termina con pruebas verdes (`vitest`), `tsc -b` y `oxlint` limpios, y un commit propio.

## No objetivos

- "Continuar" que reanuda en el segmento donde quedó el alumno, y guardar `segmentByModule` (**queda para después**; ver Pendientes).
- Modo texto / "Escribir" (pospuesto; la pantalla 4c del canvas queda marcada como pospuesta).
- Selector de voz y "Voz" en el encabezado (en Live la voz es fija; la prueba conserva su casilla "Leer preguntas en voz alta").
- Indicador Escuchando / Hablando / Pensando.
- Títulos por segmento en los `.md`.
- Mejorar las instrucciones del tutor, cambiar el modelo o los topes de costo (otro trabajo; ver el informe del experimento).
- Borrar la lección por turnos (`Lesson.tsx`, `voice/*`, `/api/lesson`) o `live.html`: se conservan sin ruta.

## Anti-objetivos (fallaría aunque "funcione")

- Una vista muestra algo que el backend no produce (por ejemplo "En curso 2 de 3 vistas" sin que exista reanudación).
- La interfaz depende de que el modelo se comporte: tablero, rótulo, avisos y cierres salen del estado validado por el controlador, nunca del texto del modelo.
- Un paso deja la app rota entre commits.
- La clave de Gemini o datos del proveedor llegan al navegador o a un mensaje de error.

## Enfoques considerados

El usuario fijó el cómo en lo grueso (react-router, pasos atómicos, solo elementos con respaldo). Lo demás es decisión mía:

- **A. En el lugar, pantalla por pantalla (elegido).** Instalar el router, convertir `App.tsx` en rutas y migrar una pantalla por commit sobre componentes nuevos. Cada commit es ejecutable. Costo: durante unos pasos conviven estilos viejos y nuevos.
- B. Capa `ui/` paralela y cambio al final. Evita mezcla, pero duplica pantallas y retrasa ver algo funcionando.
- C. Reescritura de golpe. Rápida de pensar, imposible de revisar ni de revertir por partes.

Estilos: **Tailwind CSS** (decisión del usuario). Los tokens del canvas (colores, sombras duras, bordes de 3 px, tipografía) se declaran una vez en `@theme` dentro de `index.css`, y los componentes se escriben con clases de utilidad. Sin hojas CSS por componente ni CSS-in-JS.

## Mapa vista → backend

| Elemento del diseño | Fuente real |
|---|---|
| Nombre, idioma es/en | `Progress`, `detectLang`, `t()` (i18n existente) |
| Tarjeta de módulo: título, objetivos, "N lecciones" | `/api/modules` (`title`, `objectives`, `segments`) |
| Completado / Repasar / Bloqueado, barra de progreso, desbloqueo en orden | `Progress.completed` (reglas de `ModuleMap` actual) |
| Tablero y rótulo "Jugada N de M · SAN" | `onBoard({fen, moves, applied})` (el rótulo se deriva con `moveLabel`) |
| Chip "Lección N de M" | `onSegment(index)` y `segments.length` |
| "Quedan mm:ss" | `maxSessionSeconds` del token |
| Subtítulos | `onCaption(role, text)` |
| Avisos 0/3 | `controller.state.strikes` (evento `strike`) |
| Silenciar | dejar de llamar `sendAudio` |
| Ocultar tablero | estado local de la vista |
| Colgar | `hangUp()` |
| Conectando, micrófono denegado, error | secuencia token → `startMicrophone` → `transport.connect` → primer audio; `finish('error')` |
| Límites (diario, global, espera) | 429 de `/live/token` con `reason` (`ip_limit`, `global_limit`, `cooldown`) |
| Cierres (completado, faltas, tiempo) | `onClosed('finished' \| 'off_topic_limit' \| 'time_limit')` |
| Prueba: preguntas, resultado, reintento | `/api/exam`, `/api/exam/grade` |
| "Leer en voz alta" | `voice/output` (Web Speech), solo en la prueba |
| Tour, paso del micrófono | barra de volumen con `getUserMedia` + `AnalyserNode` (local, sin llamada de pago) |

## Decisiones

De la conversación (del usuario): react-router; pasos atómicos; solo elementos con backend; sin indicador de estado de llamada; sin pantalla "6 · Estados" (los estados viven en la lección); descripción del módulo = `objectives`; rótulo de jugada derivado del controlador; tour con medidor de volumen; sin "Voz" en el encabezado; modo texto pospuesto; reanudación pospuesta.

Mías (revisar):

- `createBrowserRouter`; el despliegue necesita fallback a `index.html` (se anota en el README). No se ha fijado hosting.
- `/tour` es una ruta con el paso a paso del diseño (reemplaza a `driver.js` en el flujo nuevo). Se muestra una vez tras poner el nombre, usando `tourSeen`. `driver.js` y `voice/*` quedan en el repo mientras exista código viejo sin ruta.
- Sin reanudación, el módulo a medias se muestra como "Empezar" (no "En curso"). Terminar la llamada con `finished` sí marca el módulo como completado (para desbloquear el siguiente).
- Tipografía Space Grotesk por `<link>` de Google Fonts, como el canvas, expuesta como `font-sans` en `@theme`.
- Tailwind v4 con `@tailwindcss/vite` (sin `tailwind.config.js`). Hay que comprobar al instalar que la versión soporta la de Vite del proyecto; si no, se fija la versión compatible.
- Textos nuevos de estados en es/en dentro del i18n existente.
- Cambios mínimos de backend/lógica: `objectives` en `/api/modules`; `onBoard` con `moves` (el rótulo se deriva con `moveLabel`); callback `onSegment`; `experiment.tsx` (`live.html`) se ajusta al nuevo payload.

## Orden de los pasos (cada uno = un commit verde)

1. `react-router`, Tailwind (plugin de Vite, `@theme` con los tokens), fuente, esqueleto de rutas con guardas (las pantallas actuales cuelgan de las rutas; el `index.css` viejo convive hasta que se migra cada pantalla y se elimina en el paso 11).
2. `/api/modules` con `objectives` (+ tipo y prueba).
3. Controlador y sesión: `onBoard` ampliado y `onSegment` (+ pruebas; ajuste de `experiment.tsx`).
4. Componentes base con Tailwind: Button, Card, Chip, barra segmentada, Header (idioma y ayuda), con pruebas.
5. Inicio (`/`).
6. Mapa de módulos (`/modulos`).
7. Lección: carcasa, tablero, subtítulos, tiempo, avisos y controles.
8. Lección: conectando, micrófono, error, límites y cierres.
9. Prueba y resultado (`/prueba`).
10. Tour (`/tour`) con medidor de volumen.
11. Móvil y accesibilidad (foco, `aria-live`, contraste); eliminar el CSS viejo; README.

## Se deja al implementador

Estructura exacta de carpetas, nombres de componentes, cómo agrupar las clases repetidas (componentes React, no `@apply`), copy exacto de los textos nuevos, detalles de animación, y el umbral del medidor de volumen.

## Pendientes

- Punto 1: reanudar en el segmento donde quedó (token con `startSegment` validado en servidor, instrucciones desde ese segmento, controlador inicial, guardar `segmentByModule`). Al hacerlo se muestra "En curso · N de M vistas".
- Modo texto; mejoras de instrucciones del tutor; borrar código por turnos si se decide.
