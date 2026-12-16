import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Pack } from "@euskera/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { build } from "./build";
import { parseSource, readContent } from "./read";
import type { Language } from "./rules/language";
import { loadSpeller } from "./speller";
import type { SourceFile } from "./types";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = readContent(root);
const real = read.files;
let language: Language;
beforeAll(async () => {
  language = { spell: await loadSpeller(), rules: read.rules };
});

type Data = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Copia profunda del contenido real con una mutación sobre los datos de un archivo. */
function mutate(fileName: string, change: (data: Data) => void): SourceFile[] {
  const files = structuredClone(real);
  const target = files.find((f) => f.file.endsWith(fileName));
  if (!target) throw new Error(`no hay ${fileName} en el contenido de muestra`);
  change(target.data as Data);
  return files;
}

function failure(files: SourceFile[]) {
  const r = build(files, language);
  if (r.ok) throw new Error("se esperaba un fallo y el contenido compiló");
  return r;
}

const lexico = "content/A1/u01-bar/lexico.yaml";
const unidad = "content/A1/u01-bar/unidad.yaml";
const elenco = "content/characters/elenco.yaml";

describe("contenido real", () => {
  it("compila a un paquete A1 que pasa el esquema", () => {
    const r = build(real, language);
    if (!r.ok) throw new Error(JSON.stringify(r.issues));
    expect(r.packs.map((p) => p.level)).toEqual(["A1"]);
    expect(Pack.safeParse(r.packs[0].pack).success).toBe(true);
    expect(r.packs[0].pack.units.map((u) => u.id)).toEqual(["u_a1_01", "u_a1_02", "u_a1_03", "u_a1_04", "u_a1_05"]);
  });

  it("el elenco de content/characters entra en el paquete de cada nivel", () => {
    expect(real.filter((f) => f.level === "characters").map((f) => f.file)).toEqual([elenco]);
    const files = [...real, { file: "content/A2/u01/x.yaml", level: "A2", data: { words: [] } }];
    const r = build(files, language);
    if (!r.ok) throw new Error(JSON.stringify(r.issues));
    const cast = (level: string) => r.packs.find((p) => p.level === level)!.pack.characters;
    expect(cast("A1").map((c) => c.id)).toEqual(expect.arrayContaining(["ane", "mikel"]));
    expect(cast("A1").length).toBeGreaterThanOrEqual(6);
    expect(cast("A2")).toEqual(cast("A1"));
    for (const c of cast("A1")) expect(c).toMatchObject({ age: expect.any(Number), job: expect.any(String), home: expect.any(String), speech: expect.any(String) });
  });

  it("el paquete lleva las ilustraciones que usan sus palabras y los fondos de sus escenas", () => {
    const r = build(real, language);
    if (!r.ok) throw new Error(JSON.stringify(r.issues));
    const { words, scenes, images = {} } = r.packs[0].pack;
    const byWords = words.flatMap((w) => w.image ?? []);
    expect(byWords.length).toBeGreaterThanOrEqual(4);
    const used = [...byWords, ...scenes.map((s) => s.background)];
    expect(Object.keys(images).sort()).toEqual([...new Set(used)].sort());
    for (const svg of Object.values(images)) expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 120 120"/);
  });

  it("la versión es estable y cambia con el contenido", () => {
    const version = (files: SourceFile[]) => {
      const r = build(files, language);
      if (!r.ok) throw new Error(JSON.stringify(r.issues));
      return r.packs[0].version;
    };
    expect(version(real)).toBe(version(structuredClone(real)));
    expect(version(mutate("lexico.yaml", (d) => (d.words[0].gloss = "hogar")))).not.toBe(version(real));
  });
});

