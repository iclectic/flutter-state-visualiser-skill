import { node, edge, event, ref, file, source, flutter, lane, intro, steps, providerDocs } from '#model';

const modelFile = file('profile.dart', `
import 'package:flutter/foundation.dart';

class Profile extends ChangeNotifier {
  int count = 0;
  String username = 'Ada';

  void increment() {
    count++;
    notifyListeners();
  }

  void rename(String value) {
    username = value;
    notifyListeners();
  }

  void mutateSilently() => count++;
  void ping() => notifyListeners();
}`);

const listenersFile = file('listeners.dart', `
// The owner keeps the same callback references.
void attach(Profile profile) {
  profile.addListener(recordCount);
  profile.addListener(recordName);
}

void detach(Profile profile) {
  profile.removeListener(recordName);
}

void close(Profile profile) {
  profile.dispose();
}`);
const notificationEdges = [edge('profile', 'dispatch', 'mapping'), edge('dispatch', 'count', 'dependency', 'calls'), edge('dispatch', 'name', 'dependency', 'calls')];

function notifyRun(mode) {
  const removing = mode === 'remove';
  const silent = mode === 'silent';
  const pings = mode === 'ping';
  const rename = mode === 'rename';
  const events = [
    ...(removing ? [steps('lifecycle', 'Remove recordName', 'One listener asks to stop receiving callbacks.',
      'removeListener removes the registered callback reference.', {
        ref: ref(8, 1), focus: 'name', patch: { name: { status: 'updated', detail: 'Detached · no longer registered' } },
        facts: { Registrations: 1 },
      })] : []),
    ...(pings ? [] : [steps('state', rename ? 'Mutate username' : 'Mutate count',
      'The model changes in memory before listeners hear anything.',
      silent ? 'A field mutation only. No notification is dispatched in this action.' : 'A model update does not imply equality filtering by ChangeNotifier.', {
        ref: ref(silent ? 17 : rename ? 13 : 8), focus: 'profile',
        facts: rename ? { Username: 'Lin' } : { Count: 1 }, patch: { profile: { status: 'updated' } },
      })]),
  ];
  if (!silent) events.push(
    event('notify', 'Enter notifyListeners', 'The model calls its registered callbacks during this call.',
      'Callbacks run synchronously. A ping with an unchanged value still calls the listeners.',
      'ChangeNotifier iterates the current dispatch range. Listeners added during dispatch are skipped for that dispatch, and removed slots are skipped.', {
        ref: ref(pings ? 18 : rename ? 14 : 9), focus: 'dispatch', patch: { dispatch: { status: 'active' } },
      }),
    steps('notify', 'Invoke recordCount', 'The first callback gets a turn.',
      'This callback records data. It does not mark a widget dirty.', {
        ref: ref(3, 1), focus: 'count', counts: { Callbacks: 1 }, patch: { count: { status: 'active' } },
      }),
    ...(removing ? [] : [steps('notify', 'Invoke recordName', 'The second callback also runs.',
      'ChangeNotifier notifications are not tied to a particular field. This listener is called even if username stayed the same.', {
        ref: ref(4, 1), focus: 'name', counts: { Callbacks: 1 }, patch: { name: { status: 'active' } },
      })]),
    steps('notify', 'Return to the caller', 'The callbacks have finished. No interface work was requested.',
      'This demonstration has no widget listener. An integration such as Provider may schedule dependent work separately.', { focus: 'profile' }),
  );
  return removing ? events.map(item => ({ ...item, edges: notificationEdges.slice(0, 2) })) : events;
}

