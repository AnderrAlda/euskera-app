// Frontera con el disco: lee content/, compila y escribe dist/. Sale con 1 si una fase falla.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildPacks, root, writeDist } from "./dist";

const packs = await buildPacks();
writeDist(packs);

// La app lleva A1 dentro del binario para que la primera lección funcione sin red (ARCHITECTURE, publicación).
// La CI comprueba que esta copia coincide con el contenido: si cambia content/, hay que volver a compilar.
const bundled = join(root, "apps/mobile/src/course/packs");
for (const { level, pack } of packs.filter((p) => p.level === "A1")) {
  mkdirSync(bundled, { recursive: true });
  writeFileSync(join(bundled, `${level}.json`), JSON.stringify(pack, null, 2) + "\n");
  console.log(`content:build: ${level} incluido en la app -> apps/mobile/src/course/packs/${level}.json`);
}