describe("fase esquema", () => {
  it("un YAML mal formado señala su archivo", () => {
    const parsed = parseSource("content/A1/x/roto.yaml", "A1", "words: [\n  - {");
    expect(parsed).toMatchObject({ file: "content/A1/x/roto.yaml", path: [] });
    expect("message" in parsed && parsed.message).toContain("YAML mal formado");
  });

  it("una clave desconocida señala archivo y clave", () => {
    const r = failure(mutate("lexico.yaml", (d) => (d.palabras = [])));
    expect(r.phase).toBe("esquema");
    expect(r.issues).toEqual([expect.objectContaining({ file: lexico, path: [] })]);
  });

  it("un campo inválido señala su ruta", () => {
    const r = failure(mutate("lexico.yaml", (d) => (d.words[1].pos = "cosa")));
    expect(r.phase).toBe("esquema");
    expect(r.issues[0]).toMatchObject({ file: lexico, path: ["words", 1, "pos"] });
  });

  it("un personaje menor de edad falla", () => {
    const r = failure(mutate("elenco.yaml", (d) => (d.characters[0].age = 16)));
    expect(r.phase).toBe("esquema");
    expect(r.issues[0]).toMatchObject({ file: elenco, path: ["characters", 0, "age"] });
  });

  it("un personaje repetido dentro del elenco falla una sola vez, haya o no niveles", () => {
    const files = mutate("elenco.yaml", (d) => d.characters.push({ ...d.characters[0] }));
    for (const fs of [files, files.filter((f) => f.level === "characters")]) {
      const r = failure(fs);
      expect(r.phase).toBe("esquema");
      expect(r.issues).toEqual([expect.objectContaining({ file: elenco, path: ["characters", 8, "id"] })]);
    }
  });

  it("un personaje sin oficio falla", () => {
    const r = failure(mutate("elenco.yaml", (d) => (d.characters[1].job = "")));
    expect(r.issues[0]).toMatchObject({ file: elenco, path: ["characters", 1, "job"] });
  });

  it("el elenco solo lleva personajes", () => {
    const r = failure(mutate("elenco.yaml", (d) => (d.words = [])));
    expect(r.phase).toBe("esquema");
    expect(r.issues).toEqual([expect.objectContaining({ file: elenco, path: [] })]);
  });

  it("una ilustración con un script falla antes de llegar al paquete", () => {
    const files = structuredClone(real);
    const svg = files.find((f) => f.file.endsWith("images/img_ogi.svg"))!;
    svg.data = String(svg.data).replace("</svg>", '<script>alert(1)</script></svg>');
    const r = failure(files);
    expect(r.phase).toBe("esquema");
    expect(r.issues).toContainEqual({ file: svg.file, path: [], message: "el elemento <script> no está permitido" });
    expect(r.issues.every((i) => i.file === svg.file)).toBe(true);
  });

  it("un fragmento YAML no puede traer imágenes: salen de content/images", () => {
    const r = failure(mutate("lexico.yaml", (d) => (d.images = { img_x: "<svg/>" })));
    expect(r.phase).toBe("esquema");
  });

  it("una carpeta que no es un nivel MCER falla", () => {
    const files = real.map((f) => ({ ...f, level: "C1" }));
    const r = failure(files);
    expect(r.phase).toBe("esquema");
    expect(r.issues[0]).toMatchObject({ file: real[0].file, path: [] });
    expect(r.issues[0].message).toContain("C1");
  });
});

