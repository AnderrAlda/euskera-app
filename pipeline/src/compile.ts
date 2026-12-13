// Fase 7: junta las colecciones de un nivel en un paquete versionado y lo valida contra el esquema.
import { createHash } from "node:crypto";
import { Pack } from "@euskera/schema";
import { COLLECTIONS, type Corpus, type Issue, type PhaseResult } from "./types";

type Compiled = { level: Corpus["level"]; version: string; pack: Pack };

export function compile(corpus: Corpus): PhaseResult<Compiled> {
  const collections = Object.fromEntries(COLLECTIONS.map((k) => [k, corpus[k].map((l) => l.value)]));
  // Solo viajan las ilustraciones que el nivel usa, en orden de id para que la versión no dependa del disco.
  const used = new Set<string>([...corpus.words.flatMap((w) => w.value.image ?? []), ...corpus.scenes.map((s) => s.value.background)]);
  const images = Object.fromEntries([...used].sort().map((id) => [id, corpus.images.get(id)!.svg]));
  // Un nivel sin ilustraciones no lleva la clave: su versión no cambia por ellas.
  const body = Object.keys(images).length ? { ...collections, images } : collections;
  // La versión sale del contenido: el mismo contenido da siempre la misma versión.
  const version = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 12);
  const parsed = Pack.safeParse({ version, ...body });
  if (parsed.success) return { ok: true, value: { level: corpus.level, version, pack: parsed.data } };
  const issues: Issue[] = parsed.error.issues.map((i) => ({
    file: `content/${corpus.level}`, path: i.path.map((p) => (typeof p === "symbol" ? String(p) : p)), message: i.message,
  }));
  return { ok: false, issues };
}
