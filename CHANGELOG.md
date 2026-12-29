# Changelog

## 2.0.0

- A stuck session asks a read-only Opus advisor for a diagnosis first. The Opus worker starts only if checks keep failing after that.
- The hook records failed attempts and attaches them to the advisor or Opus worker.
- Haiku and Sonnet workers are watched too, shell edits count as attempts, and crashing scripts count as failed checks.
- A circuit breaker triggers after 2 identical named failures. A search counts as stuck after 9 script runs.
- An ordinary task on Sonnet or Opus shows you, once, a tip to try /model haiku.
- Optional hints for open-source tools (`/autoroute:tools`), shorter reports between workers, and estimated savings per launched worker in `stats`.
- An AutoRoute bar above the message box shows where each message goes, with buttons to pick a model.
- `delegate tier`: only 3D, animation, hard problems and large jobs are handed over.
- Sorting runs inside the app (usually tens of milliseconds instead of about 0.2 s). Needs a Claude Code that runs plugin modules.
- The Sonnet and Opus workers load only file, shell, web, Blender and Roblox Studio tools, halving what they start with.
- Fix: plan mode is respected, `/autoroute:route` routes again, command changes apply from the next message, and the bar uses the same data folder as the commands.
- Fix: messages that only mention rendering or Blender stay; projects under a `test` folder are watched; a silent `tsc` counts as passed.
- "It did not work" with nothing tried asks for one careful fix before any advisor; more ways of saying it are recognised. No cheap-model tip for risky work.
- Fix: a prompt containing "author" no longer counts as a security risk.

## 1.2.0

- AutoRoute notices when a Haiku or Sonnet session is stuck, and suggests handing the problem to the stronger model with everything that was tried. It uses what happens in the session, not keywords.
- Saying that something is still broken suggests the stronger model at once.
- New setting `stuckAfter`, and `stats` shows how often it happened.
- macOS tests run on Intel machines, because GitHub had no Apple silicon machines available.

## 1.1.0

- Ordinary tasks are done directly. In our measurements, 1.0.1 made small and medium tasks more expensive by using a worker for them.
- Large repetitive jobs in an Opus session go to a single Haiku worker.
- In a Haiku or Sonnet session, hard tasks are tried first and move to Opus when that fails.
- New setting `delegate`. `always` brings back a worker for every task.
- Less overhead: the plugin adds about 350 tokens to a session instead of about 470, and most prompts get no note.
- Statistics keep a worker's result when Claude Code reports its end twice.
- The README recommends a session model and shows what was measured.

## 1.0.1

- Prompt estimates: fewer real tasks sent to Haiku, fewer small edits sent to Opus, and tasks phrased like questions are recognised.
- Failed or denied launches no longer use up limits or block an escalation.
- Resuming a session frees the places of workers that ended with it.
- Files a worker declares are reserved for it. Reviewers no longer reserve files.
- Long reports keep their status, and reports reach the right worker when several start at once.
- Clearer description of what the plugin does and does not do.

## 1.0.0

- First release.
