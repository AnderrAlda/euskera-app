# Roadmap de la v1

Este plan lleva el proyecto Expo actual hasta la v1 que describe `docs/VISION.md` en
"Cómo sé que la app está terminada". Parte de `docs/PRODUCT.md`, `docs/ARCHITECTURE.md` y
los ADR de `docs/adr/`. Cada entrada `### Pxx` es un PR y una issue de GitHub.
`scripts/roadmap-issues.mjs` crea las issues a partir de este archivo y se puede volver a
ejecutar sin duplicar nada.

## Reglas para cada PR

- Un PR hace un solo cambio y trae sus propias pruebas.
- Un PR está verificado cuando pasan sus pruebas unitarias, su prueba en vivo y CI. La
  prueba en vivo usa la app real con un escenario concreto y un criterio de éxito.
- La prueba en vivo depende de la máquina:
  - En macOS, `npm run verify` recorre la app en el simulador de iOS con Maestro, con
    capturas y vídeo.
  - En una máquina sin simulador, como el servidor Linux de los turnos autónomos,
    `npm run verify:fast` exporta la app a web y la recorre con Playwright. El PR lo dice
    y deja preparado el flujo de Maestro equivalente en `e2e/`.
  - `scripts/pr-guard.mjs` exige que el último commit del PR esté verificado.
- Un PR que toca audio, voz, notificaciones, compras, gestos o teclado solo cuenta como
  verificado en el simulador o en el iPhone. Si se fusiona verificado solo en web, el PR
  lo dice y el operador lo comprueba después en el iPhone.
- Android: la CI compila la app de Android en Release en cada PR, pero no la ejecuta
  hasta P80.
- Un PR se fusiona en cuanto pasa CI. El operador revisa después en su iPhone.
- Si un PR necesita cambiar el contrato de `docs/ARCHITECTURE.md` o de un ADR, el mismo PR
  cambia también el documento.
- Una entrada con la línea `Operador` necesita una decisión, una cuenta o unas credenciales
  del operador. Su issue lleva la etiqueta `necesita-operador` y ningún turno autónomo la
  empieza hasta que el operador responde y quita la etiqueta.

## Orden y dependencias

Cada PR declara sus dependencias en `Depende de`. Un PR sale de `main` cuando sus
dependencias están en `main`. `node scripts/roadmap-issues.mjs --check` valida que todas
las dependencias existen y van antes, e imprime el orden por oleadas.
`node scripts/roadmap-issues.mjs --next` lee GitHub e imprime la siguiente issue abierta
con todas sus dependencias cerradas y sin la etiqueta `necesita-operador`.

Dos issues anteriores al roadmap siguen abiertas y las cierran entradas de aquí:

- #2 (calibrar el predictor de calidad del audio) bloquea la primera publicación de
  contenido. P07 deja el predictor como paso pendiente y P72 no empieza sin él.
- #5 (comprobar audio sin red, grabación, SQLite y VoiceOver) tiene una casilla por
  capacidad. P13, P18, P32 y P81 marcan cada una.

## Fase 1 · Cimientos

### P01 · ci: lint y verificación web en CI
- Depende de: base
- Toca: `package.json`, `eslint.config.mjs`, `.github/workflows/ci.yml`
- Cambio: ESLint con `typescript-eslint` y la configuración de Expo, con `npm run lint` en la raíz. CI ejecuta el lint y un job nuevo que corre `npm run verify:fast` y sube las capturas como artefacto.
- Se ve: los checks `lint` y `web` aparecen en verde en el PR.
- Verificación: un commit con un error de lint a propósito pone el check en rojo. Se quita antes del merge.

### P02 · feat(schema): paquete `@euskera/schema` con el formato del ADR 0003
- Depende de: base
- Toca: `packages/schema/`
- Cambio: el esquema zod del contenido pasa del prototipo `docs/adr/evidencia/formato/schema.ts` a un paquete del monorepo. Cubre frases, tokens, palabras, ejercicios, lecciones, unidades, historias, episodios, escenas y personajes. Los tipos se derivan del esquema y los identificadores llevan marca.
- Se ve: `packages/core` importa sus tipos de `@euskera/schema`.
- Verificación: tests con la muestra del ADR, que pasa, y con las 5 mutaciones de `neg.ts`, que el esquema rechaza.

### P03 · feat(core): corrector con patrones, erratas y explicaciones
- Depende de: P02
- Toca: `packages/core/src/grade.ts`
- Cambio: `grade` acepta los patrones del ADR 0003 (`[a|b]`, `[a|]` y `{x / y}`). Distingue una errata, que es una distancia de Damerau pequeña sin cambio de sufijo ni de auxiliar, de un error de gramática. Devuelve la explicación de la respuesta incorrecta prevista. Sustituye al corrector provisional.
- Se ve: los 9 casos del corrector del ADR 0003 dan el veredicto esperado.
- Verificación: tests con esos 9 casos y con casos nuevos. `mendian` en lugar de `mendira` es un error, no una errata.

### P04 · feat(pipeline): `npm run content:build` con esquema, integridad, corrector y compilación
- Depende de: P03
- Toca: `pipeline/`, `content/`, `.github/workflows/ci.yml`
- Cambio: las fases 1, 2, 5 y 7 del pipeline de `docs/ARCHITECTURE.md`. Lee `content/`, se para en el primer fallo con el archivo y la ruta del error, y escribe en `dist/` un paquete versionado por nivel MCER. Trae una unidad de muestra. CI ejecuta el pipeline en cada PR.
- Se ve: `npm run content:build` compila la unidad de muestra y una referencia rota falla con su ruta.
- Verificación: un test por fase con contenido roto a propósito. El paquete compilado pasa el esquema.

### P05 · feat(pipeline): reglas pedagógicas
- Depende de: P04
- Toca: `pipeline/src/rules/pedagogy.ts`
- Cambio: la fase 3. Como máximo 7 palabras nuevas por lección, duración estimada entre 3 y 5 minutos y repaso de palabras anteriores en cada lección. El tiempo por tipo de ejercicio es una tabla documentada en el código.
- Se ve: una lección con 8 palabras nuevas detiene la compilación con su id.
- Verificación: un test por regla con una lección que la incumple.

