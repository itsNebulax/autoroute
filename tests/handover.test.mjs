import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.mjs';
import { classify } from '../plugins/autoroute/lib/classify.mjs';
import { sanitize } from '../plugins/autoroute/lib/config.mjs';
import * as tier from '../plugins/autoroute/lib/tier.mjs';

const model = 'claude-haiku-5-5';
const sorted = (prompt, main, delegate = 'tier') => tier.fastRoute(prompt, { delegate }, main).note?.match(/autoroute:(\w+)-worker/)?.[1] ?? 'stays';
const at = async (t, name) => {
  const s = sandbox(t);
  await s.hook('PostModelSwitch', { to_model: name });
  return s;
};

test('a failed command reports its output as error: the breaker and the advisor log read it', async (t) => {
  const s = await at(t, model);
  let hint = '';
  for (let i = 0; i < 3; i++) {
    for (const event of ['PreToolUse', 'PostToolUse']) await s.hook(event, { tool_name: 'Edit', model, tool_input: { file_path: 'a.js' } });
    hint ||= s.ctx(await s.hook('PostToolUseFailure', { tool_name: 'Bash', model, tool_input: { command: 'npm test' }, error: 'Exit code 1\nnot ok 1 - adds two numbers', is_interrupt: false }));
  }
  assert.match(hint, /same check output/);
  await s.call('opus-advisor', 'why?', { model });
  assert.match(s.ctx(await s.start('adv', 'opus-advisor')), /adds two numbers/);
});

test('a check the user interrupted is neither a failure nor a pass', async (t) => {
  const s = await at(t, model);
  let hint = '';
  for (let i = 0; i < 4; i++) {
    for (const event of ['PreToolUse', 'PostToolUse']) await s.hook(event, { tool_name: 'Edit', model, tool_input: { file_path: 'a.js' } });
    await s.hook('PostToolUseFailure', { tool_name: 'Bash', model, tool_input: { command: 'npm test' }, error: '', is_interrupt: true });
    hint ||= s.ctx(await s.hook('PostToolUse', { tool_name: 'Bash', model, tool_input: { command: 'npm test' }, tool_response: { stdout: 'ℹ fail 2' } }));
  }
  assert.match(hint, /4 rounds/);
});

test('a large job never goes to a pricier model, except interface and 3D work', () => {
  const jobs = ['add tests and input validation to every module in src', 'add JSDoc to all components', 'convert all of the class components to hooks', 'add tests for every page'];
  for (const p of jobs) for (const [main, want] of [['haiku', 'stays'], ['sonnet', 'stays'], ['opus', 'haiku'], ['fable', 'haiku']]) assert.equal(sorted(p, main), want, `${main}: ${p}`);
  for (const p of ['do this:\n- fix the header\n- change the color\n- bump the version', 'do this:\n- fix the header\n- change the button color\n- bump the version\n- fix a typo\n- rename a to b']) assert.equal(sorted(p, 'haiku'), 'stays', p);
  assert.equal(sorted('redesign every screen of the shop ui', 'haiku'), 'sonnet');
  assert.equal(sorted('redesign every checkout page', 'haiku'), 'sonnet', 'a stronger model may take risky work');
  assert.equal(sorted('animate every enemy', 'haiku'), 'opus');
});

test('large work that can destroy something is not handed to a cheaper model', async (t) => {
  const s = await at(t, 'claude-opus-5-6');
  for (const delegate of ['big', 'tier']) {
    await s.command('config', `set delegate ${delegate}`);
    for (const p of ['migrate all models to the new production database schema', 'change the password check in every endpoint', 'redesign every checkout page', `add tests to every module. ${'Keep the style. '.repeat(400)} It runs on the production database. ${'Keep the style. '.repeat(400)}`]) assert.equal((await s.prompt(p)).out, '', p);
  }
});

test('one command over many files is not a large job, a change to each file is', () => {
  const big = (p) => classify(p, sanitize({})).big;
  for (const p of ['run the tests for all packages', 'check all files for console.log and remove them', 'list all routes', 'update all packages', 'run the tests for all packages, make sure they pass', 'run the tests for all packages and fix what fails']) assert.ok(!big(p), p);
  for (const p of ['review every module in src', 'add tests to every module']) assert.ok(big(p), p);
});

