// Publicación (roadmap P46): sube dist/ a Supabase Storage. Primero cada paquete en `<nivel>/<versión>.json`,
// que no cambia nunca, y al final `manifest.json`, para que el manifiesto no apunte nunca a algo que aún no está.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Cefr, Pack } from "@euskera/schema";

export const BUCKET = "packs";
/** Un paquete publicado es inmutable; el manifiesto cambia con cada publicación y se cachea poco. */
export const CACHE = { pack: 31536000, manifest: 60 };

export type UploadResult = "created" | "exists";
export type Upload = (path: string, body: string, opts: { upsert: boolean; cacheControl: number }) => Promise<UploadResult>;

export async function publish(dist: string, upload: Upload): Promise<string[]> {
  const raw = readFileSync(join(dist, "manifest.json"), "utf8");
  const manifest = JSON.parse(raw) as Record<string, { version: string; file: string }>;
  // Todo se comprueba antes de subir nada: un paquete que no vale no deja medio publicado el resto.
  const checked = Object.entries(manifest).map(([level, { version, file }]) => {
    const expected = `${Cefr.parse(level)}/${version}.json`;
    if (file !== expected) throw new Error(`manifest.json: ${level} apunta a ${file}, se espera ${expected}`);
    const body = readFileSync(join(dist, file), "utf8");
    const pack = Pack.parse(JSON.parse(body));
    if (pack.version !== version) throw new Error(`${file}: lleva la versión ${pack.version}, no ${version}`);
    if (pack.audio && !pack.audio.publishable) {
      throw new Error(`${file}: su audio no es publicable (${pack.audio.placeholder ? "audio de relleno" : `falta ${pack.audio.pending.join(", ")}`})`);
    }
    return { file, body };
  });
  const log: string[] = [];
  for (const { file, body } of checked) {
    const r = await upload(file, body, { upsert: false, cacheControl: CACHE.pack });
    log.push(`${file} ${r === "created" ? "publicado" : "ya estaba publicado"}`);
  }
  await upload("manifest.json", raw, { upsert: true, cacheControl: CACHE.manifest });
  log.push("manifest.json publicado");
  return log;
}

/** Sube a Storage por su API REST con la clave de servicio (solo en la CI o en local, nunca en la app). */
export function storageUpload(url: string, key: string, fetchFn: typeof fetch = fetch): Upload {
  return async (path, body, { upsert, cacheControl }) => {
    const res = await fetchFn(`${url.replace(/\/+$/, "")}/storage/v1/object/${BUCKET}/${path}`, {
      method: "POST",
      headers: {
        apikey: key,
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        "cache-control": `max-age=${cacheControl}`,
        "x-upsert": String(upsert),
      },
      body,
    });
    if (res.ok) return "created";
    const text = await res.text();
    // Storage responde 409 (o 400 con statusCode "409") si el objeto ya existe y no se pidió sobrescribir.
    if (!upsert && (res.status === 409 || /"statusCode":"409"|Duplicate|already exists/i.test(text))) return "exists";
    throw new Error(`Storage ${res.status} al subir ${path}: ${text.slice(0, 200)}`);
  };
}