### P06 · feat(pipeline): reglas lingüísticas y reglas del validador como datos
- Depende de: P04
- Toca: `pipeline/src/rules/language.ts`, `content/rules/`
- Cambio: la fase 4. Ortografía batua con un analizador morfológico libre. El PR elige el analizador y mide su tasa de falsos positivos sobre la unidad de muestra. También comprueba que los tokens casan con la frase y rechaza cifras y siglas sin forma hablada en frases con audio. Las reglas del validador viven en `content/rules/` como datos, cada una con un caso que la dispara.
- Se ve: una falta de ortografía, un token que no casa y "12,50 euro" sin forma hablada detienen la compilación.
- Verificación: un test por regla. El PR anota la medida de falsos positivos.

### P07 · feat(pipeline): audio direccionado por contenido con el filtro del ADR 0004
- Depende de: P04
- Toca: `pipeline/audio/`, `docs/adr/0004-voz.md`
- Cambio: la fase 6 en local. Cada clip se nombra con el hash de texto hablado, voz y versión del motor, y entra en el manifiesto del paquete. La síntesis con StyleTTS2-eu y los dos jueces ASR corren en contenedores sin red. El filtro aplica las comprobaciones de señal y los dos jueces. El predictor de calidad queda como paso pendiente hasta cerrar #2, y mientras falte el pipeline no marca el paquete como publicable.
- Se ve: la unidad de muestra sale con su audio y su manifiesto.
- Verificación: generar el audio dos veces. La segunda vez no genera ningún clip. Un clip saturado a propósito se rechaza y se regenera.

### P08 · chore(content): VM desechable en la UE para generar el audio en CI
- Depende de: P07
- Toca: `.github/workflows/content.yml`, `pipeline/audio/vm/`
- Operador: ¿qué proveedor de nube en la UE usamos para la VM desechable del ADR 0004 y quién crea la cuenta y guarda sus credenciales en los secretos de CI?
- Cambio: un job de CI crea la VM, genera el audio que falte, sube los clips y destruye la VM aunque el job falle.
- Se ve: un PR de contenido genera su audio en CI sin ninguna máquina local.
- Verificación: dos ejecuciones seguidas. La segunda no genera nada y en el proveedor no queda ninguna VM viva.

## Fase 2 · La lección

### P09 · feat(ui): sistema de diseño propio con tokens claro y oscuro
- Depende de: P01
- Toca: `apps/mobile/src/ui/`
- Cambio: tokens de color con variante clara y oscura, escala tipográfica que sigue el tamaño de letra del sistema y componentes accesibles: botón, texto, tarjeta y barra de progreso. El texto en euskera lleva `lang="eu"`. Las animaciones respetan el movimiento reducido. La paleta es provisional y lejos del verde de Duolingo. Los nombres de las mecánicas visibles viven en `ui/nombres.ts` con nombres de trabajo, para que P11 los cambie en un solo archivo.
- Se ve: una pantalla de muestra en claro, en oscuro y con letra grande.
- Verificación: un test comprueba el contraste AA de cada par de tokens. En vivo, capturas en claro, en oscuro y con la letra al 200 %.

### P10 · docs(marca): tres propuestas de nombre, mascota, colores y mecánicas
- Depende de: P09
- Toca: `docs/marca/`
- Cambio: tres propuestas completas con raíz vasca. Cada una trae el nombre de la app, una mascota que no es un ave, la paleta, una tipografía con licencia libre y los nombres de XP, racha, protector, vidas, moneda, cofres y ligas. Cada propuesta se contrasta con "Qué NO puede parecer" de `docs/VISION.md` y con una búsqueda del nombre en las tiendas.
- Se ve: `docs/marca/README.md` muestra las tres propuestas con bocetos SVG de la mascota y una captura de la pantalla de muestra con los tokens de cada una.
- Verificación: las capturas salen de la app real con cada juego de tokens.

### P11 · feat(marca): aplicar la propuesta elegida
- Depende de: P10
- Toca: `apps/mobile/src/ui/`, `apps/mobile/app.json`, `apps/mobile/assets/`
- Operador: ¿cuál de las tres propuestas de `docs/marca/` eliges, o qué cambias de una?
- Cambio: tokens, tipografía, icono, pantalla de arranque, mascota y `ui/nombres.ts` con la propuesta elegida.
- Se ve: la app entera usa la marca nueva en claro y en oscuro.
- Verificación: test de contraste con los tokens nuevos. Capturas de todas las pantallas que existan.

### P12 · feat(core): registro de eventos y derivación de XP y racha
- Depende de: P02
- Toca: `packages/core/src/events.ts`, `packages/core/src/derive.ts`
- Cambio: el tipo `ProgressEvent` y la función pura `derive` del ADR 0005, a partir del prototipo `docs/adr/evidencia/estado/proto.ts`. Esta primera versión deriva XP y racha por día local.
- Se ve: `derive` da el mismo estado con los eventos en cualquier orden y con duplicados.
- Verificación: un test de propiedades con 1000 órdenes aleatorios y duplicados, como el del ADR. La racha cuenta el día del evento aunque llegue días después.

### P13 · feat(progress): registro de eventos en SQLite
- Depende de: P12
- Toca: `apps/mobile/src/progress/`
- Cambio: los eventos se guardan con `expo-sqlite` con su id como clave, y el estado se deriva al cambiar el registro. La caché de la derivación se puede borrar sin perder nada.
- Se ve: el progreso sobrevive a cerrar y abrir la app.
- Verificación: en vivo, escribir y leer 10 000 eventos y derivar el estado en menos de 100 ms. La medida va al ADR 0001 y marca la casilla de SQLite de #5 cuando se mide en el iPhone.

