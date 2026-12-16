// Fase 2: ids únicos y toda referencia resuelve dentro del nivel. El error señala quien referencia.
import { type Conversation, ExamPart, type Exercise, type Sentence } from "@euskera/schema";
import type { Corpus, Issue, Located, Path } from "./types";

/** Un solo punto de salida de errores y de búsqueda de ids para el nivel entero. */
class Level {
  issues: Issue[] = [];
  sentences = new Map<string, Sentence>();
  conversations = new Map<string, Conversation>();
  words: Set<string>;
  /** Palabras con ilustración: elegir la imagen y decir la palabra de la imagen solo valen con ellas. */
  illustrated: Set<string>;
  characters: Set<string>;
  units: Set<string>;

  constructor(readonly corpus: Corpus) {
    this.words = new Set(corpus.words.map((l) => l.value.id));
    this.illustrated = new Set(corpus.words.filter((l) => l.value.image).map((l) => l.value.id));
    this.characters = new Set(corpus.characters.map((l) => l.value.id));
    this.units = new Set(corpus.units.map((l) => l.value.id));
    for (const { value } of corpus.sentences) this.sentences.set(value.id, value);
    for (const { value } of corpus.conversations) this.conversations.set(value.id, value);
  }

  /** Reporter anclado a un elemento: los caminos que recibe son relativos a él. */
  at(loc: Located<unknown>): Reporter {
    const problem = (sub: Path, message: string) => this.issues.push({ file: loc.file, path: [...loc.path, ...sub], message });
    const exists = (set: Set<string>, noun: string) => (id: string, sub: Path) => {
      const ok = set.has(id);
      if (!ok) problem(sub, `${noun} «${id}» no existe en el nivel ${this.corpus.level}`);
      return ok;
    };
    return {
      problem,
      sentence: (id, sub) => {
        const s = this.sentences.get(id);
        if (!s) problem(sub, `la frase «${id}» no existe en el nivel ${this.corpus.level}`);
        return s;
      },
      word: exists(this.words, "la palabra"),
      illustrated: (id, sub) => {
        if (exists(this.words, "la palabra")(id, sub) && !this.illustrated.has(id)) problem(sub, `la palabra «${id}» no tiene ilustración (image)`);
      },
      image: (id, sub) => {
        if (!this.corpus.images.has(id)) problem(sub, `la imagen «${id}» no existe: falta content/images/${id}.svg`);
      },
      character: exists(this.characters, "el personaje"),
      unit: exists(this.units, "la unidad"),
    };
  }
}

type Reporter = {
  problem: (sub: Path, message: string) => void;
  sentence: (id: string, sub: Path) => Sentence | undefined;
  word: (id: string, sub: Path) => boolean;
  illustrated: (id: string, sub: Path) => void;
  image: (id: string, sub: Path) => void;
  character: (id: string, sub: Path) => boolean;
  unit: (id: string, sub: Path) => boolean;
};

type Check<K extends Exercise["kind"]> = (e: Extract<Exercise, { kind: K }>, at: Path, r: Reporter) => void;

