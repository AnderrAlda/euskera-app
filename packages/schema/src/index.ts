// Esquema del contenido (ADR 0003). Única fuente del formato: la app, el pipeline y el servidor lo importan.
import { z } from "zod";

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

export const Explanation = z.object({
  wrong: AnswerPattern,             // respuesta incorrecta prevista
  tag: GrammarTag.optional(),
  why: z.string().min(10),          // explicación en castellano
});

export const Sentence = z.object({
  id: SentenceId,
  eu: z.string(),
  tokens: z.array(Token).min(1),
  es: z.array(AnswerPattern).min(1),      // traducciones aceptadas al castellano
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
  newWords: z.array(WordId).max(7),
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
export const Story = z.object({ id: z.string(), cefr: Cefr, cast: z.array(CharacterId), beats: z.array(z.union([Line, Ask])).min(2) });
export const AudioEpisode = z.object({ id: z.string(), cefr: Cefr, segments: z.array(SentenceId).min(2), questions: z.array(Exercise).min(1) });

const ConvNode = z.object({
  id: z.string(), says: SentenceId,
  replies: z.array(z.object({ sentence: SentenceId, next: z.string().nullable(), feedback: z.string().optional() })).default([]),
});
export const Conversation = z.object({ id: z.string(), cefr: Cefr, character: CharacterId, start: z.string(), nodes: z.array(ConvNode).min(1) });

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
export const ExamSet = z.object({ id: z.string(), target: Cefr, exercises: z.array(Exercise).min(1) });
export const Character = z.object({ id: CharacterId, name: z.string(), bio: z.string(), voice: z.string() });

export const Pack = z.object({
  version: z.string(),
  characters: z.array(Character), words: z.array(Word), sentences: z.array(Sentence),
  units: z.array(Unit), stories: z.array(Story), episodes: z.array(AudioEpisode),
  conversations: z.array(Conversation), calls: z.array(CharacterCall), scenes: z.array(WorldScene),
  grammar: z.array(GrammarModule), placement: z.array(PlacementItem), exams: z.array(ExamSet),
});
export type Pack = z.infer<typeof Pack>;

// Lo que se genera y se versiona en content/: palabras, frases y lecciones como listas de ids.
// Los ejercicios no se escriben: el pipeline los deriva de las frases y palabras de cada lección.
export const LessonSource = z.object({
  id: z.string(),
  title: z.string(),
  newWords: z.array(WordId).min(1).max(7),
  sentences: z.array(SentenceId).min(3),
});

export const UnitSource = z.object({
  id: z.string(), cefr: Cefr, situation: z.string(), title: z.string(),
  guide: z.object({ body: z.string().min(40), keySentences: z.array(SentenceId).min(1), grammar: z.array(GrammarTag) }),
  notes: z.array(CulturalNote).default([]),
  words: z.array(Word).min(1),
  sentences: z.array(Sentence).min(1),
  lessons: z.array(LessonSource).min(1),
});

export type Token = z.infer<typeof Token>;
export type Explanation = z.infer<typeof Explanation>;
export type Sentence = z.infer<typeof Sentence>;
export type Word = z.infer<typeof Word>;
export type Exercise = z.infer<typeof Exercise>;
export type Lesson = z.infer<typeof Lesson>;
export type Unit = z.infer<typeof Unit>;
export type UnitSource = z.infer<typeof UnitSource>;
export type LessonSource = z.infer<typeof LessonSource>;
export type GrammarTag = z.infer<typeof GrammarTag>;
