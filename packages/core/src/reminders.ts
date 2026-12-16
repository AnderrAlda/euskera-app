// Recordatorio inteligente (roadmap P62): la hora del aviso se ajusta a cuándo practica el usuario y, si la racha
// está a punto de perderse, el aviso de ese día lo dice (sin culpa ni chantaje). Lógica pura: la zona horaria la
// pone quien llama con `minuteOf` (el minuto local del día de un instante).
import { addDays, counted, type Instant, type LocalDay, type ProgressEvent } from "./events";

export type ClockTime = { hour: number; minute: number };

export const REMINDER_RULES = {
  /** Los días que se miran hacia atrás, hoy incluido. */
  WINDOW_DAYS: 7,
  /** Cuántos de esos días hay que haber practicado para que la hora se mueva. */
  MIN_DAYS: 4,
  /** La hora se redondea hacia abajo a este paso: el aviso llega justo antes de cuando sueles practicar. */
  STEP_MINUTES: 15,
  /** De madrugada aún es «esta noche»: lo anterior a las 04:00 se ordena tras las 23:59. */
  NIGHT_ENDS_MINUTE: 4 * 60,
} as const;

const DAY = 24 * 60;

/**
 * La hora a la que suele practicar: la mediana (la de abajo, si son pares) de la primera lección de cada día de la
 * última semana. `null` si practicó menos de MIN_DAYS días: con pocos datos no se mueve nada.
 */
export function usualPracticeTime(log: readonly ProgressEvent[], today: LocalDay, minuteOf: (at: Instant) => number): ClockTime | null {
  const from = addDays(today, 1 - REMINDER_RULES.WINDOW_DAYS);
  const first = new Map<LocalDay, Instant>();
  for (const e of counted(log))
    if (e.type === "lesson_done" && e.day >= from && e.day <= today && !(e.at >= (first.get(e.day) ?? Infinity))) first.set(e.day, e.at);
  if (first.size < REMINDER_RULES.MIN_DAYS) return null;
  const minutes = [...first.values()]
    .map((at) => {
      const m = minuteOf(at);
      return m < REMINDER_RULES.NIGHT_ENDS_MINUTE ? m + DAY : m;
    })
    .sort((a, b) => a - b);
  const median = minutes[Math.floor((minutes.length - 1) / 2)] % DAY;
  const rounded = median - (median % REMINDER_RULES.STEP_MINUTES);
  return { hour: Math.floor(rounded / 60), minute: rounded % 60 };
}

/** La hora del recordatorio: la habitual si la hay; si no, la que eligió el usuario. */
export const reminderTime = (chosen: ClockTime, log: readonly ProgressEvent[], today: LocalDay, minuteOf: (at: Instant) => number) =>
  usualPracticeTime(log, today, minuteOf) ?? chosen;

/**
 * Los días en que la racha está a punto de perderse: hoy si hay racha y aún no se cumplió la meta; mañana si ya se
 * cumplió. Con un protector la racha no se pierde, así que no hay aviso. Más allá no se avisa: la racha ya se habría
 * perdido y no insistimos.
 */
export function riskDays(state: { streak: number; shields: number; practicedDays: ReadonlySet<LocalDay> }, today: LocalDay): LocalDay[] {
  if (state.streak === 0 || state.shields > 0) return [];
  return [state.practicedDays.has(today) ? addDays(today, 1) : today];
}
