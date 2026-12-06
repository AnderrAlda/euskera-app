import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPayload, nextItems, parse, renderBody, updatePatch, waves } from './roadmap-issues.mjs';

const item = (id, deps, extra = '') => `### ${id} · Titulo ${id}\n- Depende de: ${deps}\n- Toca: algo\n- Cambio: algo\n- Se ve: algo\n- Verificación: algo\n${extra}\n`;
const doc = (...items) => `# Roadmap\n\n## Fase 1 · Base\n\n${items.join('\n')}`;

const SMALL = doc(item('P01', 'base'), item('P02', 'P01'), item('P03', 'P01'), item('P04', 'P02, P03', '- Operador: ¿qué dominio?'), item('P05', 'todas'));

test('parse rechaza dependencia de un item posterior', () => {
  assert.throws(() => parse(doc(item('P01', 'P02'), item('P02', 'base'))), /P01 depends on P02/);
});

test('parse rechaza item sin Depende de', () => {
  assert.throws(() => parse(doc('### P01 · X\n- Toca: a\n')), /no "Depende de"/);
});

test('parse rechaza id duplicado', () => {
  assert.throws(() => parse(doc(item('P01', 'base'), item('P01', 'base'))), /P01 is duplicated/);
});

test('parse rechaza item al que le falta un campo', () => {
  const sinSeVe = '### P01 · X\n- Depende de: base\n- Toca: a\n- Cambio: b\n- Verificación: d\n';
  assert.throws(() => parse(doc(sinSeVe)), /P01 has no "Se ve" line/);
});

test('waves agrupa por profundidad de dependencias', () => {
  const { items } = parse(SMALL);
  assert.deepEqual(waves(items), [['P01'], ['P02', 'P03'], ['P04'], ['P05']]);
});

