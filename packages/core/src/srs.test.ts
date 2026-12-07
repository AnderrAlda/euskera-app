import type { GrammarTag } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { derive } from "./derive";
import { addDays, eventId, instant, parseLocalDay, type LocalDay, type ProgressEvent } from "./events";
import type { Verdict } from "./grade";
import type { ItemKey } from "./srs";

let n = 0;
const answer = (d: string, verdict: Verdict["kind"], words: string[], tags: GrammarTag[] = []): ProgressEvent => ({
  id: eventId(`e${n++}`),
  day: parseLocalDay(d),
  at: instant(Date.parse(`${d}T12:00:00Z`)),
  type: "answer",
  verdict,
  words,
  tags,
});
const day = parseLocalDay;
const cards = (log: ProgressEvent[], today = "2027-06-01") => derive(log, day(today), instant(0)).srs;
const isDue = (log: ProgressEvent[], key: ItemKey, today: string) => cards(log, today).get(key)!.due <= day(today);
const gaps = (log: ProgressEvent[]) =>
  log.slice(1).map((e, i) => (Date.parse(e.day) - Date.parse(log[i].day)) / 86_400_000);

// Repasa cada palabra el día que vence, con el veredicto que dicte `verdictOn`, hasta `until`.
function simulate(words: string[], until: string, verdictOn: (word: string, d: LocalDay) => Verdict["kind"]) {
  const log: ProgressEvent[] = [];
  const due = new Map(words.map((w) => [w, day("2027-01-04")]));
  for (let d = day("2027-01-04"); d <= day(until); d = addDays(d, 1)) {
    for (const w of words) {
      if (due.get(w)! > d) continue;
      log.push(answer(d, verdictOn(w, d), [w]));
      due.set(w, cards(log, d).get(`word:${w}`)!.due);
    }
  }
  return log;
}

describe("repetición espaciada", () => {
  it("devuelve antes una palabra fallada que una acertada", () => {
    const log = [answer("2027-01-04", "correct", ["etxe"]), answer("2027-01-04", "wrong", ["mendi"])];
    const srs = cards(log);
    expect(srs.get("word:mendi")!.due < srs.get("word:etxe")!.due).toBe(true);
    expect(srs.get("word:mendi")).toEqual({ step: 0, due: "2027-01-04", strength: 0, lapses: 1 });
    expect(srs.get("word:etxe")).toEqual({ step: 1, due: "2027-01-05", strength: 1 / 7, lapses: 0 });
  });

  it("espacia cada vez más una palabra que se acierta siempre, durante seis meses", () => {
    const log = simulate(["etxe"], "2027-07-01", () => "correct");
    expect(gaps(log)).toEqual([1, 3, 7, 16, 35, 80]);
    expect(cards(log).get("word:etxe")!.strength).toBe(1);
  });

  it("baja al peldaño 0 una palabra fallada tras semanas de aciertos y la vuelve a subir", () => {
    let failed = false;
    const log = simulate(["etxe"], "2027-03-15", (_, d) => (d >= day("2027-01-20") && !failed ? ((failed = true), "wrong") : "correct"));
    // Aciertos a 1, 3, 7 y 16 días; el fallo del 31 de enero reinicia la escalera.
    expect(gaps(log)).toEqual([1, 3, 7, 16, 1, 1, 3, 7, 16]);
    expect(cards(log, "2027-03-15").get("word:etxe")).toMatchObject({ step: 5, lapses: 1 });
  });

  it("pide más repasos a la palabra difícil que a la fácil en ocho semanas", () => {
    const log = simulate(["etxe", "zuhaitz"], "2027-03-01", (w, d) =>
      w === "zuhaitz" && Date.parse(d) % (3 * 86_400_000) === 0 ? "wrong" : "correct",
    );
    const count = (w: string) => log.filter((e) => e.type === "answer" && e.words.includes(w)).length;
    expect(count("zuhaitz")).toBeGreaterThan(count("etxe"));
    const srs = cards(log, "2027-03-01");
    expect(srs.get("word:zuhaitz")!.strength).toBeLessThan(srs.get("word:etxe")!.strength);
  });

  it("no sube de peldaño al acertar antes de la fecha", () => {
    const log = [
      answer("2027-01-04", "correct", ["etxe"]),
      answer("2027-01-05", "correct", ["etxe"]), // peldaño 2, vence el 8
      answer("2027-01-06", "correct", ["etxe"]), // antes de tiempo
    ];
    expect(cards(log).get("word:etxe")).toMatchObject({ step: 2, due: "2027-01-09" });
  });

  it("cuenta la errata como acierto", () => {
    expect(cards([answer("2027-01-04", "typo", ["etxe"])]).get("word:etxe")).toMatchObject({ step: 1, lapses: 0 });
  });

  it("lleva una tarjeta por etiqueta gramatical además de por palabra", () => {
    const log = [
      answer("2027-01-04", "correct", ["ni", "etxe"], ["inessive"]),
      answer("2027-01-04", "wrong", ["gu", "mendi"], ["ergative"]),
    ];
    const srs = cards(log);
    expect([...srs.keys()].sort()).toEqual(["tag:ergative", "tag:inessive", "word:etxe", "word:gu", "word:mendi", "word:ni"]);
    expect(isDue(log, "tag:ergative", "2027-01-04")).toBe(true);
    expect(isDue(log, "tag:inessive", "2027-01-04")).toBe(false);
  });

  it("trata varias respuestas del mismo día como un repaso, fallido si alguna falló, en cualquier orden", () => {
    const sameDay = [
      answer("2027-01-04", "correct", ["etxe"]),
      answer("2027-01-04", "wrong", ["etxe"]),
      answer("2027-01-04", "correct", ["etxe"]),
    ];
    for (const log of [sameDay, [...sameDay].reverse(), [sameDay[1], sameDay[0], sameDay[2]]])
      expect(cards(log).get("word:etxe")).toEqual({ step: 0, due: "2027-01-04", strength: 0, lapses: 1 });
  });

  it("da las mismas tarjetas con el registro barajado y con duplicados de otro dispositivo", () => {
    const log = simulate(["etxe", "mendi", "ur"], "2027-02-15", (w, d) => (w === "ur" && d.endsWith("1") ? "wrong" : "correct"));
    const expected = cards(log);
    const shuffled = [...log, ...log.slice(0, 10)].sort((a, b) => (a.id < b.id ? 1 : -1));
    expect(cards(shuffled)).toEqual(expected);
  });

  it("no cuenta las respuestas para el XP ni la racha", () => {
    expect(derive([answer("2027-01-04", "correct", ["etxe"])], day("2027-01-04"), instant(0))).toMatchObject({ xp: 0, streak: 0 });
  });
});
