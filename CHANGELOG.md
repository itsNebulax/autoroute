# Changelog

## 2.3.0

[Measured](docs/MEASUREMENTS.md#version-230-against-220-210-and-no-plugin) with two or three runs per task.

- Messages are sorted by a small model that comes with the plugin, instead of word lists. It runs on your computer and calls no AI model.
- `delegate tier` no longer sends interface, gameplay or bug work to a stronger model. In our runs that cost 5 to 8 times more on small tasks Haiku solved alone. It can help: on one race condition only the hand-over passed (2 of 2 runs), though the failing runs missed only one case, releasing twice in a row while a caller waits, and passed the rest. Ask for it with `route:opus`. 3D work, your `heavy` rules and large jobs are still handed over.
- A large job from Opus cost $0.127, against $0.143 with 2.2.0: `haiku-worker` runs at low effort and gets a shorter note.
- Large jobs that touch customer data, keys, logins or similar are not handed to Haiku. A script, a question or a complaint about all files is no large job.
- In the default mode a task that only looks hard gets no note any more, so it does not wait for Node. Stuck detection and "still broken" are unchanged. A task without checks that stays unexplained is no longer pointed to the advisor by itself.
- `auto` mode no longer switches to `performance` after two escalations: that kept sending later messages to Opus. Set `performance` yourself if you want it.
- `maxOpusPerSession` (default 4) limits the Opus starts AutoRoute suggests in one session. Before, only each prompt had a limit. Workers that fail or are stopped count, starts you ask for do not. A worker that keeps stopping without finishing is suggested for a resume at most `maxEscalations` times.
- `shadow` records hand-overs, stuck hints and resumes without sending them, and turns open-source tool hints off. `stats` and `status` show the counts.
- Buttons to rate a hand-over. Repeated "not needed" ratings make AutoRoute a little surer first; `/autoroute:config reset feedback` clears them.
- Each routing decision is recorded with its reason, without prompt text.
- `delegate tier`: 3D work is handed over only when 3D itself is likely. Some real 3D requests now stay, such as "create idle anims for the wolf boss".
- After a diagnosis that did not help, the Opus worker also gets the advisor's report. Before, it got only the failed attempts and their files.
- The changes from "a task that only looks hard" on were checked with tests and recorded sessions, not with paid runs.
- Some short 3D requests, such as "rig the dragon", and a 3D request buried in a long paste are not recognised.

## 2.2.0

Mostly bug fixes. [Measured](docs/MEASUREMENTS.md#version-220-against-210-and-no-plugin): costs about the same as 2.1.0, and routing on 200 unseen messages is no more accurate (125 against 124).

- `delegate tier`: making an explosion, a cutscene or a walk cycle goes to Opus; a sound, a color or a small edit near one stays. A mail, a list, a commit or a folder about 3D work stays too.
- "Do not touch X" is no longer read as work on X, and what follows it in the same sentence still counts.
- 3D work is judged sentence by sentence, so an unrelated sentence no longer changes the result.
- More ways to ask for the same work in many files are recognised, such as "types for the 12 modules" and "add a license header to every source file".
- A pin no longer starts a worker for a light task when the session's model is unknown.
- Stuck detection also works when the session's model is unknown, counts script runs stopped by the shell timeout, and counts commands that end at the same moment. A logged "1 failed" no longer outweighs a green summary or exit code.
- A `cd` into a subfolder no longer hides edits elsewhere in the project.
- A worker on the model set as `models.heavy` gets the log of failed attempts. An advisor that you refuse does not count as a diagnosis.
- Reports passed between workers keep their end when they are shortened.
- A settings file that starts with a byte order mark is read.
- After `/model`, the next message is sorted for the new model.

## 2.1.0

Measured with two runs per task only: see [Measurements](docs/MEASUREMENTS.md#version-210). That run missed long searches that print something new each time; fixed afterwards and checked by replaying the sessions, not by new runs.

- A check that ends without an error counts as passed, also for Vite, Next, Cargo and Bun. A passing build does not clear failing tests, and a check running in the background counts as neither.
- Failures of Maven, Bun, Vite, Next and `dotnet build` are noticed behind a pipe such as `| tail`.
- `delegate tier`: a follow-up names the finished worker, so Claude can continue it instead of starting a new one. Small visual edits such as "change the shader color to red" stay. Fable no longer hands hard tasks down to Opus.
- Wrong values in a hand-edited `config.json` no longer stop the routing.
- A failed command's output is read, so the same-error breaker fires and the advisor sees the failing lines. A check you interrupt no longer counts.
- `delegate tier`: large interface jobs go from Haiku to Sonnet, other large jobs only from Opus or Fable to Haiku. Interface work stays in an Opus or Fable session, because handing work from Opus to Sonnet cost more in most of our runs.
- Audits, reviews and redesigns are not handed to Haiku. A list of small chores or one import swap over several files is not a large job.
- Small edits stay, also when they mention animation, a race condition or architecture: editing a text, button, link or title, and renaming anything, is judged without the subject of the page.
- `/autoroute:route` sends 3D and animation to Opus in `delegate tier`.
- Stuck detection ignores package and formatting commands, starts over when fewer checks fail, more pass or a new error appears, and counts script runs that change nothing in the project: with the same output, or with any output when you asked to fix or pass something. A passing check makes room for a new hint.
- Green runs no longer count as failures: the runner's summary line decides, and a command that succeeded is not judged by loose words such as "2 errors".
- The same-error breaker waits for 3 rounds instead of 2 and ignores taken ports and network errors. If you saved settings before, run `/autoroute:config set circuitAfter 3`.
- A check that already failed before any edit does not count as being stuck, unless you asked to fix something.
- "Continue" or "try again" keeps what was tried and whether it was diagnosed. Only a passing check or a new task clears it.
- More ways of saying "still broken" are recognised, some German, Spanish and French ones too, and short messages count. A feature that mentions a failure, or "still broken" in quotes, does not.
- Words such as password or payment no longer start an Opus worker by themselves, in any mode.
- A pinned model cheaper than your session gets a worker only for large jobs, and light jobs stay with any pin. AutoRoute then shows the `/model` command once.
- Large jobs that migrate, delete, deploy or touch security, payments or production data are not handed to a cheaper model.
- A large job needs its own work in each place: "add tests for all 40 controllers" counts, also in German and French, "write a script that lists all files" and one replacement in all files do not. "Don't touch production" no longer blocks the hand-over.
- Work on the functions of one file is not a large job. Ten or more files of a kind, "go through each file and add ..." and moving all tests to another tool are.
- Audits and reviews get no `/model haiku` tip.
- Running all tests or searching all files is no longer a large job. Documents about hard subjects, parsers for common formats, file names and pasted logs no longer count as hard work.
- The bar names the model that does the work, also when that is your session.
- `stats` no longer shows savings: they came from a fixed table, not from measurements.
- File edits no longer wait for Node (about 0.17 s each on our Windows machine) unless a worker is running. The check for two workers on one file now needs a Claude Code that runs plugin modules.
- Very long messages are sorted by their first and last 1,500 characters.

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
