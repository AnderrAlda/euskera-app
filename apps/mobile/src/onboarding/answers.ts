// Respuestas del onboarding (roadmap P21). Son preferencias del dispositivo, no progreso: no van al registro
// de eventos del ADR 0005. Se guardan en localStorage, que en nativo instala expo-sqlite (ver app/_layout.tsx)
// y en web es el del navegador.

export const REASONS = ["trabajo", "familia", "vivir", "identidad"] as const;
export const MINUTES = [5, 10, 15] as const;
export const LEVELS = ["cero", "algo", "olvidado"] as const;

export type Answers = {
  reason: (typeof REASONS)[number];
  minutes: (typeof MINUTES)[number];
  level: (typeof LEVELS)[number];
};

type KeyValue = Pick<Storage, "getItem" | "setItem">;

const KEY = "euskera.onboarding.v1";
// El navegador puede negar el acceso (lanza SecurityError) o no dejar escribir (cuota, modo privado).
function device(): KeyValue | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
// Si no se pudo guardar, lo respondido vale para esta sesión: el usuario llega al camino y no entra en bucle.
let session: Answers | null = null;
const listeners = new Set<() => void>();

const oneOf = <T>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

export function parseAnswers(raw: string | null): Answers | null {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
  if (typeof v !== "object" || v === null) return null;
  const { reason, minutes, level } = v as Record<string, unknown>;
  return oneOf(REASONS, reason) && oneOf(MINUTES, minutes) && oneOf(LEVELS, level) ? { reason, minutes, level } : null;
}

export function loadAnswers(storage = device()): Answers | null {
  try {
    return parseAnswers(storage?.getItem(KEY) ?? null) ?? session;
  } catch {
    return session;
  }
}

export const hasOnboarded = (storage = device()) => loadAnswers(storage) !== null;

/** Devuelve si quedó guardado en el dispositivo; si no, las respuestas valen solo para esta sesión. */
export function saveAnswers(answers: Answers, storage = device()): boolean {
  session = answers;
  let saved = false;
  try {
    storage?.setItem(KEY, JSON.stringify(answers));
    saved = storage !== undefined;
  } catch {
    // ver `session`
  }
  for (const l of listeners) l();
  return saved;
}

/** Solo para tests: olvida las respuestas de la sesión. */
export const resetSession = () => {
  session = null;
};

/** Para useSyncExternalStore: avisa cuando se guardan unas respuestas. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
