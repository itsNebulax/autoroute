import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.mjs';
import { compressHandoff } from '../plugins/autoroute/lib/compress.mjs';
import { checkFailed, crashed } from '../plugins/autoroute/lib/stuck.mjs';

const model = 'claude-haiku-5-5';
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const shell = (s, command, tool_response, extra) => s.hook('PostToolUse', { tool_name: 'Bash', model, tool_input: { command }, tool_response, ...extra });
const edit = (s, file_path, extra) => s.hook('PostToolUse', { tool_name: 'Edit', model, tool_input: { file_path }, ...extra });
const rounds = (s) => JSON.parse(fs.readFileSync(path.join(s.dir, 'sessions/s1/meta/rounds.json'), 'utf8'));
const search = async (s, n, extra) => {
  let hint = '';
  for (let i = 0; i < n; i++) hint ||= s.ctx(await shell(s, 'node q.js', { stdout: 'nothing' }, extra));
  return hint;
};

test('"0 failed" is a pass, and the exit code of a pipe is not', () => {
  assert.equal(checkFailed('node test.mjs; echo "exit=$?"', '0 failed\nexit=0', false), false);
  assert.equal(checkFailed('npm run build; echo "exit=$?"', 'building\nexit=2', false), true);
  assert.equal(checkFailed('node test.mjs | tail; echo "exit=$?"', '70 failed\nexit=0', false), true);
  assert.equal(checkFailed('node test.mjs; node test2.mjs', '3 failed\n0 failed', false), true);
});

test('a logged "1 failed" does not outweigh a green run', () => {
  assert.equal(checkFailed('npm test', '  1 failed\nTests: 14 passed, 14 total', false), false);
  assert.equal(checkFailed('npm run build', 'retry\n1 failed\ndone', false), false);
  assert.equal(checkFailed('npm test | tail', '2 failures\nℹ fail 0', false), false);
  assert.equal(checkFailed('npm test | tail', '2 failures', false), true);
});

test('a script stopped by the shell timeout counts, a background task does not', async (t) => {
  const slow = { stdout: '', backgroundTaskId: 'b1', timedOutAfterMs: 120000 };
  const s = sandbox(t);
  await s.prompt('find the bug and fix it');
  for (let i = 0; i < 8; i++) assert.equal(s.ctx(await shell(s, 'node q.js', slow)), '');
  await shell(s, 'node q.js', { stdout: '', backgroundTaskId: 'b2' });
  assert.equal(rounds(s).runs, 8);
  assert.match(s.ctx(await shell(s, 'npm test', slow)), /9 script runs/);
});

test('shell commands that end together are all counted', async (t) => {
  const s = sandbox(t);
  await s.prompt('fix it');
  s.useProcesses();
  for (let round = 1; round <= 4; round++) {
    await Promise.all(times(8, () => shell(s, 'node q.js', { stdout: 'nothing' })));
    assert.equal(rounds(s).runs, round * 8);
  }
});

test('a denied advisor is no diagnosis', async (t) => {
  const s = sandbox(t);
  assert.match(await search(s, 9), /opus-advisor/);
  const before = rounds(s);
  const call = await s.call('opus-advisor', 'why?', { model });
  assert.equal(rounds(s).consulted, true);
  await s.hook('PermissionDenied', { tool_name: 'Agent', tool_use_id: call.tool_use_id, tool_input: call.tool_input });
  assert.deepEqual(rounds(s), before);
});

// Git Bash writes C:\ as /c/
const forms = [(dir) => dir, ...(process.platform === 'win32' ? [(dir) => dir.replace(/^(\w):/, '/$1').replaceAll('\\', '/')] : [])];
for (const [i, form] of forms.entries()) test('cd into a subfolder does not hide edits of the project ' + i, async (t) => {
  const s = sandbox(t);
  const old = process.env.CLAUDE_PROJECT_DIR;
  process.env.CLAUDE_PROJECT_DIR = form(s.dir);
  t.after(() => (old === undefined ? delete process.env.CLAUDE_PROJECT_DIR : (process.env.CLAUDE_PROJECT_DIR = old)));
  const cwd = path.join(s.dir, 'server');
  let at = 0;
  for (let i = 1; i <= 4 && !at; i++) {
    await edit(s, path.join(s.dir, 'client', 'a.js'), { cwd });
    if (s.ctx(await shell(s, 'npm test | tail', { stdout: 'ℹ fail 2' }, { cwd }))) at = i;
  }
  assert.equal(at, 4);
  await shell(s, 'echo x > ../client/b.js', { stdout: '' }, { cwd });
  assert.equal(rounds(s).edited, true);
  await s.run('sonnet-worker', '[autoroute task=one files=src/a.js] x', 'a1', 'AUTOROUTE_STATUS: done');
  await s.start('a1', 'sonnet-worker');
  assert.match((await s.call('sonnet-worker', '[autoroute task=two files=src/a.js] y', { cwd })).denied, /already changing/);
});

