import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { catalog } from '../flutter-state-visualiser/assets/scenarios/index.mjs';
import { traceScenario, validateScenario } from '../flutter-state-visualiser/scripts/validate.mjs';

const example = JSON.parse(await readFile(new URL('../flutter-state-visualiser/assets/scenarios/example.json', import.meta.url)));
const generator = new URL('../flutter-state-visualiser/scripts/generate.mjs', import.meta.url);
const generate = (...args) => execFileSync(process.execPath, [decodeURIComponent(generator.pathname), ...args], { encoding: 'utf8' });
const data = html => JSON.parse(html.match(/id="lab-data">([^<]+)<\/script>/)[1]);

test('all catalog experiments have valid references, relationships and events', () => {
  for (const scenario of catalog) assert.equal(validateScenario(scenario), scenario);
  assert.equal(validateScenario(example, true), example);
});

test('reject dangling edges and out-of-range source links', () => {
  const invalid = structuredClone(example);
  invalid.initial.edges[0].from = 'unknown';
  assert.throws(() => validateScenario(invalid, true), /endpoint/);
  invalid.initial.edges[0].from = 'element';
  invalid.actions[0].steps[0].ref.line = 999;
  assert.throws(() => validateScenario(invalid, true), /source range/);
});

test('measured import retains the supplied clock and rejects reversed events', () => {
  const trace = {
    ...example, schemaVersion: 1,
    metadata: { platform: 'test platform', flutter: 'test SDK', capture: 'verification fixture', scope: 'synthetic schema test' },
    events: example.actions[0].steps.map((step, i) => ({ ...step, timestampUs: 200 + i * 50 })),
  };
  const measured = validateScenario(traceScenario(trace), true);
  assert.equal(measured.evidence, 'measured');
  assert.deepEqual(measured.actions[0].steps.map(step => step.timestampUs), [200, 250]);
  trace.events.reverse();
  assert.throws(() => validateScenario(traceScenario(trace), true), /nondecreasing/);
});

test('generate gallery, focused labs and safe source-based output through the CLI', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'fsv-generated-'));
  try {
    const output = join(directory, 'lab.html');
    generate('--gallery', '--out', output);
    assert.equal(data(await readFile(output, 'utf8')).gallery, true);
    generate('--scenario', 'set-state', '--scenario', 'provider', '--depth', 'internals', '--out', output);
    assert.deepEqual(data(await readFile(output, 'utf8')).ids, ['set-state', 'provider']);
    const custom = join(directory, 'input.json');
    const sensitive = '</script><script>throw Error("data must stay inert")</script>';
    await writeFile(custom, JSON.stringify({ ...example, title: sensitive }));
    generate('--custom', custom, '--out', output);
    const result = await readFile(output, 'utf8');
    assert.equal(data(result).scenarios[0].title, sensitive);
    assert.ok(!result.includes(sensitive));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
