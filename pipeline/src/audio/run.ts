// Lo que comparten content:audio y content:build: elegir el motor, generar el audio de cada paquete y añadirle su manifiesto.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { equivalenceProblems, parseEquivalences } from "./cer";
import { ContainerJudge, ContainerSynthesizer } from "./container";
import { DirStore, FakeJudge, FakeSynthesizer, engineVoice, type Judge, type Synthesizer } from "./engines";
import { audioManifest, generateAudio } from "./generate";
import { withAudio } from "../compile";
import { root, type BuiltPack } from "../dist";

const env = process.env;

/** AUDIO_ENGINE=falso (por defecto): motor y jueces falsos. AUDIO_ENGINE=contenedor: StyleTTS2-eu y los jueces reales (docs/audio.md). */
export function engine(): { synth: Synthesizer; judges: [Judge, Judge] } {
  if ((env.AUDIO_ENGINE ?? "falso") === "falso") return { synth: new FakeSynthesizer(), judges: [new FakeJudge("whisper"), new FakeJudge("wav2vec2")] };
  if (env.AUDIO_ENGINE !== "contenedor") throw new Error(`AUDIO_ENGINE=${env.AUDIO_ENGINE}: se espera «falso» o «contenedor»`);
  const need = (k: string) => env[k] || (() => { throw new Error(`falta ${k}`); })();
  const judges = need("AUDIO_JUDGES_IMAGE");
  return {
    synth: new ContainerSynthesizer(need("AUDIO_SYNTH_IMAGE")),
    judges: [new ContainerJudge("whisper", judges), new ContainerJudge("wav2vec2", judges)],
  };
}

/**
 * Genera (o reutiliza del almacén) el audio de las frases de cada paquete y devuelve los paquetes con su manifiesto.
 * Sale con 1 si la tabla de grafías cambia alguna frase o si una frase no pasa el filtro con ninguna voz.
 */
export async function packsWithAudio(packs: BuiltPack[], tag: string): Promise<{ packs: BuiltPack[]; store: DirStore; placeholder: boolean }> {
  const { synth, judges } = engine();
  const store = new DirStore(resolve(root, env.AUDIO_STORE ?? ".audio-store"));
  const table = parseEquivalences(readFileSync(join(root, "evidencia/voz/grafias_equivalentes.tsv"), "utf8"));
  const tableProblems = equivalenceProblems(table, packs.flatMap((p) => p.pack.sentences.flatMap((s) => [s.eu, s.spoken ?? ""])));
  if (tableProblems.length) {
    for (const p of tableProblems) console.error(`${tag}: ${p}`);
    process.exit(1);
  }

  const out: BuiltPack[] = [];
  let failed = false;
  for (const p of packs) {
    const voiceOf = new Map(p.pack.characters.map((c) => [c.id as string, c.voice]));
    const requests = p.pack.sentences.map((s) => ({ id: s.id as string, text: s.spoken ?? s.eu, voice: engineVoice(s.speaker && voiceOf.get(s.speaker)) }));
    const r = await generateAudio(requests, { synth, judges, store, equivalences: table });
    console.log(`${tag}: ${p.level} ${r.generated.length} clips generados, ${r.reused.length} ya estaban, ${r.rejected.length} intentos rechazados`);
    for (const a of r.rejected) console.log(`  rechazado ${a.id} (${a.voice}, semilla ${a.seed}): ${a.problems.join("; ")}`);
    for (const f of r.failed) console.error(`${tag}: ${p.level} ${f.id} «${f.text}» no pasa el filtro con ninguna voz`);
    failed ||= r.failed.length > 0;
    const pack = withAudio(p.pack, audioManifest(r, synth));
    out.push({ level: p.level, version: pack.version, pack });
  }
  if (failed) process.exit(1);
  return { packs: out, store, placeholder: synth.placeholder };
}