### P14 · feat(course): paquete A1 incluido y camino de unidades
- Depende de: P04, P09, P13
- Toca: `apps/mobile/src/course/`, `apps/mobile/src/app/(tabs)/`
- Cambio: la app incluye el paquete compilado y lo valida con `@euskera/schema` al cargarlo. El camino muestra las secciones A1, A2, B1 y B2 con sus unidades y lecciones. Lo desbloqueado sale del estado derivado.
- Se ve: el camino con la unidad de muestra, su primera lección abierta y el resto bloqueadas.
- Verificación: unit del parser con un paquete válido y uno roto. En vivo, captura del camino.

### P15 · feat(lesson): ejecutor de lecciones con traducir y elegir la traducción
- Depende de: P03, P14
- Toca: `packages/core/src/lesson.ts`, `apps/mobile/src/lesson/`, `apps/mobile/src/exercises/`
- Cambio: la máquina de estados de la lección de `docs/ARCHITECTURE.md` es un reductor puro en `core`. La pantalla corrige cada respuesta con `grade`, emite un evento `answer` por respuesta y `lesson_done` al final, y muestra el resumen con XP, precisión y tiempo leídos del estado derivado. Los ejercicios viven en un registro exhaustivo por `kind`. Esta entrada trae `translate`, escribiendo, y `choose_translation`.
- Se ve: una lección de muestra de principio a fin con su resumen.
- Verificación: unit del reductor con cada transición. En vivo, una lección con un fallo y un acierto, y el XP del resumen coincide con `derive`.

### P16 · feat(exercises): banco de palabras, emparejar, completar el hueco y completar el diálogo
- Depende de: P15
- Toca: `apps/mobile/src/exercises/`
- Cambio: los `kind` `translate` con banco de fichas, `match_pairs`, `fill_blank` y `complete_dialogue`. El banco enseña el orden del euskera con el verbo al final.
- Se ve: una lección de muestra que usa los cuatro.
- Verificación: en vivo, cada ejercicio con una respuesta correcta y una incorrecta. Las fichas se pueden tocar con lector de pantalla.

### P17 · feat(exercises): elegir la imagen, leer y responder y pistas por palabra
- Depende de: P15
- Toca: `apps/mobile/src/exercises/`
- Cambio: los `kind` `choose_image` y `read_answer`. Tocar una palabra de una frase muestra su glosa, su lema y su caso, por ejemplo "mendira = mendi + -ra (a la montaña)".
- Se ve: la pista de `mendira` en una frase de muestra.
- Verificación: en vivo, los dos ejercicios y la pista. Unit de la composición de la pista a partir de los tokens.

### P18 · feat(audio): audio sin red y ejercicios de escucha
- Depende de: P07, P15
- Toca: `apps/mobile/src/audio/`, `apps/mobile/src/exercises/`
- Cambio: `expo-audio` reproduce los clips del paquete sin red. Las frases de los ejercicios suenan al mostrarse. Llegan los `kind` `listen_type` y `listen_choose`.
- Se ve: una lección de escucha completa en modo avión.
- Verificación: en vivo en web, los dos ejercicios con el audio de la unidad de muestra. El tiempo del toque al sonido, menos de 150 ms, se mide en el iPhone y marca la casilla de audio de #5.

### P19 · feat(lesson): explicación del error, respuesta alternativa, revisión y reportar un problema
- Depende de: P15
- Toca: `apps/mobile/src/lesson/`
- Cambio: un fallo muestra por qué está mal, en castellano. Una respuesta correcta distinta de la principal muestra la otra forma. Una errata se acepta y se señala. Al final, la revisión agrupa los fallos por etiqueta gramatical. Cualquier ejercicio se puede reportar y el reporte queda como evento `report`.
- Se ve: un fallo de ergativo con su explicación y la revisión agrupada.
- Verificación: en vivo, una errata, un error previsto y un reporte. Unit de la agrupación por etiqueta.

### P20 · feat(settings): sonido, vibración, habla y escucha
- Depende de: P18
- Toca: `apps/mobile/src/app/ajustes.tsx`
- Cambio: ajustes para el sonido, la vibración y el tema. Los ejercicios de habla y de escucha se pueden desactivar durante una hora o para siempre. Si se desactivan, el generador de la lección los sustituye por ejercicios de escritura.
- Se ve: con la escucha desactivada, la lección no trae ejercicios de escucha.
- Verificación: unit del sustituto en el generador. En vivo, desactivar y comprobar la lección siguiente.

## Fase 3 · Primeros pasos

### P21 · feat(onboarding): bienvenida, motivo, meta diaria y nivel declarado
- Depende de: P14
- Toca: `apps/mobile/src/onboarding/`
- Cambio: la bienvenida con la mascota, el motivo para aprender con los cuatro de la visión, la meta de 5 a 15 minutos y el nivel declarado, que incluye "lo aprendí y lo he olvidado". Las respuestas se guardan en el dispositivo.
- Se ve: un usuario nuevo recorre las cuatro pantallas y llega al camino.
- Verificación: en vivo, el recorrido completo y otra vez tras reiniciar, que no lo repite.

### P22 · feat(core): prueba de nivel adaptativa con resultado MCER
- Depende de: P16, P21
- Toca: `packages/core/src/placement.ts`, `apps/mobile/src/onboarding/`
- Cambio: un test adaptativo que sube o baja de dificultad según las respuestas y coloca al usuario en una unidad del camino. El resultado se expresa en MCER, de A1 a B2. Se ofrece a quien declara que ya sabe algo.
- Se ve: un usuario que acierta todo acaba más adelante en el camino que uno que falla todo.
- Verificación: unit del algoritmo con respondedores simulados de cada nivel. En vivo, la prueba completa.

### P23 · feat(onboarding): primera lección antes del registro
- Depende de: P19, P21
- Toca: `apps/mobile/src/onboarding/`
- Cambio: tras el onboarding, el usuario hace la primera lección sin cuenta. Es una situación real, como pedir en el bar del pueblo. Su progreso se conserva cuando más tarde crea la cuenta.
- Se ve: de la bienvenida al resumen de la primera lección sin pedir ningún dato.
- Verificación: en vivo, el recorrido entero desde una instalación limpia.

