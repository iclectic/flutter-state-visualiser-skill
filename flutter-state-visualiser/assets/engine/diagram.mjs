import { kindLabels, statuses } from '#core';

export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

const colors = {
  widget: ['accent-ink', 'accent-wash'], element: ['violet', 'violet-wash'],
  render: ['mint', 'mint-wash'], state: ['warn', 'warn-wash'],
  model: ['warn', 'warn-wash'], listener: ['mint', 'mint-wash'],
  dependency: ['violet', 'violet-wash'], source: ['accent-ink', 'accent-wash'],
};

const statusColors = {
  new: colors.render, reused: colors.render, dirty: colors.state,
  disposed: ['red', 'red-wash'], updated: colors.widget, active: colors.widget,
};

const trim = (value, capacity) => value.length > capacity ? value.slice(0, Math.max(0, capacity - 1)) + '…' : value;
const childOf = (node, id, nodes) => {
  const seen = new Set();
  while (node.parent && !seen.has(node.parent)) {
    if (node.parent === id) return true;
    seen.add(node.parent);
    node = nodes[node.parent] ?? {};
  }
  return false;
};

export function diagram(scenario, frame, options = {}) {
  const { width = 650, minHeight = 290, zoom = 1, selected, collapsed, hiddenLanes = [], links = true, palette } = options;
  const lanes = scenario.lanes.filter(lane => !hiddenLanes.includes(lane.id));
  if (!lanes.length) return '<p class="panel-body">Show a lane in Diagram options.</p>';
  const value = name => palette?.[name] || `var(--${name})`;
  const safe = escapeHTML;
  const compact = width / lanes.length < 150;
  const gap = compact ? 10 : 22;
  const pad = compact ? 7 : 14;
  const laneWidth = (width - pad * 2 - gap * (lanes.length - 1)) / lanes.length;
  const rowHeight = 71;
  const nodeHeight = 52;
  const positions = new Map();
  for (const entry of Object.values(frame.nodes)) {
    const index = lanes.findIndex(lane => lane.id === entry.lane);
    if (index < 0 || (collapsed && childOf(entry, collapsed, frame.nodes))) continue;
    positions.set(entry.id, { node: entry, x: pad + index * (laneWidth + gap), y: 67 + entry.row * rowHeight });
  }
  const height = Math.max(minHeight, ...[...positions.values()].map(place => place.y + nodeHeight + 20));
  const line = value('line-strong');
  const hardWrap = entry => trim(entry, Math.floor((laneWidth - 12) / (compact ? 5.6 : 6.1)));
  const guides = lanes.map((lane, index) => {
    const x = pad + index * (laneWidth + gap);
    return `<g><rect x="${x - 4}" y="12" width="${laneWidth + 8}" height="${height - 24}" rx="8" fill="${value('surface')}" fill-opacity=".68" stroke="${value('line')}"/>
      <text x="${x + 8}" y="36" fill="${value('ink')}" font-size="${compact ? 10.5 : 13}" font-weight="650">${safe(hardWrap(lane.title))}</text>
      <text x="${x + 8}" y="53" fill="${value('muted')}" font-size="${compact ? 9 : 10.5}">${safe(hardWrap(lane.detail ?? ''))}</text></g>`;
  }).join('');
  const paths = links ? frame.edges.map(edge => {
    const from = positions.get(edge.from);
    const to = positions.get(edge.to);
    if (!from || !to) return '';
    const same = from.x === to.x;
    const rightward = to.x > from.x;
    const color = value(edge.kind === 'dependency' ? 'violet' : edge.kind === 'tree' ? 'line-strong' : 'accent-ink');
    const marker = edge.kind === 'dependency' ? 'dependency' : edge.kind === 'tree' ? 'tree' : 'mapping';
    let path;
    if (same && Math.abs(to.y - from.y) <= rowHeight) {
      const x = from.x + laneWidth / 2;
      path = `M ${x} ${from.y + nodeHeight} V ${to.y - 3}`;
    } else if (same) {
      const x = from.x + laneWidth - 10;
      const side = from.x + laneWidth + 7;
      path = `M ${x} ${from.y + nodeHeight - 7} H ${side} V ${to.y + nodeHeight - 7} H ${x + 3}`;
    } else {
      const x1 = from.x + (rightward ? laneWidth : 0);
      const x2 = to.x + (rightward ? -3 : laneWidth + 3);
      const y1 = from.y + nodeHeight / 2;
      const y2 = to.y + nodeHeight / 2;
      const middle = x1 + (rightward ? gap / 2 - 1 : 1 - gap / 2);
      path = `M ${x1} ${y1} H ${middle} V ${y2} H ${x2}`;
    }
    const dash = edge.kind === 'tree' ? '' : edge.kind === 'dependency' ? '4 3' : '2 3';
    return `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.45" stroke-dasharray="${dash}" marker-end="url(#arrow-${marker})">
      <title>${safe(edge.label || (edge.kind === 'tree' ? 'Child relationship' : edge.kind))}</title></path>`;
  }).join('') : '';
  const cards = [...positions.values()].map(({ node, x, y }) => {
    const [tone, wash] = colors[node.kind] ?? colors.source;
    const status = statuses[node.status];
    const [statusTone, statusWash] = statusColors[node.status] ?? [tone, wash];
    const isCurrent = selected === node.id || (!selected && frame.event.focus === node.id);
    const outline = isCurrent ? value('accent-ink') : status ? value(statusTone) : line;
    const kind = kindLabels[node.kind] ?? 'Object';
    const statusLabel = status ? ` · ${status[1]}` : '';
    const cardTextX = compact ? 25 : 36;
    const labelLimit = Math.floor((laneWidth - cardTextX - 4) / (compact ? 5.5 : 6.1));
    const words = node.label.split(/\s+|(?=\()/);
    let first = '';
    let second = '';
    if (compact && words.length > 1) {
      while (words.length && (!first || (first + ' ' + words[0]).trim().length <= labelLimit)) {
        first = (first + ' ' + words.shift()).trim();
      }
      second = words.join(' ');
    }
    return `<g ${palette ? '' : `role="button" tabindex="0" aria-pressed="${isCurrent}" data-node="${safe(node.id)}" aria-label="${safe(node.label)} · ${kind}${statusLabel}"`}>
      <title>${safe(node.label)} · ${safe(node.detail)}${statusLabel}</title>
      <rect class="node-outline" x="${x}" y="${y}" width="${laneWidth}" height="${nodeHeight}" rx="7" fill="${value('surface')}" stroke="${outline}" stroke-width="${isCurrent ? 2 : 1}" stroke-dasharray="${node.status === 'disposed' ? '4 2' : ''}"/>
      <rect x="${x + (compact ? 4 : 8)}" y="${y + 10}" width="${compact ? 16 : 22}" height="22" rx="5" fill="${value(statusWash)}"/>
      <text x="${x + (compact ? 12 : 19)}" y="${y + 26}" text-anchor="middle" fill="${value(statusTone)}" font-family="monospace" font-size="13" font-weight="700">${safe(status ? status[0] : kind[0])}</text>
      <text x="${x + cardTextX}" y="${y + (second ? 16 : 22)}" fill="${value('ink')}" font-size="${compact ? 10 : 12}" font-weight="650">${safe(trim(first || node.label, labelLimit))}</text>
      ${second ? `<text x="${x + cardTextX}" y="${y + 28}" fill="${value('ink')}" font-size="10" font-weight="650">${safe(trim(second, labelLimit))}</text>` : ''}
      <text x="${x + cardTextX}" y="${y + (second ? 43 : 39)}" fill="${value(status ? statusTone : 'muted')}" font-size="${compact ? 8.5 : 10.5}">${safe(trim(compact && status ? status[1] : kind + statusLabel, Math.floor((laneWidth - cardTextX - 4) / (compact ? 4.9 : 5.6))))}</text>
    </g>`;
  }).join('');
  const markers = [['tree', 'line-strong'], ['mapping', 'accent-ink'], ['dependency', 'violet']].map(([name, color]) =>
    `<marker id="arrow-${name}" viewBox="0 0 8 8" markerWidth="6" markerHeight="6" refX="7" refY="4" orient="auto"><path fill="${value(color)}" d="M 1 1 L 7 4 L 1 7 Z"/></marker>`).join('');
  return `<svg class="diagram" xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * zoom)}" height="${Math.round(height * zoom)}" viewBox="0 0 ${width} ${height}" font-family="Avenir Next, Segoe UI, system-ui, sans-serif" aria-label="${safe(scenario.title)}">
    <defs>${markers}</defs>${palette ? `<rect width="100%" height="100%" fill="${value('stage')}"/>` : ''}${guides}${paths}${cards}</svg>`;
}
