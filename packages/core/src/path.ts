// El camino del curso: secciones A1-B2 con sus unidades y lecciones, y qué está hecho, saltado, abierto o bloqueado.
// Es lineal: la primera lección sin hacer (en el orden de las secciones) es la única abierta. La prueba de nivel
// (P22) coloca al usuario en una unidad: las lecciones sin hacer de las unidades anteriores quedan saltadas.
// Los saltos dentro del camino (`jump_test`) y los repasos opcionales llegan con su issue (roadmap P24).
import { Cefr, type Unit } from "@euskera/schema";

export type LessonStatus = "done" | "skipped" | "open" | "locked";

/** Los ids de lección solo son únicos dentro de su unidad: el evento `lesson_done` guarda esta clave. */
export const lessonKey = (unit: string, lesson: string) => `${unit}/${lesson}`;

/** Las unidades en el orden del camino: por sección y, dentro de cada sección, en el orden del paquete. */
export const inPathOrder = (units: readonly Unit[]) => Cefr.options.flatMap((cefr) => units.filter((u) => u.cefr === cefr));

/** `placedAt`: la unidad donde colocó la prueba de nivel (si no está en el paquete, no salta nada). */
export function coursePath(units: readonly Unit[], done: ReadonlySet<string>, placedAt: string | null = null) {
  const order = inPathOrder(units).map((u) => u.id);
  const skipped = new Set(order.slice(0, Math.max(0, order.indexOf(placedAt ?? ""))));
  let opened = false;
  const status = (unit: string, key: string): LessonStatus => {
    if (done.has(key)) return "done";
    if (skipped.has(unit)) return "skipped";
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
          return { key, kind: l.kind, status: status(u.id, key) };
        }),
      })),
  }));
}

export type CoursePath = ReturnType<typeof coursePath>;

/** La lección abierta del camino (la siguiente que toca hacer), o `null` si no queda ninguna. */
export function openLesson(units: readonly Unit[], done: ReadonlySet<string>, placedAt: string | null = null) {
  for (const section of coursePath(units, done, placedAt))
    for (const u of section.units)
      for (const l of u.lessons) if (l.status === "open") return { unit: u.id, lesson: l.key.slice(u.id.length + 1) };
  return null;
}
