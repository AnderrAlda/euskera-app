// Historias (P55): relatos del elenco con preguntas de comprensión intercaladas. Aquí solo lo puro: qué historias
// hay en cada estante y qué pasos se cuentan. Las de B1 y B2 son las «historias avanzadas».
import type { Exercise, Pack, Sentence, Story } from "@euskera/schema";

export type StoryStep = { kind: "line"; sentence: Sentence } | { kind: "ask"; exercise: Exercise };

export const isAdvanced = (s: Story) => s.cefr === "B1" || s.cefr === "B2";

/** Las historias del paquete en su orden, separadas en normales y avanzadas. */
export function shelves(pack: Pack): { stories: Story[]; advanced: Story[] } {
  return { stories: pack.stories.filter((s) => !isAdvanced(s)), advanced: pack.stories.filter(isAdvanced) };
}

/**
 * Los pasos que se cuentan. Una pregunta pasa por `swap` (escucha o habla desactivadas, ver `writtenInstead`) y se
 * salta si no se puede plantear (sin pantalla, sin reconocedor o sin el clip); las líneas no se saltan nunca.
 */
export function storySteps(
  story: Story,
  sentences: ReadonlyMap<string, Sentence>,
  canAsk: (e: Exercise) => boolean,
  swap: (e: Exercise) => Exercise | null = (e) => e,
): StoryStep[] {
  return story.beats.flatMap((b): StoryStep[] => {
    if ("line" in b) {
      const sentence = sentences.get(b.line);
      return sentence ? [{ kind: "line", sentence }] : [];
    }
    const exercise = swap(b.ask);
    return exercise && canAsk(exercise) ? [{ kind: "ask", exercise }] : [];
  });
}