// Una entrada por tipo de ejercicio: un tipo nuevo en el esquema no compila hasta que se añade aquí.
const exerciseChecks: { [K in Exercise["kind"]]: Check<K> } = {
  translate: (e, at, r) => void r.sentence(e.sentence, [...at, "sentence"]),
  choose_translation: (e, at, r) => void r.sentence(e.sentence, [...at, "sentence"]),
  choose_image: (e, at, r) => {
    r.word(e.word, [...at, "word"]);
    // Sin la palabra entre las opciones no hay respuesta correcta; una opción repetida se vería dos veces.
    if (!e.options.includes(e.word)) r.problem([...at, "options"], `las opciones no incluyen la palabra «${e.word}»`);
    e.options.forEach((w, i) => {
      r.illustrated(w, [...at, "options", i]);
      if (e.options.indexOf(w) < i) r.problem([...at, "options", i], `la opción «${w}» está repetida en el ejercicio`);
    });
  },
  match_pairs: (e, at, r) =>
    e.words.forEach((w, i) => {
      r.word(w, [...at, "words", i]);
      // Dos fichas con la misma palabra no se pueden emparejar: el ejercicio no terminaría.
      if (e.words.indexOf(w) < i) r.problem([...at, "words", i], `la palabra «${w}» está repetida en el ejercicio`);
    }),
  fill_blank: (e, at, r) => {
    const s = r.sentence(e.sentence, [...at, "sentence"]);
    if (s && (e.blank < 0 || e.blank >= s.tokens.length))
      r.problem([...at, "blank"], `el hueco ${e.blank} no existe: la frase «${s.id}» tiene ${s.tokens.length} tokens`);
  },
  complete_dialogue: (e, at, r) => {
    e.turns.forEach((t, i) => r.sentence(t, [...at, "turns", i]));
    if (e.blankTurn < 0 || e.blankTurn >= e.turns.length)
      r.problem([...at, "blankTurn"], `el turno ${e.blankTurn} no existe: el diálogo tiene ${e.turns.length} turnos`);
  },
  listen_type: (e, at, r) => void r.sentence(e.sentence, [...at, "sentence"]),
  listen_choose: (e, at, r) => void r.sentence(e.sentence, [...at, "sentence"]),
  speak: (e, at, r) => void r.sentence(e.sentence, [...at, "sentence"]),
  say_image: (e, at, r) => r.illustrated(e.word, [...at, "word"]),
  read_answer: () => {},
};

function checkExercise(e: Exercise, at: Path, r: Reporter) {
  (exerciseChecks[e.kind] as Check<Exercise["kind"]>)(e, at, r);
}

/** Ids repetidos: se señala la segunda aparición. */
function checkUnique<T>(items: Located<T>[], idOf: (v: T) => string, noun: string, issues: Issue[], sub: Path = []) {
  const seen = new Set<string>();
  for (const { value, file, path } of items) {
    const id = idOf(value);
    if (seen.has(id)) issues.push({ file, path: [...path, ...sub], message: `${noun} «${id}» está repetido` });
    seen.add(id);
  }
}

const EXAM_ORDER = ExamPart.options;

function checkCefr(items: Located<{ cefr: string }>[], level: Level) {
  for (const loc of items)
    if (loc.value.cefr !== level.corpus.level)
      level.at(loc).problem(["cefr"], `el nivel ${loc.value.cefr} no coincide con la carpeta ${level.corpus.level}`);
}

