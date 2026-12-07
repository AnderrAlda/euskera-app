// Medida del registro de progreso (roadmap P13, ADR 0001): escribe 10 000 eventos en una base aparte,
// los lee y deriva el estado. La recorre e2e/web/progress.spec.ts; en el iPhone se abre a mano en /medir.
import { derive, eventId, instant, type ProgressEvent } from "@euskera/core";
import { openDatabaseAsync } from "expo-sqlite";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { append, localDay, migrate, readAll } from "../progress/log";
import { Text } from "../ui/Text";
import { space } from "../ui/tokens";

const N = 10_000;

type Medida = { events: number; xp: number; writeMs: number; readDeriveMs: number };

async function medir(): Promise<Medida> {
  const db = await openDatabaseAsync("medida.db");
  try {
    await migrate(db);
    await db.execAsync("DELETE FROM events");
    const now = new Date();
    const events: ProgressEvent[] = Array.from({ length: N }, (_, i) => {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - Math.floor(i / 10));
      return {
        id: eventId(`medida-${i}`),
        day: localDay(at),
        at: instant(at.getTime()),
        type: "lesson_done",
        lesson: `l_${i % 300}`,
        xp: 10,
        perfect: false,
        combo: 0,
      };
    });
    const t0 = performance.now();
    await append(db, events);
    const t1 = performance.now();
    const read = await readAll(db);
    const { xp } = derive(read, localDay(now), instant(now.getTime()));
    const t2 = performance.now();
    return { events: read.length, xp, writeMs: Math.round(t1 - t0), readDeriveMs: Math.round(t2 - t1) };
  } finally {
    await db.closeAsync();
  }
}

export default function Medir() {
  const [medida, setMedida] = useState<Medida | string>("midiendo…");
  useEffect(() => {
    medir().then(setMedida, (e: unknown) => setMedida(`error: ${String(e)}`));
  }, []);

  return (
    <View style={styles.screen}>
      <Text variant="title" accessibilityRole="header">Registro de progreso</Text>
      <Text testID="medida">
        {typeof medida === "string"
          ? medida
          : `${medida.events} eventos, ${medida.xp} XP. Escribir: ${medida.writeMs} ms. Leer y derivar: ${medida.readDeriveMs} ms.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "center", padding: space.xl, gap: space.md },
});
