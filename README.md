# Flutter State Visualiser

Say you reorder a list in Flutter and the state seems to end up on the wrong row. Replay the reorder one step at a time and you can see which element and `State` object each row keeps.

The same approach helps with other questions. What does `setState` schedule after a tap? Why does changing a username rebuild one view but leave another alone? The gallery follows each update from the Dart callback to the objects behind the screen.

You can run the built-in labs on their own or use the Agent Skill to ask for a replay based on your Flutter code. The generator produces a standalone HTML file that opens in your browser, even offline. [Agent Skills specification](https://agentskills.io/specification)

![The setState lab showing the execution map, Dart source and timeline](docs/media/setstate-desktop.png)

## Start here

From the repository root, run this with Node.js 22 or later.

```sh
node flutter-state-visualiser/scripts/generate.mjs --gallery --out dist/index.html
```

Open `dist/index.html` in your browser. Choose a lab, try an action and pause wherever you want to look more closely.

If you're preparing a workshop or want to focus on one topic, list the available labs and generate just the ones you need.

```sh
node flutter-state-visualiser/scripts/generate.mjs --list
node flutter-state-visualiser/scripts/generate.mjs --scenario three-trees --scenario keys --depth internals --out dist/workshop.html
```

## What to try

| Lab | What you can see |
| --- | --- |
| The Anatomy of `setState` | Call `setState` twice before a frame. Follow both changes in memory and see when the displayed counter catches up. |
| Flutter’s Three Trees | Increment a score and see which widget configurations change and which elements and render objects stay in place. |
| Element Reuse and the Mystery of Keys | Reorder the same rows without keys, then with `ValueKey`, `ObjectKey` and a fresh `UniqueKey`. Compare which rows keep their state. |
| `ChangeNotifier` and the Notification Lifecycle | Send a notification with unchanged data, detach a listener or dispose of the model. See what each action does to the callbacks. |
| Provider Rebuild Laboratory | Change the username and predict what happens to views that use `watch`, `read` and `select`. |

Use the timeline to step forwards and backwards through an update. As you move, the diagram and highlighted Dart lines follow the same event. You can select objects in the diagram with the keyboard. In the keys lab, you can also reorder rows by dragging them or using the arrow buttons.

The comparisons and prediction questions give you a result to check against your own reasoning. For a walkthrough, presentation mode enlarges the workspace and hides the side panels. The gallery has light and dark themes.

You can export a diagram as SVG or the replay as JSON from **Options** in the execution map. To share a lab, send the generated HTML file. You can also host that file if you want to share a link.

The field guides cover declarative UI, lifecycle and same-frame reinsertion, inherited dependencies, repaint boundaries, stale async results, local builders, and Riverpod and Bloc subscriptions. [Project roadmap](docs/architecture.md#roadmap)

## Install the skill

The same skill folder works with Codex, Claude Code and Grok Build. Copy the whole folder so the agent has the visualisation engine and lab files. The agent's environment needs Node.js 22 or later to run the generator.

### Codex and Grok Build

Codex and both local Grok Build interfaces read `~/.agents/skills`. From this repository's root, copy the skill there once.

```sh
mkdir -p ~/.agents/skills
cp -R flutter-state-visualiser ~/.agents/skills/
```

In Codex, use `$flutter-state-visualiser`. In the Grok Build Agents Window, type `/` and select the skill. You can also ask for it by name. [Codex skills](https://learn.chatgpt.com/docs/build-skills#where-codex-loads-local-skills) · [Grok Build skills](https://docs.grok.com/build/agents-window/skills)

### Claude Code

For your own projects, copy the skill into `~/.claude/skills` from this repository's root.

```sh
mkdir -p ~/.claude/skills
cp -R flutter-state-visualiser ~/.claude/skills/
```

Open Claude Code in the Flutter project you want to explore and invoke `/flutter-state-visualiser`. To share the skill with a team through a repository, place the same folder under that project's `.claude/skills/`. [Claude Code skills](https://code.claude.com/docs/en/skills)

### Claude web and desktop chat

When **Create and edit files** is enabled, you can upload the skill as a ZIP. Run these commands from this repository's root to package the skill from the checked-out commit.

```sh
mkdir -p dist
git archive --format=zip --output=dist/flutter-state-visualiser.zip HEAD flutter-state-visualiser
```

In Claude, open **Customize > Skills**, choose **Create skill**, then **Upload a skill**. Upload `dist/flutter-state-visualiser.zip` and enable it. Ask Claude for a downloadable HTML replay and provide any source files or recordings you want it to use. Generation depends on Node.js being available in the session. [Custom skills in Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude)

### Cursor

In versions of Cursor with Agent Skills, copy the same folder into `~/.cursor/skills` and select it from the Agent chat slash menu. [Cursor's Agent Skills announcement](https://prod.cursor.com/changelog/2-4#skills)

```sh
mkdir -p ~/.cursor/skills
cp -R flutter-state-visualiser ~/.cursor/skills/
```

### Try it

Ask for Flutter State Visualiser by name, or select the skill and try one of these prompts.

- “Show me what happens when setState runs twice before a frame. Let me predict the rebuild count.”
- “Compare context.watch, context.read and context.select when count and username change independently.”
- “Inspect the key problem in lib/cart.dart and generate a lab using the original source lines.”
- “Turn my capture.json into a replay with the original runtime timestamps.”

[Skill entry point](flutter-state-visualiser/SKILL.md)

## Bring your own code or recording

### Dart source

The optional Dart analyser reads a single file or the project's `lib/` directory. It keeps the original source locations and reports SDK and package information when it finds it.

If the project already has its Dart packages configured, use symbol resolution to tell a Provider `watch` call apart from another method with the same name. The analyser can also show which widget expressions are nested in the source. It can produce a source map for you to inspect or a report an agent can use to build a focused replay. [Project analysis workflow](flutter-state-visualiser/references/project-analysis.md)

### Runtime observations

The built-in labs are labelled simulations. The generator replays scenario data and displays the Dart for inspection. Use the scenario template to build a lab from static findings or to explain behaviour you infer from code.

If you have a recording, the trace format keeps the original event order, timestamps and capture details. [Scenario and trace format](flutter-state-visualiser/references/scenario-format.md)

To see the difference, open the bundled widget test recording alongside the `setState` simulation.

```sh
node flutter-state-visualiser/scripts/generate.mjs --scenario set-state --trace fixtures/flutter_probe/captures/recorded-counter.json --out dist/capture.html
```

The recording contains two observations from a local Flutter widget test. Each timestamp marks when the test observed the result.

You can also import a Flutter DevTools Performance snapshot. The replay shows the original frame timestamps and the time DevTools reported for UI and raster work.

```sh
node flutter-state-visualiser/scripts/generate.mjs --scenario boundaries --devtools performance.json --out dist/frame-timings.html
```

[DevTools replay screenshot](docs/media/devtools-desktop.png)

## How the labs are checked

The fixtures passed on Flutter **3.47.8** and Dart **3.13.7**. The package tests used Provider **6.1.5+1**, Flutter Riverpod **3.4.3**, Flutter Bloc **9.1.2** and Bloc **9.2.2**.

The tests check batching, element and state identity, lifecycle calls, inherited notifications, repaint boundaries and package subscription behaviour. [Flutter and package references](flutter-state-visualiser/references/framework-behavior.md)

![Provider Rebuild Laboratory in dark mode](docs/media/provider-dark.png)

The local Chrome tests capture these views from the gallery. See how it looks on a [tablet](docs/media/trees-tablet.png) and on a [phone](docs/media/provider-mobile.png).

## Develop and contribute

Run `node --test test/*.test.mjs` to check the replays, scenario format and HTML generator.

For the Flutter fixtures, run `flutter pub get` and `flutter test` from `fixtures/flutter_probe`. The contribution guide explains how to run the browser checks and write a new scenario. [Contribution guide](CONTRIBUTING.md)

For details on the engine, including its limits and planned work, read the [architecture notes](docs/architecture.md).

[MIT licence](LICENSE)
