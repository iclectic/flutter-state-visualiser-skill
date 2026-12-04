import { node, edge, ref, file, source, flutter, lane, intro, steps } from '#model';

const widgets = `${flutter}/widgets`;

const localSignals = {
  id: 'listenables', short: 'Builders & controllers', icon: 'radio', group: 'Field guides',
  title: 'Local Builders and Controllers',
  summary: 'Compare value equality, text editing, animation ticks and a local StateSetter as ways of driving small pieces of UI.',
  evidence: 'simulation',
  lanes: [lane('signals', 'Local signal', 'Value or callback'), lane('target', 'Consumer', 'The scoped builder'), lane('stable', 'Stable child', 'Configuration reused')],
  files: [
    file('listenable.dart', `
final items = ValueNotifier<List<String>>(<String>[]);
void addSilently() => items.value.add('A');
void addAndNotify() => items.value = [...items.value, 'A'];

Widget itemTotal() => ValueListenableBuilder<List<String>>(
  valueListenable: items,
  child: const Icon(Icons.list),
  builder: (_, value, child) => Row(
    children: [child!, Text(value.length.toString())],
  ),
);
`),
    file('controllers.dart', `
// These controllers are owned and disposed by the surrounding State.
Widget progress(AnimationController animation, Widget child) =>
    AnimatedBuilder(
      animation: animation,
      child: child,
      builder: (_, child) => Opacity(opacity: animation.value, child: child),
    );

Widget textLength(TextEditingController field) => ListenableBuilder(
  listenable: field,
  builder: (_, child) => Text(field.text.length.toString()),
);
`),
    file('inline_state.dart', `
// Build the dialog once. The retained closure captures accepted.
Widget dialog() {
  var accepted = false;
  return StatefulBuilder(builder: (context, update) {
    return Checkbox(
      value: accepted,
      onChanged: (value) => update(() => accepted = value ?? false),
    );
  });
}
`),
  ],
  initial: {
    nodes: [
      node('signal', 'signals', 0, 'model', 'Local signal', 'A notifier, controller, or the callback passed to an inline builder.'),
      node('builder', 'target', 0, 'element', 'Listening builder', 'Only the depicted consumer is counted.'),
      node('child', 'stable', 0, 'widget', 'Optional stable child', 'An invariant child may reuse its widget instance.'),
    ],
    edges: [edge('signal', 'builder', 'dependency'), edge('builder', 'child', 'mapping')],
    facts: { Visible: 'Baseline' },
  },
  intro: intro('Scope the update to the view that needs it', 'Choose what changes and see who hears about it.', 'Each experiment represents a separate owner and builder configuration.', 'A Listenable listener can mark a component dirty. Its child argument is a stable instance when supplied unchanged.'),
  actions: [
    { id: 'immutable', title: 'Assign a fresh list', steps: [
      steps('notify', 'Assign an unequal list', 'The notifier gets a new collection.', 'ValueNotifier compares the assigned value with the old value using equality. This List instance is different from the old one.', {
        ref: ref(3), focus: 'signal', patch: { signal: { label: 'ValueNotifier', status: 'updated' }, builder: { label: 'ValueListenableBuilder', status: 'dirty' } }, facts: { Length: 1 },
      }),
      steps('build', 'Build the new item count', 'The text changes. The icon can stay as it was.', 'The ValueListenableBuilder receives the new value. The stable child is supplied as an existing widget configuration.', {
        ref: ref(5, 0, 10), focus: 'builder', patch: { builder: { status: 'active' }, child: { status: 'reused' } }, counts: { Builds: 1 }, facts: { Visible: '1 item' },
      }),
    ] },
    { id: 'mutate', title: 'Mutate the existing list', steps: [
      steps('state', 'Change the list in place', 'The collection changes without a notification.', 'No ValueNotifier.value setter runs. The view may show stale data until a separate build reads the changed list.', {
        ref: ref(2), focus: 'signal', patch: { signal: { label: 'ValueNotifier', status: 'updated' } }, facts: { Length: 1, Visible: '0 items' },
      }),
    ] },
    { id: 'edit', title: 'Type into a controlled field', steps: [
      steps('notify', 'TextEditingValue changes', 'The editing controller shares the new value.', 'TextEditingController listeners observe text, selection, and composing updates. Writing back from inside a listener can cause reentrant notifications.', {
        ref: ref(9, 1, 11), focus: 'signal', patch: { signal: { label: 'TextEditingController', status: 'updated' }, builder: { label: 'ListenableBuilder', status: 'dirty' } },
      }),
      steps('build', 'Rebuild the derived text length', 'Only the length display is selected here.', 'ListenableBuilder uses the same narrow update pattern as AnimatedBuilder. The State that created the controller must dispose it.', {
        ref: ref(11, 1), focus: 'builder', patch: { builder: { status: 'active' } }, counts: { Builds: 1 }, facts: { Visible: '1 character' },
      }),
    ] },
    { id: 'tick', title: 'Receive an animation tick', steps: [
      steps('notify', 'AnimationController advances', 'The controller produces the next animation value.', 'The controller is driven by a ticker; TickerMode can silence ticks while time still elapses. This is one illustrative tick.', {
        ref: ref(2, 1, 5), focus: 'signal', patch: { signal: { label: 'AnimationController', status: 'updated' }, builder: { label: 'AnimatedBuilder', status: 'dirty' } }, facts: { Progress: 0.5 },
      }),
      steps('build', 'Build the new opacity configuration', 'The same child is shown with a different opacity.', 'AnimatedBuilder reuses the supplied stable child. The surrounding State owns and disposes the controller.', {
        ref: ref(6, 1), focus: 'builder', patch: { builder: { status: 'active' }, child: { status: 'reused' } }, counts: { Builds: 1 }, facts: { Visible: '50% opacity' },
      }),
    ] },
    { id: 'inline', title: 'Invoke a StateSetter', steps: [
      steps('state', 'Update the captured field', 'The dialog remembers the new choice.', 'The mutable variable is captured outside StatefulBuilder’s builder. The StateSetter schedules the StatefulBuilder’s own State.', {
        ref: ref(7, 2), focus: 'signal', patch: { signal: { label: 'StateSetter', status: 'updated' }, builder: { label: 'StatefulBuilder', status: 'dirty' } }, facts: { Accepted: true },
      }),
      steps('build', 'Rebuild the checkbox', 'The next build reads the captured choice.', 'Reinitializing the variable inside the builder would reset its value when the builder runs again.', {
        ref: ref(3, 2, 8), focus: 'builder', patch: { builder: { status: 'active' } }, counts: { Builds: 1 }, facts: { Visible: 'Checked' },
      }),
    ] },
  ],
  metricNames: ['Builds'],
  sources: [
    source('ValueNotifier', `${flutter}/foundation/ValueNotifier-class.html`),
    ...['ValueListenableBuilder', 'ListenableBuilder', 'AnimatedBuilder', 'StatefulBuilder', 'TextEditingController']
      .map(name => source(name, `${widgets}/${name}-class.html`)),
    source('AnimationController', `${flutter}/animation/AnimationController-class.html`),
  ],
};

