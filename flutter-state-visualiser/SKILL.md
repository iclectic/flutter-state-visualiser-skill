---
name: flutter-state-visualiser
description: Generate offline interactive Flutter state and framework visualisations from questions, Dart snippets, existing projects, or supplied observations. Use for rebuilds, element identity, keys, lifecycle, render phases, inherited dependencies, and state management comparisons.
license: MIT
---

# Flutter State Visualiser

Generate a standalone HTML replay with the bundled lab engine. Use Node.js 22+ and a browser with import maps. The optional AST scan needs Dart 3.9+. Resolve command paths from this skill directory and write outputs to the user's requested workspace destination.

1. Identify the interaction, the state owner, and the identity or dependency the user wants to understand. For a general question, run `node scripts/generate.mjs --list` and select the closest built-in lab. Use `--gallery` for a workshop or several `--scenario ID` flags for a focused collection. Use a built-in as a comparison alongside project-specific evidence where it helps.
2. For supplied code, follow the actual callback, ownership, configuration, context, and dependency path. Read [project-analysis.md](references/project-analysis.md) for a read-only AST scan, optional symbol resolution, and source mapping. Check package and SDK constraints against explicit versions or captured environment information. Treat dynamic behavior and unresolved calls as uncertainty.
3. For a new interaction or comparison, read [scenario-format.md](references/scenario-format.md). Author data-only JSON from the template and pass it with `--custom`. Use `--trace` for structured observations with capture provenance and timestamps, or `--devtools` for frame timings in a Flutter DevTools Performance export. Cite the relevant contracts and consult [framework-behavior.md](references/framework-behavior.md) when modeling internals or package behavior.
4. Render and check the artifact. For example:

   ```sh
   node scripts/generate.mjs --scenario provider --depth developer --out provider-lab.html
   node scripts/generate.mjs --custom project-scenario.json --out project-lab.html
   ```

   Open the HTML locally. Exercise the user's action, a backward step, source highlighting, and the key state or identity transition. Check narrow layout and keyboard node selection when browser tooling is available. Use execution counts only for a defined simulation or measured scope. Give the user the generated artifact, evidence type, and any material uncertainty.

Keep Widget configurations, Element and State identities, render objects, dependency invalidation, and rendering work distinct. Label pseudocode, omitted framework nodes, instrumented observations and inferred paths in the explanation. The lab steps through predefined events and does not execute the displayed Dart. Keep inspected projects read-only and ask before publishing or sending captured source or telemetry externally.
