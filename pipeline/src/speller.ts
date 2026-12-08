// Frontera con el analizador morfológico: Hunspell (WASM) con el diccionario Xuxen de euskera batua.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { loadModule } from "hunspell-asm";

/** Dice si una palabra suelta está bien escrita en batua. */
export type Speller = (word: string) => boolean;

// El módulo de Emscripten se cuelga de uncaughtException y unhandledRejection, y entonces cualquier error
// posterior del pipeline vuelca su código minificado entero. Se quitan los manejadores que añade.
async function withoutProcessHandlers<T>(load: () => Promise<T>): Promise<T> {
  const events = ["uncaughtException", "unhandledRejection"] as const;
  const before = new Map(events.map((e) => [e, new Set(process.listeners(e))]));
  try {
    return await load();
  } finally {
    for (const e of events) for (const l of process.listeners(e)) if (!before.get(e)!.has(l)) process.off(e, l);
  }
}

let cached: Promise<Speller> | undefined;

/** Carga el diccionario una vez por proceso (~3 s y ~100 MB). */
export function loadSpeller(): Promise<Speller> {
  cached ??= (async () => {
    const dir = dirname(createRequire(import.meta.url).resolve("dictionary-eu"));
    const factory = await withoutProcessHandlers(loadModule);
    const aff = factory.mountBuffer(readFileSync(join(dir, "index.aff")), "eu.aff");
    const dic = factory.mountBuffer(readFileSync(join(dir, "index.dic")), "eu.dic");
    const hunspell = factory.create(aff, dic);
    return (word) => hunspell.spell(word);
  })();
  return cached;
}
