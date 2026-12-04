import { eventKinds, evidenceLabels, kindLabels, makePlayer, replay, statuses } from '#core';
import { catalog, findScenario } from '#catalog';
import { diagram, escapeHTML as esc } from '#diagram';

const iconPaths = {
  book: '<path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H11v15H5.5A2.5 2.5 0 0 0 3 20.5zm8-2.5h5.5A2.5 2.5 0 0 1 19 5.5v15a2.5 2.5 0 0 0-2.5-2.5H11"/>',
  pulse: '<path d="M2 11h4l3-7 4 14 3-7h4"/>',
  layers: '<path d="m11 3 8 4.5-8 4.5-8-4.5zm-8 8 8 4.5 8-4.5M3 15l8 4.5 8-4.5"/>',
  shuffle: '<path d="M3 6h3c5 0 5 10 10 10h3m-3-3 3 3-3 3M3 16h3c5 0 5-10 10-10h3m-3-3 3 3-3 3"/>',
  radio: '<circle cx="11" cy="11" r="2"/><path d="M7 7a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M4 4a10 10 0 0 0 0 14M18 4a10 10 0 0 1 0 14"/>',
  split: '<path d="M4 5h14v12H4zM11 5v12M6.5 9h2m5 4h2"/>',
  code: '<path d="m7 6-5 5 5 5m8-10 5 5-5 5m-2-13-4 16"/>',
  copy: '<rect x="7" y="7" width="12" height="12" rx="2"/><path d="M15 4H5a1 1 0 0 0-1 1v10"/>',
  timeline: '<path d="M2 11h18"/><circle cx="5" cy="11" r="2" fill="currentColor"/><circle cx="11" cy="11" r="2" fill="currentColor"/><circle cx="17" cy="11" r="2" fill="currentColor"/>',
  inspect: '<circle cx="9" cy="9" r="5"/><path d="m13 13 5 5M9 7v4m-2-2h4"/>',
  list: '<path d="M7 5h12M7 11h12M7 17h12M3 5h.1M3 11h.1M3 17h.1"/>',
  expand: '<path d="M3 8V3h5m6 0h5v5m0 6v5h-5m-6 0H3v-5"/>',
  play: '<path d="m7 4 11 7-11 7z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M8 5v12m6-12v12" stroke-width="2.7"/>',
  previous: '<path d="M5 5v12m12-12-9 6 9 6z"/>',
  next: '<path d="M17 5v12M5 5l9 6-9 6z"/>',
  reset: '<path d="M3 8a8 8 0 1 1 0 6m0-6V3m0 5h5"/>',
};