describe("fase integridad", () => {
  it("una frase inexistente en un ejercicio señala el ejercicio", () => {
    const r = failure(mutate("unidad.yaml", (d) => (d.units[0].lessons[0].exercises[0].sentence = "s_no_existe")));
    expect(r.phase).toBe("integridad");
    expect(r.issues).toEqual([
      expect.objectContaining({ file: unidad, path: ["units", 0, "lessons", 0, "exercises", 0, "sentence"] }),
    ]);
  });

  it("una frase inexistente en un simulacro de examen señala su parte", () => {
    const r = failure(mutate("azterketak/a1.yaml", (d) => (d.exams[0].sections[1].exercises[0].sentence = "s_no_existe")));
    expect(r.phase).toBe("integridad");
    expect(r.issues).toEqual([
      expect.objectContaining({ path: ["exams", 0, "sections", 1, "exercises", 0, "sentence"] }),
    ]);
  });

  it("un simulacro de otro nivel que su carpeta falla", () => {
    const r = failure(mutate("azterketak/a1.yaml", (d) => (d.exams[0].target = "B1")));
    expect(r.issues).toEqual([expect.objectContaining({ path: ["exams", 0, "target"] })]);
  });

  it("un simulacro con una parte repetida o fuera de orden señala esa parte", () => {
    const r = failure(mutate("azterketak/a1.yaml", (d) => (d.exams[0].sections[2].part = "reading")));
    expect(r.issues).toEqual([expect.objectContaining({ path: ["exams", 0, "sections", 2, "part"] })]);
  });

  it("un hueco fuera de la frase falla", () => {
    const r = failure(mutate("unidad.yaml", (d) => (d.units[0].lessons[0].exercises[5].blank = 9)));
    expect(r.issues[0]).toMatchObject({ file: unidad, path: ["units", 0, "lessons", 0, "exercises", 5, "blank"] });
  });

  it("una palabra repetida en emparejar señala la repetición", () => {
    const r = failure(mutate("unidad.yaml", (d) => (d.units[0].lessons[0].exercises[4].words = ["etxe", "mendi", "etxe"])));
    expect(r.issues[0]).toMatchObject({ file: unidad, path: ["units", 0, "lessons", 0, "exercises", 4, "words", 2] });
    expect(r.issues[0].message).toContain("etxe");
  });

  it("elegir la imagen sin la palabra entre las opciones falla", () => {
    const r = failure(mutate("unidad.yaml", (d) => (d.units[0].lessons[0].exercises[3].options = ["ogi", "etxe"])));
    expect(r.issues[0]).toMatchObject({ file: unidad, path: ["units", 0, "lessons", 0, "exercises", 3, "options"] });
    expect(r.issues[0].message).toContain("kafe");
  });

  it("una opción repetida en elegir la imagen señala la repetición", () => {
    const r = failure(mutate("unidad.yaml", (d) => (d.units[0].lessons[0].exercises[3].options = ["kafe", "ogi", "kafe"])));
    expect(r.issues[0]).toMatchObject({ file: unidad, path: ["units", 0, "lessons", 0, "exercises", 3, "options", 2] });
  });

  it("un next de conversación que no existe señala la respuesta", () => {
    const files = mutate("lexico.yaml", (d) => {
      d.sentences.push(structuredClone(d.sentences[4]), structuredClone(d.sentences[5]));
      d.sentences[8].id = "s_a";
      d.sentences[9].id = "s_b";
    });
    files.push({
      file: "content/A1/u01-bar/charla.yaml", level: "A1",
      data: { conversations: [{ id: "c1", cefr: "A1", title: "Charla", character: "mikel", start: "n1", nodes: [{ id: "n1", says: "s_a", replies: [{ sentence: "s_b", next: "n9" }] }] }] },
    });
    const r = failure(files);
    expect(r.phase).toBe("integridad");
    expect(r.issues).toEqual([
      { file: "content/A1/u01-bar/charla.yaml", path: ["conversations", 0, "nodes", 0, "replies", 0, "next"], message: expect.stringContaining("n9") },
    ]);
  });

  it("una frase con un speaker inexistente señala la frase", () => {
    const r = failure(mutate("lexico.yaml", (d) => (d.sentences[0].speaker = "nadie")));
    expect(r.phase).toBe("integridad");
    expect(r.issues).toEqual([
      { file: lexico, path: ["sentences", 0, "speaker"], message: expect.stringContaining("nadie") },
    ]);
  });

  it("un personaje del elenco repetido en un nivel señala la repetición", () => {
    const files = mutate("lexico.yaml", (d) => (d.characters = [{ id: "ane", name: "Ane", age: 30, job: "x", home: "x", bio: "x", speech: "x", voice: "x" }]));
    const r = failure(files);
    expect(r.phase).toBe("integridad");
    expect(r.issues[0]).toMatchObject({ file: lexico, path: ["characters", 0, "id"] });
  });

  it("una palabra con una imagen que falta señala la palabra", () => {
    const r = failure(real.filter((f) => !f.file.endsWith("images/img_kafe.svg")));
    expect(r.phase).toBe("integridad");
    expect(r.issues).toEqual([
      { file: lexico, path: ["words", 2, "image"], message: expect.stringContaining("content/images/img_kafe.svg") },
    ]);
  });

  it("elegir la imagen con una opción sin ilustración señala la opción", () => {
    const r = failure(mutate("unidad.yaml", (d) => (d.units[0].lessons[0].exercises[3].options = ["kafe", "gaur"])));
    expect(r.phase).toBe("integridad");
    expect(r.issues).toEqual([
      { file: unidad, path: ["units", 0, "lessons", 0, "exercises", 3, "options", 1], message: expect.stringContaining("«gaur» no tiene ilustración") },
    ]);
  });

  it("decir la palabra de la imagen con una palabra sin ilustración señala la palabra", () => {
    const r = failure(mutate("unidad.yaml", (d) => {
      const at = d.units[0].lessons.flatMap((l: Data, li: number) => l.exercises.map((e: Data, ei: number) => [li, ei, e])).find(([, , e]: Data[]) => e.kind === "say_image");
      d.units[0].lessons[at[0]].exercises[at[1]].word = "gaur";
    }));
    expect(r.phase).toBe("integridad");
    expect(r.issues[0].message).toContain("«gaur» no tiene ilustración");
  });

  it("una palabra repetida señala la segunda aparición", () => {
    const r = failure(mutate("lexico.yaml", (d) => d.words.push({ ...d.words[0] })));
    expect(r.phase).toBe("integridad");
    expect(r.issues[0]).toMatchObject({ file: lexico, path: ["words", 6, "id"] });
  });

  it("una unidad con nivel distinto de su carpeta falla", () => {
    const r = failure(mutate("unidad.yaml", (d) => (d.units[0].cefr = "A2")));
    expect(r.phase).toBe("integridad");
    expect(r.issues[0]).toMatchObject({ file: unidad, path: ["units", 0, "cefr"] });
  });
});

