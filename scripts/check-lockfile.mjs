#!/usr/bin/env node
// Falla si package-lock.json perdió dependencias opcionales por plataforma (bug de npm, npm/cli#4828).
// Pasa al modificar un lockfile existente con `npm i <paquete>` o `npm un`: desaparecen, por ejemplo,
// los binarios de rolldown y vitest deja de arrancar en local y en la CI de Linux.
import { readFileSync } from "node:fs";

const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"));
const present = new Set(Object.keys(lock.packages).map((k) => k.replace(/^.*node_modules\//, "")));
const missing = Object.entries(lock.packages).flatMap(([path, p]) =>
  Object.keys(p.optionalDependencies ?? {}).filter((d) => !present.has(d)).map((d) => `${path || "(raíz)"} -> ${d}`));

if (missing.length) {
  console.error(`package-lock.json no tiene ${missing.length} dependencias opcionales, por ejemplo:\n  ${missing.slice(0, 5).join("\n  ")}`);
  console.error("Regenera el lockfile desde cero: rm -rf node_modules */*/node_modules package-lock.json && npm i");
  process.exit(1);
}
