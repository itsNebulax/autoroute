# AutoRoute

AutoRoute is a Claude Code plugin that helps Claude hand each coding task to a subagent on a suitable model. By default it suggests Haiku for simple edits, Sonnet for standard programming and Opus for hard problems.

It is for people who run Claude Code on a strong model and give it a mix of small and large tasks. The small ones no longer have to run on the strong model.

```
> - rename getUser to fetchUser everywhere
  - add a cart module with tests

AutoRoute → Haiku (haiku-worker): rename-user · simple rename
AutoRoute → Sonnet (sonnet-worker): cart-module · standard feature with tests
```

- **Local estimates.** A script on your computer judges each prompt by keywords and size, without calling a model.
- **Parallel work.** Claude can split a request into independent parts, each on its own model.
- **Escalation.** When a worker reports that a task is too hard, AutoRoute suggests a stronger model and passes the report on.
- **Conflict guards.** Two workers cannot use the edit tools on the same file at once, and the number of workers is limited.
- **You decide.** Add `route:opus` to a prompt to pick the worker's model, or `route:off` to skip routing.
- **Four modes and run statistics.** Choose how readily stronger models are used, and see what ran.

AutoRoute does not change your main session's model, and Claude makes the final decision to delegate. See [Limitations](#limitations).

## Install

