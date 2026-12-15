import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { build } from "../build";
import { readContent } from "../read";
import { loadSpeller, type Speller } from "../speller";
import type { SourceFile } from "../types";
import { parseRules, words } from "./language";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = readContent(root);
const lexico = "content/A1/u01-bar/lexico.yaml";
let spell: Speller;
beforeAll(async () => {
  spell = await loadSpeller();
});

type Data = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** El contenido real con la frase «Etxean nago.» (sentences[2]) cambiada. */
function withSentence(change: (s: Data) => void, rules: SourceFile[] = read.rules) {
  const files = structuredClone(read.files);
  const data = files.find((f) => f.file === lexico)!.data as Data;
  change(data.sentences[2]);
  return build(files, { spell, rules });
}

/** Pone un texto con sus tokens tal cual, para que solo fallen la ortografía o las reglas. */
const say = (eu: string) => (s: Data) => {
  s.eu = eu;
  s.tokens = words(eu).map((t) => ({ t, lemma: t.toLowerCase(), gloss: "-" }));
};

const messages = (r: ReturnType<typeof build>) => {
  if (r.ok) throw new Error("se esperaba un fallo y el contenido compiló");
  expect(r.phase).toBe("linguistica");
  return r.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

describe("fase lingüística", () => {
  it("el contenido real pasa", () => {
    expect(withSentence(() => {}).ok).toBe(true);
  });

  it("una falta de ortografía detiene la compilación", () => {
    expect(messages(withSentence(say("Etsean nago.")))).toEqual([expect.stringMatching(/^sentences\.2\.eu: «Etsean» no es batua/)]);
  });

  it("allow de content/rules/ acepta una palabra que el diccionario no conoce", () => {
    expect(spell("koadrilarekin")).toBe(false);
    expect(withSentence(say("Koadrilarekin nago.")).ok).toBe(true);
  });

  it("un token que no casa con la frase detiene la compilación", () => {
    const r = withSentence((s) => (s.tokens[0].t = "Etxera"));
    expect(messages(r)).toEqual(["sentences.2.tokens: los tokens «Etxera nago» no casan con la frase «Etxean nago»"]);
  });

  it("«12,50 euro» sin forma hablada detiene la compilación y con `spoken` pasa", () => {
    const precio = say("Kafeak 12,50 euro balio du.");
    expect(messages(withSentence(precio))).toEqual([expect.stringMatching(/^sentences\.2\.eu: .*\[cifras-sin-forma-hablada\]$/)]);
    const r = withSentence((s) => {
      precio(s);
      s.spoken = "Kafeak hamabi euro eta berrogeita hamar zentimo balio du.";
    });
    expect(r.ok).toBe(true);
  });

  it("cifras con sufijo y siglas en `eu` las vigilan las reglas, no la ortografía", () => {
    const r = withSentence((s) => {
      say("Kafea 10:30etan BBKn.")(s);
      s.spoken = "Kafea hamarrak eta erdietan Bilbo Bizkaia Kutxan.";
    });
    expect(r.ok).toBe(true);
  });

  it("la forma hablada también pasa la ortografía y las reglas", () => {
    const r = withSentence((s) => (s.spoken = "Etsean nago 2 aldiz."));
    expect(messages(r)).toEqual([
      expect.stringMatching(/^sentences\.2\.spoken: «Etsean» no es batua/),
      expect.stringMatching(/^sentences\.2\.spoken: .*\[cifras-sin-forma-hablada\]$/),
    ]);
  });

  it("una forma de palabra mal escrita detiene la compilación", () => {
    const files = structuredClone(read.files);
    (files.find((f) => f.file === lexico)!.data as Data).words[0].forms.ines = "etsean";
    expect(messages(build(files, { spell, rules: read.rules }))).toEqual([expect.stringMatching(/^words\.0\.forms\.ines: «etsean»/)]);
  });
});

describe("reglas del validador (content/rules/)", () => {
  const parsed = parseRules(read.rules);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  const rules = parsed.value.rules;

  it("hay reglas", () => expect(rules.length).toBeGreaterThan(0));

  // Un test por regla, generado de los datos: cada caso `triggers` detiene una frase real.
  describe.each(rules.map((r) => [r.id, r] as const))("%s", (id, rule) => {
    it.each(rule.triggers)("detiene «%s»", (text) => {
      const r = withSentence(rule.on === "audio" ? (s) => (s.spoken = text) : say(text));
      expect(messages(r).some((m) => m.endsWith(`[${id}]`))).toBe(true);
    });
  });

  const withRule = (rule: Data) => [{ file: "content/rules/x.yaml", level: "rules", data: { rules: [rule] } }];
  const base = { id: "x", why: "un motivo cualquiera", on: "eu", message: "un mensaje cualquiera" };

  it("una regla que no detiene su caso no compila", () => {
    const r = parseRules(withRule({ ...base, pattern: "zzz", triggers: ["Etxean nago."] }));
    expect(r).toMatchObject({ ok: false, issues: [{ file: "content/rules/x.yaml", path: ["rules", 0, "triggers", 0] }] });
  });

  it("una regla que detiene un caso bueno no compila", () => {
    const r = parseRules(withRule({ ...base, pattern: "nago", triggers: ["nago"], passes: ["Etxean nago."] }));
    expect(r).toMatchObject({ ok: false, issues: [{ path: ["rules", 0, "passes", 0] }] });
  });

  it("una regla sin casos o con una expresión rota no compila", () => {
    expect(parseRules(withRule({ ...base, pattern: "x", triggers: [] })).ok).toBe(false);
    expect(parseRules(withRule({ ...base, pattern: "(", triggers: ["("] })).ok).toBe(false);
  });

  it("una regla de reporte en content/rules/ detiene la compilación", () => {
    const rules = [...read.rules, ...withRule({ ...base, pattern: "\\bEtxean nago\\b", triggers: ["Etxean nago."] })];
    const r = withSentence(() => {}, rules);
    expect(messages(r)).toEqual(["sentences.2.eu: un mensaje cualquiera [x]"]);
  });
});
