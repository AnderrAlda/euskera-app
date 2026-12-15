// Ajustes del dispositivo (P20): sonido, vibración, tema y desactivar la escucha o el habla una hora o para siempre.
// Como las respuestas del onboarding, son preferencias del dispositivo y no progreso: van a localStorage
// (ver ../device.ts), no al registro de eventos del ADR 0005.
import type { SkillsOff } from "@euskera/core";
import { useSyncExternalStore } from "react";
import { deviceStorage as device, type KeyValue as DeviceStorage } from "../device";

export const THEMES = ["system", "light", "dark"] as const;
export type ThemeChoice = (typeof THEMES)[number];
/** null = activado; "always" = desactivado para siempre; un número = desactivado hasta ese instante (ms). */
export type Pause = null | "always" | number;

export type Settings = { sound: boolean; vibration: boolean; theme: ThemeChoice; listening: Pause; speaking: Pause };

export const DEFAULTS: Settings = { sound: true, vibration: true, theme: "system", listening: null, speaking: null };
export const HOUR = 60 * 60 * 1000;

type KeyValue = Pick<DeviceStorage, "getItem" | "setItem">;
const KEY = "euskera.settings.v1";
let session: Settings | null = null;
let cached: Settings | null = null; // useSyncExternalStore pide el mismo objeto mientras no cambie
const listeners = new Set<() => void>();

const isPause = (v: unknown): v is Pause => v === null || v === "always" || (typeof v === "number" && Number.isFinite(v) && v > 0);

export function parseSettings(raw: string | null): Settings {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? "null");
  } catch {
    return DEFAULTS;
  }
  if (typeof v !== "object" || v === null) return DEFAULTS;
  const o = v as Record<string, unknown>;
  return {
    sound: typeof o.sound === "boolean" ? o.sound : DEFAULTS.sound,
    vibration: typeof o.vibration === "boolean" ? o.vibration : DEFAULTS.vibration,
    theme: THEMES.includes(o.theme as ThemeChoice) ? (o.theme as ThemeChoice) : DEFAULTS.theme,
    listening: isPause(o.listening) ? o.listening : DEFAULTS.listening,
    speaking: isPause(o.speaking) ? o.speaking : DEFAULTS.speaking,
  };
}

export function loadSettings(storage: KeyValue | undefined = device()): Settings {
  if (session) return session;
  try {
    const raw = storage?.getItem(KEY) ?? null;
    return raw === null ? DEFAULTS : parseSettings(raw);
  } catch {
    return DEFAULTS;
  }
}

/** Devuelve si quedó guardado en el dispositivo; si no, vale para esta sesión. */
export function saveSettings(settings: Settings, storage: KeyValue | undefined = device()): boolean {
  session = settings;
  cached = null;
  let saved = false;
  try {
    storage?.setItem(KEY, JSON.stringify(settings));
    saved = storage !== undefined;
  } catch {
    // ver `session`
  }
  for (const l of listeners) l();
  return saved;
}

/** Solo para tests. */
export const resetSettingsSession = () => {
  session = null;
  cached = null;
};

export const pauseFor = (how: "hour" | "always", now: number): Pause => (how === "always" ? "always" : now + HOUR);

/** Hasta cuándo sigue desactivado (null si ya está activado). */
export const offUntil = (p: Pause, now: number): "always" | number | null => (p === "always" ? p : p !== null && p > now ? p : null);

/** Lo que el generador de la lección sustituye por escritura ahora mismo. */
export const skillsOff = (s: Settings, now: number): SkillsOff => ({
  listening: offUntil(s.listening, now) !== null,
  speaking: offUntil(s.speaking, now) !== null,
});

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const snapshot = () => (cached ??= loadSettings());

export const useSettings = (): Settings => useSyncExternalStore(subscribe, snapshot, snapshot);
