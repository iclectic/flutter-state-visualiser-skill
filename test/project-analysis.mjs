import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dart = process.argv[2] ?? 'dart';
const root = fileURLToPath(new URL('../', import.meta.url));
const analyzer = resolve(root, 'flutter-state-visualiser/tools/analyzer');
const fixture = resolve(root, 'fixtures/flutter_probe');
const dartArgs = process.argv[2]
  ? ['--disable-dart-dev', '--packages=.dart_tool/package_config.json', 'bin/scan.dart']
  : ['run', 'bin/scan.dart'];
const scan = (...args) => JSON.parse(execFileSync(dart, [...dartArgs, fixture, ...args], {
  encoding: 'utf8', cwd: analyzer,
}));
const file = resolve(fixture, 'lib/main.dart');
const original = await readFile(file, 'utf8');

const syntax = scan();
assert.equal(syntax.files[0].analysis, 'syntax');
assert.equal(syntax.files[0].parserDiagnostics.length, 0);
assert.ok(syntax.findings.some(finding => finding.label === 'context.watch()' && !finding.targetLibrary));

const resolved = scan('--resolve');
assert.equal(resolved.files[0].analysis, 'resolved');
assert.equal(resolved.files[0].diagnostics.length, 0);
assert.match(resolved.sdkEvidence.flutterSdkFromPackageConfig.flutterVersion, /^3\./);
const watch = resolved.findings.find(finding => finding.label === 'context.watch()');
assert.equal(watch?.targetLibrary, 'package:provider/src/provider.dart');
assert.match(watch.observation, /whole-model/);
assert.ok(resolved.findings.some(finding => finding.label === 'context.select()' && !finding.observation));

const scenario = scan('--resolve', '--scenario');
assert.ok(scenario.initial.edges.some(edge => edge.label === 'Lexically contains'));
assert.ok(scenario.initial.nodes.some(node => node.label === 'context.watch()'));
for (const finding of scenario.initial.nodes) {
  const excerpt = scenario.files[finding.ref.file];
  const visibleLine = excerpt.content.split('\n')[finding.ref.line - 1];
  assert.equal(visibleLine, original.split('\n')[excerpt.startLine + finding.ref.line - 2]);
}
assert.equal(await readFile(file, 'utf8'), original);
console.log('Read-only syntax and resolved scans preserved source locations and identified the Provider subscription.');
