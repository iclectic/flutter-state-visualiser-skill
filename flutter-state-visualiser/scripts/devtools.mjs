import { edge, event, intro, lane, node, source } from '#model';

const pageSize = 60;
const fields = ['number', 'startTime', 'build', 'raster', 'elapsed', 'vsyncOverhead'];
const textOr = (value, fallback) => typeof value === 'string' && value.trim() ? value.trim() : fallback;
const toMs = value => `${(value / 1000).toFixed(2)} ms`;

function intervalComparison(frame, hz, intervalUs) {
  if (hz === null) return 'Display refresh rate unavailable.';
  const uiOver = frame.build > intervalUs;
  const rasterOver = frame.raster > intervalUs;
  if (uiOver && rasterOver) return `Both stages are above one ${hz} Hz display interval.`;
  if (uiOver) return `UI work is above one ${hz} Hz display interval.`;
  if (rasterOver) return `Raster work is above one ${hz} Hz display interval.`;
  return `Both stages are within one ${hz} Hz display interval.`;
}

export function importDevTools(snapshot, index = 0) {
  if (snapshot?.devToolsSnapshot !== true || !snapshot.performance || typeof snapshot.performance !== 'object') {
    throw new Error('Expected a DevTools Performance snapshot JSON export. Export from the Flutter DevTools Performance view.');
  }
  const { flutterFrames, displayRefreshRate } = snapshot.performance;
  if (!Array.isArray(flutterFrames) || flutterFrames.length === 0) {
    throw new Error('The DevTools Performance snapshot contains no recorded frames. Record Flutter frames before exporting.');
  }
  const frames = flutterFrames.map((frame, position) => {
    for (const field of fields) {
      if (!Number.isSafeInteger(frame?.[field]) || frame[field] < 0) {
        throw new Error(`DevTools frame ${position + 1} has an invalid ${field} field. Expected a nonnegative integer.`);
      }
    }
    return frame;
  }).sort((a, b) => a.startTime - b.startTime);
  const hz = typeof displayRefreshRate === 'number' && Number.isFinite(displayRefreshRate) && displayRefreshRate > 0
    ? displayRefreshRate : null;
  const intervalUs = hz === null ? null : 1_000_000 / hz;
  const app = snapshot.connectedApp;
  const mode = app?.isProfileBuild === true ? 'profile' : 'unspecified build mode';
  const flutter = textOr(app?.flutterVersion, 'Flutter version unavailable');
  const platform = textOr(app?.operatingSystem, 'platform unavailable');
  const version = textOr(snapshot.devToolsVersion, 'version unavailable');

  const events = frames.map(frame => {
    const comparison = intervalComparison(frame, hz, intervalUs);
    return event('observation', `Frame ${frame.number}`,
      `This recording reports ${toMs(frame.build)} of UI work and ${toMs(frame.raster)} of raster work.`,
      `DevTools reports ${toMs(frame.elapsed)} elapsed for this frame. ${comparison} This comparison alone cannot establish whether a frame missed presentation.`,
      `From Flutter.Frame timing, startTime is ${frame.startTime} µs and vsyncOverhead is ${frame.vsyncOverhead} µs. Work can be pipelined across frames, and these measurements do not identify which widgets rebuilt.`, {
        timestampUs: frame.startTime,
        focus: 'frame',
        facts: {
          Frame: frame.number, 'UI phase (µs)': frame.build, 'Raster phase (µs)': frame.raster,
          'Reported elapsed (µs)': frame.elapsed, 'Vsync overhead (µs)': frame.vsyncOverhead,
        },
        patch: {
          frame: { label: `Frame ${frame.number}`, detail: `Reported elapsed time ${toMs(frame.elapsed)}.`, status: 'active' },
          ui: { label: toMs(frame.build), detail: `UI phase from this frame’s timing. ${comparison}`, status: 'updated' },
          raster: { label: toMs(frame.raster), detail: `Raster phase from this frame’s timing. ${comparison}`, status: 'updated' },
        },
      });
  });

  const actions = [];
  for (let start = 0; start < events.length; start += pageSize) {
    const end = Math.min(start + pageSize, events.length);
    actions.push({ id: `frames-${start + 1}`, title: `Observations ${start + 1}–${end}`, steps: events.slice(start, end) });
  }
  return {
    id: index ? `devtools-frames-${index + 1}` : 'devtools-frames',
    short: index ? `DevTools frames ${index + 1}` : 'DevTools frames',
    title: 'Flutter DevTools frame timings',
    summary: 'Inspect the original frame timestamps and the time Flutter reported for UI and raster work.',
    group: 'Runtime observations',
    evidence: 'measured',
    provenance: `DevTools ${version} · Flutter ${flutter} · ${platform} · ${mode}. Imported ${frames.length} frame summaries. Detailed timeline events and widget attribution are unavailable in this replay.`,
    lanes: [lane('record', 'Recorded frame', 'FrameTiming summary'), lane('ui', 'UI phase', 'Reported duration'), lane('raster', 'Raster phase', 'Reported duration')],
    initial: {
      nodes: [
        node('frame', 'record', 0, 'source', 'Frame timing', 'The capture reports one measurement record per observed frame.'),
        node('ui', 'ui', 0, 'source', 'UI work', 'Includes more than calls to widget build methods.'),
        node('raster', 'raster', 1, 'source', 'Raster work', 'Reported raster thread duration for this frame.'),
      ],
      edges: [edge('frame', 'ui', 'mapping'), edge('frame', 'raster', 'mapping')],
      facts: { 'Recorded frames': frames.length, 'Display refresh rate': hz === null ? 'Unavailable' : `${hz} Hz`,
        'Display interval': intervalUs === null ? 'Unavailable' : toMs(intervalUs) },
    },
    intro: intro('Inspect an exported frame',
      'Advance to inspect a measured frame from the recording.',
      'Each step displays one exported frame record. Playback speed is independent of the original frame clock.',
      'Frame timestamps and durations are copied from performance.flutterFrames. Event payloads and timing traces are omitted.'),
    actions,
    sources: [
      source('DevTools Performance view', 'https://docs.flutter.dev/tools/devtools/performance'),
      source('FlutterFrame export schema', 'https://github.com/flutter/devtools/blob/master/packages/devtools_app/lib/src/screens/performance/panes/flutter_frames/flutter_frame_model.dart'),
      source('Flutter FrameTiming API', 'https://api.flutter.dev/flutter/dart-ui/FrameTiming-class.html'),
    ],
  };
}
