import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.mjs';
import { failedBefore, fastRoute } from '../plugins/autoroute/lib/tier.mjs';

const sorted = (prompt, main) => fastRoute(prompt, { delegate: 'tier' }, main).note?.match(/autoroute:(\w+)-worker/)?.[1] ?? 'stays';

test('a small edit stays on Haiku, whatever the page is about', () => {
  for (const p of [
    'update the text on the architecture page', 'hide the ragdoll button', 'rename the race condition test', 'fix the typo in the deadlock error message',
    'add a tooltip about memory leaks', 'make the 3d viewer page title bigger', 'move the ragdoll button to the left', 'remove the text "still broken" from the banner',
  ]) assert.equal(sorted(p, 'haiku'), 'stays', p);
  for (const p of [
    'fix the memory leak in the button component', 'fix the message queue deadlock', 'make the save button thread-safe', 'fix the button that causes a race condition',
    'hide the button and fix the race condition in save()', 'make a 3d button', 'add an animated title in blender', 'update the title and animate the door',
  ]) assert.equal(sorted(p, 'haiku'), 'opus', p);
});

test('one file stays on Opus, many files go to Haiku', () => {
  for (const p of [
    'add a comment to each function', 'add jsdoc to all functions in this file', 'document every function in api.js', 'document every function in src/api.js', 'add types to every class in the file',
    'port the 3 scripts to node', 'port the python 3.12 scripts to node', 'add tests for the 404 page', 'make all tests pass', 'update all tests to pass', 'fix 12 failing tests', 'go through all files and tell me what they do',
  ]) assert.equal(sorted(p, 'opus'), 'stays', p);
  for (const p of [
    'go through each file in src and add jsdoc', 'port the 40 python scripts to node', 'convert the 25 sql queries in db/ to prisma', 'update all tests to vitest',
    'add docs to 30 endpoints', 'document every function in src/api', 'add a comment to each function in every file',
  ]) assert.equal(sorted(p, 'opus'), 'haiku', p);
});

test('a feature that mentions a failure is not a complaint', () => {
  for (const p of ['remove the text "still broken" from the banner', 'add a retry when the upload still fails after 3 tries', 'log a warning if the error persists', 'I tried several libraries and like zod', 'same thing, but for the footer']) assert.equal(failedBefore(p), false, p);
  for (const p of ['nope same thing', 'error persists', 'it broke again', 'when I reload it still crashes', 'I tried several fixes']) assert.equal(failedBefore(p), true, p);
});

test('what the user says still fails counts as hard with a worker for every task', async (t) => {
  const s = sandbox(t);
  await s.command('config', 'set delegate always');
  await s.hook('PostModelSwitch', { to_model: 'claude-haiku-5-5' });
  assert.match(s.ctx(await s.prompt('it is still broken')), /opus-worker/);
});

test('an explicit route knows 3D work too', async (t) => {
  const s = sandbox(t);
  await s.command('config', 'set delegate tier');
  await s.hook('PostModelSwitch', { to_model: 'claude-haiku-5-5' });
  assert.match(s.ctx(await s.prompt('/autoroute:route animate the door')), /heavy task.*opus-worker/);
  assert.match(s.ctx(await s.prompt('/autoroute:route add a login page')), /sonnet-worker/);
});
