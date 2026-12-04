# Contributing

Start with behavior a developer can predict and verify. For a new scenario, name the contract, link the upstream API, and define the baseline, action, and outcome.

- Use the [scenario format](flutter-state-visualiser/references/scenario-format.md). Use JSON for a static, inferred, or captured scenario. For a built-in experiment with variable inputs, write a pure action generator and register it in the catalog.
- Keep identities stable only when the represented objects are stable. Label omitted intermediate nodes and version-sensitive methods. Keep all learning modes on the same sequence.
- Add a semantic test if a scenario changes ordering, identity, or invalidation. Use a Flutter widget test for observable framework behavior where practical. Pin the tested environment.
- Inspect the generated lab at desktop, tablet, and mobile widths. Cover both themes, keyboard controls, focus after seeking, and reduced motion.

## Test locally

```sh
node --test test/*.test.mjs
node flutter-state-visualiser/scripts/generate.mjs --gallery --out dist/index.html
(cd fixtures/flutter_probe && flutter pub get && flutter test)
```

Run `node test/skill-discovery.mjs` with Codex installed or `node test/claude-skill-discovery.mjs` with Claude Code installed to check local discovery and HTML generation. Both checks use temporary workspaces and run without a model prompt. After running `dart pub get` inside the bundled analyser package and `flutter pub get` in the test fixture, run `node test/project-analysis.mjs` to check syntax and resolved source mapping.

For browser automation, start an installed Chrome or Chromium with a disposable local profile.

```sh
chrome --headless --remote-debugging-port=0 --user-data-dir=/tmp/flutter-lab-chrome about:blank
```

Run the following command in another shell, then close the temporary Chrome instance.

```sh
node test/browser.mjs /tmp/flutter-lab-chrome dist/index.html docs/media
```

The runner disables networking during playback. It checks actions, scrubbing, responsive layouts, theme, keyboard selection, prediction, and presentation mode. Use a temporary screenshot directory for exploratory runs.

The DevTools adapter was also exercised with a local copy of the first eight frame records from a public Flutter issue. The fixture tests generate independent synthetic records for error and boundary cases. [Public DevTools export](https://github.com/flutter/flutter/issues/138615)

To produce another observation fixture, set `FSV_TRACE_OUT` to an output JSON path and `FSV_CAPTURE_FLUTTER` to the installed framework version when running `flutter test test/recorded_counter_test.dart`. Compare it with the bundled capture through the trace import command in the README.
