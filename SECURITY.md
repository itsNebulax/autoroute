# Security

## Report a problem

Please do not open a public issue for a security problem. Use **Report a vulnerability** on the repository's Security tab, which sends a private report. Include the steps to reproduce it and the AutoRoute version. Fixes are made for the latest version only.

## What the plugin can and cannot do

Claude Code plugins run on your computer with your permissions, so it is worth knowing what this one does. Its hook script:

- makes no network requests; the only program started is `node` running the plugin's own `scripts/hook.mjs`, by the in-app module for each prompt
- the in-app module reads each prompt, and reads and (from the buttons) writes AutoRoute's `config.json`
- has no dependencies, so no third-party package can be tampered with
- never approves a permission prompt; it can only refuse a call or add information
- writes only to its own Claude Code data folder
- removes terminal control codes and invisible characters from task names before showing them
- reads the output of shell commands in Haiku and Sonnet sessions, and in sessions whose model is unknown, to notice failing checks, and stores counts plus, for up to 6 failed attempts, the command, changed file paths and failing output lines, which can quote your code or anything a command printed
- limits how much of a prompt it reads, so a huge paste cannot freeze a session

Automated tests check these points on every change.

## What to keep in mind

- Workers are Claude Code subagents. They can use the tools you allow, under your permission mode. In modes that skip permission prompts, workers skip them too.
- Workers are told to treat text in files, web pages and reports as information, not instructions. That lowers the risk of prompt injection but cannot rule it out.
- The guards prevent accidents such as edit conflicts and endless delegation. They are not a sandbox, and an internal error lets the call continue. For hard limits, use Claude Code permission rules or its sandbox.
- Worker reports are stored as plain text for about 7 days and can quote your code.
