// Frontera con el disco: lee content/, compila y escribe dist/. Sale con 1 si una fase falla.
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { packsWithAudio } from "./audio/run";
import { audioModule } from "./bundle";
import { buildPacks, root, writeDist } from "./dist";

const packs = await buildPacks();

// La app lleva A1 dentro del binario, con su audio, para que la primera lección funcione sin red (ARCHITECTURE, publicación; P18).
// La CI comprueba que esta copia coincide con el contenido: si cambia content/, hay que volver a compilar.
// El audio sale del motor de AUDIO_ENGINE (por defecto el falso: audio de relleno, determinista).
const bundled = join(root, "apps/mobile/src/course/packs");
const assets = join(root, "apps/mobile/assets/audio");
const withAudio = await packsWithAudio(packs.filter((p) => p.level === "A1"), "content:build");
// dist/ va sin audio: el de relleno no se publica. Con otra versión que la del incluido, la app que lo descargue
// sigue usando los clips del binario para las frases que no cambian (apps/mobile/src/audio/clips.ts).
writeDist(packs);
for (const { level, pack } of withAudio.packs) {
  mkdirSync(bundled, { recursive: true });
  writeFileSync(join(bundled, `${level}.json`), JSON.stringify(pack, null, 2) + "\n");
  console.log(`content:build: ${level} incluido en la app -> apps/mobile/src/course/packs/${level}.json`);
}
const files = withAudio.packs.flatMap(({ pack }) => Object.values(pack.audio!.clips).map((c) => c.file));
rmSync(assets, { recursive: true, force: true });
mkdirSync(assets, { recursive: true });
for (const f of new Set(files)) copyFileSync(join(withAudio.store.dir, f), join(assets, f));
writeFileSync(join(bundled, "audio.ts"), audioModule(files));
console.log(`content:build: ${readdirSync(assets).length} clips de audio -> apps/mobile/assets/audio/`);
