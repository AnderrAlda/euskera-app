// Dueño del registro de progreso: abre SQLite, carga los eventos y deriva el estado con @euskera/core.
// El estado derivado solo vive en memoria; se recalcula del registro cada vez que cambia.
import { derive, eventId, instant, type EventBody, type ProgressEvent } from "@euskera/core";
import { randomUUID } from "expo-crypto";
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { append, localDay, migrate, readAll } from "./log";

type Progress = ReturnType<typeof derive> & {
  events: readonly ProgressEvent[];
  record(event: EventBody): Promise<void>;
};

const ProgressContext = createContext<Progress | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  return (
    <SQLiteProvider databaseName="progress.db" onInit={migrate}>
      <Loaded>{children}</Loaded>
    </SQLiteProvider>
  );
}

function Loaded({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [events, setEvents] = useState<readonly ProgressEvent[] | null>(null);
  // El instante con el que se deriva (vidas, potenciador): el de la carga o el del último evento registrado.
  const [now, setNow] = useState(() => instant(Date.now()));
  useEffect(() => {
    readAll(db).then(setEvents);
  }, [db]);

  const today = localDay(new Date());
  const record = useCallback(
    async (event: EventBody) => {
      const at = new Date();
      const e = { ...event, id: eventId(randomUUID()), day: localDay(at), at: instant(at.getTime()) };
      await append(db, [e]);
      setEvents((prev) => [...prev!, e]);
      setNow(e.at);
    },
    [db],
  );
  const value = useMemo(() => events && { ...derive(events, today, now), events, record }, [events, today, now, record]);

  if (!value) return null;
  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): Progress {
  const progress = useContext(ProgressContext);
  if (!progress) throw new Error("useProgress fuera de ProgressProvider");
  return progress;
}
