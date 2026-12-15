import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CACHE, publish, storageUpload, type Upload } from "./publish";

// El A1 de la app trae audio de relleno (P18), que no se publica; aquí hace de paquete sin audio, como el de content:build en dist/.
const a1 = JSON.parse(readFileSync(join(__dirname, "../../apps/mobile/src/course/packs/A1.json"), "utf8"));
delete a1.audio;

function dist(manifest: unknown, files: Record<string, unknown>) {
  const dir = mkdtempSync(join(tmpdir(), "euskera-dist-"));
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
  for (const [f, body] of Object.entries(files)) {
    mkdirSync(join(dir, f.split("/")[0]), { recursive: true });
    writeFileSync(join(dir, f), JSON.stringify(body));
  }
  return dir;
}
function recorder(result: "created" | "exists" = "created") {
  const calls: { path: string; upsert: boolean; cacheControl: number }[] = [];
  const upload: Upload = async (path, _body, opts) => (calls.push({ path, ...opts }), result);
  return { calls, upload };
}
const file = `A1/${a1.version}.json`;
const manifest = { A1: { version: a1.version, file } };

describe("publish", () => {
  it("sube el paquete inmutable y después el manifiesto", async () => {
    const { calls, upload } = recorder();
    const log = await publish(dist(manifest, { [file]: a1 }), upload);
    expect(calls).toEqual([
      { path: file, upsert: false, cacheControl: CACHE.pack },
      { path: "manifest.json", upsert: true, cacheControl: CACHE.manifest },
    ]);
    expect(log).toEqual([`${file} publicado`, "manifest.json publicado"]);
  });

  it("volver a publicar la misma versión no es un error", async () => {
    const log = await publish(dist(manifest, { [file]: a1 }), recorder("exists").upload);
    expect(log[0]).toBe(`${file} ya estaba publicado`);
  });

  it("no sube nada si el paquete no es el que anuncia el manifiesto", async () => {
    const cases = [
      dist(manifest, { [file]: { ...a1, version: "000000000000" } }),
      dist({ A1: { version: a1.version, file: "../x.json" } }, { [file]: a1 }),
      dist({ Z9: { version: a1.version, file } }, { [file]: a1 }),
      dist(manifest, { [file]: { version: a1.version } }),
    ];
    for (const d of cases) {
      const { calls, upload } = recorder();
      await expect(publish(d, upload)).rejects.toThrow();
      expect(calls).toEqual([]);
    }
  });
});

describe("publish con audio", () => {
  it("no sube nada si el audio del paquete no es publicable (relleno o filtro sin terminar, ADR 0004)", async () => {
    const audio = { engine: "falso-1", placeholder: true, publishable: false, pending: ["calidad"], voices: {}, clips: {} };
    const { calls, upload } = recorder();
    await expect(publish(dist(manifest, { [file]: { ...a1, audio } }), upload)).rejects.toThrow(/no es publicable/);
    expect(calls).toEqual([]);
  });
});

describe("storageUpload", () => {
  const fake = (status: number, text = "") => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => (seen.push({ url, init }), new Response(text, { status }))) as typeof fetch;
    return { seen, fetchFn };
  };

  it("llama a la API de Storage con la clave y las cabeceras de caché", async () => {
    const { seen, fetchFn } = fake(200);
    expect(await storageUpload("http://127.0.0.1:54321/", "k", fetchFn)("A1/abc.json", "{}", { upsert: false, cacheControl: 60 })).toBe("created");
    expect(seen[0].url).toBe("http://127.0.0.1:54321/storage/v1/object/packs/A1/abc.json");
    expect(seen[0].init.headers).toMatchObject({ authorization: "Bearer k", "x-upsert": "false", "cache-control": "max-age=60" });
  });

  it("un paquete que ya existe cuenta como publicado; otros fallos se cuentan", async () => {
    expect(await storageUpload("u", "k", fake(409).fetchFn)("p", "{}", { upsert: false, cacheControl: 1 })).toBe("exists");
    expect(await storageUpload("u", "k", fake(400, '{"statusCode":"409","error":"Duplicate"}').fetchFn)("p", "{}", { upsert: false, cacheControl: 1 })).toBe("exists");
    await expect(storageUpload("u", "k", fake(403, "denied").fetchFn)("p", "{}", { upsert: false, cacheControl: 1 })).rejects.toThrow("403");
    await expect(storageUpload("u", "k", fake(409).fetchFn)("p", "{}", { upsert: true, cacheControl: 1 })).rejects.toThrow("409");
  });
});