### P24 · feat(lesson): punto de control, repaso de unidad, maestría y saltar adelante
- Depende de: P16
- Toca: `packages/core/src/lesson.ts`, `apps/mobile/src/course/`
- Cambio: los `kind` de lección `checkpoint`, `unit_review`, `mastery` y `jump_test`. El repaso de unidad prioriza las frases más falladas. La maestría quita las pistas. Aprobar `jump_test` desbloquea las unidades que cubre.
- Se ve: saltar adelante desbloquea una unidad sin hacer sus lecciones.
- Verificación: unit de cada `kind` en el reductor. En vivo, aprobar un salto y ver el camino desbloqueado.

### P25 · feat(course): guía de la unidad y notas culturales
- Depende de: P14
- Toca: `apps/mobile/src/course/`
- Cambio: cada unidad tiene una guía con vocabulario, frases clave y gramática en castellano. Las frases con nota cultural la muestran durante la lección.
- Se ve: la guía de la unidad de muestra y una nota cultural en una lección.
- Verificación: en vivo, abrir la guía desde el camino y ver la nota en la lección.

## Fase 4 · Práctica y repaso

### P26 · feat(core): repetición espaciada de palabras y estructuras
- Depende de: P12
- Toca: `packages/core/src/srs.ts`, `packages/core/src/derive.ts`
- Cambio: `derive` calcula una tarjeta de repetición espaciada por palabra y por etiqueta gramatical a partir de los eventos `answer`. Cada tarjeta tiene una fuerza y la fecha del próximo repaso.
- Se ve: una palabra fallada vuelve antes que una acertada.
- Verificación: unit con historias de respuestas simuladas a lo largo de varias semanas.

### P27 · feat(practice): repaso inteligente y práctica personalizada
- Depende de: P16, P21, P26
- Toca: `packages/core/src/session.ts`, `apps/mobile/src/practice/`
- Cambio: un generador puro de sesiones de práctica elige ejercicios por fuerza de memoria y por motivo del usuario. El repaso inteligente y la práctica personalizada usan ese generador con distintos pesos.
- Se ve: la pestaña de práctica ofrece una sesión con lo que el usuario está olvidando.
- Verificación: unit del generador. En vivo, una sesión tras fallar a propósito unas palabras, que aparecen en ella.

### P28 · feat(practice): práctica de errores y práctica de gramática
- Depende de: P27
- Toca: `apps/mobile/src/practice/`
- Cambio: la práctica de errores agrupa los fallos por etiqueta gramatical. La práctica de gramática ofrece un módulo por ergativo, auxiliares (nor, nor-nork, nor-nori-nork), casos y orden de la frase.
- Se ve: un usuario que falla el ergativo recibe una sesión de ergativo.
- Verificación: unit de la agrupación. En vivo, una sesión de cada tipo.

### P29 · feat(practice): lista de palabras y tarjetas de repaso
- Depende de: P18, P26
- Toca: `apps/mobile/src/practice/`
- Cambio: la lista muestra cada palabra aprendida con su audio, sus casos más usados y su fuerza de memoria. Las tarjetas de repaso son una práctica rápida con imagen y audio.
- Se ve: la lista ordenada por fuerza y una ronda de tarjetas.
- Verificación: en vivo, la lista tras dos lecciones y una ronda de tarjetas.

### P30 · feat(practice): práctica de escucha y reto contrarreloj
- Depende de: P18, P27
- Toca: `apps/mobile/src/practice/`
- Cambio: una sesión solo de comprensión oral y un reto de emparejar contra el reloj, con su nombre propio de `ui/nombres.ts`.
- Se ve: las dos sesiones desde la pestaña de práctica.
- Verificación: unit del cronómetro del reto en el reductor. En vivo, las dos sesiones.

### P31 · docs(adr): ADR 0006 sobre reconocimiento de voz en euskera
- Depende de: base
- Toca: `docs/adr/0006-reconocimiento-voz.md`, `docs/adr/evidencia/habla/`
- Cambio: el ADR 0004 dejó sin elegir el reconocimiento de voz de los ejercicios de habla. Este PR mide los candidatos, entre ellos los dos jueces ASR del ADR 0004 y un modelo en el dispositivo. Mide la CER plegada y la latencia sobre frases del corpus leídas con acento castellano, y decide.
- Se ve: el ADR con la tabla de medidas y la decisión.
- Verificación: la evidencia se puede volver a ejecutar con un comando del README de `evidencia/`.

### P32 · feat(speech): grabación y ejercicios de habla
- Depende de: P18, P31
- Toca: `apps/mobile/src/speech/`, `apps/mobile/src/exercises/`, `apps/mobile/src/practice/`
- Cambio: el adaptador del ADR 0006 y la grabación de voz. Llegan los `kind` `speak` y `say_image` y la práctica de habla. La evaluación perdona el acento castellano.
- Se ve: leer una frase en voz alta y recibir el veredicto.
- Verificación: en vivo en web, con un clip de prueba como micrófono falso de Chromium. La grabación de 5 s se comprueba en el iPhone y marca la casilla de grabación de #5.

## Fase 5 · Motivación y hábito

### P33 · feat(core): reglas de recompensas
- Depende de: P12
- Toca: `packages/core/src/rewards.ts`, `packages/core/src/derive.ts`
- Cambio: `derive` calcula vidas, monedas, inventario, protector de racha, recuperar la racha, potenciador de XP y bonus de lección perfecta y de combo. Los gastos simultáneos sin red se resuelven con la anulación canónica del ADR 0005.
- Se ve: dos gastos sin red en dos dispositivos dejan el saldo en cero o más, nunca en negativo.
- Verificación: unit de cada regla y el caso del saldo negativo del prototipo del ADR 0005.

