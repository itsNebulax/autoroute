# AutoRoute

AutoRoute helps Claude Code hand each coding task to a subagent on a suitable model: Haiku for simple edits, Sonnet for standard programming, Opus for hard problems. A small local script estimates every prompt without calling a model, and Claude decides whether to delegate. When a worker reports that a task is too hard, AutoRoute suggests a stronger model. Your main session keeps its own model.

It needs Node.js 20 or later on PATH and works with your normal Claude Code sign-in, with no API key.

| Command | What it does |
| --- | --- |
| `/autoroute:enable`, `/autoroute:disable` | Turn routing on or off |
| `/autoroute:status` | Mode, model versions, running workers |
| `/autoroute:mode [eco\|balanced\|performance\|auto]` | Show or set the mode |
| `/autoroute:stats [session\|all\|reset]` | Task counts, times, escalations |
| `/autoroute:config` | All settings and routing rules |

Add `route:haiku`, `route:sonnet`, `route:opus`, `route:fable` or `route:off` to a prompt to choose for that prompt only.

AutoRoute stores its settings, run log and worker reports on your computer, in its Claude Code plugin data folder. It sends nothing anywhere.
