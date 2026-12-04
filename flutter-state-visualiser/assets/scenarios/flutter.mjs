import { node, edge, event, ref, file, source, flutter, framework, lane, intro, steps } from '#model';

const stateFiles = [
  file('counter.dart', `
import 'package:flutter/material.dart';

class Counter extends StatefulWidget {
  const Counter({super.key});

  @override
  State<Counter> createState() => _CounterState();
}

class _CounterState extends State<Counter> {
  int count = 0;

  void increment() {
    setState(() {
      count += 1;
    });
  }

  @override
  Widget build(BuildContext context) {
    return FilledButton(
      onPressed: increment,
      child: Text('Count: $count'),
    );
  }
}`),
  file('experiments.dart', `
// Alternative handlers inside _CounterState.
void incrementTwice() {
  setState(() => count += 1);
  setState(() => count += 1);
}

void mutateWithoutScheduling() {
  count += 1;
}

// Incorrect: an un-cancelled callback outlives State.
void onLateResult() {
  setState(() => count += 1);
}`),
  file('ownership.dart', `
// Parent-owned: this state object schedules Parent.build.
void incrementInParent() {
  setState(() => count += 1);
}

// Child-owned: a counter owns the state it renders.
class Pair extends StatelessWidget {
  const Pair({super.key});

  @override
  Widget build(BuildContext context) {
    return const Row(children: [Counter(), Counter()]);
  }
}`),
];

const stateLanes = [
  lane('app', 'Application', 'Callbacks and mutable state'),
  lane('build', 'Build & reconciliation', 'Elements and configurations'),
  lane('render', 'Rendering', 'Layout and pixels'),
];

const stateNodes = () => [
  node('tap', 'app', 0, 'widget', 'FilledButton', 'Calls the counter’s event handler.', { ref: ref(21) }),
  node('state', 'app', 1, 'state', '_CounterState', 'S1 · Holds the mutable count field.', { ref: ref(11) }),
  node('counter', 'build', 0, 'element', 'StatefulElement', 'E1 · Owns S1 and can become dirty.', { ref: ref(20) }),
  node('text', 'build', 1, 'widget', 'Text configuration', 'W1 · Immutable description returned by build.', { parent: 'counter', ref: ref(23) }),
  node('render', 'render', 0, 'render', 'RenderParagraph', 'R1 · Lays out and paints the text. Intermediate nodes omitted.', { ref: ref(23) }),
  node('pixels', 'render', 1, 'output', 'Displayed count', 'A preview of the last painted value.', { parent: 'render', ref: ref(23) }),
];

