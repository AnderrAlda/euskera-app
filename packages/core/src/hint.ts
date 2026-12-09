// Pista por palabra (P17): tocar una palabra de una frase en euskera muestra su forma, su lema, su sufijo y su glosa.
import type { GrammarTag, Token } from "@euskera/schema";

export type Hint = { text: string; word: string; lemma: string; suffix?: string; gloss: string; tags: GrammarTag[] };

/** "mendira = mendi + -ra (al monte)"; sin sufijo, "noa = joan (voy)" o solo "kafe (café)". */
export function tokenHint(token: Token): Hint {
  // Minúscula salvo nombres propios (lema en mayúscula): "Nik" abre la frase, "Ane" es un nombre.
  const proper = token.lemma[0] !== token.lemma[0]?.toLowerCase();
  const word = proper ? token.t : token.t.toLowerCase();
  // Solo una raíz que deja algo a cada lado parte la palabra; cualquier otra se ignora.
  const suffix = token.stem !== undefined && token.stem > 0 && token.stem < word.length ? word.slice(token.stem) : undefined;
  const base = token.lemma === word ? word : `${word} = ${token.lemma}${suffix ? ` + -${suffix}` : ""}`;
  return { text: `${base} (${token.gloss})`, word, lemma: token.lemma, suffix, gloss: token.gloss, tags: token.tags };
}

export type Segment = { text: string; token?: number };

const LETTER = /[\p{L}\p{N}]/u;

/** Reparte la frase en trozos: cada token donde aparece (palabra entera, en orden) y el texto que queda entre ellos. */
export function tokenSegments(eu: string, tokens: readonly Token[]): Segment[] {
  const out: Segment[] = [];
  let at = 0;
  const plain = (end: number) => end > at && out.push({ text: eu.slice(at, end) });
  tokens.forEach((token, i) => {
    let from = at;
    for (;;) {
      const start = eu.indexOf(token.t, from);
      if (start < 0 || !token.t) return;
      const end = start + token.t.length;
      if (!LETTER.test(eu[start - 1] ?? "") && !LETTER.test(eu[end] ?? "")) {
        plain(start);
        out.push({ text: token.t, token: i });
        at = end;
        return;
      }
      from = start + 1;
    }
  });
  plain(eu.length);
  return out;
}