export const notifier = {
  id: 'notifier', short: 'ChangeNotifier Lifecycle', icon: 'radio', group: 'Flagship labs',
  title: 'ChangeNotifier and the Notification Lifecycle',
  summary: 'Track callbacks across registration, mutation, and disposal. See where notification ends and a listening integration begins.',
  evidence: 'simulation', files: [modelFile, listenersFile],
  lanes: [lane('state', 'Model', 'Mutable application data'), lane('notify', 'Dispatcher', 'Synchronous callbacks'), lane('listeners', 'Listeners', 'Registered functions')],
  initial: {
    facts: { Count: 0, Username: 'Ada', Registrations: 2, Owner: 'Profile' },
    nodes: [
      node('profile', 'state', 0, 'model', 'Profile', 'M1 · Owns count and username.', { ref: ref(3, 0, 5) }),
      node('dispatch', 'notify', 0, 'state', 'notifyListeners()', 'Visits registered callbacks synchronously.', { ref: ref(9) }),
      node('count', 'listeners', 0, 'listener', 'recordCount', 'L1 · A direct callback, independent of widgets.', { ref: ref(3, 1) }),
      node('name', 'listeners', 1, 'listener', 'recordName', 'L2 · Receives every dispatch while registered.', { ref: ref(4, 1) }),
    ],
    edges: notificationEdges,
  },
  intro: intro('Two listeners are registered', 'Your model has two callbacks waiting for updates.',
    'The baseline assumes the owner created Profile and attached both callbacks. It can remove either by reference.',
    'The same callback can be registered more than once. This fixture registers each exactly once.'),
  actions: [
    { id: 'notify', title: 'Increment count', steps: notifyRun('count') },
    { id: 'rename', title: 'Rename user', steps: notifyRun('rename') },
    { id: 'ping', title: 'Notify without a change', steps: notifyRun('ping') },
    { id: 'silent', title: 'Mutate without notifying', steps: notifyRun('silent') },
    { id: 'remove', title: 'Remove a listener then notify', steps: notifyRun('remove') },
    { id: 'close', title: 'Dispose the model', steps: [
      steps('lifecycle', 'Dispose Profile', 'The owner ends the life of the model and clears its callbacks.',
        'Only the owner should dispose it. Disposal clears registrations and does not dispatch a final notification.', {
          ref: ref(12, 1), focus: 'profile', facts: { Owner: 'Disposed', Registrations: 0 }, edges: [],
          patch: { profile: { status: 'disposed' }, dispatch: { status: 'disposed' },
            count: { status: 'updated', detail: 'Unregistered when Profile disposed' },
            name: { status: 'updated', detail: 'Unregistered when Profile disposed' } },
        }),
    ] },
  ],
  challenge: { action: 'ping', prompt: 'How many listeners run when notifyListeners is called without changing a field?', options: ['None', 'One', 'Both'], answer: 2,
    feedback: 'ChangeNotifier dispatches to registered callbacks without comparing model fields.' },
  sources: [source('ChangeNotifier API', `${flutter}/foundation/ChangeNotifier-class.html`),
    source('notifyListeners dispatch', `${flutter}/foundation/ChangeNotifier/notifyListeners.html`)],
};

const providerFile = file('dashboard.dart', `
import 'package:flutter/widgets.dart';
import 'package:provider/provider.dart';
import 'profile.dart';

Widget scope(Widget child) =>
    ChangeNotifierProvider(create: (_) => Profile(), child: child);

Widget watchCount(BuildContext context) =>
    Text(context.watch<Profile>().count.toString());

Widget selectedCount(BuildContext context) =>
    Text(context.select((Profile p) => p.count).toString());

Widget selectedName(BuildContext context) =>
    Text(context.select((Profile p) => p.username));

VoidCallback increment(BuildContext context) =>
    () => context.read<Profile>().increment();

VoidCallback rename(BuildContext context) =>
    () => context.read<Profile>().rename('Lin');
`);
const compositionFile = file('composition.dart', `
Widget scopes(Widget child) => MultiProvider(
  providers: [
    Provider<Locale>(create: (_) => const Locale('en')),
    ChangeNotifierProvider(create: (_) => Profile()),
  ],
  child: child,
);

Widget optimized() => Consumer<Profile>(
  child: const Text('Profile'),
  builder: (context, profile, child) => Column(children: [
    child!,
    Text(profile.count.toString()),
  ]),
);

Widget usernameOnly() => Selector<Profile, String>(
  selector: (_, profile) => profile.username,
  builder: (_, username, child) => Text(username),
);

Profile getProfile(BuildContext context) =>
    Provider.of<Profile>(context, listen: false);
`);
const providerEdges = [
  edge('model', 'scope', 'dependency', 'listener'),
  edge('scope', 'watch', 'dependency', 'all'),
  edge('scope', 'select', 'dependency', 'count'),
  edge('scope', 'name', 'dependency', 'username'),
];

