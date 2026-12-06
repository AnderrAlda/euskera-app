// Llamadas a modelos con la CLI `claude`, en sesiones limpias: sin herramientas, sin MCP, sin ajustes del
// proyecto ni de usuario (ni hooks ni plugins), sin historial. Cada llamada solo ve su prompt.
import { spawn } from "node:child_process";
import { z } from "zod";

// Fable no se usa nunca (coste). El panel y la generación usan solo estos.
export const MODELS = ["opus", "sonnet", "haiku"] as const;
export type Model = (typeof MODELS)[number];

const CONCURRENCY = Number(process.env.PIPELINE_CONCURRENCY ?? 4);
const TIMEOUT_MS = 5 * 60_000;
let running = 0;
const queue: (() => void)[] = [];
const slot = () => new Promise<void>((r) => (running < CONCURRENCY ? (running++, r()) : queue.push(() => (running++, r()))));
const release = () => { running--; queue.shift()?.(); };

export let spentUsd = 0;

export async function ask<T>(model: Model, system: string, prompt: string, schema: z.ZodType<T>): Promise<T> {
  await slot();
  try {
    for (let attempt = 1; ; attempt++) {
      // Un fallo de la CLI (límite de uso, red) se reintenta con espera creciente; al tercero se aborta.
      const out = await run(["-p", "--model", model, "--setting-sources", "", "--strict-mcp-config", "--tools", "",
        "--disable-slash-commands", "--no-session-persistence", "--system-prompt", system,
        "--output-format", "json", "--json-schema", JSON.stringify(z.toJSONSchema(schema, { target: "draft-7", io: "input" }))], prompt).catch(async (e: Error) => {
        if (attempt === 3) throw e;
        console.error(`   ${model}: ${e.message.slice(0, 200)}; reintento ${attempt + 1} en ${attempt * 30} s`);
        await new Promise((r) => setTimeout(r, attempt * 30_000));
        return null;
      });
      if (out === null) continue;
      const res = JSON.parse(out) as { is_error?: boolean; result?: string; structured_output?: unknown; total_cost_usd?: number };
      spentUsd += res.total_cost_usd ?? 0;
      const parsed = schema.safeParse(res.structured_output);
      if (!res.is_error && parsed.success) return parsed.data;
      if (attempt === 3) throw new Error(`${model}: respuesta no válida tras 3 intentos: ${res.result ?? out.slice(0, 300)}`);
    }
  } finally { release(); }
}

function run(args: string[], stdin: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn("claude", args, { stdio: ["pipe", "pipe", "pipe"], cwd: process.env.TMPDIR ?? "/tmp" });
    let out = "", err = "";
    // Una llamada colgada ocupa un hueco de concurrencia para siempre: se mata y cuenta como fallo reintentable.
    const timer = setTimeout(() => { err = `sin respuesta en ${TIMEOUT_MS / 1000} s`; p.kill("SIGKILL"); }, TIMEOUT_MS);
    p.on("close", () => clearTimeout(timer));
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`claude salió con ${code}: ${(err || out).slice(0, 300)}`))));
    p.stdin.end(stdin);
  });
}
