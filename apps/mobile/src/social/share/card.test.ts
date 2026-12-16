import type { YearSummary } from "@euskera/core";
import { describe, expect, it } from "vitest";
import { lastBaseline, shareCard, SIZE, wrap } from "./card";

const summary: YearSummary = { year: 2026, xp: 1240, lessons: 48, days: 63, words: 212, bestStreak: 21 };
const cast = ["Ane", "Mikel", "Itziar", "Jon", "Maddi", "Koldo", "Nerea"];

describe("shareCard (P53)", () => {
  it("un hito: su celebración en euskera con la traducción", () => {
    const card = shareCard({ kind: "milestone", days: 30 });
    expect(card.title).toEqual({ eu: "Hilabete bat!", es: "Un mes de euskera, día a día." });
    expect(card.lines).toEqual([{ eu: "30 egun jarraian euskaraz", es: "30 días seguidos en euskera" }]);
    expect(card.svg).toContain(">Hilabete bat!</text>");
    expect(card.svg).toContain(">Un mes de euskera, día a</text>");
    expect(card.fileName).toBe("urrats-bidea-30.png");
    expect(card.alt).toBe("Hilabete bat!. 30 egun jarraian euskaraz. (Un mes de euskera, día a día. 30 días seguidos en euskera.)");
  });

  it("un día que no es hito se comparte como racha", () => {
    expect(shareCard({ kind: "milestone", days: 12 }).title).toEqual({ eu: "Bidea: 12 egun", es: "Mi Bidea: 12 días" });
    expect(shareCard({ kind: "streak", days: 1 }).lines[0]).toEqual({ eu: "1 egun jarraian euskaraz", es: "1 día seguido en euskera" });
  });

  it("el resumen del año usa el mismo generador y nombra al elenco (como mucho seis)", () => {
    const card = shareCard({ kind: "year", summary, cast });
    expect(card.title).toEqual({ eu: "Nire 2026. urtea euskaraz", es: "Mi año 2026 en euskera" });
    expect(card.lines.map((l) => l.eu)).toEqual([
      "1240 urrats",
      "63 egunetan ikasi dut",
      "48 ikasgai eginda",
      "212 hitz ikasita",
      "Bidea luzeena: 21 egun",
      "Ane, Mikel, Itziar, Jon, Maddi eta Koldo nirekin egon dira.",
    ]);
    expect(card.lines[5].es).toBe("Ane, Mikel, Itziar, Jon, Maddi y Koldo han estado conmigo.");
    expect(card.svg).not.toContain("Nerea");
    expect(card.fileName).toBe("urrats-2026.png");
  });

  it("un solo día se dice en singular", () => {
    expect(shareCard({ kind: "year", summary: { ...summary, days: 1 }, cast }).lines[1]).toEqual({ eu: "Egun batean ikasi dut", es: "He estudiado 1 día" });
  });

  it("es determinista y el texto cabe en la imagen, sobre la barra de abajo", () => {
    const long = ["Arantzazu", "Maialen", "Bittor", "Garazi", "Eneko", "Josune"];
    for (const s of [{ kind: "year", summary, cast }, { kind: "year", summary, cast: long }, { kind: "milestone", days: 365 }, { kind: "streak", days: 9999 }] as const) {
      expect(shareCard(s).svg).toBe(shareCard(s).svg);
      expect(lastBaseline(shareCard(s).svg)).toBeLessThan(SIZE - 96 - 40 - 20);
    }
  });

  it("escapa el texto para el SVG", () => {
    expect(shareCard({ kind: "year", summary, cast: ["A&B <x>", "Jon"] }).svg).toContain("A&amp;B &lt;x&gt; eta Jon");
  });

  it("wrap parte por palabras sin pasar del ancho", () => {
    expect(wrap("Un mes de euskera, día a día.", 12)).toEqual(["Un mes de", "euskera, día", "a día."]);
  });
});
