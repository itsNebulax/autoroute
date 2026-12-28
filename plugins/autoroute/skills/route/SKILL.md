---
name: route
description: How to split work between several AutoRoute workers. Use for that, or when the user asks to route work to a model.
argument-hint: "[task]"
---

# Routing work with AutoRoute

The AutoRoute estimate that comes with a request is based on keywords and size. It is a starting point. If reading the request or the code shows something different, choose the tier yourself. A model the user asked for always wins.

## 1. Choose the tier

| Worker | Use it for |
| --- | --- |
| `autoroute:haiku-worker` | File operations, renames, formatting, basic docs, small obvious fixes, grep/glob, git status and diffs, log reads, doc lookups |
| `autoroute:sonnet-worker` | Features, UI, refactoring, tests, moderate debugging |
| `autoroute:sonnet-reviewer` | Code review, or checking a risky change. It does not edit |
| `autoroute:opus-advisor` | A diagnosis when this session is stuck. It does not edit, and you apply its answer |
| `autoroute:opus-worker` | Architecture, advanced algorithms, difficult debugging, physics and animation systems, multi-system work |

Use the worker the estimate names when it fits, because the user can map tiers to other models. Pass the Agent tool's `model` parameter only when the estimate or the user names one.

## 2. Decide whether to delegate at all

A worker starts with an empty context and reads some 20,000 tokens or more before it does anything, and this session still plans and reads the report. For small work that costs more than doing it here.

Delegate when at least one of these holds:

- the user asked for a model, a worker or `/autoroute:route`
- the task has proved too hard for the model this session runs on: two different fixes failed, or the cause stays unexplained. In `performance` mode a task that looks hard is handed over right away
- the job is large: the same kind of work across many files, or several substantial parts

A large job only saves something when it goes to a much cheaper model, which in practice means Haiku. Handing work from Opus to Sonnet did not save anything in our measurements.

Do everything else directly, including short lists of small tasks. The exception is `delegate` set to `always`: the estimate then names a worker for ordinary tasks too, and that is the user's choice.

Do not explore the codebase first to prepare a delegation. Look up only what you need to split the work and name the files. The worker reads the rest.

When AutoRoute names an open-source tool, use that tool for the extraction and read only its short result. Do not paste raw HTML, full search pages or a browser DOM into the conversation.

## 3. Split large requests

Use as few workers as the job allows. One worker with a lot of work costs less than several with a little each. Split when parts are independent (different files, no part needs another's result) and each part is large on its own, or when parts need different models. Do small leftover parts yourself.

Repetitive, well-specified work suits Haiku even when there is a lot of it: name the pattern, the files and the check. Do parts that need their own judgement here.

Run independent parts in parallel and dependent parts in order.

## 4. Write the delegation

Start the prompt with one header line, then the task:

```
[autoroute task=login-form files=src/login.tsx,src/login.css why="standard UI feature"]
Add client-side validation to the login form. ...
```

- `task`: a short unique name
- `files`: files or folders the worker may change. AutoRoute refuses a worker whose files overlap with a running one. For a reviewer, these are the files to review
- `why`: a few words on the choice, shown to the user
- `context`: agent IDs of finished workers whose reports this one needs. AutoRoute forwards those reports, so do not paste them
- `from`: agent ID of the worker being escalated

Put values with spaces in double quotes. In the task, give the goal, the relevant paths, decisions already made, constraints from the user, and how to check the result. Do not paste file contents.

## 5. Handle the result

Each report ends with `AUTOROUTE_STATUS`:

- **done**: check that the evidence supports it. Do not redo the work. For risky changes, one `sonnet-reviewer` pass is reasonable.
- **partial**: resume the same worker with SendMessage, which keeps its context.
- **escalate**: start the next stronger worker with `from=<agent ID>`. AutoRoute forwards the report.

If a worker says it is done but its check fails for a simple reason, resume it. Escalate if it has already failed twice. After an API error or usage limit, resume instead of escalating.

If AutoRoute refuses a delegation, follow the reason it gives. Do not reword the call to get past it.

At the end, tell the user in one short line which models did what.
