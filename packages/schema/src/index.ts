// Fuente única del formato de contenido (ADR 0003): los tipos de la app salen de aquí.
import { z } from "zod";
import { svgProblems } from "./svg";

export { MAX_SVG_CHARS, svgProblems } from "./svg";

const id = <B extends string>(b: B) => z.string().regex(/^[a-z0-9][a-z0-9_.-]*$/).brand(b);
export const WordId = id("WordId");
export const SentenceId = id("SentenceId");
export const ImageId = id("ImageId");
export const CharacterId = id("CharacterId");
export const GrammarTag = z.enum([
  "ergative", "absolutive", "dative", "inessive", "allative", "ablative", "genitive",
  "aux_nor", "aux_nor_nork", "aux_nor_nori", "aux_nor_nori_nork", "word_order_focus",
  "synthetic_verbs", "relative_clauses", "subjunctive",
]);
export const Cefr = z.enum(["A1", "A2", "B1", "B2"]);

// Cada token sabe su lema y dónde acaba la raíz: así el corrector distingue errata de gramática.
export const Token = z.object({
  t: z.string(),                    // forma tal cual aparece
  lemma: z.string(),
  gloss: z.string(),                // pista en castellano
  stem: z.number().int().optional(), // nº de caracteres de raíz; el resto es sufijo
  tags: z.array(GrammarTag).default([]),
});

// Patrón de respuesta: [a|b] alternativas ([a|] = opcional), {x / y / z} = cualquier orden.
export const AnswerPattern = z.string().min(1);
export const Accepted = z.tuple([AnswerPattern], AnswerPattern); // al menos una respuesta

export const Explanation = z.object({
  wrong: AnswerPattern,             // respuesta incorrecta prevista
  tag: GrammarTag.optional(),
  why: z.string().min(10),          // explicación en castellano
});

export const Sentence = z.object({
  id: SentenceId,
  eu: z.string(),
  spoken: z.string().optional(),          // forma hablada para el audio si `eu` lleva cifras o siglas (ADR 0004)
  tokens: z.array(Token).min(1),
  es: Accepted,                           // traducciones aceptadas al castellano
  euAccepted: z.array(AnswerPattern).default([]), // variantes extra en euskera
  explanations: z.array(Explanation).default([]),
  speaker: CharacterId.optional(),
  note: z.string().optional(),            // nota cultural ligada a la frase
});

export const Word = z.object({
  id: WordId, lemma: z.string(), gloss: z.string(),
  pos: z.enum(["noun", "verb", "adj", "adv", "pron", "num", "interj", "other"]),
  forms: z.record(z.string(), z.string()).default({}), // caso -> forma (etxea, etxean, etxera)
  image: ImageId.optional(),
});

const Option = z.object({ text: z.string(), correct: z.boolean().default(false), why: z.string().optional() });
const opts = z.array(Option).min(2).refine((o) => o.filter((x) => x.correct).length === 1, "una sola opción correcta");

export const Exercise = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("translate"), sentence: SentenceId, to: z.enum(["eu", "es"]), input: z.enum(["type", "bank"]), extraTiles: z.array(z.string()).default([]) }),
  z.object({ kind: z.literal("choose_translation"), sentence: SentenceId, to: z.enum(["eu", "es"]), options: opts }),
  z.object({ kind: z.literal("choose_image"), word: WordId, options: z.array(WordId).min(2) }),
  z.object({ kind: z.literal("match_pairs"), words: z.array(WordId).min(3).max(6), form: z.string().optional() }),
  z.object({ kind: z.literal("fill_blank"), sentence: SentenceId, blank: z.number().int(), options: opts.optional() }),
  z.object({ kind: z.literal("complete_dialogue"), turns: z.array(SentenceId).min(2), blankTurn: z.number().int(), options: opts }),
  z.object({ kind: z.literal("listen_type"), sentence: SentenceId }),
  z.object({ kind: z.literal("listen_choose"), sentence: SentenceId, options: opts }),
  z.object({ kind: z.literal("speak"), sentence: SentenceId }),
  z.object({ kind: z.literal("say_image"), word: WordId }),
  z.object({ kind: z.literal("read_answer"), text: z.object({ genre: z.enum(["sign", "notice", "message", "menu", "article"]), eu: z.string() }), question: z.string(), options: opts }),
]);

