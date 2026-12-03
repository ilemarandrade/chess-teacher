# Chess Teacher — Diseño del prototipo (laboratorio)

Fecha: 2026-12-03 · Estado: pendiente de aprobación (v2: respuesta por voz, idioma según navegador, tour guiado)

## Intención y por qué

Validar la idea de un **tutor de ajedrez con IA que habla y escucha**: da un curso básico por módulos cortos, muestra jugadas en un tablero 2D, atiende interrupciones y preguntas, y al terminar aplica una prueba con nota. Es un **laboratorio**: si funciona se escala a producto; mientras tanto vive en el portafolio. Por eso se prioriza que funcione de punta a punta, que sea barato de probar en local y que cada pieza sea reemplazable (voz, persistencia, modelo).

## Objetivos

- Flujo completo: bienvenida (nombre) → **tour guiado** → mapa de módulos con progreso → clase hablada → prueba → calificación.
- Español o inglés según el idioma del navegador (voz, reconocimiento, interfaz, contenido y prueba).
- Agente definido con LangChain/LangGraph, con trazas visibles en LangSmith.
- Voz de salida y entrada con Web Speech API (botón para hablar).
- Tablero 2D que reproduce jugadas de ejemplo mientras el agente explica.
- Todo se desarrolla y prueba en local; despliegue posterior: frontend en Cloudflare Pages, API en Railway.

## No-objetivos (v1)

Login o cuentas, base de datos, ejercicios jugados en el tablero, Chatterbox/otro TTS, varios agentes, motor de ajedrez (Stockfish), pagos, idiomas distintos de español e inglés.

## Anti-objetivos (fallaría aunque "funcione")

- Que el LLM invente posiciones o jugadas de ajedrez: todo lo que se muestra en el tablero sale del `.md` y se valida con `chess.js`.
- Que el progreso o la nota dependan de lo que "opine" el LLM.
- Sesiones largas: cada módulo dura alrededor de 1 minuto hablado.
- Que la clave de API llegue al navegador.

## Alternativas consideradas (agente)

| Opción | Resumen | Resultado |
|---|---|---|
| A. Un agente libre con herramientas | El LLM decide el flujo | Descartada: impredecible, caro, rompe el límite de tiempo |
| **B. Grafo con flujo controlado por código (LangGraph)** | El código decide el paso; el LLM solo habla dentro de cada paso | **Elegida** |
| C. Varios agentes con enrutador | Tutor, respondedor, examinador | Descartada para v1: sobreingeniería; se puede evolucionar desde B |

También decididas en la conversación: voz con Web Speech (migrable a Chatterbox vía adaptador), persistencia en `localStorage` (sin base de datos), curso híbrido (el LLM redacta los `.md` una vez, el autor los revisa), prueba solo de opción múltiple.

## Arquitectura

Monorepo con npm workspaces:

```
chess-teacher/
  apps/web        React + Vite (Cloudflare Pages)
  apps/api        Express + LangChain/LangGraph (Railway)
  content/es/     curso en .md + prueba en español (la API los lee)
  content/en/     lo mismo en inglés
  docs/
```

**API sin estado.** El navegador guarda el progreso y envía en cada petición el estado necesario (módulo, segmento, fase, texto del usuario). La API ejecuta **un paso del grafo** y responde por streaming (SSE) con texto, eventos de tablero y el nuevo estado.

### Grafo de una clase (LangGraph)

Nodos de código: `saludo`, `¿más segmentos?`, `módulo completo`. Nodos de decisión por voz: `¿quedó claro?` y `cierre` ("¿tienes preguntas?"): la respuesta hablada del usuario se clasifica con el LLM en salida estructurada (sí / no / repite / duda con su texto), de modo que "sí, claro", "no entendí" o "repite lo del caballo" funcionen sin botones. Nodos con LLM: `narrar` (convierte el segmento del `.md` en habla natural personalizada con el nombre; solo puede usar el texto y las jugadas del segmento), `aclarar` (explica el segmento de otra forma), `responder` (pregunta del usuario; solo con el contenido del módulo; si no corresponde al módulo, lo dice y vuelve al cierre). Diagrama visual compartido en la sesión de brainstorming (`grafo-clase.html`).

Interrupciones: el usuario corta la voz (`speechSynthesis.cancel`) y elige "repite" (se vuelve a reproducir el texto ya generado, sin LLM) o hace una pregunta (entra a `responder` con el módulo y segmento actuales y luego retoma).

### Prueba

Sin LLM. Saludo hablado previo → preguntas de opción múltiple una a una → calificación por código en la API (las respuestas correctas nunca viajan al navegador) → nota. Se habilita solo con todos los módulos completos.

### Voz

