---
name: route
description: Splitting work between AutoRoute workers.
argument-hint: "[task]"
---

# Routing work with AutoRoute

The AutoRoute estimate that comes with a request comes from a small model that runs on this computer and judges the kind of work, its size and its risk. It is a starting point. If reading the request or the code shows something different, choose the tier yourself. A model the user asked for always wins.

## 1. Choose the tier

| Worker | Use it for |
| --- | --- |
| `autoroute:haiku-worker` | File operations, renames, formatting, basic docs, small obvious fixes, grep/glob, git status and diffs, log reads, doc lookups |
| `autoroute:sonnet-worker` | Features, UI, refactoring, tests, moderate debugging |
| `autoroute:sonnet-reviewer` | Code review the user asked for. It does not edit |
| `autoroute:opus-advisor` | A diagnosis when this session is stuck. It does not edit, and you apply its answer |
| `autoroute:opus-worker` | Architecture, advanced algorithms, difficult debugging, physics and animation systems, multi-system work |

Use the worker the estimate names when it fits, because the user can map tiers to other models. Pass the Agent tool's `model` parameter only when the estimate or the user names one.

## 2. Decide whether to delegate at all

A worker reads some 20,000 tokens or more before it does anything, and this session still plans and reads the report. Do small work here, including short lists of small tasks. Delegate only when:

- the user asked for a model, a worker or `/autoroute:route`
- the job is large (the same kind of work across many files, or several substantial parts) and goes to a much cheaper model, in practice Haiku. Handing work from Opus to Sonnet saved nothing in our measurements
- this session is stuck: two different fixes failed, or the cause stays unexplained. Ask `opus-advisor` first, and start `opus-worker` only if its diagnosis is not enough. In `performance` mode a task that looks hard goes to the worker right away. A session that already runs on Opus or Fable needs neither
- `delegate` is set to `always`: the estimate then names a worker for ordinary tasks too, and that is the user's choice

Do not explore the codebase first. Look up only what you need to split the work and name the files.

When AutoRoute names an open-source tool, use it for the extraction and read only its short result, not raw HTML, search pages or a browser DOM.

## 3. Split large requests

Use as few workers as the job allows. Every extra worker pays the start-up cost again. When AutoRoute says that its limit of Opus starts is used up, ask the user before starting one. Split when parts are independent (different files, no part needs another's result) and each part is large on its own, or when parts need different models. Do small leftover parts yourself.

For repetitive work, name the pattern, the files and the check. Do parts that need difficult judgement here. Reviews and audits stay here too, also when they cover many files.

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

- **done**: check that the evidence supports it. Do not redo the work. Start a `sonnet-reviewer` only when the user asks for a review.
- **partial**: resume the same worker with SendMessage, which keeps its context.
- **escalate**: finish it here when this session's model is at least as strong as the next worker. Otherwise start that worker with `from=<agent ID>`; AutoRoute forwards the report.

If a worker says it is done but its check fails for a simple reason, resume it. Escalate if it has already failed twice. After an API error or usage limit, resume instead of escalating.

If AutoRoute refuses a delegation, follow the reason it gives. Do not reword the call to get past it.