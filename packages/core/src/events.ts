// Registro de progreso del ADR 0005: eventos con id único y día local, que solo crece.

// "YYYY-MM-DD" en la zona local del dispositivo donde ocurrió el evento.
export type LocalDay = string & { readonly __brand: "LocalDay" };
export type EventId = string & { readonly __brand: "EventId" };

export type ProgressEvent = { id: EventId; day: LocalDay; type: "lesson_done"; lesson: string; xp: number };

export const eventId = (s: string) => s as EventId;

export function parseLocalDay(s: string): LocalDay {
  const ms = Date.parse(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== s)
    throw new Error(`día local no válido: ${s}`);
  return s as LocalDay;
}

// Aritmética en UTC sobre los componentes de la fecha: no depende de la zona del host ni del horario de verano.
export const addDays = (day: LocalDay, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10) as LocalDay;
