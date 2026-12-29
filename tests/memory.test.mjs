import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.mjs';
import { classify } from '../plugins/autoroute/lib/classify.mjs';
import { sanitize } from '../plugins/autoroute/lib/config.mjs';
import { FAILED_BEFORE, NEW_TASK } from '../plugins/autoroute/lib/tier.mjs';

const model = 'claude-haiku-5-5';
const OPUS = 'claude-opus-5-6';
const at = async (t, name = model) => {
  const s = sandbox(t);
  await s.hook('PostModelSwitch', { to_model: name });
  s.edit = (file_path = 'a.js') => s.hook('PostToolUse', { tool_name: 'Edit', model: name, tool_input: { file_path } });
  s.check = async (stdout) => s.ctx(await s.hook('PostToolUse', { tool_name: 'Bash', model: name, tool_input: { command: 'npm test | tail' }, tool_response: { stdout } }));
  /** Edits and fails n times; gives the round that brought a hint, and the hint. */
  s.fail = async (n, out = 'ℹ fail 2') => {
    for (let i = 1; i <= n; i++) {
      await s.edit(`${i % 2 ? 'a' : 'b'}.js`);
      const hint = await s.check(typeof out === 'string' ? out : out(i));
      if (hint) return [i, hint];
    }
    return [0, ''];
  };
  return s;
};
const c = (p, mode = 'auto') => classify(p, sanitize({ mode }));

test('risk alone never starts a worker', async (t) => {
  for (const p of ['fix the label on the checkout password field', 'add a show password toggle to the checkout page', 'add a new payment method to checkout with encrypted storage and tests for the page']) {
    for (const mode of ['auto', 'balanced', 'performance']) assert.notEqual(c(p, mode).tier, 'heavy', `${mode}: ${p}`);
    assert.equal((await (await at(t)).prompt(p)).out, '', p);
  }
  assert.equal(c('fix the race condition in the checkout auth').tier, 'heavy');
});

test('what was tried survives every message except a new task', async (t) => {
  for (const [p, round] of [['try again', 1], ['continue', 1], ['tests still fail', 4], ['fix the tests', 1], ['/compact', 1], ['add the missing import and try again', 1], ['now add a logout page', 0], ['make a 3d model of a chair', 0]]) {
    const s = await at(t);
    assert.equal((await s.fail(3))[0], 0);
    await s.prompt(p);
    assert.equal((await s.fail(round || 3))[0], round, p);
  }
  for (const p of ['make it work', 'implement the fix', 'implement it', 'implement your suggestion', 'ok add that guard', 'write a small fix']) assert.doesNotMatch(p, NEW_TASK, p);
});

test('after a diagnosis "ok continue" leads to the worker, not to a second diagnosis', async (t) => {
  const s = await at(t);
  await s.fail(4);
  await s.call('opus-advisor', 'why?', { model });
  await s.prompt('ok continue');
  const [round, hint] = await s.fail(4);
  assert.equal(round, 4);
  assert.match(hint, /after the diagnosis.*opus-worker/);
  await s.call('opus-worker', 'fix', { model });
  await s.prompt('continue');
  assert.equal((await s.fail(3))[0], 0, 'the count starts again once the worker is on it');
});

test('a command that does not fail brings no hint, however stuck the session was', async (t) => {
  const s = await at(t);
  await s.fail(4);
  await s.prompt('explain the config');
  for (const command of ['python show.py', "sed -i 's/a/b/' a.js"]) assert.equal(s.ctx(await s.hook('PostToolUse', { tool_name: 'Bash', model, tool_input: { command }, tool_response: { stdout: 'ok' } })), '', command);
});

test('the hint about repeated runs comes once', async (t) => {
  const s = await at(t);
  let hints = 0;
  for (let i = 0; i < 14; i++) if (s.ctx(await s.hook('PostToolUse', { tool_name: 'Bash', model, tool_input: { command: 'python q.py' }, tool_response: { stdout: 'nothing' } }))) hints++;
  assert.equal(hints, 1);
});

test('only an advisor counts as a diagnosis', async (t) => {
  const s = await at(t);
  await s.fail(1);
  await s.call('opus-worker', 'fix the walk animation', { model });
  assert.match((await s.fail(4))[1], /diagnosis from autoroute:opus-advisor/);
});

