// Fase 6 del pipeline (ADR 0004): genera el audio que falte y lo pasa por el filtro. Por cada frase busca su clip
// en el almacén (con su voz o con la otra, por si ya se generó de reserva); si no está, sintetiza por rondas:
// hasta 3 semillas con su voz y después 3 con la otra. Solo se guarda lo que pasa la señal y los dos jueces.
import type { AudioManifest } from "@euskera/schema";
import { foldedCer, judgesPass, type Equivalence } from "./cer";
import { CREDIT, clipFile, otherVoice, type AudioStore, type Judge, type Synthesizer, type Voice } from "./engines";
import { checkSignal } from "./signal";
import { decodeWav } from "./wav";

export type ClipRequest = { id: string; text: string; voice: Voice };
export type Attempt = { id: string; voice: Voice; seed: number; problems: string[] };
export type AudioResult = {
  clips: Record<string, { file: string; voice: Voice }>;
  generated: string[];
  reused: string[];
  rejected: Attempt[];
  failed: { id: string; text: string }[];
};
export type AudioOptions = { synth: Synthesizer; judges: [Judge, Judge]; store: AudioStore; equivalences?: Equivalence[]; seedsPerVoice?: number };

/** Pasos del filtro que aún no existen: el predictor de calidad espera a calibrarse en #2. */
export const PENDING_STEPS = ["calidad"];

export async function generateAudio(requests: ClipRequest[], o: AudioOptions): Promise<AudioResult> {
  const result: AudioResult = { clips: {}, generated: [], reused: [], rejected: [], failed: [] };
  const engine = o.synth.version;
  let pending: ClipRequest[] = [];
  for (const r of requests) {
    let hit: Voice | undefined;
    for (const v of [r.voice, otherVoice(r.voice)]) if (!hit && (await o.store.has(clipFile(r.text, v, engine)))) hit = v;
    if (hit) {
      const file = clipFile(r.text, hit, engine);
      result.clips[r.id] = { file, voice: hit };
      result.reused.push(file);
    } else pending.push(r);
  }

  const seeds = o.seedsPerVoice ?? 3;
  const plan = [false, true].flatMap((swap) => Array.from({ length: seeds }, (_, seed) => ({ swap, seed })));
  for (const { swap, seed } of plan) {
    if (!pending.length) break;
    const batch = pending.map((r) => ({ id: r.id, text: r.text, voice: swap ? otherVoice(r.voice) : r.voice, seed }));
    const wavs = await o.synth.synthesize(batch.map(({ text, voice, seed }) => ({ text, voice, seed })));
    const signals = batch.map((b, i) => {
      try { return checkSignal(decodeWav(wavs[i]), b.text); } catch (e) { return { problems: [`WAV ilegible: ${(e as Error).message}`] }; }
    });
    const heard = signals.map((s) => !s.problems.length);
    const toJudge = wavs.filter((_, i) => heard[i]);
    const transcripts = toJudge.length ? await Promise.all(o.judges.map((j) => j.transcribe(toJudge))) : [];
    if (transcripts.some((t) => t.length !== toJudge.length)) throw new Error("un juez no devolvió una transcripción por clip");
    const next: ClipRequest[] = [];
    let k = 0;
    for (const [i, b] of batch.entries()) {
      const problems = [...signals[i].problems];
      const judges = heard[i] ? o.judges.map((j, n) => ({ judge: j.name, text: transcripts[n][k], cer: foldedCer(b.text, transcripts[n][k], o.equivalences) })) : [];
      if (heard[i]) k++;
      if (heard[i] && !judgesPass(judges.map((j) => j.cer))) problems.push(`jueces: ${judges.map((j) => `${j.judge} ${j.cer.toFixed(3)}`).join(", ")}`);
      if (problems.length) {
        result.rejected.push({ id: b.id, voice: b.voice, seed: b.seed, problems });
        next.push(pending[i]);
        continue;
      }
      const file = clipFile(b.text, b.voice, engine);
      await o.store.put(file, wavs[i], { text: b.text, voice: b.voice, engine, seed: b.seed, signal: signals[i], judges, pending: PENDING_STEPS });
      result.clips[b.id] = { file, voice: b.voice };
      result.generated.push(file);
    }
    pending = next;
  }
  result.failed = pending.map(({ id, text }) => ({ id, text }));
  return result;
}

/** Manifiesto de audio del paquete. Nunca es publicable mientras falte un paso del filtro o el audio sea de relleno. */
export function audioManifest(result: AudioResult, synth: Synthesizer): AudioManifest {
  const voices = Object.fromEntries([...new Set(Object.values(result.clips).map((c) => c.voice))].sort().map((v) => [v, { credit: CREDIT }]));
  const clips = Object.fromEntries(Object.entries(result.clips).sort(([a], [b]) => a.localeCompare(b)));
  const publishable = !synth.placeholder && PENDING_STEPS.length === 0;
  return { engine: synth.version, placeholder: synth.placeholder, publishable, pending: PENDING_STEPS, voices, clips } as AudioManifest;
}
