// Audio del ADR 0004: síntesis con StyleTTS2-eu en un contenedor aislado (sin red, solo lectura, sin
// capacidades) y filtro automático con dos jueces ASR en el host. Solo se genera lo que falta en el manifiesto.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hashOf } from "./unit.ts";

const ROOT = new URL("../..", import.meta.url).pathname;
const AUDIO = join(ROOT, "pipeline/audio");
const STORE = join(ROOT, ".cache/audio");          // WAV por hash; no se versiona
const PY = join(ROOT, ".cache/pipeline-venv/bin/python");
const IMAGE = "euskera-styletts2:a1ac47f-256069a"; // commit del código y revisión de los pesos
const ENGINE = "styletts2-eu@256069a";
const VOICES = ["antton", "maider"] as const;
type Voice = (typeof VOICES)[number];

export type Attempt = { voice: Voice; seed: number; fallos: string[]; juez1: string; cer1: number; juez2: string; cer2: number };
export type Clip = { text: string; hash: string; voice: Voice; seed: number; attempts: Attempt[] };
export type Manifest = Record<string, Clip | { text: string; failed: true; attempts: Attempt[] }>;

// Tres semillas con la voz preferida y después la otra voz (ADR 0004).
const plan = (pref: Voice) => {
  const other = VOICES.find((v) => v !== pref)!;
  return [[pref, 1], [pref, 2], [pref, 3], [other, 1]] as const;
};
const clipHash = (text: string, voice: Voice, seed: number) => hashOf([ENGINE, text, voice, seed]);
const wav = (h: string) => join(STORE, `${h}.wav`);

function phonemes(texts: string[], cachePath: string): Record<string, string> {
  const cache: Record<string, string> = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : {};
  const missing = texts.filter((t) => !(t in cache));
  if (missing.length) {
    const dir = mkdtempSync(join(tmpdir(), "phon-"));
    writeFileSync(join(dir, "in.json"), JSON.stringify(missing));
    // Lo fonetizado se guarda aunque el fonetizador falle a mitad: la próxima ejecución solo pide lo que falta.
    const r = spawnSync(PY, ["-I", join(AUDIO, "phon.py"), join(dir, "in.json"), join(dir, "out.json")], { stdio: "inherit" });
    if (existsSync(join(dir, "out.json"))) Object.assign(cache, JSON.parse(readFileSync(join(dir, "out.json"), "utf8")));
    writeFileSync(cachePath, JSON.stringify(cache, null, 1) + "\n");
    if (r.status !== 0) throw new Error(`el fonetizador de Aholab falló; ${missing.filter((t) => !(t in cache)).length} textos sin fonetizar`);
  }
  return cache;
}

function ensureImage() {
  if (spawnSync("docker", ["image", "inspect", IMAGE], { stdio: "ignore" }).status === 0) return;
  console.log(`== Construyendo ${IMAGE} (una vez; descarga código y pesos con red, sin deserializarlos)`);
  execFileSync("docker", ["build", "--platform", "linux/amd64", "-t", IMAGE, AUDIO], { stdio: "inherit" });
}

function synthesize(jobs: { out: string; phonemes: string; voice: Voice; seed: number }[]) {
  const dir = mkdtempSync(join(tmpdir(), "synth-"));
  writeFileSync(join(dir, "jobs.json"), JSON.stringify(jobs));
  mkdirSync(STORE, { recursive: true });
  execFileSync("docker", ["run", "--rm", "--platform", "linux/amd64", "--network", "none", "--read-only",
    "--tmpfs", "/tmp:rw,size=1g", "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--pids-limit", "256",
    "--memory", "6g", "-v", `${dir}:/in:ro`, "-v", `${STORE}:/out:rw`, IMAGE], { stdio: "inherit" });
}

function judge(jobs: { wav: string; ref: string }[]): { fallos: string[]; juez1: string; cer1: number; juez2: string; cer2: number }[] {
  const dir = mkdtempSync(join(tmpdir(), "judge-"));
  writeFileSync(join(dir, "jobs.json"), JSON.stringify(jobs));
  execFileSync(PY, [join(AUDIO, "judge.py"), join(dir, "jobs.json"), join(dir, "out.json")],
    { stdio: "inherit", cwd: AUDIO, env: { ...process.env, HF_HUB_DISABLE_TELEMETRY: "1" } });
  return JSON.parse(readFileSync(join(dir, "out.json"), "utf8"));
}

// Devuelve el manifiesto actualizado. Una frase sin clip válido tras todos los intentos queda como failed.
export function buildAudio(sentences: { id: string; text: string }[], manifestPath: string, phonemesPath: string): Manifest {
  const old: Manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
  const manifest: Manifest = {};
  const pending: { id: string; text: string; tries: (readonly [Voice, number])[]; attempts: Attempt[] }[] = [];
  sentences.forEach(({ id, text }, i) => {
    const prev = old[id];
    if (prev && prev.text === text && !("failed" in prev) && existsSync(wav(prev.hash))) { manifest[id] = prev; return; }
    // Si el clip aprobado se perdió (otra máquina), se reintenta primero con la misma voz y semilla.
    const tries = plan(VOICES[i % 2]!);
    const first = prev && prev.text === text && !("failed" in prev) ? [[prev.voice, prev.seed] as const] : [];
    pending.push({ id, text, tries: [...first, ...tries.filter(([v, s]) => !first.some(([fv, fs]) => fv === v && fs === s))], attempts: [] });
  });
  if (!pending.length) return manifest;

  ensureImage();
  const ph = phonemes(pending.map((p) => p.text), phonemesPath);
  for (let round = 0; pending.some((p) => p.tries[round]); round++) {
    const batch = pending.filter((p) => p.tries[round] && !(p.id in manifest));
    if (!batch.length) break;
    console.log(`== Audio, ronda ${round + 1}: ${batch.length} clips`);
    const jobs = batch.map((p) => { const [voice, seed] = p.tries[round]!; return { p, voice, seed, hash: clipHash(p.text, voice, seed) }; });
    synthesize(jobs.filter((j) => !existsSync(wav(j.hash))).map((j) => ({ out: `${j.hash}.wav`, phonemes: ph[j.p.text]!, voice: j.voice, seed: j.seed })));
    const verdicts = judge(jobs.map((j) => ({ wav: wav(j.hash), ref: j.p.text })));
    jobs.forEach((j, k) => {
      const v = verdicts[k]!;
      j.p.attempts.push({ voice: j.voice, seed: j.seed, fallos: v.fallos, juez1: v.juez1, cer1: v.cer1, juez2: v.juez2, cer2: v.cer2 });
      if (!v.fallos.length) manifest[j.p.id] = { text: j.p.text, hash: j.hash, voice: j.voice, seed: j.seed, attempts: j.p.attempts };
    });
  }
  for (const p of pending) if (!(p.id in manifest)) manifest[p.id] = { text: p.text, failed: true, attempts: p.attempts };
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + "\n");
  return manifest;
}

export const clipPath = wav;
