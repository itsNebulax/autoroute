import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.mjs';
import { FAILED_BEFORE } from '../plugins/autoroute/lib/tier.mjs';

const haiku = async (t, model = 'claude-haiku-5-5') => {
  const s = sandbox(t);
  await s.hook('PostModelSwitch', { to_model: model });
  return s;
};

test('common ways of saying a fix failed are noticed', () => {
  for (const p of ["that didn't work, same error", 'same error again', 'you broke it', 'still the same problem']) assert.match(p, FAILED_BEFORE, p);
  for (const p of ['show the same error message to all users', 'add a page that still works without javascript']) assert.doesNotMatch(p, FAILED_BEFORE, p);
});

test('with nothing tried yet, one fix comes before the advisor', async (t) => {
  const s = await haiku(t);
  const note = s.ctx(await s.prompt("it's still broken: npm test fails, please fix it"));
  assert.match(note, /one careful fix.*opus-advisor/);
  assert.doesNotMatch(note, /the user wants/);
});

test('after recorded failures the advisor comes first', async (t) => {
  const s = await haiku(t);
  await s.hook('PostToolUse', { tool_name: 'Edit', model: 'claude-haiku-5-5', tool_input: { file_path: 'a.js' } });
  await s.hook('PostToolUse', { tool_name: 'Bash', model: 'claude-haiku-5-5', tool_input: { command: 'npm test' }, tool_response: { stdout: 'ℹ fail 2' } });
  assert.match(s.ctx(await s.prompt('that did not fix it either')), /diagnosis from autoroute:opus-advisor before another attempt/);
});

test('no cheap-model tip for risky work', async (t) => {
  for (const p of ['write a migration that drops the legacy_users table in production', 'upgrade the app from React 17 to React 19']) {
    const s = await haiku(t, 'claude-sonnet-5-6');
    assert.equal((await s.prompt(p)).json?.systemMessage, undefined, p);
  }
});

test('the hard-task note names the advisor', async (t) => {
  const s = await haiku(t);
  assert.match(s.ctx(await s.prompt('find and fix the race condition in the pool')), /opus-advisor/);
});
