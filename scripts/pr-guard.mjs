#!/usr/bin/env node
// Bloquea pushes y ediciones sobre PRs que ya no están abiertos, y "listo para revisar" sin verificar HEAD.
// En macOS el sello es el de npm run verify (simulador de iOS). En una máquina sin simulador, como el servidor
// Linux, es el de npm run verify:fast (Expo web), y el PR tiene que decir que se verificó en web.
//
//   node scripts/pr-guard.mjs pre-push      hook de git: lee las refs que se empujan por stdin
//   node scripts/pr-guard.mjs claude-hook   hook PreToolUse de Claude Code: lee la llamada a Bash por stdin
//
// Una rama se puede empujar si tiene un PR abierto o si nunca tuvo PR. Si su último PR está fusionado
// o cerrado, hay que crear una rama nueva desde origin/main y abrir otro PR.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const gh = (args) => JSON.parse(execFileSync("gh", args, { encoding: "utf8" }));
const git = (args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const [STAMP_NAME, VERIFY_CMD] = process.platform === "darwin" ? ["ios.json", "npm run verify"] : ["web.json", "npm run verify:fast"];
const STAMP = `${git(["rev-parse", "--show-toplevel"])}/.verify/${STAMP_NAME}`; // lo escribe el script de verify si pasa

function prsOfBranch(branch) {
  return gh(["pr", "list", "--head", branch, "--state", "all", "--json", "number,state,url"]);
}

export function closedReason(branch, prs) {
  if (prs.length === 0 || prs.some((p) => p.state === "OPEN")) return null;
  const last = prs.toSorted((a, b) => b.number - a.number)[0];
  return `La rama ${branch} pertenece al PR #${last.number}, que está ${last.state === "MERGED" ? "fusionado" : "cerrado"} (${last.url}).
Crea una rama nueva desde main actualizado y abre un PR nuevo:
  git fetch origin && git switch -c <rama-nueva> origin/main && git cherry-pick <commits>`;
}

function verifiedHead() {
  if (!existsSync(STAMP)) return `No hay ${STAMP}: ejecuta ${VERIFY_CMD} antes de marcar el PR como listo.`;
  const { sha } = JSON.parse(readFileSync(STAMP, "utf8"));
  const head = git(["rev-parse", "HEAD"]);
  if (sha !== head) return `${STAMP} es de ${sha.slice(0, 7)}, pero HEAD es ${head.slice(0, 7)}: vuelve a ejecutar ${VERIFY_CMD}.`;
  if (git(["status", "--porcelain", "--untracked-files=no"]) !== "") return `Hay cambios sin commit: haz commit y vuelve a ejecutar ${VERIFY_CMD}.`;
  return null;
}

// Palabras de la orden sin comillas; suficiente para órdenes gh escritas a mano.
const words = (cmd) => cmd.match(/"[^"]*"|'[^']*'|\S+/g)?.map((w) => w.replace(/^["']|["']$/g, "")) ?? [];

export function checkCommand(cmd) {
  const problems = [];
  for (const part of cmd.split(/&&|\|\||;|\n/)) {
    const w = words(part.trim());
    const i = w.findIndex((x) => !/^\w+=/.test(x)); // la orden empieza tras las asignaciones VAR=valor
    if (w[i] !== "gh" || w[i + 1] !== "pr") continue; // "gh pr" dentro de un texto no es una orden
    const sub = w[i + 2];
    const ref = w.slice(i + 3).find((x) => !x.startsWith("-") && /^(\d+|https?:\/\/\S+\/pull\/\d+)$/.test(x));
    if (["edit", "comment", "ready", "review", "close", "reopen"].includes(sub)) {
      const pr = gh(["pr", "view", ...(ref ? [ref] : []), "--json", "number,state,url"]); // sin ref: la rama actual
      if (pr.state !== "OPEN" && sub !== "reopen") problems.push(`El PR #${pr.number} está ${pr.state === "MERGED" ? "fusionado" : "cerrado"} (${pr.url}). No lo edites: abre un PR nuevo desde una rama nueva.`);
      if (sub === "ready" && !w.includes("--undo")) { const v = verifiedHead(); if (v) problems.push(v); }
    }
    if (sub === "create") {
      const branch = git(["branch", "--show-current"]);
      const r = closedReason(branch, prsOfBranch(branch)); if (r) problems.push(r);
      if (!w.includes("--draft") && !w.includes("-d")) {
        const v = verifiedHead();
        if (v) problems.push(`Un PR sin --draft se marca como listo. ${v}`);
      }
    }
  }
  return problems;
}

async function stdin() { let s = ""; for await (const c of process.stdin) s += c; return s; }

const mode = process.argv[2];
if (mode === "pre-push") {
  const problems = [];
  for (const line of (await stdin()).split("\n").filter(Boolean)) {
    const [, localSha, remoteRef] = line.split(" ");
    if (/^0+$/.test(localSha) || !remoteRef.startsWith("refs/heads/")) continue; // borrado de rama o tag
    const branch = remoteRef.slice("refs/heads/".length);
    const r = closedReason(branch, prsOfBranch(branch)); if (r) problems.push(r);
  }
  if (problems.length) { console.error("pr-guard: push bloqueado.\n" + problems.join("\n\n")); process.exit(1); }
} else if (mode === "claude-hook") {
  const { tool_input } = JSON.parse(await stdin());
  const cmd = tool_input?.command ?? "";
  if (!/\bgh\s+pr\b/.test(cmd)) process.exit(0);
  const problems = checkCommand(cmd);
  if (problems.length) { console.error("pr-guard: orden bloqueada.\n" + problems.join("\n\n")); process.exit(2); }
} else if (mode) {
  console.error(`Modo desconocido: ${mode}`); process.exit(64);
}
