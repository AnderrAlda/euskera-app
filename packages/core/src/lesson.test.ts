import { Exercise, Lesson, Sentence, Unit } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { eventId, instant, parseLocalDay, REPORT_TOPICS } from "./events";
import type { Verdict } from "./grade";
import { allowedMisses, writtenInstead, gradeChoice, lessonDone, lessonPlan, showsHints, lessonReducer, lessonSummary, isReported, practiced, REPORT_MAX, reportEvent, supportEvent, reviewGroups, shown, start, type LessonKind, type LessonState } from "./lesson";
import { RULES } from "./rewards";

const correct: Verdict = { kind: "correct" };
const typo: Verdict = { kind: "typo", expected: "kafe", got: "kafa" };
const wrong: Verdict = { kind: "wrong", best: "Nik kafe bat nahi dut." };
const t0 = instant(1_000);

const run = (state: LessonState, ...actions: Parameters<typeof lessonReducer>[1][]) => actions.reduce(lessonReducer, state);
const summary = (s: LessonState) => {
  if (s.status !== "summary") throw new Error(`se esperaba el resumen y llegó ${s.status}`);
  return s;
};
const asking = (total = 3, lives = 5, kind?: LessonKind) => lessonReducer(start, { type: "loaded", total, lives, at: t0, kind });

describe("lessonReducer: transiciones de la máquina de estados", () => {
  it("cargando ─► preguntando la primera pregunta", () => {
    expect(asking()).toEqual({ status: "asking", kind: "lesson", total: 3, index: 0, results: [], misses: [], combo: 0, bestCombo: 0, startedAt: t0 });
  });

  it("cargando sin vidas ─► sin vidas", () => {
    expect(asking(3, 0).status).toBe("out_of_lives");
  });

  it("preguntando ─► respondido con un acierto o una errata; suma a la combo", () => {
    const s = run(asking(), { type: "answer", verdict: correct });
    expect(s).toMatchObject({ status: "answered", verdict: correct, results: ["correct"], combo: 1, bestCombo: 1 });
    expect(run(s, { type: "continue", lives: 5, at: t0 }, { type: "answer", verdict: typo })).toMatchObject({
      status: "answered", verdict: typo, results: ["correct", "typo"], combo: 2, bestCombo: 2,
    });
  });

  it("preguntando ─► explicando con un error; la combo vuelve a cero y se guarda la mejor", () => {
    const s = run(asking(), { type: "answer", verdict: correct }, { type: "continue", lives: 5, at: t0 }, { type: "answer", verdict: wrong });
    expect(s).toMatchObject({ status: "explaining", verdict: wrong, results: ["correct", "wrong"], combo: 0, bestCombo: 1 });
  });

  it("respondido o explicando ─► preguntando la siguiente", () => {
    for (const verdict of [correct, wrong]) {
      const s = run(asking(), { type: "answer", verdict }, { type: "continue", lives: 4, at: t0 });
      expect(s).toMatchObject({ status: "asking", index: 1 });
    }
  });

  it("explicando sin vidas ─► sin vidas; recuperar ─► preguntando la siguiente", () => {
    const s = run(asking(), { type: "answer", verdict: wrong }, { type: "continue", lives: 0, at: t0 });
    expect(s).toMatchObject({ status: "out_of_lives", index: 1 });
    expect(lessonReducer(s, { type: "recover" })).toMatchObject({ status: "asking", index: 1 });
  });

  it("sin vidas ─► salir", () => {
    expect(run(asking(3, 0), { type: "quit" })).toEqual({ status: "quit" });
  });

  it("salir es posible mientras se pregunta", () => {
    expect(run(asking(), { type: "quit" })).toEqual({ status: "quit" });
  });

  it("última pregunta ─► resumen, aunque no queden vidas, con el instante del final; resumen ─► fin", () => {
    const end = instant(61_000);
    const s = run(asking(1), { type: "answer", verdict: wrong }, { type: "continue", lives: 0, at: end });
    expect(s).toMatchObject({ status: "summary", index: 1, endedAt: end });
    expect(lessonReducer(s, { type: "finish" })).toMatchObject({ status: "done", endedAt: end });
  });

  it("ignora las acciones que no salen del estado actual", () => {
    const invalid: [LessonState, Parameters<typeof lessonReducer>[1]][] = [
      [start, { type: "answer", verdict: correct }],
      [start, { type: "continue", lives: 5, at: t0 }],
      [start, { type: "loaded", total: 0, lives: 5, at: t0 }],
      [asking(), { type: "loaded", total: 2, lives: 5, at: t0 }],
      [asking(), { type: "continue", lives: 5, at: t0 }],
      [asking(), { type: "finish" }],
      [asking(), { type: "recover" }],
      [run(asking(), { type: "answer", verdict: correct }), { type: "answer", verdict: wrong }],
      [run(asking(1), { type: "answer", verdict: correct }, { type: "continue", lives: 5, at: t0 }), { type: "quit" }],
      [{ status: "quit" }, { type: "recover" }],
    ];
    for (const [state, action] of invalid) expect(lessonReducer(state, action)).toBe(state);
  });
});

