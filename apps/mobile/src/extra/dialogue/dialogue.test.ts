import { grade } from "@euskera/core";
import type { Conversation, Sentence } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { bundled } from "../../course/bundled";
import { endings, matchReply, openTalk, reply, type Talk } from "./dialogue";

const sentence = (id: string, eu = id) => ({ id, eu, tokens: [{ t: eu, lemma: eu, gloss: id, tags: [] }], es: [id], euAccepted: [], explanations: [] }) as unknown as Sentence;
const sentences = new Map(
  [sentence("q", "Gaur afaria txokoan?"), sentence("yes", "Zortzietan han nago."), sentence("no", "Gaur ezin dut."), sentence("coffee", "Kafe bat."),
    sentence("what", "Zer ekarriko duzu?"), sentence("bread", "Ogia."), sentence("bye", "Ederki, gero arte!"), sentence("pity", "Lasai.")].map((s) => [s.id as string, s]),
);
// n1 → (sí) n_yes → (pan) n_bye · n1 → (no) n_no → fin · n1 → (café) n1 con aviso
const conv = {
  id: "c", cefr: "A1", title: "Txokoa", character: "mikel", start: "n1",
  nodes: [
    { id: "n1", says: "q", replies: [{ sentence: "yes", next: "n_yes" }, { sentence: "no", next: "n_no" }, { sentence: "coffee", next: "n1", feedback: "Te pregunta por la cena." }] },
    { id: "n_yes", says: "what", replies: [{ sentence: "bread", next: "n_bye" }] },
    { id: "n_bye", says: "bye", replies: [] },
    { id: "n_no", says: "pity", replies: [{ sentence: "bye", next: null }] },
  ],
} as unknown as Conversation;
const said = (t: Talk) => t.turns.map((x) => `${x.who}:${x.sentence.id}`);

describe("recorrido de la conversación", () => {
  it("empieza con lo que dice el personaje en el nodo inicial", () => {
    const t = openTalk(conv, sentences);
    expect(t.at).toBe("n1");
    expect(said(t)).toEqual(["them:q"]);
  });

  it("rama del sí: cada respuesta lleva al siguiente nodo y acaba en un nodo sin respuestas", () => {
    let t = openTalk(conv, sentences);
    t = reply(conv, t, 0, sentences);
    expect(t.at).toBe("n_yes");
    t = reply(conv, t, 0, sentences);
    expect(said(t)).toEqual(["them:q", "me:yes", "them:what", "me:bread", "them:bye"]);
    expect(t.at).toBeNull();
  });

  it("apunta los nodos por los que pasa, en orden y sin repetir", () => {
    let t = openTalk(conv, sentences);
    t = reply(conv, t, 2, sentences); // café: vuelve a n1
    t = reply(conv, t, 0, sentences);
    t = reply(conv, t, 0, sentences);
    expect(t.seen).toEqual(["n1", "n_yes", "n_bye"]);
  });

  it("rama del no: una respuesta con `next: null` termina tras decirla", () => {
    let t = reply(conv, openTalk(conv, sentences), 1, sentences);
    t = reply(conv, t, 0, sentences);
    expect(said(t)).toEqual(["them:q", "me:no", "them:pity", "me:bye"]);
    expect(t.at).toBeNull();
  });

  it("una respuesta que vuelve al mismo nodo da su aviso y el personaje no repite la pregunta", () => {
    const t = reply(conv, openTalk(conv, sentences), 2, sentences);
    expect(t.at).toBe("n1");
    expect(said(t)).toEqual(["them:q", "me:coffee"]);
    expect(t.turns[1].feedback).toBe("Te pregunta por la cena.");
  });

  it("no cambia una conversación terminada ni acepta un índice que no existe", () => {
    const end = reply(conv, reply(conv, openTalk(conv, sentences), 1, sentences), 0, sentences);
    expect(reply(conv, end, 0, sentences)).toBe(end);
    const t = openTalk(conv, sentences);
    expect(reply(conv, t, 7, sentences)).toBe(t);
  });
});

describe("matchReply", () => {
  const replies = conv.nodes[0].replies;
  const written = (s: Sentence, a: string) => grade(s, "eu", a);

  it("elige la respuesta que el usuario ha escrito, perdonando mayúsculas, puntuación y erratas", () => {
    expect(matchReply(replies, sentences, "zortzietan han nago", written)?.index).toBe(0);
    expect(matchReply(replies, sentences, "Gaur ezin dut!", written)?.index).toBe(1);
    expect(matchReply(replies, sentences, "zortzietan han nagp", written)).toMatchObject({ index: 0, verdict: { kind: "typo" } });
  });

  it("prefiere la respuesta exacta a una anterior que solo se le parece con una errata", () => {
    const close = new Map([sentence("a", "Ogia dut."), sentence("b", "Ogia dot.")].map((s) => [s.id as string, s]));
    const two = [{ sentence: "a", next: null }, { sentence: "b", next: null }] as typeof replies;
    expect(matchReply(two, close, "ogia dot", written)).toMatchObject({ index: 1, verdict: { kind: "correct" } });
  });

  it("no elige nada si no se parece a ninguna respuesta", () => {
    expect(matchReply(replies, sentences, "kaixo", written)).toBeNull();
    expect(matchReply(replies, sentences, "", written)).toBeNull();
  });
});

describe("endings", () => {
  it("lista los caminos hasta un final, sin dar vueltas por los avisos", () => {
    expect(endings(conv)).toEqual([["yes", "bread"], ["no", "bye"]]);
  });

  it("la conversación del txoko del paquete tiene al menos dos ramas que terminan", () => {
    if (!bundled.ok) throw new Error(bundled.error);
    const txoko = bundled.pack.conversations.find((c) => c.id === "c_txokoa");
    expect(txoko).toBeDefined();
    expect(endings(txoko!).length).toBeGreaterThanOrEqual(2);
  });
});
