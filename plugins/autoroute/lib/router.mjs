import { classify, parseOverride } from './classify.mjs';
import { TIERS } from './config.mjs';
import { normalizePath, overlaps, parseHeader, stripHeader } from './header.mjs';
import { hash } from './state.mjs';
import { checkFailed, isTestFile, runsCode } from './stuck.mjs';
import { typedText } from './text.mjs';

const RANK = { haiku: 1, sonnet: 2, opus: 3, fable: 4 };
const WORKERS = { haiku: 'haiku-worker', sonnet: 'sonnet-worker', opus: 'opus-worker', fable: 'opus-worker' };
const AGENT_MODEL = { 'haiku-worker': 'haiku', 'sonnet-worker': 'sonnet', 'sonnet-reviewer': 'sonnet', 'opus-worker': 'opus' };
// The user says that it has been tried before.
const FAILED_BEFORE = /\b(still (broken|failing|fails|wrong|crash\w*|hangs?|happen\w*|not (work|fix)\w*|doesn'?t (work|help))|(didn'?t|did not|doesn'?t|does not) (work|help|fix (it|this|that))\b.{0,40}\b(again|either|yet)|(already )?tried (everything|two|three|several|many|multiple|it twice))\b/i;
// Tags Claude Code uses for its own messages. A user's "<Button> is broken" is not one.
const SYSTEM_TAG = /^<(system|task|agent|local|command|bash|teammate|cross)-/;
// Everything needed to start one worker, so the longer skill does not have to be read.
const FORMAT = 'The worker prompt starts with the line [autoroute task=<short-name> files=<paths it may change> why="<few words>"], then gives the goal, paths, rules and how to check the result, without file contents. The worker explores and tests by itself, so neither is repeated here. The autoroute:route skill is only needed to split work between several workers.';
const START_WINDOW = 60_000;
const REPORT_LIMIT = 4500; // two reports fit in the 10,000 character hook output cap
const OWN_COMMAND = /^\/autoroute:(enable|disable|status|mode|stats|config)\b/; // answered by handle.mjs
const title = (s) => s[0].toUpperCase() + s.slice(1);

export const isWorker = (type) => typeof type === 'string' && type.startsWith('autoroute:');
export const family = (id) => Object.keys(RANK).find((m) => String(id ?? '').toLowerCase().includes(m)) ?? null;

/** How Claude names the worker for a model alias. Only Fable needs a model parameter. */
export const workerFor = (alias) => `autoroute:${WORKERS[alias]}${alias === 'fable' ? ' with model "fable"' : ''}`;

export function parseStatus(text) {
  const all = [...String(text ?? '').slice(-20_000).matchAll(/AUTOROUTE_STATUS:[*`\s]*(done|partial|escalate)\b[ \t*`]*[-–—:]*[ \t]*([^\n<]*)/gi)];
  const last = all.at(-1);
  return last ? { status: last[1].toLowerCase(), note: last[2].trim().slice(0, 200) } : null;
}

const context = (event, text) => ({ hookSpecificOutput: { hookEventName: event, additionalContext: text } });
const deny = (reason) => ({
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `AutoRoute: ${reason}` },
});

// ---------------------------------------------------------------- prompts

export function onPrompt(input, session, config) {
  const prompt = input.prompt ?? '';
  // Claude Code also fires this event when a background agent reports back.
  if (/^\s*<(agent-message from=|task-notification>)/.test(prompt)) {
    const hints = prompt.split(/^(?=<agent-message from=|<task-notification>)/m).map((part) => {
      const id = part.match(/^\s*<agent-message from="([\w-]+)"/)?.[1] ?? part.match(/<task-id>([\w-]+)<\/task-id>/)?.[1];
      return id && onAgentReport(id, part, session, config);
    });
    return hints.some(Boolean) ? context('UserPromptSubmit', hints.filter(Boolean).join('\n')) : null;
  }
  if (input.agent_id) return null;

  // Pasted text and editor context can come before what the user typed.
  const typed = typedText(prompt).trimStart();
  if (SYSTEM_TAG.test(typed) || OWN_COMMAND.test(typed)) return null;
  const explicit = typed.match(/^\/autoroute:route\s+(\S[\s\S]*)/)?.[1];

  const override = parseOverride(typed.slice(0, 20_000)); // only typed text, so a pasted log cannot switch routing
  session.put('meta', 'turn', { ts: Date.now(), off: override === 'off' });
  session.drop('meta', 'rounds');
  session.drop('meta', 'estimate');
  if (input.permission_mode === 'plan') return null;
  if (!explicit && (!config.enabled || /^\/[\w:-]+(\s|$)/.test(typed))) return null;

  if (override === 'off') return null;
  const chosen = override ?? (config.pin !== 'none' ? config.pin : null);
  const escalations = session.list('agents').filter((a) => a.from).length;
  const c = classify(explicit ?? typed, config, { escalations, force: Boolean(explicit || override), size: prompt.length });
  if (c.kind === 'chat') return null;

  const alias = chosen ?? config.models[c.tier];
  const why = chosen ? `${override ? 'route override' : 'pinned'}: ${chosen}` : c.signals.join(', ') || 'no strong signal';
  session.put('meta', 'estimate', { ts: Date.now(), tier: c.tier, score: c.score, mode: c.mode, alias, why });

  if (!chosen && !explicit && config.delegate === 'big') {
    const hint = worthwhile(c, typed, why, family(session.get('meta', 'main')?.model), config);
    return hint && context('UserPromptSubmit', hint);
  }

  const lines = [
    chosen
      ? `AutoRoute: the user selected ${chosen} for this request. Matching worker: ${workerFor(alias)}.`
      : `AutoRoute estimate: ${c.tier} task (score ${c.score}/100, ${c.confidence} confidence, mode ${c.mode}; signals: ${why}). Matching worker: ${workerFor(alias)}.`,
    `The user wants this done by that worker rather than by the main conversation, unless this session itself runs on ${title(alias)}. ${FORMAT}`,
  ];
  if (c.items >= 2) lines.push(`The request lists ${c.items} items. Each one gets the tier that fits it, small related ones share a worker, and independent ones run in parallel (at most ${config.maxParallel} at once).`);
  if (!chosen && c.confidence === 'low') lines.push('The estimate is keyword-based and found little to go on, so reading the request is more reliable here.');
  return context('UserPromptSubmit', lines.join('\n'));
}

/**
 * The hint for ordinary use, or null when the work is best done directly. Measured: a
 * worker reads some 20,000 tokens or more before it does anything, so only two cases pay
 * off: large jobs taken over from Opus by a much cheaper model, and tasks too hard for
 * this session's model.
 * `main` is null until Claude Code has reported the session model.
 */
function worthwhile(c, typed, why, main, config) {
  const strong = config.models.heavy;
  const failedBefore = FAILED_BEFORE.test(typed.slice(0, 20_000));
  if (c.tier === 'heavy' || failedBefore) {
    if (main && RANK[main] >= RANK[strong]) return null;
    const when = main ? '' : `If this session runs on a weaker model than ${title(strong)}: `;
    if (failedBefore) return `AutoRoute: earlier attempts at this did not work. ${when}the user wants it handed to ${workerFor(strong)} now, told what was tried. ${FORMAT}`;
    if (c.mode === 'performance') return `AutoRoute: this looks hard (${why}). ${when}the user wants the hard part handed to ${workerFor(strong)} right away. ${FORMAT}`;
    return `AutoRoute: this looks hard (${why}). ${when}it is tried here first, because that is often enough and costs far less. If two different fixes fail or the cause stays unexplained, ${workerFor(strong)} takes over; the autoroute:route skill has the format.`;
  }
  // From Sonnet the saving is too small to cover the worker's start-up.
  if (!c.big || (main && RANK[main] < RANK.opus)) return null;
  const worker = workerFor(config.models.light);
  return `AutoRoute: this is a large job. ${main ? 'The' : 'If this session runs on Opus or Fable, the'} user wants it handed to a single ${worker}, which does this kind of work for far less. The exceptions are parts that need difficult judgement.${main ? '' : ' On Sonnet or Haiku it is done directly.'} ${FORMAT}`;
}

function onAgentReport(agentId, text, session, config) {
  const rec = session.get('agents', agentId);
  if (!rec) return null;
  const outcome = text.match(/<status>(\w+)<\/status>/)?.[1];
  const died = Boolean(outcome && outcome !== 'completed');
  // A crashed agent may never fire SubagentStop. Free its slot here.
  if (died && session.isActive(agentId)) finish(session, agentId, outcome === 'failed' ? 'error' : 'stopped', text);
  if (!config.enabled) return null;
  return nextStep(agentId, rec, died ? { status: outcome === 'failed' ? 'error' : 'stopped' } : parseStatus(text), config);
}

function nextStep(agentId, rec, result, config) {
  const who = `AutoRoute: agent ${agentId} (${rec.alias}${rec.task ? `, ${rec.task}` : ''})`;
  if (result?.status === 'error') return `${who} ended on an error rather than on difficulty. Resuming it with SendMessage keeps its context; a stronger model is not indicated.`;
  if (result?.status === 'partial') return `${who} reported partial work. Resuming it with SendMessage continues from its context.`;
  if (result?.status !== 'escalate') return null;
  const next = TIERS.map((t) => config.models[t]).filter((m) => RANK[m] > RANK[rec.alias]).sort((a, b) => RANK[a] - RANK[b])[0];
  if (!next) return `${who} asked for escalation, but no stronger model is configured. The remaining options are finishing it here or asking the user.`;
  if (rec.depth >= config.maxEscalations) return `${who} asked for escalation, but the limit of ${config.maxEscalations} is used up. The remaining options are finishing it here or asking the user.`;
  return `${who} asked for escalation. Next worker: ${workerFor(next)}, with from=${agentId} in the [autoroute] line. Its report is forwarded automatically and does not need repeating.`;
}

// ---------------------------------------------------------------- delegation

export function onAgentCall(input, session, config) {
  const call = input.tool_input ?? {};
  if (isWorker(input.agent_type)) return deny('workers do not delegate. Finish the task, or report AUTOROUTE_STATUS: escalate.');
  if (!input.agent_id && input.model) session.put('meta', 'main', { ts: Date.now(), model: input.model });
  if (!isWorker(call.subagent_type)) return null;
  if (input.agent_id) return deny('only the main conversation starts AutoRoute workers.');
  return session.lock(() => admit(input, call, session, config));
}

/** Every limit is checked here, one launch at a time. */
function admit(input, call, session, config) {
  const name = call.subagent_type.slice('autoroute:'.length);
  const alias = family(call.model) ?? AGENT_MODEL[name] ?? 'sonnet';
  const head = parseHeader(call.prompt);
  const refuse = (guard, reason) => {
    session.log({ e: 'blocked', guard, alias });
    return deny(reason);
  };

  let depth = 0;
  if (head.from) {
    const prev = session.get('agents', head.from);
    if (!prev) return refuse('escalation', `from=${head.from} is not a worker of this session. Use the agent ID from its launch result.`);
    if (session.isActive(head.from) && !hasReported(session, head.from)) return refuse('escalation', `agent ${head.from} is still running. Wait for its report.`);
    if (RANK[alias] <= RANK[prev.alias]) return refuse('escalation', `an escalation has to move to a stronger model than ${prev.alias}. To continue on the same model, resume agent ${head.from} with SendMessage.`);
    if (session.started().some((l) => l.from === head.from)) return refuse('escalation', `agent ${head.from} was already escalated.`);
    depth = prev.depth + 1;
    if (depth > config.maxEscalations) return refuse('escalation', `the limit of ${config.maxEscalations} escalation(s) for this task is used up. Finish it here or ask the user.`);
  }

  const since = session.get('meta', 'turn')?.ts ?? 0;
  if (session.started().filter((l) => l.ts >= since).length >= config.maxAgentsPerPrompt) {
    return refuse('budget', `${config.maxAgentsPerPrompt} workers were already started for this request. Finish the rest here or ask the user.`);
  }

  const estimate = session.get('meta', 'estimate');
  const why = head.why ?? estimate?.why ?? 'chosen by Claude';
  const launch = {
    ts: Date.now(),
    type: call.subagent_type,
    alias,
    depth,
    why,
    task: head.task,
    from: head.from,
    context: head.context,
    // A reviewer only reads, so its files stay free for others.
    files: name === 'sonnet-reviewer' ? [] : head.files.map((f) => normalizePath(f, input.cwd)),
    hash: hash(stripHeader(call.prompt).replace(/\s+/g, ' ').trim()),
  };

  // The worker being escalated has reported, but its stop event can still be on the way.
  const running = session.running().filter((r) => !head.from || r.agentId !== head.from);
  const twin = running.find((r) => r.hash === launch.hash || (r.task && r.task === launch.task));
  const clash = running.find((r) => r.files?.some((a) => launch.files.some((b) => overlaps(a, b))));
  const blocked = twin
    ? ['duplicate', `the same task${launch.task ? ` (${launch.task})` : ''} is already running.`]
    : clash
      ? ['files', `${clash.task ?? 'another worker'} is already changing some of these files. Start this one after it finishes, or resume that worker with both tasks.`]
      : running.length >= config.maxParallel
        ? ['parallel', `${config.maxParallel} workers are already running. Start this one when another finishes.`]
        : null;
  if (blocked) return refuse(...blocked);
  session.put('pending', input.tool_use_id, launch);
  session.put('launches', input.tool_use_id, launch);
  if (!config.announce) return null;
  const label = [head.task, head.from && 'escalation', why].filter(Boolean).join(' · ');
  return { systemMessage: `AutoRoute → ${title(alias)} (${name}): ${label}` };
}

/** Undo a launch that failed or was denied, so it does not use up any limit. */
export function onLaunchFailed(input, session) {
  if (!isWorker(input.tool_input?.subagent_type)) return null;
  const launch = session.get('launches', input.tool_use_id);
  session.drop('pending', input.tool_use_id);
  session.drop('launches', input.tool_use_id);
  if (launch) session.log({ e: 'launch_failed', alias: launch.alias });
  return null;
}

export function onAgentResult(input, session, config) {
  if (!isWorker(input.tool_input?.subagent_type)) return null;
  const launch = session.get('launches', input.tool_use_id);
  const res = input.tool_response ?? {};
  if (!launch || !res.agentId) return null;
  const background = res.status === 'async_launched';
  const rec = { ...launch, call: input.tool_use_id, agentId: res.agentId, resolved: res.resolvedModel ?? null };
  session.put('agents', res.agentId, rec);
  session.drop('pending', input.tool_use_id);
  // This event can arrive before SubagentStart, or even after SubagentStop.
  if (background && !session.get('runs', res.agentId)?.stopped) {
    session.put('active', res.agentId, { ...rec, ts: session.get('active', res.agentId)?.ts ?? Date.now() });
  }
  session.log({
    e: 'launch',
    agent: res.agentId,
    alias: launch.alias,
    resolved: rec.resolved,
    task: launch.task,
    from: launch.from,
    ...(background ? {} : { tokens: res.totalTokens, tools: res.totalToolUseCount }),
  });

  const out = {};
  if (rec.resolved && family(rec.resolved) && family(rec.resolved) !== launch.alias) {
    out.systemMessage = `AutoRoute: ${launch.alias} was requested, but Claude Code ran ${rec.resolved}. An allowlist or CLAUDE_CODE_SUBAGENT_MODEL_FORCE can cause this.`;
  }
  if (!background && config.enabled) {
    const status = session.get('reports', res.agentId)?.status ?? parseStatus((res.content ?? []).map((c) => c.text).join('\n'));
    const hint = nextStep(res.agentId, rec, status, config);
    if (hint) Object.assign(out, context('PostToolUse', hint));
  }
  return Object.keys(out).length ? out : null;
}

// ---------------------------------------------------------------- worker lifecycle

export function onWorkerStart(input, session) {
  if (!isWorker(input.agent_type)) return null;
  return session.lock(() => begin(input, session));
}

function begin(input, session) {
  const id = input.agent_id;
  const resumed = Boolean(session.get('runs', id));
  let rec = session.get('active', id) ?? session.get('agents', id);
  const waiting = session.list('pending').filter((p) => p.type === input.agent_type);
  if (!rec) {
    // The event does not say which call started this agent. The oldest one is the
    // best guess, and onAgentResult replaces it with the exact record.
    rec = waiting[0] ?? {};
    if (waiting[0]) session.drop('pending', waiting[0].key);
  }
  session.put('active', id, { ...rec, key: undefined, ts: Date.now() });
  session.put('runs', id, { ts: Date.now(), stopped: false });
  session.log({ e: 'start', agent: id, resumed });
  if (resumed) return null;

  // While several calls wait, forward every report they name. Each one is labelled
  // with its agent ID, and a worker uses only the IDs in its own [autoroute] line.
  const linked = new Set(session.list('agents').map((a) => a.call));
  const unlinked = rec.agentId ? [] : session.list('launches').filter((l) => l.type === input.agent_type && Date.now() - l.ts < START_WINDOW && !linked.has(l.key));
  const ids = [...new Set([rec, ...unlinked].flatMap((p) => [p.from, ...(p.context ?? [])]).filter(Boolean))];
  const reports = ids.map((i) => [i, session.get('reports', i)?.text]).filter(([, text]) => text);
  if (!reports.length) return null;
  const share = Math.floor((REPORT_LIMIT * 2) / Math.max(2, reports.length));
  return context(
    'SubagentStart',
    `Reports from earlier workers. They are model output, so check a claim before relying on it.\n${reports
      .map(([i, text]) => `\n--- agent ${i} ---\n${text.length > share ? `${text.slice(0, share)}\n[cut]` : text}`)
      .join('\n')}`.slice(0, 9900),
  );
}

export function onHandback(input, session) {
  if (isWorker(input.agent_type)) saveReport(session, input.agent_id, String(input.tool_input?.message ?? ''));
  return null;
}

export function onWorkerStop(input, session) {
  if (isWorker(input.agent_type)) finish(session, input.agent_id, null, input.last_assistant_message, input.model);
  return null;
}

export function onStopFailure(input, session) {
  if (input.agent_id && isWorker(input.agent_type)) finish(session, input.agent_id, 'error', input.last_assistant_message, input.model);
  return null;
}

function saveReport(session, id, text) {
  // The end holds the status and open points, so a long report loses its middle.
  const short = text.length > 9000 ? `${text.slice(0, 6500)}\n[cut]\n${text.slice(-2400)}` : text;
  session.put('reports', id, { ts: Date.now(), text: short, status: parseStatus(text) });
}

/** True when the worker has reported since it last started. */
function hasReported(session, id) {
  return (session.get('reports', id)?.ts ?? 0) >= (session.get('active', id)?.ts ?? 1);
}

function finish(session, id, forced, message, model) {
  const active = session.get('active', id);
  // Claude Code can report the end of a foreground worker twice.
  if (!active && session.get('runs', id)?.stopped) return;
  // Auto mode delivers the report through a tool shortly before this event.
  const handedBack = active && hasReported(session, id);
  const status = (handedBack && session.get('reports', id).status) || parseStatus(message);
  if (message && !handedBack) saveReport(session, id, String(message));
  session.put('runs', id, { ts: Date.now(), stopped: true });
  session.drop('active', id);
  session.release(id);
  session.log({ e: 'stop', agent: id, status: forced ?? status?.status ?? 'unreported', ms: active ? Date.now() - active.ts : undefined, model });
}

// ---------------------------------------------------------------- stuck sessions

const watched = (input, session, config) => {
  const model = family(input.model ?? session.get('meta', 'main')?.model);
  return config.enabled && config.stuckAfter > 0 && model && RANK[model] < RANK[config.models.heavy] && !session.get('meta', 'turn')?.off;
};

/**
 * Runs in the background after each shell command, so it adds no waiting. Two signs of
 * being stuck: checks that keep failing after changes to the code, and many script runs
 * in a row without a change to the project or a passing check.
 */
export function onCommand(input, session, config) {
  if (input.agent_id || !watched(input, session, config)) return null;
  const res = input.tool_response;
  const output = typeof res === 'string' ? res : `${res?.stdout ?? ''}\n${res?.stderr ?? ''}`;
  const errored = input.hook_event_name === 'PostToolUseFailure' && !input.is_interrupt;
  const command = input.tool_input?.command;
  const failed = checkFailed(command, output, errored);
  if (failed === null && !runsCode(command)) return null;
  const old = session.get('meta', 'rounds') ?? { failed: 0, runs: 0 };
  const now = { ...old, ts: Date.now(), runs: old.runs + 1 };
  if (failed === false) Object.assign(now, { failed: 0, runs: 0, edited: false });
  if (failed && old.edited) Object.assign(now, { failed: old.failed + 1, edited: false });
  const hint = stuckHint(now, session, config);
  session.put('meta', 'rounds', now);
  return hint && context(input.hook_event_name, hint);
}

/** The session is about to change a file: another attempt begins. */
function beforeEdit(input, session, config) {
  const file = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  if (!file || isTestFile(file) || !watched(input, session, config)) return;
  if (!overlaps(normalizePath(file, input.cwd), normalizePath('.', input.cwd))) return; // a scratch file
  const old = session.get('meta', 'rounds') ?? { failed: 0 };
  if (!old.edited || old.runs) session.put('meta', 'rounds', { ...old, ts: Date.now(), runs: 0, edited: true });
}

function stuckHint(now, session, config) {
  const what =
    now.failed >= config.stuckAfter
      ? `the checks have now failed after ${now.failed} rounds of changes in a row`
      : now.runs >= config.stuckAfter * 2 + 2
        ? `${now.runs} script runs in a row have led to no change in the project and no passing check`
        : null;
  if (!what || now.told) return null;
  now.told = true;
  session.log({ e: 'stuck' });
  return `AutoRoute: ${what}. At this point the user wants a stronger model instead of another attempt here: ${workerFor(config.models.heavy)}. Its prompt also says what was tried, what each attempt showed, and which files were changed. ${FORMAT}`;
}

// ---------------------------------------------------------------- file conflicts

export function onEdit(input, session, config) {
  if (!input.agent_id) beforeEdit(input, session, config);
  return guardEdit(input, session);
}

function guardEdit(input, session) {
  const file = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  if (!file) return null;
  if (!input.agent_id && input.model && session.get('meta', 'main')?.model !== input.model) session.put('meta', 'main', { ts: Date.now(), model: input.model });
  const target = normalizePath(file, input.cwd);
  if (isWorker(input.agent_type) && session.isActive(input.agent_id)) {
    const declares = (r) => r?.files?.some((f) => overlaps(f, target));
    const reserved = !declares(session.get('active', input.agent_id)) && session.list('active').find((r) => r.key !== input.agent_id && session.isActive(r.key) && declares(r));
    const holder = reserved ? reserved.key : session.claim(target, input.agent_id);
    if (!holder) return null;
    session.log({ e: 'blocked', guard: 'edit' });
    return deny(`${file} belongs to agent ${holder}, which is still running. Leave this file alone, finish the rest, and name the file in the report.`);
  }
  const holder = session.holder(target);
  if (!holder) return null;
  if (input.agent_id) return deny(`agent ${holder} is editing ${file}. Leave this file alone and name it in the report.`);
  // The user may be steering this edit, so warn instead of blocking.
  return context('PreToolUse', `AutoRoute: worker ${holder} is still running and has edited ${file}, so the two sets of changes can collide.`);
}