test('operador: marca el item y la issue lleva la etiqueta', () => {
  const { items } = parse(SMALL);
  const numbers = new Map([['P01', 1], ['P02', 2], ['P03', 3]]);
  const [p1, , , p4] = items;
  assert.equal(p1.operator, false);
  assert.equal(p4.operator, true);
  assert.deepEqual(createPayload(p1, numbers, 7).labels, ['roadmap']);
  const payload = createPayload(p4, numbers, 7);
  assert.deepEqual(payload.labels, ['roadmap', 'necesita-operador']);
  assert.equal(payload.milestone, 7);
  assert.equal(payload.title, 'Titulo P04');
  assert.match(payload.body, /<!-- roadmap:P04 -->/);
  assert.match(payload.body, /- Depende de: #2 \(P02\), #3 \(P03\)/);
});

test('renderBody pone base si no hay dependencias', () => {
  const { items } = parse(SMALL);
  assert.match(renderBody(items[0], new Map()), /- Depende de: base/);
});

const issue = (number, state, labels = ['roadmap']) => ({ number, state, labels });
const pick = (items, byId) => nextItems(items, new Map(Object.entries(byId))).map((p) => p.id);

test('next: solo items abiertos con dependencias cerradas', () => {
  const { items } = parse(SMALL);
  const all = { P01: issue(1, 'open'), P02: issue(2, 'open'), P03: issue(3, 'open'), P04: issue(4, 'open'), P05: issue(5, 'open') };
  assert.deepEqual(pick(items, all), ['P01']);
  assert.deepEqual(pick(items, { ...all, P01: issue(1, 'closed') }), ['P02', 'P03']);
  const r = nextItems(items, new Map(Object.entries({ ...all, P01: issue(1, 'closed') })));
  assert.deepEqual(r[0], { id: 'P02', title: 'Titulo P02', number: 2 });
});

test('next: salta cerrados, dependencias abiertas y la etiqueta puesta a mano', () => {
  const { items } = parse(SMALL);
  const base = { P01: issue(1, 'closed'), P02: issue(2, 'closed'), P03: issue(3, 'open', ['roadmap', 'necesita-operador']), P04: issue(4, 'open'), P05: issue(5, 'open') };
  assert.deepEqual(pick(items, base), []);
  assert.deepEqual(pick(items, { ...base, P03: issue(3, 'closed') }), ['P04']);
  assert.deepEqual(pick(items, { ...base, P03: issue(3, 'closed'), P04: issue(4, 'open', ['roadmap', 'necesita-operador']) }), []);
});

test('next: ordena por oleada y luego por orden del archivo', () => {
  const md = doc(item('P01', 'base'), item('P02', 'P01'), item('P03', 'base'), item('P04', 'base'));
  const { items } = parse(md);
  const byId = { P01: issue(1, 'closed'), P02: issue(2, 'open'), P03: issue(3, 'open'), P04: issue(4, 'open') };
  assert.deepEqual(pick(items, byId), ['P03', 'P04', 'P02']);
});

test('--check es offline e imprime fases, PRs y oleadas', () => {
  const dir = mkdtempSync(join(tmpdir(), 'roadmap-'));
  const file = join(dir, 'roadmap.md');
  writeFileSync(file, SMALL);
  const out = execFileSync('node', [new URL('./roadmap-issues.mjs', import.meta.url).pathname, '--check'], {
    encoding: 'utf8',
    env: { ...process.env, ROADMAP_FILE: file },
  });
  assert.match(out, /^1 fases, 5 PRs\noleada 1: P01\noleada 2: P02 P03/);
});

test('updatePatch no devuelve necesita-operador que el operador quitó', () => {
  const { items } = parse(SMALL);
  const p04 = items.find((i) => i.id === 'P04');
  const numbers = new Map([['P02', 2], ['P03', 3]]);
  const found = { number: 4, title: p04.title, body: renderBody(p04, numbers), milestone: 1, labels: ['roadmap'] };
  assert.equal(updatePatch(p04, found, numbers, 1), null);
  const edited = updatePatch(p04, { ...found, title: 'viejo' }, numbers, 1);
  assert.deepEqual(edited.labels, ['roadmap']);
  assert.equal(edited.title, p04.title);
});

function fakeGh(byNumber) {
  const dir = mkdtempSync(join(tmpdir(), 'roadmap-gh-'));
  const file = join(dir, 'roadmap.md');
  writeFileSync(file, doc(item('P01', 'base'), item('P02', 'P01')));
  const issue = (number, id) => ({ number, title: `Titulo ${id}`, state: 'open', labels: [{ name: 'roadmap' }], milestone: { number: 1 }, body: `<!-- roadmap:${id} -->` });
  // El listado solo trae #1. Lo que haya en byNumber solo se ve pidiéndolo por número.
  const state = { listed: [issue(1, 'P01')], byNumber: Object.fromEntries(Object.entries(byNumber).map(([n, v]) => [n, v === 502 ? 502 : issue(Number(n), v)])) };
  writeFileSync(
    join(dir, 'gh'),
    `#!/usr/bin/env node
const s = ${JSON.stringify(state)};
const a = process.argv.slice(2);
const path = a.find((x) => x.startsWith('repos/'));
if (a.includes('-X')) { process.stdout.write('{}'); process.exit(0); }
if (path.includes('/labels')) console.log(JSON.stringify({ name: 'roadmap' }), '\\n', JSON.stringify({ name: 'necesita-operador' }));
else if (path.includes('/milestones')) console.log(JSON.stringify({ title: 'Fase 1 · Base', number: 1 }));
else if (path.includes('/issues?')) s.listed.forEach((i) => console.log(JSON.stringify(i)));
else {
  const i = s.byNumber[path.split('/').pop()];
  if (!i) { console.error('gh: Not Found (HTTP 404)'); process.exit(1); }
  if (i === 502) { console.error('gh: Bad Gateway (HTTP 502)'); process.exit(1); }
  console.log(JSON.stringify(i));
}
`,
  );
  chmodSync(join(dir, 'gh'), 0o755);
  return () =>
    execFileSync('node', [new URL('./roadmap-issues.mjs', import.meta.url).pathname, '--apply'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ROADMAP_FILE: file, PATH: `${dir}:${process.env.PATH}` },
    });
}

test('--apply no duplica una issue que el listado aún no muestra', () => {
  assert.doesNotMatch(fakeGh({ 2: 'P02' })(), /crear/);
});

test('--apply para si la lectura por número falla con algo que no es 404', () => {
  assert.throws(fakeGh({ 2: 502 }), /HTTP 502/);
});
