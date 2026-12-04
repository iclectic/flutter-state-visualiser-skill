import { node, edge, ref, file, source, flutter, lane, intro, steps } from '#model';

const widgets = `${flutter}/widgets`;
const makeStep = (kind, title, text, extra) => steps(kind, title, text[0], text[1], extra);

const lifecycle = {
  id: 'lifecycle', short: 'Stateful lifecycle', icon: 'timeline', group: 'Field guides',
  title: 'The Stateful Widget Lifecycle',
  summary: 'Follow a State through mounting, inherited changes, parent updates, same-frame moves and final disposal.',
  evidence: 'simulation',
  lanes: [lane('owner', 'Element', 'Mount and reconciliation'), lane('state', 'State', 'Callbacks and lifetime'), lane('inputs', 'Inputs', 'Parent and inherited changes')],
  files: [file('lifecycle.dart', `
class ExampleState extends State<Example> {
  @override
  void initState() { super.initState(); subscribe(); }

  @override
  void didChangeDependencies() { super.didChangeDependencies(); }

  @override
  void didUpdateWidget(covariant Example oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.source != widget.source) resubscribe();
  }

  @override
  void deactivate() { super.deactivate(); }

  @override
  void activate() { super.activate(); }

  @override
  void dispose() { unsubscribe(); super.dispose(); }

  @override
  Widget build(BuildContext context) => const SizedBox();
}`)],
  initial: {
    nodes: [
      node('element', 'owner', 0, 'element', 'StatefulElement', 'E1 · The owner of State once mounted.'),
      node('state', 'state', 0, 'state', 'ExampleState', 'S1 · Models one State lifetime.'),
      node('parent', 'inputs', 0, 'widget', 'Parent configuration', 'Can supply a new widget with the same type and key.'),
      node('dependency', 'inputs', 1, 'dependency', 'Inherited value', 'A tracked ancestor can invalidate a dependency.'),
    ],
    edges: [edge('element', 'state', 'ownership'), edge('parent', 'element', 'mapping'), edge('dependency', 'element', 'dependency')],
    facts: { Stage: 'Choose a lifecycle branch', Identity: 'S1' },
  },
  intro: intro('Lifecycle branches', 'Pick a change and see which callbacks belong to it.', 'Each experiment has its own starting branch. These callbacks are conditional.', 'The diagram models State callbacks around StatefulElement methods and build finalization.'),
  actions: [
    { id: 'mount', title: 'Initial mount', steps: [
      makeStep('lifecycle', 'Call createState', ['Flutter creates the memory for this widget.', 'A StatefulElement obtains a new State from StatefulWidget.createState.'], { focus: 'element', facts: { Stage: 'New State' }, patch: { state: { status: 'new' } } }),
      makeStep('lifecycle', 'Attach and call initState', ['The State sets up its work once.', 'The State is mounted by initState. Start subscriptions here, and establish inherited dependencies through didChangeDependencies or build.'], { focus: 'state', ref: ref(3), facts: { Mounted: true } }),
      makeStep('dependency', 'Call didChangeDependencies', ['Inherited data is available to use.', 'Flutter calls didChangeDependencies immediately after initState and again after tracked dependencies invalidate.'], { focus: 'dependency', ref: ref(6) }),
      makeStep('build', 'Run build', ['Flutter gets the widget descriptions for this State.', 'The newly mounted element performs its first build.'], { focus: 'element', ref: ref(24), counts: { Builds: 1 } }),
    ] },
    { id: 'parent', title: 'Matching parent update', steps: [
      makeStep('reconcile', 'Keep the existing State', ['A matching configuration updates the same live State.', 'Runtime type and key match. Replace State.widget and call didUpdateWidget with the old configuration.'], { focus: 'state', ref: ref(9, 0, 12), facts: { Mounted: true }, patch: { state: { status: 'reused' } } }),
      makeStep('build', 'Build after didUpdateWidget', ['The next build uses the new settings.', 'Flutter calls build after didUpdateWidget. A setState there adds no benefit to this build.'], { focus: 'element', ref: ref(24), counts: { Builds: 1 } }),
    ] },
    { id: 'dependency', title: 'Change an inherited value', steps: [
      makeStep('dependency', 'Invalidate an inherited dependency', ['A value this State uses changed above it.', 'Flutter informs the dependent Element. StatefulElement records the need to call State.didChangeDependencies before build.'], { focus: 'dependency', facts: { Mounted: true }, patch: { element: { status: 'dirty' } } }),
      makeStep('build', 'Call didChangeDependencies then build', ['The same State sees the new inherited value.', 'This branch does not require didUpdateWidget because the configuration itself need not change.'], { focus: 'state', ref: ref(6), counts: { Builds: 1 }, patch: { element: { status: 'active' } } }),
    ] },
    { id: 'move', title: 'Move a GlobalKey this frame', steps: [
      makeStep('lifecycle', 'Deactivate the subtree', ['The subtree leaves its old location.', 'An inactive State can still be mounted. A stable GlobalKey can allow reparenting before the same frame is finalized.'], { focus: 'state', ref: ref(15), facts: { Mounted: true, Stage: 'Inactive' } }),
      makeStep('lifecycle', 'Activate in the new location', ['The same State returns in another position.', 'When reparented, Flutter calls activate and schedules the subtree to build. Its inherited dependencies may need re-registration.'], { focus: 'state', ref: ref(18), facts: { Stage: 'Active again' }, patch: { state: { status: 'reused' } } }),
    ] },
    { id: 'remove', title: 'Remove and finalize', steps: [
      makeStep('lifecycle', 'Deactivate on removal', ['The subtree leaves the active tree.', 'A removed element remains eligible for same-frame reactivation until finalization.'], { focus: 'state', ref: ref(15), facts: { Mounted: true, Stage: 'Inactive' } }),
      makeStep('lifecycle', 'Dispose the unmounted State', ['The old State is done. Release its resources.', 'The inactive element was not reinserted. After unmount completes, mounted is false. A later insertion needs a new State.'], { focus: 'state', ref: ref(21, 0), facts: { Mounted: false, Stage: 'Finalized' }, patch: { state: { status: 'disposed' }, element: { status: 'disposed' } } }),
    ] },
  ],
  sources: [source('State lifecycle', `${widgets}/State-class.html`), source('GlobalKey reparenting', `${widgets}/GlobalKey-class.html`)],
};

