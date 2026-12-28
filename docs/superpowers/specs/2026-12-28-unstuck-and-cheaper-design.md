# Unstuck and cheaper

Goal: do the work on a cheap model and pay for Opus only when it is really stuck.
Measure: cost per task that passes its checks.

## Approaches
- A (chosen): record failed attempts in the hook, ask Opus only for a diagnosis, start the full Opus worker only if that fails.
- B: keep the full worker, improve only the record. Rescues stay expensive.
- C: step through Sonnet first. A failed middle step adds cost.

## Changes
- `opus-advisor`: read-only, few turns. The stuck and "still broken" hints name it.
- Attempt log (files changed, command, failing lines), attached to the advisor or Opus worker.
- Cheap AutoRoute workers are watched too. Shell edits count as attempts. A crashing script counts as a failed check.
- The circuit breaker needs a specific failing line, not only a count.
- The lookup note is removed. Once per session, the user (not the model) sees a tip to try /model haiku.

## Not done
Real token usage in stats. Benchmark runs are capped at $10.
