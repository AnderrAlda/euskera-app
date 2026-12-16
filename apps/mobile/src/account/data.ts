// Los datos de la cuenta (roadmap P43, RGPD): exportarlos en JSON, borrar los del dispositivo y el perfil editable.
// Sin React Native ni Supabase: se prueba en Node.
import type { ProgressEvent } from "@euskera/core";
import type { Answers } from "../onboarding/answers";
import { BATCH, toRow, type Remote, type Row } from "../progress/sync";

/** Los avatares que admite public.profiles.avatar (supabase/migrations/20261210000200_account_data.sql). */
export const AVATARS = [
  { id: "ardia", emoji: "🐑", label: "Oveja" },
  { id: "behia", emoji: "🐄", label: "Vaca" },
  { id: "arranoa", emoji: "🦅", label: "Águila" },
  { id: "katua", emoji: "🐱", label: "Gato" },
  { id: "txakurra", emoji: "🐶", label: "Perro" },
  { id: "zuhaitza", emoji: "🌳", label: "Árbol" },
] as const;
export type AvatarId = (typeof AVATARS)[number]["id"] | "argazkia"; // argazkia = la foto propia (#133, photo.ts)

export const NAME_MAX = 40;
export const cleanName = (raw: string) => raw.trim();
export const isName = (name: string) => name.length >= 1 && name.length <= NAME_MAX;

export type AccountData = {
  email: string;
  displayName: string | null;
  avatar: AvatarId | null;
  /** P48: el perfil público tal cual, el código de invitación y los seguimientos en los que aparece la cuenta. */
  social?: { profile: Record<string, unknown> | null; privacy?: Record<string, unknown> | null; inviteCode: string | null; follows: Record<string, unknown>[]; cheers: Record<string, unknown>[];
    duels: Record<string, unknown>[]; duelAnswers: Record<string, unknown>[]; streakPairs: Record<string, unknown>[] };
  /** P66: la suscripción tal como la guardó el webhook de la tienda; null si nunca hubo. */
  subscription?: Record<string, unknown> | null;
};

export type Export = {
  format: "euskera-app/export@1";
  exportedAt: string;
  account: AccountData | null;
  preferences: Answers | null;
  /** Todos los eventos, también los anteriores a un reinicio: el registro completo (ADR 0005). */
  events: Row[];
};

/** Todo lo que la cuenta tiene en el servidor, tal cual (también tipos que esta versión no entiende). */
export async function serverEvents(remote: Remote): Promise<Row[]> {
  const all: Row[] = [];
  for (;;) {
    const page = await remote.pull(null, all.length, BATCH);
    for (const { received_at: _, ...row } of page) all.push(row);
    if (page.length < BATCH) return all;
  }
}

export function buildExport(input: {
  local: readonly ProgressEvent[];
  server: readonly Row[];
  account: AccountData | null;
  preferences: Answers | null;
  at: Date;
}): Export {
  const byId = new Map<string, Row>();
  for (const row of input.server) byId.set(row.id, row);
  for (const e of input.local) if (!byId.has(e.id)) byId.set(e.id, toRow(e));
  const events = [...byId.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    format: "euskera-app/export@1",
    exportedAt: input.at.toISOString(),
    account: input.account,
    preferences: input.preferences,
    events,
  };
}
