// A test capture for the structured trace importer. Timings are observation
// timestamps within a local widget test and are not frame durations.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'framework_test.dart' show Counter, CounterState, screen;

Map<String, String> explanation(String text) => {
  'beginner': text,
  'developer': text,
  'internals': text,
};

void main() {
  testWidgets('capture a synchronous mutation and subsequent widget build', (
    tester,
  ) async {
    final key = GlobalKey<CounterState>();
    var builds = 0;
    await tester.pumpWidget(screen(Counter(key: key, built: () => builds++)));
    final clock = Stopwatch()..start();
    final baselineBuilds = builds;
    final events = <Map<String, Object>>[];

    void record(String title, String text, String visible) {
      events.add({
        'kind': 'observation',
        'title': title,
        'timestampUs': clock.elapsedMicroseconds,
        'text': explanation(text),
        'focus': 'counter',
        'facts': {
          'In memory': key.currentState!.count,
          'On screen': visible,
          'Build calls since baseline': builds - baselineBuilds,
        },
      });
    }

    key.currentState!.batch();
    expect(find.text('Count: 0'), findsOneWidget);
    record(
      'After both callbacks',
      'Both mutations returned. The widget test still found Count: 0.',
      'Count: 0',
    );
    await tester.pump();
    expect(find.text('Count: 2'), findsOneWidget);
    record(
      'After the next test pump',
      'The test found Count: 2 and observed one additional CounterState.build call.',
      'Count: 2',
    );
    expect(builds - baselineBuilds, 1);

    final path = Platform.environment['FSV_TRACE_OUT'];
    final flutter = Platform.environment['FSV_CAPTURE_FLUTTER'];
    if (path == null || flutter == null) return;
    File(path).writeAsStringSync(
      const JsonEncoder.withIndent('  ').convert({
        'schemaVersion': 1,
        'id': 'recorded-counter',
        'title': 'Recorded Counter Widget Test',
        'summary': 'Inspect two observations taken before and after a Flutter widget test pump.',
        'metadata': {
          'platform': Platform.operatingSystem,
          'flutter': flutter,
          'capture': 'CounterState.build counter, widget test finder and a monotonic Stopwatch',
          'scope': 'One local widget test. Probe timestamps mark observation order and do not measure frame performance.',
        },
        'lanes': [
          {'id': 'test', 'title': 'Observed test scope'},
        ],
        'initial': {
          'nodes': [
            {
              'id': 'counter',
              'lane': 'test',
              'row': 0,
              'kind': 'state',
              'label': 'CounterState',
              'detail': 'Widget test probe for the selected Counter.',
            },
          ],
          'facts': {
            'In memory': 0,
            'On screen': 'Count: 0',
            'Build calls since baseline': 0,
          },
        },
        'intro': {
          'kind': 'setup',
          'title': 'Initial widget test mount',
          'text': explanation(
            'The clock starts after initial mounting. This baseline comes from the widget test setup.',
          ),
        },
        'events': events,
      }),
    );
  });
}
