# AutoRoute

AutoRoute is for running Claude Code sessions on a cheaper model, such as Haiku or Sonnet, without getting stuck on hard problems. Ordinary work is done directly. When a task proves too hard, AutoRoute has Claude ask a read-only Opus advisor, and hands the task to an Opus worker only if that is not enough. In an Opus session, large repetitive jobs go to a Haiku worker. Claude makes the final decision, and you choose the session model yourself with `/model`.

It needs Node.js 20 or later on PATH and works with your normal Claude Code sign-in, with no API key.

| Command | What it does |
| --- | --- |
| `/autoroute:enable`, `/autoroute:disable` | Turn routing on or off |
| `/autoroute:status` | Mode, model versions, running workers |
| `/autoroute:mode [eco\|balanced\|performance\|auto]` | Show or set the mode |
| `/autoroute:stats [session\|all\|reset]` | Task counts, times, escalations, estimated tokens saved |
| `/autoroute:config` | All settings and routing rules |
| `/autoroute:tools` | Open-source tool profiles |

Install it:

```
/plugin install autoroute --marketplace itsNebulax/autoroute
```

A bar above the message box shows where each message goes and lets you force a model or turn AutoRoute off.

Add `route:haiku`, `route:sonnet`, `route:opus`, `route:fable` or `route:off` to a prompt to choose for that prompt only.

AutoRoute stores its settings, run log and worker reports on your computer, in its Claude Code plugin data folder. It sends nothing anywhere.
