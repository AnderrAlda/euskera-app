import { describe, expect, it } from "vitest";
import { BOARD, PENALTY_MS, RACE_MS, race, startRace, type RaceAction, type RaceState } from "./race";

const words = ["etxe:casa", "mendi:monte", "kafe:café", "ogi:pan", "ur:agua", "ama:madre"].map((w) => {
  const [lemma, gloss] = w.split(":") as [string, string];
  return { lemma, gloss };
});
const start = () => startRace(words, "seed")!;
const run = (s: RaceState, ...actions: RaceAction[]) => actions.reduce(race, s);
const match = (s: RaceState, id: string) => run(s, { type: "pick", side: "eu", id }, { type: "pick", side: "es", id });

describe("startRace", () => {
  it("empieza con el reloj lleno y un tablero de cuatro parejas", () => {
    const s = start();
    expect(s.left).toBe(RACE_MS);
    expect(s.over).toBe(false);
    expect(s.board.eu).toHaveLength(BOARD);
    expect(new Set(s.board.es.map((p) => p.id))).toEqual(new Set(s.board.eu.map((p) => p.id)));
  });

  it("sin tres palabras distintas no hay reto, y quita lemas o significados repetidos", () => {
    expect(startRace(words.slice(0, 2), "x")).toBeNull();
    expect(startRace([...words.slice(0, 2), { lemma: "etxe", gloss: "hogar" }, { lemma: "bide", gloss: "casa" }], "x")).toBeNull();
    expect(startRace(words.slice(0, 3), "x")!.board.eu).toHaveLength(3);
  });

  it("es el mismo con la misma semilla", () => {
    expect(startRace(words, "a")).toEqual(startRace(words, "a"));
  });
});

describe("el cronómetro", () => {
  it("descuenta el tiempo pasado y acaba en cero, sin bajar de ahí", () => {
    let s = run(start(), { type: "tick", ms: 1_500 });
    expect(s.left).toBe(RACE_MS - 1_500);
    expect(s.over).toBe(false);
    s = run(s, { type: "tick", ms: RACE_MS });
    expect(s.left).toBe(0);
    expect(s.over).toBe(true);
  });

  it("ignora tiempos negativos", () => {
    expect(run(start(), { type: "tick", ms: -500 }).left).toBe(RACE_MS);
  });

  it("acabado, no acepta más jugadas ni descuenta", () => {
    const over = run(start(), { type: "tick", ms: RACE_MS });
    const id = over.board.eu[0]!.id;
    expect(match(over, id)).toBe(over);
    expect(run(over, { type: "tick", ms: 100 })).toBe(over);
  });

  it("emparejar mal resta tiempo y cuenta el fallo; si no queda tiempo, se acaba", () => {
    const s = start();
    const [a, b] = s.board.eu;
    const wrong = run(s, { type: "pick", side: "eu", id: a!.id }, { type: "pick", side: "es", id: b!.id });
    expect(wrong.left).toBe(RACE_MS - PENALTY_MS);
    expect(wrong.mistakes).toBe(1);
    expect(wrong.wrong).toEqual({ eu: a!.id, es: b!.id });
    expect(wrong.last).toEqual({ id: a!.id, ok: false, n: 1 });

    const almost = run(s, { type: "tick", ms: RACE_MS - 1_000 }, { type: "pick", side: "es", id: b!.id }, { type: "pick", side: "eu", id: a!.id });
    expect(almost.left).toBe(0);
    expect(almost.over).toBe(true);
  });
});

describe("las jugadas", () => {
  it("una pareja acertada queda hecha y suma; volver a tocarla no hace nada", () => {
    const s = start();
    const id = s.board.eu[0]!.id;
    const ok = match(s, id);
    expect(ok.matched).toBe(1);
    expect(ok.done).toEqual([id]);
    expect(ok.last).toEqual({ id, ok: true, n: 1 });
    expect(ok.left).toBe(RACE_MS);
    expect(run(ok, { type: "pick", side: "es", id })).toBe(ok);
  });

  it("tocar dos del mismo lado cambia la elección, y la misma la quita", () => {
    const s = start();
    const [a, b] = s.board.eu;
    expect(run(s, { type: "pick", side: "eu", id: a!.id }, { type: "pick", side: "eu", id: b!.id }).chosen).toEqual({ side: "eu", id: b!.id });
    expect(run(s, { type: "pick", side: "eu", id: a!.id }, { type: "pick", side: "eu", id: a!.id }).chosen).toBeNull();
  });

  it("al completar el tablero reparte otro con las palabras siguientes, en bucle", () => {
    let s = start();
    const first = s.board.eu.map((p) => p.id);
    for (const id of first) s = match(s, id);
    expect(s.matched).toBe(BOARD);
    expect(s.done).toEqual([]);
    expect(s.board.eu).toHaveLength(BOARD);
    const second = s.board.eu.map((p) => p.id);
    // Seis palabras: las dos que faltaban y vuelve a empezar por el principio.
    expect(second.filter((id) => !first.includes(id))).toHaveLength(2);
    // Los intentos se siguen contando tras el reparto, y el último es el acierto que cerró el tablero.
    expect(s.last).toEqual({ id: first[BOARD - 1], ok: true, n: BOARD });
    expect(match(s, second[0]!).last?.n).toBe(BOARD + 1);
  });

  it("el fallo marcado se borra con el siguiente toque", () => {
    const s = start();
    const [a, b] = s.board.eu;
    const wrong = run(s, { type: "pick", side: "eu", id: a!.id }, { type: "pick", side: "es", id: b!.id });
    expect(run(wrong, { type: "pick", side: "eu", id: b!.id }).wrong).toBeNull();
  });
});
