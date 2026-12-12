// Duelos (roadmap P52). Sin React Native ni Supabase: se prueba en Node.
// Formato propio: cinco preguntas rápidas «¿qué significa?» con cuatro opciones, sacadas de las palabras y frases del
// paquete. Las preguntas las pone quien reta y las guarda el servidor, así que los dos responden exactamente lo mismo
// aunque tengan versiones distintas del paquete. Gana quien más acierta; si empatan, quien tardó menos en total.
import { shown } from "@euskera/core";
import type { Pack } from "@euskera/schema";

export const DUEL_SIZE = 5;
export const DUEL_OPTIONS = 4;
const MAX_TEXT = 60;

/** Lo que guarda `duels.questions` (supabase/migrations/20261215000100_duels.sql). */
export type Question = { prompt: string; options: string[]; answer: number };
export type Answer = { player: string; q: number; correct: boolean; ms: number };
export type Duel = {
  id: string;
  challenger: string;
  opponent: string;
  questions: Question[];
  status: "pending" | "active" | "declined";
  created_at: string;
};

type Item = { eu: string; es: string };

function shuffle<T>(xs: readonly T[], random: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Palabras y frases del paquete; las opciones de una pregunta salen siempre del mismo tipo. */
function pools(pack: Pick<Pack, "words" | "sentences">): Item[][] {
  const unique = (items: Item[]) =>
    items.filter((x, i) => x.eu.length <= MAX_TEXT && x.es.length <= MAX_TEXT && items.findIndex((y) => y.es === x.es) === i);
  return [
    unique(pack.words.map((w) => ({ eu: w.lemma, es: w.gloss }))),
    unique(pack.sentences.filter((s) => s.es.length > 0).map((s) => ({ eu: s.eu, es: shown(s.es[0]) }))),
  ].filter((p) => p.length >= DUEL_OPTIONS);
}

/** Las preguntas de un duelo nuevo. */
export function duelQuestions(pack: Pick<Pack, "words" | "sentences">, random = Math.random): Question[] {
  const all = pools(pack).flatMap((pool) => pool.map((item) => ({ item, pool })));
  return shuffle(all, random)
    .slice(0, DUEL_SIZE)
    .map(({ item, pool }) => {
      const options = shuffle([item, ...shuffle(pool.filter((x) => x !== item), random).slice(0, DUEL_OPTIONS - 1)], random);
      return { prompt: item.eu, options: options.map((o) => o.es), answer: options.indexOf(item) };
    });
}

export type Tally = { answered: number; correct: number; ms: number };
export type Score = { me: Tally; them: Tally; done: boolean; outcome: "win" | "lose" | "tie" | null };

const tally = (answers: readonly Answer[], player: string): Tally =>
  answers
    .filter((a) => a.player === player)
    .reduce((t, a) => ({ answered: t.answered + 1, correct: t.correct + (a.correct ? 1 : 0), ms: t.ms + a.ms }), { answered: 0, correct: 0, ms: 0 });

/** El marcador visto por `me`. El resultado solo se sabe cuando los dos han respondido todo. */
export function score(duel: Pick<Duel, "challenger" | "opponent" | "questions">, answers: readonly Answer[], me: string): Score {
  const them = me === duel.challenger ? duel.opponent : duel.challenger;
  const [a, b] = [tally(answers, me), tally(answers, them)];
  const done = a.answered >= duel.questions.length && b.answered >= duel.questions.length;
  const cmp = a.correct - b.correct || b.ms - a.ms;
  return { me: a, them: b, done, outcome: done ? (cmp > 0 ? "win" : cmp < 0 ? "lose" : "tie") : null };
}

/** La siguiente pregunta que le toca a `me`, o null si ya ha respondido todas. */
export function nextQuestion(duel: Pick<Duel, "questions">, answers: readonly Answer[], me: string): number | null {
  const done = new Set(answers.filter((a) => a.player === me).map((a) => a.q));
  const i = duel.questions.findIndex((_, q) => !done.has(q));
  return i < 0 ? null : i;
}

/** Une dos listas de respuestas sin repetir (una por persona y pregunta). */
export function mergeAnswers(a: readonly Answer[], b: readonly Answer[]): Answer[] {
  const key = (x: Answer) => `${x.player}:${x.q}`;
  const seen = new Set(b.map(key));
  return [...b, ...a.filter((x) => !seen.has(key(x)))];
}