function counterRun(times, start, action) {
  const batch = times > 1;
  const actionRef = batch ? ref(3, 1, 4) : action === 'parent' ? ref(3, 2) : ref(14, 0, 16);
  const value = start + times;
  return [
    steps('input', 'Invoke the event callback', 'The button hands control to your Dart code.',
      'The handler runs on the UI isolate. The schedule and build happen separately.', { ref: batch ? ref(2, 1) : ref(13), focus: 'tap' }),
    event('state', 'Mutate the count synchronously', 'The number in memory changes first. The screen still shows the old number.',
      'The closure passed to setState runs immediately. At this point the old configuration is still visible.',
      'State.setState invokes fn synchronously before _element.markNeedsBuild().', {
        ref: actionRef, focus: 'state', facts: { Count: start + 1 },
        patch: { state: { status: 'updated', detail: `S1 · count = ${start + 1}` } },
      }),
    event('schedule', 'Queue a dirty element', 'Flutter remembers which part of the interface needs building.',
      'The owning StatefulElement is marked dirty. Repeated marks on the same dirty element before the build do not create duplicate builds in this example.',
      'Element.markNeedsBuild sets the dirty flag and delegates to BuildOwner.scheduleBuildFor. A build scope later flushes dirty elements.', {
        ref: actionRef, focus: 'counter', patch: { counter: { status: 'dirty' } },
      }),
    ...(batch ? [steps('state', 'Run the second mutation', 'The count changes again while the same element is waiting.',
      'The second callback still mutates synchronously. markNeedsBuild returns early because the element is already dirty.', {
        ref: ref(4, 1), focus: 'state', facts: { Count: value }, patch: { state: { status: 'updated', detail: `S1 · count = ${value}` } },
      })] : []),
    event('build', 'Build the dirty subtree', 'Flutter asks this part of the interface what it should show now.',
      action === 'parent'
        ? 'Parent.build runs and supplies new child configurations. Matched stateful children can keep their State even when their build methods run.'
        : 'The counter reads its current mutable state and returns new immutable widget configurations.',
      'During WidgetsBinding.drawFrame, BuildOwner.buildScope flushes dirty work. This count tracks the selected owner build only.', {
        ref: action === 'parent' ? ref(2, 2, 4) : ref(20, 0, 24), focus: 'counter', counts: { Builds: 1 },
        patch: { counter: { status: 'active' }, text: { status: 'new', detail: `W2 · Text('Count: ${value}')` } },
      }),
    event('reconcile', 'Match the child configuration', 'The new description fits the part that is already on screen.',
      'The Text widgets have the same runtime type and null keys. Flutter can update the existing Element.',
      'Element.updateChild consults Widget.canUpdate for a new widget instance. Text is not itself a RenderObjectWidget.', {
        ref: ref(23), focus: 'text', patch: { counter: { status: 'reused' }, text: { status: 'updated' } },
      }),
    steps('layout', 'Lay out the changed text', 'The text is measured after the description changes.',
      'This changed-text example invalidates paragraph layout. A build by itself does not require layout.', {
        ref: ref(23), focus: 'render', counts: { Layouts: 1 }, patch: { render: { status: 'updated' } },
      }),
    steps('paint', 'Paint the updated result', 'The new value becomes visible in the preview.',
      'This step represents painting the updated paragraph and presenting the result. Timings and operation totals are schematic.', {
        ref: ref(23), focus: 'pixels', facts: { Pixels: value }, counts: { Paints: 1 },
        patch: { pixels: { status: 'updated', detail: `Visible count = ${value}` } },
      }),
  ];
}