const inherited = {
  id: 'inherited', short: 'Inherited dependencies', icon: 'split', group: 'Field guides',
  title: 'Inherited Dependencies',
  summary: 'See what happens when a descendant registers interest in an ancestor and when that ancestor decides to notify.',
  evidence: 'simulation',
  files: [file('palette.dart', `
class Palette extends InheritedWidget {
  const Palette({required this.revision, required super.child, super.key});
  final int revision;

  static Palette of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<Palette>()!;

  @override
  bool updateShouldNotify(Palette oldWidget) =>
      revision != oldWidget.revision;
}`)],
  lanes: [lane('ancestor', 'Ancestor', 'Scoped inherited value'), lane('tracking', 'Dependency', 'Registered interest'), lane('child', 'Descendants', 'Rebuild boundaries')],
  initial: {
    nodes: [
      node('scope', 'ancestor', 0, 'element', 'InheritedElement', 'Palette ancestor.', { ref: ref(1, 0, 3) }),
      node('relation', 'tracking', 0, 'dependency', 'Palette.of(context)', 'The call registers a dependency for the caller’s Element.', { ref: ref(5, 0, 6) }),
      node('dependent', 'child', 0, 'element', 'Palette-dependent view', 'Its context established an inherited dependency.'),
      node('sibling', 'child', 1, 'element', 'Independent sibling', 'Has no dependency on Palette.'),
    ],
    edges: [edge('scope', 'relation', 'dependency'), edge('relation', 'dependent', 'dependency')],
    facts: { Revision: 1 },
  },
  intro: intro('An ancestor can notify its dependents', 'One descendant uses this inherited value.', 'The dependent established a dependency by calling Palette.of from its own descendant context.', 'This timeline projects InheritedElement dependency notification. Stable child instances isolate the ancestor-change experiment.'),
  actions: [
    { id: 'change', title: 'Change revision', steps: [
      makeStep('reconcile', 'Update the inherited configuration', ['The scope now carries revision 2.', 'An equal-type, equal-key Palette updates the inherited element.'], { focus: 'scope', ref: ref(3), facts: { Revision: 2 } }),
      makeStep('dependency', 'Notify registered dependents', ['Only the views asking for this revision are told.', 'updateShouldNotify returns true. InheritedElement notifies registered dependents; this does not broadcast to arbitrary descendants.'], { focus: 'relation', ref: ref(9, 0, 10), patch: { dependent: { status: 'dirty' } } }),
      makeStep('build', 'Rebuild the dependent', ['The dependent reads the new revision.', 'A stateful dependent can run didChangeDependencies before build. The independent sibling receives no invalidation from this change.'], { focus: 'dependent', counts: { Builds: 1 }, patch: { dependent: { status: 'active' } } }),
    ] },
    { id: 'same', title: 'Keep the same revision', steps: [
      makeStep('dependency', 'Skip inherited notification', ['The revision stayed equal.', 'updateShouldNotify returns false. No dependent is invalidated by this update; a separate parent rebuild can still do work.'], { focus: 'scope', ref: ref(9, 0, 10), facts: { Invalidation: 'Skipped' } }),
    ] },
  ],
  sources: [source('InheritedWidget', `${widgets}/InheritedWidget-class.html`), source('InheritedNotifier', `${widgets}/InheritedNotifier-class.html`), source('Dependency registration', `${widgets}/BuildContext/dependOnInheritedWidgetOfExactType.html`)],
};

