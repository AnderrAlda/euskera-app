import type { Pack } from "@euskera/schema";
import { beforeEach, describe, expect, it } from "vitest";
import a1 from "./packs/A1.json";
import { parsePack } from "./pack";
import { createPackStore, parseManifest } from "./updates";

class MemoryStorage {
  data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
  removeItem = (k: string) => void this.data.delete(k);
}

const BASE = "https://cdn.test/packs";
const parsed = parsePack(a1);
if (!parsed.ok) throw new Error(parsed.error);
const bundledA1 = parsed.pack;
const v2: Pack = { ...structuredClone(bundledA1), version: "bbbbbbbbbbbb" };
v2.units[0].title = "Unidad publicada";

/** Un servidor de mentira: ruta → cuerpo JSON (o un fallo de red si no está). */
function server(files: Record<string, unknown>) {
  const asked: string[] = [];
  const fetchFn = async (url: string) => {
    asked.push(url);
    if (!(url in files)) throw new TypeError("Network request failed");
    const body = files[url];
    return { ok: body !== 404, json: async () => body } as Response;
  };
  return { fetchFn, asked };
}
const manifest = (version: string) => ({ A1: { version, file: `A1/${version}.json` } });

describe("parseManifest", () => {
  it("acepta el manifiesto que escribe el pipeline", () => {
    expect(parseManifest(manifest("abc123def456"))).toEqual({ A1: { version: "abc123def456" } });
  });

  it("ignora versiones que no son un hash (no se usan para construir rutas raras) y niveles que no conoce", () => {
    // Un nivel nuevo en el manifiesto no debe impedir que una app antigua actualice los que sí conoce.
    expect(parseManifest({ A1: { version: "../../x" }, A2: { version: "abc" } })).toEqual({ A2: { version: "abc" } });
    expect(parseManifest({ C1: { version: "abc" }, A1: { version: "def" } })).toEqual({ A1: { version: "def" } });
    expect(parseManifest("hola")).toBeNull();
    expect(parseManifest([])).toBeNull();
    expect(parseManifest(null)).toBeNull();
  });
});

