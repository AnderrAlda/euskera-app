// Jueces del filtro (ADR 0004, punto 2): CER plegada de cada transcripción contra el texto hablado.
// Se pliega lo que no suena distinto (espacios, b/v, h y la tabla de grafías equivalentes); ts/tz, tx y s/z no.

/** Una fila de `evidencia/voz/grafias_equivalentes.tsv`: patrón de palabra, su forma batua y el motivo fonético. */
export type Equivalence = { raw: string; pattern: RegExp; batua: string; why: string };

export function parseEquivalences(tsv: string): Equivalence[] {
  return tsv.split("\n").map((l) => l.trimEnd()).filter((l) => l && !l.startsWith("#")).map((line, i) => {
    const [pattern, batua, why] = line.split("\t");
    if (!pattern || !batua || !why) throw new Error(`grafias_equivalentes.tsv, fila ${i + 1}: se esperan patrón, batua y motivo`);
    return { raw: pattern, pattern: new RegExp(`^(?:${pattern})$`, "u"), batua, why };
  });
}

const words = (text: string) => text.normalize("NFC").toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);

export function fold(text: string, table: Equivalence[] = []): string {
  return words(text)
    .map((w) => table.reduce((acc, e) => acc.replace(e.pattern, e.batua), w))
    .join("")
    .replace(/v/g, "b")
    .replace(/h/g, "");
}

function distance(a: string[], b: string[]): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/** Tasa de error por carácter con el texto plegado: 0 es idéntico. */
export function foldedCer(reference: string, hypothesis: string, table: Equivalence[] = []): number {
  const ref = [...fold(reference, table)], hyp = [...fold(hypothesis, table)];
  if (!ref.length) return hyp.length ? 1 : 0;
  return distance(ref, hyp) / ref.length;
}

export const JUDGES_MAX_CER = 0.05;

/** El clip pasa si los dos jueces dan 0,05 o menos y al menos uno da 0. */
export const judgesPass = (cers: number[]) => cers.every((c) => c <= JUDGES_MAX_CER) && cers.some((c) => c === 0);

/** Una entrada de la tabla nunca puede cambiar una palabra que ya está en batua (las del contenido). */
export function equivalenceProblems(table: Equivalence[], batuaWords: Iterable<string>): string[] {
  const problems: string[] = [];
  for (const w of new Set([...batuaWords].flatMap(words))) {
    for (const e of table) {
      const out = w.replace(e.pattern, e.batua);
      if (out !== w) problems.push(`la grafía ${e.raw} cambia la palabra batua «${w}» en «${out}»`);
    }
  }
  return problems;
}
