// content:audio (fase 6, ADR 0004): compila content/, genera el audio que falte en el almacén, lo filtra y
// escribe en dist/ los paquetes con su manifiesto de audio y los clips que usan (dist/audio/<hash>.wav).
// AUDIO_ENGINE=falso (por defecto): motor y jueces falsos, audio de relleno marcado como tal.
// AUDIO_ENGINE=contenedor: StyleTTS2-eu y los dos jueces en contenedores sin red (AUDIO_SYNTH_IMAGE,
// AUDIO_JUDGES_IMAGE, AUDIO_ENGINE_VERSION); solo en la VM del job de contenido (docs/audio.md).
// El almacén es una carpeta (AUDIO_STORE, por defecto .audio-store/): lo que ya está no se vuelve a generar.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { equivalenceProblems, parseEquivalences } from "./audio/cer";
import { ContainerJudge, ContainerSynthesizer } from "./audio/container";
import { DirStore, FakeJudge, FakeSynthesizer, engineVoice, type Judge, type Synthesizer } from "./audio/engines";
import { audioManifest, generateAudio } from "./audio/generate";
import { withAudio } from "./compile";
import { buildPacks, root, writeDist } from "./dist";

const env = process.env;
function engine(): { synth: Synthesizer; judges: [Judge, Judge] } {
  if ((env.AUDIO_ENGINE ?? "falso") === "falso") return { synth: new FakeSynthesizer(), judges: [new FakeJudge("whisper"), new FakeJudge("wav2vec2")] };
  if (env.AUDIO_ENGINE !== "contenedor") throw new Error(`AUDIO_ENGINE=${env.AUDIO_ENGINE}: se espera «falso» o «contenedor»`);
  const need = (k: string) => env[k] || (() => { throw new Error(`falta ${k}`); })();
  const judges = need("AUDIO_JUDGES_IMAGE");
  return {
    synth: new ContainerSynthesizer(need("AUDIO_SYNTH_IMAGE"), need("AUDIO_ENGINE_VERSION")),
    judges: [new ContainerJudge("whisper", judges), new ContainerJudge("wav2vec2", judges)],
  };
}

const { synth, judges } = engine();
const store = new DirStore(resolve(root, env.AUDIO_STORE ?? ".audio-store"));
const table = parseEquivalences(readFileSync(join(root, "evidencia/voz/grafias_equivalentes.tsv"), "utf8"));
const packs = await buildPacks();

const tableProblems = equivalenceProblems(table, packs.flatMap((p) => p.pack.sentences.flatMap((s) => [s.eu, s.spoken ?? ""])));
if (tableProblems.length) {
  for (const p of tableProblems) console.error(`content:audio: ${p}`);
  process.exit(1);
}

const out = [];
let failed = false;
for (const p of packs) {
  const voiceOf = new Map(p.pack.characters.map((c) => [c.id as string, c.voice]));
  const requests = p.pack.sentences.map((s) => ({ id: s.id as string, text: s.spoken ?? s.eu, voice: engineVoice(s.speaker && voiceOf.get(s.speaker)) }));
  const r = await generateAudio(requests, { synth, judges, store, equivalences: table });
  console.log(`content:audio: ${p.level} ${r.generated.length} clips generados, ${r.reused.length} ya estaban, ${r.rejected.length} intentos rechazados`);
  for (const a of r.rejected) console.log(`  rechazado ${a.id} (${a.voice}, semilla ${a.seed}): ${a.problems.join("; ")}`);
  for (const f of r.failed) console.error(`content:audio: ${p.level} ${f.id} «${f.text}» no pasa el filtro con ninguna voz`);
  failed ||= r.failed.length > 0;
  const pack = withAudio(p.pack, audioManifest(r, synth));
  out.push({ level: p.level, version: pack.version, pack });
}
if (failed) process.exit(1);

const dist = writeDist(out);
mkdirSync(join(dist, "audio"), { recursive: true });
for (const { pack } of out) {
  for (const { file } of Object.values(pack.audio!.clips)) {
    if (!existsSync(join(dist, "audio", file))) copyFileSync(join(store.dir, file), join(dist, "audio", file));
  }
}
if (synth.placeholder) console.log("content:audio: audio de relleno (motor falso); los paquetes no son publicables");
