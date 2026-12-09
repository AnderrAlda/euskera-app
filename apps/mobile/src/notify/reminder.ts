// Recordatorio diario (roadmap P61). Lógica pura: la hora elegida, los textos y el plan de avisos. El enlace con
// expo-notifications está en notifications.ts. La hora es una preferencia del dispositivo, no progreso: no va al
// registro de eventos del ADR 0005.
//
// No se usa un disparador diario repetido porque repetiría siempre el mismo texto: se programan avisos de fecha
// fija para los próximos DAYS_AHEAD días, cada uno con su texto, y se reprograman cada vez que se abre la app.
// Si alguien deja la app más de DAYS_AHEAD días, los avisos se acaban solos: no insistimos a quien lo ha dejado.
import { deviceStorage as device, type KeyValue } from "../device";

export type Reminder = { hour: number; minute: number };

export const REMINDER_TIMES = [
  { id: "cafe", title: "Con el café", detail: "08:00 · Antes de que empiece el día.", time: { hour: 8, minute: 0 } },
  { id: "transporte", title: "En el transporte", detail: "18:30 · De vuelta a casa.", time: { hour: 18, minute: 30 } },
  { id: "cena", title: "Después de cenar", detail: "21:30 · Con el día ya hecho.", time: { hour: 21, minute: 30 } },
] as const satisfies readonly { id: string; title: string; detail: string; time: Reminder }[];

// Humor adulto, sin culpa ni chantaje (docs/PRODUCT.md, sección 10). Los títulos, en euskera sencillo.
export const MESSAGES = [
  { title: "Kaixo!", body: "Tu lección de hoy está lista. Sin prisa y sin drama." },
  { title: "Kafea eta euskara", body: "Un café, cinco minutos y tres palabras nuevas. Trato hecho." },
  { title: "Zer moduz?", body: "El euskera no muerde. Bueno, el ergativo un poco." },
  { title: "Bost minutu", body: "Lo que tardas en elegir serie, pero sales sabiendo algo." },
  { title: "Euskara zain dago", body: "El euskera te espera. Tiene paciencia: lleva milenios esperando." },
  { title: "Ikasgai txiki bat?", body: "Una lección corta y sigues con lo tuyo." },
  { title: "Aupa!", body: "Hoy toca euskera. Si hoy no puede ser, mañana también existe." },
] as const;

export const DAYS_AHEAD = 14;
const PREFIX = "recordatorio-";
const KEY = "euskera.reminder.v1";

export type PlannedReminder = { id: string; at: Date; title: string; body: string };

const pad = (n: number) => String(n).padStart(2, "0");

/** Los avisos de los próximos DAYS_AHEAD días a la hora local elegida, el primero estrictamente después de `now`. */
export function planReminders({ hour, minute }: Reminder, now: Date): PlannedReminder[] {
  const plan: PlannedReminder[] = [];
  for (let i = 0; plan.length < DAYS_AHEAD; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, minute);
    if (at <= now) continue;
    const [y, m, d] = [at.getFullYear(), at.getMonth(), at.getDate()];
    // El texto depende solo del día: reprogramar no lo cambia y dos días seguidos nunca repiten.
    const msg = MESSAGES[Math.round(Date.UTC(y, m, d) / 86_400_000) % MESSAGES.length];
    plan.push({ id: `${PREFIX}${y}-${pad(m + 1)}-${pad(d)}`, at, ...msg });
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
export async function syncReminders(notifier: Notifier, reminder: Reminder | null, now: Date): Promise<number> {
  for (const id of await notifier.scheduledIds()) if (id.startsWith(PREFIX)) await notifier.cancel(id);
  const plan = reminder ? planReminders(reminder, now) : [];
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