export const setState = {
  id: 'set-state', short: 'Anatomy of setState', icon: 'pulse', group: 'Flagship labs',
  title: 'The Anatomy of setState',
  summary: 'Follow a single tap from a Dart callback to the pixels on screen. Pause at each boundary and see what Flutter actually updates.',
  evidence: 'simulation', lanes: stateLanes, files: stateFiles,
  inputs: [{ id: 'start', title: 'Starting count', initial: 0, min: 0, max: 99 }],
  initial: ({ start }) => ({
    nodes: stateNodes(), facts: { Count: start, Pixels: start, Owner: 'Counter State · S1' },
    edges: [edge('tap', 'state', 'dependency', 'invokes handler'), edge('counter', 'state', 'ownership', 'owns'), edge('counter', 'text', 'mapping', 'builds'),
      edge('text', 'render', 'mapping', 'via descendants'), edge('render', 'pixels', 'mapping', 'paints')],
  }),
  intro: intro('Ready for a tap', 'The counter is already on screen. Advance one step to follow a tap.',
    'The displayed text matches the counter’s State. The timeline starts after the initial mount.',
    'The selected StatefulElement owns its State. Counts cover only the depicted scope and start at zero.'),
  actions: [
    { id: 'tap', title: 'Tap increment', steps: ({ start }) => counterRun(1, start, 'tap') },
    { id: 'batch', title: 'Two calls, one frame', steps: ({ start }) => counterRun(2, start, 'batch') },
    { id: 'silent', title: 'Mutate only', steps: ({ start }) => [
      steps('state', 'Change the field directly', 'Memory changes, but the preview stays still.',
        'The mutation does not mark this element dirty. It may become visible if a later build runs for another reason.', {
          ref: ref(8, 1), focus: 'state', facts: { Count: start + 1 }, patch: { state: { status: 'updated' } },
        }),
    ] },
    { id: 'late', title: 'Call after dispose', steps: () => [
      steps('lifecycle', 'Unmount the counter', 'The counter leaves the screen and its State is disposed.',
        'After unmount, mounted is false. This State can never be mounted again.', {
          focus: 'state', patch: { state: { status: 'disposed' }, counter: { status: 'disposed' } },
          facts: { Owner: 'Disposed · mounted = false', Pixels: 'Removed' },
        }),
      steps('error', 'The late callback fails', 'A delayed operation tries to update a counter that is gone.',
        'Debug assertions report setState called after dispose before the mutation runs. Treat this as invalid in every build mode. Cancel work at its lifetime boundary.', {
          ref: ref(13, 1), focus: 'state',
        }),
    ] },
    { id: 'parent', title: 'Parent owns the count', steps: ({ start }) => [
      steps('setup', 'Lift the state into the parent', 'One parent holds the value and passes it down.',
        'This alternative starts with a parent-owned count. A matching child can keep its own unrelated State on parent updates.', {
          ref: ref(2, 2, 4), facts: { Owner: 'Parent State · S1' },
          patch: { state: { label: 'Parent State' }, counter: { label: 'Parent element' } },
        }),
      ...counterRun(1, start, 'parent'),
    ] },
    { id: 'independent', title: 'Independent counters', steps: ({ start }) => [
      steps('setup', 'Mount two child-owned counters', 'Each counter looks after its own value.',
        'State is local to each StatefulElement even when widgets share a class or an identical constant configuration.', {
          ref: ref(8, 2, 13), facts: { Owner: 'Left Counter State · S1', 'Sibling count': start },
          add: [node('sibling', 'app', 2, 'state', 'Sibling State', 'S2 · Owns an independent count.', { ref: ref(12, 2) })],
        }),
      ...counterRun(1, start, 'tap'),
    ] },
  ],
  challenge: { action: 'batch', prompt: 'Two synchronous setState calls target the same State before the frame. How many times does the selected State build?', options: ['Zero times', 'Once', 'Twice'], answer: 1,
    feedback: 'Both callbacks run immediately. The second dirty mark does not enqueue this already-dirty element again.' },
  sources: [source('State.setState', `${flutter}/widgets/State/setState.html`), source('Pinned Element.markNeedsBuild', `${framework}/widgets/framework.dart#L5352`),
    source('WidgetsBinding.drawFrame phases', `${flutter}/widgets/WidgetsBinding/drawFrame.html`)],
};

const treesFile = file('three_trees.dart', `
import 'package:flutter/widgets.dart';

class Score extends StatefulWidget {
  const Score({super.key});

  @override
  State<Score> createState() => _ScoreState();
}

class _ScoreState extends State<Score> {
  int score = 0;
  void increment() => setState(() => score++);

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(12),
    child: Text('Score: $score', textDirection: TextDirection.ltr),
  );
}`);

const treeNodes = [
  node('wScore', 'widgets', 0, 'widget', 'W1 · Score', 'StatefulWidget configuration. Score itself stays the same in this child-owned update.', { ref: ref(3) }),
  node('wPadding', 'widgets', 1, 'widget', 'W2 · Padding', 'Padding configuration created by build.', { parent: 'wScore', ref: ref(15) }),
  node('wText', 'widgets', 2, 'widget', 'W3 · Text', 'Text configuration. Text introduces a render-producing descendant.', { parent: 'wPadding', ref: ref(17) }),
  node('eScore', 'elements', 0, 'element', 'E1 · StatefulElement', 'The BuildContext passed to State.build is this Element.', { ref: ref(15) }),
  node('ePadding', 'elements', 1, 'element', 'E2 · Padding element', 'A SingleChildRenderObjectElement.', { parent: 'eScore', ref: ref(15) }),
  node('eText', 'elements', 2, 'element', 'E3 · Text element', 'A StatelessElement. RichText and other descendants are omitted.', { parent: 'ePadding', ref: ref(17) }),
  node('state', 'elements', 3, 'state', 'S1 · _ScoreState', 'Persistent mutable state owned by E1.', { ref: ref(10) }),
  node('renderPad', 'renders', 1, 'render', 'R1 · RenderPadding', 'RenderPadding applies constraints and padding.', { ref: ref(16) }),
  node('renderText', 'renders', 2, 'render', 'R2 · RenderParagraph', 'Created by a RichText descendant, not by the Text element itself.', { parent: 'renderPad', ref: ref(17) }),
];

