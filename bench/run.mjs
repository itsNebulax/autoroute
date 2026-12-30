// node bench/run.mjs <dir-of-old-plugin> [runs] [arms] [tasks]. Spends real usage; stops at BENCH_CAP dollars.
// Arms: <model> is vanilla, <model>+old and <model>+new load a plugin. Summarise with bench/summary.mjs.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TASKS, setup } from './tasks.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [old, runs = '1', arms = 'haiku,haiku+old,haiku+new,opus,opus+old,opus+new', tasks = Object.keys(TASKS).join()] = process.argv.slice(2);
const PLUGIN = { prev: process.env.BENCH_PREV && path.resolve(process.env.BENCH_PREV), old: old && path.resolve(old), new: path.join(here, '..', 'plugins', 'autoroute') };
// An unknown suffix or a missing old dir would silently run vanilla under a plugin's name.
for (const arm of arms.split(',')) if (arm.includes('+') && !PLUGIN[arm.split('+')[1]]) throw new Error(`no plugin for arm ${arm}`);
const CAP = Number(process.env.BENCH_CAP ?? 10);
const PER_RUN = Number(process.env.BENCH_PER_RUN ?? 0.8);
const TIMEOUT = Number(process.env.BENCH_TIMEOUT ?? 600_000);
const work = path.resolve(process.env.BENCH_DIR ?? path.join(os.homedir(), '.autoroute-bench'));
const results = path.join(work, 'results.jsonl');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^CLAUDE(CODE|_CODE|_PLUGIN|_EFFORT)/.test(k)));
const spent = () => (fs.existsSync(results) ? fs.readFileSync(results, 'utf8').split('\n').filter(Boolean).reduce((n, l) => n + charge(JSON.parse(l)), 0) : 0);
// A run with unknown cost counts against the cap as its reserved placeholder.
const charge = (row) => row.cost ?? row.reserved ?? PER_RUN;

// Dollars per million tokens: input, 5m cache write, 1h cache write, cache read, output (platform.claude.com pricing, Dec 2026).
const price = (model = '', prompt) =>
  /haiku-4/.test(model) ? [1, 1.25, 2, 0.1, 5]
  : /haiku/.test(model) ? [0.1, 0.125, 0.2, 0.01, 0.5].map((p) => (prompt > 100_000 ? p * 5 : p))
  : /sonnet/.test(model) ? [2, 2.5, 4, 0.1, 10]
  : [4, 5, 8, 0.2, 20];

// shortcut: stream-json usage can report output tokens early, so this tends to be low; only used when no final cost exists.
const estimate = (events) => {
  const messages = new Map(events.filter((e) => e.type === 'assistant' && e.message?.usage).map((e) => [e.message.id, e.message]));
  if (!messages.size) return null;
  let usd = 0;
  for (const { model, usage: u } of messages.values()) {
    const read = u.cache_read_input_tokens ?? 0;
    const written = u.cache_creation_input_tokens ?? 0;
    const long = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const p = price(model, (u.input_tokens ?? 0) + read + written);
    usd += ((u.input_tokens ?? 0) * p[0] + (written - long) * p[1] + long * p[2] + read * p[3] + (u.output_tokens ?? 0) * p[4]) / 1e6;
  }
  return usd;
};

// All input, cache and output tokens. modelUsage includes workers; without a result, sum the messages seen.
const tokens = (end, events) => {
  const used = end?.modelUsage
    ? Object.values(end.modelUsage).map((u) => [u.inputTokens, u.outputTokens, u.cacheReadInputTokens, u.cacheCreationInputTokens])
    : [...new Map(events.filter((e) => e.type === 'assistant' && e.message?.usage).map((e) => [e.message.id, e.message.usage])).values()].map((u) => [u.input_tokens, u.output_tokens, u.cache_read_input_tokens, u.cache_creation_input_tokens]);
  return used.length ? used.flat().reduce((n, v) => n + (v ?? 0), 0) : null;
};