test('writing about something hard, a common parser and a file name are not hard work', () => {
  for (const p of ['write the README for the physics engine', 'build a parser for csv', 'write a json parser', 'update the architecture doc', 'change the shader file name in the import']) assert.equal(sorted(p, 'haiku'), 'stays', p);
  for (const p of ['write a parser for our query language', 'update the readme and rewrite the backend in go', 'update the docs and build a physics engine', 'build a physics engine and write the docs for it', 'fix the race condition and update the docs', 'import the 3d model and animate it']) assert.equal(sorted(p, 'haiku'), 'opus', p);
});

test('a log pasted without a mark is not the request', () => {
  const styles = [
    (i) => `- 2026-12-29 10:00:${10 + i} ERROR worker ${i} deadlock in src/file${i}.js`,
    (i) => `${i + 1}. [ERROR] physics engine: race condition in src/file${i}.js`,
    (i) => (i % 2 ? `    at run (src/file${i}.js:${i}:3)` : `TypeError: deadlock ${i}\n  while loading the shader`),
  ];
  for (const line of styles) {
    const log = Array.from({ length: 40 }, (_, i) => line(i)).join('\n');
    for (const p of [`${log}\nwhat is wrong?`, `what is wrong?\n\n${log}`, `${log}\n\nwhat is wrong?`]) assert.equal(sorted(p, 'haiku'), 'stays', p.slice(0, 80));
    assert.equal(sorted(`${log}\nanimate the door`, 'haiku'), 'opus', 'the request itself still counts');
  }
  const list = 'fix these:\n- src/a.js:12 null check\n- src/b.js:3 typo\n- error on login\n- slow page\n- wrong total';
  assert.equal(classify(list, sanitize({})).items, 5, 'a list of bugs is still a list');
});

test('the row names who really does the work', async (t) => {
  const row = async (name, prompt, ...settings) => {
    const s = await at(t, `claude-${name}-5`);
    for (const x of settings) await s.command('config', `set ${x}`);
    return tier.whoDoes(s.ctx(await s.prompt(prompt)), name);
  };
  const big = 'add tests to every module in src';
  assert.equal(await row('opus', 'add a login page'), 'Opus, this session');
  assert.equal(await row('opus', big), 'Haiku for a large job');
  assert.equal(await row('haiku', big), 'Haiku, this session');
  assert.equal(await row('haiku', 'fix the race condition in save()'), 'Haiku, this session', 'tried here first');
  assert.equal(await row('haiku', 'fix the race condition in save()', 'mode performance'), 'Opus');
  assert.equal(await row('haiku', 'fix the race condition in save()', 'delegate tier'), 'Opus for a hard task');
  assert.equal(await row('haiku', 'animate the door', 'delegate tier'), 'Opus for 3D or animation');
  assert.equal(await row('haiku', 'route:sonnet add a page'), 'Sonnet (your pick)');
  assert.equal(await row('opus', 'route:opus add a page'), 'Opus, this session');
  assert.equal(await row('haiku', 'add a page', 'pin fable'), 'Fable (your pick)');
  assert.equal(tier.whoDoes(null, null), 'this session');
});

test('sorting stays under a millisecond, with a pasted log too', () => {
  const log = Array.from({ length: 40 }, (_, i) => `- 2026-12-29 10:00:${10 + i} ERROR worker ${i} failed in src/file${i}.js`).join('\n');
  for (const p of ['add tests to every module in src', `${log}\nwhat is wrong?`]) {
    const times = Array.from({ length: 300 }, () => {
      const start = performance.now();
      tier.fastRoute(p, { delegate: 'tier' }, 'haiku');
      return performance.now() - start;
    }).sort((a, b) => a - b);
    assert.ok(times[150] < 1, `${times[150]} ms`);
  }
});

test('an edit is guarded by the worker that is running, whatever type is reported', async (t) => {
  const s = sandbox(t);
  await s.call('haiku-worker', 'x');
  await s.start('a1', 'haiku-worker');
  const edit = (agent_id) => s.hook('PreToolUse', { tool_name: 'Edit', tool_input: { file_path: 'x.js' }, agent_id });
  assert.equal((await edit('a1')).out, '');
  assert.equal((await edit('a1')).out, '', 'not refused over its own claim');
  assert.match(s.ctx(await edit(undefined)), /still running/);
  assert.equal((await edit('other')).json.hookSpecificOutput.permissionDecision, 'deny');
});
