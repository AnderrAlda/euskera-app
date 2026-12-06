// Informe legible de una ejecución: qué pasó, qué falló y por qué.
import type { Failure } from "./checks.ts";
import type { Outcome, Report } from "./run.ts";

const reasons = (fs: Failure[]) => fs.map((f) => `  - **${f.check}**: ${f.reason}`).join("\n");
const item = (o: Outcome) => `- ${o.kind} \`${o.id}\`\n${reasons(o.failures)}`;
const byCheck = (os: Outcome[]) => {
  const n: Record<string, number> = {};
  for (const o of os) for (const c of new Set(o.failures.map((f) => f.check))) n[c] = (n[c] ?? 0) + 1;
  return Object.entries(n).map(([c, k]) => `${c} ${k}`).join(", ") || "ninguno";
};

export function markdown(r: Report): string {
  const clips = Object.values(r.audio);
  const passed = clips.filter((c) => "hash" in c);
  const firstTry = passed.filter((c) => c.attempts.length <= 1).length;
  return `# Informe del pipeline: ${r.unit}

- **Resultado:** ${r.ok ? "aprobada, paquete compilado en `dist/`" : "NO aprobada"} (modo ${r.mode}).
- **Aprobado:** ${r.approved.words} palabras, ${r.approved.sentences} frases y ${r.approved.texts} textos.
- **Descartado:** ${r.discarded.length} ítems.
- **Duración estimada de cada lección:** ${r.lessonSeconds.map((s) => `${Math.round(s / 6) / 10} min`).join(", ")}.
- **Audio:** ${passed.length} de ${clips.length} clips aprobados, ${firstTry} al primer intento.
- **Coste de los modelos en esta ejecución:** ${r.spentUsd.toFixed(2)} USD.

## Rondas

| Ronda | Ítems | Rechazados | Por comprobación |
|---|---|---|---|
${r.rounds.map((x) => `| ${x.round} | ${x.items} | ${x.rejected.length} | ${byCheck(x.rejected)} |`).join("\n")}

${r.rounds.map((x) => x.rejected.length ? `### Rechazados en la ronda ${x.round}\n\n${x.rejected.map(item).join("\n")}` : "").filter(Boolean).join("\n\n")}

## Descartados

${r.discarded.length ? r.discarded.map(item).join("\n") : "Ninguno."}

## Reglas de lección

${r.lessons.length ? reasons(r.lessons) : "Todas se cumplen."}

## Audio

| Frase | Texto | Intentos | Resultado |
|---|---|---|---|
${Object.entries(r.audio).map(([id, c]) => `| \`${id}\` | ${c.text} | ${c.attempts.map((a) => `${a.voice}/${a.seed}${a.fallos.length ? ` (${a.fallos.join(", ")}: «${a.juez1}» / «${a.juez2}»)` : ""}`).join("; ")} | ${"hash" in c ? `${c.voice}, semilla ${c.seed}` : "**sin clip**"} |`).join("\n")}
`;
}
