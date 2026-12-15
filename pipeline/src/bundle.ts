// El audio del paquete que viaja dentro de la app: cada clip es un recurso del binario, así suena sin red (P18).
// Metro solo empaqueta lo que se nombra con `require` literal, de ahí el módulo generado con un `require` por clip.

/** Código del módulo `apps/mobile/src/course/packs/audio.ts`: nombre del clip → recurso empaquetado. */
export function audioModule(files: string[]): string {
  const lines = [...new Set(files)].sort().map((f) => `  "${f}": require("../../../assets/audio/${f}"),`);
  return [
    "// Clips de audio del paquete incluido en la app. Lo escribe `npm run content:build`; no se edita a mano.",
    "export const clips: Readonly<Record<string, number>> = {",
    ...lines,
    "};",
    "",
  ].join("\n");
}
