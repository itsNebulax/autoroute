import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.mjs';
import { failedBefore, fastRoute } from '../plugins/autoroute/lib/tier.mjs';

const model = 'claude-haiku-5-5';
const sorted = (prompt, main) => fastRoute(prompt, { delegate: 'tier' }, main).note?.match(/autoroute:(\w+)-worker/)?.[1] ?? 'stays';
const shell = (s, command, stdout, extra) => s.hook('PostToolUse', { tool_name: 'Bash', model, tool_input: { command }, tool_response: { stdout, ...extra } });
const edit = (s) => s.hook('PostToolUse', { tool_name: 'Edit', model, tool_input: { file_path: 'a.js' } });
/** Edits and fails until a hint comes, running `between` after each failure. Gives the round. */
const rounds = async (s, command, between = () => {}) => {
  for (let i = 1; i <= 6; i++) {
    await edit(s);
    if (s.ctx(await shell(s, `${command} | tail`, '2 failed'))) return i;
    await between(i);
  }
  return 0;
};

test('a passing build clears failed builds, not failing tests', async (t) => {
  const pass = (s, extra) => (i) => i === 3 && shell(s, 'npm run build', 'built in 1.2s', extra);
  let s = sandbox(t);
  assert.equal(await rounds(s, 'npm run build', pass(s)), 0);
  s = sandbox(t);
  assert.equal(await rounds(s, 'npm test', pass(s)), 4, 'build passes, tests still fail');
  s = sandbox(t);
  assert.equal(await rounds(s, 'npm run build', pass(s, { backgroundTaskId: 'b1' })), 4, 'still running');
});

test('a search called check.py is still noticed', async (t) => {
  const s = sandbox(t);
  let at = 0;
  for (let i = 1; i <= 9 && !at; i++) if (s.ctx(await shell(s, 'python check.py', 'nothing'))) at = i;
  assert.equal(at, 9);
});

test('fewer failures in bun count as progress', async (t) => {
  const s = sandbox(t);
  for (const n of [9, 7, 5, 3, 2]) {
    await edit(s);
    assert.equal(s.ctx(await shell(s, 'bun test | tail', ` 3 pass\n ${n} fail`)), '', String(n));
  }
});

test('a follow-up names the finished worker of the same kind', async (t) => {
  const s = sandbox(t);
  await s.command('config', 'set delegate tier');
  await s.hook('PostModelSwitch', { to_model: model });
  const ask = async () => s.ctx(await s.prompt('animate the dragon flying over the castle'));
  assert.doesNotMatch(await ask(), /SendMessage/);
  const advice = await s.call('opus-advisor', 'why?', { model });
  await s.start('adv', 'opus-advisor');
  await s.launched(advice, 'adv', 'claude-opus-5-6');
  await s.stop('adv', 'opus-advisor', 'AUTOROUTE_STATUS: done');
  assert.match(await ask(), /Hand it to autoroute:opus-worker(?!.*SendMessage)/, 'an advisor cannot edit');
  const call = await s.call('opus-worker', '[autoroute task=door]\nanimate the door', { model });
  await s.start('w1', 'opus-worker');
  await s.launched(call, 'w1', 'claude-opus-5-6');
  assert.doesNotMatch(await ask(), /SendMessage/, 'still running');
  await s.stop('w1', 'opus-worker', 'AUTOROUTE_STATUS: done');
  assert.match(await ask(), /Hand it to autoroute:opus-worker.*agent w1 \(door\).*SendMessage/);
});

test('a follow-up from Opus names the finished Haiku worker', async (t) => {
  const s = sandbox(t);
  await s.command('config', 'set delegate tier');
  await s.hook('PostModelSwitch', { to_model: 'claude-opus-5-6' });
  await s.run('haiku-worker', '[autoroute task=tests]\nadd tests', 'h1', 'AUTOROUTE_STATUS: done');
  assert.match(s.ctx(await s.prompt('add docs to every module in src')), /haiku-worker.*agent h1 \(tests\).*SendMessage/);
});

test('one small visual edit stays, anything more goes to Opus', () => {
  for (const p of ['change the shader color to red', 'please update the color of the 3d chair', 'change the shader colour to #ff0000.']) assert.equal(sorted(p, 'haiku'), 'stays', p);
  for (const p of ['animate a tiny dragon', 'make a 3d model and change the color to red', 'animate the door. change the color to red', 'fix the walk animation']) assert.equal(sorted(p, 'haiku'), 'opus', p);
});

test('saying that the problem is still there counts as a failed attempt', () => {
  for (const p of ['the problem still exists', 'bug is still there', 'the bug is still there', 'still getting the error', "I'm still getting the same type error", 'i still get an error when saving', 'it keeps crashing']) assert.ok(failedBefore(p), p);
  for (const p of ['add a retry if it keeps failing', 'check if the file still exists', 'check whether the problem still exists', 'show a banner while the error is still there', 'redirect them so users still see the error page', 'the button is still there on mobile, hide it']) assert.ok(!failedBefore(p), p);
});

test('hard work is not handed down from Fable, large jobs are', () => {
  for (const p of ['fix the race condition in save()', 'animate the door', 'animate every enemy']) for (const main of ['opus', 'fable']) assert.equal(sorted(p, main), 'stays', `${main}: ${p}`);
  assert.equal(sorted('add tests to every module in src', 'fable'), 'haiku');
});

test('a config file with wrong values still routes', () => {
  const raw = { delegate: 'tier', mode: 'turbo', rules: { heavy: null, light: 'x' }, models: { heavy: 'gpt' }, oss: null };
  assert.match(fastRoute('animate the door', raw, 'haiku').note, /opus-worker/);
  assert.equal(fastRoute('animate the door', { ...raw, enabled: 'off' }, 'haiku').note, null);
});