export function checkLevel(corpus: Corpus): Issue[] {
  const lv = new Level(corpus);
  const c = corpus;
  const idOf = (v: { id: string }) => v.id;

  for (const [items, noun] of [
    [c.characters, "el personaje"], [c.words, "la palabra"], [c.sentences, "la frase"], [c.units, "la unidad"],
    [c.stories, "la historia"], [c.episodes, "el episodio"], [c.conversations, "la conversación"],
    [c.calls, "la llamada"], [c.scenes, "la escena"], [c.exams, "el examen"],
  ] as [Located<{ id: string }>[], string][]) checkUnique(items, idOf, noun, lv.issues, ["id"]);
  checkCefr([...c.units, ...c.stories, ...c.episodes, ...c.conversations, ...c.grammar, ...c.placement], lv);

  for (const loc of c.words) if (loc.value.image) lv.at(loc).image(loc.value.image, ["image"]);

  for (const loc of c.sentences) {
    const r = lv.at(loc);
    if (loc.value.speaker) r.character(loc.value.speaker, ["speaker"]);
  }

  for (const loc of c.units) {
    const r = lv.at(loc);
    const u = loc.value;
    u.guide.keySentences.forEach((s, i) => r.sentence(s, ["guide", "keySentences", i]));
    checkUnique(u.lessons.map((l, i) => ({ value: l, file: loc.file, path: [...loc.path, "lessons", i] })), idOf, "la lección", lv.issues, ["id"]);
    u.lessons.forEach((l, li) => {
      l.newWords.forEach((w, i) => r.word(w, ["lessons", li, "newWords", i]));
      l.exercises.forEach((e, i) => checkExercise(e, ["lessons", li, "exercises", i], r));
    });
  }

  for (const loc of c.stories) {
    const r = lv.at(loc);
    loc.value.cast.forEach((ch, i) => r.character(ch, ["cast", i]));
    loc.value.beats.forEach((b, i) => {
      if ("line" in b) r.sentence(b.line, ["beats", i, "line"]);
      else checkExercise(b.ask, ["beats", i, "ask"], r);
    });
  }

  for (const loc of c.episodes) {
    const r = lv.at(loc);
    loc.value.segments.forEach((s, i) => r.sentence(s, ["segments", i]));
    loc.value.questions.forEach((e, i) => checkExercise(e, ["questions", i], r));
  }

  for (const loc of c.conversations) {
    const r = lv.at(loc);
    const conv = loc.value;
    const nodeIds = new Set(conv.nodes.map((n) => n.id));
    r.character(conv.character, ["character"]);
    if (!nodeIds.has(conv.start)) r.problem(["start"], `el nodo inicial «${conv.start}» no existe en la conversación`);
    conv.nodes.forEach((n, ni) => {
      r.sentence(n.says, ["nodes", ni, "says"]);
      n.replies.forEach((rep, ri) => {
        r.sentence(rep.sentence, ["nodes", ni, "replies", ri, "sentence"]);
        if (rep.next !== null && !nodeIds.has(rep.next))
          r.problem(["nodes", ni, "replies", ri, "next"], `el nodo «${rep.next}» no existe en la conversación «${conv.id}»`);
      });
    });
  }

  for (const loc of c.calls) {
    const r = lv.at(loc);
    r.character(loc.value.character, ["character"]);
    loc.value.vocabularyFrom.forEach((u, i) => r.unit(u, ["vocabularyFrom", i]));
  }

  for (const loc of c.scenes) {
    const r = lv.at(loc);
    r.image(loc.value.background, ["background"]);
    loc.value.hotspots.forEach((h, i) => {
      r.character(h.character, ["hotspots", i, "character"]);
      if (!lv.conversations.has(h.conversation))
        r.problem(["hotspots", i, "conversation"], `la conversación «${h.conversation}» no existe en el nivel ${corpus.level}`);
    });
    loc.value.mission.forEach((m, i) => {
      const [convId, nodeId] = m.doneAt.split("#");
      const found = lv.conversations.get(convId)?.nodes.some((n) => n.id === nodeId);
      if (!found) r.problem(["mission", i, "doneAt"], `«${m.doneAt}» no apunta a un nodo existente (formato conversación#nodo)`);
    });
  }

  for (const loc of c.grammar) loc.value.exercises.forEach((e, i) => checkExercise(e, ["exercises", i], lv.at(loc)));
  for (const loc of c.placement) checkExercise(loc.value.exercise, ["exercise"], lv.at(loc));
  for (const loc of c.exams) {
    if (loc.value.target !== corpus.level)
      lv.at(loc).problem(["target"], `el simulacro es de ${loc.value.target} y está en la carpeta ${corpus.level}`);
    // Cada parte una sola vez y en el orden de la prueba: el resultado se da por partes.
    const order = loc.value.sections.map((s) => EXAM_ORDER.indexOf(s.part));
    order.forEach((o, i) => {
      if (i > 0 && o <= order[i - 1])
        lv.at(loc).problem(["sections", i, "part"], `la parte «${loc.value.sections[i].part}» está repetida o fuera del orden de la prueba (${EXAM_ORDER.join(", ")})`);
    });
  }
  for (const loc of c.exams)
    loc.value.sections.forEach((sec, si) => sec.exercises.forEach((e, i) => checkExercise(e, ["sections", si, "exercises", i], lv.at(loc))));

  return lv.issues;
}
