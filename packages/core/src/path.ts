// El camino del curso: secciones A1-B2 con sus unidades y lecciones, y qué está hecho, abierto o bloqueado.
// Es lineal: la primera lección sin hacer (en el orden del paquete) es la única abierta. Los saltos (`jump_test`)
// y los repasos opcionales llegan con su issue (roadmap P24).
import { Cefr, type Unit } from "@euskera/schema";

export type LessonStatus = "done" | "open" | "locked";

/** Los ids de lección solo son únicos dentro de su unidad: el evento `lesson_done` guarda esta clave. */
export const lessonKey = (unit: string, lesson: string) => `${unit}/${lesson}`;

export function coursePath(units: readonly Unit[], done: ReadonlySet<string>) {
  let opened = false;
  const status = (key: string): LessonStatus => {
    if (done.has(key)) return "done";
    if (opened) return "locked";
    opened = true;
    return "open";
  };
  return Cefr.options.map((cefr) => ({
    cefr,
    units: units
      .filter((u) => u.cefr === cefr)
      .map((u) => ({
        id: u.id,
        title: u.title,
        situation: u.situation,
        lessons: u.lessons.map((l) => {
          const key = lessonKey(u.id, l.id);
          return { key, kind: l.kind, status: status(key) };
        }),
      })),
  }));
}

export type CoursePath = ReturnType<typeof coursePath>;
