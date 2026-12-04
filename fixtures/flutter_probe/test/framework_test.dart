import 'package:flutter/foundation.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_state_probe/main.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

Widget screen(Widget child) =>
    Directionality(textDirection: TextDirection.ltr, child: child);

class Counter extends StatefulWidget {
  const Counter({required this.built, super.key});
  final VoidCallback built;

  @override
  State<Counter> createState() => CounterState();
}

class CounterState extends State<Counter> {
  int count = 0;

  void batch() {
    setState(() => count++);
    setState(() => count++);
  }

  @override
  Widget build(BuildContext context) {
    widget.built();
    return Text('Count: $count');
  }
}

class RowItem extends StatefulWidget {
  const RowItem(this.label, {super.key});
  final String label;

  @override
  State<RowItem> createState() => RowItemState();
}

class RowItemState extends State<RowItem> {
  late final String initialLabel = widget.label;

  @override
  Widget build(BuildContext context) => Text('${widget.label}:$initialLabel');
}

void main() {
  testWidgets('setState mutates synchronously and batches widget builds', (
    tester,
  ) async {
    final key = GlobalKey<CounterState>();
    var builds = 0;
    await tester.pumpWidget(screen(Counter(key: key, built: () => builds++)));
    final element = tester.element(find.byType(Counter));
    final state = key.currentState!;
    final config = tester.widget<Text>(find.text('Count: 0'));
    final render = tester.renderObject<RenderParagraph>(find.byType(RichText));

    state.batch();
    expect(state.count, 2);
    expect(builds, 1);
    expect(find.text('Count: 0'), findsOneWidget);

    await tester.pump();
    expect(builds, 2);
    expect(key.currentState, same(state));
    expect(tester.element(find.byType(Counter)), same(element));
    expect(tester.widget<Text>(find.text('Count: 2')), isNot(same(config)));
    expect(
      tester.renderObject<RenderParagraph>(find.byType(RichText)),
      same(render),
    );

    state.count = 4;
    await tester.pump();
    expect(find.text('Count: 2'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    expect(state.mounted, isFalse);
    expect(state.batch, throwsFlutterError);
  });

  for (final mode in ['unkeyed', 'value', 'unique']) {
    testWidgets('stateful siblings reorder with $mode keys', (tester) async {
      Widget rows(List<String> labels) => screen(
        Column(
          children: [
            for (final label in labels)
              RowItem(
                label,
                key: switch (mode) {
                  'value' => ValueKey(label),
                  'unique' => UniqueKey(),
                  _ => null,
                },
              ),
          ],
        ),
      );
      await tester.pumpWidget(rows(['A', 'B', 'C']));
      final first = tester.state<RowItemState>(find.byType(RowItem).first);
      final last = tester.state<RowItemState>(find.byType(RowItem).last);
      await tester.pumpWidget(rows(['C', 'B', 'A']));
      final nextFirst = tester.state<RowItemState>(find.byType(RowItem).first);
      if (mode == 'unkeyed') {
        expect(nextFirst, same(first));
        expect(find.text('C:A'), findsOneWidget);
      } else if (mode == 'value') {
        expect(nextFirst, same(last));
        expect(find.text('C:C'), findsOneWidget);
      } else {
        expect(first.mounted, isFalse);
        expect(last.mounted, isFalse);
        expect(nextFirst, isNot(same(last)));
      }
    });
  }

  testWidgets('ObjectKey preserves rows by object identity', (tester) async {
    final firstObject = Object();
    final secondObject = Object();
    Widget rows(List<(String, Object)> items) => screen(
      Column(
        children: [
          for (final (label, object) in items)
            RowItem(label, key: ObjectKey(object)),
        ],
      ),
    );

    await tester.pumpWidget(rows([('A', firstObject), ('B', secondObject)]));
    final firstState = tester.state<RowItemState>(find.byType(RowItem).first);
    await tester.pumpWidget(rows([('B', secondObject), ('A', firstObject)]));
    expect(tester.state<RowItemState>(find.byType(RowItem).last), same(firstState));
    await tester.pumpWidget(rows([('B', Object()), ('A', Object())]));
    expect(firstState.mounted, isFalse);
  });

  test(
    'ChangeNotifier dispatches synchronously and removeListener detaches',
    () {
      final model = Profile();
      final calls = <String>[];
      void count() => calls.add('count');
      void name() => calls.add('name');
      model.addListener(count);
      model.addListener(name);
      model.notifyListeners();
      expect(calls, ['count', 'name']);
      calls.clear();
      model.removeListener(name);
      model.increment();
      expect(calls, ['count']);
      model.dispose();
    },
  );

  testWidgets(
    'watch is broad, select is field-specific and read adds no dependency',
    (tester) async {
      final model = Profile();
      addTearDown(model.dispose);
      final builds = <String, int>{};
      Widget tracked(String label, WidgetBuilder buildChild) => Builder(
        builder: (context) {
          builds.update(label, (count) => count + 1, ifAbsent: () => 1);
          return buildChild(context);
        },
      );

      Widget lab() => screen(
        ChangeNotifierProvider.value(
          value: model,
          child: Column(
            children: [
              tracked(
                'watch',
                (context) => Text('${context.watch<Profile>().count}'),
              ),
              tracked(
                'count',
                (context) => Text('${context.select((Profile p) => p.count)}'),
              ),
              tracked(
                'name',
                (context) => Text(context.select((Profile p) => p.username)),
              ),
              tracked(
                'read',
                (context) => GestureDetector(
                  onTap: () => context.read<Profile>().increment(),
                  child: const Text('read'),
                ),
              ),
            ],
          ),
        ),
      );

      await tester.pumpWidget(lab());
      await tester.tap(find.text('read'));
      await tester.pump();
      expect(builds, {'watch': 2, 'count': 2, 'name': 1, 'read': 1});
      model.rename();
      await tester.pump();
      expect(builds, {'watch': 3, 'count': 2, 'name': 2, 'read': 1});
      model.notifyListeners();
      await tester.pump();
      expect(builds, {'watch': 4, 'count': 2, 'name': 2, 'read': 1});
      await tester.pumpWidget(lab());
      expect(builds, {'watch': 5, 'count': 3, 'name': 3, 'read': 2});
    },
  );
}
