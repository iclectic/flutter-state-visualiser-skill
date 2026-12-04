import 'package:flutter/widgets.dart';
import 'package:provider/provider.dart';

void main() => runApp(
  ChangeNotifierProvider(
    create: (_) => Profile(),
    child: const Directionality(
      textDirection: TextDirection.ltr,
      child: ProfileDemo(),
    ),
  ),
);

class Profile extends ChangeNotifier {
  int count = 0;
  String username = 'Ada';

  void increment() {
    count++;
    notifyListeners();
  }

  void rename() {
    username = 'Lin';
    notifyListeners();
  }
}

class ProfileDemo extends StatelessWidget {
  const ProfileDemo({super.key});

  @override
  Widget build(BuildContext context) => Column(
    children: [
      Builder(
        builder: (context) => Text('watch: ${context.watch<Profile>().count}'),
      ),
      Builder(
        builder: (context) =>
            Text('count: ${context.select((Profile p) => p.count)}'),
      ),
      Builder(
        builder: (context) =>
            Text('name: ${context.select((Profile p) => p.username)}'),
      ),
      GestureDetector(
        onTap: () => context.read<Profile>().increment(),
        child: const Text('Increment'),
      ),
      GestureDetector(
        onTap: () => context.read<Profile>().rename(),
        child: const Text('Rename'),
      ),
    ],
  );
}