describe("lessonSummary y lessonDone", () => {
  const finished = summary(run(
    asking(3),
    { type: "answer", verdict: wrong }, { type: "continue", lives: 4, at: t0 },
    { type: "answer", verdict: correct }, { type: "continue", lives: 4, at: t0 },
    { type: "answer", verdict: typo }, { type: "continue", lives: 4, at: instant(t0 + 95_000) },
  ));

  it("precisión, tiempo, combo y si fue perfecta salen de los resultados", () => {
    expect(lessonSummary(finished)).toEqual({ accuracy: 2 / 3, ms: 95_000, combo: 2, perfect: false, passed: true });
  });

  it("una lección sin errores es perfecta, aunque tenga erratas", () => {
    const s = run(asking(1), { type: "answer", verdict: typo }, { type: "continue", lives: 5, at: t0 });
    expect(lessonSummary(summary(s))).toMatchObject({ accuracy: 1, perfect: true, combo: 1 });
  });

  it("el evento lesson_done lleva el XP base de RULES, la combo y la clave de la lección", () => {
    expect(lessonDone(finished, "u_a1_01/l1")).toEqual({
      type: "lesson_done", lesson: "u_a1_01/l1", xp: RULES.LESSON_XP, perfect: false, combo: 2,
    });
  });
});

describe("los tipos de lección en el reductor (P24)", () => {
  const ok = (lives = 5) => [{ type: "answer", verdict: correct }, { type: "continue", lives, at: t0 }] as const;
  const ko = (lives = 4) => [{ type: "answer", verdict: wrong }, { type: "continue", lives, at: t0 }] as const;

  it("lesson, checkpoint, unit_review y mastery siguen hasta el final aunque fallen, y cuentan como hechas", () => {
    for (const kind of ["lesson", "checkpoint", "unit_review", "mastery"] as const) {
      const s = summary(run(asking(3, 5, kind), ...ko(), ...ko(), ...ok()));
      expect(s.kind).toBe(kind);
      expect(lessonSummary(s).passed).toBe(true);
      expect(lessonDone(s, "u/x")).toMatchObject({ type: "lesson_done", lesson: "u/x" });
    }
  });

  it("sin tipo, el reductor carga una lección normal", () => {
    expect(asking(1)).toMatchObject({ status: "asking", kind: "lesson" });
  });

  it("solo la maestría quita las pistas", () => {
    expect(showsHints("mastery")).toBe(false);
    for (const kind of ["lesson", "checkpoint", "unit_review", "jump_test"] as const) expect(showsHints(kind)).toBe(true);
  });

  it("jump_test: aprueba con el 80 % de aciertos; las erratas valen", () => {
    expect(allowedMisses(1)).toBe(0);
    expect(allowedMisses(5)).toBe(1);
    expect(allowedMisses(10)).toBe(2);
    const s = summary(run(asking(5, 5, "jump_test"), ...ok(), ...ko(), ...ok(), { type: "answer", verdict: typo }, { type: "continue", lives: 4, at: t0 }, ...ok()));
    expect(lessonSummary(s)).toMatchObject({ passed: true, accuracy: 4 / 5 });
    expect(lessonDone(s, "u/j")).toMatchObject({ type: "lesson_done", lesson: "u/j" });
  });

  it("jump_test: en cuanto ya no puede aprobar, termina sin hacer las preguntas que faltan y no deja lesson_done", () => {
    const s = summary(run(asking(5, 5, "jump_test"), ...ko(), ...ko()));
    expect(s).toMatchObject({ index: 2, total: 5, results: ["wrong", "wrong"] });
    expect(lessonSummary(s).passed).toBe(false);
    expect(lessonDone(s, "u/j")).toBeNull();
    // Con una sola pregunta, un fallo basta para suspender.
    expect(lessonSummary(summary(run(asking(1, 5, "jump_test"), ...ko()))).passed).toBe(false);
  });

  it("jump_test: suspender no deja las vidas a cero en mitad de la prueba, va al resumen", () => {
    expect(run(asking(5, 1, "jump_test"), ...ok(), ...ko(0), ...ko(0)).status).toBe("out_of_lives");
    expect(run(asking(5, 2, "jump_test"), ...ko(1), ...ko(0)).status).toBe("summary");
  });
});