const subscriptions = {
  id: 'subscriptions', short: 'Future & stream builders', icon: 'pulse', group: 'Field guides',
  title: 'Future and Stream Builder Subscriptions',
  summary: 'Compare replacing a future with switching a stream. Follow the difference between ignoring results and cancelling a subscription.',
  evidence: 'simulation',
  lanes: [lane('work', 'Async source', 'Future or Stream'), lane('track', 'Connection', 'Active callback or subscription'), lane('view', 'Builder', 'Timing-dependent snapshots')],
  files: [file('snapshots.dart', `
// activeFuture and activeStream were obtained before build.
Widget oneValue() => FutureBuilder<String>(
  future: activeFuture,
  builder: (_, snapshot) => show(snapshot),
);

Widget sequence() => StreamBuilder<String>(
  stream: activeStream,
  builder: (_, snapshot) => show(snapshot),
);
`)],
  initial: {
    nodes: [
      node('source', 'work', 0, 'source', 'Old async source', 'The source initially supplies the snapshot.'),
      node('connection', 'track', 0, 'dependency', 'Current connection', 'Tracks which source may update the builder.'),
      node('builder', 'view', 0, 'element', 'Snapshot builder', 'Builds according to Flutter pipeline timing.'),
    ],
    edges: [edge('source', 'connection', 'dependency'), edge('connection', 'builder', 'dependency')],
    facts: { Snapshot: 'Prior data' },
  },
  intro: intro('Builders observe asynchronous sources', 'Choose which source to replace.', 'Build can receive a timing-dependent subset of snapshots. This replay shows a possible sequence.', 'Obtain existing futures or streams outside build to avoid restarting them on routine parent rebuilds.'),
  actions: [
    { id: 'future', title: 'Replace the future', steps: [
      steps('dependency', 'Stop accepting the previous callback', 'Only the new operation can update this view.', 'FutureBuilder switches its active callback identity. The previous Future itself is not cancelled by this builder.', {
        ref: ref(2, 0, 4), focus: 'connection', patch: { builder: { label: 'FutureBuilder' }, connection: { status: 'updated' } }, facts: { Snapshot: 'Waiting may retain prior data' },
      }),
      steps('state', 'Receive the current result', 'The new future completes.', 'A completion from the currently configured Future can produce a done snapshot. Errors appear as error snapshots.', {
        ref: ref(4), focus: 'builder', patch: { builder: { status: 'active' } }, facts: { Snapshot: 'Done · new data or error' },
      }),
    ] },
    { id: 'stream', title: 'Switch streams', steps: [
      steps('lifecycle', 'Cancel the old subscription', 'The builder stops listening to the previous stream.', 'StreamBuilderBase unsubscribes from the old Stream on replacement or disposal. Cancellation semantics depend on the stream implementation.', {
        ref: ref(7, 0, 9), focus: 'connection', patch: { builder: { label: 'StreamBuilder' }, connection: { status: 'updated' } }, facts: { Snapshot: 'Waiting for new events' },
      }),
      steps('state', 'Accept events from the replacement', 'The new stream can supply several results.', 'Snapshots can advance through active and done. Widget builds can skip intermediate snapshots when events arrive faster than builds.', {
        ref: ref(9), focus: 'builder', patch: { builder: { status: 'active' } }, facts: { Snapshot: 'Active · latest event' },
      }),
    ] },
  ],
  sources: [source('FutureBuilder', `${widgets}/FutureBuilder-class.html`), source('StreamBuilder', `${widgets}/StreamBuilder-class.html`)],
};

