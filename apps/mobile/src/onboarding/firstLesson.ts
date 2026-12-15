// Al terminar el onboarding (P23), el usuario entra directo en la lección que le toca, sin cuenta ni datos: su progreso
// queda en el registro local de eventos y se subirá cuando cree la cuenta (sync, P47). Si no hay lección abierta o aún
// no se puede jugar, va al camino: tras `replace` no hay historial y la pantalla de lección no jugable no tiene salida.
import { openLesson } from "@euskera/core";
import { router } from "expo-router";
import { usePack } from "../course/updates";
import { sentenceAudio } from "../audio/player";
import { playableWith } from "../exercises";
import { useProgress } from "../progress/ProgressProvider";

/** `placedAt`: la unidad donde acaba de colocar la prueba de nivel, que aún no ha llegado al progreso derivado. */
export function useStartFirstLesson() {
  const pack = usePack();
  const { lessonsDone } = useProgress();
  return (placedAt: string | null = null) => {
    const next = pack && openLesson(pack.units, lessonsDone, placedAt);
    const lesson = next && pack.units.find((u) => u.id === next.unit)?.lessons.find((l) => l.id === next.lesson);
    // `replace`: desde la lección no se vuelve al onboarding; al acabarla, sin historial, la lección va al camino.
    router.replace(next && pack && lesson?.exercises.some(playableWith(sentenceAudio(pack))) ? `/leccion/${next.unit}/${next.lesson}` : "/");
  };
}
