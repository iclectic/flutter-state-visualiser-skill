import assert from 'node:assert/strict';
import test from 'node:test';
import { replay, makePlayer } from '../flutter-state-visualiser/assets/engine/core.mjs';
import { catalog } from '../flutter-state-visualiser/assets/scenarios/index.mjs';

const scene = id => catalog.find(item => item.id === id);
const run = (id, action, input) => replay(scene(id), action, input);
const last = frames => frames.at(-1);

test('setState batches two synchronous mutations into one State.build', () => {
  const frames = run('set-state', 'batch', { start: 3 });
  assert.equal(last(frames).facts.Count, 5);
  assert.equal(last(frames).facts.Pixels, 5);
  assert.equal(last(frames).metrics.Builds, 1);
  assert.equal(frames.filter(f => f.event.title === 'Queue a dirty element').length, 1);
  assert.equal(last(run('set-state', 'silent')).metrics.Builds ?? 0, 0);
  assert.equal(last(run('set-state', 'silent')).facts.Pixels, 0);
  assert.equal(last(run('set-state', 'late')).facts.Count, 0);
});

test('three trees separate replaced configurations from retained identities', () => {
  const frames = run('three-trees', 'update');
  assert.notEqual(frames[0].nodes.wText.label, last(frames).nodes.wText.label);
  for (const id of ['eText', 'state', 'renderText']) {
    assert.equal(frames[0].nodes[id].label, last(frames).nodes[id].label);
  }
});

test('keyed moves retain State by item, unkeyed moves retain State by slot', () => {
  const end = last(run('keys', 'reverse'));
  assert.deepEqual(end.facts['Without keys'], 'C → S1 · B → S2 · A → S3');
  assert.deepEqual(end.facts['ValueKey'], 'C → S3 · B → S2 · A → S1');
  assert.deepEqual(end.facts['Fresh UniqueKey'], 'C → S4 · B → S5 · A → S6');
});

test('direct notification and Provider builds remain different measures', () => {
  assert.equal(last(run('notifier', 'notify')).metrics.Callbacks, 2);
  assert.equal(last(run('notifier', 'notify')).metrics.Builds ?? 0, 0);
  assert.equal(last(run('notifier', 'remove')).metrics.Callbacks, 1);
  const count = last(run('provider', 'count'));
  const name = last(run('provider', 'name'));
  assert.deepEqual(count.metrics, { Callbacks: 1, watch: 1, select: 1 });
  assert.deepEqual(name.metrics, { Callbacks: 1, watch: 1, 'select name': 1 });
  assert.equal(last(run('provider', 'parent')).metrics.read, 1);
});

test('playback seeks, clamps, resets and regenerates reproducibly', () => {
  const frames = run('set-state', 'tap', { start: 9 });
  assert.deepEqual(run('set-state', 'tap', { start: 9 }), frames);
  const player = makePlayer(frames);
  player.step(1);
  assert.equal(player.index, 1);
  player.seek(999);
  assert.equal(player.current, last(frames));
  player.step(-1);
  assert.equal(player.index, frames.length - 2);
  player.reset();
  assert.equal(player.index, 0);
});

test('field guides preserve update boundaries through alternate paths', () => {
  assert.equal(last(run('lifecycle', 'move')).facts.Mounted, true);
  assert.equal(last(run('lifecycle', 'remove')).nodes.state.status, 'disposed');
  assert.deepEqual(last(run('boundaries', 'paint-only')).metrics, { Paints: 1, Composites: 1 });
  assert.equal(last(run('async', 'race')).facts.Data, 'Request 2');
  assert.equal(last(run('listenables', 'mutate')).facts.Visible, '0 items');
  assert.deepEqual(last(run('riverpod-bloc', 'count')).metrics, { Effects: 1, 'Riverpod watch': 1, BlocBuilder: 1 });
  assert.equal(last(run('riverpod-bloc', 'name')).metrics.BlocSelector, 1);
});

test('ObjectKey follows object identity while ValueKey survives recreated data objects', () => {
  assert.equal(last(run('keys', 'reverse')).facts.ObjectKey, 'C → S3 · B → S2 · A → S1');
  const replaced = last(run('keys', 'recreate'));
  assert.equal(replaced.facts.ObjectKey, 'A → S4 · B → S5 · C → S6');
  assert.equal(replaced.facts.ValueKey, 'A → S1 · B → S2 · C → S3');
});
