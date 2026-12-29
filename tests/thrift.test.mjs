import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.mjs';
import { classify } from '../plugins/autoroute/lib/classify.mjs';
import { sanitize } from '../plugins/autoroute/lib/config.mjs';
import { FAILED_BEFORE, fastRoute } from '../plugins/autoroute/lib/tier.mjs';

const model = 'claude-haiku-5-5';
const OPUS = 'claude-opus-5-6';
const at = async (t, name) => {
  const s = sandbox(t);
  await s.hook('PostModelSwitch', { to_model: name });
  return s;
};
const sorted = (prompt, main) => fastRoute(prompt, { delegate: 'tier' }, main).note?.match(/autoroute:(\w+)-worker/)?.[1] ?? 'stays';
/** Runs [command, output, edit first?] steps and returns the number of the step that gave a hint, 0 for none. */
const hintAt = async (t, steps, s = sandbox(t)) => {
  for (const [i, [run, stdout, edited = false]] of steps.entries()) {
    const command = edited ? `${run} | tail` : run; // a pipe hides the exit code
    if (edited) await s.hook('PostToolUse', { tool_name: 'Edit', model, tool_input: { file_path: 'a.js' } });
    if (s.ctx(await s.hook('PostToolUse', { tool_name: 'Bash', model, tool_input: { command }, tool_response: { stdout } }))) return i + 1;
  }
  return 0;
};
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test('healthy work is not stuck', async (t) => {
  assert.equal(await hintAt(t, times(12, (i) => [`python q${i}.py`, `rows: ${i * 7}`])), 0, 'queries with new answers');
  assert.equal(await hintAt(t, times(12, () => ['python load.py', ''])), 0, 'silence');
  for (const command of ['npm install', 'npm ls', 'npx prettier --write src', 'prettier --check .', 'npm i -D vitest', 'pnpm add zod']) assert.equal(await hintAt(t, times(12, () => [command, 'up to date'])), 0, command);
  assert.equal(await hintAt(t, [40, 33, 26, 19, 11, 4].map((n) => ['npm test', `${n} failed`, true])), 0, 'fewer failures each time');
  assert.equal(await hintAt(t, [['npm test a', '1 failed', true], ...[40, 33, 26, 19, 11].map((n) => ['npm test', `${n} failed`, true])]), 0, 'a smaller check first');
  assert.equal(await hintAt(t, ['a', 'b', 'c', 'd', 'e'].map((x, i) => ['npx tsc --noEmit', `src/${x}.ts(3,1): error TS230${i}: Cannot find name '${x}'.`, true])), 0, 'a new error each time');
});

test('no progress is still noticed', async (t) => {
  assert.equal(await hintAt(t, times(12, () => ['python q1.py', 'nothing'])), 9, 'the same output');
  assert.equal(await hintAt(t, times(12, () => ['npm install && node q.js', 'nothing'])), 9, 'a chore does not hide a run');
  assert.equal(await hintAt(t, times(8, (i) => ['npm test', `${1 + (i % 2)} failed`, true])), 4, 'back and forth');
  assert.equal(await hintAt(t, times(8, (i) => ['npm test', `TypeError: ${i % 2 ? 'foo' : 'bar'} is not a function\n1 failed`, true])), 5, 'two errors in turn');
  assert.equal(await hintAt(t, times(8, (i) => ['npm test', `expected 10, received ${i}.5\n1 failed`, true])), 4, 'another wrong number');
  assert.equal(await hintAt(t, times(8, (i) => ['npm test', `Expected: "foo"\nReceived: "${'bar'.repeat(i + 1)}"\n1 failed`, true])), 4, 'another wrong text');
});

test('a long search for a fix is noticed, though every script prints something new', async (t) => {
  const search = times(12, (i) => [`node -e "try(${i})"`, `found ${i}`]);
  const s = sandbox(t);
  await s.prompt('Find the formula and make "node test.mjs" pass.');
  assert.equal(await hintAt(t, search, s), 9);
  const other = sandbox(t);
  await other.prompt('show me what is in the sales data');
  assert.equal(await hintAt(t, search, other), 0, 'looking around');
});

test('a passing check makes room for a second problem in the same message', async (t) => {
  const s = sandbox(t);
  const fail = times(4, () => ['npm test', 'ℹ fail 2', true]);
  assert.equal(await hintAt(t, fail, s), 4);
  assert.equal(await hintAt(t, fail, s), 0, 'said once');
  assert.equal(await hintAt(t, [['npm test', 'ℹ fail 0', true], ...fail], s), 5);
});

