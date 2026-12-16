// Recordatorio diario (roadmap P61). Lógica pura: la hora elegida, los textos y el plan de avisos. El enlace con
// expo-notifications está en notifications.ts. La hora es una preferencia del dispositivo, no progreso: no va al
// registro de eventos del ADR 0005.
//
// No se usa un disparador diario repetido porque repetiría siempre el mismo texto: se programan avisos de fecha
// fija para los próximos DAYS_AHEAD días, cada uno con su texto, y se reprograman cada vez que se abre la app.
// Si alguien deja la app más de DAYS_AHEAD días, los avisos se acaban solos: no insistimos a quien lo ha dejado.
//
// P62: la hora se mueve a la que suele practicar (`usualPracticeTime` del core), hoy no se avisa si ya cumplió la
// meta y, el día en que la racha está en juego, el aviso de ese día es uno tranquilo sobre la racha.
import { riskDays, usualPracticeTime, type Instant, type LocalDay, type ProgressEvent } from "@euskera/core";
import { deviceStorage as device, type KeyValue } from "../device";
import { nombres } from "../ui/nombres";

export type Reminder = { hour: number; minute: number };

export const REMINDER_TIMES = [
  { id: "cafe", title: "Con el café", detail: "08:00 · Antes de que empiece el día.", time: { hour: 8, minute: 0 } },
  { id: "transporte", title: "En el transporte", detail: "18:30 · De vuelta a casa.", time: { hour: 18, minute: 30 } },
  { id: "cena", title: "Después de cenar", detail: "21:30 · Con el día ya hecho.", time: { hour: 21, minute: 30 } },
] as const satisfies readonly { id: string; title: string; detail: string; time: Reminder }[];

// Humor adulto, sin culpa ni chantaje (docs/PRODUCT.md, sección 10). Los títulos, en euskera sencillo.
export const MESSAGES = [
  { title: "Kaixo!", body: "Tu lección de hoy está lista. Sin prisa y sin drama." },
  { title: "Prest?", body: "Cinco minutos y tres palabras nuevas. Trato hecho." },
  { title: "Zer moduz?", body: "El euskera no muerde. Bueno, el ergativo un poco." },
  { title: "Bost minutu", body: "Lo que tardas en elegir serie, pero sales sabiendo algo." },
  { title: "Euskara zain dago", body: "El euskera te espera. Tiene paciencia: lleva milenios esperando." },
  { title: "Ikasgai txiki bat?", body: "Una lección corta y sigues con lo tuyo." },
  { title: "Aupa!", body: "¿Un rato de euskera? Si hoy no puede ser, mañana también existe." },
] as const;

// La racha en juego, sin culpa: se dice lo que hay y se deja salir.
export const RISK_MESSAGES = [
  { title: "Gaur ere?", body: (n: number) => `Tu ${nombres.racha} va por ${dias(n)}. Una lección corta y sigue; si hoy no puede ser, no pasa nada.` },
  { title: "Bidea zain", body: (n: number) => `Tu ${nombres.racha}: ${dias(n)}. Cinco minutos de euskera y mañana suma uno más.` },
] as const;

/** El aviso de la racha en juego no sale antes de esta hora: aún da tiempo a una lección. */
export const RISK_AT: Reminder = { hour: 21, minute: 0 };

export const DAYS_AHEAD = 14;
const PREFIX = "recordatorio-";
const KEY = "euskera.reminder.v1";

export type PlannedReminder = { id: string; at: Date; title: string; body: string };

const pad = (n: number) => String(n).padStart(2, "0");

const dias = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;
const minutes = (t: Reminder) => t.hour * 60 + t.minute;

/** Lo que el progreso cambia del plan (P62): la hora habitual, los días ya hechos y los días con la racha en juego. */
export type Practice = { usual: Reminder | null; done: readonly LocalDay[]; risk: readonly LocalDay[]; streak: number };

const minuteOf = (at: Instant) => {
  const d = new Date(at);
  return d.getHours() * 60 + d.getMinutes();
};

export function practiceOf(p: {
  events: readonly ProgressEvent[];
  today: LocalDay;
  streak: number;
  shields: number;
  practicedDays: ReadonlySet<LocalDay>;
}): Practice {
  return {
    usual: usualPracticeTime(p.events, p.today, minuteOf),
    done: p.practicedDays.has(p.today) ? [p.today] : [],
    risk: riskDays(p, p.today),
    streak: p.streak,
  };
}

/**
 * Los avisos de los próximos DAYS_AHEAD días, el primero estrictamente después de `now`, a la hora habitual (si la
 * hay) o a la elegida. Un día ya hecho no tiene aviso; uno con la racha en juego tiene el de la racha, no antes de RISK_AT.
 * Una hora que cae en el salto de primavera la corrige `Date` (sale una hora después): se acepta.
 */
export function planReminders(chosen: Reminder, now: Date, practice?: Practice): PlannedReminder[] {
  const time = practice?.usual ?? chosen;
  const plan: PlannedReminder[] = [];
  for (let i = 0; plan.length < DAYS_AHEAD; i++) {
    const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate() + i];
    const day = new Date(y, m, d);
    const key = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}` as LocalDay;
    if (practice?.done.includes(key)) continue;
    const risk = practice?.risk.includes(key) ? practice.streak : null;
    const { hour, minute } = risk !== null && minutes(RISK_AT) > minutes(time) ? RISK_AT : time;
    const at = new Date(y, m, d, hour, minute);
    if (at <= now) continue;
    // El texto depende solo del día: reprogramar no lo cambia y dos días seguidos nunca repiten.
    const n = Math.round(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86_400_000);
    const r = RISK_MESSAGES[n % RISK_MESSAGES.length];
    const msg = risk !== null ? { title: r.title, body: r.body(risk) } : MESSAGES[n % MESSAGES.length];
    plan.push({ id: `${PREFIX}${key}`, at, ...msg });
  }
  return plan;
}

/** Lo que necesita syncReminders de expo-notifications; en los tests, un doble en memoria. */
export type Notifier = {
  scheduledIds(): Promise<string[]>;
  cancel(id: string): Promise<void>;
  schedule(reminder: PlannedReminder): Promise<void>;
};

/** Sustituye los avisos propios programados por el plan de `reminder` (o ninguno). Devuelve cuántos programa. */
export async function syncReminders(notifier: Notifier, reminder: Reminder | null, now: Date, practice?: Practice): Promise<number> {
  for (const id of await notifier.scheduledIds()) if (id.startsWith(PREFIX)) await notifier.cancel(id);
  const plan = reminder ? planReminders(reminder, now, practice) : [];
  for (const p of plan) await notifier.schedule(p);
  return plan.length;
}

const validTime = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < max;

export function parseReminder(raw: string | null): Reminder | null {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
  if (typeof v !== "object" || v === null) return null;
  const { hour, minute } = v as Record<string, unknown>;
  return validTime(hour, 24) && validTime(minute, 60) ? { hour, minute } : null;
}

export function loadReminder(storage: KeyValue | undefined = device()): Reminder | null {
  try {
    return parseReminder(storage?.getItem(KEY) ?? null);
  } catch {
    return null;
  }
}

export function saveReminder(reminder: Reminder | null, storage: KeyValue | undefined = device()): void {
  try {
    if (reminder) storage?.setItem(KEY, JSON.stringify({ hour: reminder.hour, minute: reminder.minute }));
    else storage?.removeItem(KEY);
  } catch {
    // Sin almacenamiento, el recordatorio ya programado sigue; solo no se reprogramará al abrir la app.
  }
}
