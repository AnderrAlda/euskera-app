// Calendario de racha (P34): la cuadrícula de un mes, de lunes a domingo, con huecos (null) antes del día 1 y
// después del último. Días como LocalDay («2026-12-07»), los mismos que pone el registro de eventos.
import { addDays, type LocalDay } from "@euskera/core";

/** «2026-12» de un día. */
export const monthOf = (day: LocalDay) => day.slice(0, 7);

/** El mes anterior o siguiente: `shiftMonth("2026-12", 1)` = «2027-01». */
export function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export function monthGrid(month: string): (LocalDay | null)[][] {
  const first = `${month}-01` as LocalDay;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // lunes = 0
  const cells: (LocalDay | null)[] = Array(lead).fill(null);
  for (let d = first; monthOf(d) === month; d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const monthName = (month: string) => `${MONTHS[Number(month.slice(5)) - 1]} de ${month.slice(0, 4)}`;