export const trees = {
  id: 'three-trees', short: 'Flutter’s Three Trees', icon: 'layers', group: 'Flagship labs',
  title: 'Flutter’s Three Trees',
  summary: 'Watch configurations change while Flutter keeps their live identities. Trace a single build across three different structures.',
  evidence: 'simulation', files: [treesFile],
  lanes: [lane('widgets', 'Widget configurations', 'Immutable descriptions'), lane('elements', 'Elements & State', 'Mounted identities'), lane('renders', 'Render objects', 'Layout and paint')],
  initial: {
    nodes: treeNodes, facts: { Score: 0, 'Mounted State': 'S1', 'Text configuration': 'W3' },
    edges: [edge('wScore', 'wPadding'), edge('wPadding', 'wText'), edge('eScore', 'ePadding'), edge('ePadding', 'eText'),
      edge('renderPad', 'renderText'), edge('wScore', 'eScore', 'mapping'), edge('wPadding', 'ePadding', 'mapping'),
      edge('wText', 'eText', 'mapping'), edge('eScore', 'state', 'ownership', 'owns'),
      edge('ePadding', 'renderPad', 'mapping'), edge('eText', 'renderText', 'mapping', 'via RichText')],
  },
  intro: intro('Inspect the mounted trees', 'The descriptions, live objects, and drawing objects have different jobs.',
    'The widget column is a projection of the active configuration relationships. The framework persists the Element and render trees.',
    'BuildContext is implemented by Element. Component elements can contribute no direct render object; the arrows through Text and RichText are condensed.'),
  actions: [
    { id: 'update', title: 'Increment score', steps: [
      steps('state', 'Change the existing State', 'S1 holds the new value while the display is still unchanged.',
        'Score’s State calls setState. The current Score widget configuration remains attached to E1.', {
          ref: ref(12), focus: 'state', facts: { Score: 1 }, patch: { state: { status: 'updated' }, eScore: { status: 'dirty' } },
        }),
      steps('build', 'Create new child configurations', 'A new description can replace an old one while the live object stays.',
        'State.build produces W4 (Padding) and W5 (Text). The Score widget W1 is unchanged.', {
          ref: ref(15, 0, 18), focus: 'wText', counts: { Builds: 1 }, facts: { 'Text configuration': 'W5' },
          patch: { eScore: { status: 'active' }, wPadding: { label: 'W4 · Padding', status: 'new' }, wText: { label: 'W5 · Text', status: 'new' } },
        }),
      steps('reconcile', 'Retain elements and State', 'The new descriptions fit the live objects that were already there.',
        'The children match on runtime type and key. The retained elements receive new configurations. E1 and S1 keep their identity.', {
          ref: ref(15, 0, 18), focus: 'eText',
          patch: { eScore: { status: 'reused' }, ePadding: { status: 'reused' }, eText: { status: 'reused' }, state: { status: 'reused' } },
        }),
      steps('layout', 'Update the retained paragraph', 'The same drawing object accepts new text.',
        'RichText below Text updates R2’s text. A changed span can invalidate layout and paint on the existing render object.', {
          ref: ref(17), focus: 'renderText', counts: { Layouts: 1 }, patch: { renderText: { status: 'updated' } },
        }),
      steps('paint', 'Paint the new score', 'The updated paragraph draws score 1.',
        'Rendering uses retained R1 and R2. The render tree has fewer nodes than the shown Element subtree even in this reduced view.', {
          ref: ref(17), focus: 'renderText', counts: { Paints: 1 }, patch: { renderText: { status: 'active' } },
        }),
    ] },
  ],
  challenge: { action: 'update', prompt: 'What happens to E3 when the new Text keeps the same runtime type and key?', options: ['E3 stays mounted', 'E3 must be replaced'], answer: 0,
    feedback: 'The new Text configuration matches the existing element on runtime type and key.' },
  sources: [source('Inside Flutter', 'https://docs.flutter.dev/resources/inside-flutter'),
    source('Architectural overview', 'https://docs.flutter.dev/resources/architectural-overview'),
    source('BuildContext', `${flutter}/widgets/BuildContext-class.html`), source('Element.updateChild', `${flutter}/widgets/Element/updateChild.html`)],
};

