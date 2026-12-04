import 'package:flutter/widgets.dart';
import 'package:flutter_bloc/flutter_bloc.dart' as bloc;
import 'package:flutter_riverpod/flutter_riverpod.dart' as riverpod;
import 'package:flutter_test/flutter_test.dart';

import 'framework_test.dart' show screen;

typedef ProfileData = ({int count, String username});
const initial = (count: 0, username: 'Ada');

final profileProvider = riverpod.NotifierProvider<RiverpodProfile, ProfileData>(
  RiverpodProfile.new,
);

class RiverpodProfile extends riverpod.Notifier<ProfileData> {
  @override
  ProfileData build() => initial;

  void increment() =>
      state = (count: state.count + 1, username: state.username);

  void rename() => state = (count: state.count, username: 'Lin');
}

class ProfileCubit extends bloc.Cubit<ProfileData> {
  ProfileCubit() : super(initial);

  void increment() => emit((count: state.count + 1, username: state.username));

  void rename() => emit((count: state.count, username: 'Lin'));
}

class ProfileBloc extends bloc.Bloc<String, ProfileData> {
  ProfileBloc() : super(initial) {
    on<String>(
      (username, emit) => emit((count: state.count, username: username)),
    );
  }
}

void main() {
  testWidgets('Riverpod watch, selected username and callback read', (
    tester,
  ) async {
    final container = riverpod.ProviderContainer.test();
    final builds = {'watch': 0, 'select': 0, 'read': 0};
    void record(String name) => builds[name] = builds[name]! + 1;

    await tester.pumpWidget(
      screen(
        riverpod.UncontrolledProviderScope(
          container: container,
          child: Column(
            children: [
              riverpod.Consumer(
                builder: (context, ref, child) {
                  record('watch');
                  return Text('count: ${ref.watch(profileProvider).count}');
                },
              ),
              riverpod.Consumer(
                builder: (context, ref, child) {
                  record('select');
                  return Text(
                    ref.watch(
                      profileProvider.select((profile) => profile.username),
                    ),
                  );
                },
              ),
              riverpod.Consumer(
                builder: (context, ref, child) {
                  record('read');
                  return GestureDetector(
                    onTap: () => ref.read(profileProvider.notifier).increment(),
                    child: const Text('Increment'),
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
    expect(builds, {'watch': 1, 'select': 1, 'read': 1});
    await tester.tap(find.text('Increment'));
    await tester.pump();
    expect(find.text('count: 1'), findsOneWidget);
    expect(builds, {'watch': 2, 'select': 1, 'read': 1});

    container.read(profileProvider.notifier).rename();
    await tester.pump();
    expect(find.text('Lin'), findsOneWidget);
    expect(builds, {'watch': 3, 'select': 2, 'read': 1});
  });

  testWidgets(
    'Cubit drives broad builds, selected builds, and separate effects',
    (tester) async {
      final profile = ProfileCubit();
      addTearDown(profile.close);
      var broad = 0;
      var selected = 0;
      final effects = <ProfileData>[];
      await tester.pumpWidget(
        screen(
          bloc.BlocProvider.value(
            value: profile,
            child: Column(
              children: [
                bloc.BlocBuilder<ProfileCubit, ProfileData>(
                  builder: (context, data) {
                    broad++;
                    return Text('count: ${data.count}');
                  },
                ),
                bloc.BlocSelector<ProfileCubit, ProfileData, String>(
                  selector: (data) => data.username,
                  builder: (context, username) {
                    selected++;
                    return Text(username);
                  },
                ),
                bloc.BlocListener<ProfileCubit, ProfileData>(
                  listener: (context, data) => effects.add(data),
                  child: const SizedBox.shrink(),
                ),
              ],
            ),
          ),
        ),
      );
      expect((broad, selected, effects.length), (1, 1, 0));
      profile.increment();
      expect(profile.state.count, 1);
      expect(effects, isEmpty);
      await tester.idle();
      await tester.pump();
      expect(find.text('count: 1'), findsOneWidget);
      expect((broad, selected, effects.length), (2, 1, 1));
      profile.rename();
      await tester.idle();
      await tester.pump();
      expect(find.text('Lin'), findsOneWidget);
      expect((broad, selected, effects.length), (3, 2, 2));
      expect(effects, [
        (count: 1, username: 'Ada'),
        (count: 1, username: 'Lin'),
      ]);
    },
  );

  test('Bloc processes an event into a changed state', () async {
    final profile = ProfileBloc();
    addTearDown(profile.close);
    final firstUpdate = profile.stream.first;
    profile.add('Lin');
    expect(await firstUpdate, (count: 0, username: 'Lin'));
  });
}
