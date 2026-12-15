// Dueño del registro de progreso: abre SQLite, carga los eventos y deriva el estado con @euskera/core.
// El estado derivado solo vive en memoria; se recalcula del registro cada vez que cambia.
import { derive, eventId, instant, nextChangeAt, sinceReset, type EventBody, type LocalDay, type ProgressEvent } from "@euskera/core";
import { randomUUID } from "expo-crypto";
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { append, localDay, migrate, readAll, wipe as wipeLog } from "./log";
import { useSync } from "./useSync";

type Progress = ReturnType<typeof derive> & {
  /** Los eventos que cuentan: los posteriores al último reinicio. */
  events: readonly ProgressEvent[];
  /** El registro completo, para exportarlo. */
  log: readonly ProgressEvent[];
  /** El día local con el que se derivó. */
  today: LocalDay;
  record(event: EventBody): Promise<void>;
  /** Borra el progreso de este dispositivo (solo al borrar la cuenta, ADR 0005). */
  wipe(): Promise<void>;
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

  // Lo que baja de la cuenta ya está en SQLite; aquí solo se suma a lo cargado.
  const merge = useCallback((fresh: ProgressEvent[]) => {
    setEvents((prev) => [...prev!, ...fresh]);
    setNow(instant(Date.now()));
  }, []);
  const sync = useSync(db, events !== null, merge);

  const today = localDay(new Date());
  const record = useCallback(
    async (event: EventBody) => {
      const at = new Date();
      const e = { ...event, id: eventId(randomUUID()), day: localDay(at), at: instant(at.getTime()) };
      await append(db, [e]);
      setEvents((prev) => [...prev!, e]);
      setNow(e.at);
      sync();
    },
    [db, sync],
  );
  const wipe = useCallback(async () => {
    await wipeLog(db);
    setEvents([]);
    setNow(instant(Date.now()));
  }, [db]);
  // Tras un reinicio (P43) solo cuenta lo posterior; el registro completo sigue en SQLite y en la cuenta.
  const current = useMemo(() => events && sinceReset(events), [events]);
  const derived = useMemo(() => current && derive(current, today, now), [current, today, now]);
  // Las vidas se regeneran, el potenciador caduca y el día cambia sin que llegue un evento: se vuelve a derivar cuando toca.
  const due = derived && Math.min(nextChangeAt(derived) ?? Infinity, nextMidnight(now));
  useEffect(() => {
    if (due === null) return;
    const timer = setTimeout(() => setNow(instant(Date.now())), Math.max(0, due - Date.now()) + 1000);
    return () => clearTimeout(timer);
  }, [due]);
  const value = useMemo(() => derived && { ...derived, today, events: current!, log: events!, record, wipe }, [derived, today, current, events, record, wipe]);

  if (!value) return null;
  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

const nextMidnight = (at: number) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
};

export function useProgress(): Progress {
  const progress = useContext(ProgressContext);
  if (!progress) throw new Error("useProgress fuera de ProgressProvider");
  return progress;
}
