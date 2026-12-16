// Mantiene al día el widget «Bidea» (P65) al abrir la app y cuando cambian la racha o la meta del día. En iOS se deja
// además preparado el día siguiente para que a medianoche el widget no siga diciendo lo de ayer; Android no tiene
// línea de tiempo y se actualiza la próxima vez que la app cambia de día o de progreso.
import { useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import { useProgress } from "../../progress/ProgressProvider";
import Bidea from "./Bidea";
import { widgetMascot } from "./mascot";
import { dayAfter, widgetProps, widgetTimeline, type DayGoal } from "./snapshot";

export function WidgetSync() {
  const { events, today, streak, todayXp, goal } = useProgress();
  // `undefined` mientras se copia a Pottok: así la primera recarga ya lo lleva (iOS limita las recargas).
  const [mascot, setMascot] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    void widgetMascot().then(setMascot);
  }, []);
  // Solo se recarga el widget cuando cambia lo que enseña, no en cada evento.
  const tomorrow = useMemo(() => (Platform.OS === "ios" ? dayAfter(events, new Date()) : null), [events, today]);
  const key = mascot === undefined ? null : JSON.stringify({ today: { streak, todayXp, goal }, tomorrow, mascot });
  useEffect(() => {
    if (key === null || Platform.OS === "web") return;
    const { today, tomorrow, mascot } = JSON.parse(key) as { today: DayGoal; tomorrow: DayGoal | null; mascot: string | null };
    if (tomorrow) Bidea.updateTimeline(widgetTimeline(new Date(), today, tomorrow, mascot));
    else Bidea.updateSnapshot(widgetProps(today, mascot));
  }, [key]);
  return null;
}
