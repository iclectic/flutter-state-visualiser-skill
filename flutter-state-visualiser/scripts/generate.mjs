#!/usr/bin/env node
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { catalog, findScenario } from '#catalog';
import { importDevTools } from './devtools.mjs';
import { traceScenario, validateScenario } from './validate.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const safeJSON = value => JSON.stringify(value).replace(/</g, '\\u003c');
const usage = `Usage: node scripts/generate.mjs [--gallery | --scenario ID ... | --custom FILE ... | --trace FILE ... | --devtools FILE ...] --out FILE [--depth beginner|developer|internals]
       node scripts/generate.mjs --list
Custom scenarios and runtime snapshots can be combined with built-in labs.`;

async function main() {
  const { values } = parseArgs({ options: {
    gallery: { type: 'boolean' }, scenario: { type: 'string', multiple: true },
      devtools: { type: 'string', multiple: true },
  custom: { type: 'string', multiple: true }, trace: { type: 'string', multiple: true },
    out: { type: 'string' }, depth: { type: 'string' }, list: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) { console.log(usage); return; }
  if (values.list) { for (const scene of catalog) console.log(`${scene.id}\t${scene.title}`); return; }
  if (!values.out) throw new Error('Specify --out FILE. Use --help for options.');
  if (values.depth && !['beginner', 'developer', 'internals'].includes(values.depth)) throw new Error('Unknown depth');
  const readInput = async path => JSON.parse(await readFile(path, 'utf8'));
  const authored = await Promise.all((values.custom ?? []).map(readInput));
  if (authored.some(item => item.evidence === 'measured')) throw new Error('Import runtime observations using --trace with capture metadata.');
  const traces = await Promise.all((values.trace ?? []).map(async path => traceScenario(await readInput(path))));
  const snapshots = await Promise.all((values.devtools ?? []).map(async (path, index) => importDevTools(await readInput(path), index)));
  const scenarios = [...authored, ...traces, ...snapshots].map(item => validateScenario(item, true));
  const gallery = !!values.gallery || !(values.scenario?.length || scenarios.length);
  if (new Set([...catalog, ...scenarios].map(scene => scene.id)).size !== catalog.length + scenarios.length) {
    throw new Error('All scenario IDs must be unique and custom IDs must not collide with built-ins.');
  }
  const ids = [...new Set([...(values.scenario ?? []), ...scenarios.map(scene => scene.id)])];
  for (const id of ids) if (!findScenario(id, scenarios)) throw new Error(`Unknown scenario "${id}". Use --list.`);
  for (const scene of gallery ? catalog : ids.map(id => findScenario(id, scenarios))) validateScenario(scene);

  const [template, css, metadata] = await Promise.all([
    read('assets/engine/index.html'), read('assets/engine/style.css'), read('package.json'),
  ]);
  const imports = Object.fromEntries(await Promise.all(Object.entries(JSON.parse(metadata).imports).map(async ([id, path]) =>
    [id, `data:text/javascript;base64,${Buffer.from(await read(path)).toString('base64')}`])));
  const scripts = `<script type="importmap">${safeJSON({ imports })}</script>
<script type="application/json" id="lab-data">${safeJSON({ gallery, ids, scenarios, depth: values.depth })}</script>
<script type="module">import "#app";</script>`;
  const content = template.replace('/* STYLES */', () => css).replace('<!-- MODULES -->', () => scripts);
  const out = resolve(values.out);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, content);
  console.log(out);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
