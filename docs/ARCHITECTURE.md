# Arquitectura

Este documento describe cómo se construye la app definida en `docs/VISION.md` y
`docs/PRODUCT.md`. Las decisiones difíciles de revertir están en `docs/adr/`, cada una con su
estado y la prueba que la respalda. Las pruebas están en `docs/adr/evidencia/`.

| ADR | Decisión | Estado |
|---|---|---|
| [0001](adr/0001-stack.md) | Expo SDK 58 y TypeScript, monorepo con npm workspaces, verificación en el simulador de iOS | aceptado; audio, grabación, SQLite y VoiceOver se comprueban con su funcionalidad (#5) |
| [0002](adr/0002-backend.md) | Supabase en región UE | provisional, se cierra con el proyecto Supabase real |
| [0003](adr/0003-formato-contenido.md) | Contenido en YAML compilado a paquetes JSON validados con un esquema compartido | aceptado, comprobado |
| [0004](adr/0004-voz.md) | StyleTTS2-eu (Antton y Maider), audio pregenerado, filtro automático con dos jueces ASR | aceptado; calibrar el predictor de calidad bloquea la primera publicación (#2) |
| [0005](adr/0005-estado-offline.md) | Progreso como registro de eventos en el dispositivo y estado derivado puro | aceptado, comprobado |
| [0006](adr/0006-reconocimiento-voz.md) | Reconocimiento de voz con wav2vec2 CTC en int8 en el dispositivo y veredicto contrastivo con los errores típicos | aceptado; la voz real, la latencia y la memoria en el iPhone se comprueban con P32 |

## Visión general

El sistema tiene tres partes. Cada una es dueña de un tipo de dato y solo de ese.

```
 content/*.yaml ──► pipeline ──► paquete de curso (JSON + audio) ──► CDN y app
 (autores)          valida,        versionado, inmutable               │
                    genera audio                                       ▼
                                                     app ──► eventos de progreso (SQLite)
                                                      │            │
                                                      │            ▼ sync idempotente
                                                      ◄──── Supabase (cuentas, eventos,
                                                            amigos, ligas, suscripción)
```

| Dato | Dueño | Dónde vive |
|---|---|---|
| Contenido del curso (frases, ejercicios, audio) | El pipeline, a partir del repositorio | Paquete inmutable en la CDN y en caché en el dispositivo |
| Progreso del usuario (lo que hizo) | El dispositivo que lo hizo | Registro de eventos en SQLite, copiado al servidor |
| Estado derivado (XP, racha, monedas, repaso) | Nadie lo guarda: se calcula | Funciones puras sobre el registro de eventos |
| Datos sociales (amigos, ligas, perfiles públicos) | El servidor | Postgres en Supabase |
| Suscripción | La tienda (App Store, Google Play) a través de RevenueCat | RevenueCat y una copia en Supabase |

Dos preguntas guían esta partición. La primera es quién puede escribir un dato. La segunda es qué pasa si dos actores lo escriben a la vez. El contenido solo lo escribe el pipeline. Cada evento lo escribe un único dispositivo y nunca se modifica. El estado derivado no lo escribe nadie. El único conflicto real entre escritores es el saldo de monedas, y el ADR 0005 lo resuelve.

## Módulos

El repositorio es un monorepo con npm workspaces. La lógica de negocio vive en paquetes puros, sin React y sin red, que comparten la app, el pipeline y las funciones del servidor.

```
packages/
  schema/        Esquema del contenido (zod). Tipos derivados del esquema. Única fuente del formato.
  core/          Lógica pura: corrector, repetición espaciada, derivación de estado,
                 reglas de recompensas, generación de sesiones de práctica.
pipeline/        Validador, generador de audio, compilador de paquetes. Lee content/, escribe dist/.
content/         Curso en YAML: una carpeta por unidad, más historias, episodios, escenas; el elenco común en content/characters/.
apps/mobile/     App Expo. Pantallas, componentes, adaptadores de plataforma.
supabase/        Migraciones SQL, políticas RLS, funciones edge (ligas, sync, webhooks).
e2e/             Flujos de Maestro para `npm run verify` (simulador de iOS) y para el emulador
                 de Android en CI, y de Playwright para `npm run verify:fast` (web).
scripts/         verify-ios.sh, verify-android.sh, verify-web.sh y pr-guard.mjs (hooks de git
                 y de Claude Code).
```

### Módulos de la app

| Módulo | Responsabilidad | Áreas de PRODUCT.md |
|---|---|---|
| `onboarding` | Motivo, meta, nivel declarado, prueba de nivel, primera lección sin cuenta | 1 |
| `course` | Descarga y caché de paquetes, mapa del camino, guías, notas culturales | 2 |
| `lesson` | Ejecutor de lecciones: máquina de estados que pide, corrige, explica y emite eventos | 3, 4 |
| `exercises` | Un componente por `kind` de ejercicio, en un registro exhaustivo | 3 |
| `practice` | Sesiones de repaso, errores, escucha, habla, gramática, contrarreloj, tarjetas | 5 |
| `extra` | Historias, episodios de audio, conversaciones guiadas, escenas, llamadas con IA | 6 |
| `rewards` | Presentación de XP, racha, vidas, monedas, tienda, cofres, misiones, logros | 7 |
| `social` | Perfil, amigos, felicitaciones, ligas, duelos, compartir | 8 |
| `account` | Registro, sesión, edición de perfil, exportar y borrar datos | 9 |
| `progress` | Registro de eventos en SQLite y sincronización con Supabase | 9, 11 |
| `notify` | Recordatorios locales, notificaciones push, widget | 10 |
| `premium` | Paywall, planes, prueba gratuita, anuncios con recompensa | 12 |
| `audio` | Reproducción del audio del paquete y grabación para ejercicios de habla | 3, 6 |
| `speech` | Adaptador de reconocimiento de voz para `speak` y `say_image` | 3 |
| `ui` | Sistema de diseño propio: tokens, tipografía, componentes accesibles, modo oscuro | 13 |

Un componente de React nunca calcula XP, racha ni corrección. Llama a `packages/core` y pinta el resultado. Así la misma regla se ejecuta en la app y en el servidor, y los tests de `core` cubren el comportamiento sin montar pantallas.

## Tipos principales

Los tipos del contenido se derivan del esquema zod de `packages/schema`. Nadie escribe a mano una interfaz paralela. Los identificadores llevan marca (branded types) para que el compilador no confunda un `SentenceId` con un `WordId`.

```ts
// packages/schema: contenido (resumen; el formato completo está en el ADR 0003)
type Cefr = "A1" | "A2" | "B1" | "B2";
type Token = { t: string; lemma: string; gloss: string; stem?: number; tags: GrammarTag[] };
type Sentence = {
  id: SentenceId; eu: string; tokens: Token[];
  es: AnswerPattern[]; euAccepted: AnswerPattern[];
  explanations: { wrong: AnswerPattern; tag?: GrammarTag; why: string }[];
  speaker?: CharacterId; note?: string;
};
type Exercise =
  | { kind: "translate"; sentence: SentenceId; to: "eu" | "es"; input: "type" | "bank"; extraTiles: string[] }
  | { kind: "choose_translation"; sentence: SentenceId; to: "eu" | "es"; options: Option[] }
  | { kind: "choose_image"; word: WordId; options: WordId[] }
  | { kind: "match_pairs"; words: WordId[]; form?: string }
  | { kind: "fill_blank"; sentence: SentenceId; blank: number; options?: Option[] }
  | { kind: "complete_dialogue"; turns: SentenceId[]; blankTurn: number; options: Option[] }
  | { kind: "listen_type"; sentence: SentenceId }
  | { kind: "listen_choose"; sentence: SentenceId; options: Option[] }
  | { kind: "speak"; sentence: SentenceId }
  | { kind: "say_image"; word: WordId }
  | { kind: "read_answer"; text: { genre: Genre; eu: string }; question: string; options: Option[] };
type Lesson = { id: LessonId; kind: "lesson" | "checkpoint" | "unit_review" | "mastery" | "jump_test";
                newWords: WordId[] /* máx. 7 */; exercises: Exercise[] };

// packages/core: progreso
type ProgressEvent = { id: EventId /* uuid v4 */; deviceId: DeviceId; at: Instant; day: LocalDay } & (
  | { type: "answer"; verdict: Verdict["kind"]; words: string[] /* lemas */; tags: GrammarTag[] }
  | { type: "lesson_done"; lesson: LessonId; xp: number /* base */; perfect: boolean; combo: number }
  | { type: "spend"; coins: number; item: ShopItem } // los protectores se aplican solos al derivar
  | { type: "quest_claimed"; quest: QuestId }
  | { type: "report"; exercise: ExerciseRef; text: string /* máx. 500 */ }
  | { type: "placement"; cefr: Cefr; unit: UnitId } // prueba de nivel (P22); vale la última
);
type ExerciseRef = { version: string /* del paquete */; lesson: string /* lessonKey */; index: number /* en lesson.exercises */ };
type Verdict =
  | { kind: "correct"; other?: string /* la forma principal, si se respondió otra aceptada */ }
  | { kind: "typo"; expected: string; got: string }
  | { kind: "wrong"; why?: string; tag?: GrammarTag /* del error previsto; agrupa la revisión */; best: string };
type DerivedState = { xp: number; streak: number; coins: number; shields: number; voided: EventId[] /* gastos anulados en orden (day, at, id) */;
                      lives: number; nextLifeAt: Instant | null; boostUntil: Instant | null; srs: Map<ItemKey, SrsCard>; quests: QuestState[] };

// derivar es una función pura: mismo registro y mismo "ahora" producen el mismo estado
declare function derive(events: ProgressEvent[], today: LocalDay, now: Instant): DerivedState; // números en RULES (rewards.ts)
```

Los únicos datos externos sin tipo son el YAML del contenido, el paquete descargado, las filas de Supabase y las respuestas de los proveedores de voz. Cada uno pasa por un parser en su frontera y dentro solo circulan tipos validados.

## Formato del contenido

El contenido se escribe en YAML dentro de `content/`, una carpeta por unidad. El pipeline lo compila a un paquete por nivel MCER. El ADR 0003 tiene el formato completo y la prueba de cobertura.

Los puntos clave son estos:

- **La frase es la unidad.** Los ejercicios apuntan a frases y palabras, no copian su texto. Una frase lleva sus tokens con lema, glosa y frontera entre raíz y sufijo. De ahí salen las pistas por palabra, la tolerancia a erratas y el repaso por punto gramatical.
- **Respuestas aceptadas como patrones.** `[a|b]` marca alternativas y `[a|]` una parte opcional. `{x / y}` acepta cualquier orden de los trozos, que es lo que pide el orden libre del euskera sin listar cada variante a mano.
- **Explicaciones ligadas al error previsto.** Cada frase puede llevar respuestas incorrectas previstas con su explicación en castellano y su etiqueta gramatical.
- **Paquetes inmutables y versionados.** Un paquete publicado no cambia nunca. Una corrección publica una versión nueva. Los eventos de progreso guardan la versión del paquete con la que se respondió.
- **Audio direccionado por contenido.** Cada clip se nombra con el hash de `texto + voz + versión del motor`. Regenerar es idempotente y cambiar de proveedor solo regenera lo que cambia.

### Pipeline de verificación

`npm run content:build` ejecuta estas fases en orden y se detiene en el primer fallo:

1. **Esquema.** Cada archivo YAML pasa el esquema zod.
2. **Integridad referencial.** Todo `SentenceId`, `WordId`, `CharacterId` y nodo de conversación referenciado existe. El esquema solo no lo garantiza, y la prueba del ADR 0003 lo confirmó.
3. **Reglas pedagógicas.** Como máximo 7 palabras nuevas por lección, duración estimada entre 3 y 5 minutos y repaso de palabras anteriores en cada lección.
4. **Reglas lingüísticas.** Ortografía batua con un corrector morfológico de euskera, coherencia entre token y frase, texto con audio sin cifras ni siglas sin forma hablada, y reglas del validador escritas a partir de reportes de usuarios. El analizador es Hunspell compilado a WASM (`hunspell-asm`) con el diccionario Xuxen (`dictionary-eu`). Solo se usa al compilar y no viaja en la app. Las reglas del validador y las palabras que el diccionario no conoce viven como datos en `content/rules/`, y cada regla lleva casos que debe detener.
5. **Corrector.** Cada respuesta prevista como incorrecta da `wrong` con su explicación. Las respuestas aceptadas son `correct` por construcción, porque el corrector usa la misma expansión de patrones.
6. **Audio.** Se genera el audio que falte ([docs/audio.md](audio.md), `npm run content:audio`). Se genera en una máquina virtual Linux desechable de la UE, con la síntesis y los jueces en contenedores sin red. Cada clip pasa el filtro automático del ADR 0004: comprobaciones de señal, dos jueces ASR independientes y predictor de calidad. Un clip que no pasa se regenera, y si sigue fallando la compilación se detiene. Nadie escucha ni corrige clips a mano.
7. **Compilación.** Se escribe el paquete JSON con su manifiesto de audio y su versión.

## Flujo de datos

### Contenido

1. Un autor edita `content/` y abre un PR. La CI ejecuta el pipeline completo.
2. Al fusionar, el pipeline publica el paquete y su audio en la CDN con una versión nueva.
3. La app incluye en el binario el paquete A1 y el audio de las primeras unidades, para que la primera lección funcione sin red.
4. Al abrirse, la app consulta el manifiesto. Descarga en segundo plano los paquetes nuevos y el audio de las próximas lecciones.

La CDN es el bucket público `packs` de Supabase Storage: `<nivel>/<versión>.json`, inmutable, y `manifest.json`, que se sube el último (`npm run content:publish`, flujo `publish-content.yml`). La app lo lee de `EXPO_PUBLIC_PACKS_URL` (`course/updates.ts`), valida cada paquete con el esquema y lo guarda en el dispositivo; una lección empezada sigue con su paquete. El audio se publicará igual cuando exista (P07).

### Una lección

El ejecutor de lecciones es una máquina de estados con todas sus transiciones explícitas:

```
cargando ─► preguntando ─► respondido ─► (correcto | errata | error ─► explicando) ─► preguntando
                │                                                                     │
                └─► sin vidas ─► (recuperar | salir)            última pregunta ─► resumen ─► fin
```

Cada respuesta se corrige en el dispositivo con `core.grade` y emite un evento `answer` con los lemas y las etiquetas gramaticales que practicó. De esos eventos sale una tarjeta de repetición espaciada por palabra y por etiqueta (`core/srs.ts`). Al terminar, la lección emite `lesson_done`. La pantalla de resumen lee el estado derivado, nunca un contador propio.

### Progreso y sincronización

1. Los eventos se escriben en SQLite con un id único generado en el dispositivo.
2. El estado se deriva del registro completo cada vez que cambia. Hay una caché de la derivación, pero se puede borrar sin perder nada.
3. Con red, `progress` sube los eventos pendientes a Supabase. La subida es un upsert por id de evento, así que repetirla no duplica nada.
4. Al iniciar sesión en otro dispositivo, la app baja los eventos del usuario y deriva el mismo estado.
5. El servidor calcula XP semanal y ligas con el mismo `packages/core`, a partir de los eventos y no de un total que envíe el cliente.

### Social y premium

Las ligas, los amigos, los duelos y la llamada con IA necesitan red y viven en Supabase y sus funciones edge. RevenueCat gestiona las compras en las tiendas y notifica a Supabase por webhook. La app lee el derecho premium de RevenueCat y lo guarda en caché para usarlo sin red.

## Accesibilidad

El módulo `ui` es dueño de la accesibilidad, para que ninguna pantalla tenga que reinventarla:

- Cada componente interactivo lleva etiqueta y rol accesibles.
- El texto en euskera se marca con el idioma `eu`, para que el lector de pantalla lo lea con voz en euskera.
- Todos los tamaños se escalan con el tamaño de letra del sistema.
- Los colores salen de tokens con variantes clara y oscura, con contraste comprobado en la CI.
- Las animaciones respetan el ajuste de movimiento reducido.

## Riesgos y comprobaciones

| Riesgo | Prueba | Resultado |
|---|---|---|
| El formato no cubre algún ejercicio o contenido de PRODUCT.md | Esquema, paquete de muestra y script que recorre cada fila de PRODUCT.md (ADR 0003) | 50 de 50 filas cubiertas. 9 de 9 casos del corrector correctos tras corregir un fallo de transposición |
| El TTS en euskera no se entiende o no suena natural | StyleTTS2-eu juzgado por dos jueces ASR que no son de HiTZ (ADR 0004) | Antton y Maider pasan 29 de 30. El filtro rechaza 9 de 9 clips o referencias erróneos. Elegido tras la escucha del responsable |
| El progreso offline diverge entre dispositivos | Prototipo del registro de eventos con 1000 órdenes aleatorios y duplicados (ADR 0005) | Converge. Encontró saldo negativo con gastos simultáneos sin red. Resuelto con anulación canónica |
| El reconocimiento de voz en euskera no sirve para ejercicios de habla | Cinco candidatos sobre 168 lecturas sintéticas con acento castellano (ADR 0006) | El elegido acepta 112 de 120 lecturas correctas y rechaza 44 de 44 errores audibles. Falta la voz real en el iPhone (P32) |
| Expo no cubre audio, grabación, SQLite o widgets con la calidad necesaria | La app compila en iOS y Android y pasa `verify` en el simulador (ADR 0001) | Las capacidades se comprueban con su funcionalidad (#5) |
