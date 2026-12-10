import { Unit, type Cefr } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { coursePath, lessonKey, openLesson } from "./path";

const exercises = [{ kind: "speak", sentence: "s_x" }];
// «l1» es una lección normal; «mastery:m», una lección del tipo `mastery` con id «m».
const unit = (id: string, cefr: Cefr, lessons: string[]) =>
  Unit.parse({
    id, cefr, situation: "s", title: `t_${id}`,
    guide: { body: "b", keySentences: [], grammar: [] },
    lessons: lessons.map((l) => {
      const [kind, lid] = l.includes(":") ? l.split(":") : ["lesson", l];
      return { id: lid, kind, newWords: [], exercises };
    }),
  });

const statuses = (path: ReturnType<typeof coursePath>) =>
  path.flatMap((s) => s.units.flatMap((u) => u.lessons.map((l) => `${l.key}:${l.status}`)));

describe("coursePath", () => {
  const units = [unit("u1", "A1", ["l1", "l2"]), unit("u2", "A1", ["l1"]), unit("u3", "A2", ["l1"])];

  it("muestra las cuatro secciones en orden, aunque no tengan unidades", () => {
    const path = coursePath(units, new Set());
    expect(path.map((s) => s.cefr)).toEqual(["A1", "A2", "B1", "B2"]);
    expect(path.map((s) => s.units.map((u) => u.id))).toEqual([["u1", "u2"], ["u3"], [], []]);
  });

  it("sin progreso abre solo la primera lección", () => {
    expect(statuses(coursePath(units, new Set()))).toEqual(["u1/l1:open", "u1/l2:locked", "u2/l1:locked", "u3/l1:locked"]);
  });

  it("cada lección hecha abre la siguiente, también la de la unidad y la sección siguientes", () => {
    expect(statuses(coursePath(units, new Set(["u1/l1", "u1/l2"])))).toEqual([
      "u1/l1:done", "u1/l2:done", "u2/l1:open", "u3/l1:locked",
    ]);
    expect(statuses(coursePath(units, new Set(["u1/l1", "u1/l2", "u2/l1"])))).toEqual([
      "u1/l1:done", "u1/l2:done", "u2/l1:done", "u3/l1:open",
    ]);
  });

  it("los ids de lección se repiten entre unidades: la clave lleva la unidad", () => {
    expect(lessonKey("u2", "l1")).toBe("u2/l1");
    expect(statuses(coursePath(units, new Set(["u2/l1"])))).toEqual(["u1/l1:open", "u1/l2:locked", "u2/l1:done", "u3/l1:locked"]);
  });

  it("el desbloqueo sigue el orden de las secciones, no el del paquete", () => {
    const desordenadas = [unit("u3", "A2", ["l1"]), unit("u1", "A1", ["l1"])];
    expect(statuses(coursePath(desordenadas, new Set()))).toEqual(["u1/l1:open", "u3/l1:locked"]);
  });

  it("con la prueba de nivel, las unidades anteriores a la colocada quedan saltadas y se abre la colocada", () => {
    expect(statuses(coursePath(units, new Set(), "u3"))).toEqual(["u1/l1:skipped", "u1/l2:skipped", "u2/l1:skipped", "u3/l1:open"]);
    // Lo hecho sigue contando como hecho, también antes de la colocación.
    expect(statuses(coursePath(units, new Set(["u1/l1"]), "u2"))).toEqual(["u1/l1:done", "u1/l2:skipped", "u2/l1:open", "u3/l1:locked"]);
    // Una colocación que el paquete ya no tiene no salta nada.
    expect(statuses(coursePath(units, new Set(), "u9"))).toEqual(["u1/l1:open", "u1/l2:locked", "u2/l1:locked", "u3/l1:locked"]);
  });

  it("todo hecho: no queda ninguna abierta ni bloqueada", () => {
    const all = new Set(["u1/l1", "u1/l2", "u2/l1", "u3/l1"]);
    expect(statuses(coursePath(units, all)).every((s) => s.endsWith(":done"))).toBe(true);
  });
});

