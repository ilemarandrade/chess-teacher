# Fidelidad visual al canvas: píxel a píxel con datos reales

Fecha: 2026-12-03. Rama: `feat/web-redesign` (sobre el rediseño ya implementado, `2026-12-03-web-redesign-design.md`).

Canvas de referencia: https://claude.ai/artifact/78q2uFg6jLaPUh2uMRoiGN. Copia local de cada pantalla, con su CSS exacto: `docs/superpowers/specs/canvas/*.dc.html`. **Esa copia es la fuente de verdad de medidas, colores, tipografía, iconos y layout.**

## Intención

El rediseño quedó funcional, pero una revisión visual lado a lado mostró que no se parece al canvas: fondo blanco en vez de crema, encabezado distinto, columna estrecha en lugar de los layouts de dos columnas y cuadrícula, títulos pequeños, sin iconos, y la lección sin barra secundaria. El usuario quiere que cada pantalla quede **idéntica al canvas, píxel a píxel**, pero **mostrando solo lo que el backend y Gemini Live producen de verdad**. Es una demo de portafolio: lo que se juzga es lo que se ve.

## Objetivos

1. Cada pantalla reproduce el layout, las medidas, los colores, la tipografía y los iconos de su tablero del canvas, en escritorio (1280 px de ancho) y en móvil (390 px).
2. El contenido sale de datos reales; lo que el canvas muestra sin respaldo se omite (tabla abajo).
3. La lógica no cambia: llamada (`useLiveCall`, `callState`), guardas, progreso, i18n, API. Las pruebas de comportamiento siguen pasando (se ajustan solo selectores y textos que cambien).
4. Cada pantalla se da por terminada con una captura lado a lado (app vs. canvas) en escritorio y móvil, revisada en el navegador.

## No objetivos

- Reanudar en el segmento ("En curso", "2 de 3 vistas", "Continuar"): sigue pospuesto.
- Modo texto (tablero 4c) e indicador Escuchando / Hablando / Pensando.
- Cambios de backend o de la lógica de la llamada.
- Animaciones más allá de los `:hover` del canvas.

## Anti-objetivos

- Una vista muestra algo que el backend no produce.
- Medidas "parecidas" en lugar de las del canvas (se copian los valores, no se aproximan).
- Un commit deja la app rota o las pruebas en rojo.
- Se pierde accesibilidad que ya existía (etiquetas, `aria-live`, foco, botones reales).

## Enfoques considerados

- **A. Calcar cada pantalla desde su HTML del canvas (elegido por el usuario).** Se leen las clases del `.dc.html` (`.hd`, `.hb`, `.btn`, `.card`, `.chip`, `.eyebrow`, `.bd`, …) y se reescribe el marcado de cada pantalla en React con utilidades de Tailwind con los valores exactos (`px-[28px]`, `shadow-[5px_5px_0_#B58863]`). Los componentes `ui/` se alinean a esas clases. Costo: reescribir el marcado de las pantallas; la lógica no se toca.
- B. Retocar clases de lo existente: más rápido, pero la estructura actual es justo lo que no coincide.
- C. Copiar el CSS del canvas tal cual: lo más exacto, pero contradice la decisión del usuario de usar Tailwind.

## Mapa canvas → datos reales

