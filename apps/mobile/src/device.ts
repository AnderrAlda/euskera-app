// localStorage del dispositivo: en nativo lo instala expo-sqlite (ver app/_layout.tsx) y en web es el del
// navegador. El navegador puede negar el acceso (lanza SecurityError): entonces no hay almacenamiento.
export type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function deviceStorage(): KeyValue | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
