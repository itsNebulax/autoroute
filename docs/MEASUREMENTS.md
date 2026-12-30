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

## Version 2.3.0 pilot on larger projects

Measured on 30 December 2026, one run per cell, default `delegate`, on the five projects in `bench/projects`. All 20 runs passed their hidden checks. $2.71 in total.

| Project | Haiku | Haiku + 2.3.0 | Opus | Opus + 2.3.0 |
| --- | --- | --- | --- | --- |
| Cross-module bug | $0.009 | $0.009 | $0.149 | $0.151 |
| Feature | $0.017 | $0.022 | $0.279 | $0.305 |
| Large UI change | $0.021 | $0.033 | $0.328 | $0.318 |
| Bulk change (callbacks to promises) | $0.017 | $0.014 | $0.241 | $0.259 |
| Session with follow-ups | $0.009 | $0.012 | $0.264 | $0.247 |
| Total | $0.074 | $0.091 | $1.261 | $1.280 |

- AutoRoute started no worker and added no note in any run, so this pilot shows no saving. Differences come from single runs.
- The bulk change was not recognised as a large job, so it was not handed from Opus to Haiku. The 39% saving above comes from a task whose wording is recognised.
- Haiku alone passed all five, so these projects cannot show whether a stronger model helps.

## Version 2.3.0 against 2.2.0, 2.1.0 and no plugin

Measured on 30 December 2026 with `node bench/run.mjs`, two or three runs per cell. Mean cost of finished runs, all runs passed unless noted. A dash was not run.

| Task, session model, `delegate` | No plugin | 2.1.0 | 2.2.0 | 2.3.0 |
| --- | --- | --- | --- | --- |
| Large (8 modules), Opus, big | $0.207 | - | $0.143 | $0.127 |
| Ordinary, Haiku, big | $0.004 | $0.004 | $0.004 | $0.004 |
| Formula "parity", Haiku, big | $0.030 | $0.078 | $0.016 | $0.022 |
| Formula "mixed", Haiku, big | - | - | 1 of 3 | 1 of 3 |
| Settings menu, Haiku, tier | $0.008 | $0.007 | $0.007 | $0.035 |
| Combat system, Haiku, tier | $0.008 | $0.008 | $0.007 | $0.057 |
| Race condition, Haiku, tier | $0.022, 0 of 2 | - | $0.235, 0 of 2 | $0.297, 2 of 2 |

Opus alone on the race condition: $0.256, 0 of 2.

- Large work: 2.3.0 cost about 39% less than Opus alone and 11% less than 2.2.0.
- **On the menu and combat tasks `delegate tier` cost more and bought nothing.** Haiku alone passed every run. 2.3.0 handed them to Sonnet (the model followed the note in 4 of 6 runs).
- On the race condition only 2.3.0 passed, through an Opus worker, at about 13 times the cost of a Haiku run that failed. Two runs are too few to tell whether the hand-over or luck made the difference.
- All 6 failing race runs (Haiku, Haiku with 2.2.0, Opus) failed only one case of the check: the same connection is released twice in a row while a caller waits. Run again with a single release, they passed the rest. So the row says little about who finds the race conditions.
- 2.3.0 no longer hands interface, gameplay or bug work to a stronger model in `delegate tier`. The 2.3.0 column shows the build before that change; it was not run again.
- These tasks are small, so they do not show whether a stronger model helps with harder UI, gameplay or bug work.

## Version 2.2.0 against 2.1.0 and no plugin

Measured on 29 December 2026 with `node bench/run.mjs` (54 runs, other plugins off, default settings). Cost is the mean of the runs that finished; a run cut off after 10 minutes has no cost.

| Task, session model | No plugin | 2.1.0 | 2.2.0 |
| --- | --- | --- | --- |
| Large (8 modules), Opus | 3 of 3, $0.204 | 3 of 3, $0.145 | 3 of 3, $0.142 |
| Ordinary (rename, typo), Haiku | 5 of 5, $0.004 | 5 of 5, $0.004 | 5 of 5, $0.004 |
| Formula "parity", Haiku | 5 of 5, $0.028 | 5 of 5, $0.062 | 5 of 5, $0.059 |
| Formula "mixed", Haiku | 0 of 3, all cut off | 1 of 3, two cut off; $0.35 is the one finished run | 2 of 3; $0.28 is the mean of all three, one failed |

Opus alone, two runs each: ordinary $0.087, parity $0.171, mixed $0.476 (1 of 2 pass).

- Large work handed from Opus to Haiku cost about 30% less than Opus alone, and took about 20 seconds longer.
- On "parity", which Haiku solves alone, AutoRoute **about doubled the cost**: it asked the Opus advisor in 3 of 5 runs.
- On "mixed", which Haiku alone did not finish, the plugin made some runs pass. Three runs are too few to rank 2.1.0 and 2.2.0.
- We replayed the recorded sessions with higher limits for repeated script runs. Every limit that stopped the early advisor calls on "parity" also missed most of the stuck sessions, so the limit is unchanged.
- All runs used the default `delegate` setting (`big`). The cost of `delegate tier` was not measured.
- Times may be off: a search script left by one run kept using the processor during later runs, and scripts in the shared temporary folder could be seen by later runs.
- Routing was not measured by these runs. On 200 labelled messages that the 2.2.0 changes never saw, 2.2.0 sorted 125 as expected and 2.1.0 124.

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
