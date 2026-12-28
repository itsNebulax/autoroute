// node bench/run.mjs <dir-of-1.2.0-plugin> [runs] [arms] [tasks]. Spends real usage; stops at BENCH_CAP dollars.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TASKS } from './tasks.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [old, runs = '1', arms = 'haiku,haiku+old,haiku+new,opus', tasks = Object.keys(TASKS).join()] = process.argv.slice(2);
const PLUGIN = { 'haiku+old': old && path.resolve(old), 'haiku+new': path.join(here, '..', 'plugins', 'autoroute') };
const CAP = Number(process.env.BENCH_CAP ?? 10);
const PER_RUN = Number(process.env.BENCH_PER_RUN ?? 0.8);
const TIMEOUT = Number(process.env.BENCH_TIMEOUT ?? 600_000);
const work = process.env.BENCH_DIR ?? path.join(os.homedir(), '.autoroute-bench');
const results = path.join(work, 'results.jsonl');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^CLAUDE(CODE|_CODE|_PLUGIN|_EFFORT)/.test(k)));
const spent = () => (fs.existsSync(results) ? fs.readFileSync(results, 'utf8').split('\n').filter(Boolean).reduce((n, l) => n + JSON.parse(l).cost, 0) : 0);

const exec = (cmd, args, cwd, input) =>
  new Promise((done) => {
    const child = spawn(cmd, args, { cwd, env, detached: process.platform !== 'win32' });
    // A cut-off run must not leave the model's own search scripts running.
    const timer = setTimeout(() => (process.platform === 'win32' ? spawn('taskkill', ['/T', '/F', '/PID', String(child.pid)]) : process.kill(-child.pid, 'SIGKILL')), TIMEOUT);
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => {
      clearTimeout(timer);
      done({ code, out });
    });
    child.stdin.end(input);
  });

async function one(task, arm, n) {
  const dir = path.join(work, `${task}-${arm}-${n}-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(TASKS[task].files)) fs.writeFileSync(path.join(dir, name), text);
  const args = ['-p', '--model', arm.split('+')[0], '--output-format', 'stream-json', '--verbose', '--permission-mode', 'auto', '--setting-sources', 'project', '--strict-mcp-config', '--max-budget-usd', String(PER_RUN)];
  if (PLUGIN[arm]) args.push('--plugin-dir', PLUGIN[arm]);
  const start = Date.now();
  const { out } = await exec('claude', args, dir, TASKS[task].prompt);
  fs.writeFileSync(path.join(dir, 'log.jsonl'), out);
  const events = out.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const end = events.find((e) => e.type === 'result');
  // The check is written only now, so the model never saw it.
  fs.writeFileSync(path.join(dir, 'hidden-check.mjs'), TASKS[task].check);
  const passed = (await exec(process.execPath, ['hidden-check.mjs'], dir)).code === 0;
  const workers = events.flatMap((e) => e.message?.content ?? []).filter((c) => c.type === 'tool_use' && c.name === 'Agent').map((c) => c.input.subagent_type);
  const row = { task, arm, passed, cost: end?.total_cost_usd ?? PER_RUN, seconds: Math.round((Date.now() - start) / 1000), turns: end?.num_turns, workers, end: end?.subtype ?? 'no result', dir };
  fs.appendFileSync(results, `${JSON.stringify(row)}\n`);
  console.log(JSON.stringify({ ...row, dir: undefined }));
}

fs.mkdirSync(work, { recursive: true, mode: 0o700 });
const queue = [];
for (let n = 0; n < Number(runs); n++) for (const task of tasks.split(',')) for (const arm of arms.split(',')) queue.push([task, arm, n]);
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
