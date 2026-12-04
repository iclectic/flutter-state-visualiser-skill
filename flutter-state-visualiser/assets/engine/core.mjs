export const kindLabels = {
  widget: 'Widget', element: 'Element', render: 'Render object', state: 'State',
  model: 'Model', output: 'Output', listener: 'Listener', dependency: 'Dependency', source: 'Source',
};

export const statuses = {
  new: ['+', 'Created'], reused: ['↺', 'Retained'], dirty: ['!', 'Dirty'],
  disposed: ['×', 'Disposed'], updated: ['↗', 'Updated'], active: ['◆', 'Active'],
};

export const eventKinds = {
  setup: 'Setup', input: 'Input', state: 'State', schedule: 'Schedule',
  build: 'Build', reconcile: 'Reconcile', layout: 'Layout', paint: 'Paint',
  composite: 'Composite', notify: 'Notify', dependency: 'Dependency',
  lifecycle: 'Lifecycle', error: 'Error', observation: 'Observation',
};

export const evidenceLabels = {
  simulation: 'Educational simulation', static: 'Static source analysis',
  inferred: 'Inferred execution', measured: 'User-supplied runtime observations',
};

export function actionSteps(scenario, actionId, values = {}) {
  const action = scenario.actions.find(item => item.id === actionId);
  if (!action) throw new Error(`Unknown action "${actionId}" in ${scenario.id}`);
  return typeof action.steps === 'function' ? action.steps(values) : action.steps;
}

export function replay(scenario, actionId, values = {}) {
  const inputs = Object.fromEntries((scenario.inputs ?? []).map(input => [input.id, input.initial]));
  const parameters = { ...inputs, ...values };
  const initial = typeof scenario.initial === 'function' ? scenario.initial(parameters) : scenario.initial;
  let nodes = Object.fromEntries(initial.nodes.map(node => [node.id, { ...node }]));
  let facts = { ...initial.facts };
  let metrics = {};
  return [scenario.intro, ...actionSteps(scenario, actionId, parameters)].map(event => {
    nodes = Object.fromEntries(Object.entries(nodes).map(([id, node]) => [id, {
      ...node,
      status: ['new', 'updated', 'active', 'reused'].includes(node.status) ? undefined : node.status,
    }]));
    for (const node of event.add ?? []) nodes[node.id] = { ...node };
    for (const [id, patch] of Object.entries(event.patch ?? {})) {
      if (!Object.hasOwn(nodes, id)) throw new Error(`Unknown node "${id}" in ${event.title}`);
      nodes[id] = { ...nodes[id], ...patch };
    }
    for (const id of event.remove ?? []) delete nodes[id];
    facts = { ...facts, ...event.facts };
    metrics = Object.fromEntries([
      ...Object.entries(metrics),
      ...Object.entries(event.counts ?? {}).map(([name, delta]) =>
        [name, (Object.hasOwn(metrics, name) ? metrics[name] : 0) + delta]),
    ]);
    return { nodes, facts, metrics, edges: event.edges ?? initial.edges ?? [], event };
  });
}

export function makePlayer(frames) {
  let index = 0;
  return {
    frames,
    get index() { return index; },
    get current() { return frames[index]; },
    seek(value) {
      if (Number.isFinite(value)) index = Math.max(0, Math.min(frames.length - 1, Math.trunc(value)));
    },
    step(delta) { this.seek(index + delta); },
    reset() { this.seek(0); },
  };
}
