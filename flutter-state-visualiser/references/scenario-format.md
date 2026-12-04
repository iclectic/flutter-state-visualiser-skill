# Author and import a scenario

Copy [the data-only template](../assets/scenarios/example.json) to start. Reuse the same runner for source maps, inference, lessons, and captured events. A scenario ID is lowercase kebab case. Use distinct IDs across a gallery.

## Baseline and events

- `id`, `title`, `summary`, `evidence`, `lanes`, `initial`, `intro`, and `actions` are required. Evidence values are `simulation`, `static`, and `inferred`. Add a `provenance` string to explain how static or inferred claims were obtained.
- `lanes` contain `id`, `title`, and optional `detail`. A node contains a stable `id`, lane ID, zero-based `row`, `kind`, `label`, and `detail`. Kind values are `widget`, `element`, `render`, `state`, `model`, `listener`, `dependency`, `output`, and `source`. Use an optional `parent` for collapsible hierarchy and explicit edges for visible links.
- `initial.nodes`, `initial.facts`, and optional `initial.edges` define the baseline. An edge has `from`, `to`, `kind` (`tree`, `mapping`, `ownership`, or `dependency`) and optional `label`. Facts use scalar values.
- `intro` and each event have a `kind`, `title`, and `text` with `beginner`, `developer`, and `internals` strings. Kinds are `setup`, `input`, `state`, `schedule`, `build`, `reconcile`, `layout`, `paint`, `composite`, `notify`, `dependency`, `lifecycle`, `error`, and `observation`.
- Each action has an `id`, `title`, and `steps` array. Steps can set `focus`, `ref`, add nodes via `add`, modify existing nodes via an ID-to-fields `patch`, drop IDs via `remove`, set `facts`, add counter deltas in `counts`, and replace current edge visibility with `edges`. Set edge overrides on each affected step. Remaining steps use the baseline edges. Keep disposed objects present with a `disposed` status when their history matters.
- Supported node statuses are `new`, `reused`, `dirty`, `disposed`, `updated`, and `active`. Dirty and disposed persist until explicitly changed. Other statuses mark the current event and clear on the next step.
- Optional `files` contain `name` and `content`, and can specify `path` and `startLine`. A `ref` on a node or event points to a zero-based `file`, one-based local `line`, and optional inclusive `end`. The UI adds the original line offset. Use excerpts or explicit pseudocode only where needed.
- Optional `sources` entries take a `title` and HTTP(S) `url`. An optional `challenge` gives a `prompt`, `options`, zero-based `answer`, `action` ID and `feedback`. Optional `metricNames` pins visible counters at zero before any relevant event.

Every action starts from the same baseline unless an explicit setup step changes its assumptions. The comparison shows terminal facts and both event sequences. For dynamic examples maintained in this repository, action steps and the initial snapshot may be pure functions of numeric input values or a constrained drag order.

## User-supplied observations

Use `--trace capture.json` for an actual capture. Use the scenario fields above except `evidence`, `provenance`, and `actions`. Add `schemaVersion: 1`, `metadata` with nonempty strings `platform`, `flutter`, `capture`, and `scope`, and an `events` array. Every event requires a nonnegative, nondecreasing integer `timestampUs` from the capture clock. The importer preserves those timestamps and treats playback speed as a reading aid. Attach only observed facts and counts. Use a different project scenario for inferred edges or missing events. Raw DevTools traces and arbitrary Dart execution are outside this format.

For a Flutter DevTools Performance export, use `--devtools snapshot.json`. The adapter reads `performance.flutterFrames`, preserves the original frame timestamps and microsecond fields, and uses the exported refresh rate if present. Longer recordings are split into consecutive groups of 60 observations for navigation. The display-interval comparison is contextual. Presentation deadlines, widget-level work, and arbitrary JSON or Perfetto timeline payloads are outside this adapter’s scope.

The generator checks the baseline, references, graph topology, evidence labels, event ordering, and measured timestamps. It cannot verify the truth of a source claim or the authenticity of a supplied runtime recording.
