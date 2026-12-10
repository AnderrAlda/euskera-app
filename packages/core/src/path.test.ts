import { Unit, type Cefr } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { coursePath, lessonKey, openLesson } from "./path";

const exercises = [{ kind: "speak", sentence: "s_x" }];
const unit = (id: string, cefr: Cefr, lessons: string[]) =>
  Unit.parse({
    id, cefr, situation: "s", title: `t_${id}`,
    guide: { body: "b", keySentences: [], grammar: [] },
    lessons: lessons.map((l) => ({ id: l, kind: "lesson", newWords: [], exercises })),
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
