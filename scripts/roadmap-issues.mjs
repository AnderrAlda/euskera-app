#!/usr/bin/env node
// Convierte docs/roadmap.md en milestones (uno por fase) e issues (uno por PR).
//   node scripts/roadmap-issues.mjs --check   valida dependencias e imprime las oleadas (sin red)
//   node scripts/roadmap-issues.mjs --next    imprime el siguiente item que se puede coger
//   node scripts/roadmap-issues.mjs           simulacro contra GitHub
//   node scripts/roadmap-issues.mjs --apply   crea o actualiza; se puede repetir
// Las issues se emparejan por la marca oculta <!-- roadmap:Pxx -->, nunca por el título.
// Escrituras por REST (`gh api`): `gh issue edit` falla en este repo por GraphQL de Projects clásico.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LABEL = 'roadmap';
const OP_LABEL = 'necesita-operador';
const FIELDS = ['Toca', 'Cambio', 'Se ve', 'Verificación'];

export function parse(md) {
  const phases = [];
  const items = [];
  let phase = null;
  let item = null;
  for (const line of md.split('\n')) {
    const ph = line.match(/^## (Fase \d+ · .+)$/);
    const it = line.match(/^### (P\d{2}) · (.+)$/);
    if (ph) {
      phase = ph[1];
      phases.push(phase);
      item = null;
    } else if (it) {
      if (!phase) throw new Error(`${it[1]} appears before any phase`);
      if (items.some((i) => i.id === it[1])) throw new Error(`${it[1]} is duplicated`);
      item = { id: it[1], title: it[2], phase, lines: [] };
      items.push(item);
    } else if (line.startsWith('## ')) {
      item = null;
    } else if (item) {
      item.lines.push(line);
    }
  }
  items.forEach((it, idx) => {
    const dep = it.lines.find((l) => l.startsWith('- Depende de:'));
    if (!dep) throw new Error(`${it.id} has no "Depende de" line`);
    const missingField = FIELDS.find((f) => !it.lines.some((l) => l.startsWith(`- ${f}:`)));
    if (missingField) throw new Error(`${it.id} has no "${missingField}" line`);
    const raw = dep.slice('- Depende de:'.length).trim();
    const before = items.slice(0, idx).map((i) => i.id);
    it.deps = raw === 'base' ? [] : raw.startsWith('todas') ? before : raw.split(',').map((s) => s.trim());
    for (const d of it.deps) {
      if (!before.includes(d)) throw new Error(`${it.id} depends on ${d}, which is not an earlier item`);
    }
    it.operator = it.lines.some((l) => l.startsWith('- Operador:'));
    it.body = it.lines.join('\n').trim();
  });
  return { phases, items };
}

function waveOf(items) {
  const wave = new Map();
  for (const it of items) wave.set(it.id, 1 + Math.max(0, ...it.deps.map((d) => wave.get(d))));
  return wave;
}

export function waves(items) {
  const wave = waveOf(items);
  const out = [];
  for (const it of items) (out[wave.get(it.id) - 1] ??= []).push(it.id);
  return out;
}

const marker = (id) => `<!-- roadmap:${id} -->`;

export function renderBody(it, numbers) {
  const deps = it.deps.length ? it.deps.map((d) => `#${numbers.get(d)} (${d})`).join(', ') : 'base';
  const body = it.body.replace(/^- Depende de:.*$/m, `- Depende de: ${deps}`);
  return [
    marker(it.id),
    `**${it.phase}** · \`${it.id}\` en [docs/roadmap.md](../blob/main/docs/roadmap.md)`,
    '',
    body,
    '',
    'Un PR por issue. Cierra la issue con `Closes #<n>` en el PR.',
  ].join('\n');
}

export const wantedLabels = (it) => (it.operator ? [LABEL, OP_LABEL] : [LABEL]);

export function createPayload(it, numbers, milestone) {
  return { title: it.title, body: renderBody(it, numbers), labels: wantedLabels(it), milestone };
}

// necesita-operador solo se pone al crear: el operador lo quita para desbloquear y --apply no lo devuelve.
export function updatePatch(it, found, numbers, milestone) {
  const body = renderBody(it, numbers);
  const labels = found.labels.includes(LABEL) ? found.labels : [...found.labels, LABEL];
  const same = found.body.trim() === body.trim() && found.title === it.title && found.milestone === milestone;
  return same && labels === found.labels ? null : { title: it.title, body, milestone, labels };
}

// issuesById: Map<Pxx, { number, state: 'open' | 'closed', labels: string[] }>
export function nextItems(items, issuesById) {
  const wave = waveOf(items);
  return items
    .filter((it) => {
      const is = issuesById.get(it.id);
      return (
        is?.state === 'open' &&
        !is.labels.includes(OP_LABEL) &&
        it.deps.every((d) => issuesById.get(d)?.state === 'closed')
      );
    })
    .sort((a, b) => wave.get(a.id) - wave.get(b.id))
    .map((it) => ({ id: it.id, title: it.title, number: issuesById.get(it.id).number }));
}

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' });
const ghWrite = (method, path, payload) =>
  JSON.parse(execFileSync('gh', ['api', '-X', method, path, '--input', '-'], { encoding: 'utf8', input: JSON.stringify(payload) }));
// --jq '.[]' y no --slurp, que el gh 2.45 del servidor no tiene.
const ghPages = (path) => gh('api', '--paginate', '--jq', '.[]', path).split('\n').filter(Boolean).map((l) => JSON.parse(l));

// REST y no `gh issue list`, que puede no ver una issue recién creada y hacer que una segunda ejecución la duplique.
// Solo un 404 significa que la issue no existe. Cualquier otro error para la ejecución en vez de crear un duplicado.
const ghIssue = (n) => {
  try {
    const out = execFileSync('gh', ['api', `repos/{owner}/{repo}/issues/${n}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return JSON.parse(out);
  } catch (err) {
    if (String(err.stderr).includes('HTTP 404')) return null;
    throw err;
  }
};

function readIssues() {
  // Sin filtrar por etiqueta: si alguien quita `roadmap` a mano, la marca sigue emparejando la issue.
  const listed = ghPages('repos/{owner}/{repo}/issues?state=all&per_page=100');
  // El listado tarda en mostrar lo recién creado y una segunda ejecución lo duplicaba (#91).
  // La lectura por número no tiene ese retraso: se piden las siguientes hasta la primera que no existe.
  for (let n = Math.max(0, ...listed.map((is) => is.number)) + 1, is; (is = ghIssue(n)); n++) listed.push(is);
  const byId = new Map();
  for (const is of listed) {
    const m = !is.pull_request && (is.body ?? '').match(/<!-- roadmap:(P\d{2}) -->/);
    if (!m || byId.get(m[1])?.number < is.number) continue;
    byId.set(m[1], {
      number: is.number,
      title: is.title,
      body: is.body ?? '',
      state: is.state,
      labels: is.labels.map((l) => l.name),
      milestone: is.milestone?.number ?? null,
    });
  }
  return byId;
}

function main() {
  const args = process.argv.slice(2);
  const mode = args.includes('--apply') ? 'apply' : args.includes('--check') ? 'check' : args.includes('--next') ? 'next' : 'dry';
  const file = process.env.ROADMAP_FILE ?? fileURLToPath(new URL('../docs/roadmap.md', import.meta.url));
  const { phases, items } = parse(readFileSync(file, 'utf8'));

  if (mode === 'next') {
    const picks = nextItems(items, readIssues());
    if (!picks.length) console.log('ninguna');
    for (const p of picks) console.log(`#${p.number} ${p.id} ${p.title}`);
    return;
  }

  console.log(`${phases.length} fases, ${items.length} PRs`);
  waves(items).forEach((w, i) => console.log(`oleada ${i + 1}: ${w.join(' ')}`));
  if (mode === 'check') return;

  const act = (desc, fn) => {
    console.log(`${mode === 'apply' ? '' : '[dry] '}${desc}`);
    return mode === 'apply' ? fn() : undefined;
  };

  const labels = ghPages('repos/{owner}/{repo}/labels?per_page=100').map((l) => l.name);
  const wanted = [
    { name: LABEL, color: 'FF4D2E', description: 'Item del roadmap' },
    ...(items.some((i) => i.operator)
      ? [{ name: OP_LABEL, color: 'D93F0B', description: 'Necesita una decisión o credenciales del operador' }]
      : []),
  ];
  for (const l of wanted) {
    if (!labels.includes(l.name)) act(`label ${l.name}`, () => ghWrite('POST', 'repos/{owner}/{repo}/labels', l));
  }

  const milestones = new Map(ghPages('repos/{owner}/{repo}/milestones?state=all&per_page=100').map((m) => [m.title, m.number]));
  for (const p of phases) {
    if (!milestones.has(p)) {
      const m = act(`milestone "${p}"`, () => ghWrite('POST', 'repos/{owner}/{repo}/milestones', { title: p }));
      milestones.set(p, m?.number ?? null);
    }
  }

  const byId = readIssues();
  const numbers = new Map([...byId].map(([id, is]) => [id, is.number]));

  for (const it of items) {
    const found = byId.get(it.id);
    const milestone = milestones.get(it.phase);
    if (!found) {
      const created = act(`crear ${it.id} ${it.title}`, () => ghWrite('POST', 'repos/{owner}/{repo}/issues', createPayload(it, numbers, milestone)));
      numbers.set(it.id, created?.number ?? `?${it.id}`);
      continue;
    }
    const patch = updatePatch(it, found, numbers, milestone);
    if (patch) act(`actualizar #${found.number} ${it.id}`, () => ghWrite('PATCH', `repos/{owner}/{repo}/issues/${found.number}`, patch));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
