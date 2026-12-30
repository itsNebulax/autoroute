import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.mjs';
import { failedBefore, fastRoute } from '../plugins/autoroute/lib/tier.mjs';
import { checkFailed, isTestFile } from '../plugins/autoroute/lib/stuck.mjs';

const toOpus = (p) => fastRoute(p, { delegate: 'tier' }, 'sonnet').note ?? '';

test('ordinary messages that mention render or blender stay', () => {
  for (const p of ['fix the typo in the render function', 'the page renders twice, fix it', 'add a link to the Blender docs in the README']) assert.doesNotMatch(toOpus(p), /opus/, p);
  for (const p of ['render the scene', 'animate the door', 'make a 3d model of a chair']) assert.match(toOpus(p), /opus/, p);
});

test('"does not work yet" is not a retry', () => {
  assert.equal(failedBefore('the export does not work yet, can you implement it?'), false);
  assert.equal(failedBefore('that did not fix it either'), true);
});

test('a silent successful check counts as passed', () => {
  assert.equal(checkFailed('npx tsc --noEmit', '', false), false);
  assert.equal(checkFailed('npm test | grep nothing', '', false), null);
});

test('only real test files are test files', () => {
  for (const f of ['test/a.js', 'src/a.test.ts', 'tests/test_x.py', 'x.spec.js', '__tests__/a.js']) assert.ok(isTestFile(f), f);
  for (const f of ['src/spec-parser.js', 'ab-test-service/index.js', 'src/latest.js']) assert.ok(!isTestFile(f), f);
});

test('a project under a folder named test is still watched', async (t) => {
  const s = sandbox(t);
  const cwd = path.join(s.dir, 'test', 'app');
  fs.mkdirSync(cwd, { recursive: true });
  const model = 'claude-haiku-5-5';
  let hint = '';
  for (let i = 0; i < 4; i++) {
    await s.hook('PostToolUse', { cwd, tool_name: 'Edit', model, tool_input: { file_path: path.join(cwd, 'a.js') } });
    hint ||= s.ctx(await s.hook('PostToolUse', { cwd, tool_name: 'Bash', model, tool_input: { command: 'npm test' }, tool_response: { stdout: 'ℹ fail 2' } }));
  }
  assert.match(hint, /opus-advisor/);
});

test('session start leaves a mark the in-app part can find the data folder by', async (t) => {
  const s = sandbox(t);
  await s.hook('SessionStart', { source: 'startup' });
  assert.ok(fs.existsSync(path.join(s.dir, 'sessions', 's1', 'meta', 'here.json')));
});
