import { coursePath, levelScore } from "@euskera/core";
import { useMemo } from "react";
import { usePack } from "../course/updates";
import { useProgress } from "../progress/ProgressProvider";

/** Puntuación de nivel del usuario (P38); null mientras no hay paquete. */
export function useLevel() {
  const { lessonsDone, placement } = useProgress();
  const pack = usePack();
  return useMemo(
    () => (pack ? levelScore(coursePath(pack.units, lessonsDone, placement?.unit ?? null), placement?.cefr ?? null) : null),
    [pack, lessonsDone, placement],
  );
}
