# Architecture and roadmap

## Engine and artifact

The skill ships its generator, renderer, and scenarios together. Node assembles the HTML, CSS, data, and ES modules into one file. Import maps route the embedded modules without filesystem fetches. Imported JSON is escaped before embedding and rendered as text.

- `assets/scenarios` defines baselines, identity, event patches, learning modes, and source references.
- `assets/engine/core.mjs` replays events into deterministic snapshots and exposes the playback cursor.
- `assets/engine/diagram.mjs` lays out labelled SVG lanes and independent relationship edges. The same renderer exports the static SVG.
- `assets/engine/app.mjs` binds each snapshot to the diagram, code, inspector, facts, counters, timeline, and log.
- `scripts/generate.mjs` packages labs and accepts custom JSON, structured observations, or DevTools Performance exports. The frame adapter carries across frame summaries and leaves the Perfetto payload in the original export.
- `tools/analyzer` parses source as a separate optional Dart package. The standard gallery needs only Node and a browser.

Browser-native JavaScript and controls keep setup small. SVG keeps diagram text and edges sharp, supports DOM focus, and yields a portable static export. Canvas could handle larger graphs and would need a separate accessible representation. A visualisation framework could make sense for general graph layout or materially larger workspaces. The current lanes and stable positions suit controlled instruction and synchronized highlights.

The playback cursor only selects a snapshot. Changing an input regenerates the sequence from its baseline. All explanation levels share that model. Browser playback timing is a teaching control. Recorded events retain their original clock values.

## Scope

The gallery shows scoped examples. Simulated counts are local to those examples. Some widget and render relationships omit intermediate nodes. Source analysis supports syntax and optional symbol resolution. Runtime dispatch, dependency injection, dynamic composition, and real rebuild costs require further evidence. The engine accepts structured observations and Flutter DevTools frame summaries. Detailed Perfetto decoding, arbitrary Dart execution, and automatic instrumentation of user apps are outside the current implementation.

## Roadmap

1. Verify model-driven scenario selection in fresh sessions across compatible agents.
2. Extend source maps to multi-package ownership and callback graphs.
3. Expand fixtures for asynchronous builders, controller replacement, and package lifecycle branches.
4. Support detailed Perfetto events and opt-in app instrumentation where observations can be kept scoped.
5. Test larger custom diagrams and assistive technology across more browsers before extending graph layout.
