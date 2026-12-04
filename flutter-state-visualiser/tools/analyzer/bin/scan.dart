import 'dart:convert';
import 'dart:io';

import 'package:analyzer/dart/analysis/analysis_context_collection.dart';
import 'package:analyzer/dart/analysis/results.dart';
import 'package:analyzer/dart/analysis/utilities.dart';
import 'package:analyzer/dart/ast/ast.dart';
import 'package:analyzer/dart/ast/visitor.dart';
import 'package:analyzer/dart/element/element.dart';
import 'package:analyzer/source/line_info.dart';
import 'package:path/path.dart' as p;
import 'package:yaml/yaml.dart';

const lifecycle = {
  'createState',
  'initState',
  'didChangeDependencies',
  'didUpdateWidget',
  'deactivate',
  'activate',
  'dispose',
  'build',
};
const signals = {
  'setState': 'state',
  'notifyListeners': 'state',
  'emit': 'state',
  'addListener': 'dependency',
  'removeListener': 'dependency',
  'listen': 'dependency',
  'watch': 'dependency',
  'select': 'dependency',
  'read': 'dependency',
  'of': 'dependency',
  'dependOnInheritedWidgetOfExactType': 'dependency',
};
const components = {
  'Provider',
  'ChangeNotifierProvider',
  'MultiProvider',
  'Consumer',
  'Selector',
  'ProviderScope',
  'ConsumerWidget',
  'ConsumerStatefulWidget',
  'BlocProvider',
  'BlocBuilder',
  'BlocSelector',
  'BlocListener',
  'FutureBuilder',
  'StreamBuilder',
  'ListenableBuilder',
  'ValueListenableBuilder',
  'AnimatedBuilder',
  'StatefulBuilder',
  'InheritedNotifier',
  'RepaintBoundary',
  'ValueKey',
  'ObjectKey',
  'UniqueKey',
  'GlobalKey',
};
const nameTargets = {
  'State',
  'StatefulWidget',
  'StatelessWidget',
  'InheritedWidget',
  'ChangeNotifier',
  'ValueNotifier',
  'Cubit',
  'Bloc',
  'Notifier',
  'AsyncNotifier',
  'ConsumerWidget',
  'ConsumerStatefulWidget',
  'ConsumerState',
  'InheritedNotifier',
};

class Inventory extends RecursiveAstVisitor<void> {
  Inventory(this.path, this.lines, {required this.resolved});
  final String path;
  final LineInfo lines;
  final bool resolved;
  final findings = <Map<String, Object>>[];
  final imports = <String>[];
  final owners = <String>[];
  final methods = <String>[];
  final widgetOffsets = <int>[];

  void record(
    String category,
    String label,
    AstNode node, {
    Element? target,
    bool hasTarget = false,
    String? observation,
  }) {
    final owner = owners.isEmpty ? null : owners.last;
    final method = methods.isEmpty ? null : methods.last;
    final source = node.toSource();
    final uri = target?.library?.uri;
    findings.add({
      'category': category,
      'label': label,
      'path': path,
      'line': lines.getLocation(node.offset).lineNumber,
      'column': lines.getLocation(node.offset).columnNumber,
      'offset': node.offset,
      if (widgetOffsets.isNotEmpty) 'enclosingWidgetOffset': widgetOffsets.last,
      if (owner != null) 'owner': owner,
      if (method != null) 'method': method,
      if (resolved && hasTarget)
        'resolution': uri == null ? 'unresolved' : 'resolved',
      if (uri != null) 'targetLibrary': uri.toString(),
      if (uri != null) 'target': target!.displayName,
      if (observation != null) 'observation': observation,
      'syntax': source.length > 170 ? '${source.substring(0, 169)}…' : source,
    });
  }

  @override
  void visitImportDirective(ImportDirective node) {
    final uri = node.uri.stringValue;
    if (uri != null) imports.add(uri);
    super.visitImportDirective(node);
  }

  @override
  void visitClassDeclaration(ClassDeclaration node) {
    final owner = node.namePart.typeName.lexeme;
    owners.add(owner);
    final base = node.extendsClause?.superclass.name.lexeme;
    if (nameTargets.contains(base))
      record('ownership', '$owner extends $base', node.namePart);
    super.visitClassDeclaration(node);
    owners.removeLast();
  }

  @override
  void visitMethodDeclaration(MethodDeclaration node) {
    final method = node.name.lexeme;
    methods.add(method);
    if (owners.isNotEmpty && lifecycle.contains(method))
      record('lifecycle', method, node);
    super.visitMethodDeclaration(node);
    methods.removeLast();
  }

