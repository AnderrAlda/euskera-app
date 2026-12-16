// Empaqueta lo que usan las funciones edge de packages/core en supabase/functions/_shared/core.js (roadmap P49).
// Deno no resuelve los imports sin extensión de core: el paquete es el mismo código, ya resuelto.
// `node scripts/build-functions.mjs` lo escribe; `--check` falla si el que hay en el repo no está al día (CI).
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
export const OUT = `${root}supabase/functions/_shared/core.js`;
const EXPORTS = ["ELITE_TIER", "LEAGUE_RULES", "rankGroup", "settleGroup", "weekOf", "weeklyXp"];

export async function bundle() {
  const result = await build({
    stdin: { contents: `export { ${EXPORTS.join(", ")} } from "./packages/core/src/leagues.ts";\nexport { addDays } from "./packages/core/src/events.ts";\nexport { subscriptionChanges } from "./packages/core/src/premium.ts";`, resolveDir: root, loader: "ts" },
    bundle: true,
    format: "esm",
    platform: "neutral",
    mainFields: ["module", "main"],
    target: "es2022",
    write: false,
    legalComments: "none",
  });
  return `// Generado por scripts/build-functions.mjs desde packages/core. No editar a mano.\n${result.outputFiles[0].text}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = await bundle();
  if (process.argv.includes("--check")) {
    if (readFileSync(OUT, "utf8") !== code) {
      console.error("supabase/functions/_shared/core.js no está al día: node scripts/build-functions.mjs");
      process.exit(1);
    }
  } else writeFileSync(OUT, code);
}
