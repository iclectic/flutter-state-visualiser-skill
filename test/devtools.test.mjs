import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { importDevTools } from '../flutter-state-visualiser/scripts/devtools.mjs';
import { validateScenario } from '../flutter-state-visualiser/scripts/validate.mjs';

// Synthetic inputs shaped like a DevTools export. Tests verify import semantics.
const frame = (number, startTime, build = 3000) =>
  ({ number, startTime, build, raster: 5000, elapsed: 9200, vsyncOverhead: 500 });
const capture = frames => ({
  devToolsSnapshot: true, devToolsVersion: '2.60.0',
  connectedApp: { operatingSystem: 'android', flutterVersion: '3.47.8', isProfileBuild: true },
  performance: { displayRefreshRate: 120, flutterFrames: frames, traceBinaryBase64: 'omitted' },
});

test('imports exact frame timings with capture metadata and no derived rebuild count', () => {
  const scene = validateScenario(importDevTools(capture([frame(9, 41000), frame(8, 33000, 10000)])), true);
  const [early, late] = scene.actions[0].steps;
  assert.equal(scene.evidence, 'measured');
  assert.match(scene.provenance, /Android|android/);
  assert.match(scene.provenance, /profile/);
  assert.equal(early.timestampUs, 33000);
  assert.equal(early.facts['UI phase (µs)'], 10000);
  assert.equal(early.facts['Raster phase (µs)'], 5000);
  assert.equal(early.facts['Reported elapsed (µs)'], 9200);
  assert.match(early.text.developer, /above.*120 Hz/i);
  assert.equal(late.timestampUs, 41000);
  assert.equal(early.counts, undefined);
  assert.ok(!JSON.stringify(scene).includes('traceBinaryBase64'));
});

test('handles long captures, reports missing refresh rate, and rejects malformed exports', () => {
  const snapshot = capture(Array.from({ length: 125 }, (_, index) => frame(index, index * 20000)));
  delete snapshot.performance.displayRefreshRate;
  const scene = validateScenario(importDevTools(snapshot), true);
  assert.ok(scene.actions.length > 1);
  assert.equal(scene.actions.flatMap(action => action.steps).length, 125);
  assert.match(scene.actions[0].steps[0].text.developer, /refresh rate.*unavailable/i);
  assert.throws(() => importDevTools({ traceEvents: [] }), /DevTools Performance/);
  assert.throws(() => importDevTools(capture([])), /no recorded frames/);
  assert.throws(() => importDevTools(capture([{ ...frame(0, 20), raster: '5' }])), /frame 1.*raster/);
});

test('generator combines DevTools captures with an educational lab without bundling payloads', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fsv-devtools-'));
  try {
    const input = join(dir, 'perf.json');
    const out = join(dir, 'replay.html');
    await writeFile(input, JSON.stringify(capture([frame(1, 93000)])));
    const generator = fileURLToPath(new URL('../flutter-state-visualiser/scripts/generate.mjs', import.meta.url));
    execFileSync(process.execPath, [generator, '--scenario', 'boundaries', '--devtools', input, '--out', out]);
    const html = await readFile(out, 'utf8');
    const payload = JSON.parse(html.match(/id="lab-data">([^<]+)<\/script>/)[1]);
    assert.deepEqual(payload.ids, ['boundaries', 'devtools-frames']);
    assert.equal(payload.scenarios[0].actions[0].steps[0].timestampUs, 93000);
    assert.ok(!html.includes('traceBinaryBase64'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
