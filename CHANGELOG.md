# Changelog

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
