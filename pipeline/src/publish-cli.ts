// npm run content:publish: sube dist/ (lo escribe content:build) al bucket `packs` de Supabase Storage.
// Necesita SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el entorno; la clave nunca va al repositorio.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { publish, storageUpload } from "./publish";

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) {
  console.error("content:publish: faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}
const dist = join(resolve(dirname(fileURLToPath(import.meta.url)), "../.."), "dist");
try {
  for (const line of await publish(dist, storageUpload(url, key))) console.log(`content:publish: ${line}`);
} catch (e) {
  console.error(`content:publish: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