  @override
  void visitFieldDeclaration(FieldDeclaration node) {
    if (owners.isNotEmpty &&
        !node.fields.isConst &&
        !node.fields.isFinal &&
        !node.isStatic) {
      for (final field in node.fields.variables) {
        record('ownership', 'Field ${field.name.lexeme}', field);
      }
    }
    super.visitFieldDeclaration(node);
  }

  @override
  void visitMethodInvocation(MethodInvocation node) {
    final name = node.methodName.name;
    final kind = signals[name];
    if (kind != null) {
      final receiver = node.target?.toSource();
      final target = node.methodName.element;
      final library = target?.library?.uri;
      final broad =
          name == 'watch' &&
          methods.lastOrNull == 'build' &&
          library?.scheme == 'package' &&
          library!.path.startsWith('provider/');
      record(
        kind,
        receiver == null ? '$name()' : '$receiver.$name()',
        node,
        target: target,
        hasTarget: true,
        observation: broad
            ? 'The supplied BuildContext registers a whole-model Provider subscription. Check which element owns that context when reasoning about rebuild scope.'
            : null,
      );
    }
    // A parse-only tree can represent an unprefixed creation without "new"
    // as a method invocation. Include these syntactic constructor candidates.
    if (!resolved && components.contains(name))
      record('composition', name, node);
    super.visitMethodInvocation(node);
  }

  @override
  void visitInstanceCreationExpression(InstanceCreationExpression node) {
    final name = node.constructorName.type.name.lexeme;
    final type = node.constructorName.type.element;
    final widget =
        type is InterfaceElement &&
        (isFlutterWidget(type) ||
            type.allSupertypes.any(
              (supertype) => isFlutterWidget(supertype.element),
            ));
    if (widget || components.contains(name)) {
      record(
        'composition',
        name,
        node,
        target: node.constructorName.element,
        hasTarget: true,
      );
    }
    if (widget) widgetOffsets.add(node.offset);
    super.visitInstanceCreationExpression(node);
    if (widget) widgetOffsets.removeLast();
  }

  @override
  void visitNamedExpression(NamedExpression node) {
    final label = node.name.label.name;
    if (label == 'key') record('composition', 'key argument', node);
    if (label.startsWith('on') && node.expression is FunctionExpression) {
      record('state', '$label callback', node);
    }
    super.visitNamedExpression(node);
  }
}

bool isFlutterWidget(InterfaceElement element) =>
    element.name == 'Widget' &&
    element.library.uri.scheme == 'package' &&
    element.library.uri.path.startsWith('flutter/');

const syntaxLimitations =
    'Syntax-only AST inventory. Call names are candidates. Imports, types and '
    'overrides are unresolved. Generated or conditional composition and runtime '
    'rebuilds need separate evidence.';
const resolvedLimitations =
    'Dart symbol resolution uses the project’s existing package configuration. '
    'Composition edges show lexical nesting. Dynamic dispatch, generated '
    'structures and rebuild counts require separate evidence.';

Map<String, Object?> readYaml(String path) {
  final file = File(path);
  if (!file.existsSync()) return {};
  final document = loadYaml(file.readAsStringSync());
  if (document is! YamlMap) return {};
  return jsonDecode(jsonEncode(document)) as Map<String, Object?>;
}

Map<String, Object?> sdkEvidence(String root) {
  final versions = <String, Object?>{
    'analyzerDart': Platform.version.split(' ').first,
  };
  final config = File(p.join(root, '.dart_tool', 'package_config.json'));
  if (!config.existsSync()) return versions;
  try {
    final data = jsonDecode(config.readAsStringSync());
    if (data is! Map<String, dynamic>) return versions;
    if (data['generatorVersion'] case final String version) {
      versions['packageConfigGeneratorVersion'] = version;
    }
    if (data['packages'] case final List packages) {
      for (final package in packages.whereType<Map<String, dynamic>>()) {
        if (package['name'] != 'flutter' || package['rootUri'] is! String)
          continue;
        final location = config.uri.resolve(package['rootUri'] as String);
        if (location.scheme != 'file') break;
        final versionFile = File(
          p.normalize(
            p.join(
              p.fromUri(location),
              '..',
              '..',
              'bin',
              'cache',
              'flutter.version.json',
            ),
          ),
        );
        if (!versionFile.existsSync()) break;
        final sdk = jsonDecode(versionFile.readAsStringSync());
        if (sdk is Map<String, dynamic>) {
          versions['flutterSdkFromPackageConfig'] = {
            for (final name in [
              'flutterVersion',
              'frameworkRevision',
              'dartSdkVersion',
            ])
              if (sdk[name] is String) name: sdk[name],
          };
        }
        break;
      }
    }
  } on FormatException {
    versions['note'] = 'SDK metadata is malformed.';
  } on FileSystemException {
    versions['note'] = 'SDK metadata could not be read.';
  }
  return versions;
}