describe("fase corrector", () => {
  it("una explicación cuyo error en realidad se acepta falla", () => {
    const r = failure(mutate("lexico.yaml", (d) => (d.sentences[0].explanations[0].wrong = "gaur mendira noa")));
    expect(r.phase).toBe("corrector");
    expect(r.issues[0]).toMatchObject({ file: lexico, path: ["sentences", 0, "explanations", 0, "wrong"] });
  });

  it("dos explicaciones con el mismo error dejan una sin poder dispararse", () => {
    const r = failure(mutate("lexico.yaml", (d) => d.sentences[2].explanations.push({ ...d.sentences[2].explanations[0], why: "Otra explicación distinta de la primera." })));
    expect(r.phase).toBe("corrector");
    expect(r.issues[0]).toMatchObject({ file: lexico, path: ["sentences", 2, "explanations", 2, "wrong"] });
    expect(r.issues[0].message).toContain("etxera nago");
  });
});

describe("fase pedagogia", () => {
  const l1 = (d: Data) => d.units[0].lessons[0];
  const l1Path = ["units", 0, "lessons", 0];

  it("más de 7 palabras nuevas señala la lección por su id", () => {
    const files = mutate("lexico.yaml", (d) => d.words.push({ id: "bat", lemma: "bat", gloss: "uno", pos: "num" }, { id: "hotz", lemma: "hotz", gloss: "frío", pos: "adj" }));
    const target = files.find((f) => f.file.endsWith("unidad.yaml"))!;
    (target.data as Data).units[0].lessons[0].newWords.push("etxe", "mendi", "koadrila", "bat", "hotz");
    const r = failure(files);
    expect(r.phase).toBe("pedagogia");
    expect(r.issues).toEqual([{ file: unidad, path: [...l1Path, "newWords"], message: expect.stringContaining("«l1»") }]);
  });

  it("una lección demasiado corta falla", () => {
    const r = failure(mutate("unidad.yaml", (d) => (l1(d).exercises = l1(d).exercises.slice(0, 2))));
    expect(r.phase).toBe("pedagogia");
    expect(r.issues).toEqual([expect.objectContaining({ file: unidad, path: [...l1Path, "exercises"] })]);
  });

  it("una lección demasiado larga falla", () => {
    const r = failure(mutate("unidad.yaml", (d) => (l1(d).exercises = [...l1(d).exercises, ...structuredClone(l1(d).exercises)])));
    expect(r.phase).toBe("pedagogia");
    expect(r.issues).toEqual([expect.objectContaining({ file: unidad, path: [...l1Path, "exercises"] })]);
  });

  describe("repaso", () => {
    /** Una lección l2 tras l1 con 8 read_answer (3:03), que no usan ninguna palabra; `extra` sustituye el primero. */
    const withL2 = (extra?: object) =>
      mutate("unidad.yaml", (d) => {
        const readAnswer = l1(d).exercises[11];
        const exercises = Array.from({ length: 8 }, () => structuredClone(readAnswer));
        if (extra) exercises[0] = extra;
        d.units[0].lessons.splice(1, 0, { id: "l2", kind: "lesson", newWords: ["etxe"], exercises });
      });

    it("una lección que no repasa palabras anteriores falla", () => {
      const r = failure(withL2());
      expect(r.phase).toBe("pedagogia");
      expect(r.issues).toEqual([{ file: unidad, path: ["units", 0, "lessons", 1], message: expect.stringContaining("«l2»") }]);
    });

    it("un solo ejercicio con una palabra anterior basta", () => {
      const r = build(withL2({ kind: "choose_image", word: "kafe", options: ["kafe", "etxe"] }), language);
      expect(r.ok).toBe(true);
    });
  });
});
