import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { classify } from '../plugins/autoroute/lib/classify.mjs';
import { fingerprint } from '../plugins/autoroute/lib/circuit.mjs';
import { runCommand } from '../plugins/autoroute/lib/commands.mjs';
import { compressHandoff } from '../plugins/autoroute/lib/compress.mjs';
import { loadConfig, sanitize } from '../plugins/autoroute/lib/config.mjs';
import { handle } from '../plugins/autoroute/lib/handle.mjs';
import { listProfiles } from '../plugins/autoroute/lib/oss.mjs';
import { Session } from '../plugins/autoroute/lib/state.mjs';
import { checkFailed } from '../plugins/autoroute/lib/stuck.mjs';

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'autoroute-'));
const start = (model) => {
  const dir = temp();
  const run = (e) => handle({ session_id: 's', cwd: process.cwd(), ...e }, dir);
  run({ hook_event_name: 'SessionStart', model });
  const ask = (prompt) => run({ hook_event_name: 'UserPromptSubmit', prompt })?.hookSpecificOutput?.additionalContext ?? '';
  return { dir, run, ask };
};

test('circuit: progress and different failures are not the same output', () => {
  const print = (out) => fingerprint('npm test', out);
  const pre = 'ok passing test line\n'.repeat(40);
  assert.notEqual(print('10 failed'), print('2 failed'));
  assert.notEqual(print(pre + '1 failed: login'), print(pre + '1 failed: payment'));
  assert.equal(print('1 failed: login (12ms)'), print('1 failed: login (40ms)'));
});

test('handoff keeps what was tried', () => {
  const report = 'I tried clearing the cache; it did not help.\n' + 'Cause is probably event order.\n'.repeat(30) + 'error: x\nAUTOROUTE_STATUS: escalate - unclear';
  assert.match(compressHandoff(report), /tried clearing the cache/);
  assert.match(compressHandoff(report), /error: x/);
});

test('author is not a security risk, auth is', () => {
  const risk = (p) => classify(p, sanitize({})).dimensions.risk;
  assert.equal(risk('change the author name in the footer'), 0);
  for (const word of ['auth', 'oauth', 'authentication', 'authorization']) assert.ok(risk(`fix the ${word} bug`) > 0, word);
});

test('disabling the only tool leaves the others off', () => {
  const dir = temp();
  const session = new Session(dir, 's');
  runCommand('tools', 'enable crawl4ai', dir, session);
  runCommand('tools', 'disable crawl4ai', dir, session);
  assert.deepEqual(listProfiles(loadConfig(dir).config).filter((p) => p.enabled), []);
});

test('stats claim no savings: a background worker reports no tokens', async () => {
  const { dir, run, ask } = start('claude-opus-5');
  ask('add tests to every module in src');
  const call = { tool_name: 'Agent', tool_use_id: 'u1', tool_input: { subagent_type: 'autoroute:haiku-worker', prompt: 'x' } };
  run({ hook_event_name: 'PreToolUse', ...call });
  run({ hook_event_name: 'PostToolUse', ...call, tool_response: { agentId: 'a1', status: 'async_launched' } });
  const text = runCommand('stats', '', dir, new Session(dir, 's'));
  assert.match(text, /Tasks seen: +1/);
  assert.match(text, /Tokens: +not reported/);
  assert.doesNotMatch(text, /saved|savings|cost index/i);
});

test('bump and log reading are not misread', () => {
  const signals = (p) => classify(p, sanitize({})).signals;
  assert.ok(!signals('fix the bump animation on the car').includes('version bump'));
  assert.ok(signals('bump lodash to 4.17.21').includes('version bump'));
  assert.equal(checkFailed('cat build.log', '3 errors', false), null);
  assert.equal(checkFailed('cd app && cat build.log | grep error', '3 errors', false), null);
  assert.equal(checkFailed('npm test | tail -5', '3 failed', false), true);
});

test('circuit: shifted positions and timestamps are still the same failure', () => {
  const same = (a, b) => assert.equal(fingerprint('npm test', a), fingerprint('npm test', b));
  same('src/a.ts(12,5): error TS2345: X', 'src/a.ts(14,9): error TS2345: X');
  same('error at src/a.js:12:5', 'error at src/a.js:14:2');
  same('error on line 12', 'error on line 30');
  same('  12:5  error  no-unused-vars', '  14:1  error  no-unused-vars');
  same('npm error log: /x/2026-12-28T10_00_00_000Z-debug-0.log', 'npm error log: /x/2026-12-28T11_22_33_456Z-debug-0.log');
  assert.notEqual(fingerprint('npm test', 'a.ts(1,1): error TS2345: X'), fingerprint('npm test', 'a.ts(1,1): error TS2322: Y'));
});

test('auth identifiers are a risk, authors are not', () => {
  const risk = (p) => classify(p, sanitize({})).dimensions.risk;
  for (const word of ['AuthProvider', 'authMiddleware', 'auth_token', 'authorisation', 'oauth2']) assert.ok(risk(`fix the ${word} bug`) > 0, word);
  for (const word of ['author', 'authors', 'authority']) assert.equal(risk(`change the ${word} text`), 0, word);
});

test('handoff keeps a cause stated further down', () => {
  const report = 'Tried a fix.\n' + 'Looked around.\n'.repeat(80) + 'Cause: the event order.\n' + 'More notes.\n'.repeat(20) + 'AUTOROUTE_STATUS: escalate - unclear';
  assert.match(compressHandoff(report), /Cause: the event order/);
});