Interfaz `VoiceOutput { speak(texto, idioma); stop(); onEnd }` con un solo adaptador: Web Speech. Voz elegida automáticamente por idioma (`es-*`), con selector opcional. Entrada: botón "mantener para hablar" con `SpeechRecognition` (Chrome/Edge; en otros navegadores se ofrece escribir y botones Sí / Repite / Duda). Para que las preguntas del agente se respondan con naturalidad, **el micrófono se abre solo unos segundos después de que el agente termina de hablar** en `¿quedó claro?` y `cierre` (así no capta su propia voz); el botón sigue sirviendo para interrumpir en cualquier momento. El idioma de voz y reconocimiento sale de `navigator.language` (`es-*` → español; cualquier otro → inglés), con un cambio manual en la cabecera. El texto del agente se envía en frases cortas para hablar mientras se genera. Cambiar a Chatterbox después significa agregar un adaptador (audio por frase desde un servicio en GPU serverless) sin tocar el agente.

### Tour guiado

Se lanza la primera vez, justo después de escribir el nombre, y se puede repetir desde un botón "Ayuda". Pasos: 1) mapa de módulos y barra de avance ("2 de 5 módulos"); 2) controles de la clase (pausar, repetir, siguiente); 3) botón de hablar: pide el permiso del micrófono y prueba la voz del agente con una frase de ejemplo (esto también desbloquea el audio, que los navegadores exigen tras un gesto del usuario); 4) tablero; 5) la prueba: aparece bloqueada con el aviso "completa N módulos más" y el tour explica que se activa al terminar todos y que devuelve una nota. La interfaz muestra siempre el progreso y cuántos módulos faltan para la prueba. Se implementa con una librería ligera de tours (p. ej. driver.js) o un componente propio; elige el constructor.

### Persistencia

Interfaz `ProgressStore` con un adaptador `localStorage`: nombre, idioma, tour visto, módulos completados, segmento actual, resultado de la prueba.

### Contenido

Cinco módulos en español y los mismos en inglés, de unos 4 segmentos cada uno (alrededor de 130–150 palabras habladas por módulo): 1) tablero y piezas, 2) cómo se mueven, 3) captura y jaque, 4) jaque mate y tablas, 5) principios de apertura. Formato `.md`: front-matter (id, título, objetivos) y segmentos, cada uno con su texto base y, opcionalmente, un bloque de tablero (FEN inicial + lista de jugadas en SAN, validadas con `chess.js` en una prueba de contenido). La prueba tiene un archivo propio con preguntas, opciones y respuesta correcta.

### Modelo y observabilidad

LangChain con OpenAI como proveedor inicial (modelo económico, configurable por variable de entorno); el proveedor es intercambiable por Anthropic cambiando configuración. LangSmith se activa con variables de entorno (`LANGSMITH_TRACING`, `LANGSMITH_API_KEY`, proyecto). Claves solo en `.env` de la API (no se versiona; se incluye `.env.example`).

### Despliegue y pruebas

Local primero: un solo comando levanta web y API. Después: build estático en Cloudflare Pages, API en Railway; CORS abierto en v1 (decisión del autor); un límite simple de peticiones por IP para acotar costo. Antes de compartir la demo públicamente conviene restringir CORS al dominio del frontend.

## Decisiones del autor del diseño (a revisar)

- Nota mínima para aprobar: 70 % sobre 10 preguntas (2 por módulo). Ajustable.
- Las respuestas a `¿quedó claro?` y `cierre` se interpretan con el LLM (salida estructurada); el micrófono se abre solo tras la pregunta, con botones como respaldo donde no hay reconocimiento de voz.
- "Repite" reproduce el texto ya generado, sin llamar al LLM.
- Límite simple de peticiones por IP desde v1; CORS abierto por decisión del autor.
- Idioma: `navigator.language`, español si empieza por `es`, inglés en los demás casos, con cambio manual.
- El contenido en inglés lo redacta el LLM como el español y lo revisa el autor.
- Retomar tras recargar: sin checkpointer (la API sigue sin estado). El navegador guarda el segmento en curso de cada módulo; al volver, el agente pregunta si retoma donde iba o empieza desde el inicio (voz con palabras clave más dos botones). Retomar vuelve a narrar el segmento donde iba, no la frase exacta; se pierden las preguntas libres de esa sesión.
- El tour pide el permiso del micrófono y prueba la voz como parte del recorrido.

## Qué queda al constructor

Elección exacta del modelo de OpenAI, estilo visual de la UI, redacción final de los módulos y las 10 preguntas (borrador por LLM y revisión del autor), estructura interna de carpetas de cada app y la política de reintentos ante errores del LLM o de la voz del navegador.
