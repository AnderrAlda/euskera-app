// En web no hay notificaciones programadas: solo se guarda la hora elegida (P61).
import { saveReminder, type Practice, type Reminder } from "./reminder";

export async function enableReminder(reminder: Reminder): Promise<boolean> {
  saveReminder(reminder);
  return false;
}

export async function refreshReminders(_practice?: Practice): Promise<void> {}
