# Measurements

Measured on 22 December 2026 with Claude Code 2.1.345 on Windows, using `claude -p` in auto permission mode. The aliases ran as Opus 5.5, Sonnet 5.5 and Haiku 5.5. Cost is `total_cost_usd` as reported by Claude Code: API prices, workers included. On a subscription you do not pay it, and it may not match how usage counts towards your limits.

**Read these as rough indications.** Most numbers are single runs, on small demo projects, with tasks we chose ourselves. Results were checked by scripts, not by a careful code review.

## Tasks

| Name | Task | Check |
| --- | --- | --- |
| Small | Rename a function everywhere and fix a typo | Old name and typo are gone |
| Mixed | The rename, plus two new modules with tests | Files exist and all tests pass |
| Large | JSDoc, input validation and tests for 8 modules | Tests exist for each and all pass |
| Tools | A command line version of 8 functions, with tests | Same |
| Hard | Find and fix the race conditions in a connection pool | 4 hidden tests |

## Version 2.1.0

Measured on 29 December 2026 the same way as 2.0.0, two runs per task, in a Haiku session with AutoRoute. A cut-off run reports no cost.

| Task | Haiku + 2.1.0 |
| --- | --- |
| Ordinary (rename, typo) | 2 of 2 pass, $0.004 |
| Formula "parity" | 2 of 2 pass, $0.022 and $0.020 |
| Formula "mixed" | 1 of 2 pass: $0.10, one cut off |
| Formula "hard" | 0 of 2: $0.045 (gave up), one cut off |

- **AutoRoute never stepped in: no hint, no advisor, no worker.** Its stuck detection now counts script runs only when they print the same output, and these searches print something new each time. Replaying the recorded sessions, 2.0.0 would have given a hint at the 10th command in three of the four "mixed" and "hard" runs.
- Fixed after these runs: script runs that change nothing now count again when the message asked to fix or pass something. Replaying the same sessions, the fixed version gives the hint where 2.0.0 did. Not measured with new runs.

## Version 2.0.0

Measured on 28 December 2026 with `node bench/run.mjs`, Claude Code 2.1.345, other plugins off. Too few runs to be more than a hint. Runs are cut off after 10 minutes; a cut-off run reports no cost.

| Task | Haiku alone | Haiku + 1.2.0 | Haiku + 2.0.0 | Opus alone |
| --- | --- | --- | --- | --- |
| Ordinary (rename, typo) | pass, $0.004 | pass, $0.003 | pass, $0.003 | pass, $0.078 |
| Formula "parity" | pass, $0.037 | pass, $0.17 | pass, $0.02 (2 runs) | pass, $0.19 |
| Formula "mixed" | fail, cut off | 1 of 2 pass, both cut off | 2 of 3 pass: $0.20, $0.09, one cut off | pass, $0.28 |
| Formula "hard" | fail, cut off | fail, cut off | 0 of 4 (one full rescue: $0.62) | fail, cut off |

- On "mixed", the two passing 2.0.0 runs used only the advisor. They took 6 to 7 minutes; Opus alone took 1.5.
- No arm solved "hard". 2.0.0 can spend money there and still fail.
- The "ordinary" runs, two "parity" runs and the cut-off "mixed" run of 2.0.0 used code from before the search-detection fixes.

## Version 1.2.0: getting unstuck

Task: rebuild a lost formula from 70 examples, in a Haiku session. One run.

- Haiku ran 10 scripts without progress. AutoRoute noticed, and Haiku handed the problem to an Opus worker with a list of what it had ruled out.
- The Opus worker solved it in 70 seconds. All 71 tests passed. The run cost $0.40: $0.04 for Haiku and $0.36 for Opus.
- In an earlier run on a harder version of the puzzle, without this detection, Haiku tried 15 scripts and had not solved it when we stopped it after 10 minutes.
- We also replayed the detection on 14 recorded Haiku and Sonnet sessions, 13 of them ordinary runs and one cut short. It would not have fired in any of them. One of these sessions was used to tune the rule.

We did not measure Opus alone on this task, so this shows that the hand-over works, not that it is the cheapest way.

## Version 1.1.0

| Task | Opus alone (runs) | Opus + AutoRoute | Sonnet + AutoRoute | Sonnet alone | Haiku + AutoRoute | Haiku alone |
| --- | --- | --- | --- | --- | --- | --- |
| Small | $0.199 (2) | $0.211 (2)* | $0.115 | - | $0.007 | - |
| Mixed | $0.337 (2) | $0.310 (2)* | $0.168 | - | $0.011 | - |
| Large | $0.435 (2) | $0.284 | $0.163 | $0.200 | $0.013 | - |
| Tools | $0.357 (2) | $0.320 | $0.150 | $0.158 | $0.019 | - |
| Hard | $0.458 | - | $0.170 | - | $0.019 | $0.032 |

\* From a development version that also did these directly, without a worker.

All checks passed. On the hard task, Opus took 140 seconds, Sonnet 86 and Haiku 383.

- Only the Opus sessions started a worker, on Large and Tools. The Sonnet and Haiku sessions did everything themselves, so their savings come from the model and not from the plugin. Differences between the runs with and without the plugin are within what repeated runs vary by.
- Cheaper does not mean fewer tokens. Haiku used about as many as Opus or more, at a much lower price each.
- No task made a session call Opus for help. In a separate check, a Haiku session was told that two fixes had already failed, and it did start an Opus worker. We stopped that run before it finished.

## Version 1.0.1

This version used a worker for every kind of task. From an Opus session, two runs each:

| Task | Opus alone | With AutoRoute 1.0.1 |
| --- | --- | --- |
| Small | $0.199 | $0.239 (20% more) |
| Mixed | $0.337 | $0.510 (52% more) |
| Large | $0.435 | $0.336 (23% less) |

It also took longer in every case. Each worker reads the project from the start, and Opus still plans and reads the reports. Handing work from Opus to Sonnet cost more in most runs. That is why 1.1.0 does ordinary work directly, and hands large jobs only to Haiku.