describe("lessonPlan: los ejercicios de cada lección y el repaso de unidad", () => {
  const tok = (t: string) => ({ t, lemma: t.toLowerCase(), gloss: t });
  const sentence = (id: string, eu: string) => Sentence.parse({ id, eu, tokens: eu.split(" ").map(tok), es: [id] });
  const sentences = new Map(["s_a", "s_b", "s_c"].map((id, i) => [id, sentence(id, ["Kaixo", "Agur zuri", "Bai noski"][i])]));
  const tr = (s: string) => ({ kind: "translate", sentence: s, to: "eu", input: "type" });
  const unit = Unit.parse({
    id: "u", cefr: "A1", situation: "s", title: "t",
    guide: { body: "b", keySentences: [], grammar: [] },
    lessons: [
      { id: "l1", kind: "lesson", newWords: [], exercises: [tr("s_a"), tr("s_b")] },
      { id: "l2", kind: "lesson", newWords: [], exercises: [{ kind: "speak", sentence: "s_c" }, tr("s_a")] },
      { id: "m", kind: "mastery", newWords: [], exercises: [tr("s_b")] },
      { id: "r", kind: "unit_review", newWords: [], exercises: [tr("s_c")] },
    ],
  });
  const day = parseLocalDay("2026-01-01");
  const answer = (verdict: "wrong" | "correct", words: string[], i: number) =>
    ({ type: "answer" as const, verdict, words, tags: [], id: eventId(`e${i}`), day, at: instant(i) });
  const ids = (plan: ReturnType<typeof lessonPlan>) => plan.map((p) => `${p.lesson}#${p.index}`);

  it("una lección que no es repaso hace sus ejercicios en orden y los refiere a sí misma", () => {
    const plan = lessonPlan(unit, unit.lessons[1], sentences, []);
    expect(ids(plan)).toEqual(["l2#0", "l2#1"]);
    expect(plan[0].exercise).toBe(unit.lessons[1].exercises[0]);
  });

  it("el repaso junta las frases de la unidad, una vez cada una, y pone primero las más falladas", () => {
    const events = [
      answer("wrong", ["agur", "zuri"], 1), answer("wrong", ["zuri", "agur"], 2), answer("correct", ["agur", "zuri"], 3),
      answer("wrong", ["kaixo"], 4), answer("wrong", ["otra"], 5),
    ];
    // s_b (2 fallos) ▸ s_a (1) ▸ s_c (0, primero el del propio repaso); sin repetir frase ni sacar las de la maestría.
    expect(ids(lessonPlan(unit, unit.lessons[3], sentences, events))).toEqual(["l1#1", "l1#0", "r#0"]);
    // Sin fallos, el orden es el del repaso y luego el de la unidad.
    expect(ids(lessonPlan(unit, unit.lessons[3], sentences, []))).toEqual(["r#0", "l1#0", "l1#1"]);
    // Lo que la app no sabe mostrar no entra (ni ocupa sitio en el repaso).
    expect(ids(lessonPlan(unit, unit.lessons[3], sentences, [], (e) => e.kind !== "speak"))).toEqual(["r#0", "l1#0", "l1#1"]);
    expect(ids(lessonPlan(unit, unit.lessons[1], sentences, [], (e) => e.kind !== "speak"))).toEqual(["l2#1"]);
  });
});

