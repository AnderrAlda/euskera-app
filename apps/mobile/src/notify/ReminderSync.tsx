// Reprograma los avisos (P61, P62) al abrir la app y cuando cambia lo que decide el plan: la hora habitual, si hoy
// ya está hecho, la racha o los días en juego. No en cada evento: solo cuando el plan cambiaría.
import { useEffect, useMemo } from "react";
import { useProgress } from "../progress/ProgressProvider";
import { refreshReminders } from "./notifications";
import { practiceOf } from "./reminder";

export function ReminderSync() {
  const { events, today, streak, shields, practicedDays } = useProgress();
  const practice = useMemo(() => practiceOf({ events, today, streak, shields, practicedDays }), [events, today, streak, shields, practicedDays]);
  const key = JSON.stringify(practice);
  useEffect(() => {
    void refreshReminders(JSON.parse(key));
  }, [key]);
  return null;
}