const items = ['A', 'B', 'C'];
const keyModes = [
  { id: 'unkeyed', title: 'Without keys', detail: 'State follows the slot' },
  { id: 'value', title: 'ValueKey', detail: 'State follows the ID' },
  { id: 'object', title: 'ObjectKey', detail: 'State follows the object' },
  { id: 'unique', title: 'Fresh UniqueKey', detail: 'All rows are replaced' },
];
const keysFiles = [file('reorder.dart', `
// RowItem is a StatefulWidget with per-row local state.
Column buildRows(List<RowData> items, String mode) {
  return Column(
    children: [
      for (final item in items)
        RowItem(
          key: switch (mode) {
            'value' => ValueKey(item.id),
            'object' => ObjectKey(item),
            'unique' => UniqueKey(),
            _ => null,
          },
          label: item.id,
        ),
    ],
  );
}`)];
const itemIds = ['S1', 'S2', 'S3'];

function keyNodes(mode, order, identities, status, slotOffset = 0) {
  return order.map((item, row) => {
    const number = Number(identities[row].slice(1));
    return node(`${mode}-${identities[row]}`, mode, row + slotOffset, 'element',
      `${item}  ·  E${number} / ${identities[row]}`, `Item ${item} occupies slot ${row + 1}. ${identities[row]} holds the local row state.`,
      { status, ref: ref(({ value: 8, object: 9, unique: 10, unkeyed: 11 })[mode]) });
  });
}
const mappings = (order, ids) => order.map((item, i) => `${item} → ${ids[i]}`).join(' · ');