describe("ayudas de los ejercicios", () => {
  const sentence = Sentence.parse({
    id: "s_nik_kafea",
    eu: "Nik kafe bat nahi dut.",
    tokens: [
      { t: "Nik", lemma: "ni", gloss: "yo", stem: 2, tags: ["ergative"] },
      { t: "kafe", lemma: "kafe", gloss: "café" },
      { t: "bat", lemma: "bat", gloss: "un" },
      { t: "nahi", lemma: "nahi", gloss: "querer" },
      { t: "dut", lemma: "edun", gloss: "aux.", tags: ["aux_nor_nork"] },
    ],
    es: ["[yo|] quiero un café"],
  });

  it("practiced da los lemas y las etiquetas de la frase sin repetir", () => {
    expect(practiced(sentence)).toEqual({ words: ["ni", "kafe", "bat", "nahi", "edun"], tags: ["ergative", "aux_nor_nork"] });
  });

  it("shown muestra la primera forma de un patrón con mayúscula inicial", () => {
    expect(shown("[yo|] quiero un café")).toBe("Yo quiero un café");
    expect(shown("{gaur / mendira noa}")).toBe("Gaur mendira noa");
  });

  it("gradeChoice: la opción correcta acierta; otra es un error con su porqué y la correcta", () => {
    const options = [
      { text: "Nik kafe bat nahi dut.", correct: true },
      { text: "Ni kafe bat nahi dut.", correct: false, why: "Falta la -k del ergativo." },
      { text: "Nik kafe bat nahi duzu.", correct: false },
    ];
    expect(gradeChoice(options, 0)).toEqual({ kind: "correct" });
    expect(gradeChoice(options, 1)).toEqual({ kind: "wrong", why: "Falta la -k del ergativo.", best: "Nik kafe bat nahi dut." });
    expect(gradeChoice(options, 2)).toEqual({ kind: "wrong", best: "Nik kafe bat nahi dut." });
  });
});

describe("revisión de la lección", () => {
  const ergative: Verdict = { kind: "wrong", why: "Falta la -k del ergativo.", tag: "ergative", best: "Nik kafe bat nahi dut." };
  const allative: Verdict = { kind: "wrong", why: "Se usa -ra.", tag: "allative", best: "Gaur mendira noa." };

  it("guarda cada fallo con su pregunta; los aciertos y las erratas no", () => {
    const s = run(
      asking(3),
      { type: "answer", verdict: ergative },
      { type: "continue", lives: 5, at: t0 },
      { type: "answer", verdict: typo },
      { type: "continue", lives: 5, at: t0 },
      { type: "answer", verdict: wrong },
      { type: "continue", lives: 5, at: t0 },
    );
    expect(summary(s).misses).toEqual([
      { index: 0, verdict: ergative },
      { index: 2, verdict: wrong },
    ]);
  });

  it("agrupa los fallos por etiqueta en orden de aparición y deja los que no la tienen al final", () => {
    const misses = [
      { index: 0, verdict: wrong },
      { index: 1, verdict: ergative },
      { index: 3, verdict: allative },
      { index: 4, verdict: ergative },
    ] as const;
    expect(reviewGroups(misses)).toEqual([
      { tag: "ergative", misses: [misses[1], misses[3]] },
      { tag: "allative", misses: [misses[2]] },
      { tag: null, misses: [misses[0]] },
    ]);
  });

  it("sin fallos no hay grupos", () => {
    expect(reviewGroups([])).toEqual([]);
  });
});

describe("reportEvent", () => {
  const ref = { version: "2026.12.09-1", lesson: "u_a1_01/l1", index: 2 };
  it("registra el ejercicio y el texto sin espacios de más", () => {
    expect(reportEvent(ref, "  La traducción no es natural \n")).toEqual({ type: "report", exercise: ref, text: "La traducción no es natural" });
  });
  it("recorta un texto demasiado largo", () => {
    expect(reportEvent(ref, "a".repeat(2000)).text).toHaveLength(REPORT_MAX);
  });
});

describe("isReported", () => {
  const ref = { version: "1", lesson: "u_a1_01/l1", index: 2 };
  const at = (body: Parameters<typeof reportEvent>[0]) => ({ ...reportEvent(body, "x"), id: eventId("e"), day: parseLocalDay("2026-01-01"), at: t0 });
  it("solo cuenta el reporte del mismo ejercicio en la misma versión", () => {
    expect(isReported([at(ref)], ref)).toBe(true);
    expect(isReported([at({ ...ref, index: 1 }), at({ ...ref, version: "2" })], ref)).toBe(false);
  });
  it("un mensaje de la ayuda no marca ningún ejercicio", () => {
    const msg = { ...supportEvent("contenido", "x"), id: eventId("m"), day: parseLocalDay("2026-01-01"), at: t0 };
    expect(isReported([msg], ref)).toBe(false);
  });
});

