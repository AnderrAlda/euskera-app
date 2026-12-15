// content:audio (fase 6, ADR 0004): compila content/, genera el audio que falte en el almacén, lo filtra y
// escribe en dist/ los paquetes con su manifiesto de audio y los clips que usan (dist/audio/<hash>.wav).
// El motor sale de AUDIO_ENGINE (ver audio/run.ts); el almacén es una carpeta (AUDIO_STORE, por defecto .audio-store/):
// lo que ya está no se vuelve a generar.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { packsWithAudio } from "./audio/run";
import { buildPacks, writeDist } from "./dist";

const { packs, store, placeholder } = await packsWithAudio(await buildPacks(), "content:audio");
const dist = writeDist(packs);
mkdirSync(join(dist, "audio"), { recursive: true });
for (const { pack } of packs) {
  for (const { file } of Object.values(pack.audio!.clips)) {
    if (!existsSync(join(dist, "audio", file))) copyFileSync(join(store.dir, file), join(dist, "audio", file));
  }
}
if (placeholder) console.log("content:audio: audio de relleno (motor falso); los paquetes no son publicables");