function buildDependents(targets, parent = false) {
  return steps('build', parent ? 'Rebuild from the parent' : 'Rebuild invalidated dependents',
    parent ? 'The parent supplies fresh configurations to all four children.' : 'Only the panels marked to rebuild run here.',
    parent ? 'Fresh, matching child widget configurations update their existing elements, including the widget whose callback uses read.'
      : 'The dependency notification marks the selected elements dirty. These counters record only the four comparison widgets.', {
      ref: ref(8, 0, 18), focus: targets[0],
      counts: Object.fromEntries(targets.map(id => [id === 'name' ? 'select name' : id, 1])),
      patch: Object.fromEntries(targets.map(id => [id, { status: 'reused' }])),
    });
}

function providerRun(mode) {
  const isCount = mode === 'count';
  const notified = mode === 'ping' ? ['watch'] : ['watch', isCount ? 'select' : 'name'];
  const update = mode === 'ping' ? [18, {}, 'Dispatch with unchanged values'] : isCount
    ? [8, { Count: 1 }, 'Increment the model counter'] : [13, { Username: 'Lin' }, 'Change the username'];
  return [
    steps('input', 'A callback gets the model', 'The button asks for the shared model when pressed.',
      'context.read performs a lookup without registering an inherited dependency. For the ping experiment, an equivalent handler invokes ping.', {
        ref: ref(isCount ? 18 : mode === 'name' ? 21 : 18, mode === 'ping' ? 1 : 0), focus: 'read',
      }),
    steps('state', update[2], 'The shared model handles the request.',
      'The model’s notifyListeners call follows the update, or runs without a field mutation in the ping case.', {
        ref: ref(update[0], 1), focus: 'model', facts: update[1], patch: { model: { status: 'updated' } },
      }),
    event('notify', 'Call the Provider listener', 'Provider gets one callback from the model.',
      'ChangeNotifierProvider attaches a listener to the model. The widget dependents are not individual ChangeNotifier listeners here.',
      'ListenableProvider subscribes with element.markNeedsNotifyDependents. This marks the inherited provider element dirty.', {
        ref: ref(6), focus: 'scope', counts: { Callbacks: 1 }, patch: { scope: { status: 'dirty' } },
      }),
    event('dependency', 'Check registered dependencies', 'Watch reacts to the update. Each select reacts only if its chosen value changed.',
      'In the provider element’s build, inherited dependents are notified. A read callback registered no dependency.',
      'InheritedProvider evaluates select aspects using DeepCollectionEquality. Already-dirty dependents can skip selector checks.', {
        ref: ref(8, 0, 15), focus: 'scope',
        patch: { scope: { status: 'active' }, ...Object.fromEntries(notified.map(id => [id, { status: 'dirty' }])) },
        facts: { 'Dependency invalidation': notified.map(id => id === 'name' ? 'select(name)' : id === 'select' ? 'select(count)' : 'watch').join(' + ') },
      }),
    buildDependents(notified),
  ];
}

