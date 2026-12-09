import { Sentence } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { eventId, instant, parseLocalDay } from "./events";
import type { Verdict } from "./grade";
import { gradeChoice, lessonDone, lessonReducer, lessonSummary, isReported, practiced, REPORT_MAX, reportEvent, reviewGroups, shown, start, type LessonState } from "./lesson";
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
const asking = (total = 3, lives = 5) => lessonReducer(start, { type: "loaded", total, lives, at: t0 });

describe("lessonReducer: transiciones de la máquina de estados", () => {
  it("cargando ─► preguntando la primera pregunta", () => {
    expect(asking()).toEqual({ status: "asking", total: 3, index: 0, results: [], misses: [], combo: 0, bestCombo: 0, startedAt: t0 });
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
    expect(lessonSummary(finished)).toEqual({ accuracy: 2 / 3, ms: 95_000, combo: 2, perfect: false });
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
});
