// Conversación guiada (P57): un árbol de nodos en el que el personaje dice una frase y el usuario contesta con una de
// las respuestas previstas, escribiéndola o diciéndola. Aquí solo lo puro: el recorrido y qué respuesta se ha dado.
import type { Verdict } from "@euskera/core";
import type { Conversation, Sentence } from "@euskera/schema";

type Reply = Conversation["nodes"][number]["replies"][number];
export type Turn = { who: "them" | "me"; sentence: Sentence; feedback?: string };
/** `at` es el nodo en el que se espera respuesta; `null` cuando la conversación ha terminado. `seen`: nodos recorridos, en orden. */
export type Talk = { at: string | null; turns: Turn[]; seen: string[] };

type Sentences = ReadonlyMap<string, Sentence>;
const node = (conv: Conversation, id: string | null) => (id === null ? undefined : conv.nodes.find((n) => n.id === id));

/** Entra en un nodo: el personaje dice su frase. Un nodo sin respuestas termina la conversación. */
function enter(conv: Conversation, id: string | null, turns: Turn[], seen: string[], sentences: Sentences): Talk {
  const n = node(conv, id);
  if (!n) return { at: null, turns, seen };
  const says = sentences.get(n.says);
  const next = says ? [...turns, { who: "them" as const, sentence: says }] : turns;
  return { at: n.replies.length > 0 ? n.id : null, turns: next, seen: seen.includes(n.id) ? seen : [...seen, n.id] };
}

export const openTalk = (conv: Conversation, sentences: Sentences): Talk => enter(conv, conv.start, [], [], sentences);

/** Las respuestas posibles en el punto actual (ninguna si ha terminado). */
export const repliesAt = (conv: Conversation, talk: Talk): Reply[] => node(conv, talk.at)?.replies ?? [];

/**
 * El usuario dice la respuesta `index`. Si vuelve al mismo nodo (una respuesta que no encaja en la situación), queda
 * su aviso y el personaje no repite la frase.
 */
export function reply(conv: Conversation, talk: Talk, index: number, sentences: Sentences): Talk {
  const r = repliesAt(conv, talk)[index];
  const said = r && sentences.get(r.sentence);
  if (!said) return talk;
  const turns = [...talk.turns, r.feedback ? { who: "me" as const, sentence: said, feedback: r.feedback } : { who: "me" as const, sentence: said }];
  return r.next === talk.at ? { ...talk, turns } : enter(conv, r.next, turns, talk.seen, sentences);
}

/** Qué respuesta ha dado el usuario (`grade` escrito o `gradeSpeech`): la primera exacta y, si no hay, la primera con errata. */
export function matchReply(
  replies: readonly Reply[],
  sentences: Sentences,
  answer: string,
  grader: (s: Sentence, answer: string) => Verdict,
): { index: number; verdict: Verdict } | null {
  let typo: { index: number; verdict: Verdict } | null = null;
  for (const [index, r] of replies.entries()) {
    const s = sentences.get(r.sentence);
    if (!s) continue;
    const verdict = grader(s, answer);
    if (verdict.kind === "correct") return { index, verdict };
    if (verdict.kind === "typo") typo ??= { index, verdict };
  }
  return typo;
}

/** Los caminos desde el inicio hasta un final, como frases que dice el usuario. Una respuesta que vuelve a un nodo ya recorrido no abre camino. */
export function endings(conv: Conversation): string[][] {
  const walk = (id: string | null, seen: ReadonlySet<string>, path: string[]): string[][] => {
    const n = node(conv, id);
    if (!n || n.replies.length === 0) return [path];
    return n.replies.flatMap((r) =>
      r.next !== null && (seen.has(r.next) || r.next === n.id) ? [] : walk(r.next, new Set(seen).add(n.id), [...path, r.sentence]),
    );
  };
  return walk(conv.start, new Set(), []);
}