function keyRun(order, freshObjects = false) {
  const unique = order.map((_, i) => `S${i + 4}`);
  const keyed = order.map(item => itemIds[items.indexOf(item)] ?? 'S4');
  const unkeyed = order.map((_, i) => itemIds[i] ?? 'S4');
  const object = freshObjects ? unique : keyed;
  const reused = [
    ...keyNodes('unkeyed', order, unkeyed), ...keyNodes('value', order, keyed),
    ...keyNodes('object', order, object),
  ];
  const old = keyModes.flatMap(mode => keyNodes(mode.id, items, itemIds));
  const retired = old.filter(entry => !reused.some(newNode => newNode.id === entry.id));
  const retained = reused.filter(entry => old.some(oldNode => oldNode.id === entry.id));
  const mounted = [...reused.filter(entry => !retained.includes(entry)), ...keyNodes('unique', order, unique)];
  return [
    steps('input', 'Change the requested item order', 'The parent now describes a different list of items.',
      freshObjects ? 'The list uses new RowData instances with the same IDs as the previous ones.' : 'The columns receive the same sequence and retain the original RowData instances for existing items.', {
        ref: ref(4, 0, 12), facts: { 'Requested order': order.join(' → ') },
      }),
    event('reconcile', 'Match each row to an old element', freshObjects ? 'The IDs stayed the same, but the objects changed. Compare the two middle columns.' : 'Unkeyed rows match slots. ValueKey matches IDs. ObjectKey matches object identity. Fresh UniqueKey forces replacement.',
      'Same-type unkeyed rows can update by position. ValueKey compares values, ObjectKey compares the referenced objects by identity, and fresh UniqueKeys differ by identity.',
      'This homogeneous sibling example projects updateChildren’s prefix/suffix and keyed-middle behavior. Widget.canUpdate checks runtimeType and key equality; it does not inspect label.', {
        ref: ref(7, 0, 11),
        patch: Object.fromEntries([
          ...retained.map(entry => [entry.id, { ...entry, status: 'reused' }]),
          ...retired.map(entry => [entry.id, {
            row: order.length + retired.filter(other => other.lane === entry.lane).indexOf(entry),
            status: 'active', detail: 'Unmatched. Deactivated pending tree finalization.',
          }]),
        ]),
        add: mounted.map(entry => ({ ...entry, status: 'new' })),
        counts: { Retained: retained.length, Mounted: mounted.length },
        facts: { 'Without keys': mappings(order, unkeyed), ValueKey: mappings(order, keyed), ObjectKey: mappings(order, object), 'Fresh UniqueKey': mappings(order, unique) },
      }),
    steps('lifecycle', 'Finalize unmatched elements', 'Removed objects lose their local state. Reused ones keep it.',
      'Unmatched Elements are deactivated and finalized if they are not reinserted. This example has no global-key reparenting.', {
        patch: Object.fromEntries(retired.map(entry => [entry.id, { status: 'disposed', detail: 'Unmounted. Its old State was disposed.' }])),
        counts: { Disposed: retired.length },
      }),
  ];
}

export const keys = {
  id: 'keys', short: 'Element Reuse & Keys', icon: 'shuffle', group: 'Flagship labs',
  title: 'Element Reuse and the Mystery of Keys',
  summary: 'Move stateful rows and see what their state follows. Compare identical child lists with four different key policies.',
  evidence: 'simulation', files: keysFiles, lanes: keyModes,
  initial: {
    nodes: keyModes.flatMap(mode => keyNodes(mode.id, items, itemIds)),
    facts: { 'Requested order': items.join(' → '), ...Object.fromEntries(keyModes.map(mode => [mode.title, mappings(items, itemIds)])) },
  },
  intro: intro('Same list, four key policies', 'Every row starts with its own memory. Try moving a row.',
    'Each column starts with three previously mounted stateful siblings. Identity labels are scoped to the column.',
    'The simulation covers homogeneous siblings under one parent. ObjectKey uses object identity; GlobalKey supports same-frame reparenting under stricter conditions.'),
  actions: [
    { id: 'reverse', title: 'Reverse rows', steps: keyRun(['C', 'B', 'A']) },
    { id: 'recreate', title: 'Recreate the row objects', steps: keyRun(items, true) },
    { id: 'insert', title: 'Insert at front', steps: keyRun(['D', 'A', 'B', 'C']) },
    { id: 'remove', title: 'Remove middle', steps: keyRun(['A', 'C']) },
    { id: 'reorder', title: 'Apply custom order', steps: ({ order = items }) => keyRun(order) },
  ],
  reorder: items,
  challenge: { action: 'reverse', prompt: 'After reversing the unkeyed list, which item displays the State that started in the first slot?', options: ['A', 'B', 'C'], answer: 2,
    feedback: 'The first slot keeps its same-type, unkeyed element. Its configuration now says C.' },
  sources: [source('Widget.canUpdate', `${flutter}/widgets/Widget/canUpdate.html`), source('Element.updateChildren', `${flutter}/widgets/Element/updateChildren.html`),
    source('ObjectKey', `${flutter}/widgets/ObjectKey-class.html`), source('GlobalKey', `${flutter}/widgets/GlobalKey-class.html`)],
};
