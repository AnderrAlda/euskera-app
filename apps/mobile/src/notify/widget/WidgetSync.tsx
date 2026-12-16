// Mantiene al día el widget «Bidea» (P65) al abrir la app y cuando cambian la racha o la meta del día. En iOS se deja
// además preparado el día siguiente para que a medianoche el widget no siga diciendo lo de ayer; Android no tiene
// línea de tiempo y se actualiza la próxima vez que se abre la app.
import { derive, instant, type ProgressEvent } from "@euskera/core";
import { useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import { useProgress } from "../../progress/ProgressProvider";
import { localDay } from "../../progress/log";
import Bidea from "./Bidea";
import { widgetMascot } from "./mascot";
import { widgetProps, widgetTimeline, type DayGoal } from "./snapshot";

export function WidgetSync() {
  const { events, streak, todayXp, goal } = useProgress();
  const [mascot, setMascot] = useState<string | null>(null);
  useEffect(() => {
    void widgetMascot().then(setMascot);
  }, []);
  // Solo se recarga el widget cuando cambia lo que enseña (iOS limita las recargas), no en cada evento.
  const tomorrow = useMemo(() => (Platform.OS === "ios" ? tomorrowOf(events) : null), [events]);
  const key = JSON.stringify({ today: { streak, todayXp, goal }, tomorrow, mascot });
  useEffect(() => {
    if (Platform.OS === "web") return;
    const { today, tomorrow, mascot } = JSON.parse(key) as { today: DayGoal; tomorrow: DayGoal | null; mascot: string | null };
    if (tomorrow) Bidea.updateTimeline(widgetTimeline(new Date(), today, tomorrow, mascot));
    else Bidea.updateSnapshot(widgetProps(today, mascot));
  }, [key]);
  return null;
}

/** Cómo estará el progreso al empezar mañana si hoy ya no pasa nada más. */
function tomorrowOf(events: readonly ProgressEvent[]): DayGoal {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const { streak, todayXp, goal } = derive(events, localDay(midnight), instant(midnight.getTime()));
  return { streak, todayXp, goal };
}