test('a byte order mark does not discard the settings', async (t) => {
  const s = sandbox(t);
  fs.writeFileSync(path.join(s.dir, 'config.json'), '\u{FEFF}{"enabled":false}');
  assert.match(await s.command('status'), /AutoRoute is off/);
});

test('long runs of blanks in command output stay fast', () => {
  const start = Date.now();
  for (const blank of [' '.repeat(20_000), '\n'.repeat(20_000)]) {
    checkFailed('npm test | tail', blank + 'x', false);
    crashed(blank + 'x');
  }
  assert.ok(Date.now() - start < 2000, String(Date.now() - start));
});

test('an unknown session model still gets the hint, with a condition', async (t) => {
  for (const id of [undefined, 'arn:aws:bedrock:us-east-1:1:application-inference-profile/x']) assert.match(await search(sandbox(t), 9, { model: id }), /If this session runs on a weaker model than Opus: .*opus-advisor/);
  assert.doesNotMatch(await search(sandbox(t), 9), /If this session/);
  assert.equal(await search(sandbox(t), 12, { model: 'claude-opus-5-6' }), '');
});

test('the worker on the configured heavy model gets the log, a reviewer does not reset it', async (t) => {
  const s = sandbox(t);
  await s.command('config', 'set models.heavy sonnet');
  for (let i = 0; i < 2; i++) {
    await edit(s, 'a.js');
    await shell(s, 'npm test | tail', { stdout: 'ℹ fail 2' });
  }
  await s.call('sonnet-reviewer', 'review', { model });
  assert.equal(rounds(s).failed, 2);
  await s.call('sonnet-worker', 'take over', { model });
  assert.equal(rounds(s).failed, 0);
  assert.match(s.ctx(await s.start('w1', 'sonnet-worker')), /Failed attempts so far/);
});

test('the hint promises only the log that exists', async (t) => {
  const hint = await search(sandbox(t), 9);
  assert.match(hint, /Say what was tried/);
  assert.doesNotMatch(hint, /log of failed attempts is attached/);
});

test('a forwarded report keeps its end', async (t) => {
  const end = 'NEXT STEP: change line 40';
  const report = (n) => 'START ' + 'word '.repeat(n / 5) + '\n' + end + '\nAUTOROUTE_STATUS: escalate - hard';
  for (const n of [3000, 7000]) {
    const s = sandbox(t);
    await s.run('haiku-worker', '[autoroute task=a] x', 'a1', report(n));
    await s.call('opus-worker', '[autoroute task=a from=a1] x', { model });
    const got = s.ctx(await s.start('b1', 'opus-worker'));
    assert.ok(got.includes(end) && got.includes('START'), String(n));
    assert.equal(got.includes('HANDOFF'), n > 4500);
  }
  for (const limit of [800, 2000, 4500]) {
    const short = compressHandoff(report(9000), { limit });
    assert.ok(short.includes(end) && short.length <= limit, String(limit));
  }
});

test('with a long attempt log, two reports still fit', async (t) => {
  const s = sandbox(t);
  for (let i = 0; i < 6; i++) {
    await edit(s, 'a.js');
    await shell(s, 'npm test | tail', { stdout: times(5, (n) => 'error ' + 'abcdefgh'[i] + n + ' ' + 'x'.repeat(190)).join('\n') });
  }
  for (const id of ['a1', 'a2']) await s.run('haiku-worker', '[autoroute task=' + id + '] ' + id, id, id + ' ' + 'word '.repeat(800) + '\nEND OF ' + id + '\nAUTOROUTE_STATUS: escalate - hard');
  await s.call('opus-worker', '[autoroute task=a from=a1 context=a2] x', { model });
  const got = s.ctx(await s.start('b1', 'opus-worker'));
  assert.ok(got.length < 9900 && got.includes('END OF a1') && got.includes('END OF a2'), String(got.length));
});

test('a stale folder that cannot be deleted does not stop the session start', async (t) => {
  const s = sandbox(t);
  const stale = path.join(s.dir, 'sessions', 'old');
  fs.mkdirSync(stale, { recursive: true });
  fs.utimesSync(stale, 1, 1);
  const real = fs.rmSync;
  const mock = t.mock.method(fs, 'rmSync', (target, options) => {
    if (target === stale) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
    return real(target, options);
  });
  await s.hook('SessionStart', { source: 'startup', model });
  assert.ok(mock.mock.callCount() > 0);
  assert.ok(fs.existsSync(path.join(s.dir, 'sessions/s1/meta/here.json')));
  t.mock.restoreAll();
});
