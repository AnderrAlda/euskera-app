// El reto contrarreloj (P30): emparejar palabras aprendidas con su significado antes de que se acabe el tiempo. Puro:
// el reductor lleva el tablero, el cronómetro (`tick` con los milisegundos pasados) y la última jugada para que la
// pantalla la apunte en el registro.
import { shuffled } from "@euskera/core";

export const RACE_MS = 60_000;
/** Lo que cuesta emparejar mal: sin castigo bastaría con tocar todo deprisa. */
export const PENALTY_MS = 2_000;
export const BOARD = 4;
/** Con menos palabras no hay reto: el tablero se resolvería solo. */
export const MIN_WORDS = 3;

export type RacePair = { id: string; eu: string; es: string };
type Side = "eu" | "es";

export type RaceState = {
  seed: string;
  /** Las palabras del reto, sin lemas ni significados repetidos (dos parejas iguales serían ambiguas). */
  pool: RacePair[];
  /** Dónde empieza el siguiente tablero en `pool`: se recorre en bucle. */
  next: number;
  rounds: number;
  board: { eu: RacePair[]; es: RacePair[] };
  done: string[];
  chosen: { side: Side; id: string } | null;
  wrong: { eu: string; es: string } | null;
  left: number;
  matched: number;
  mistakes: number;
  over: boolean;
  /** La última pareja intentada (`n` cuenta los intentos): acierto con su id, fallo con el id en euskera. */
  last: { id: string; ok: boolean; n: number } | null;
};

export type RaceAction = { type: "tick"; ms: number } | { type: "pick"; side: Side; id: string };

function deal(state: RaceState): RaceState {
  const size = Math.min(BOARD, state.pool.length);
  const pairs = Array.from({ length: size }, (_, i) => state.pool[(state.next + i) % state.pool.length]!);
  const key = `${state.seed}/${state.rounds}`;
  return {
    ...state,
    next: (state.next + size) % state.pool.length,
    rounds: state.rounds + 1,
    board: { eu: shuffled(pairs, `${key}/eu`), es: shuffled(pairs, `${key}/es`) },
    done: [],
    chosen: null,
    wrong: null,
  };
}

/** El reto recién empezado, o `null` si no hay palabras suficientes. */
export function startRace(words: readonly { lemma: string; gloss: string }[], seed: string): RaceState | null {
  const lemmas = new Set<string>();
  const glosses = new Set<string>();
  const unique: RacePair[] = [];
  for (const w of words) {
    if (lemmas.has(w.lemma) || glosses.has(w.gloss)) continue;
    lemmas.add(w.lemma);
    glosses.add(w.gloss);
    unique.push({ id: w.lemma, eu: w.lemma, es: w.gloss });
  }
  if (unique.length < MIN_WORDS) return null;
  const empty = { eu: [], es: [] };
  return deal({
    seed,
    pool: shuffled(unique, seed),
    next: 0,
    rounds: 0,
    board: empty,
    done: [],
    chosen: null,
    wrong: null,
    left: RACE_MS,
    matched: 0,
    mistakes: 0,
    over: false,
    last: null,
  });
}

export function race(state: RaceState, action: RaceAction): RaceState {
  if (state.over) return state;
  if (action.type === "tick") {
    const left = Math.max(0, state.left - Math.max(0, action.ms));
    return { ...state, left, over: left === 0, chosen: left === 0 ? null : state.chosen };
  }
  const { side, id } = action;
  if (state.done.includes(id)) return state;
  const { chosen } = state;
  if (!chosen || chosen.side === side) {
    const same = chosen?.side === side && chosen.id === id;
    return { ...state, wrong: null, chosen: same ? null : { side, id } };
  }
  const n = (state.last?.n ?? 0) + 1;
  if (chosen.id !== id) {
    const left = Math.max(0, state.left - PENALTY_MS);
    const pair = side === "eu" ? { eu: id, es: chosen.id } : { eu: chosen.id, es: id };
    return { ...state, chosen: null, wrong: pair, mistakes: state.mistakes + 1, left, over: left === 0, last: { id: pair.eu, ok: false, n } };
  }
  const done = [...state.done, id];
  const after = { ...state, chosen: null, wrong: null, done, matched: state.matched + 1, last: { id, ok: true, n } };
  return done.length === state.board.eu.length ? deal(after) : after;
}
