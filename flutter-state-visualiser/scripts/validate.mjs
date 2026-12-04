import { evidenceLabels, eventKinds, kindLabels, replay, statuses } from '#core';

const idPattern = /^[a-z][a-z0-9-]{0,63}$/;
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const scalar = value => value === null || ['string', 'boolean'].includes(typeof value) || Number.isFinite(value);
const fail = (condition, message) => { if (!condition) throw new Error(message); };

function requireUnique(list, message) {
  fail(Array.isArray(list) && list.length > 0 && new Set(list.map(entry => entry.id)).size === list.length, message);
}

export function validateScenario(scenario, custom = false) {
  const { id, actions, files = [], lanes, sources = [], intro, initial } = scenario;
  const check = (condition, message) => fail(condition, `${id ?? 'Scenario'}: ${message}`);
  check(idPattern.test(id ?? '') && hasText(scenario.title) && hasText(scenario.summary), 'valid id, title and summary required');
  check(Object.hasOwn(evidenceLabels, scenario.evidence), 'valid evidence required');
  check(scenario.evidence === 'simulation' || hasText(scenario.provenance), 'source/environment provenance required');
  if (custom) check(Array.isArray(actions) && actions.every(action => Array.isArray(action.steps)) && object(initial), 'custom scenarios must provide data-only actions and an initial snapshot');
  requireUnique(lanes, `${id}: lanes must be nonempty and unique`);
  requireUnique(actions, `${id}: actions must be nonempty and unique`);
  check(lanes.length <= 6 && lanes.every(entry => idPattern.test(entry.id) && hasText(entry.title)), 'one to six named lanes required');
  check(actions.every(entry => idPattern.test(entry.id) && hasText(entry.title)), 'actions need IDs and titles');
  check(Array.isArray(files) && files.every(entry => hasText(entry.name) && hasText(entry.content) &&
    (entry.startLine === undefined || (Number.isInteger(entry.startLine) && entry.startLine > 0)) &&
    (entry.path === undefined || hasText(entry.path))), 'invalid source file');
  check(Array.isArray(sources) && sources.every(entry => {
    try { return hasText(entry.title) && ['https:', 'http:'].includes(new URL(entry.url).protocol); } catch { return false; }
  }), 'source URLs must use HTTP or HTTPS');
  check(object(intro), 'an introductory step is required');
  if (scenario.challenge) {
    const { action, prompt, options, answer, feedback } = scenario.challenge;
    check(actions.some(entry => entry.id === action) && hasText(prompt) && Array.isArray(options)
      && options.length >= 2 && options.every(hasText) && Number.isInteger(answer) && options[answer] && hasText(feedback), 'invalid prediction challenge');
  }
  function checkRef(reference) {
    if (reference === undefined) return;
    const { file, line, end = line } = reference;
    check(Number.isInteger(file) && Number.isInteger(line) && Number.isInteger(end) && files[file] &&
      line >= 1 && line <= end && end <= files[file].content.split('\n').length,
      `source range outside file: ${file}:${line}–${end}`);
  }
  for (const action of actions) {
    const source = typeof initial === 'function' ? initial(Object.fromEntries((scenario.inputs ?? []).map(entry => [entry.id, entry.initial]))) : initial;
    requireUnique(source.nodes, `${id}: baseline node IDs must be nonempty and unique`);
    const frames = replay(scenario, action.id);
    check(frames.length >= 2, `action "${action.id}" needs at least one event`);
    let lastTimestamp = -1;
    for (const { nodes, facts, edges, event } of frames) {
      check(Object.hasOwn(eventKinds, event.kind) && hasText(event.title) && object(event.text)
        && ['beginner', 'developer', 'internals'].every(level => hasText(event.text[level])), `invalid event in "${action.id}"`);
      check(!event.focus || Object.hasOwn(nodes, event.focus), `unknown focus node "${event.focus}"`);
      checkRef(event.ref);
      if (scenario.evidence === 'measured' && event !== intro) {
        check(Number.isSafeInteger(event.timestampUs) && event.timestampUs >= 0 && event.timestampUs >= lastTimestamp,
          'measured events need nondecreasing timestampUs');
        lastTimestamp = event.timestampUs;
      }
      check(Object.values(facts).every(scalar), 'state facts must be scalar');
      check(Object.values(event.counts ?? {}).every(value => Number.isSafeInteger(value) && value >= 0), 'counter deltas must be nonnegative integers');
      const slots = new Set();
      for (const node of Object.values(nodes)) {
        const slot = `${node.lane}:${node.row}`;
        check(/^[A-Za-z][A-Za-z0-9-]{0,63}$/.test(node.id) && lanes.some(entry => entry.id === node.lane) && Number.isInteger(node.row) && node.row >= 0 &&
          Object.hasOwn(kindLabels, node.kind) && hasText(node.label) && hasText(node.detail) &&
          (node.status === undefined || Object.hasOwn(statuses, node.status)), `invalid node "${node.id}"`);
        check(!slots.has(slot), `overlapping lane position "${slot}"`);
        slots.add(slot);
        checkRef(node.ref);
        const visited = new Set([node.id]);
        let parent = node.parent;
        while (parent) {
          check(Object.hasOwn(nodes, parent) && !visited.has(parent), `unknown or cyclic parent "${parent}"`);
          visited.add(parent);
          parent = nodes[parent].parent;
        }
      }
      check(Array.isArray(edges) && edges.every(edge => Object.hasOwn(nodes, edge.from) && Object.hasOwn(nodes, edge.to)
        && ['tree', 'mapping', 'ownership', 'dependency'].includes(edge.kind)), 'edges need existing endpoint nodes and a supported kind');
    }
  }
  return scenario;
}

export function traceScenario(trace) {
  fail(trace.schemaVersion === 1 && object(trace.metadata) && Array.isArray(trace.events), 'trace requires schemaVersion 1, metadata, and events');
  const { platform, flutter, capture, scope } = trace.metadata;
  fail([platform, flutter, capture, scope].every(hasText), 'trace metadata needs platform, Flutter version, capture method and scope');
  return {
    ...trace,
    evidence: 'measured',
    provenance: `Flutter ${flutter} · ${platform}. Capture: ${capture}. Scope: ${scope}.`,
    actions: [{ id: 'recorded-events', title: 'Recorded events', steps: trace.events }],
  };
}