| Canvas | Qué se muestra en la app |
|---|---|
| Encabezado: logo ♞, "Curso de ajedrez", botón 🌐 idioma, botón ⓘ Ayuda | Igual. El botón de idioma cambia es↔en (`Progress.lang`) y se deshabilita en la lección, como hoy. Ayuda lleva al tour, como hoy, y sigue oculto en `/leccion/*`. En móvil, botones solo con icono (`.hb.ic`, 44 px). |
| Inicio: chip, título, subtítulo, campo de nombre, "Comenzar →", tablero | Igual. El tablero es decorativo (`aria-hidden`), con la posición fija del canvas. |
| Tour: pasos 1–5, "Paso N de 5", medidor, Atrás / Siguiente, Saltar | Igual; el medidor sale de `levelMeter` (micrófono local). |
| Módulos: "TUS MÓDULOS / Hola, {nombre}", tarjeta "Tu progreso N de 5", cuadrícula 3×2 | Igual con `/api/modules` y `Progress.completed`. |
| Tarjeta completada (✓, chip "Completado", "Repasar") | Igual. |
| Tarjeta "En curso" (fondo tan, número, "2 de 3 vistas", "Continuar") | El **siguiente módulo disponible** usa ese estilo (fondo tan, número), con **"N lecciones"** y botón **"Empezar →"**, **sin chip "En curso" ni "vistas"** (no hay reanudación). |
| Tarjeta bloqueada (punteada, 🔒, chip "Bloqueado", motivo) | Igual. |
| Tarjeta "Prueba final" (6.ª celda: 10 preguntas, bloqueada o abierta, resultado guardado) | Igual. Abierta cuando `allCompleted`; muestra `examResult` si existe. "10 preguntas" sale del total que da `/api/exam`, o del valor fijo del backend si se conoce sin pedirlo (decisión del implementador). |
| Lección: barra secundaria (← Módulos, "Módulo N · título", chip "Lección N de M", "Quedan mm:ss") | Igual: `onSegment` + `segments`, reloj de `maxSessionSeconds`. Antes de conectar, "Lección" y reloj no se muestran. |
| Lección: tablero + "Jugada N de M · SAN" | `onBoard` + `moveLabel`. |
| Lección: panel Tutor, avisos 0/3, subtítulos, Silenciar / Ocultar tablero / Colgar | Igual con los datos actuales. |
| Lección: Conectando (pasos), paneles de error/límite/cierre | Los estados actuales de `CallScreen`/`CallPanel`, con el estilo de esos bloques del canvas. Los textos ya acordados se conservan. |
| Lección solo llamada (4b): avatar, "En llamada · mm:ss", ondas, Escuchando/Hablando/Pensando | Se usa al ocultar el tablero. "En llamada · mm:ss" = tiempo transcurrido (derivado del reloj). Ondas: icono **estático** decorativo. **Sin** Escuchando/Hablando/Pensando. |
| Lección móvil: chip "Hablando" | Se omite. |
| Prueba: "PRUEBA FINAL", "Pregunta N de 10", barra, opciones A–D (elegida en negro), "Leer preguntas en voz alta", "Siguiente →" | Igual con `/api/exam`. |
| Resultado: chip, título, porcentaje, "N de 10 correctas", cuadrícula de respuestas, nota de 70 %, Reintentar / Volver | Igual con `GradeResult` (`percent`, `correct`, `total`, `passed`, `results[]`). |

## Decisiones

Del usuario: píxel a píxel; solo datos reales; enfoque A; Tailwind.

Mías (revisar):

- La copia de los tableros en `docs/superpowers/specs/canvas/` se versiona como referencia; nadie la importa en código.
- **Textos:** se usan los del canvas en español (p. ej. "Curso de ajedrez", "Aprende ajedrez hablando con tu tutor", "Curso para principiantes") y se traducen al inglés en `i18n/strings.ts`. Donde el canvas usa `{{ … }}` (paneles de la llamada, resultado) se mantienen los textos actuales.
- **Iconos:** los SVG en línea del canvas se copian a un módulo `ui/icons.tsx` (componentes con `aria-hidden`), sin librería de iconos.
- **Responsive:** escritorio y móvil se calcan de sus tableros. Inicio, Tour y Prueba no tienen tablero móvil: debajo de 768 px apilan sus columnas, conservando márgenes y tamaños de letra del móvil de Módulos.
- Los tokens de `@theme` ya coinciden con los colores del canvas; se agregan solo las sombras y medidas que falten. Valores sueltos del canvas van como utilidades arbitrarias (`shadow-[…]`, `text-[44px]`).
- Orden: primero componentes base y encabezado (tocan todas las pantallas), luego una pantalla por commit: Inicio, Tour, Módulos (escritorio y móvil), Lección (escritorio, solo llamada y móvil, con conectando y paneles), Prueba y Resultado.
- Verificación visual: en cada pantalla, captura con Claude in Chrome de la app y del tablero del canvas al mismo ancho; las diferencias visibles se corrigen antes del commit.

- **Qué tablero manda:** el `.dc.html` de cada pantalla. `Main.dc.html` es el tablero del sistema de diseño; sirve de referencia de tokens y componentes, y si difiere de una pantalla, gana la pantalla.
- **Regla de contenido sin datos:** lo puramente decorativo (tablero de Inicio, glifos de piezas, iconos, ondas estáticas) se conserva. Todo lo que afirma algo sobre el alumno o la sesión (conteos, estados, progreso, nombres) sale de datos reales o se omite.
- **Cantidades:** los conteos se calculan (`modules.length`, `segments`, total de preguntas), no se escriben fijos. La cuadrícula es de 3 columnas y fluye en filas; la prueba final va como última celda.
- **Relojes:** solo se muestran. El cierre por tiempo ya lo maneja el controlador (`time_limit`). "En llamada · mm:ss" = `maxSessionSeconds − restante`.
- **Móvil sin tablero propio (Inicio, Tour, Prueba):** no hay referencia píxel a píxel; en 390 px se comprueba que no haya desbordes y que siga el estilo del móvil de Módulos (encabezado, márgenes, tamaños).
- **Verificación:** revisión manual con Claude in Chrome, sin diff automático de píxeles.

## Se deja al implementador

Cómo dividir el marcado en componentes, nombres, cómo agrupar clases repetidas (componentes React, no `@apply`), y qué selectores de prueba ajustar.

## Pendientes

Reanudar en el segmento (mostraría "En curso · N de M vistas" y "Continuar"); modo texto.