test('more ways of saying it still fails', () => {
  for (const p of ['that didnt fix it', 'still nothing', 'no change', 'still the same', "it's still the same.", 'tests still fail', 'klappt immernoch nicht', 'no funciona', 'sigue sin funcionar', 'todavía falla', 'ça ne marche pas', 'ça marche toujours pas']) assert.match(p, FAILED_BEFORE, p);
  for (const p of ['no change needed in the docs', 'still nothing to do?', 'still the same color as before, but bigger', 'add a page that says no funciona']) assert.doesNotMatch(p, FAILED_BEFORE, p);
});

test('more passing checks are progress', async (t) => {
  const old = 'not ok 3 - legacy export';
  assert.equal((await (await at(t)).fail(6, (i) => `${old}\n1 failed, ${39 + i} passed`))[0], 0);
  assert.equal((await (await at(t)).fail(6, `${old}\n1 failed, 40 passed`))[0], 3, 'the same count is not');
});

test('a failure from before any edit is not held against the session, unless it is the job', async (t) => {
  const out = 'not ok 3 - legacy export\n1 failed, 40 passed';
  const run = async (prompt, first = () => {}) => {
    const s = await at(t);
    await s.prompt(prompt);
    await first(s);
    await s.check(out);
    return s;
  };
  const s = await run('add a logout page');
  assert.equal((await s.fail(6, out))[0], 0);
  assert.equal((await s.fail(6, 'not ok 9 - logout\n2 failed, 40 passed'))[0], 3, 'a new failure counts');
  const known = await run('run the tests');
  await known.prompt('add a logout page');
  assert.equal((await known.fail(6, out))[0], 0, 'seen in the message before');
  await known.check('ℹ fail 0');
  assert.equal((await known.fail(6, out))[0], 0, 'another check passed in between');
  assert.equal((await (await run('fix the failing export test')).fail(6, out))[0], 3);
  assert.equal((await (await run('add a logout page', (x) => x.edit('test/logout.test.js'))).fail(6, out))[0], 3, 'a test written first');
});

test('"all" has to be what the edit is about', () => {
  for (const p of [
    'write a script that lists all files over 1mb', 'create a function that returns all models', 'change the api url in all files',
    'add the missing semicolon in a.js, b.js, c.js, d.js and e.js', 'write a script to convert all files to webp', 'write a test for the function that loads all models',
    'add a page that shows all components', 'add tests for all edge cases in parse()', 'check all files for console.log and add tests for the login page',
  ]) assert.ok(!c(p).big, p);
  for (const p of [
    'add tests for all 40 controllers', 'add tests for every handler', 'add type hints to every python script', 'add docs to evry module', 'please convert every page to tailwind', 'update every component to the new api', 'add a loading spinner to every screen', 'update the layout of every page',
    'füge tests zu allen modulen hinzu', 'schreibe Tests für jede Komponente', 'konvertiere alle klassen zu hooks', 'ajoute des tests à tous les modules', 'ajoute des tests pour chaque composant',
  ]) assert.ok(c(p).big, p);
});

test('what must not be touched is not a risk, what must be done is', () => {
  for (const p of ['add tests to every module. Dont delete anything', 'add tests to all modules, do not touch production config', 'add tests to every module without changing the production database']) assert.ok(!c(p).risky, p);
  for (const p of [
    "add tests to every module and don't forget to delete the old ones", "add tests to every module, don't touch the docs and delete the old tests", 'add tests to every module and deploy',
    "add tests to every module, don't change anything except the production data", 'füge tests zu allen modulen hinzu und lösche die alten', 'ajoute des tests à tous les modules et supprime les anciens',
  ]) assert.ok(c(p).risky, p);
});

test('a light job stays in the session, also with a stronger model picked', async (t) => {
  const s = await at(t);
  await s.command('config', 'set pin opus');
  const first = await s.prompt('git status');
  assert.equal(s.ctx(first), '');
  assert.match(first.json.systemMessage, /\/model opus/);
  assert.equal((await s.prompt('fix the typo in the README')).out, '');
  assert.match(s.ctx(await s.prompt('add a login page')), /opus-worker/);
});

test('work that needs judgement gets no cheap-model tip', async (t) => {
  const s = await at(t, OPUS);
  assert.equal((await s.prompt('Audit every module')).out, '');
  assert.match((await s.prompt('add a login page')).json.systemMessage, /\/model haiku/);
});
