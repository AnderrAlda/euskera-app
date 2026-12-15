// Fronteras del generador de audio (ADR 0004): motor de síntesis, jueces ASR y almacén de clips. El orquestador
// solo conoce estas interfaces; el motor real (contenedores sin red) y el almacén S3 se enchufan sin tocarlo.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodeWav, encodeWav } from "./wav";

export const VOICES = ["maider", "antton"] as const;
export type Voice = (typeof VOICES)[number];

export type SynthRequest = { text: string; voice: Voice; seed: number };
export interface Synthesizer {
  /** Versión del motor: entra en el hash de cada clip. */
  readonly version: string;
  /** Audio de relleno: nunca se publica. */
  readonly placeholder: boolean;
  /** Por lotes: el motor real carga el modelo una vez por lote. */
  synthesize(batch: SynthRequest[]): Promise<Uint8Array[]>;
}
export interface Judge {
  readonly name: string;
  transcribe(batch: Uint8Array[]): Promise<string[]>;
}
export interface AudioStore {
  has(file: string): Promise<boolean>;
  /** Guarda el clip aprobado y su informe del filtro. */
  put(file: string, wav: Uint8Array, report: unknown): Promise<void>;
}

/** Nombre del clip: hash de texto hablado + voz + versión del motor. La semilla no entra: es un intento más. */
export const clipFile = (text: string, voice: Voice, engine: string) =>
  `${createHash("sha256").update(JSON.stringify([text, voice, engine])).digest("hex")}.wav`;

/** La voz de un personaje (`eu-female-*`, `eu-male-*`) en el motor; sin personaje, Maider. */
export const engineVoice = (characterVoice?: string): Voice => (characterVoice?.startsWith("eu-male") ? "antton" : "maider");
export const otherVoice = (v: Voice): Voice => (v === "maider" ? "antton" : "maider");

/** Atribución de las voces (ADR 0004, «Atribución»): va en el manifiesto y la lee la pantalla de créditos. */
export const CREDIT =
  "Las voces de la app son síntesis generada por nosotros con StyleTTS2-eu, de Aholab (HiTZ, Universidad del País Vasco), " +
  "con licencia Apache-2.0 (https://www.apache.org/licenses/LICENSE-2.0). El modelo se entrenó con el corpus «HiTZ-Aholab " +
  "speech synthesis dataset in Basque» (Navas, Hernaez, Saratxaga et al.), con licencia CC BY 4.0 " +
  "(https://creativecommons.org/licenses/by/4.0/), https://doi.org/10.5281/zenodo.17952596. El audio no son grabaciones " +
  "de las personas del corpus.";

/**
 * Motor falso: un tono con la duración de una frase dicha a 13 caracteres por segundo, con el texto dentro del
 * WAV para que el juez falso lo «oiga». Es audio de relleno marcado como tal (`placeholder`). `sabotage` deja
 * estropear un intento concreto en las pruebas.
 */
export class FakeSynthesizer implements Synthesizer {
  readonly version = "falso-1";
  readonly placeholder = true;
  calls: SynthRequest[] = [];
  constructor(private sabotage?: (r: SynthRequest) => "saturar" | "mudo" | undefined) {}

  async synthesize(batch: SynthRequest[]) {
    this.calls.push(...batch);
    return batch.map((r) => {
      const rate = 16000, pad = Math.round(0.2 * rate);
      const letters = (r.text.match(/\p{L}/gu) ?? []).length;
      const voiced = Math.max(1, Math.round((letters / 13) * rate));
      const samples = new Int16Array(pad + voiced + pad);
      const how = this.sabotage?.(r);
      const hz = r.voice === "maider" ? 220 : 130;
      const amp = how === "saturar" ? 32767 : how === "mudo" ? 0 : 9000;
      for (let i = 0; i < voiced; i++) {
        const s = amp * Math.sin((2 * Math.PI * hz * i) / rate) * (how === "saturar" ? 4 : 1);
        samples[pad + i] = Math.max(-32768, Math.min(32767, Math.round(s)));
      }
      return encodeWav({ rate, samples }, r.text);
    });
  }
}

/** Juez falso: devuelve el texto que el motor falso dejó en el WAV. */
export class FakeJudge implements Judge {
  constructor(readonly name: string, private mishear?: (text: string) => string | undefined) {}
  async transcribe(batch: Uint8Array[]) {
    return batch.map((wav) => {
      const text = decodeWav(wav).text ?? "";
      return this.mishear?.(text) ?? text;
    });
  }
}

export class MemoryStore implements AudioStore {
  readonly clips = new Map<string, { wav: Uint8Array; report: unknown }>();
  async has(file: string) { return this.clips.has(file); }
  async put(file: string, wav: Uint8Array, report: unknown) { this.clips.set(file, { wav, report }); }
}

/** Almacén en una carpeta local: `<hash>.wav` y su informe `<hash>.json`. El WAV se escribe el último y de golpe
 * (temporal + rename): un corte a medias nunca deja un clip truncado que cuente como hecho. */
export class DirStore implements AudioStore {
  constructor(readonly dir: string) { mkdirSync(dir, { recursive: true }); }
  async has(file: string) { return existsSync(join(this.dir, file)); }
  async put(file: string, wav: Uint8Array, report: unknown) {
    writeFileSync(join(this.dir, file.replace(/\.wav$/, ".json")), JSON.stringify(report, null, 2) + "\n");
    const tmp = join(this.dir, `.${file}.${process.pid}.tmp`);
    writeFileSync(tmp, wav);
    renameSync(tmp, join(this.dir, file));
  }
}
