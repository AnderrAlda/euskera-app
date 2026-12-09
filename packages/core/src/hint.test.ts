import { Token } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { tokenHint, tokenSegments } from "./hint";

const tok = (t: object) => Token.parse(t);
const mendira = tok({ t: "mendira", lemma: "mendi", gloss: "al monte", stem: 5, tags: ["allative"] });

describe("tokenHint", () => {
  it("compone lema + sufijo a partir de la raíz", () => {
    expect(tokenHint(mendira)).toEqual({
      text: "mendira = mendi + -ra (al monte)",
      word: "mendira", lemma: "mendi", suffix: "ra", gloss: "al monte", tags: ["allative"],
    });
  });
  it("usa la forma en minúscula si la palabra abre la frase", () => {
    expect(tokenHint(tok({ t: "Nik", lemma: "ni", gloss: "yo", stem: 2, tags: ["ergative"] })).text).toBe("nik = ni + -k (yo)");
  });
  it("sin sufijo y con la forma igual al lema solo da la glosa", () => {
    expect(tokenHint(tok({ t: "Kafe", lemma: "kafe", gloss: "café" })).text).toBe("kafe (café)");
    expect(tokenHint(tok({ t: "kafe", lemma: "kafe", gloss: "café", stem: 4 })).suffix).toBeUndefined();
  });
  it("sin raíz pero con otra forma remite al lema", () => {
    expect(tokenHint(tok({ t: "noa", lemma: "joan", gloss: "voy" })).text).toBe("noa = joan (voy)");
  });
  it("ignora una raíz fuera de la palabra o vacía", () => {
    for (const stem of [0, -2, 7, 99]) {
      const h = tokenHint(tok({ t: "mendira", lemma: "mendi", gloss: "al monte", stem }));
      expect(h.suffix).toBeUndefined();
      expect(h.text).toBe("mendira = mendi (al monte)");
    }
  });
  it("respeta las mayúsculas de los nombres propios en el lema", () => {
    expect(tokenHint(tok({ t: "Ane", lemma: "Ane", gloss: "Ane" })).text).toBe("Ane (Ane)");
  });
});

describe("tokenSegments", () => {
  const tokens = ["Gaur", "mendira", "noa"].map((t) => tok({ t, lemma: t, gloss: t }));
  it("reparte la frase en palabras con su token y el texto de en medio", () => {
    expect(tokenSegments("Gaur mendira noa.", tokens)).toEqual([
      { text: "Gaur", token: 0 }, { text: " " }, { text: "mendira", token: 1 }, { text: " " }, { text: "noa", token: 2 }, { text: "." },
    ]);
  });
  it("la puntuación inicial y los tokens que no aparecen quedan como texto", () => {
    const ts = [tok({ t: "Kaixo", lemma: "kaixo", gloss: "hola" }), tok({ t: "zer", lemma: "zer", gloss: "qué" })];
    expect(tokenSegments("¡Kaixo! Zer moduz?", ts)).toEqual([{ text: "¡" }, { text: "Kaixo", token: 0 }, { text: "! Zer moduz?" }]);
  });
  it("no parte una palabra que contiene a otra", () => {
    const ts = [tok({ t: "bat", lemma: "bat", gloss: "un" })];
    expect(tokenSegments("batzuk bat", ts)).toEqual([{ text: "batzuk " }, { text: "bat", token: 0 }]);
  });
});
