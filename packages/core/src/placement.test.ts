import { Unit, type Cefr } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { coursePath } from "./path";
import { placementAnswer, placementStart, placementUnit, type PlacementState } from "./placement";

const LEVELS: Cefr[] = ["A1", "A2", "B1", "B2"];

/** Un respondedor simulado: acierta todo lo de su nivel o por debajo (-1 = no sabe nada, 3 = lo sabe todo). */
function run(knows: number, start: PlacementState, slips = new Set<number>()) {
  let s = start;
  const asked: Cefr[] = [];
  while (s.kind === "asking") {
    asked.push(s.level);
    const correct = LEVELS.indexOf(s.level) <= knows !== slips.has(asked.length);
    s = placementAnswer(s, correct);
  }
  return { result: s.cefr, asked };
}

describe("prueba de nivel", () => {
  it("sin conocimientos previos empieza en A1; quien dice saber algo, en A2", () => {
    expect(placementStart("cero")).toMatchObject({ kind: "asking", level: "A1", index: 0 });
    expect(placementStart("algo")).toMatchObject({ kind: "asking", level: "A2", index: 0 });
    expect(placementStart("olvidado")).toMatchObject({ kind: "asking", level: "A2", index: 0 });
  });

  for (const declared of ["cero", "algo"] as const)
    it(`cada respondedor acaba en el primer nivel que no domina (empezando por lo declarado: ${declared})`, () => {
      expect([-1, 0, 1, 2, 3].map((k) => run(k, placementStart(declared)).result)).toEqual(["A1", "A2", "B1", "B2", "B2"]);
    });

  it("sube con dos aciertos y baja con dos fallos", () => {
    expect(run(3, placementStart("algo")).asked).toEqual(["A2", "A2", "B1", "B1", "B2", "B2"]);
    expect(run(-1, placementStart("algo")).asked).toEqual(["A2", "A2", "A1", "A1"]);
    // Baja a A1, lo domina y no vuelve a preguntar A2, que ya falló.
    expect(run(0, placementStart("algo")).asked).toEqual(["A2", "A2", "A1", "A1"]);
  });

  it("un despiste no cambia el resultado: con un acierto y un fallo hay una tercera pregunta", () => {
    const { result, asked } = run(1, placementStart("cero"), new Set([2]));
    expect(asked).toEqual(["A1", "A1", "A1", "A2", "A2", "B1", "B1"]);
    expect(result).toBe("B1");
  });

  it("cada pregunta de un nivel es distinta (índice 0, 1, 2) y no hay más de tres por nivel", () => {
    let s = placementStart("cero");
    const seen: string[] = [];
    for (const correct of [true, false, true, false, true, false]) {
      if (s.kind !== "asking") break;
      seen.push(`${s.level}${s.index}`);
      s = placementAnswer(s, correct);
    }
    expect(seen).toEqual(["A10", "A11", "A12", "A20", "A21", "A22"]);
    expect(s).toEqual({ kind: "done", cefr: "A2" });
  });

  it("responder cuando ya terminó no cambia nada", () => {
    const done = run(3, placementStart("cero"));
    const s: PlacementState = { kind: "done", cefr: done.result };
    expect(placementAnswer(s, false)).toBe(s);
  });
});

const exercises = [{ kind: "speak", sentence: "s_x" }];
const unit = (id: string, cefr: Cefr) =>
  Unit.parse({
    id, cefr, situation: "s", title: id,
    guide: { body: "b", keySentences: [], grammar: [] },
    lessons: ["l1", "l2"].map((l) => ({ id: l, kind: "lesson", newWords: [], exercises })),
  });

describe("colocación en el camino", () => {
  const units = [unit("a1a", "A1"), unit("a1b", "A1"), unit("a2", "A2"), unit("b1", "B1")];

  it("coloca en la primera unidad del nivel; si el nivel aún no tiene unidades, en la última que haya", () => {
    expect(["A1", "A2", "B1", "B2"].map((c) => placementUnit(units, c as Cefr))).toEqual(["a1a", "a2", "b1", "b1"]);
    expect(placementUnit([unit("b1", "B1"), unit("a1a", "A1")], "A2")).toBe("b1");
    expect(placementUnit([], "A1")).toBeNull();
  });

  it("quien acierta todo acaba más adelante en el camino que quien falla todo", () => {
    const open = (cefr: Cefr) => {
      const statuses = coursePath(units, new Set(), placementUnit(units, cefr)).flatMap((s) =>
        s.units.flatMap((u) => u.lessons.map((l) => l)),
      );
      return statuses.findIndex((l) => l.status === "open");
    };
    const best = run(3, placementStart("algo")).result;
    const worst = run(-1, placementStart("algo")).result;
    expect(open(best)).toBeGreaterThan(open(worst));
    expect(open(worst)).toBe(0);
  });
});