You need [Claude Code](https://code.claude.com/docs/en/overview) and [Node.js](https://nodejs.org) 20 or later on PATH. AutoRoute was built and tested on Claude Code 2.1.345. It uses your existing Claude Code sign-in, including subscriptions, and needs no API key.

Run these in your shell:

```
claude plugin marketplace add amir200132001-cmd/autoroute
claude plugin install autoroute@amir200132001-cmd
```

Start a new session, or run `/reload-plugins` in an open one. Then check it with `/autoroute:status`.

To try it from a local copy without installing:

```
claude --plugin-dir ./plugins/autoroute
```

## Commands

| Command | What it does |
| --- | --- |
| `/autoroute:enable` | Turn routing on |
| `/autoroute:disable` | Turn routing off |
| `/autoroute:status` | Mode, model versions, last estimate, running workers |
| `/autoroute:mode [name]` | Show or set the mode |
| `/autoroute:stats [session\|all\|reset]` | Task counts, times, results, escalations, blocked launches |
| `/autoroute:config` | Show or change settings and rules |
| `/autoroute:route [task]` | Route a task explicitly |

Apart from `route`, the commands are answered by a local script and use no tokens. Claude Code shows their output under a line that says the operation was blocked by a hook. That is expected: the hook answers before the command reaches the model.

### Choose a model yourself

These choose the suggested worker. They do not change your session's own model.

- For one prompt, add `route:haiku`, `route:sonnet`, `route:opus` or `route:fable` as a separate word.
- To skip routing for one prompt, add `route:off`.
- For all routed prompts, run `/autoroute:config set pin opus`. Undo it with `/autoroute:config set pin none`.

Questions, short replies, plan mode and other slash commands are not routed, even with a pin.

## Modes

| Mode | Behaviour |
| --- | --- |
| `eco` | Uses Opus only when several signs point to a hard task |
| `balanced` | Haiku for simple, Sonnet for standard, Opus for hard tasks |
| `performance` | Moves to stronger models sooner, for example on risky changes |
| `auto` (default) | Picks one of the three for each prompt: `performance` when security, payment or data-loss risks come together and after repeated escalations, `eco` for simple tasks, `balanced` for the rest |

## Settings

Change a setting with `/autoroute:config set <key> <value>`.

| Key | Default | Values |
| --- | --- | --- |
| `mode` | `auto` | `eco`, `balanced`, `performance`, `auto` |
| `pin` | `none` | `none`, `haiku`, `sonnet`, `opus`, `fable` |
| `models.light` | `haiku` | `haiku`, `sonnet`, `opus`, `fable` |
| `models.standard` | `sonnet` | same |
| `models.heavy` | `opus` | same |
| `maxParallel` | `4` | 1 to 16 workers at once |
| `maxEscalations` | `2` | 0 to 3 per task |
| `maxAgentsPerPrompt` | `12` | 1 to 50 |
| `announce` | `on` | `on`, `off`: show the chosen model and reason |

On some plans, Fable is billed to usage credits instead of your included usage. AutoRoute uses it only if you select it.

Rules suggest a fixed tier (`light`, `standard` or `heavy`) for prompts that contain a piece of text. They ignore case and also match inside words, so `auth` matches "author". If several match, the heaviest wins. `route:` and `pin` override rules.

```
/autoroute:config add-rule heavy payment gateway
/autoroute:config remove-rule heavy payment gateway
```

## How it works

1. **Estimate.** A hook scores each prompt on difficulty, reasoning, complexity, context size and risk, using keywords and size. No model is called. It is a rough guess. Questions and short replies are skipped.
2. **Delegate.** Claude receives the estimate, reads the `route` skill once per session, splits the request where the parts are independent, and starts a worker for each part. Claude can overrule the estimate, because it reads the request and the script does not.
3. **Guard.** A second hook checks every worker launch and file edit (see below).
4. **Escalate.** Each worker is told to end with `done`, `partial` or `escalate`. After `escalate`, AutoRoute tells Claude which stronger worker to start and forwards the earlier report to it. After an API error, it suggests resuming the same worker instead.

| Worker | Model | Use |
| --- | --- | --- |
| `haiku-worker` | `haiku` | File operations, renames, formatting, basic docs, small fixes |
| `sonnet-worker` | `sonnet` | Features, UI, refactoring, tests, moderate debugging |
| `sonnet-reviewer` | `sonnet` | Code review; has no file editing tools |
| `opus-worker` | `opus` | Architecture, algorithms, hard debugging, physics, multi-system work |

Models are set by alias, so Claude Code picks the current version for your account and provider. `/autoroute:status` shows the version that actually ran.

### Guards

- Workers have no tool for starting other agents, so delegation cannot loop.
- There are limits on workers at once, workers per prompt and escalations per task.
- An escalation has to go to a stronger model and can happen only once per worker.
- A task that is already running is not started twice.
- A worker is refused if its declared files overlap with those of a running worker.
- Two workers cannot edit the same file at the same time, and a worker cannot edit files another one has declared.

## Limitations

- **The main session keeps its model.** A plugin hook cannot switch it. AutoRoute delegates to subagents instead, which is the closest supported route.
- **Delegation is Claude's decision.** Hooks can add context to a prompt and block tool calls, but cannot force a subagent to start. Claude usually follows the estimate, not always.
- **A worker is not free.** It starts with an empty context and the main session still plans and reads reports. `claude plugin details` estimates that the plugin adds about 470 tokens to every session and about 1,100 when the `route` skill is read. Each routed prompt also gets a short note. Routing helps most when your session runs on a strong model and the tasks vary. AutoRoute does not claim or calculate savings.
- **Token counts are limited.** Claude Code gives hooks no usage data for background workers, and only the final request for foreground ones. `stats` says so instead of estimating. Use `/usage` for real usage.
- **File guards cover the Edit, Write and NotebookEdit tools.** Changes made through shell commands are not detected.
- **Estimates are rough and use English keywords.** They can be wrong, and Claude can overrule them. Longer prompts in other languages are marked as low confidence. Short ones may get no estimate; `/autoroute:route <task>` routes them anyway.
- **Plan mode is left alone.**

## Privacy

Everything stays on your computer, in Claude Code's data folder for the plugin (`~/.claude/plugins/data/`):

- settings
- a run log with task names, models, times and results, but no prompts; it stays until you run `/autoroute:stats reset confirm`, and old entries are dropped once it grows past several megabytes
- session records with worker reports, which can quote your code, and the paths of files workers edited; these are removed after about 7 days, when a new session starts
- the latest internal error, in `last-error.txt`

Uninstalling the plugin deletes the folder by default.

## Security

The hook script makes no network requests, starts no other programs, has no dependencies and never approves permission prompts. [SECURITY.md](SECURITY.md) lists what it does, what it cannot protect against, and how to report a problem privately.

## Development

```
node --test
claude plugin validate . --strict
claude plugin validate plugins/autoroute --strict
```

The plugin and its tests have no dependencies. Tests use hook payload shapes captured from a real session. CI is set up for Linux, macOS and Windows.

To release a version, raise `version` in `plugins/autoroute/.claude-plugin/plugin.json`. Installed copies update only when it changes.

Problems? See [Troubleshooting](docs/TROUBLESHOOTING.md).

## License

[MIT](LICENSE)
