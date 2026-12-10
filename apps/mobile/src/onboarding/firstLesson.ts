// Al terminar el onboarding (P23), el usuario entra directo en la lección que le toca, sin cuenta ni datos: su progreso
// queda en el registro local de eventos y se subirá cuando cree la cuenta (sync, P47). Sin lección abierta, va al camino.
import { openLesson } from "@euskera/core";
import { router } from "expo-router";
import { usePack } from "../course/updates";
import { useProgress } from "../progress/ProgressProvider";

/** `placedAt`: la unidad donde acaba de colocar la prueba de nivel, que aún no ha llegado al progreso derivado. */
export function useStartFirstLesson() {
  const pack = usePack();
  const { lessonsDone } = useProgress();
  return (placedAt: string | null = null) => {
    const next = pack && openLesson(pack.units, lessonsDone, placedAt);
    // `replace`: desde la lección no se vuelve al onboarding; al acabarla, sin historial, la lección va al camino.
    router.replace(next ? `/leccion/${next.unit}/${next.lesson}` : "/");
  };
}