const ecosystem = {
  id: 'riverpod-bloc', short: 'Riverpod & Bloc comparison', icon: 'split', group: 'Field guides',
  title: 'Riverpod and Bloc Subscriptions',
  summary: 'Use the same immutable profile update to compare a Riverpod selection, Bloc selection, a broad builder, and a listener side effect.',
  evidence: 'simulation',
  lanes: [lane('update', 'Profile update', 'Immutable snapshot'), lane('riverpod', 'Riverpod', 'Watch and projection'), lane('bloc', 'Bloc & Cubit', 'Builder, selection and effect')],
  files: [
    file('riverpod.dart', `
// In a ConsumerWidget with a WidgetRef and provided Notifier.
final profile = ref.watch(profileProvider);
final name = ref.watch(profileProvider.select((p) => p.username));
void increment() => ref.read(profileProvider.notifier).increment();
`),
    file('bloc.dart', `
// Inside ProfileCubit. copyWith returns an immutable profile.
void increment() => emit(state.copyWith(count: state.count + 1));

// Separate consumers under BlocProvider<ProfileCubit>.
final view = BlocBuilder<ProfileCubit, Profile>(builder: buildProfile);
final selected = BlocSelector<ProfileCubit, Profile, String>(
  selector: (p) => p.username,
  builder: (_, name) => Text(name),
);
final sideEffect = BlocListener<ProfileCubit, Profile>(
  listener: (_, profile) => record(profile),
  child: const SizedBox.shrink(),
);
`),
  ],
  initial: {
    nodes: [
      node('profile', 'update', 0, 'model', 'Profile', 'Each column gets an equivalent distinct immutable state value.'),
      node('watch', 'riverpod', 0, 'element', 'ref.watch', 'Reads and subscribes to the provider value.', { ref: ref(2) }),
      node('select', 'riverpod', 1, 'element', 'select(username)', 'Only reacts when the projection changes.', { ref: ref(3) }),
      node('read', 'riverpod', 2, 'listener', 'ref.read', 'Reads at the point of use without subscribing.', { ref: ref(4) }),
      node('cubit', 'bloc', 0, 'state', 'Cubit.emit', 'Cubit emits from a method. A Bloc typically handles events before emitting.', { ref: ref(2, 1) }),
      node('build', 'bloc', 1, 'element', 'BlocBuilder', 'Broad builder with no buildWhen in this example.', { ref: ref(5, 1) }),
      node('slice', 'bloc', 2, 'element', 'BlocSelector', 'Only reacts when the selected username changes.', { ref: ref(6, 1, 9) }),
      node('effect', 'bloc', 3, 'listener', 'BlocListener', 'Calls the effect on state changes, not for the initial state.', { ref: ref(10, 1, 13) }),
    ],
    edges: [edge('profile', 'watch', 'dependency'), edge('profile', 'select', 'dependency'), edge('profile', 'cubit', 'mapping'),
      edge('cubit', 'build', 'dependency'), edge('cubit', 'slice', 'dependency'), edge('cubit', 'effect', 'dependency')],
    facts: { Count: 0, Username: 'Ada' },
  },
  intro: intro('Equivalent input, separate integrations', 'Try changing one field and see who reacts.',
    'This comparison assumes a provider emits an unequal Profile and the Cubit emits an unequal Profile. No extra comparators or filters are installed.',
    'The examples are separate dependency graphs with their own owners. Their update behavior is checked against flutter_riverpod 3.4.3, flutter_bloc 9.1.2, and bloc 9.2.2.'),
  actions: ['count', 'name'].map(property => ({
    id: property, title: property === 'count' ? 'Change only the count' : 'Change only the username',
    steps: [
      steps('state', 'Publish a new immutable Profile', 'Both examples receive the same kind of change.',
        'A Riverpod Notifier updates its state. Calling Cubit.emit updates state immediately, and subscribers receive the update through its asynchronous stream. A Bloc derives state from events.', {
          focus: 'profile', facts: property === 'count' ? { Count: 1 } : { Username: 'Lin' }, patch: { profile: { status: 'updated' } },
        }),
      steps('dependency', 'Evaluate the username projections',
        property === 'count' ? 'The name stayed the same, so the username views can stay still.' : 'The username changed, so both username views react.',
        'The subscriptions compare the selected immutable username to its prior value. A non-listening read does not add a dependency.', {
          focus: 'select', patch: { watch: { status: 'dirty' }, build: { status: 'dirty' },
            ...(property === 'name' ? { select: { status: 'dirty' }, slice: { status: 'dirty' } } : {}) },
        }),
      steps('notify', 'Invoke the Bloc side effect', 'The listener handles the change outside the builder.',
        'BlocListener can handle navigation or messages. This callback is tracked separately from builds and is shown schematically.', {
          focus: 'effect', ref: ref(10, 1, 13), counts: { Effects: 1 }, patch: { effect: { status: 'active' } },
        }),
      steps('build', 'Build the subscribed views', 'The broad views use the new state in both examples.',
        'These build counts apply only to the depicted independent consumers. Equal projections do not trigger their own update in this scenario.', {
          focus: 'watch', counts: { 'Riverpod watch': 1, 'BlocBuilder': 1,
            ...(property === 'name' ? { 'Riverpod select': 1, 'BlocSelector': 1 } : {}) },
          patch: { watch: { status: 'active' }, build: { status: 'active' },
            ...(property === 'name' ? { select: { status: 'active' }, slice: { status: 'active' } } : {}) },
        }),
    ],
  })),
  metricNames: ['Riverpod watch', 'Riverpod select', 'BlocBuilder', 'BlocSelector', 'Effects'],
  sources: [
    source('Riverpod refs', 'https://riverpod.dev/docs/concepts2/refs'),
    source('Riverpod select', 'https://riverpod.dev/docs/how_to/select'),
    source('Flutter Bloc concepts', 'https://bloclibrary.dev/flutter-bloc-concepts/'),
    source('Cubit and Bloc', 'https://bloclibrary.dev/bloc-concepts/'),
  ],
};

export const mechanisms = [localSignals, subscriptions, ecosystem];