const boundaries = {
  id: 'boundaries', short: 'Rebuild & render boundaries', icon: 'layers', group: 'Field guides',
  title: 'From Build to Paint',
  summary: 'Compare a broad rebuild with a paint-only change. Inspect independent invalidation boundaries across a frame.',
  evidence: 'simulation',
  files: [file('boundary.dart', `
Widget dashboard(ValueNotifier<double> position) {
  return Stack(children: [
    const Sidebar(),
    RepaintBoundary(
      child: CustomPaint(painter: MovingDot(repaint: position)),
    ),
  ]);
}

// The existing CustomPainter listens to "position".
// Trigger a repaint by writing a different value.
void move(ValueNotifier<double> position) => position.value = 24;
`)],
  lanes: [lane('build', 'Build', 'Widget descriptions'), lane('layout', 'Layout', 'Constraints and sizes'), lane('render', 'Paint & composite', 'Layers and pixels')],
  initial: {
    nodes: [
      node('dashboard', 'build', 0, 'element', 'Dashboard element', 'An owner can rebuild the dashboard subtree.', { ref: ref(1) }),
      node('sidebar', 'build', 1, 'widget', 'const Sidebar()', 'A stable widget instance. Its Element can still rebuild due to its own invalidation.', { ref: ref(3) }),
      node('layout', 'layout', 0, 'render', 'RenderStack', 'Executes layout when dirty under the relevant constraints.'),
      node('paint', 'render', 0, 'render', 'Painter boundary', 'A RepaintBoundary limits paint invalidation propagation.', { ref: ref(4, 0, 6) }),
      node('layer', 'render', 1, 'render', 'Composited layer', 'The updated picture can be included in the scene.'),
    ],
    edges: [edge('dashboard', 'sidebar'), edge('dashboard', 'layout', 'mapping'), edge('layout', 'paint', 'mapping'), edge('paint', 'layer')],
    facts: { Position: 0, Timing: 'Not measured' },
  },
  intro: intro('A frame can do different kinds of work', 'A change might need a redraw without making new descriptions.', 'Build, layout, paint and compositing have separate invalidation rules.', 'Operation counts are schematic. The relative costs depend on content, device, mode and engine work.'),
  actions: [
    { id: 'paint-only', title: 'Move the painted dot', steps: [
      makeStep('notify', 'Update the painter’s Listenable', ['The painter hears the position changed.', 'CustomPainter.repaint signals its render object directly. This input is consumed by paint in this fixture.'], { focus: 'paint', ref: ref(12), facts: { Position: 24 } }),
      makeStep('paint', 'Repaint the boundary', ['Flutter redraws the dot in its layer.', 'RepaintBoundary separates paint invalidation. It does not define a general layout or build boundary.'], { focus: 'paint', counts: { Paints: 1 }, patch: { paint: { status: 'updated' } } }),
      makeStep('composite', 'Composite the changed layer', ['The updated picture contributes to the next frame.', 'Compositing assembles layers. Raster and UI-thread timings require profiling; this lab records neither.'], { focus: 'layer', counts: { Composites: 1 } }),
    ] },
    { id: 'build', title: 'Rebuild dashboard', steps: [
      makeStep('build', 'Rebuild the dashboard owner', ['The dashboard describes its children again.', 'An ancestor rebuild visits fresh child configurations. The stable const Sidebar instance can take the unchanged-widget path.'], { focus: 'dashboard', ref: ref(1, 0, 4), counts: { Builds: 1 }, patch: { sidebar: { status: 'reused' } } }),
      makeStep('reconcile', 'Keep existing size and pixels', ['Unchanged rendering inputs can keep their current result.', 'This branch assumes identical render properties and constraints. Whether layout or paint follows depends on what setters invalidate.'], { focus: 'layout', patch: { layout: { status: 'reused' } } }),
    ] },
  ],
  metricNames: ['Builds', 'Layouts', 'Paints', 'Composites'],
  sources: [source('CustomPainter repaint', `${flutter}/rendering/CustomPainter-class.html`), source('RepaintBoundary', `${widgets}/RepaintBoundary-class.html`), source('Flutter performance profiling', 'https://docs.flutter.dev/perf/ui-performance')],
};