export const provider = {
  id: 'provider', short: 'Provider Rebuild Laboratory', icon: 'split', group: 'Flagship labs',
  title: 'Provider Rebuild Laboratory',
  summary: 'Change a counter or username and see which views rebuild. Follow Watch, Read and Select through the same dependency scope.',
  evidence: 'simulation', files: [providerFile, modelFile, compositionFile],
  metricNames: ['Callbacks', 'watch', 'select', 'select name', 'read', 'Consumer'],
  lanes: [lane('model', 'Shared data', 'ChangeNotifier'), lane('scope', 'Provider scope', 'Listener and inherited element'), lane('views', 'Dependent views', 'Widget rebuilds')],
  initial: {
    facts: { Count: 0, Username: 'Ada', 'Dependency invalidation': 'None yet' },
    nodes: [
      node('model', 'model', 0, 'model', 'Profile', 'M1 · count = 0; username = Ada at the start.', { ref: ref(3, 1, 5) }),
      node('scope', 'scope', 0, 'element', 'Provider element', 'P1 · One model listener and three inherited dependencies.', { ref: ref(6) }),
      node('watch', 'views', 0, 'element', 'context.watch', 'E1 · Updates for every provider notification in this example.', { ref: ref(9) }),
      node('select', 'views', 1, 'element', 'select(count)', 'E2 · Depends on the selected counter value.', { ref: ref(12) }),
      node('name', 'views', 2, 'element', 'select(username)', 'E3 · Depends on the selected username.', { ref: ref(15) }),
      node('read', 'views', 3, 'element', 'context.read', 'E4 · Callback lookup. No inherited subscription.', { ref: ref(18) }),
    ],
    edges: providerEdges,
  },
  intro: intro('One model, four ways to use it', 'Try changing the name. Watch what happens to views that only care about the count.',
    'The model and listeners are mounted. The counts start after setup and track only the views shown.',
    'Provider.of<T>(context) listens by default, like watch. Passing listen: false is the non-listening lookup used by read.'),
  actions: [
    { id: 'count', title: 'Increment count', steps: providerRun('count') },
    { id: 'name', title: 'Change username', steps: providerRun('name') },
    { id: 'ping', title: 'Notify with same values', steps: providerRun('ping') },
    { id: 'parent', title: 'Rebuild the parent', steps: [
      steps('input', 'Parent supplies new configurations', 'Another update reaches all four views from above.',
        'This control builds fresh child configurations without a model notification. No selector decides whether a parent can update its children.'),
      buildDependents(['watch', 'select', 'name', 'read'], true),
    ] },
    { id: 'composition', title: 'Nest scopes and reuse a child', steps: [
      steps('setup', 'Nest provider scopes', 'The profile and locale are available to descendant views.',
        'MultiProvider expresses nested scopes as a list. Providers are lazy by default, so creation can occur when the value is first requested.', {
          ref: ref(1, 2, 7), focus: 'scope', facts: { Scopes: 'Locale → Profile' },
          add: [node('stable', 'views', 4, 'widget', 'Consumer child', 'A constant label passed to the Consumer builder.', { ref: ref(9, 2) })],
        }),
      steps('notify', 'Notify after changing count', 'A listener forwards the profile change.',
        'ChangeNotifierProvider subscribes once when the model is used. A Consumer listens broadly using its own descendant context.', {
          ref: ref(8, 2, 14), focus: 'scope', facts: { Count: 1 }, counts: { Callbacks: 1 },
          patch: { watch: { label: 'Consumer builder', status: 'dirty' }, name: { label: 'Selector builder' } },
        }),
      steps('build', 'Reuse the child and username output', 'The counter view updates and the title stays steady.',
        'Consumer invokes its builder and passes through the same child instance. Selector’s own builder can keep its cached output when the selected value and widget configuration are unchanged.', {
          ref: ref(8, 2, 19), focus: 'watch', counts: { Consumer: 1 },
          patch: { watch: { status: 'active' }, name: { status: 'reused' }, stable: { status: 'reused' } },
        }),
      steps('lifecycle', 'Remove the owned provider', 'The scope releases the model it created.',
        'ChangeNotifierProvider(create:) owns and disposes this notifier. ChangeNotifierProvider.value exposes an existing notifier without taking ownership of its disposal.', {
          ref: ref(4, 2), focus: 'scope', patch: { model: { status: 'disposed' }, scope: { status: 'disposed' } },
          facts: { Ownership: 'Created and disposed by scope' },
        }),
    ] },
    { id: 'scope', title: 'Use the wrong context', steps: [
      steps('error', 'Lookup cannot see the new scope', 'The context is above the provider it tries to read.',
        'A BuildContext searches its ancestors. Use a descendant Builder or Consumer context, or move the provider higher.', {
          ref: ref(5, 0, 6), focus: 'scope', facts: { 'Dependency invalidation': 'Lookup failed' },
        }),
    ] },
  ],
  challenge: { action: 'name', prompt: 'When only username changes, which views rebuild because of the provider?', options: ['Watch and select(username)', 'Both select views', 'All four views'], answer: 0,
    feedback: 'Watch is broad. The username projection changes and count stays equal. Read registers no dependency.' },
  sources: [source('Provider 6.1.5+1', providerDocs), source('ChangeNotifierProvider ownership', 'https://pub.dev/documentation/provider/latest/provider/ChangeNotifierProvider-class.html'),
    source('SelectContext.select implementation', 'https://pub.dev/documentation/provider/latest/provider/SelectContext/select.html'),
    source('Consumer and its stable child', 'https://pub.dev/documentation/provider/latest/provider/Consumer-class.html'),
    source('MultiProvider nesting', 'https://pub.dev/documentation/provider/latest/provider/MultiProvider-class.html')],
};
