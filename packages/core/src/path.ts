// El camino del curso: secciones A1-B2 con sus unidades y lecciones, y qué está hecho, saltado, abierto o bloqueado.
// Es lineal en lo obligatorio (`lesson` y `checkpoint`): la primera sin hacer es la única obligatoria abierta.
// La maestría y el repaso de unidad son opcionales: se abren cuando está hecho (o saltado) todo lo obligatorio
// anterior y no bloquean nada. El salto (`jump_test`) está abierto siempre. La prueba de nivel (P22) coloca al
// usuario en una unidad y aprobar un salto cubre su unidad y las anteriores (P24): lo cubierto sin hacer queda saltado.
import { Cefr, type Lesson, type Unit } from "@euskera/schema";

export type LessonStatus = "done" | "skipped" | "open" | "locked";

/** Los ids de lección solo son únicos dentro de su unidad: el evento `lesson_done` guarda esta clave. */
export const lessonKey = (unit: string, lesson: string) => `${unit}/${lesson}`;

/** Las unidades en el orden del camino: por sección y, dentro de cada sección, en el orden del paquete. */
export const inPathOrder = (units: readonly Unit[]) => Cefr.options.flatMap((cefr) => units.filter((u) => u.cefr === cefr));

/** Lo que hay que hacer para avanzar; el resto (maestría, repaso, salto) es opcional. */
export const isRequired = (kind: Lesson["kind"]) => kind === "lesson" || kind === "checkpoint";

/** Cuántas unidades del principio del camino quedan cubiertas por la colocación y los saltos aprobados. */
function covered(order: readonly Unit[], done: ReadonlySet<string>, placedAt: string | null) {
  let n = Math.max(0, order.findIndex((u) => u.id === placedAt));
  order.forEach((u, i) => {
    if (u.lessons.some((l) => l.kind === "jump_test" && done.has(lessonKey(u.id, l.id)))) n = Math.max(n, i + 1);
  });
  return new Set(order.slice(0, n).map((u) => u.id));
}

/** `placedAt`: la unidad donde colocó la prueba de nivel (si no está en el paquete, no salta nada). */
export function coursePath(units: readonly Unit[], done: ReadonlySet<string>, placedAt: string | null = null) {
  const skipped = covered(inPathOrder(units), done, placedAt);
  let opened = false; // ya hay una lección obligatoria abierta: lo que viene detrás espera
  const status = (unit: string, key: string, kind: Lesson["kind"]): LessonStatus => {
    if (done.has(key)) return "done";
    if (skipped.has(unit)) return "skipped";
    if (kind === "jump_test") return "open";
    if (opened) return "locked";
    if (isRequired(kind)) opened = true;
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
          return { id: l.id, key, kind: l.kind, status: status(u.id, key, l.kind) };
        }),
      })),
  }));
}

export type CoursePath = ReturnType<typeof coursePath>;

/** La lección obligatoria abierta del camino (la siguiente que toca hacer), o `null` si no queda ninguna. */
export function openLesson(units: readonly Unit[], done: ReadonlySet<string>, placedAt: string | null = null) {
  for (const section of coursePath(units, done, placedAt))
    for (const u of section.units)
      for (const l of u.lessons) if (l.status === "open" && isRequired(l.kind)) return { unit: u.id, lesson: l.id };
  return null;
}