const asyncStates = {
  id: 'async', short: 'Async state & stale results', icon: 'radio', group: 'Field guides',
  title: 'Async State and Stale Results',
  summary: 'Follow an asynchronous request through loading, success or failure, then replay an out-of-order result.',
  evidence: 'simulation',
  files: [file('request.dart', `
int generation = 0;

Future<void> reload() async {
  final request = ++generation;
  setState(() => status = 'loading');
  try {
    final value = await load();
    if (!mounted || request != generation) return;
    setState(() { data = value; status = 'ready'; });
  } catch (error) {
    if (!mounted || request != generation) return;
    setState(() => status = 'error');
  }
}
`)],
  lanes: [lane('task', 'Async work', 'Completion order'), lane('lifetime', 'Guard', 'Request ownership'), lane('view', 'UI model', 'Loading, ready or error')],
  initial: {
    nodes: [
      node('request', 'task', 0, 'source', 'Future result', 'The operation can complete after another request begins.', { ref: ref(7) }),
      node('guard', 'lifetime', 0, 'state', 'Generation + mounted', 'Reject results from a stale request or an unmounted State.', { ref: ref(8) }),
      node('ui', 'view', 0, 'element', 'Stateful view', 'Observes status and data in its next build.', { ref: ref(9) }),
    ],
    edges: [edge('request', 'guard', 'mapping'), edge('guard', 'ui', 'mapping')], facts: { Status: 'Idle', Generation: 0 },
  },
  intro: intro('Completions can arrive out of order', 'Start a request and see how the view responds.', 'This lab uses a State-owned request generation and a mounted check.', 'Ignore and cancel are separate operations. A Future may continue executing after its result has been ignored.'),
  actions: [
    { id: 'success', title: 'Finish successfully', steps: [
      makeStep('state', 'Show loading', ['A request starts.', 'The State records an increased generation and requests a build.'], { focus: 'ui', ref: ref(4, 0, 5), facts: { Status: 'Loading', Generation: 1 } }),
      makeStep('state', 'Accept the current value', ['The request returns its result.', 'Both guards pass, so a synchronous setState closure commits the result.'], { focus: 'guard', ref: ref(7, 0, 9), facts: { Status: 'Ready' } }),
    ] },
    { id: 'failure', title: 'Handle an error', steps: [
      makeStep('state', 'Show loading', ['A request starts.', 'Begin the current generation.'], { focus: 'ui', ref: ref(5), facts: { Status: 'Loading', Generation: 1 } }),
      makeStep('error', 'Handle the current error', ['The screen can show an error message.', 'The catch block uses the same lifetime checks before committing the error state.'], { focus: 'ui', ref: ref(10, 0, 12), facts: { Status: 'Error' } }),
    ] },
    { id: 'race', title: 'Complete older request last', steps: [
      makeStep('input', 'Start a replacement request', ['The newer request becomes the one the screen cares about.', 'Generation 2 supersedes generation 1. The older Future can still run.'], { focus: 'request', ref: ref(4), facts: { Status: 'Loading', Generation: 2 } }),
      makeStep('state', 'Commit the newer result', ['The screen gets the latest result first.', 'Request 2 matches generation 2 and the State is mounted.'], { focus: 'ui', ref: ref(9), facts: { Status: 'Ready', Data: 'Request 2' } }),
      makeStep('lifecycle', 'Ignore the old completion', ['The older result cannot overwrite the new one.', 'Request 1 fails the generation check. For real cancellation, use a cancellable operation or cancel the StreamSubscription at the ownership boundary.'], { focus: 'guard', ref: ref(8), facts: { 'Ignored result': 'Request 1' } }),
    ] },
  ],
  sources: [source('Dart asynchronous programming', 'https://dart.dev/libraries/async/async-await'), source('FutureBuilder timing', `${widgets}/FutureBuilder-class.html`), source('StreamBuilder timing', `${widgets}/StreamBuilder-class.html`)],
};