### P34 · feat(rewards): meta diaria de XP, racha, hitos, calendario y club de racha larga
- Depende de: P15, P20, P21, P33
- Toca: `apps/mobile/src/rewards/`
- Cambio: la meta diaria de XP sale de los minutos elegidos en P21, se ve en el camino con su progreso del día y se puede cambiar en los ajustes. La racha cuenta los días que cumplen la meta. Llegan también el contador de racha, las celebraciones de 7, 30, 100 y 365 días, el calendario mensual, el protector, la recuperación de una racha perdida y las ventajas del club de racha larga. Los textos no culpabilizan.
- Se ve: la barra de la meta del día, la celebración de 7 días y el calendario con los días practicados.
- Verificación: en vivo, con un registro de eventos sembrado de 7 días seguidos.

### P35 · feat(rewards): vidas, moneda y tienda
- Depende de: P15, P33
- Toca: `apps/mobile/src/rewards/`
- Cambio: las vidas limitan los errores, se recuperan con el tiempo, con práctica o con moneda, y una lección sin vidas ofrece recuperarlas o salir. La tienda vende protectores, vidas y potenciadores.
- Se ve: perder la última vida en una lección y recuperarla en la tienda.
- Verificación: en vivo, ese recorrido. El saldo sale de `derive`.

### P36 · feat(rewards): cofres, potenciador y bonus en el resumen
- Depende de: P35
- Toca: `apps/mobile/src/rewards/`, `apps/mobile/src/course/`
- Cambio: cofres en el camino y al terminar lecciones, el potenciador activo y los bonus de lección perfecta y de combo en el resumen.
- Se ve: una lección perfecta muestra su bonus y abre un cofre.
- Verificación: en vivo, una lección sin fallos.

### P37 · feat(rewards): misiones diarias y reto mensual
- Depende de: P15, P33
- Toca: `packages/core/src/quests.ts`, `apps/mobile/src/rewards/`
- Cambio: tres misiones al día y un reto mensual con insignia. Las misiones cuentan el día en que se practicó.
- Se ve: completar una misión y reclamar su premio.
- Verificación: unit de la asignación de misiones por día. En vivo, una misión completada.

### P38 · feat(rewards): logros y puntuación de nivel
- Depende de: P22, P33
- Toca: `packages/core/src/achievements.ts`, `apps/mobile/src/rewards/`
- Cambio: insignias por hitos acumulados y una puntuación de nivel que dice su equivalencia orientativa en MCER.
- Se ve: el perfil local muestra los logros y "nivel orientativo A2".
- Verificación: unit de los umbrales. En vivo, con un registro sembrado.

### P39 · feat(rewards): avatar personalizable
- Depende de: P11
- Toca: `apps/mobile/src/rewards/avatar/`, `apps/mobile/assets/avatar/`
- Cambio: un avatar con ropa y accesorios de la vida vasca actual, sin disfraces típicos, algunos comprables con moneda.
- Se ve: el editor del avatar y el avatar en el perfil.
- Verificación: en vivo, cambiar dos prendas y verlas tras reiniciar.

## Fase 6 · Cuentas y sincronización

### P40 · feat(supabase): proyecto local con eventos, perfiles y RLS
- Depende de: P12
- Toca: `supabase/`, `.github/workflows/ci.yml`
- Cambio: migraciones para perfiles y eventos de progreso, políticas RLS y tests pgTAP en CI con los criterios 1, 2 y 4 del ADR 0002.
- Se ve: CI arranca Supabase local y pasan los tests de la base de datos.
- Verificación: el upsert de 1000 eventos dos veces deja 1000 filas, un usuario no escribe eventos de otro y borrar la cuenta borra sus datos en cascada.

### P41 · feat(account): registro e inicio de sesión con correo
- Depende de: P23, P40
- Toca: `apps/mobile/src/account/`
- Cambio: registro e inicio de sesión con código por correo de Supabase Auth, con textos propios en castellano. El progreso hecho sin cuenta pasa a la cuenta nueva.
- Se ve: un usuario hace la primera lección, crea la cuenta y conserva su XP.
- Verificación: en vivo con Supabase local y su buzón de pruebas.

### P42 · feat(progress): sincronización idempotente de eventos
- Depende de: P13, P41
- Toca: `apps/mobile/src/progress/sync.ts`
- Cambio: con red, la app sube los eventos pendientes con un upsert por id. Al iniciar sesión en otro dispositivo, baja los eventos y deriva el mismo estado. Lo practicado sin red cuenta el día en que se hizo.
- Se ve: el mismo XP y la misma racha en dos navegadores con la misma cuenta.
- Verificación: en vivo, practicar sin red, reconectar y comprobar en el segundo dispositivo. Unit de la cola de pendientes con reintentos.

### P43 · feat(account): editar perfil, reiniciar el progreso, exportar y borrar datos
- Depende de: P42
- Toca: `apps/mobile/src/account/`, `supabase/`
- Cambio: cambiar el nombre, la foto, el avatar y el motivo, que reajusta la práctica personalizada. Reiniciar el progreso o repetir la prueba de nivel. Exportar los datos en JSON y borrar la cuenta, como pide el RGPD.
- Se ve: el archivo exportado tiene todos los eventos y el borrado deja la base sin datos del usuario.
- Verificación: en vivo con Supabase local. Test pgTAP del borrado.

### P44 · feat(account): inicio de sesión con Apple y Google
- Depende de: P41
- Toca: `apps/mobile/src/account/`, `supabase/config.toml`
- Operador: hacen falta la cuenta de Apple Developer con Sign in with Apple y un cliente OAuth de Google. ¿Quién los crea y dónde se guardan las credenciales?
- Cambio: los dos proveedores en Supabase Auth y sus botones en la app.
- Se ve: iniciar sesión con Apple en el iPhone y con Google en Android.
- Verificación: en dispositivo, por el operador. En web, el botón de Google con el proveedor de pruebas.

