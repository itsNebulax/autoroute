# AutoRoute

AutoRoute is a Claude Code plugin for running your sessions on a cheaper model without getting stuck on hard problems. Haiku or Sonnet does the work. AutoRoute watches for signs that it is stuck, and then has Claude ask a read-only Opus advisor for a diagnosis. The full Opus worker starts only if that is not enough. If your session runs on Opus instead, AutoRoute has large repetitive jobs handed to Haiku.

```
> add JSDoc, input validation and tests to every module in src/lib

AutoRoute → Haiku (haiku-worker): lib-hardening · repetitive work across 8 modules
```

- **Workers only when they pay off.** Starting a worker has a cost, so ordinary tasks are done directly.
- **Notices when a cheaper model is stuck.** It looks at what happens: checks that keep failing after changes, or many script runs that print the same thing. The stronger model gets what was already tried.
- **Conflict guards.** Two workers cannot use the edit tools on the same file at once, and the number of workers is limited.
- **You decide.** Add `route:opus` to a prompt to pick a worker's model, or `route:off` to skip routing.
- **Light.** Prompts are judged by a script on your computer, without calling a model.
- **A bar instead of commands.** A row above the message box shows where each message goes, with buttons to pick a model or turn AutoRoute off.

Claude makes the final decision to delegate, and AutoRoute cannot change your session's model for you. See [Limitations](#limitations).

## New in 2.3.0

