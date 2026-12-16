// Enlace del recordatorio (P61) con expo-notifications en iOS y Android. En web, notifications.web.ts.
import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  SchedulableTriggerInputTypes,
  setNotificationChannelAsync,
} from "expo-notifications";
import { Platform } from "react-native";
import { loadReminder, saveReminder, syncReminders, type Notifier, type Practice, type Reminder } from "./reminder";

const CHANNEL = "recordatorio";

// Una sincronización cada vez: la del arranque no debe cancelar lo que acaba de programar el onboarding.
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(task: () => Promise<T>): Promise<T> => {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
};

const notifier: Notifier = {
  scheduledIds: async () => (await getAllScheduledNotificationsAsync()).map((r) => r.identifier),
  cancel: (id) => cancelScheduledNotificationAsync(id),
  schedule: async ({ id, at, title, body }) => {
    await scheduleNotificationAsync({
      identifier: id,
      content: { title, body },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  },
};

// En Android 13+ el sistema no muestra la petición de permiso hasta que existe un canal.
async function ensureChannel() {
  if (Platform.OS === "android")
    await setNotificationChannelAsync(CHANNEL, {
      name: "Recordatorio diario",
      importance: AndroidImportance.DEFAULT,
    });
}

/** Guarda la hora, pide el permiso y programa los avisos. Devuelve si quedaron programados. */
export async function enableReminder(reminder: Reminder): Promise<boolean> {
  saveReminder(reminder); // si niega el permiso y luego lo da en los ajustes del sistema, se programa al abrir
  return serial(async () => {
    try {
      await ensureChannel();
      const { granted } = await requestPermissionsAsync();
      if (granted) await syncReminders(notifier, reminder, new Date());
      return granted;
    } catch {
      return false;
    }
  });
}

/**
 * Al abrir la app y cuando cambia el progreso (P62): rellena los próximos días con la hora guardada, ajustada a la
 * habitual, sin aviso hoy si ya está hecho y con el de la racha cuando está en juego (si el usuario dio permiso).
 */
export async function refreshReminders(practice?: Practice): Promise<void> {
  return serial(async () => {
    try {
      if ((await getPermissionsAsync()).granted) await syncReminders(notifier, loadReminder(), new Date(), practice);
    } catch {
      // Sin avisos nuevos esta vez; los ya programados siguen.
    }
  });
}
