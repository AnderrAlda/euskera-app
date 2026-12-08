// Frontera del paquete de contenido: lo que llega (incluido en el binario o, más adelante, descargado)
// se valida con el esquema compartido antes de que lo vea ninguna pantalla.
import { Pack } from "@euskera/schema";

export type ParsedPack = { ok: true; pack: Pack } | { ok: false; error: string };

export function parsePack(raw: unknown): ParsedPack {
  const r = Pack.safeParse(raw);
  if (r.success) return { ok: true, pack: r.data };
  const first = r.error.issues[0];
  return { ok: false, error: `${first.path.join(".") || "(raíz)"}: ${first.message}` };
}