Map<String, Object> description(String summary) => {
  'beginner': summary,
  'developer': summary,
  'internals': summary,
};

Map<String, Object> makeScenario(
  String path,
  List<Map<String, Object>> entries,
  Map<String, List<String>> sourceLines,
  Map<String, Object?> manifest,
  String limitations, {
  required bool requestedResolution,
}) {
  final files = <Map<String, Object>>[];
  final nodes = <Map<String, Object>>[];
  final events = <Map<String, Object>>[];
  final edges = <Map<String, String>>[];
  final composition = <(String, int), String>{};
  const categories = [
    ('ownership', 'State owners', {'ownership', 'lifecycle'}),
    ('state', 'State changes', {'state'}),
    ('composition', 'Widget composition', {'composition'}),
    ('dependencies', 'Subscriptions', {'dependency'}),
  ];
  for (final (laneId, _, matches) in categories) {
    final findings = entries
        .where((entry) => matches.contains(entry['category']))
        .take(4);
    var row = 0;
    for (final entry in findings) {
      final filePath = entry['path'] as String;
      final line = entry['line'] as int;
      final lines = sourceLines[filePath]!;
      final start = (line - 4).clamp(0, lines.length - 1);
      final end = (line + 3).clamp(start + 1, lines.length);
      final sourceRef = {'file': files.length, 'line': line - start};
      files.add({
        'name': '${p.basename(filePath)}:$line',
        'path': filePath,
        'startLine': start + 1,
        'content': lines.sublist(start, end).join('\n'),
      });
      final id = 'finding-${nodes.length + 1}';
      final descriptionText = '$filePath:$line · ${entry['syntax']}';
      final target = entry['targetLibrary'];
      final basis = target != null
          ? ' Resolved to $target.'
          : entry['resolution'] == 'unresolved'
          ? ' Call target is unresolved.'
          : '';
      final observation = entry['observation'];
      nodes.add({
        'id': id,
        'lane': laneId,
        'row': row++,
        'kind': 'source',
        'label': entry['label']!,
        'detail': '$descriptionText$basis',
        'ref': sourceRef,
      });
      events.add({
        'kind': 'observation',
        'title': entry['label']!,
        'text': description(
          'Found in source at $descriptionText.$basis${observation == null ? '' : ' $observation'}',
        ),
        'focus': id,
        'ref': sourceRef,
      });
      if (entry['category'] == 'composition') {
        composition[(filePath, entry['offset'] as int)] = id;
      }
      final enclosing = entry['enclosingWidgetOffset'];
      if (enclosing is int) {
        final parent = composition[(filePath, enclosing)];
        if (parent != null) {
          edges.add({
            'from': parent,
            'to': id,
            'kind': 'mapping',
            'label': 'Lexically contains',
          });
          nodes.last['parent'] = parent;
        }
      }
    }
  }
  if (nodes.isEmpty) {
    nodes.add({
      'id': 'scope',
      'lane': 'ownership',
      'row': 0,
      'kind': 'source',
      'label': 'Source scope',
      'detail': 'No matching syntactic signals in the scanned Dart files.',
    });
    events.add({
      'kind': 'observation',
      'title': 'Review the scanned scope',
      'text': description(limitations),
    });
  }
  final name = manifest['name'] ?? p.basename(path);
  return {
    'id': 'source-inventory',
    'title': 'Flutter source map · $name',
    'short': 'Project source map',
    'summary':
        'Inspect evidence from this project’s Dart source and follow each finding to its original line.',
    'evidence': 'static',
    'provenance': limitations,
    'lanes': [
      for (final (id, title, _) in categories)
        {
          'id': id,
          'title': title,
          'detail': requestedResolution
              ? 'Static source findings'
              : 'Syntactic candidates',
        },
    ],
    'files': files,
    'initial': {
      'nodes': nodes,
      'edges': edges,
      'facts': {
        'Findings': entries.length,
        'Shown': events.length,
        'Scope': requestedResolution ? 'Resolution requested' : 'Syntax only',
      },
    },
    'intro': {
      'kind': 'setup',
      'title': 'Inspect the source inventory',
      'text': description(limitations),
    },
    'actions': [
      {'id': 'inspect', 'title': 'Follow source findings', 'steps': events},
    ],
    'sources': [
      {'title': 'Dart analyzer', 'url': 'https://pub.dev/packages/analyzer'},
    ],
  };
}

