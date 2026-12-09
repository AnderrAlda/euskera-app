// Paquetes publicados (roadmap P46). El pipeline sube cada paquete a `<base>/<nivel>/<versión>.json`, que no
// cambia nunca, y al final `<base>/manifest.json` con la versión vigente de cada nivel. Al abrirse, la app lee
// el manifiesto, descarga en segundo plano lo que no tenga, lo valida con el esquema y lo guarda en el
// dispositivo para usarlo sin red. Cualquier fallo (sin red, 404, paquete roto) deja el paquete que había.
import { Cefr, type Pack } from "@euskera/schema";
import { useState, useSyncExternalStore } from "react";
import { deviceStorage, type KeyValue } from "../device";
import { bundled } from "./bundled";
import { parsePack } from "./pack";

export type Manifest = Partial<Record<Cefr, { version: string }>>;
type Packs = Partial<Record<Cefr, Pack>>;
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

// La versión es un hash del contenido (pipeline/src/compile.ts) y forma parte de la URL: nada más que hex.
const VERSION = /^[0-9a-f]{1,64}$/;

/** Las entradas que no entiende (un nivel que esta app no conoce, una versión rara) se ignoran sin más. */
export function parseManifest(raw: unknown): Manifest | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const out: Manifest = {};
  for (const [level, entry] of Object.entries(raw)) {
    const version = (entry as { version?: unknown } | null)?.version;
    const l = Cefr.safeParse(level);
    if (l.success && typeof version === "string" && VERSION.test(version)) out[l.data] = { version };
  }
  return out;
}

// Lo descargado se guarda con la versión incluida en la app sobre la que se descargó (`base`): si llega un
// binario nuevo con otro paquete incluido, lo descargado con el anterior ya no vale.
type Cached = { base: string | null; pack: unknown };
const key = (level: Cefr) => `euskera.pack.${level}.v1`;

function readCached(storage: KeyValue | undefined, level: Cefr, base: string | null): Pack | undefined {
  try {
    const c = JSON.parse(storage?.getItem(key(level)) ?? "null") as Cached | null;
    if (c?.base !== base) return undefined;
    const p = parsePack(c.pack);
    return p.ok ? p.pack : undefined;
  } catch {
    return undefined;
  }
}

async function getJson(fetchFn: Fetch, url: string, init?: RequestInit): Promise<unknown> {
  try {
    const res = await fetchFn(url, init);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export function createPackStore({ bundled, storage }: { bundled: Packs; storage: KeyValue | undefined }) {
  const baseOf = (level: Cefr) => bundled[level]?.version ?? null;
  // Se lee la caché al primer uso, no al importar: en nativo, localStorage lo instala app/_layout.tsx.
  let loaded: Packs | null = null;
  const all = (): Packs => {
    if (loaded) return loaded;
    loaded = {};
    for (const level of Cefr.options) {
      const p = readCached(storage, level, baseOf(level)) ?? bundled[level];
      if (p) loaded[level] = p;
    }
    return loaded;
  };
  const listeners = new Set<() => void>();
  const set = (level: Cefr, pack: Pack) => {
    loaded = { ...all(), [level]: pack };
  };

  async function run(base: string, fetchFn: Fetch): Promise<Cefr[]> {
    // El manifiesto es lo único que cambia en el servidor: se pide sin caché.
    const manifest = parseManifest(await getJson(fetchFn, `${base}/manifest.json`, { cache: "no-cache" }));
    const changed: Cefr[] = [];
    for (const [level, { version }] of Object.entries(manifest ?? {}) as [Cefr, { version: string }][]) {
      if (all()[level]?.version === version) continue;
      const included = bundled[level];
      if (included?.version === version) {
        try {
          storage?.removeItem(key(level));
        } catch {
          try {
            storage?.setItem(key(level), "null"); // si tampoco se puede, al reabrir vuelve lo descargado hasta el siguiente manifiesto
          } catch {}
        }
        set(level, included);
        changed.push(level);
        continue;
      }
      const p = parsePack(await getJson(fetchFn, `${base}/${level}/${version}.json`));
      if (!p.ok || p.pack.version !== version) continue;
      try {
        storage?.setItem(key(level), JSON.stringify({ base: baseOf(level), pack: p.pack } satisfies Cached));
      } catch {
        // sin espacio o sin permiso: la versión nueva vale para esta sesión
      }
      set(level, p.pack);
      changed.push(level);
    }
    if (changed.length) for (const l of listeners) l();
    return changed;
  }
  // Una sola consulta a la vez: dos aperturas seguidas comparten la misma y ninguna pisa a la otra.
  let inflight: Promise<Cefr[]> | null = null;

  return {
    get: (level: Cefr): Pack | undefined => all()[level],
    /** El paquete incluido en la app: lo que pinta la exportación web estática antes de hidratar. */
    bundled: (level: Cefr): Pack | undefined => bundled[level],
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Pone al día los paquetes con el manifiesto de `base`. Devuelve los niveles que cambiaron. */
    refresh(base: string, fetchFn: Fetch = fetch): Promise<Cefr[]> {
      inflight ??= run(base, fetchFn).finally(() => {
        inflight = null;
      });
      return inflight;
    },
  };
}

export const packs = createPackStore({ bundled: bundled.ok ? { A1: bundled.pack } : {}, storage: deviceStorage() });

const noSubscribe = () => () => {};
/** false mientras la web estática hidrata (se pinta lo del servidor), true después y siempre en nativo. */
const useHydrated = () => useSyncExternalStore(noSubscribe, () => true, () => false);

/** El paquete vigente de un nivel; la pantalla se vuelve a pintar cuando llega uno nuevo. */
export function usePack(level: Cefr = "A1"): Pack | undefined {
  return useSyncExternalStore(packs.subscribe, () => packs.get(level), () => packs.bundled(level));
}

/**
 * Como usePack, pero se queda con el primer paquete que ve tras hidratar: una lección empezada no cambia de
 * paquete a mitad. Durante la hidratación web devuelve el incluido y no lo fija.
 */
export function usePinnedPack(level: Cefr = "A1"): Pack | undefined {
  const live = usePack(level);
  const hydrated = useHydrated();
  const [pinned, setPinned] = useState<Pack | undefined>(undefined);
  if (hydrated && !pinned && live) setPinned(live);
  return pinned ?? live;
}