### P45 · chore(supabase): proyecto real en la UE y cierre del ADR 0002
- Depende de: P40
- Toca: `supabase/`, `docs/adr/0002-backend.md`, `.github/workflows/`
- Operador: hay que crear el proyecto de Supabase en una región de la UE y elegir su plan. ¿Quién lo crea y qué secretos se dan a CI?
- Cambio: las migraciones se aplican al proyecto real desde CI. El ADR 0002 pasa a aceptado con sus cuatro criterios medidos.
- Se ve: el ADR 0002 aceptado.
- Verificación: los tests pgTAP contra el proyecto real y la medida de la consulta de ligas.

### P46 · feat(course): publicación de paquetes y descarga en segundo plano
- Depende de: P14, P40
- Toca: `pipeline/`, `apps/mobile/src/course/`
- Cambio: el pipeline publica cada paquete y su audio en Storage con la versión en la ruta. La app consulta el manifiesto al abrirse y descarga en segundo plano los paquetes nuevos y el audio de las próximas lecciones.
- Se ve: publicar una versión nueva y verla en la app sin reinstalar. La lección siguiente funciona sin red.
- Verificación: en vivo con Supabase local, publicar, abrir la app, cortar la red y hacer la lección descargada.

### P47 · feat(lesson): reportes en el servidor y reglas del validador
- Depende de: P06, P42
- Toca: `supabase/`, `content/rules/`, `docs/reportes.md`
- Cambio: los eventos `report` llegan a una tabla del servidor. `docs/reportes.md` describe cómo un reporte confirmado se convierte en una regla de `content/rules/` con su caso de prueba.
- Se ve: un reporte hecho en la app aparece en la tabla.
- Verificación: en vivo con Supabase local. Una regla nueva de ejemplo detiene la compilación del contenido que la incumple.

## Fase 7 · Social

### P48 · feat(social): perfil público, seguir y buscar amigos
- Depende de: P43
- Toca: `apps/mobile/src/social/`, `supabase/`
- Cambio: un perfil con racha, XP, logros y nivel MCER, y con el motivo si el usuario quiere. Seguir y dejar de seguir. Buscar por nombre y por enlace de invitación con texto propio.
- Se ve: el usuario A sigue a B desde un enlace.
- Verificación: en vivo con dos usuarios de Supabase local. Test pgTAP de qué ve cada uno.

### P49 · feat(social): ligas semanales y torneo de élite
- Depende de: P42, P48
- Toca: `supabase/functions/`, `apps/mobile/src/social/`
- Cambio: una función edge calcula la XP semanal con `packages/core` a partir de los eventos y reparte ascensos y descensos. Las ligas tienen nombres propios de `ui/nombres.ts`. Las más altas abren un torneo de élite.
- Se ve: la clasificación de la semana con el usuario en su puesto.
- Verificación: unit del reparto. pgTAP de la consulta de un grupo de 30 usuarios con un año de eventos en menos de 200 ms.

### P50 · feat(social): felicitar a los amigos
- Depende de: P38, P48
- Toca: `apps/mobile/src/social/`
- Cambio: cuando un amigo logra algo, el usuario le manda un gesto de ánimo propio.
- Se ve: B recibe la felicitación de A.
- Verificación: en vivo con dos usuarios.

### P51 · feat(social): racha compartida y misión con amigos
- Depende de: P34, P37, P48
- Toca: `packages/core/src/`, `apps/mobile/src/social/`
- Cambio: una racha que mantienen dos amigos y un reto semanal que se completa entre dos.
- Se ve: la racha compartida sube cuando los dos practican el mismo día.
- Verificación: unit de la racha compartida. En vivo con dos usuarios.

### P52 · feat(social): duelo en tiempo real
- Depende de: P16, P48
- Toca: `apps/mobile/src/social/duel/`, `supabase/`
- Cambio: dos usuarios responden las mismas preguntas a la vez por Supabase Realtime, con formato y nombre propios.
- Se ve: un duelo completo entre dos navegadores.
- Verificación: en vivo con dos navegadores y Supabase local.

### P53 · feat(social): compartir el progreso y resumen del año
- Depende de: P34, P38
- Toca: `apps/mobile/src/social/share/`
- Cambio: una imagen para compartir un hito o la racha, con texto en euskera y su traducción. El resumen del año usa el mismo generador con el elenco de la app.
- Se ve: la imagen generada de un hito.
- Verificación: unit del generador con datos fijos. En vivo, compartir desde la app.

### P54 · feat(social): privacidad social
- Depende de: P49
- Toca: `apps/mobile/src/app/ajustes.tsx`, `supabase/`
- Cambio: ocultar el perfil y salir de las ligas desde un ajuste fácil de encontrar.
- Se ve: un perfil oculto no aparece en las búsquedas.
- Verificación: pgTAP de la visibilidad. En vivo con dos usuarios.

## Fase 8 · Contenido extra

### P55 · feat(extra): historias e historias avanzadas
- Depende de: P16, P18
- Toca: `apps/mobile/src/extra/stories/`
- Cambio: relatos cortos con audio y preguntas de comprensión. Las historias avanzadas son más largas, para B1 y B2.
- Se ve: una historia de muestra de principio a fin.
- Verificación: en vivo, la historia con una respuesta fallada.

### P56 · feat(extra): programa de audio
- Depende de: P18
- Toca: `apps/mobile/src/extra/episodes/`
- Cambio: episodios cortos con formato de radio local y preguntas al final.
- Se ve: un episodio de muestra con su reproductor.
- Verificación: en vivo, un episodio en web. La reproducción en segundo plano se comprueba en el iPhone.

### P57 · feat(extra): conversación guiada
- Depende de: P32, P55
- Toca: `apps/mobile/src/extra/dialogue/`
- Cambio: diálogos ramificados con un personaje sobre una situación, que el usuario contesta escribiendo o hablando.
- Se ve: una conversación en el txoko con dos ramas.
- Verificación: unit del recorrido del árbol. En vivo, las dos ramas.