export const Lesson = z.object({
  id: z.string(),
  kind: z.enum(["lesson", "checkpoint", "unit_review", "mastery", "jump_test"]),
  newWords: z.array(WordId),
  exercises: z.array(Exercise).min(1),
});

export const CulturalNote = z.object({ id: z.string(), title: z.string(), body: z.string().max(400) });

export const Unit = z.object({
  id: z.string(), cefr: Cefr, situation: z.string(), title: z.string(),
  guide: z.object({ body: z.string(), keySentences: z.array(SentenceId), grammar: z.array(GrammarTag) }),
  notes: z.array(CulturalNote).default([]),
  lessons: z.array(Lesson).min(1),
});

const Line = z.object({ line: SentenceId });
const Ask = z.object({ ask: Exercise });
/** Historia (P55): líneas del elenco y preguntas de comprensión intercaladas. Las de B1 y B2 son las «avanzadas». */
export const Story = z.object({ id: z.string(), cefr: Cefr, title: z.string().min(1), cast: z.array(CharacterId), beats: z.array(z.union([Line, Ask])).min(2) });
export const AudioEpisode = z.object({ id: z.string(), cefr: Cefr, title: z.string().min(1), segments: z.array(SentenceId).min(2), questions: z.array(Exercise).min(1) });

const ConvNode = z.object({
  id: z.string(), says: SentenceId,
  replies: z.array(z.object({ sentence: SentenceId, next: z.string().nullable(), feedback: z.string().optional() })).default([]),
});
/** Conversación guiada (P57): árbol de nodos; el usuario contesta con una de las `replies` y `next: null` la termina. */
export const Conversation = z.object({ id: z.string(), cefr: Cefr, title: z.string().min(1), character: CharacterId, start: z.string(), nodes: z.array(ConvNode).min(1) });

export const CharacterCall = z.object({
  id: z.string(), character: CharacterId, scenario: z.string(), maxCefr: Cefr,
  goals: z.array(z.string()).min(1), vocabularyFrom: z.array(z.string()), // ids de unidades
});

export const WorldScene = z.object({
  id: z.string(), place: z.string(), background: ImageId,
  hotspots: z.array(z.object({ id: z.string(), character: CharacterId, conversation: z.string() })).min(1),
  mission: z.array(z.object({ goal: z.string(), doneAt: z.string() })).min(1), // "convId#nodeId"
});

export const GrammarModule = z.object({ tag: GrammarTag, cefr: Cefr, explain: z.string(), exercises: z.array(Exercise).min(1) });
export const PlacementItem = z.object({ cefr: Cefr, difficulty: z.number().min(0).max(1), exercise: Exercise });
/**
 * Partes de las pruebas públicas de perfil lingüístico: comprensión lectora (irakurmena), comprensión oral (entzumena),
 * estructuras y vocabulario, expresión escrita (idazmena) y expresión oral (mintzamena).
 */
export const ExamPart = z.enum(["reading", "listening", "structures", "writing", "speaking"]);
/** Simulacro de examen (P59): las partes en el orden de la prueba. Es preparación, nunca un certificado. */
export const ExamSet = z.object({
  id: z.string(), target: Cefr, title: z.string().min(1),
  sections: z.array(z.object({ part: ExamPart, exercises: z.array(Exercise).min(1) })).min(1),
});
/** Personaje del elenco: adulto que vive en Euskal Herria. `speech` describe cómo habla dentro del batua. */
export const Character = z.object({
  id: CharacterId, name: z.string().min(1), age: z.number().int().min(18), job: z.string().min(1), home: z.string().min(1),
  bio: z.string().min(1), speech: z.string().min(1), voice: z.string().min(1),
});