const declarative = {
  id: 'declarative', short: 'UI as a function of state', icon: 'code', group: 'Field guides',
  title: 'UI as a Function of State',
  summary: 'Change the same value once and follow two different ways to express the resulting interface.',
  evidence: 'simulation',
  files: [
    file('declarative.dart', `
bool liked = false;

void toggle() => setState(() => liked = !liked);

Widget build(BuildContext context) => Text(liked ? 'Liked' : 'Like');
`),
    file('imperative.txt', `
// Pseudocode for a retained imperative view API.
liked = !liked;
label.setText(liked ? 'Liked' : 'Like');
`),
  ],
  lanes: [lane('state', 'Data', 'Single boolean value'), lane('declare', 'Declarative UI', 'Describe the desired output'), lane('command', 'Imperative UI', 'Issue a change command')],
  initial: {
    facts: { Liked: false, 'Declarative label': 'Like', 'Imperative label': 'Like' },
    nodes: [
      node('value', 'state', 0, 'state', 'liked = false', 'Mutable data lives in State in the Flutter example.', { ref: ref(1) }),
      node('build', 'declare', 0, 'widget', 'Text configuration', 'build derives a configuration from the current field value.', { ref: ref(5) }),
      node('command', 'command', 0, 'source', 'label.setText(…)', 'Pseudocode for issuing a direct mutation to an imperative UI object.', { ref: ref(3, 1) }),
    ],
    edges: [edge('value', 'build', 'mapping'), edge('value', 'command', 'mapping')],
  },
  intro: intro('One value, two expressions', 'The two labels start from the same value.', 'Flutter widgets are immutable configurations. State can be local, shared, or application-wide according to its owners and consumers.', 'A StatelessWidget can still rebuild when updated by its parent or a tracked dependency. A StatefulWidget holds configuration; its State is owned by an Element.'),
  actions: [{ id: 'toggle', title: 'Toggle both examples', steps: [
    makeStep('state', 'Change liked to true', ['The source data flips first.', 'The Flutter example mutates its field synchronously and requests a build.'], { focus: 'value', ref: ref(3), facts: { Liked: true }, patch: { value: { label: 'liked = true', status: 'updated' } } }),
    makeStep('build', 'Describe the new Flutter label', ['Flutter asks what the label should say.', 'build produces a Text configuration from liked. Reconciliation applies it to the existing mounted structure as appropriate.'], { focus: 'build', ref: ref(5), facts: { 'Declarative label': 'Liked' }, patch: { build: { status: 'new' } } }),
    makeStep('state', 'Command the imperative label', ['The other style tells a specific label what to do.', 'This comparison uses pseudocode. An imperative view API exposes methods that directly request updates to specific retained objects.'], { focus: 'command', ref: ref(3, 1), facts: { 'Imperative label': 'Liked' } }),
  ] }],
  sources: [source('Flutter architectural overview', 'https://docs.flutter.dev/resources/architectural-overview'), source('Declarative UI', 'https://docs.flutter.dev/data-and-backend/state-mgmt/declarative')],
};

export const fieldnotes = [declarative, lifecycle, inherited, boundaries, asyncStates];