### P58 · feat(extra): mundo explorable
- Depende de: P57
- Toca: `apps/mobile/src/extra/scenes/`
- Cambio: escenas de un lugar vasco donde el usuario cumple una misión hablando con varios personajes.
- Se ve: la escena del mercado con su misión cumplida.
- Verificación: en vivo, la escena completa.

### P59 · feat(extra): preparación de examen de perfil lingüístico
- Depende de: P24, P55
- Toca: `apps/mobile/src/extra/exam/`, `content/`
- Cambio: simulacros con la estructura pública de las pruebas de perfil lingüístico. La app se presenta como preparación, nunca como certificado.
- Se ve: un simulacro con su resultado orientativo.
- Verificación: en vivo, un simulacro completo.

### P60 · feat(extra): llamada con un personaje
- Depende de: P57
- Toca: `apps/mobile/src/extra/call/`, `supabase/functions/`
- Operador: la llamada necesita un modelo de lenguaje y síntesis de voz en tiempo real, con coste por minuto. ¿Qué proveedor y qué presupuesto por usuario premium?
- Cambio: conversación de voz libre con un personaje que habla batua natural y se adapta al nivel.
- Se ve: una llamada de un minuto con el personaje.
- Verificación: en el iPhone, por el operador. Unit del adaptador con un proveedor simulado.

## Fase 9 · Notificaciones y widgets

### P61 · feat(notify): permiso, hora del recordatorio y recordatorio diario
- Depende de: P21
- Toca: `apps/mobile/src/notify/`, `apps/mobile/src/onboarding/`
- Cambio: el onboarding explica para qué sirven las notificaciones antes de pedir el permiso y sugiere horas de adulto, como el café o el transporte. El recordatorio diario es local y usa textos con humor.
- Se ve: el recordatorio programado a la hora elegida.
- Verificación: unit de la programación. La notificación real se comprueba en el iPhone.

### P62 · feat(notify): recordatorio inteligente y racha en riesgo
- Depende de: P34, P61
- Toca: `packages/core/src/reminders.ts`, `apps/mobile/src/notify/`
- Cambio: la hora del recordatorio se ajusta a cuándo practica el usuario. Un aviso sale cuando la racha está a punto de perderse, sin tono agresivo.
- Se ve: tras una semana practicando a las 22:00, el recordatorio se mueve a esa hora.
- Verificación: unit del ajuste con historias simuladas.

### P63 · feat(notify): avisos push sociales y de liga
- Depende de: P49, P50
- Toca: `supabase/functions/`, `apps/mobile/src/notify/`
- Operador: los avisos push necesitan una clave de APNs y un proyecto de Firebase Cloud Messaging. ¿Quién los crea?
- Cambio: avisos de felicitaciones, amigos y cambios de liga.
- Se ve: B recibe un aviso cuando A le felicita.
- Verificación: en dispositivo, por el operador. Unit del texto de cada aviso.

### P64 · feat(notify): correo semanal
- Depende de: P42
- Toca: `supabase/functions/`
- Operador: el correo necesita un proveedor de envío y un dominio verificado. ¿Cuáles?
- Cambio: un resumen semanal del progreso con una frase de la semana y su nota cultural.
- Se ve: el correo en un buzón de pruebas.
- Verificación: unit de la plantilla con datos fijos. Un envío real al buzón del operador.

### P65 · feat(notify): widget de racha y meta del día
- Depende de: P11, P34
- Toca: `apps/mobile/targets/widget/`
- Cambio: un widget de la pantalla de inicio con la racha, la meta del día y la mascota.
- Se ve: el widget en la pantalla de inicio del iPhone.
- Verificación: compila en CI para iOS y Android. La comprobación visual la hace el operador en el iPhone.

## Fase 10 · Premium

### P66 · feat(premium): planes, paywall, prueba gratuita y plan familiar
- Depende de: P43
- Toca: `apps/mobile/src/premium/`, `supabase/functions/`
- Operador: RevenueCat necesita una cuenta y productos creados en App Store Connect y en Google Play Console. ¿Qué precios y qué duración de prueba?
- Cambio: dos planes, premium y premium con IA. El plan con IA añade la conversación guiada hablada y la llamada con un personaje (P57 y P60). RevenueCat gestiona las compras y avisa a Supabase por webhook. La app guarda el derecho premium en caché para usarlo sin red. La explicación de errores sigue gratis. La cancelación se explica sin trucos.
- Se ve: el paywall y la compra en el entorno de pruebas de la tienda.
- Verificación: unit del webhook con eventos de ejemplo de RevenueCat. La compra en el entorno de pruebas la hace el operador.

### P67 · feat(premium): anuncios y recompensa por anuncio
- Depende de: P35, P66
- Toca: `apps/mobile/src/premium/ads/`
- Operador: ¿qué red de anuncios usamos y con qué herramienta de consentimiento del RGPD?
- Cambio: pocos anuncios entre lecciones, nunca a mitad de una lección, y un anuncio voluntario a cambio de vidas o moneda.
- Se ve: un anuncio de prueba al acabar una lección.
- Verificación: unit de la regla que nunca pone un anuncio a mitad de lección. En dispositivo, con anuncios de prueba.

### P68 · feat(premium): compra de moneda
- Depende de: P35, P66
- Toca: `apps/mobile/src/premium/`
- Cambio: paquetes de moneda con precio claro. La compra entra como evento y `derive` la suma al saldo.
- Se ve: la compra de un paquete en el entorno de pruebas.
- Verificación: unit del evento de compra en `derive`. La compra real la hace el operador.

## Fase 11 · Contenido del curso

### P69 · feat(content): elenco recurrente y guía de estilo del contenido
- Depende de: P04
- Toca: `content/characters/`, `docs/contenido.md`
- Cambio: los personajes adultos que viven en Euskal Herria, con oficio, edad y forma de hablar, y una guía de estilo para el contenido con el tono, el humor y lo que no se escribe.
- Se ve: los personajes en el paquete compilado.
- Verificación: el pipeline compila los personajes y una frase con un `speaker` inexistente falla.