test('"still broken" after a diagnosis and a passing check goes to the worker', async (t) => {
  const s = await at(t, model);
  await hintAt(t, times(4, () => ['npm test', 'ℹ fail 2', true]), s);
  await s.call('opus-advisor', 'why?', { model });
  await hintAt(t, [['npm test', 'ℹ fail 0', true]], s);
  assert.match(s.ctx(await s.prompt('it is still broken')), /after a diagnosis.*opus-worker/);
});

test('a small edit stays, whatever it is about', () => {
  for (const p of ['change animationDuration to 300', 'add the vfx folder to gitignore', 'fix failing test in animation.test.js', 'remove the race condition comment', 'remove the comment about the race condition', 'the architecture doc link is dead, fix it']) assert.equal(sorted(p, 'sonnet'), 'stays', p);
  for (const p of ['change the character model to 3d', 'change the walk animation to 12 frames', 'animate the enemy and set its speed to 3', 'fix the walk animation in walk.js', 'quick fix for the race condition in save()', 'remove the comments and fix the race condition']) assert.equal(sorted(p, 'sonnet'), 'opus', p);
});

test('interface work only moves up, and work that needs judgement stays', async (t) => {
  const judged = ['Redesign all screens', 'audit every endpoint for sql injection', 'review all files for bugs'];
  for (const p of [...judged, 'add a back button to every page']) for (const main of ['opus', 'fable']) assert.equal(sorted(p, main), 'stays', `${main}: ${p}`);
  assert.equal(sorted('Redesign all screens', 'haiku'), 'sonnet');
  const s = await at(t, OPUS);
  for (const p of judged) assert.equal(s.ctx(await s.prompt(p)), '', p);
  assert.match(s.ctx(await s.prompt('add tests to every module in src')), /haiku-worker/);
});

test('a large job is substantial, not only long', () => {
  const big = (p) => classify(p, sanitize({})).big;
  const files = 'a.ts, b.ts, c.ts, d.ts and e.ts';
  for (const p of ['do these:\n- fix header\n- fix footer\n- add logo\n- bump version\n- update title', `replace the lodash import with lodash-es in ${files}`, `change the import of moment to dayjs in ${files}`]) assert.ok(!big(p), p);
  for (const p of [`add input validation to ${files}`, `change the import of moment to dayjs and add tests in ${files}`]) assert.ok(big(p), p);
});

test('short ways of saying it still fails reach the session', async (t) => {
  const said = ['that didnt work', 'doesnt work', 'that didn’t work', 'not fixed', 'nope same error', 'stil broken', 'geht immer noch nicht', 'funktioniert nicht', 'it is still not fixed', 'the login still does not work'];
  for (const p of said) {
    const s = await at(t, model);
    assert.match(s.ctx(await s.prompt(p)), /did not work/, p);
    assert.equal(fastRoute(p, {}, 'haiku').wait, true, p);
    const strong = await at(t, OPUS);
    assert.equal((await strong.prompt(p)).out, '', 'no cheap-model tip');
  }
  for (const p of ['it does not work yet, can you implement it?', 'make the header not fixed', 'same error message for both forms', 'es geht nicht um die Farbe', 'das geht noch nicht, bitte einbauen']) assert.doesNotMatch(p, FAILED_BEFORE, p);
});

test('a pinned cheaper model gets large jobs only, and the user is told why', async (t) => {
  const s = await at(t, OPUS);
  await s.command('config', 'set pin haiku');
  const first = await s.prompt('fix the typo in README');
  assert.equal(s.ctx(first), '');
  assert.match(first.json.systemMessage, /\/model haiku/);
  assert.equal((await s.prompt('fix the typo in LICENSE')).out, '', 'told once');
  assert.equal(fastRoute('fix the typo in README', { pin: 'haiku' }, 'opus').wait, false);
  assert.match(s.ctx(await s.prompt('add tests to every module in src')), /haiku-worker/);
  assert.match(s.ctx(await s.prompt('route:haiku fix the typo in README')), /haiku-worker/, 'asked for by name');
  await s.command('config', 'set pin opus');
  await s.hook('PostModelSwitch', { to_model: model });
  assert.match(s.ctx(await s.prompt('add a login page')), /opus-worker/);
});
