import type { ExamSet, Exercise } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { bundled } from "../../course/bundled";
import { examResult, examSteps } from "./exam";

const ex = (kind: string) => ({ kind, sentence: "a" }) as unknown as Exercise;
const exam = {
  id: "e", target: "A1", title: "Simulacro",
  sections: [
    { part: "reading", exercises: [ex("read_answer"), ex("read_answer")] },
    { part: "listening", exercises: [ex("listen_choose")] },
    { part: "speaking", exercises: [ex("speak")] },
  ],
} as ExamSet;

describe("examSteps", () => {
  it("pone las preguntas de todas las partes en el orden de la prueba", () => {
    expect(examSteps(exam, () => true).map((s) => s.part)).toEqual(["reading", "reading", "listening", "speaking"]);
  });

  it("baraja las opciones de forma estable: en un examen la correcta no puede ir siempre la primera", () => {
    if (!bundled.ok) throw new Error(bundled.error);
    const real = bundled.pack.exams[0];
    const optionsOf = (e: Exercise): readonly unknown[] => ("options" in e && e.options ? e.options : []);
    const firsts = (steps: ReturnType<typeof examSteps>) =>
      steps.flatMap((s) => optionsOf(s.exercise).slice(0, 1).map((o) => (o as { correct?: boolean }).correct === true));
    const once = examSteps(real, () => true);
    expect(firsts(once).length).toBeGreaterThan(3);
    expect(firsts(once).every(Boolean)).toBe(false);
    expect(examSteps(real, () => true)).toEqual(once);
    // El contenido no cambia: las mismas opciones, en otro orden.
    const original = real.sections.flatMap((s) => s.exercises);
    once.forEach((s, i) => expect(new Set(optionsOf(s.exercise))).toEqual(new Set(optionsOf(original[i]))));
  });

  it("salta lo que no se puede plantear, sin cambiarlo por otra cosa", () => {
    expect(examSteps(exam, (e) => e.kind !== "speak").map((s) => s.exercise.kind)).toEqual(["read_answer", "read_answer", "listen_choose"]);
  });
});

describe("examResult", () => {
  const all = examSteps(exam, () => true);

  it("todo bien en todas las partes: vas bien encaminado", () => {
    const r = examResult(exam, all, ["correct", "typo", "correct", "correct"]);
    expect(r.parts).toEqual([
      { part: "reading", right: 2, total: 2 },
      { part: "listening", right: 1, total: 1 },
      { part: "speaking", right: 1, total: 1 },
    ]);
    expect(r).toMatchObject({ right: 4, total: 4, skipped: [], band: "ready" });
  });

  it("una parte floja baja el resultado aunque la media sea buena", () => {
    const r = examResult(exam, all, ["correct", "correct", "correct", "wrong"]);
    expect(r).toMatchObject({ right: 3, total: 4, band: "close" });
  });

  it("menos de la mitad bien: sigue practicando", () => {
    expect(examResult(exam, all, ["wrong", "wrong", "correct", "wrong"]).band).toBe("keep");
  });

  it("una parte sin practicar se nombra y no deja dar el resultado por bueno", () => {
    const steps = examSteps(exam, (e) => e.kind !== "speak");
    const r = examResult(exam, steps, ["correct", "correct", "correct"]);
    expect(r).toMatchObject({ right: 3, total: 3, skipped: ["speaking"], band: "close" });
    expect(r.parts.map((p) => p.part)).toEqual(["reading", "listening"]);
  });
});

describe("contenido", () => {
  it("A1 trae un simulacro con las cinco partes de la prueba, en orden", () => {
    if (!bundled.ok) throw new Error(bundled.error);
    expect(bundled.pack.exams.map((e) => e.sections.map((s) => s.part))).toEqual([["reading", "listening", "structures", "writing", "speaking"]]);
  });
});
