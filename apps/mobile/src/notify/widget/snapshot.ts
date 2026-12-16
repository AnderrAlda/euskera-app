// Lo que enseña el widget de la pantalla de inicio (P65): la racha, la meta del día y Pottok. Lógica pura.
// El widget no puede importar nada de la app (expo-widgets lo compila aparte), así que le llegan los textos hechos.
// Los textos animan, no culpan, como la meta del día del camino (rewards/DailyGoal.tsx).
import { derive, instant, type LocalDay, type ProgressEvent } from "@euskera/core";
import { cuenta, nombres } from "../../ui/nombres";

/** Lo que el widget necesita del progreso de un día. */
export type DayGoal = { streak: number; todayXp: number; goal: number };

export type WidgetProps = {
  /** El número de días, grande. */
  streak: string;
  streakLabel: string;
  goal: string;
  /** De 0 a 1, para la barra. */
  progress: number;
  status: string;
  done: boolean;
  /** URI del dibujo de Pottok en la carpeta compartida con el widget, o null si no se pudo copiar. */
  mascot: string | null;
  /** Todo junto, para VoiceOver y TalkBack. */
  label: string;
};

const dias = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;

export function widgetProps({ streak, todayXp, goal }: DayGoal, mascot: string | null): WidgetProps {
  const done = todayXp >= goal;
  const status = done ? "Meta cumplida" : todayXp === 0 && streak === 0 ? "Una lección y empieza" : `Faltan ${cuenta.xp(goal - todayXp)}`;
  return {
    streak: String(streak),
    streakLabel: `${nombres.racha} · ${dias(streak)}`,
    goal: `${todayXp} / ${cuenta.xp(goal)}`,
    progress: goal > 0 ? Math.min(1, todayXp / goal) : 1,
    status,
    done,
    mascot,
    label: `${nombres.racha}: ${dias(streak)}. Meta del día: ${todayXp} de ${cuenta.xp(goal)}. ${status}.`,
  };
}

const nextMidnight = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
const pad = (n: number) => String(n).padStart(2, "0");

/** Cómo estará el progreso al empezar mañana si hoy ya no pasa nada más (lo mismo que diría `derive` entonces). */
export function dayAfter(events: readonly ProgressEvent[], today: LocalDay): DayGoal {
  const [y, mo, d] = today.split("-").map(Number);
  const m = new Date(y, mo - 1, d + 1);
  const day = `${m.getFullYear()}-${pad(m.getMonth() + 1)}-${pad(m.getDate())}` as LocalDay;
  const { streak, todayXp, goal } = derive(events, day, instant(m.getTime()));
  return { streak, todayXp, goal };
}

/** En iOS el widget cambia solo a medianoche: hoy hasta entonces y, desde entonces, el día siguiente (`dayAfter`). */
export function widgetTimeline(now: Date, today: DayGoal, tomorrow: DayGoal, mascot: string | null) {
  return [
    { date: now, props: widgetProps(today, mascot) },
    { date: nextMidnight(now), props: widgetProps(tomorrow, mascot) },
  ];
}