const icon = name => `<svg aria-hidden="true" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name] ?? iconPaths.layers}</svg>`;
const byId = id => document.getElementById(id);
const on = (id, type, listener) => byId(id).addEventListener(type, listener);
const data = JSON.parse(byId('lab-data').textContent);
const custom = data.scenarios;
const available = (data.gallery ? [...catalog, ...custom] : data.ids.map(id => findScenario(id, custom))).filter(Boolean);
const depthNames = ['beginner', 'developer', 'internals'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const app = {
  scenario: null, action: null, player: null, values: {}, selected: null, file: null,
  playing: false, timer: null, zoom: 1, collapsed: null, hiddenLanes: [],
  links: true, compare: false, compareAction: null, answer: null, filter: 'all',
  codeCollapsed: false,
};
const stored = name => { try { return localStorage.getItem(name); } catch { return null; } };
function store(name, value) {
  try { localStorage.setItem(name, value); } catch { /* Browsers may restrict local file storage. */ }
}
function mode() { return byId('mode').value; }
function say(message) { byId('announcement').textContent = message; }
function setTheme(theme) { document.documentElement.dataset.theme = theme; store('fsv-theme', theme); }
function options(entries, selected) {
  return entries.map(([id, label]) => `<option value="${esc(id)}"${id === selected ? ' selected' : ''}>${esc(label)}</option>`).join('');
}
function chooseLab() {
  let requested;
  try { requested = decodeURIComponent(location.hash.slice(1)); } catch { requested = ''; }
  const scenario = available.find(item => item.id === requested) ?? available[0];
  if (scenario === app.scenario) return;
  stop();
  Object.assign(app, {
    scenario, action: scenario.actions[0].id,
    values: { ...Object.fromEntries((scenario.inputs ?? []).map(entry => [entry.id, entry.initial])),
      ...(scenario.reorder ? { order: [...scenario.reorder] } : {}) },
    selected: null, file: null, zoom: 1, collapsed: null, hiddenLanes: [], links: true,
    compare: false, compareAction: scenario.actions[1]?.id, answer: null, filter: 'all',
  });
  byId('links').checked = true;
  byId('collapse').checked = false;
  const groups = new Map();
  for (const item of available) {
    const name = item.group ?? 'Project notebooks';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(item);
  }
  byId('scenarios').innerHTML = [...groups].map(([group, scenarios]) =>
    `<div><div class="group-label">${esc(group)}</div><ul class="nav-group">${scenarios.map(item =>
      `<li><a class="nav-link" href="#${encodeURIComponent(item.id)}" ${item === scenario ? 'aria-current="page"' : ''}>${icon(item.icon)}<span>${esc(item.short ?? item.title)}</span></a></li>`).join('')}</ul></div>`).join('');
  byId('mobile-scenario').innerHTML = options(available.map(item => [item.id, item.short ?? item.title]), scenario.id);
  byId('title').textContent = scenario.title;
  document.title = `${scenario.title} · Flutter State Visualiser`;
  byId('summary').textContent = scenario.summary;
  byId('evidence').textContent = evidenceLabels[scenario.evidence];
  const measured = scenario.evidence === 'measured';
  byId('action-label').textContent = measured ? 'Recording' : 'Experiment';
  byId('run-label').textContent = measured ? 'Play recording' : 'Run experiment';
  const sourcePanel = byId('source-title').closest('.source-panel');
  sourcePanel.hidden = !scenario.files?.length;
  sourcePanel.closest('.workspace').dataset.hasSource = String(!sourcePanel.hidden);
  byId('action').innerHTML = options(scenario.actions.map(({ id, title }) => [id, title]), app.action);
  byId('compare-toggle').hidden = scenario.actions.length < 2;
  byId('inputs').innerHTML = (scenario.inputs ?? []).map(entry =>
    `<label>${esc(entry.title)}<input type="number" data-input="${esc(entry.id)}" min="${entry.min}" max="${entry.max}" value="${entry.initial}"></label>`).join('');
  byId('lanes-menu').innerHTML = scenario.lanes.map(lane =>
    `<label><input type="checkbox" data-lane="${esc(lane.id)}" checked> ${esc(lane.title)}</label>`).join('');
  const sourceLinks = (scenario.sources ?? []).map(({ title, url }) =>
    `<li><a href="${esc(url)}" rel="noopener noreferrer">${esc(title)}</a></li>`).join('');
  byId('learning').innerHTML = `
    ${scenario.challenge ? `<section class="panel secondary"><div class="panel-head"><h2>${icon('inspect')} Make a prediction</h2></div><div class="panel-body" id="challenge"></div></section>` : ''}
    ${sourceLinks || scenario.provenance ? `<section class="panel secondary"><div class="panel-head"><h2>${icon('book')} Sources & evidence</h2></div>
      <div class="panel-body">${scenario.provenance ? `<p>${esc(scenario.provenance)}</p>` : ''}<ul class="source-links">${sourceLinks}</ul></div></section>` : ''}`;
  byId('footer').textContent = scenario.evidence === 'simulation'
    ? 'Educational simulation · Dart excerpts are for inspection. Values and counters describe this replay.'
    : scenario.evidence === 'measured'
      ? 'Imported observations · The replay displays the supplied events and their original timestamps.'
      : 'Source-based visualisation · The replay illustrates a source reading and any stated assumptions.';
  renderReorder();
  renderChallenge();
  loadAction(app.action);
  byId('graph-view').scrollTo(0, 0);
}
function loadAction(action, go = false) {
  stop();
  app.action = action;
  app.selected = null;
  app.collapsed = null;
  app.file = null;
  byId('collapse').checked = false;
  byId('action').value = action;
  app.player = makePlayer(replay(app.scenario, action, app.values));
  if (go) app.player.step(1);
  const kinds = [...new Set(app.player.frames.map(frame => frame.event.kind))];
  if (!kinds.includes(app.filter)) app.filter = 'all';
  byId('filter').innerHTML = options([['all', 'All events'], ...kinds.map(id => [id, eventKinds[id]])], app.filter);
  byId('seek').max = app.player.frames.length - 1;
  renderFrame();
  renderComparison();
}
function renderReorder() {
  const reorder = byId('reorder');
  reorder.hidden = !app.scenario.reorder;
  if (reorder.hidden) {
    reorder.replaceChildren();
    return;
  }
  reorder.innerHTML = `<p class="reorder-label">Drag rows or use the arrow buttons to change the order.</p>
    <div class="reorder-items">${app.values.order.map((item, index, sequence) =>
      `<div class="reorder-item" draggable="true" data-item="${index}"><b>${esc(item)}</b>
      <button data-move="left" aria-label="Move ${esc(item)} left" ${index === 0 ? 'disabled' : ''}>←</button>
      <button data-move="right" aria-label="Move ${esc(item)} right" ${index === sequence.length - 1 ? 'disabled' : ''}>→</button></div>`).join('')}</div>`;
}
function moveRow(from, to, keyboard = false) {
  const sequence = [...app.values.order];
  if (from === to || to < 0 || to >= sequence.length) return;
  const [item] = sequence.splice(from, 1);
  sequence.splice(to, 0, item);
  app.values.order = sequence;
  renderReorder();
  loadAction('reorder', true);
  say(`Order is ${sequence.join(', ')}`);
  if (keyboard) {
    const opposite = to > from ? 'left' : 'right';
    byId('reorder').querySelector(`[data-item="${to}"] [data-move="${opposite}"]`)?.focus();
  }
}
function renderGraph(palette) {
  const view = byId('graph-view');
  const minimum = Math.max(260, (app.scenario.lanes.length - app.hiddenLanes.length) * 110);
  const markup = diagram(app.scenario, app.player.current, {
    width: Math.max(minimum, view.clientWidth), minHeight: view.clientHeight,
    zoom: app.zoom, selected: app.selected, collapsed: app.collapsed,
    hiddenLanes: app.hiddenLanes, links: app.links, palette,
  });
  if (palette) return markup;
  byId('graph').innerHTML = markup;
  byId('zoom-reset').textContent = `${Math.round(app.zoom * 100)}%`;
  byId('zoom-out').disabled = app.zoom <= .65;
  byId('zoom-in').disabled = app.zoom >= 2.1;
}
function syntax(line) {
  const pattern = /\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:import|as|class|extends|const|final|int|void|return|if|else|for|switch|super|true|false|null|required|late|var|async|await|new)\b|@\w+|\b\d+(?:\.\d+)?\b|\b[A-Z][a-zA-Z_$\d]*\b/g;
  let result = '', start = 0;
  for (const match of line.matchAll(pattern)) {
    const token = match[0];
    const type = token.startsWith('//') ? 'comment' : /^['"]/.test(token) ? 'string' :
      /^\d/.test(token) ? 'number' : /^[A-Z]/.test(token) ? 'type' : 'keyword';
    result += esc(line.slice(start, match.index)) + `<span class="t-${type}">${esc(token)}</span>`;
    start = match.index + token.length;
  }
  return result + esc(line.slice(start));
}
function codeReference() {
  const frame = app.player.current;
  return app.selected ? frame.nodes[app.selected]?.ref ?? frame.event.ref : frame.event.ref;
}
function renderCode() {
  const files = app.scenario.files ?? [];
  const reference = codeReference();
  const fileIndex = app.file ?? reference?.file ?? 0;
  const entry = files[fileIndex];
  byId('file-tabs').innerHTML = files.map(({ name }, index) =>
    `<button data-file="${index}" aria-pressed="${index === fileIndex}">${esc(name)}</button>`).join('');
  byId('copy').disabled = !entry;
  const matched = entry && reference?.file === fileIndex;
  const lineOffset = entry?.startLine ? entry.startLine - 1 : 0;
  const end = reference?.end ?? reference?.line;
  byId('source-description').textContent = matched
    ? `Source lines ${reference.line + lineOffset}${end === reference.line ? '' : `–${end + lineOffset}`}`
    : entry ? 'Dart excerpt' : 'No source attached to this replay.';
  if (entry?.path) byId('source-description').textContent += ` · ${entry.path}`;
  const code = byId('code');
  const oldScroll = code.scrollTop;
  code.innerHTML = entry ? entry.content.split('\n').map((line, i) => {
    const lineNumber = i + 1;
    const active = matched && lineNumber >= reference.line && lineNumber <= end;
    return `<div class="code-line${active ? ' is-active' : ''}"><span class="line-no" aria-hidden="true">${lineNumber + lineOffset}</span><code>${syntax(line) || ' '}</code></div>`;
  }).join('') : '';
  code.scrollTop = oldScroll;
  const active = code.querySelector('.is-active');
  if (active) {
    const offset = active.offsetTop - code.offsetTop;
    if (offset < code.scrollTop || offset + 44 > code.scrollTop + code.clientHeight) {
      code.scrollTop = Math.max(0, offset - 36);
    }
  }
}
function renderTimeline() {
  const { index, frames } = app.player;
  byId('position').textContent = `Step ${index + 1} / ${frames.length}`;
  byId('seek').value = index;
  byId('seek').setAttribute('aria-valuetext', `${index + 1}: ${frames[index].event.title}`);
  byId('prev').disabled = index === 0;
  byId('next').disabled = index === frames.length - 1;
  byId('reset').disabled = index === 0 && !app.playing;
  byId('play').innerHTML = `${icon(app.playing ? 'pause' : 'play')} ${app.playing ? 'Pause' : 'Play'}`;
  byId('timeline-events').innerHTML = frames.map(({ event }, step) => `<button data-step="${step}"
    title="${esc(event.title)}" aria-label="Step ${step + 1}: ${esc(event.title)}" ${index === step ? 'aria-current="step"' : ''}>${
      esc(app.scenario.evidence === 'measured' && step > 0 ? event.title : eventKinds[event.kind])
    }</button>`).join('');
}
function renderInspector() {
  const frame = app.player.current;
  const event = frame.event;
  const timestamp = event.timestampUs === undefined ? '' : ` · <span class="step-clock">${esc(event.timestampUs)} µs</span>`;
  byId('explanation').innerHTML = `<span class="step-kind">${esc(eventKinds[event.kind])}${timestamp}</span>
    <h3>${esc(event.title)}</h3><p>${esc(event.text[mode()] ?? event.text.developer ?? event.text.beginner)}</p>`;
  const entry = frame.nodes[app.selected ?? event.focus];
  const entryStatus = statuses[entry?.status]?.[1];
  byId('collapse').disabled = !entry || !Object.values(frame.nodes).some(node => node.parent === entry.id);
  if (entry) {
    byId('inspected').innerHTML = `<b>${esc(entry.label)}</b> · ${esc(kindLabels[entry.kind])}${entryStatus ? ` · ${esc(entryStatus)}` : ''}
      <p>${esc(entry.detail)}</p>${entry.ref ? '<button data-jump-source>Show in source</button>' : ''}${mode() === 'internals' ? `<code>${esc(entry.id)}</code>` : ''}`;
  } else {
    byId('inspected').textContent = 'Select an object to inspect its identity and source.';
  }
}
function factsTable(props) {
  return Object.entries(props).map(([name, value]) => `<div class="fact"><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('');
}
function renderState() {
  const { facts, metrics } = app.player.current;
  const metricNames = app.scenario.metricNames ?? [...new Set(app.player.frames.flatMap(frame => Object.keys(frame.metrics)))];
  const counts = metricNames.map(key => [app.scenario.id === 'provider' && key !== 'Callbacks' ? `${key} builds` : key, metrics[key] ?? 0]);
  const preview = byId('preview');
  preview.hidden = app.scenario.id !== 'set-state';
  if (!preview.hidden) {
    if (!preview.firstElementChild) preview.innerHTML = `<h3>Simulated counter</h3>
      <span class="preview-value">In memory <b id="preview-memory"></b></span>
      <span class="preview-value">On screen <b id="preview-screen"></b></span>
      <button data-preview-tap>+ Increment</button>`;
    byId('preview-memory').textContent = facts.Count;
    byId('preview-screen').textContent = facts.Pixels;
  }
  byId('state-panel').innerHTML = `<div class="panel-head"><h2>${icon('split')} State & counters</h2></div>
    <dl class="facts">${factsTable(facts)}${factsTable(Object.fromEntries(counts))}</dl>`;
}
function renderLog() {
  const { frames, index } = app.player;
  const visible = frames.map((frame, step) => ({ frame, step }))
    .filter(({ frame, step }) => step <= index && (app.filter === 'all' || frame.event.kind === app.filter));
  byId('log').innerHTML = visible.length ? `<ol class="log-list">${visible.map(({ frame, step }) =>
    `<li><button data-step="${step}" ${step === index ? 'aria-current="step"' : ''}><small>${step + 1} · ${esc(eventKinds[frame.event.kind])}</small>${esc(frame.event.title)}</button></li>`).join('')}</ol>`
    : '<p class="panel-body">No matching events at this step.</p>';
}
function renderComparison() {
  byId('comparison').hidden = !app.compare;
  byId('compare-toggle').setAttribute('aria-expanded', app.compare);
  if (!app.compare) return;
  const alternative = app.scenario.actions.find(item => item.id === app.compareAction);
  const actual = app.scenario.actions.find(item => item.id === app.action);
  const runs = [actual, alternative].map(action => {
    const sequence = replay(app.scenario, action.id, app.values);
    const reference = sequence.findLast(frame => frame.event.ref)?.event.ref;
    const entry = reference && app.scenario.files?.[reference.file];
    const excerpt = entry ? entry.content.split('\n').slice(reference.line - 1, reference.end ?? reference.line) : [];
    return `<div><h3>${esc(action.title)}</h3><dl class="facts">${factsTable(sequence.at(-1).facts)}${factsTable(sequence.at(-1).metrics)}</dl>
      <ol>${sequence.slice(1).map(frame => `<li>${esc(frame.event.title)}</li>`).join('')}</ol>
      ${entry ? `<details class="compare-source"><summary>${esc(entry.name)} · Last mapped source</summary>
        <pre>${excerpt.map(syntax).join('\n')}</pre></details>` : ''}</div>`;
  });
  byId('comparison').innerHTML = `<div class="panel-head"><h2>${icon('split')} Compare outcomes</h2>
    <label><span class="sr-only">Comparison experiment</span><select id="compare-action">${options(app.scenario.actions.map(({ id, title }) => [id, title]), alternative.id)}</select></label></div>
    <div class="panel-body compare-grid">${runs.join('')}</div>`;
}
function renderChallenge() {
  const challenge = app.scenario.challenge;
  if (!challenge) return;
  const answered = app.answer !== null;
  byId('challenge').innerHTML = `<p>${esc(challenge.prompt)}</p>
    <div class="challenge-options">${challenge.options.map((option, i) =>
      `<button data-answer="${i}" aria-pressed="${app.answer === i}">${esc(option)}</button>`).join('')}</div>
    <p role="status">${answered ? `${challenge.answer === app.answer ? 'Correct.' : `Outcome: ${esc(challenge.options[challenge.answer])}.`} ${esc(challenge.feedback)}` : ''}</p>`;
}
function renderFrame() {
  renderGraph(); renderCode(); renderTimeline(); renderInspector(); renderState(); renderLog();
}
function stop() {
  clearTimeout(app.timer);
  app.playing = false;
}
function seek(step, pause = true) {
  if (pause) stop();
  app.player.seek(step);
  app.selected = null;
  app.file = null;
  app.collapsed = null;
  byId('collapse').checked = false;
  renderFrame();
}
function play() {
  if (app.playing) {
    stop();
    renderTimeline();
    return;
  }
  if (app.player.index === app.player.frames.length - 1) seek(0);
  app.playing = true;
  const tick = () => {
    app.timer = setTimeout(() => {
      const index = app.player.index + 1;
      if (index >= app.player.frames.length - 1) stop();
      seek(index, false);
      if (app.playing) tick();
    }, 1000 / Number(byId('speed').value));
  };
  renderTimeline();
  tick();
}
function graphSelection(element) {
  app.selected = element.dataset.node;
  app.file = null;
  stop();
  renderFrame();
  byId('graph').querySelector(`[data-node="${CSS.escape(app.selected)}"]`)?.focus({ preventScroll: true });
}
function zoom(delta) {
  app.zoom = delta === 0 ? 1 : Math.round(Math.min(2.1, Math.max(.65, app.zoom + delta)) * 100) / 100;
  renderGraph();
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function bindControls() {
  on('mobile-scenario', 'change', event => { location.hash = encodeURIComponent(event.target.value); });
  on('mode', 'change', () => { store('fsv-depth', mode()); renderInspector(); });
  on('theme', 'click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
  on('presentation', 'click', () => {
    const enabled = document.body.classList.toggle('presenting');
    byId('presentation').setAttribute('aria-pressed', enabled);
    app.zoom = enabled ? 1.17 : 1;
    renderGraph();
  });
  on('action', 'change', e => loadAction(e.target.value));
  on('inputs', 'change', e => {
    const input = e.target;
    if (!input.dataset.input) return;
    const entry = app.scenario.inputs.find(item => item.id === input.dataset.input);
    const parsed = input.valueAsNumber;
    const amount = Number.isFinite(parsed) ? Math.max(entry.min, Math.min(entry.max, Math.trunc(parsed))) : entry.initial;
    input.value = amount;
    app.values[entry.id] = amount;
    loadAction(app.action);
  });
  on('run', 'click', () => { loadAction(app.action, true); if (app.player.index < app.player.frames.length - 1) play(); });
  on('preview', 'click', event => {
    if (!event.target.closest('[data-preview-tap]')) return;
    loadAction('tap', true);
    if (app.player.index < app.player.frames.length - 1) play();
    byId('preview').querySelector('[data-preview-tap]')?.focus();
  });
  on('play', 'click', play);
  on('reset', 'click', () => seek(0));
  on('prev', 'click', () => seek(app.player.index - 1));
  on('next', 'click', () => seek(app.player.index + 1));
  on('seek', 'input', e => seek(Number(e.target.value)));
  for (const id of ['timeline-events', 'log']) on(id, 'click', e => {
    const button = e.target.closest('[data-step]');
    if (!button) return;
    seek(Number(button.dataset.step));
    byId(id).querySelector(`[data-step="${button.dataset.step}"]`)?.focus({ preventScroll: true });
  });
  on('filter', 'change', e => { app.filter = e.target.value; renderLog(); });
  on('graph', 'click', e => {
    const entry = e.target.closest('[data-node]');
    if (entry) graphSelection(entry);
  });
  on('graph', 'keydown', e => {
    const entry = e.target.closest('[data-node]');
    if (entry && ['Enter', ' '].includes(e.key)) { e.preventDefault(); graphSelection(entry); }
  });
  on('zoom-in', 'click', () => zoom(.15));
  on('zoom-out', 'click', () => zoom(-.15));
  on('zoom-reset', 'click', () => zoom(0));
  on('lanes-menu', 'change', e => {
    const id = e.target.dataset.lane;
    app.hiddenLanes = e.target.checked ? app.hiddenLanes.filter(lane => lane !== id) : [...app.hiddenLanes, id];
    renderGraph();
  });
  on('links', 'change', e => { app.links = e.target.checked; renderGraph(); });
  on('collapse', 'change', e => {
    app.collapsed = e.target.checked ? app.selected ?? app.player.current.event.focus : null;
    renderGraph();
  });
  on('export-json', 'click', () => download(`${app.scenario.id}-${app.action}.json`, JSON.stringify({
    schemaVersion: 1, scenario: app.scenario.id, action: app.action, evidence: app.scenario.evidence,
    provenance: app.scenario.provenance, inputs: app.values, frames: app.player.frames,
  }, null, 2), 'application/json'));
  on('export-svg', 'click', () => {
    if (app.hiddenLanes.length === app.scenario.lanes.length) { say('Show at least one lane to export.'); return; }
    const style = getComputedStyle(document.documentElement);
    const palette = Object.fromEntries(['surface', 'stage', 'line', 'line-strong', 'ink', 'muted',
      'accent-ink', 'accent-wash', 'violet', 'violet-wash', 'mint', 'mint-wash', 'warn', 'warn-wash', 'red', 'red-wash']
      .map(color => [color, style.getPropertyValue(`--${color}`).trim()]));
    download(`${app.scenario.id}.svg`, renderGraph(palette), 'image/svg+xml');
  });
  on('fullscreen', 'click', async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      try { await byId('main').requestFullscreen(); } catch { byId('presentation').click(); }
    }
    byId('graph-options').open = false;
  });
  on('file-tabs', 'click', e => {
    const button = e.target.closest('[data-file]');
    if (!button) return;
    app.file = Number(button.dataset.file);
    renderCode();
    byId('file-tabs').querySelector(`[data-file="${app.file}"]`)?.focus();
  });
  on('inspected', 'click', e => {
    if (!e.target.closest('[data-jump-source]')) return;
    app.file = null;
    if (app.codeCollapsed) byId('code-toggle').click();
    renderCode();
    byId('code').focus();
  });
  on('code-toggle', 'click', () => {
    app.codeCollapsed = !app.codeCollapsed;
    byId('source-body').hidden = app.codeCollapsed;
    byId('code-toggle').setAttribute('aria-expanded', !app.codeCollapsed);
    const label = app.codeCollapsed ? 'Expand source code' : 'Collapse source code';
    byId('code-toggle').setAttribute('aria-label', label);
    byId('code-toggle').title = label;
    byId('code-toggle').textContent = app.codeCollapsed ? '+' : '−';
  });
  on('copy', 'click', async () => {
    const entry = app.scenario.files?.[app.file ?? codeReference()?.file ?? 0];
    if (!entry) return;
    try { await navigator.clipboard.writeText(entry.content); }
    catch {
      const selection = window.getSelection();
      selection.selectAllChildren(byId('code'));
      say('Source selected for manual copying.');
      return;
    }
    say('Source code copied.');
  });
  on('compare-toggle', 'click', () => { app.compare = !app.compare; renderComparison(); });
  on('comparison', 'change', e => {
    if (e.target.id !== 'compare-action') return;
    app.compareAction = e.target.value;
    renderComparison();
    byId('compare-action').focus();
  });
  on('learning', 'click', e => {
    const answer = e.target.closest('[data-answer]');
    if (!answer) return;
    app.answer = Number(answer.dataset.answer);
    renderChallenge();
    byId('challenge').querySelector(`[data-answer="${app.answer}"]`)?.focus();
    loadAction(app.scenario.challenge.action, true);
    if (!reduced.matches && app.player.index < app.player.frames.length - 1) play();
  });
  on('reorder', 'click', e => {
    const button = e.target.closest('[data-move]');
    if (!button) return;
    const from = Number(button.closest('[data-item]').dataset.item);
    moveRow(from, from + (button.dataset.move === 'left' ? -1 : 1), true);
  });
  on('reorder', 'dragstart', e => {
    const item = e.target.closest('[data-item]');
    if (!item) return;
    e.dataTransfer.setData('text/plain', item.dataset.item);
    e.dataTransfer.effectAllowed = 'move';
  });
  on('reorder', 'dragover', e => { if (e.target.closest('[data-item]')) e.preventDefault(); });
  on('reorder', 'drop', e => {
    const item = e.target.closest('[data-item]');
    const value = e.dataTransfer.getData('text/plain');
    if (!item || !/^\d+$/.test(value) || Number(value) >= app.values.order.length) return;
    e.preventDefault();
    moveRow(Number(value), Number(item.dataset.item));
  });
  const view = byId('graph-view');
  let pan;
  view.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('[data-node]')) return;
    if (view.scrollWidth <= view.clientWidth && view.scrollHeight <= view.clientHeight) return;
    pan = { x: e.clientX, y: e.clientY, left: view.scrollLeft, top: view.scrollTop };
    view.setPointerCapture(e.pointerId);
    view.classList.add('dragging');
  });
  view.addEventListener('pointermove', e => {
    if (pan) view.scrollTo(pan.left - (e.clientX - pan.x), pan.top - (e.clientY - pan.y));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(type, () => {
    pan = undefined; view.classList.remove('dragging');
  });
  new ResizeObserver(() => { if (app.player) renderGraph(); }).observe(view);
  window.addEventListener('hashchange', chooseLab);
}

setTheme(stored('fsv-theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
const configuredMode = data.depth ?? stored('fsv-depth');
if (depthNames.includes(configuredMode)) byId('mode').value = configuredMode;
for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
byId('legend').innerHTML = '<b>Legend</b>' + Object.entries(statuses).map(([key, [sign, label]]) =>
  `<span data-status="${key}"><i aria-hidden="true">${sign}</i>${label}</span>`).join('') + '<span class="edge-key">┄ Relationship</span>';
bindControls();
chooseLab();
