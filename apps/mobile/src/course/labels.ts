import type { CoursePath, LessonStatus } from "@euskera/core";

type Lesson = CoursePath[number]["units"][number]["lessons"][number];

const KIND: Record<Exclude<Lesson["kind"], "lesson">, string> = {
  checkpoint: "Punto de control",
  unit_review: "Repaso de la unidad",
  mastery: "Maestría",
  jump_test: "Saltar adelante",
};

export const STATUS: Record<LessonStatus, string> = { done: "hecha", skipped: "saltada", open: "abierta", locked: "bloqueada" };

/** «Lección 1», «Lección 2»… para las normales; el nombre del tipo para las demás. */
export function lessonLabels(lessons: readonly Lesson[]): string[] {
  let n = 0;
  return lessons.map((l) => (l.kind === "lesson" ? `Lección ${++n}` : KIND[l.kind]));
}
