// Comprobaciones de señal del filtro (ADR 0004, punto 1): sin saturación, silencio inicial ≤ 0,8 s y final
// ≤ 1,2 s, RMS de la voz por encima de -35 dB y entre 8 y 20 caracteres por segundo hablado.
import type { Pcm } from "./wav";

export const SIGNAL = {
  maxLeadSilence: 0.8,
  maxTrailSilence: 1.2,
  minRmsDb: -35,
  minCharsPerSecond: 8,
  maxCharsPerSecond: 20,
  /** Muestras seguidas a fondo de escala que cuentan como saturación. */
  clipRun: 3,
  /** Por debajo de este nivel, una ventana de 10 ms es silencio. */
  silenceDb: -50,
} as const;

export type SignalReport = { seconds: number; lead: number; trail: number; rmsDb: number; charsPerSecond: number; problems: string[] };

const FULL = 32767 * 0.999;
const db = (rms: number) => (rms > 0 ? 20 * Math.log10(rms / 32768) : -Infinity);
const round = (x: number) => Math.round(x * 100) / 100;

/** Letras del texto hablado: los espacios y la puntuación no se pronuncian. */
export const spokenChars = (text: string) => (text.match(/\p{L}/gu) ?? []).length;

export function checkSignal({ rate, samples }: Pcm, text: string): SignalReport {
  const problems: string[] = [];
  let run = 0, clipped = false;
  for (const s of samples) {
    run = Math.abs(s) >= FULL ? run + 1 : 0;
    if (run >= SIGNAL.clipRun) { clipped = true; break; }
  }
  if (clipped) problems.push("saturación");

  const win = Math.max(1, Math.round(rate / 100));
  const frames = Math.ceil(samples.length / win);
  const voiced = (f: number) => {
    let sum = 0;
    const end = Math.min(samples.length, (f + 1) * win);
    for (let i = f * win; i < end; i++) sum += samples[i] * samples[i];
    return db(Math.sqrt(sum / (end - f * win))) > SIGNAL.silenceDb;
  };
  let first = 0, last = frames - 1;
  while (first < frames && !voiced(first)) first++;
  while (last >= first && !voiced(last)) last--;
  const seconds = samples.length / rate;
  if (first >= frames) {
    return { seconds: round(seconds), lead: round(seconds), trail: round(seconds), rmsDb: -Infinity, charsPerSecond: 0, problems: [...problems, "sin voz"] };
  }
  const start = first * win, end = Math.min(samples.length, (last + 1) * win);
  const lead = start / rate, trail = (samples.length - end) / rate, speech = (end - start) / rate;
  let sum = 0;
  for (let i = start; i < end; i++) sum += samples[i] * samples[i];
  const rmsDb = db(Math.sqrt(sum / (end - start)));
  const charsPerSecond = spokenChars(text) / speech;

  if (lead > SIGNAL.maxLeadSilence) problems.push(`silencio inicial de ${round(lead)} s`);
  if (trail > SIGNAL.maxTrailSilence) problems.push(`silencio final de ${round(trail)} s`);
  if (rmsDb < SIGNAL.minRmsDb) problems.push(`volumen de ${round(rmsDb)} dB`);
  if (charsPerSecond < SIGNAL.minCharsPerSecond || charsPerSecond > SIGNAL.maxCharsPerSecond) {
    problems.push(`${round(charsPerSecond)} caracteres por segundo`);
  }
  return { seconds: round(seconds), lead: round(lead), trail: round(trail), rmsDb: round(rmsDb), charsPerSecond: round(charsPerSecond), problems };
}