Future<void> main(List<String> args) async {
  if (args.isEmpty ||
      args.skip(1).any((arg) => !{'--scenario', '--resolve'}.contains(arg))) {
    stderr.writeln(
      'Usage: dart run bin/scan.dart PATH [--scenario] [--resolve]',
    );
    exitCode = 64;
    return;
  }
  final target = p.normalize(p.absolute(args.first));
  final single = FileSystemEntity.typeSync(target) == FileSystemEntityType.file;
  final root = single ? p.dirname(target) : target;
  final lib = Directory(p.join(root, 'lib'));
  if ((single && p.extension(target) != '.dart') ||
      (!single && !lib.existsSync())) {
    stderr.writeln('Provide a Dart file or a project with a lib directory.');
    exitCode = 66;
    return;
  }
  final manifest = readYaml(p.join(root, 'pubspec.yaml'));
  final lock = readYaml(p.join(root, 'pubspec.lock'));
  final metadata = readYaml(p.join(root, '.metadata'));
  final paths = single
      ? [target]
      : (lib
            .listSync(recursive: true, followLinks: false)
            .whereType<File>()
            .map((file) => file.path)
            .where((path) => p.extension(path) == '.dart')
            .toList()
          ..sort());
  final findings = <Map<String, Object>>[];
  final reports = <Map<String, Object>>[];
  final sourceLines = <String, List<String>>{};
  final requestedResolution = args.contains('--resolve');
  final limitations = requestedResolution
      ? resolvedLimitations
      : syntaxLimitations;
  final contexts = requestedResolution && paths.isNotEmpty
      ? AnalysisContextCollection(
          includedPaths: [single ? target : lib.path],
          sdkPath: p.dirname(p.dirname(Platform.resolvedExecutable)),
        )
      : null;
  try {
    for (final file in paths) {
      final path = p.relative(file, from: root);
      final content = File(file).readAsStringSync();
      final result = await contexts
          ?.contextFor(file)
          .currentSession
          .getResolvedUnit(file);
      final resolved = result is ResolvedUnitResult ? result : null;
      final parsed = resolved == null
          ? parseString(content: content, path: file, throwIfDiagnostics: false)
          : null;
      final unit = resolved?.unit ?? parsed!.unit;
      final lines = resolved?.lineInfo ?? parsed!.lineInfo;
      final visitor = Inventory(path, lines, resolved: resolved != null);
      unit.accept(visitor);
      findings.addAll(visitor.findings);
      final diagnostics = (resolved?.diagnostics ?? parsed!.errors)
          .map(
            (error) => {
              'line': lines.getLocation(error.offset).lineNumber,
              'code': error.diagnosticCode.name,
              'message': error.message,
            },
          )
          .toList();
      reports.add({
        'path': path,
        'imports': visitor.imports,
        'analysis': resolved != null ? 'resolved' : 'syntax',
        if (requestedResolution && resolved == null)
          'resolutionNote': 'No resolved unit was available.',
        if (resolved == null) 'parserDiagnostics': diagnostics,
        if (resolved != null) 'diagnostics': diagnostics,
      });
      if (visitor.findings.isNotEmpty) {
        sourceLines[path] = const LineSplitter().convert(content);
      }
    }
  } finally {
    await contexts?.dispose();
  }
  final report = {
    'evidence': 'static',
    'limitations': limitations,
    'project': manifest['name'],
    'sdkConstraints': manifest['environment'],
    'sdkEvidence': sdkEvidence(root),
    'lockfileSdkConstraints': lock['sdks'],
    'projectMetadata': metadata['version'],
    'declaredDependencies': manifest['dependencies'],
    'lockedDependencies': lock['packages'],
    'files': reports,
    'findings': findings,
  };
  final output = args.contains('--scenario')
      ? makeScenario(
          root,
          findings,
          sourceLines,
          manifest,
          limitations,
          requestedResolution: requestedResolution,
        )
      : report;
  stdout.writeln(const JsonEncoder.withIndent('  ').convert(output));
}