describe("supportEvent", () => {
  it("registra el tema y el texto sin espacios de más, sin ejercicio", () => {
    expect(supportEvent("app", "  No suena el audio \n")).toEqual({ type: "report", topic: "app", text: "No suena el audio" });
  });
  it("recorta un texto demasiado largo", () => {
    expect(supportEvent("otro", "a".repeat(2000)).text).toHaveLength(REPORT_MAX);
  });
  it("los temas son los que acepta la tabla de reportes, empezando por los fallos de contenido", () => {
    expect(REPORT_TOPICS).toEqual(["contenido", "app", "cuenta", "idea", "otro"]);
  });
});

describe("writtenInstead: sin escucha o sin habla, escritura", () => {
  const listen = Exercise.parse({ kind: "listen_type", sentence: "s_a" });
  const choose = Exercise.parse({ kind: "listen_choose", sentence: "s_b", options: [{ text: "a", correct: true }, { text: "b" }] });
  const speak = Exercise.parse({ kind: "speak", sentence: "s_c" });
  const sayImage = Exercise.parse({ kind: "say_image", word: "w_x" });
  const written = (sentence: string) => ({ kind: "translate", sentence, to: "eu", input: "type", extraTiles: [] });

  it("con todo activado no cambia nada", () => {
    const swap = writtenInstead({ listening: false, speaking: false });
    for (const e of [listen, choose, speak, sayImage]) expect(swap(e)).toBe(e);
  });

  it("sin escucha, los de escucha pasan a traducir al euskera escribiendo; los de habla siguen", () => {
    const swap = writtenInstead({ listening: true, speaking: false });
    expect(swap(listen)).toEqual(written("s_a"));
    expect(swap(choose)).toEqual(written("s_b"));
    expect(swap(speak)).toBe(speak);
  });

  it("sin habla, decir una frase pasa a escribirla y decir una imagen sale de la lección", () => {
    const swap = writtenInstead({ listening: false, speaking: true });
    expect(swap(speak)).toEqual(written("s_c"));
    expect(swap(sayImage)).toBeNull();
    expect(swap(listen)).toBe(listen);
  });
});

describe("lessonPlan con sustituto", () => {
  const tok = (t: string) => ({ t, lemma: t.toLowerCase(), gloss: t });
  const sentences = new Map([["s_a", Sentence.parse({ id: "s_a", eu: "Kaixo", tokens: [tok("Kaixo")], es: ["hola"] })]]);
  const unit = Unit.parse({
    id: "u", cefr: "A1", situation: "s", title: "t",
    guide: { body: "b", keySentences: [], grammar: [] },
    lessons: [{ id: "l1", kind: "lesson", newWords: [], exercises: [{ kind: "listen_type", sentence: "s_a" }, { kind: "say_image", word: "w_x" }] }],
  });

  it("la lección sin escucha trae escritura en su lugar, con su origen; lo que no tiene sustituto no entra", () => {
    const plan = lessonPlan(unit, unit.lessons[0], sentences, [], (e) => e.kind !== "listen_type", writtenInstead({ listening: true, speaking: true }));
    expect(plan).toEqual([{ exercise: { kind: "translate", sentence: "s_a", to: "eu", input: "type", extraTiles: [] }, unit: "u", lesson: "l1", index: 0 }]);
  });

  it("un sustituto igual a otro ejercicio de la lección no se repite", () => {
    const lesson = Lesson.parse({
      id: "l2", kind: "lesson", newWords: [],
      exercises: [{ kind: "listen_type", sentence: "s_a" }, { kind: "speak", sentence: "s_a" }, { kind: "translate", sentence: "s_b", to: "eu", input: "type" }, { kind: "listen_type", sentence: "s_b" }],
    });
    const plan = lessonPlan(unit, lesson, sentences, [], () => true, writtenInstead({ listening: true, speaking: true }));
    expect(plan.map((p) => `${p.index}:${p.exercise.kind}`)).toEqual(["0:translate", "2:translate"]);
  });
});
