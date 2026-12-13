// Perfil público y amigos (roadmap P48). Sin React Native ni Supabase: se prueba en Node.
// Lo público vive en public.profiles (supabase/migrations/20261211000100_social.sql); la app calcula el resumen
// desde el registro (ADR 0005) y lo publica el propio usuario.
import type { Cefr } from "@euskera/schema";
import { nombres } from "../ui/nombres";

/** Las columnas que cualquiera con sesión puede leer de un perfil. */
export const PUBLIC_COLUMNS = "id,display_name,avatar,streak,xp,cefr,level_score,badges,reason";

export type PublicProfile = {
  id: string;
  display_name: string | null;
  avatar: string | null;
  streak: number;
  xp: number;
  cefr: Cefr | null;
  level_score: number | null;
  badges: string[];
  reason: string | null;
};

export type Summary = Pick<PublicProfile, "streak" | "xp" | "badges"> & Partial<Pick<PublicProfile, "cefr" | "level_score">>;

export function publicSummary(p: {
  streak: number;
  xp: number;
  level: { cefr: Cefr; score: number } | null | undefined;
  achievements: readonly { earned: readonly { name: string }[] }[];
}): Summary {
  return {
    streak: p.streak,
    xp: p.xp,
    ...(p.level && { cefr: p.level.cefr, level_score: p.level.score }),
    badges: p.achievements.flatMap((a) => a.earned.map((t) => t.name)),
  };
}

export const SEARCH_MIN = 2;

/** Patrón `ilike` para buscar por nombre: lo que escribe el usuario no hace de comodín. */
export function namePattern(query: string): string | null {
  const q = query.trim();
  return q.length < SEARCH_MIN ? null : `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export const inviteLink = (base: string, code: string) => `${base.replace(/\/+$/, "")}/amigo?c=${encodeURIComponent(code)}`;

export const inviteMessage = (link: string) =>
  `Estoy aprendiendo euskera con frases de la vida de aquí. Ikasi nirekin! Sígueme y vemos quién mantiene su ${nombres.racha}: ${link}`;