describe("createPackStore", () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
  });
  const store = () => createPackStore({ bundled: { A1: bundledA1 }, storage });

  it("sin nada descargado usa el paquete incluido", () => {
    expect(store().get("A1")?.version).toBe(bundledA1.version);
  });

  it("descarga una versión nueva, la valida, avisa y la usa", async () => {
    const s = store();
    const { fetchFn, asked } = server({ [`${BASE}/manifest.json`]: manifest(v2.version), [`${BASE}/A1/${v2.version}.json`]: v2 });
    let notified = 0;
    s.subscribe(() => notified++);
    expect(await s.refresh(BASE, fetchFn)).toEqual(["A1"]);
    expect(asked).toEqual([`${BASE}/manifest.json`, `${BASE}/A1/${v2.version}.json`]);
    expect(s.get("A1")?.units[0].title).toBe("Unidad publicada");
    expect(notified).toBe(1);
  });

  it("lo descargado sobrevive a reabrir la app sin red", async () => {
    await store().refresh(BASE, server({ [`${BASE}/manifest.json`]: manifest(v2.version), [`${BASE}/A1/${v2.version}.json`]: v2 }).fetchFn);
    const reopened = store();
    expect(reopened.get("A1")?.version).toBe(v2.version);
    expect(await reopened.refresh(BASE, server({}).fetchFn)).toEqual([]);
    expect(reopened.get("A1")?.version).toBe(v2.version);
  });

  it("no vuelve a descargar la versión que ya tiene", async () => {
    const s = store();
    const { fetchFn, asked } = server({ [`${BASE}/manifest.json`]: manifest(bundledA1.version) });
    expect(await s.refresh(BASE, fetchFn)).toEqual([]);
    expect(asked).toEqual([`${BASE}/manifest.json`]);
  });

  it("si el manifiesto vuelve a la versión incluida, olvida lo descargado", async () => {
    const s = store();
    await s.refresh(BASE, server({ [`${BASE}/manifest.json`]: manifest(v2.version), [`${BASE}/A1/${v2.version}.json`]: v2 }).fetchFn);
    expect(await s.refresh(BASE, server({ [`${BASE}/manifest.json`]: manifest(bundledA1.version) }).fetchFn)).toEqual(["A1"]);
    expect(s.get("A1")?.version).toBe(bundledA1.version);
    expect(store().get("A1")?.version).toBe(bundledA1.version);
  });

  it("descarta un paquete roto o con otra versión de la anunciada", async () => {
    const broken = structuredClone(v2) as { units: { lessons: unknown[] }[] };
    broken.units[0].lessons = [];
    const other = { ...v2, version: "cccccccccccc" };
    for (const body of [broken, other, 404, "no es json"]) {
      const s = store();
      const files = { [`${BASE}/manifest.json`]: manifest(v2.version), [`${BASE}/A1/${v2.version}.json`]: body };
      expect(await s.refresh(BASE, server(files).fetchFn)).toEqual([]);
      expect(s.get("A1")?.version).toBe(bundledA1.version);
    }
    expect(storage.data.size).toBe(0);
  });

  it("sin red o con un manifiesto roto no cambia nada", async () => {
    const s = store();
    expect(await s.refresh(BASE, server({}).fetchFn)).toEqual([]);
    expect(await s.refresh(BASE, server({ [`${BASE}/manifest.json`]: 404 }).fetchFn)).toEqual([]);
    expect(await s.refresh(BASE, server({ [`${BASE}/manifest.json`]: { A1: "x" } }).fetchFn)).toEqual([]);
    expect(s.get("A1")?.version).toBe(bundledA1.version);
  });

  it("una app nueva con otro paquete incluido ignora lo descargado con la app anterior", async () => {
    await store().refresh(BASE, server({ [`${BASE}/manifest.json`]: manifest(v2.version), [`${BASE}/A1/${v2.version}.json`]: v2 }).fetchFn);
    const newBinary = { ...bundledA1, version: "dddddddddddd" };
    expect(createPackStore({ bundled: { A1: newBinary }, storage }).get("A1")?.version).toBe("dddddddddddd");
  });

  it("ignora una caché corrupta", () => {
    storage.setItem("euskera.pack.A1.v1", "{");
    expect(store().get("A1")?.version).toBe(bundledA1.version);
    storage.setItem("euskera.pack.A1.v1", JSON.stringify({ base: bundledA1.version, pack: { version: "x" } }));
    expect(store().get("A1")?.version).toBe(bundledA1.version);
  });

  it("descarga también un nivel que no viene incluido", async () => {
    const a2: Pack = { ...v2, version: "eeeeeeeeeeee" };
    const s = store();
    const files = { [`${BASE}/manifest.json`]: { A2: { version: a2.version } }, [`${BASE}/A2/${a2.version}.json`]: a2 };
    expect(await s.refresh(BASE, server(files).fetchFn)).toEqual(["A2"]);
    expect(s.get("A2")?.version).toBe(a2.version);
    expect(store().get("A2")?.version).toBe(a2.version);
  });

  it("dos aperturas a la vez comparten la misma consulta", async () => {
    const s = store();
    const { fetchFn, asked } = server({ [`${BASE}/manifest.json`]: manifest(v2.version), [`${BASE}/A1/${v2.version}.json`]: v2 });
    let notified = 0;
    s.subscribe(() => notified++);
    const [a, b] = await Promise.all([s.refresh(BASE, fetchFn), s.refresh(BASE, fetchFn)]);
    expect(a).toEqual(["A1"]);
    expect(b).toEqual(["A1"]);
    expect(asked).toHaveLength(2);
    expect(notified).toBe(1);
  });

  it("si no puede borrar lo descargado al volver a la versión incluida, no lo vuelve a usar al reabrir", async () => {
    await store().refresh(BASE, server({ [`${BASE}/manifest.json`]: manifest(v2.version), [`${BASE}/A1/${v2.version}.json`]: v2 }).fetchFn);
    storage.removeItem = () => {
      throw new Error("no");
    };
    await store().refresh(BASE, server({ [`${BASE}/manifest.json`]: manifest(bundledA1.version) }).fetchFn);
    expect(store().get("A1")?.version).toBe(bundledA1.version);
  });

  it("si el dispositivo no deja guardar, la versión nueva vale para esta sesión", async () => {
    const full = { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: () => {} };
    const s = createPackStore({ bundled: { A1: bundledA1 }, storage: full });
    const files = { [`${BASE}/manifest.json`]: manifest(v2.version), [`${BASE}/A1/${v2.version}.json`]: v2 };
    expect(await s.refresh(BASE, server(files).fetchFn)).toEqual(["A1"]);
    expect(s.get("A1")?.version).toBe(v2.version);
  });
});
