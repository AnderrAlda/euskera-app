// Generación con Opus. El generador nunca revisa: el panel usa sesiones nuevas que no ven esta conversación.
import { CulturalNote, LessonSource, Sentence, UnitSource, Word } from "@euskera/schema";
import { stringify } from "yaml";
import { z } from "zod";
import { ask } from "./models.ts";
import type { Failure } from "./checks.ts";
import type { Shell } from "./unit.ts";

export const Spec = z.object({
  id: z.string(), cefr: z.enum(["A1", "A2", "B1", "B2"]), title: z.string(), situation: z.string(),
  lessons: z.array(z.object({ id: z.string(), title: z.string(), focus: z.string() })).min(1),
  previousLemmas: z.array(z.string()).default([]),
});
export type Spec = z.infer<typeof Spec>;

const RULES = `Reglas del curso (un validador automático las comprueba; lo que no cumpla se descarta):
- Euskera batua correcto según Euskaltzaindia, natural, de la vida real en Euskal Herria; tono cercano y adulto, sin estereotipos.
- Cada lección tiene entre 3 y 4 frases y entre 5 y 7 palabras nuevas (newWords). Cada palabra se presenta en una sola lección.
- Cada token de cada frase tiene un lema que es una palabra presentada en esa lección o en una anterior. Las palabras gramaticales también son palabras: auxiliares (lema "ukan" para dut/duzu, "izan" para da/naiz), "bat", "eta", pronombres, etc.
- Cada palabra nueva aparece en al menos una frase de su lección, y cada lección desde la segunda repasa alguna palabra de lecciones anteriores.
- Sin cifras, símbolos (€, %) ni siglas: los números y precios se escriben como se dicen ("hiru euro").
- Grafía batua, no coloquial (koadrila, no kuadrilla).
- tokens: las palabras de "eu" en orden, sin puntuación ("t" con la misma mayúscula). "stem" solo si hay sufijo: número de letras de la raíz (mendira -> 5). "tags" solo de la lista del esquema.
- "es": traducciones aceptadas al castellano; usa patrones [a|b], [a|] (opcional) y {x / y} (cualquier orden) para las variantes naturales.
- "euAccepted": variantes correctas en euskera, por ejemplo otro orden con {x / y} o el sujeto omitido con [nik|]. Como mucho 4 trozos en {}.
- "explanations": 1 o 2 errores típicos de un hispanohablante por frase (ergativo, caso, auxiliar), con una respuesta de verdad incorrecta que no sea una simple errata, y su explicación clara en castellano.
- Ids en minúsculas con letras, números, "_", "." o "-". Frases con prefijo "s_".
- La guía explica en castellano la gramática de la unidad que choca con el castellano. Notas culturales breves (máximo 400 caracteres) solo si una frase las pide.`;

export async function generateUnit(spec: Spec): Promise<UnitSource> {
  const prompt = `Escribe la unidad ${spec.id} de un curso de euskera para adultos hispanohablantes.
Nivel: ${spec.cefr}. Título: ${spec.title}. Situación: ${spec.situation}.
Lecciones (usa estos ids y títulos):
${spec.lessons.map((l, i) => `${i + 1}. ${l.id}: ${l.title}. ${l.focus}`).join("\n")}
${spec.previousLemmas.length ? `Lemas ya presentados en unidades anteriores (puedes usarlos): ${spec.previousLemmas.join(", ")}` : "Es la primera unidad: el alumno no sabe nada de euskera."}

${RULES}`;
  return ask("opus", "Eres autor de contenido de euskera batua para una app de aprendizaje. Respondes solo con el JSON pedido.", prompt, UnitSource);
}

const Fix = z.object({
  words: z.array(Word).default([]), sentences: z.array(Sentence).default([]), notes: z.array(CulturalNote).default([]),
  guide: z.string().optional(), lessons: z.array(LessonSource).optional(),
});

// Rehace solo los ítems rechazados, con sus motivos. Mantiene los ids para que el resto de la unidad siga igual.
export async function regenerate(shell: Shell, rejected: { kind: string; id: string; failures: Failure[] }[]): Promise<z.infer<typeof Fix>> {
  const prompt = `Esta unidad de un curso de euskera tiene ítems rechazados por el validador automático o por un panel de revisores.
Reescribe SOLO esos ítems, con el mismo id, corrigiendo cada motivo. Si un motivo exige cambiar las lecciones (por ejemplo, presentar antes una palabra), devuelve "lessons" completo. Si arreglar un ítem exige una palabra nueva, añádela en "words" y en el newWords de una lección.

Ítems rechazados:
${rejected.map((r) => `- ${r.kind} ${r.id}:\n${r.failures.map((f) => `    · [${f.check}] ${f.reason}`).join("\n")}`).join("\n")}

Unidad actual:
${stringify(shell, { lineWidth: 0 })}

${RULES}`;
  return ask("opus", "Eres autor de contenido de euskera batua para una app de aprendizaje. Respondes solo con el JSON pedido.", prompt, Fix);
}