describe("openLesson", () => {
  const units = [unit("u1", "A1", ["l1", "l2"]), unit("u2", "A1", ["l1"]), unit("u3", "A2", ["l1"])];

  it("sin progreso es la primera lección del camino", () => {
    expect(openLesson(units, new Set())).toEqual({ unit: "u1", lesson: "l1" });
  });

  it("sigue el orden de las secciones, no el del paquete", () => {
    expect(openLesson([units[2], ...units.slice(0, 2)], new Set())).toEqual({ unit: "u1", lesson: "l1" });
  });

  it("tras la prueba de nivel es la primera lección de la unidad donde colocó", () => {
    expect(openLesson(units, new Set(), "u3")).toEqual({ unit: "u3", lesson: "l1" });
  });

  it("si la unidad colocada no está en el paquete, no salta nada", () => {
    expect(openLesson(units, new Set(), "u9")).toEqual({ unit: "u1", lesson: "l1" });
  });

  it("con todo hecho, o sin unidades, no hay ninguna", () => {
    expect(openLesson(units, new Set(["u1/l1", "u1/l2", "u2/l1", "u3/l1"]))).toBeNull();
    expect(openLesson([], new Set())).toBeNull();
  });
});

describe("coursePath con los otros tipos de lección (P24)", () => {
  const units = [
    unit("u1", "A1", ["l1", "mastery:m", "checkpoint:c", "unit_review:r", "jump_test:j"]),
    unit("u2", "A1", ["jump_test:j", "l1"]),
    unit("u3", "A2", ["l1"]),
  ];

  it("el punto de control es obligatorio y sigue el orden; la maestría y el repaso esperan a lo obligatorio anterior", () => {
    expect(statuses(coursePath(units, new Set()))).toEqual([
      "u1/l1:open", "u1/m:locked", "u1/c:locked", "u1/r:locked", "u1/j:open", "u2/j:open", "u2/l1:locked", "u3/l1:locked",
    ]);
    // Tras l1: se abre el punto de control y, sin bloquear nada, la maestría.
    expect(statuses(coursePath(units, new Set(["u1/l1"])))).toEqual([
      "u1/l1:done", "u1/m:open", "u1/c:open", "u1/r:locked", "u1/j:open", "u2/j:open", "u2/l1:locked", "u3/l1:locked",
    ]);
    // La maestría y el repaso son opcionales: con el punto de control hecho se abre la unidad siguiente.
    expect(statuses(coursePath(units, new Set(["u1/l1", "u1/c"])))).toEqual([
      "u1/l1:done", "u1/m:open", "u1/c:done", "u1/r:open", "u1/j:open", "u2/j:open", "u2/l1:open", "u3/l1:locked",
    ]);
  });

  it("la lección abierta es la obligatoria, nunca un salto ni un repaso", () => {
    expect(openLesson(units, new Set())).toEqual({ unit: "u1", lesson: "l1" });
    expect(openLesson(units, new Set(["u1/l1", "u1/c"]))).toEqual({ unit: "u2", lesson: "l1" });
  });

  it("aprobar un salto deja saltadas, sin hacerlas, las lecciones de su unidad y de las anteriores", () => {
    expect(statuses(coursePath(units, new Set(["u2/j"])))).toEqual([
      "u1/l1:skipped", "u1/m:skipped", "u1/c:skipped", "u1/r:skipped", "u1/j:skipped", "u2/j:done", "u2/l1:skipped", "u3/l1:open",
    ]);
    expect(openLesson(units, new Set(["u2/j"]))).toEqual({ unit: "u3", lesson: "l1" });
    // Lo hecho sigue hecho; vale el salto o la colocación que llegue más lejos.
    expect(statuses(coursePath(units, new Set(["u1/l1", "u1/j"]), "u3"))).toEqual([
      "u1/l1:done", "u1/m:skipped", "u1/c:skipped", "u1/r:skipped", "u1/j:done", "u2/j:skipped", "u2/l1:skipped", "u3/l1:open",
    ]);
    expect(statuses(coursePath(units, new Set(["u2/j"]), "u2"))[6]).toBe("u2/l1:skipped");
  });

  it("un `lesson_done` de una lección normal no salta nada aunque se llame como un salto", () => {
    const plain = [unit("u1", "A1", ["j", "l2"]), unit("u2", "A1", ["l1"])];
    expect(statuses(coursePath(plain, new Set(["u1/j"])))).toEqual(["u1/j:done", "u1/l2:open", "u2/l1:locked"]);
  });
});
