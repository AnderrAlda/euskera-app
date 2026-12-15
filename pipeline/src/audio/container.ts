// Motor real (ADR 0004, «Dónde se genera el audio a escala»): la síntesis y los jueces corren en contenedores
// sin red, con el sistema de archivos de solo lectura, sin capacidades y con una sola carpeta escribible. Solo
// el orquestador (este proceso) tiene red. Las imágenes salen de evidencia/voz/. No se prueba en este servidor:
// corre en la VM del job de contenido (docs/audio.md).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Judge, SynthRequest, Synthesizer } from "./engines";

const hostUser = () => `${process.getuid?.() ?? 65534}:${process.getgid?.() ?? 65534}`;

/**
 * `docker run` aislado: lo único persistente que puede escribir es `work`, montada en /work (más un /tmp en
 * memoria, sin ejecución, que borra el `--rm`). Corre con el usuario del host para leer y escribir `work` (0700)
 * sin capacidades.
 */
export const sandboxArgs = (image: string, work: string, args: string[] = [], user = hostUser()) => [
  "run", "--rm", "--network", "none", "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
  "--user", user, "--pids-limit", "512", "--memory", "6g",
  "--tmpfs", "/tmp:rw,noexec,nosuid,size=512m", "-v", `${work}:/work:rw`, image, ...args,
];

/** Versión del motor = id de la imagen: si la imagen cambia, cambian los hashes y se regenera lo necesario. */
export function imageVersion(image: string): string {
  const r = spawnSync("docker", ["image", "inspect", "--format", "{{.Id}}", image], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`no encuentro la imagen ${image}: ${r.stderr.trim()}`);
  return `styletts2-eu@${r.stdout.trim()}`;
}

export type Run = (args: string[]) => void;
const docker: Run = (args) => {
  const r = spawnSync("docker", args, { stdio: "inherit", timeout: 6 * 60 * 60 * 1000 });
  if (r.status !== 0) throw new Error(`docker ${args.slice(0, 2).join(" ")} … terminó con ${r.status ?? r.signal}`);
};

function inWorkdir<T>(fn: (work: string) => T): T {
  const work = mkdtempSync(join(tmpdir(), "euskera-audio-"));
  try { return fn(work); } finally { rmSync(work, { recursive: true, force: true }); }
}

/** StyleTTS2-eu en su contenedor: lee /work/in.jsonl y escribe /work/<n>.wav (PCM 16 bits, un canal). */
export class ContainerSynthesizer implements Synthesizer {
  readonly placeholder = false;
  constructor(private image: string, readonly version = imageVersion(image), private run: Run = docker) {}
  async synthesize(batch: SynthRequest[]) {
    return inWorkdir((work) => {
      writeFileSync(join(work, "in.jsonl"), batch.map((r, i) => JSON.stringify({ ...r, out: `${i}.wav` })).join("\n") + "\n");
      this.run(sandboxArgs(this.image, work));
      return batch.map((_, i) => new Uint8Array(readFileSync(join(work, `${i}.wav`))));
    });
  }
}

/** Un juez ASR en el contenedor de los jueces: lee /work/<n>.wav y escribe /work/out.jsonl ({"text": ...} por línea). */
export class ContainerJudge implements Judge {
  constructor(readonly name: "whisper" | "wav2vec2", private image: string, private run: Run = docker) {}
  async transcribe(batch: Uint8Array[]) {
    if (!batch.length) return [];
    return inWorkdir((work) => {
      batch.forEach((wav, i) => writeFileSync(join(work, `${i}.wav`), wav));
      writeFileSync(join(work, "in.jsonl"), batch.map((_, i) => JSON.stringify({ wav: `${i}.wav` })).join("\n") + "\n");
      this.run(sandboxArgs(this.image, work, ["--judge", this.name]));
      const lines = readFileSync(join(work, "out.jsonl"), "utf8").split("\n").filter(Boolean);
      if (lines.length !== batch.length) throw new Error(`juez ${this.name}: ${lines.length} transcripciones para ${batch.length} clips`);
      return lines.map((l) => String(JSON.parse(l).text ?? ""));
    });
  }
}