### P70 · feat(content): ilustraciones propias
- Depende de: P11
- Toca: `content/images/`, `docs/contenido.md`
- Cambio: el estilo de ilustración de la marca y un primer lote de objetos y lugares vascos para `choose_image` y las tarjetas.
- Se ve: un ejercicio `choose_image` con ilustraciones del lote.
- Verificación: el pipeline rechaza una palabra con imagen que falta.

### P71 · feat(content): A1, primera mitad
- Depende de: P05, P06, P07, P69, P70
- Toca: `content/a1/`
- Cambio: las primeras unidades de A1 con sus lecciones, guías, notas culturales y audio. Cada unidad es una situación de la vida en Euskal Herria.
- Se ve: el camino de A1 con estas unidades jugables.
- Verificación: `npm run content:build` pasa sin excepciones. En vivo, la primera lección de cada unidad.

### P72 · feat(content): A1, segunda mitad, con historias y episodios
- Depende de: P55, P56, P71
- Toca: `content/a1/`
- Cambio: el resto de A1, su punto de control y las primeras historias y episodios del nivel. No empieza hasta que #2 está cerrada, porque es la primera publicación de contenido.
- Se ve: A1 completo en el camino.
- Verificación: el pipeline pasa con el predictor de calidad activo. En vivo, el punto de control de A1.

### P73 · feat(content): A2, primera mitad
- Depende de: P72
- Toca: `content/a2/`
- Cambio: las primeras unidades de A2, con su audio, sus historias y sus episodios.
- Se ve: el camino de A2 con estas unidades jugables.
- Verificación: el pipeline pasa. En vivo, una lección de cada unidad.

### P74 · feat(content): A2, segunda mitad, con conversaciones y escenas
- Depende de: P57, P58, P73
- Toca: `content/a2/`
- Cambio: el resto de A2, su punto de control y las primeras conversaciones guiadas y escenas del mundo explorable.
- Se ve: A2 completo.
- Verificación: el pipeline pasa. En vivo, una conversación y una escena.

### P75 · feat(content): B1, primera mitad
- Depende de: P74
- Toca: `content/b1/`
- Cambio: las primeras unidades de B1 con historias avanzadas.
- Se ve: el camino de B1 con estas unidades jugables.
- Verificación: el pipeline pasa. En vivo, una lección de cada unidad y una historia avanzada.

### P76 · feat(content): B1, segunda mitad, con simulacros de examen
- Depende de: P59, P75
- Toca: `content/b1/`
- Cambio: el resto de B1, su punto de control y los simulacros de examen del nivel.
- Se ve: B1 completo.
- Verificación: el pipeline pasa. En vivo, un simulacro.

### P77 · feat(content): B2, primera mitad
- Depende de: P76
- Toca: `content/b2/`
- Cambio: las primeras unidades de B2.
- Se ve: el camino de B2 con estas unidades jugables.
- Verificación: el pipeline pasa. En vivo, una lección de cada unidad.

### P78 · feat(content): B2, segunda mitad
- Depende de: P77
- Toca: `content/b2/`
- Cambio: el resto de B2, su punto de control, sus simulacros y sus historias avanzadas. Cierra el curso de A1 a B2.
- Se ve: el camino entero desbloqueable de A1 a B2.
- Verificación: el pipeline pasa con todo el curso. En vivo, el punto de control de B2.

## Fase 12 · Lanzamiento

### P79 · feat(focus): modo concentración
- Depende de: P15
- Toca: `apps/mobile/modules/focus/`
- Operador: bloquear otras apps en iOS necesita el permiso Family Controls, que Apple concede por solicitud. ¿Lo solicitas para la cuenta de desarrollador?
- Cambio: una sesión opcional que bloquea otras apps hasta terminar la lección, explicada en tono adulto.
- Se ve: con el modo activo, otra app queda bloqueada hasta terminar.
- Verificación: en el iPhone, por el operador.

### P80 · chore(verify): flujos de Maestro en un emulador de Android
- Depende de: P01
- Toca: `.github/workflows/`, `e2e/`
- Cambio: los mismos flujos de Maestro de `npm run verify` corren en un emulador de Android en CI. Cierra los puntos del ADR 0001 que hoy solo se comprueban en iOS.
- Se ve: el check de Android en verde con capturas.
- Verificación: un flujo roto a propósito pone el check en rojo. El operador prueba además en un Android de gama baja real.

### P81 · feat(a11y): auditoría de accesibilidad de todas las pantallas
- Depende de: P20, P39, P54, P58
- Toca: `apps/mobile/src/`, `e2e/`
- Cambio: un recorrido por cada pantalla con lector de pantalla, letra al 200 %, modo oscuro y movimiento reducido. Lo que falle se arregla en este PR. La mascota tiene su versión estática.
- Se ve: un informe en el PR con una captura por pantalla y modo.
- Verificación: en web, las comprobaciones automáticas de accesibilidad de Playwright sin errores. VoiceOver en euskera y TalkBack los comprueba el operador y marcan la última casilla de #5.

### P82 · feat(help): centro de ayuda y contacto con soporte
- Depende de: P47
- Toca: `apps/mobile/src/app/ayuda/`
- Cambio: preguntas frecuentes en castellano con el tono de la app y un formulario de contacto. Los fallos de contenido entran como reportes.
- Se ve: enviar un fallo de contenido desde la ayuda y verlo en la tabla de reportes.
- Verificación: en vivo con Supabase local.

### P83 · chore(release): builds de tienda y publicación
- Depende de: todas
- Toca: `apps/mobile/eas.json`, `docs/publicacion.md`
- Operador: hacen falta las cuentas de Apple Developer y de Google Play, la política de privacidad publicada y la aprobación final. ¿Cuándo publicamos?
- Cambio: builds de EAS para las dos tiendas, fichas con capturas y textos propios y la lista de comprobación de `docs/VISION.md` marcada punto por punto.
- Se ve: la app en TestFlight y en la prueba interna de Google Play.
- Verificación: `npm run verify` pasa entero en iOS y Android, sin issues críticas abiertas.
