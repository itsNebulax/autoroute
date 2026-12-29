import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compressHandoff } from '../plugins/autoroute/lib/compress.mjs';
import { sandbox } from './helpers.mjs';

const at = async (t, model, ...settings) => {
  const s = sandbox(t);
  await s.hook('PostModelSwitch', { to_model: model });
  for (const setting of settings) await s.command('config', `set ${setting}`);
  return s;
};
const OPUS = 'claude-opus-5-6';
const HAIKU = 'claude-haiku-5-5';
const escalated = '<task-notification>\n<task-id>a1</task-id>\n<status>completed</status>AUTOROUTE_STATUS: escalate - x</task-notification>';

test('no worker is suggested for the model the session already runs on', async (t) => {
  assert.equal((await (await at(t, OPUS)).prompt('route:opus add a login page')).out, '');
  assert.equal((await (await at(t, OPUS, 'pin opus')).prompt('add a login page')).out, '');
  assert.equal((await (await at(t, OPUS, 'delegate always')).prompt('fix the race condition and the deadlock')).out, '');
  const s = await at(t, HAIKU);
  assert.match(s.ctx(await s.prompt('route:opus add a login page')), /opus-worker/);
  assert.match(s.ctx(await s.prompt('/autoroute:route route:haiku rename a to b')), /haiku-worker/, 'asked for by command');
});

test('a list for one chosen model is not split over tiers', async (t) => {
  const s = await at(t, HAIKU);
  const list = 'fix these:\n1. add a login page\n2. rename foo to bar\n3. add a logout page';
  assert.doesNotMatch(s.ctx(await s.prompt(`route:opus ${list}`)), /lists \d+ items/);
  await s.command('config', 'set delegate always');
  assert.match(s.ctx(await s.prompt(list)), /lists \d+ items.*as few workers/);
});

test('a large job is not handed to a model that is no cheaper', async (t) => {
  const s = await at(t, OPUS, 'models.light opus');
  assert.equal(s.ctx(await s.prompt('add tests to every module in src')), '');
});

test('an escalation is finished here when the next worker is no stronger than this session', async (t) => {
  const s = sandbox(t);
  await s.run('haiku-worker', 'x', 'a1', 'AUTOROUTE_STATUS: escalate - x');
  for (const model of [OPUS, 'claude-sonnet-5-6']) {
    await s.hook('PostModelSwitch', { to_model: model });
    const note = s.ctx(await s.prompt(escalated));
    assert.match(note, /[Ff]inish it here/, model);
    assert.doesNotMatch(note, /Next worker/, model);
  }
  await s.hook('PostModelSwitch', { to_model: HAIKU });
  assert.match(s.ctx(await s.prompt(escalated)), /Next worker: autoroute:sonnet-worker/);
});

test('delegate always keeps escalating to workers', async (t) => {
  const s = await at(t, OPUS, 'delegate always');
  await s.run('haiku-worker', 'x', 'a1', 'AUTOROUTE_STATUS: escalate - x');
  assert.match(s.ctx(await s.prompt(escalated)), /Next worker: autoroute:sonnet-worker/);
});

test('a forwarded report never grows', () => {
  for (const n of [5, 12, 24, 30, 60, 150]) {
    const report = `Tried X.\n${'error: expected 3, received 4 in src/a.js:12\n'.repeat(n)}${'Looked at the loader. '.repeat(n)}\nAUTOROUTE_STATUS: escalate - unclear`;
    const packet = compressHandoff(report);
    assert.ok(packet.length <= report.length, `${report.length} became ${packet.length}`);
    assert.match(packet, /escalate - unclear/);
  }
});

test('a repeated failure is written out once in the attempt log', async (t) => {
  const s = sandbox(t);
  for (let i = 0; i < 3; i++) {
    await s.hook('PostToolUse', { tool_name: 'Edit', model: HAIKU, tool_input: { file_path: 'a.js' } });
    await s.hook('PostToolUse', { tool_name: 'Bash', model: HAIKU, tool_input: { command: 'npm test | tail' }, tool_response: { stdout: 'not ok 1 - adds two numbers' } });
  }
  await s.call('opus-advisor', 'why?', { model: HAIKU });
  const log = s.ctx(await s.start('adv', 'opus-advisor'));
  assert.equal(log.match(/adds two numbers/g).length, 1);
  assert.equal(log.match(/same failing lines as attempt 1/g).length, 2);
});

test('rules workers no longer carry arrive when they apply', async (t) => {
  const s = sandbox(t);
  await s.run('haiku-worker', 'zero', 'a0', 'Finding: Z');
  await s.call('haiku-worker', '[autoroute task=one context=a0]\n1');
  assert.match(s.ctx(await s.start('a1', 'haiku-worker')), /only the agent IDs named in your own \[autoroute\] line/);
  await s.call('haiku-worker', '[autoroute task=two]\n2');
  await s.start('a2', 'haiku-worker');
  const edit = (agent_id, agent_type = 'autoroute:haiku-worker') => s.hook('PreToolUse', { tool_name: 'Edit', tool_input: { file_path: 'x.js' }, agent_id, agent_type });
  await edit('a1');
  for (const r of [await edit('a2'), await edit('g', 'general-purpose')]) assert.match(r.json.hookSpecificOutput.permissionDecisionReason, /shell/);
});
