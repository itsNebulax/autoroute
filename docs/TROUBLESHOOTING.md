# Troubleshooting

### A command says the hooks are not active

The AutoRoute hook did not run. Check these in order:

1. `node --version` prints 20 or later in the shell you start Claude Code from.
2. You ran `/reload-plugins` or started a new session after installing.
3. `disableAllHooks` is not set in your Claude Code settings, and your organization does not restrict hooks.

`/hooks` lists the hooks Claude Code has loaded.

### Command output starts with "operation blocked by hook"

This is normal. AutoRoute answers its commands in a hook, which uses no tokens, and Claude Code labels such answers this way.

### Claude does the work itself

- Run `/autoroute:status`. "Last estimate" shows what AutoRoute made of your last prompt. It is empty for questions, short replies, plan mode and `route:off`.
- This is normal for most tasks. By default, a worker starts only for large jobs in an Opus session, for tasks that prove too hard for a cheaper session model, or when you ask for one. `/autoroute:config set delegate always` uses a worker for every task.
- Claude makes the final decision. To insist, use `/autoroute:route <task>` or name the worker, for example "use autoroute:haiku-worker".

### It suggests Opus too early or too late

Run `/autoroute:config set stuckAfter <number>`. Higher is more patient, `0` turns it off. `circuitAfter` does the same for one failure that keeps coming back (3 by default). Settings saved by an earlier version keep the old value of 2: `/autoroute:config set circuitAfter 3` changes it. It only recognises common test, build and lint tools. If your check prints its result in an unusual way, a failure is noticed only when the command itself returns an error.

### The wrong model is chosen

Add `route:opus` (or another model) to the prompt. If it happens often, add a rule such as `/autoroute:config add-rule heavy ledger`, or change the mode.

### A worker runs on a different model than requested

AutoRoute shows a notice when a worker runs on a different model family, for example Sonnet instead of Haiku. Possible causes:

- `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` is set, which puts every subagent on one model.
- Your organization's `availableModels` list does not include the model.

If only the version differs, there is no notice. This happens when your session runs on another version of the same family. `/autoroute:status` shows the version that last ran.

### "AutoRoute: ... workers are already running"

A limit was reached and Claude will continue when a worker finishes. If nothing is running, a worker probably ended without telling Claude Code. Its place is freed after 2 hours, or at once when you resume the session or start a new one. You can also raise `maxParallel`.

### An edit is refused because another worker has the file

Two workers tried to change one file. The refused worker names the file in its report, and Claude handles it afterwards.

### Reset everything

`/autoroute:config reset` restores the settings, and `/autoroute:stats reset confirm` deletes the statistics.

### Report a bug

Internal errors never stop your session. The latest one is saved as `last-error.txt` in the plugin's data folder under `~/.claude/plugins/data/`. Include it in the report, along with the output of `claude --version` and `node --version`. Check it for private paths first.
