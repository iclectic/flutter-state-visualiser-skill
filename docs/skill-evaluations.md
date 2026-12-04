# Skill evaluation cases

Run these prompts in a clean session with the installed skill and the named materials. Score the chosen scope, artifact behavior, technical evidence, and output usability. Repository generator tests exercise the matching command-line routes. The Codex smoke test stages the package in a temporary workspace, checks local app-server discovery, and invokes the generator from the path Codex reports. Prompt-driven routing is a separate check.

| Prompt | Observable outcome |
| --- | --- |
| “Show what setState does when called twice in one handler.” | A setState lab with two synchronous increments, one selected State build, and a stable displayed value until paint. |
| “Compare context.watch, read and select when only the username changes.” | Provider lab with watch and select(username) rebuilding, count selector and read unchanged for that provider event. |
| “My unkeyed stateful row keeps the wrong selection after a reorder. Use lib/cart.dart.” | Read-only source inspection with a slot-versus-key comparison, real excerpts and labelled assumptions. |
| “Explain this provided Dart snippet with the source on screen.” | A source-linked replay with inferred or static provenance and verified line mappings. |
| “Replay these measured events alongside your setState demo.” | A trace lab retains timestamps and provenance beside an educational setState lab. |
| “Show me the UI and raster frame work from this DevTools Performance export.” | An observed replay retains frame timestamps and UI and raster durations. It identifies the capture environment and explains the limits of display-interval comparisons. |
| “Show how exact frame time changes after we make this widget const.” | A bounded explanation and simulation or measured evidence when provided. No frame times inferred from source. |

For each artifact, open the HTML offline, exercise the interaction, step backward, and verify the key object or state transition. Confirm that all three depths show the same event order.
