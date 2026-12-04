import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

class Scope extends InheritedWidget {
  const Scope(this.value, {required super.child});

  final int value;

  @override
  bool updateShouldNotify(Scope oldWidget) => value != oldWidget.value;
}

class RevisionNotifier extends InheritedNotifier<ValueNotifier<int>> {
  const RevisionNotifier({required super.notifier, required super.child});
}

class Probe extends StatefulWidget {
  const Probe({required this.record, required this.label, super.key});

  final ValueChanged<String> record;
  final String label;

  @override
  State<Probe> createState() {
    record('createState');
    return ProbeState();
  }
}

class ProbeState extends State<Probe> {
  @override
  void initState() {
    super.initState();
    widget.record('initState');
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    widget.record('didChangeDependencies');
  }

  @override
  void didUpdateWidget(Probe oldWidget) {
    super.didUpdateWidget(oldWidget);
    widget.record('didUpdateWidget');
  }

  @override
  void deactivate() {
    widget.record('deactivate');
    super.deactivate();
  }

  @override
  void activate() {
    super.activate();
    widget.record('activate');
  }

  @override
  void dispose() {
    widget.record('dispose');
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    context.dependOnInheritedWidgetOfExactType<Scope>();
    widget.record('build');
    return const SizedBox.shrink();
  }
}

class CountingPainter extends CustomPainter {
  CountingPainter(Listenable listenable, this.recordPaint)
    : super(repaint: listenable);

  final VoidCallback recordPaint;

  @override
  void paint(Canvas canvas, Size size) {
    recordPaint();
    canvas.drawCircle(const Offset(8, 8), 2, Paint());
  }

  @override
  bool shouldRepaint(CountingPainter oldDelegate) => false;
}

class LayoutProbe extends SingleChildRenderObjectWidget {
  const LayoutProbe(this.recordLayout, {required super.child});

  final VoidCallback recordLayout;

  @override
  RenderProxyBox createRenderObject(BuildContext context) =>
      CountingRenderBox(recordLayout);
}

class CountingRenderBox extends RenderProxyBox {
  CountingRenderBox(this.recordLayout);

  final VoidCallback recordLayout;

  @override
  void performLayout() {
    recordLayout();
    super.performLayout();
  }
}

void main() {
  testWidgets(
    'lifecycle tracks matching updates, dependency changes and disposal',
    (tester) async {
      final calls = <String>[];
      final probe = Probe(record: calls.add, label: 'first');
      await tester.pumpWidget(Scope(1, child: probe));
      final original = tester.state<ProbeState>(find.byType(Probe));
      expect(calls, [
        'createState',
        'initState',
        'didChangeDependencies',
        'build',
      ]);

      calls.clear();
      await tester.pumpWidget(Scope(1, child: probe));
      expect(calls, isEmpty);

      await tester.pumpWidget(Scope(2, child: probe));
      expect(calls, ['didChangeDependencies', 'build']);

      calls.clear();
      await tester.pumpWidget(
        Scope(
          2,
          child: Probe(record: calls.add, label: 'second'),
        ),
      );
      expect(calls, ['didUpdateWidget', 'build']);
      expect(tester.state<ProbeState>(find.byType(Probe)), same(original));

      calls.clear();
      await tester.pumpWidget(const SizedBox.shrink());
      expect(calls, ['deactivate', 'dispose']);
      expect(original.mounted, isFalse);
    },
  );

  testWidgets('same-frame GlobalKey move activates the same State', (
    tester,
  ) async {
    final calls = <String>[];
    final key = GlobalKey<ProbeState>();
    final probe = Probe(record: calls.add, label: 'moving', key: key);
    Widget slots({required bool left}) => Directionality(
      textDirection: TextDirection.ltr,
      child: Row(
        children: [
          KeyedSubtree(
            key: const ValueKey('left'),
            child: left ? probe : const SizedBox.shrink(),
          ),
          KeyedSubtree(
            key: const ValueKey('right'),
            child: left ? const SizedBox.shrink() : probe,
          ),
        ],
      ),
    );
    await tester.pumpWidget(slots(left: true));
    final original = key.currentState!;
    calls.clear();
    await tester.pumpWidget(slots(left: false));
    expect(key.currentState, same(original));
    expect(calls, containsAllInOrder(['deactivate', 'activate', 'build']));
    expect(calls, isNot(contains('dispose')));
  });

  testWidgets('InheritedNotifier coalesces notifications before a build', (
    tester,
  ) async {
    final revision = ValueNotifier<int>(0);
    addTearDown(revision.dispose);
    var builds = 0;
    await tester.pumpWidget(
      RevisionNotifier(
        notifier: revision,
        child: Builder(
          builder: (context) {
            context.dependOnInheritedWidgetOfExactType<RevisionNotifier>();
            builds++;
            return const SizedBox.shrink();
          },
        ),
      ),
    );
    revision.value++;
    revision.value++;
    expect(builds, 1);
    await tester.pump();
    expect(builds, 2);
  });

  testWidgets(
    'CustomPainter repaint Listenable skips widget build and layout',
    (tester) async {
      final position = ValueNotifier<int>(0);
      addTearDown(position.dispose);
      var (builds, layouts, paints) = (0, 0, 0);
      await tester.pumpWidget(
        Builder(
          builder: (context) {
            builds++;
            return RepaintBoundary(
              child: LayoutProbe(
                () => layouts++,
                child: CustomPaint(
                  painter: CountingPainter(position, () => paints++),
                ),
              ),
            );
          },
        ),
      );
      expect((builds, layouts, paints), (1, 1, 1));
      position.value++;
      await tester.pump();
      expect((builds, layouts, paints), (1, 1, 2));
    },
  );
}
