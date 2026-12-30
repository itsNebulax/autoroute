import fs from 'node:fs';
import path from 'node:path';
import { DEFAULTS, MODES, OSS_PROFILES, SETTINGS, TIERS, loadConfig, saveConfig, sanitize, setKey } from './config.mjs';
import { listProfiles } from './oss.mjs';
import { readEvents } from './state.mjs';

const MODE_TEXT = {
  eco: 'prefers cheaper models',
  balanced: 'balances quality, speed and usage',
  performance: 'prefers stronger models',
  auto: 'picks eco or balanced per request',
};
const onOff = (b) => (b ? 'on' : 'off');
const time = (ms) => (ms < 60_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`);
const count = (list, key) => list.reduce((acc, x) => ({ ...acc, [x[key] ?? 'unknown']: (acc[x[key] ?? 'unknown'] ?? 0) + 1 }), {});
const pairs = (obj) => Object.entries(obj).map(([k, v]) => `${k} ${v}`).join(', ');

export function runCommand(name, args, dir, session) {
  const { config, problem } = loadConfig(dir);
  const words = String(args ?? '').trim().split(/\s+/).filter(Boolean);
  const save = (key, value) => {
    setKey(config, key, value);
    saveConfig(dir, config);
  };
  switch (name) {
    case 'enable':
      save('enabled', true);
      return `AutoRoute is on (mode ${config.mode}). It applies from your next prompt.`;
    case 'disable':
      save('enabled', false);
      return 'AutoRoute is off. Prompts are no longer classified. Workers already running will finish.';
    case 'mode': {
      const mode = words[0]?.toLowerCase();
      if (!mode) return [`Mode: ${config.mode}`, '', ...MODES.map((m) => `  ${m.padEnd(12)} ${MODE_TEXT[m]}`), '', 'Change it with /autoroute:mode <name>'].join('\n');
      if (!MODES.includes(mode)) return `Unknown mode "${mode}". Choose ${MODES.join(', ')}.`;
      save('mode', mode);
      return `Mode set to ${mode}: ${MODE_TEXT[mode]}.`;
    }
    case 'status':
      return status(config, problem, dir, session);
    case 'stats':
      return stats(words, dir, session);
    case 'config':
      return configure(words, String(args ?? ''), config, dir);
    case 'tools':
      return tools(words, config, dir);
    default:
      return null;
  }
}

function status(config, problem, dir, session) {
  const seen = {};
  for (const e of readEvents(dir)) if (e.e === 'launch' && e.resolved) seen[e.alias] = e.resolved;
  const est = session.get('meta', 'estimate');
  const running = session.running();
  const env = process.env;
  const out = [
    `AutoRoute is ${onOff(config.enabled)}, mode ${config.mode}${config.pin === 'none' ? '' : `, pinned to ${config.pin}`}`,
    '',
    ...TIERS.map((t) => `  ${t.padEnd(9)} ${config.models[t].padEnd(7)} ${seen[config.models[t]] ? `last ran as ${seen[config.models[t]]}` : 'version shown after its first run'}`),
    '',
    `Session model:  ${session.get('meta', 'main')?.model ?? 'not reported yet'}`,
    `Last estimate:  ${est ? `${est.alias} (${est.why}${est.score === undefined ? '' : `; score ${est.score}`})` : 'none for the last prompt'}`,
    `Running now:    ${running.length ? running.map((r) => `${r.task ?? 'worker'} on ${r.alias ?? 'unknown'}`).join(', ') : 'nothing'}`,
    `Limits:         ${config.maxParallel} at once, ${config.maxAgentsPerPrompt} per prompt, ${config.maxEscalations} escalations per task`,
    `Opus starts:    ${session.started().filter((l) => l.suggested).length} suggested by AutoRoute in this session, limit ${config.maxOpusPerSession || 'off'}`,
    ...(config.shadow ? ['Shadow mode:    on, hand-overs are only recorded', ...shadowLines(readEvents(dir).filter((e) => e.session === session.id))] : []),
  ];
  if (/opus|fable/i.test(session.get('meta', 'main')?.model ?? '')) out.push('', 'Tip: a session on Haiku or Sonnet (/model haiku, /model sonnet) costs far less, and AutoRoute can still bring in Opus when a task proves too hard.');
  if (problem) out.push('', `Warning: ${problem}. Fix ${path.join(dir, 'config.json')} or run /autoroute:config reset.`);
  if (/^(1|true|yes|on)$/i.test(env.CLAUDE_CODE_SUBAGENT_MODEL_FORCE ?? '')) out.push('', 'Warning: CLAUDE_CODE_SUBAGENT_MODEL_FORCE is set, so every worker runs on one model and routing has no effect.');
  return out.join('\n');
}

/** What shadow mode recorded, or nothing. */
function shadowLines(events) {
  const kept = events.filter((e) => e.did === 'shadow');
  const ids = new Set(kept.map((e) => e.id));
  const passed = events.filter((e) => e.e === 'passed' && ids.has(e.id)).length;
  return kept.length ? [`  Recorded only: ${kept.length} (${pairs(count(kept, 'would'))}); a later check passed without help after ${passed}`] : [];
}

export function summarize(events) {
  const agents = new Map();
  const at = (id) => agents.get(id) ?? agents.set(id, { runs: 0, ms: 0 }).get(id);
  for (const e of events) {
    if (e.e === 'launch') Object.assign(at(e.agent), { alias: e.alias, resolved: e.resolved, from: e.from, tokens: e.tokens });
    if (e.e === 'start') at(e.agent).runs += 1;
    if (e.e === 'stop') {
      const a = at(e.agent);
      a.status = e.status;
      if (e.ms !== undefined) a.ms += e.ms;
      a.model = e.model ?? a.model;
    }
  }
  const all = [...agents.values()];
  return { all, blocked: events.filter((e) => e.e === 'blocked'), failed: events.filter((e) => e.e === 'launch_failed').length };
}

function stats(words, dir, session) {
  const scope = words[0]?.toLowerCase() ?? 'all';
  if (scope === 'reset') {
    if (words[1] !== 'confirm') return 'This permanently deletes all recorded AutoRoute statistics. To go ahead, run /autoroute:stats reset confirm';
    for (const f of ['events.jsonl', 'events.jsonl.1']) fs.rmSync(path.join(dir, f), { force: true });
    return 'Statistics deleted.';
  }
  if (!['all', 'session'].includes(scope)) return 'Use /autoroute:stats, /autoroute:stats session or /autoroute:stats reset';
  const events = readEvents(dir).filter((e) => scope === 'all' || e.session === session.id);
  const { all, blocked, failed } = summarize(events);
  const routes = events.filter((e) => e.e === 'route');
  if (!all.length && !blocked.length && !failed && !routes.length && !events.some((e) => e.e === 'stuck' || e.e === 'circuit')) {
    return `No worker runs recorded ${scope === 'all' ? 'yet' : 'in this session'}.`;
  }

  const out = [`AutoRoute stats, ${scope === 'all' ? 'all sessions' : 'this session'}`, '', `  ${'Model'.padEnd(26)}${'Tasks'.padStart(6)}${'Total time'.padStart(13)}${'Average'.padStart(11)}`];
  const groups = group(all);
  for (const [model, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
    const timed = list.filter((a) => a.ms > 0);
    const ms = timed.reduce((n, a) => n + a.ms, 0);
    out.push(`  ${model.padEnd(26)}${String(list.length).padStart(6)}${(timed.length ? time(ms) : '-').padStart(13)}${(timed.length ? time(ms / timed.length) : '-').padStart(11)}`);
  }
  const tokens = all.filter((a) => Number.isFinite(a.tokens));
  out.push(
    '',
    `  Tasks seen:   ${routes.length ? `${routes.length} (${pairs(count(routes, 'tier'))})` : 'none'}`,
    `  Results:      ${pairs(count(all.map((a) => ({ s: a.status ?? 'no stop seen' })), 's')) || 'none'}`,
    `  Escalations:  ${all.filter((a) => a.from).length}`,
    `  Resumed runs: ${all.reduce((n, a) => n + Math.max(0, a.runs - 1), 0)}`,
    `  Blocked:      ${blocked.length ? pairs(count(blocked, 'guard')) : 'none'}`,
  );
  const decided = events.filter((e) => e.did);
  if (decided.length) out.push(`  Decisions:    ${pairs(count(decided, 'did'))}`, ...shadowLines(events));
  const told = events.filter((e) => e.did === undefined || e.did === 'sent'); // older records have no "did"
  const stuck = told.filter((e) => e.e === 'stuck').length;
  const circuits = told.filter((e) => e.e === 'circuit').length;
  if (stuck) out.push(`  Got stuck:    ${stuck} (checks kept failing, so a stronger model was suggested)`);
  if (circuits) out.push(`  Circuit:      ${circuits} (the same check output repeated, so a stronger model was suggested)`);
  if (failed) out.push(`  Failed to start: ${failed}`);
  out.push(
    `  Tokens:       ${tokens.length ? `${tokens.reduce((n, a) => n + a.tokens, 0).toLocaleString('en-US')} in the final requests of ${tokens.length} foreground task(s)` : 'not reported by Claude Code for background workers'}`,
    '',
    'Times are wall-clock. For real usage, run /usage.',
  );
  return out.join('\n');
}
const modelOf = (a) => a.model ?? a.resolved ?? a.alias ?? 'unknown';
function group(list) {
  const map = new Map();
  for (const a of list) map.set(modelOf(a), [...(map.get(modelOf(a)) ?? []), a]);
  return map;
}

function tools(words, config, dir) {
  const [action, name] = words;
  if (!action || action === 'show') {
    const rows = listProfiles(config).map((p) => `  ${p.name.padEnd(14)} ${p.group.padEnd(10)} ${p.enabled ? 'on' : 'off'}  ${p.title}`);
    return [
      `Open-source tool routing is ${config.oss.enabled ? 'on' : 'off'}.`,
      '',
      ...rows,
      '',
      'Turn it on with /autoroute:config set oss.enabled on',
      'Enable one profile with /autoroute:tools enable crawl4ai',
      'AutoRoute does not install or start these programs. Set them up yourself.',
    ].join('\n');
  }
  if (action === 'enable' || action === 'disable') {
    if (!OSS_PROFILES.includes(name)) return `Unknown profile "${name ?? ''}". Choose ${OSS_PROFILES.join(', ')}.`;
    config.oss[name] = action === 'enable';
    if (action === 'enable') {
      config.oss.enabled = true;
      if (!config.oss.profiles.includes(name)) config.oss.profiles = [...config.oss.profiles, name];
    } else {
      const before = config.oss.profiles;
      config.oss.profiles = before.filter((p) => p !== name);
      // An empty list means every profile, so removing the last one turns routing off instead.
      if (before.length && !config.oss.profiles.length) config.oss.enabled = false;
    }
    saveConfig(dir, config);
    return `${name} is now ${action === 'enable' ? 'on' : 'off'}. OSS routing is ${config.oss.enabled ? 'on' : 'off'}.`;
  }
  return 'Use /autoroute:tools, /autoroute:tools enable <profile> or /autoroute:tools disable <profile>.';
}

function configure(words, raw, config, dir) {
  const [action, key, value] = words;
  if (!action || action === 'show') {
    const get = (k) => k.split('.').reduce((o, p) => o[p], config);
    const show = (v) => (typeof v === 'boolean' ? onOff(v) : String(v));
    return [
      'AutoRoute settings',
      '',
      ...Object.entries(SETTINGS).map(([k, s]) => `  ${k.padEnd(20)}${show(get(k)).padEnd(10)}${s.hint}`),
      '',
      ...TIERS.map((t) => `  ${`${t} rules`.padEnd(20)}${config.rules[t].join('; ') || 'none'}`),
      '',
      'Change:  /autoroute:config set <key> <value>',
      'Rules:   /autoroute:config add-rule <light|standard|heavy> <text>',
      '         /autoroute:config remove-rule <light|standard|heavy> <text>',
      'Reset:   /autoroute:config reset',
      '         /autoroute:config reset feedback',
    ].join('\n');
  }
  if (action === 'reset' && key) {
    if (key !== 'feedback') return 'Use /autoroute:config reset for all settings, or /autoroute:config reset feedback for your ratings.';
    config.feedback = { ...DEFAULTS.feedback };
    saveConfig(dir, config);
    return 'Your ratings are cleared.';
  }
  if (action === 'reset') {
    saveConfig(dir, sanitize({}));
    return 'Settings are back to their defaults.';
  }
  if (action === 'set') {
    const name = Object.keys(SETTINGS).find((k) => k.toLowerCase() === key?.toLowerCase());
    if (!name) return `Unknown setting "${key ?? ''}". Run /autoroute:config to see them all.`;
    const parsed = SETTINGS[name].parse(value?.toLowerCase());
    if (parsed === undefined || words.length > 3) return `${name} accepts: ${SETTINGS[name].hint}`;
    setKey(config, name, parsed);
    saveConfig(dir, config);
    return `${name} is now ${typeof parsed === 'boolean' ? onOff(parsed) : parsed}.`;
  }
  if (action === 'add-rule' || action === 'remove-rule') {
    const text = raw.trim().match(/^\S+\s+\S+\s+([\s\S]+)$/)?.[1].trim().replace(/^"(.*)"$/, '$1').toLowerCase();
    if (!TIERS.includes(key) || !text || text.length > 100) return `Use /autoroute:config ${action} <light|standard|heavy> <text>, with up to 100 characters of text.`;
    const without = config.rules[key].filter((r) => r !== text);
    if (action === 'remove-rule' && without.length === config.rules[key].length) return `There is no ${key} rule "${text}".`;
    if (action === 'add-rule' && without.length >= 50) return `There are already 50 ${key} rules. Remove one first.`;
    config.rules[key] = action === 'add-rule' ? [...without, text] : without;
    saveConfig(dir, config);
    return action === 'add-rule' ? `Prompts containing "${text}" now count as ${key}.` : `Removed the ${key} rule "${text}".`;
  }
  return `Unknown action "${action}". Run /autoroute:config to see what it accepts.`;
}