const exec = (cmd, args, cwd, input) =>
  new Promise((done) => {
    const child = spawn(cmd, args, { cwd, env, detached: process.platform !== 'win32' });
    // A cut-off run must not leave the model's own search scripts running.
    let cut = false;
    const timer = setTimeout(() => (cut = true, process.platform === 'win32' ? spawn('taskkill', ['/T', '/F', '/PID', String(child.pid)]) : process.kill(-child.pid, 'SIGKILL')), TIMEOUT);
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => {
      clearTimeout(timer);
      done({ code, out, cut });
    });
    child.stdin.end(input);
  });

async function one(task, arm, n) {
  const dir = path.join(work, `${task}-${arm}-${n}-${Date.now()}`);
  setup(TASKS[task], dir);
  const args = ['-p', '--model', arm.split('+')[0], '--output-format', 'stream-json', '--verbose', '--permission-mode', 'auto', '--setting-sources', 'project', '--strict-mcp-config'];
  const plugin = PLUGIN[arm.split('+')[1]];
  if (plugin) args.push('--plugin-dir', plugin);
  const start = Date.now();
  let out = '', cut = false, end, ran = true;
  // Follow-ups resume the same conversation. A resumed result reports the whole session's cost so far (Claude Code 2.1.277+).
  for (const prompt of [TASKS[task].prompt, ...(TASKS[task].followUps ?? [])]) {
    const budget = PER_RUN - (end?.total_cost_usd ?? 0);
    const resume = end ? ['--resume', end.session_id] : [];
    // shortcut: BENCH_TIMEOUT is per message, not per session.
    const turn = await exec('claude', [...args, ...resume, '--max-budget-usd', String(budget)], dir, prompt);
    out += turn.out;
    cut = turn.cut;
    const result = turn.out.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).findLast((e) => e.type === 'result');
    ran = !cut && result?.subtype === 'success' && !result.is_error && result.total_cost_usd != null;
    end = result ? { ...result, num_turns: (end?.num_turns ?? 0) + (result.num_turns ?? 0) } : end && { ...end, subtype: 'no result', modelUsage: undefined };
    if (!ran) break;
  }
  fs.writeFileSync(path.join(dir, 'log.jsonl'), out);
  const events = out.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  // The check is written only now, so the model never saw it.
  fs.writeFileSync(path.join(dir, 'hidden-check.mjs'), TASKS[task].check);
  const passed = (await exec(process.execPath, ['hidden-check.mjs'], dir)).code === 0;
  // Removed so a later run cannot read it from a sibling folder.
  for (const name of ['hidden-check.mjs', 'check-data.json']) fs.rmSync(path.join(dir, name), { force: true });
  const workers = events.flatMap((e) => e.message?.content ?? []).filter((c) => c.type === 'tool_use' && c.name === 'Agent').map((c) => c.input.subagent_type);
  const ok = ran;
  const guess = ok ? null : (end?.total_cost_usd || estimate(events));
  const money = ok ? { cost: end.total_cost_usd } : { cost: null, estimate: guess, reserved: Math.max(PER_RUN, guess ?? 0) };
  const row = { task, arm, passed, ...money, seconds: Math.round((Date.now() - start) / 1000), tokens: tokens(end, events), turns: end?.num_turns, workers, end: cut ? 'timeout' : (end?.subtype ?? 'no result'), dir };
  fs.appendFileSync(results, `${JSON.stringify(row)}\n`);
  console.log(JSON.stringify({ ...row, dir: undefined }));
}

fs.mkdirSync(work, { recursive: true, mode: 0o700 });
const queue = [];
const armList = arms.split(',');
// Arms are interleaved and take turns going first, so a cap stop or a slow hour hits them alike.
for (let n = 0; n < Number(runs); n++)
  tasks.split(',').forEach((task, t) => armList.forEach((_, i) => queue.push([task, armList[(i + n + t) % armList.length], n])));
let active = 0;
await Promise.all(Array.from({ length: 3 }, async () => {
  while (queue.length) {
    // Leave room for the runs already going and this one.
    if (spent() + (active + 1) * PER_RUN > CAP) return console.log(`stopped at $${spent().toFixed(2)} of $${CAP}; ${queue.length} runs not started`);
    const next = queue.shift();
    active++;
    await one(...next);
    active--;
  }
}));
console.log(`total spent $${spent().toFixed(2)}`);