- **A small local model sorts messages** instead of word lists. It calls no AI model.
- **`delegate tier` keeps interface, gameplay and bug work in your session.** In [our runs](docs/MEASUREMENTS.md#version-230-against-220-210-and-no-plugin), a stronger model cost 5 to 8 times more on small menu and combat tasks that Haiku solved alone. On one race condition only the hand-over passed (2 of 2 runs, against 0 of 2 with Haiku alone), at about 13 times the cost. The failing runs missed only one case, releasing a connection twice in a row while a caller waits, and passed the rest. 3D work and large jobs are still handed over.
- **Large jobs from Opus got cheaper:** $0.127 against $0.143 with 2.2.0 and $0.207 without the plugin, three runs each.
- **Hard tasks are tried first, without a note.** In the default mode a task that only looks hard no longer gets one, so it does not wait for Node either. Stuck detection and "still broken" work as before.
- **A limit on Opus starts** that AutoRoute suggests, 4 per session. See [Guards](#guards).
- **Shadow mode and ratings.** See what AutoRoute would do without letting it, and tell it when a hand-over was not needed. See [Shadow mode and ratings](#shadow-mode-and-ratings).

The last three were checked with tests and recorded sessions only. No paid run has measured what they save.

## New in 2.2.0

- **Sorting fixes with `delegate tier`.** Making an explosion, a cutscene or a walk cycle goes to Opus. "Do not touch X" is no longer read as work on X. When it is unsure, the message stays in your session.
- **Stuck detection covers more.** It also works when Claude Code does not report the session's model, and script runs stopped by the shell timeout count.

**2.2.0 costs about the same as 2.1.0.** In our runs, large work handed from Opus to Haiku cost about 30% less than Opus alone. A task Haiku could solve alone cost about twice as much with AutoRoute, because it asked the Opus advisor ([details](docs/MEASUREMENTS.md#version-220-against-210-and-no-plugin)). Sorting was no more accurate than 2.1.0 on messages the changes had not seen. The [changelog](CHANGELOG.md) lists all changes.

## New in 2.1.0

- **Better stuck detection.** Successful checks of more tools clear the count, more failures hidden by `| tail` are noticed, and an old failure or a passing build no longer confuses it.
- **Fewer needless hand-overs.** With `delegate tier`, small visual edits stay in your session, hard tasks are never handed to a weaker model, and a follow-up can go back to the worker that already knows the project.
- **File edits no longer wait for Node** unless a worker is running.

**2.1.0 was measured with two runs per task only.** Ordinary work cost about the same as with 2.0.0, and it missed long searches, which was fixed afterwards and not re-run ([details](docs/MEASUREMENTS.md#version-210)). The [changelog](CHANGELOG.md) lists all changes.

## New in 2.0.0

- **A diagnosis before a takeover.** A stuck session first asks a read-only Opus advisor, with a log of what already failed.
- **Cheap workers are watched too**, and shell edits and crashing scripts count as attempts.
- **`delegate tier`** hands over only 3D, animation, hard problems and large jobs: `/autoroute:config set delegate tier`. See [Settings](#settings).
- **Faster sorting.** It runs inside Claude Code: in five first-message runs AutoRoute held a plain message for 12 to 98 ms, against about 200 ms to start Node.
- **Smaller workers.** The Sonnet and Opus workers load a short tool list, which about halved what they start with (31,000 to 15,000 tokens, measured before web search was added back). They have no access to your skills, and of MCP servers only Blender and Roblox Studio.

In a few runs on 28 December 2026, a Haiku session with 2.0.0 passed a task that Haiku alone failed, at $0.09 and $0.20 against $0.28 for Opus. It took longer, one run was cut off, and no setup solved the hardest task. [Measurements](docs/MEASUREMENTS.md#version-200) has the table.

## Pick your session's model first

This matters more than anything the plugin does. Run `/model haiku` or `/model sonnet` in Claude Code.

We ran the same tasks in small demo projects and compared the cost at API prices. These numbers are from version 1.1.0 (22 December 2026) and were not measured again for later versions:

| Task | Opus alone | Opus + AutoRoute | Sonnet + AutoRoute | Haiku + AutoRoute |
| --- | --- | --- | --- | --- |
| Rename and typo | $0.20 | about the same | $0.11 | $0.01 |
| Three small tasks | $0.34 | about the same | $0.17 | $0.01 |
| Docs, validation and tests for 8 modules | $0.44 | $0.28 | $0.16 | $0.01 |
| 8 command line tools with tests | $0.36 | $0.32 | $0.15 | $0.02 |
| Find and fix race conditions | $0.46 | not measured | $0.17 | $0.02 |

Every result passed its checks. The savings in the Sonnet and Haiku columns come from the cheaper model, not from the plugin: no worker was started in those runs. Haiku took much longer on the last task, about 6 minutes instead of 2.

This is a small test, mostly one run per number, on easy to moderately hard tasks. [Measurements](docs/MEASUREMENTS.md) has the details, including the earlier version that made things more expensive.

- **Haiku:** lowest cost. Suits clear, well-defined tasks. Check its work more closely.
- **Sonnet:** a good default for everyday programming.
- **Opus:** for sessions that are mostly hard problems.

## When does it call a stronger model?

In a session on Haiku or Sonnet, AutoRoute suggests the stronger model when one of these happens. If Claude Code does not report the session's model, the suggestion says that it is only for a weaker model than Opus.

- the tests, build or lint still fail after 4 rounds of changes to the code without progress (fewer failures, more passing tests or a new error starts the count again). A failure that was there before any edit does not count, unless you asked to fix something
- the same named failure comes back after 3 rounds of changes. A taken port or a network error does not count here
- 9 script runs in a row with no edit in between, printing the same output, or any output when you asked to fix or pass something. Runs stopped by the shell timeout count too
- you say that earlier attempts did not work, for example "it's still broken"

It reads the output of the checks, so it also notices failures that a command such as `npm test | tail` hides. The summary line of the test runner decides, not words in test names or logs. Changes to test files do not count as attempts. This runs in the background and adds no waiting. What was tried is remembered until a check passes (for failing tests, a test run) or you start a new task, so "continue" does not start over. The suggestion comes at most once per message, or again after a check has passed, and Claude decides.

`/autoroute:config set stuckAfter 6` makes it more patient (6 rounds, or 13 script runs), and `0` turns it all off. The same named failure has its own limit: `/autoroute:config set circuitAfter 5`.

## Install

You need [Claude Code](https://code.claude.com/docs/en/overview) and [Node.js](https://nodejs.org) 20 or later on PATH. AutoRoute was built and tested on Claude Code 2.1.345. It uses your existing Claude Code sign-in, including subscriptions, and needs no API key.

Run these in your shell:

```
claude plugin marketplace add itsNebulax/autoroute
claude plugin install autoroute@itsNebulax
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
| `/autoroute:tools [enable\|disable] [profile]` | Show or enable open-source tool hints, see [OSS.md](OSS.md) |
| `/autoroute:route [task]` | Route a task explicitly |

Apart from `route`, the commands are answered by a local script and use no tokens. Claude Code shows their output under a line that says the operation was blocked by a hook. That is expected: the hook answers before the command reaches the model.

### Choose a model yourself

These choose the suggested worker. They do not change your session's own model.

- For one prompt, add `route:haiku`, `route:sonnet`, `route:opus` or `route:fable` as a separate word.
- To skip routing for one prompt, add `route:off`.
- For all routed prompts, run `/autoroute:config set pin opus`. Undo it with `/autoroute:config set pin none`. A pinned model cheaper than your session gets a worker only for large jobs, because a worker costs more than it saves on small ones. For the same reason, light jobs such as a typo or `git status` stay in your session with any pin. Use `/model haiku` to run everything on Haiku, or `/model opus` for Opus. With `delegate` set to `always`, every task gets the worker.

Questions, short replies, plan mode and other slash commands are not routed, even with a pin. Writing `route:opus` (or another `route:`) in a prompt does route it, question or not.

## Modes

The mode sets how readily a task counts as hard. Words such as password or payment never make a task hard by themselves. In `performance` mode a task that looks hard goes to the stronger model right away. In the others it is tried on your session's model first, without a note.

| Mode | Behaviour |
| --- | --- |
| `eco` | The estimate has to be very sure that a task is hard |
| `balanced` | It has to be sure |
| `performance` | More likely than not is enough, and the stronger model starts right away |
| `auto` (default) | Picks `eco` for simple tasks and `balanced` for the rest |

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
| `maxEscalations` | `2` | 0 to 3 per task, also the resumes suggested per worker |
| `maxAgentsPerPrompt` | `12` | 1 to 50 |
| `maxOpusPerSession` | `4` | 0 to 50 Opus starts per session that AutoRoute itself suggested, `0` is no limit |
| `shadow` | `off` | `on`, `off`: only record hand-overs, see [below](#shadow-mode-and-ratings) |
| `delegate` | `big` | `big`: workers only when they pay off. `tier`: also sends 3D, animation and visual effects work, and what your own `heavy` rules match, to Opus unless your session is already as strong. Interface, gameplay and bug work stays in your session. `always`: a worker for every task, which usually costs more |
| `stuckAfter` | `4` | 0 to 20 failed rounds before a stronger model is suggested, `0` is off |
| `circuitAfter` | `3` | 0 to 10 rounds with the same named failure before the advisor is suggested, `0` is off |
| `compress` | `on` | `on`, `off`: shorten long reports passed between workers |
| `oss.enabled` | `off` | `on`, `off`: allow open-source tool hints |
| `announce` | `on` | `on`, `off`: show the chosen model and reason |

On some plans, Fable is billed to usage credits instead of your included usage. AutoRoute uses it only if you select it.

Rules suggest a fixed tier (`light`, `standard` or `heavy`) for prompts that contain a piece of text. Text in a limit such as "do not touch the ledger" does not count. They ignore case and also match inside words, so `auth` matches "author". If several match, the heaviest wins. `route:` and `pin` override rules.

```
/autoroute:config add-rule heavy payment gateway
/autoroute:config remove-rule heavy payment gateway
```

## Shadow mode and ratings

`/autoroute:config set shadow on` keeps every hand-over note, stuck hint and suggestion to resume a worker back and only records it. Open-source tool hints are off too. Work goes on as if AutoRoute were not there, except when you ask for a worker with `route:` or `/autoroute:route`. `/autoroute:stats` and `/autoroute:status` show how many were recorded and after how many a check passed later without a worker. A check that passes does not prove that the whole task was done.

After a worker starts for a large job or 3D work that AutoRoute suggested (or would have, in shadow mode), the bar shows **Good call** and **Not needed**. Every 3 "not needed" ratings of a kind make AutoRoute 5 points surer before it hands over that kind again, 10 points at most. "Good call" takes one back. Ratings only ever make it more careful: they do not send more work away, and your own rules and the risk rules stay as they are. The advisor for a stuck session cannot be rated. `/autoroute:config reset feedback` clears the ratings.

## How it works

1. **Estimate.** A small model that comes with the plugin runs on your computer and judges the kind of work, its size and its risk. No AI model is called. It is a rough guess. Questions and short replies are skipped.
2. **Delegate.** Most tasks get no note at all and are done directly. Claude gets a short note when a large job on Opus could go to Haiku, when the session is stuck, or when you say that something still does not work. Reviews and audits stay in your session. Claude can overrule it, because it reads the request and the script does not.
3. **Guard.** A second hook checks every worker launch, and every file edit while a worker runs (see below).
4. **Escalate.** Each worker is told to end with `done`, `partial` or `escalate`. After `escalate`, AutoRoute tells Claude which stronger worker to start and forwards the earlier report to it. After an API error, it suggests resuming the same worker instead.

| Worker | Model | Use |
| --- | --- | --- |
| `haiku-worker` | `haiku` | Large repetitive jobs that are clearly specified, simple edits. Has only file, search and shell tools |
| `sonnet-worker` | `sonnet` | Standard programming, when you ask for it or a Haiku worker escalates |
| `sonnet-reviewer` | `sonnet` | Code review; has no file editing tools |
| `opus-advisor` | `opus` | Diagnosis for a stuck session, with the recorded attempts. Reads only, at most 8 turns |
| `opus-worker` | `opus` | Architecture, algorithms, hard debugging, physics, multi-system work |

Models are set by alias, so Claude Code picks the current version for your account and provider. `/autoroute:status` shows the version that actually ran.

### Guards

- Workers have no tool for starting other agents, so delegation cannot loop.
- There are limits on workers at once, workers per prompt and escalations per task.
- AutoRoute suggests at most 4 Opus or Fable starts per session (`maxOpusPerSession`). After that it tells Claude to go on or ask you, and refuses more. Starts you ask for do not count: `route:opus`, `/autoroute:route`, a pin on Opus or Fable, or asking for one in your message, such as "ask the advisor". A plain "yes" counts right after the limit was reached. If you say not to use Opus, AutoRoute does not suggest it for that message. The limit also counts 3D work with `delegate tier`. This limits launches, not money, because Claude Code does not tell hooks what a worker costs.
- A worker that stops without finishing is suggested for a resume at most `maxEscalations` times.
- An escalation has to go to a stronger model and can happen only once per worker.
- A task that is already running is not started twice.
- A worker is refused if its declared files overlap with those of a running worker.
- Two workers cannot edit the same file at the same time, and a worker cannot edit files another one has declared.

## Limitations

- **The main session keeps its model.** A plugin hook cannot switch it. AutoRoute delegates to subagents instead, which is the closest supported route.
- **Delegation is Claude's decision.** Hooks can add context to a prompt and block tool calls, but cannot force a subagent to start. Claude usually follows the estimate, not always.
- **A worker is not free.** It reads some 20,000 tokens or more before it starts, and the main session still plans and reads the report. `claude plugin details` estimates that the plugin itself adds about 350 tokens to every session. `/autoroute:stats` shows no savings, because Claude Code does not report enough to calculate them.
- **Token counts are limited.** Claude Code gives hooks no usage data for background workers, and only the final request for foreground ones. `stats` says so instead of estimating. Use `/usage` for real usage.
- **File guards cover the Edit, Write and NotebookEdit tools.** Changes made through shell commands are not detected.
- **Estimates are rough and come from a small model trained mostly on made-up English messages.** They can be wrong, and Claude can overrule them. When it is unsure, the message stays in your session, which happens more often in other languages. Short ones may get no estimate; `/autoroute:route <task>` routes them anyway.
- **Plan mode is left alone.**
- **Needs a Claude Code that runs plugin modules.** Prompts are routed, and file edits guarded, by the plugin's in-app module. On a version without them, only commands, launch limits and stuck detection work.

## Privacy

Everything stays on your computer, in Claude Code's data folder for the plugin (`~/.claude/plugins/data/`):

- settings
- how many checks failed in the current task, and a log of up to 6 failed attempts: the files changed, the command and the last failing lines of its output (each cut at 200 characters)
- one record per routing decision: a random ID, the session's model, the kind of work, how sure it was, what AutoRoute would do, what it did, and a reason from a fixed list of labels. Never text from your prompt. Your ratings are two numbers in the settings
- a run log with task names, models, times and results, but no prompts; it stays until you run `/autoroute:stats reset confirm`, and old entries are dropped once it grows past several megabytes
- session records with worker reports, which can quote your code, and the paths of files workers edited; these are removed after about 7 days, when a new session starts
- the latest internal error, in `last-error.txt`

Uninstalling the plugin deletes the folder by default.

## Security

The hook script makes no network requests, starts no other programs and has no dependencies. It never approves permission prompts. The in-app module starts that script with `node`.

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
