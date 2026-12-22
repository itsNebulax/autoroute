---
name: route
description: How AutoRoute splits work and delegates it to Haiku, Sonnet or Opus workers. Use before starting any autoroute worker, when an AutoRoute estimate appears with a request, or when the user asks for work to be routed to a suitable model.
argument-hint: "[task]"
---

# Routing work with AutoRoute

The AutoRoute estimate that comes with a request is based on keywords and size. It is a starting point. If reading the request or the code shows something different, choose the tier yourself. A model the user asked for always wins.

## 1. Choose the tier

| Worker | Use it for |
| --- | --- |
| `autoroute:haiku-worker` | File operations, renames, formatting, basic docs, small obvious fixes |
| `autoroute:sonnet-worker` | Features, UI, refactoring, tests, moderate debugging |
| `autoroute:sonnet-reviewer` | Code review, or checking a risky change. It does not edit |
| `autoroute:opus-worker` | Architecture, advanced algorithms, difficult debugging, physics and animation systems, multi-system work |

Use the worker the estimate names when it fits, because the user can map tiers to other models. Pass the Agent tool's `model` parameter only when the estimate or the user names one.

## 2. Decide whether to delegate at all

The user turned AutoRoute on to have work done by the matching model, so delegating is the default, especially when this session runs on a stronger model than the task needs. Do the work here only when:

- it is a question, or needs a single tool call
- this session already runs on the chosen model and the request is one task

Do not explore the codebase first to prepare a delegation. Look up only what you need to split the work and name the files. The worker reads the rest.

## 3. Split large requests

Split only where the parts are independent: different files, and no part needs another's result. Give each part its own tier. Keep closely linked work in one worker. Run independent parts in parallel and dependent parts in order. Most requests need one to three workers.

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
