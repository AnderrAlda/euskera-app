// Felicitar a los amigos (roadmap P50). Sin React Native ni Supabase: se prueba en Node.
// Un logro (`occasion`) sale del perfil público del amigo: la racha marcada más alta que lleva o una de sus insignias.
// El servidor (supabase/migrations/20261214000100_cheers.sql) acepta cualquier racha marcada que lleve (aquí solo se
// propone la más alta) o una de sus insignias, y una felicitación por logro.
import type { PublicProfile } from "./profile";
import { nombres } from "../ui/nombres";

/** Los gestos de ánimo; sus nombres están en ui/nombres.ts (`gestos`). */
export const GESTURES = ["aupa", "zorionak", "txapeldun"] as const;
export type Gesture = (typeof GESTURES)[number];

/** Las rachas que se pueden felicitar. Debe coincidir con la migración. */
export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365] as const;

const MAX_OCCASION = 60; // check de cheers.occasion

/** Los logros que se le pueden felicitar a un perfil, del más reciente al más antiguo (aprox.). */
export function occasions(p: Pick<PublicProfile, "streak" | "badges">): string[] {
  const streak = STREAK_MILESTONES.filter((m) => p.streak >= m).at(-1);
  const badges = [...p.badges].reverse().filter((b) => b.length > 0).map((b) => `insignia:${b}`);
  return [...(streak ? [`racha:${streak}`] : []), ...badges].filter((o) => o.length <= MAX_OCCASION);
}

/** El primer logro aún sin felicitar, o null. */
export const nextOccasion = (p: Pick<PublicProfile, "streak" | "badges">, sent: ReadonlySet<string>) =>
  occasions(p).find((o) => !sent.has(o)) ?? null;

export function occasionLabel(occasion: string, whose: "su" | "tu" = "su"): string {
  const [kind, value] = [occasion.slice(0, occasion.indexOf(":")), occasion.slice(occasion.indexOf(":") + 1)];
  if (kind === "racha") return `${whose} ${nombres.racha} de ${value} días`;
  if (kind === "insignia") return `la insignia ${value}`;
  return "un logro";
}