/**
 * Manifiesto de audio del paquete (ADR 0004). Cada clip se nombra con el hash de texto hablado + voz + versión
 * del motor. Cada voz lleva su atribución (`credit`), que muestra la pantalla de créditos. Un paquete con audio
 * de relleno (motor falso) o con pasos del filtro pendientes (p. ej. el predictor de calidad, #2) no es publicable.
 */
export const AudioManifest = z.object({
  engine: z.string().min(1),
  placeholder: z.boolean(),
  publishable: z.boolean(),
  pending: z.array(z.string().min(1)),
  voices: z.record(z.string().min(1), z.object({ credit: z.string().min(1) })),
  clips: z.record(SentenceId, z.object({ file: z.string().regex(/^[0-9a-f]{64}\.wav$/), voice: z.string().min(1) })),
}).superRefine((a, ctx) => {
  for (const [id, c] of Object.entries(a.clips)) {
    if (!a.voices[c.voice]) ctx.addIssue({ code: "custom", path: ["clips", id, "voice"], message: `la voz ${c.voice} no tiene crédito` });
  }
  if (a.publishable && (a.placeholder || a.pending.length)) {
    ctx.addIssue({ code: "custom", path: ["publishable"], message: "audio de relleno o con pasos pendientes: no es publicable" });
  }
});

export const Pack = z.object({
  version: z.string(),
  characters: z.array(Character), words: z.array(Word), sentences: z.array(Sentence),
  units: z.array(Unit), stories: z.array(Story), episodes: z.array(AudioEpisode),
  conversations: z.array(Conversation), calls: z.array(CharacterCall), scenes: z.array(WorldScene),
  grammar: z.array(GrammarModule), placement: z.array(PlacementItem), exams: z.array(ExamSet),
  /** Ilustraciones que usa el paquete: id → SVG (subconjunto de formas que valida el pipeline). Opcional: los paquetes de antes no las traen. */
  images: z.record(z.string().regex(/^[a-z0-9][a-z0-9_.-]*$/), z.string().superRefine((svg, ctx) => {
    for (const message of svgProblems(svg)) ctx.addIssue({ code: "custom", message });
  })).optional(),
  /** Audio de las frases. Opcional: los paquetes sin audio generado no lo traen. */
  audio: AudioManifest.optional(),
});

export type WordId = z.infer<typeof WordId>;
export type SentenceId = z.infer<typeof SentenceId>;
export type AudioManifest = z.infer<typeof AudioManifest>;
export type ImageId = z.infer<typeof ImageId>;
export type CharacterId = z.infer<typeof CharacterId>;
export type GrammarTag = z.infer<typeof GrammarTag>;
export type Cefr = z.infer<typeof Cefr>;
export type Token = z.infer<typeof Token>;
export type AnswerPattern = z.infer<typeof AnswerPattern>;
export type Accepted = z.infer<typeof Accepted>;
export type Explanation = z.infer<typeof Explanation>;
export type Sentence = z.infer<typeof Sentence>;
export type Word = z.infer<typeof Word>;
export type Exercise = z.infer<typeof Exercise>;
export type Lesson = z.infer<typeof Lesson>;
export type CulturalNote = z.infer<typeof CulturalNote>;
export type Unit = z.infer<typeof Unit>;
export type Story = z.infer<typeof Story>;
export type AudioEpisode = z.infer<typeof AudioEpisode>;
export type Conversation = z.infer<typeof Conversation>;
export type CharacterCall = z.infer<typeof CharacterCall>;
export type WorldScene = z.infer<typeof WorldScene>;
export type GrammarModule = z.infer<typeof GrammarModule>;
export type PlacementItem = z.infer<typeof PlacementItem>;
export type ExamSet = z.infer<typeof ExamSet>;
export type ExamPart = z.infer<typeof ExamPart>;
export type Character = z.infer<typeof Character>;
export type Pack = z.infer<typeof Pack>;
