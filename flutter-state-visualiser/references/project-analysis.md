# Read-only project analysis

Use a supplied snippet directly, or run the optional local AST inventory for a project. It parses Dart syntax with `package:analyzer`. Dependency installation affects only the bundled analyzer package and pub cache.

```sh
cd flutter-state-visualiser/tools/analyzer
dart pub get
dart run bin/scan.dart /path/to/project > /tmp/flutter-source-report.json
dart run bin/scan.dart /path/to/project --scenario > /tmp/flutter-source-map.json
dart run bin/scan.dart /path/to/project --resolve --scenario > /tmp/flutter-resolved-map.json
```

A single Dart file is also accepted. The report records imports, diagnostics, source locations, lexical class and method ownership, mutable fields, provider and listener calls, lifecycle method names, and key arguments. For a project it reads `lib/`, the manifest, lockfile, and Flutter metadata when present. It reports the analyzer’s Dart SDK and, where available, the Flutter SDK version referenced by the existing package configuration. A lockfile SDK entry is a constraint. Request the actual runtime SDK when it matters. The scenario projects up to four findings per lane and keeps actual Dart excerpts and original line numbers.

Use `--resolve` when the analyzed project's packages are already configured. The analyzer records a resolved call or constructor’s declaring library, labels unresolved call targets, identifies resolved Widget subtypes, and flags direct whole-model Provider watches inside a build declaration. Composition edges represent lexical nesting. The scanner uses existing dependency metadata and does not fetch dependencies for the inspected project. Dynamic widget composition, DI, generated code, and runtime execution require further evidence.

Build a focused custom scenario from the report if the user asks “what happens when I tap this?” The inventory alone answers “where are the relevant declarations?” For an observed trace use the capture schema in [scenario-format.md](scenario-format.md). Keep capture events tied to their actual instrumentation scope.
