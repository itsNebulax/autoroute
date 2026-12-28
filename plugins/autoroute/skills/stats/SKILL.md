---
name: stats
description: Show task counts, run times, escalations, results and estimated token savings
argument-hint: "[session|all|reset]"
disable-model-invocation: true
---

This command is answered by the AutoRoute hook before it reaches Claude. If you are reading this, the hook did not run.

Tell the user that the AutoRoute hooks are not active, so the command had no effect. The usual causes are that Node.js 20 or later is not on PATH, that hooks are turned off with `disableAllHooks`, or that the plugin was installed in this session and needs `/reload-plugins`. Do not guess at AutoRoute settings or statistics.
