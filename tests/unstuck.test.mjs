import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.mjs';

const model = 'claude-haiku-5-5';
const session = (s) => ({
  edit: (file_path = 'a.js', extra = {}) => s.hook('PostToolUse', { tool_name: 'Edit', model, tool_input: { file_path }, ...extra }),
  check: async (stdout, command = 'npm test 2>&1 | tail -20', extra = {}) => s.ctx(await s.hook('PostToolUse', { tool_name: 'Bash', model, tool_input: { command }, tool_response: { stdout, stderr: '' }, ...extra })),
});
const stuck = async ({ edit, check }, out = 'ℹ fail 2', rounds = 4, command) => {
  let hint = '';
  for (let i = 0; i < rounds; i++) {
    await edit();
    hint ||= await check(out, command);
  }
  return hint;
};

describe('unstuck', () => {
  test('a stuck session is sent to the read-only advisor, then to the worker', async (t) => {
    const s = sandbox(t);
    assert.match(await stuck(session(s)), /autoroute:opus-advisor/);
    assert.equal((await s.call('opus-advisor', 'why?')).denied, undefined);
    assert.match(await stuck(session(s)), /autoroute:opus-worker/);
  });

  test('the advisor gets the log of what was tried', async (t) => {
    const s = sandbox(t);
    await stuck(session(s), 'not ok 1 - adds two numbers\n1 failed', 2);
    await s.call('opus-advisor', 'why?');
    const given = s.ctx(await s.start('adv', 'opus-advisor'));
    assert.match(given, /a\.js/);
    assert.match(given, /adds two numbers/);
  });

  test('an advisor that cannot settle it hands over to the Opus worker', async (t) => {
    const s = sandbox(t);
    await s.run('opus-advisor', 'why?', 'adv', 'Not clear.\nAUTOROUTE_STATUS: escalate - needs running code');
    await s.hook('PostModelSwitch', { to_model: model });
    const next = await s.prompt('<task-notification><task-id>adv</task-id><status>completed</status>AUTOROUTE_STATUS: escalate - needs running code</task-notification>');
    assert.match(s.ctx(next), /autoroute:opus-worker.*from=adv/);
    const call = await s.call('opus-worker', '[autoroute task=fix from=adv]\nfix');
    assert.equal(call.denied, undefined);
    assert.match(s.ctx(await s.start('op', 'opus-worker')), /needs running code/);
  });

  test('"still broken" keeps the log and does not repeat the diagnosis', async (t) => {
    const s = sandbox(t);
    await s.hook('PostModelSwitch', { to_model: model });
    await stuck(session(s), 'not ok 1 - adds two numbers', 2);
    await s.call('opus-advisor', 'why?', { model });
    assert.match(s.ctx(await s.prompt('it is still broken')), /opus-worker now/);
    await s.call('opus-worker', 'fix', { model });
    await stuck(session(s), 'x', 0);
    assert.match(s.ctx(await s.start('op', 'opus-worker')), /adds two numbers/);
  });

  test('a count alone does not trip the breaker, a repeated error does', async (t) => {
    assert.equal(await stuck(session(sandbox(t)), '1 failed', 3), '');
    assert.equal(await stuck(session(sandbox(t)), "TypeError: x is not a function\n1 failed", 2), '', 'twice can be a planned change in progress');
    assert.match(await stuck(session(sandbox(t)), "TypeError: x is not a function\n1 failed", 3), /same check output.* 3 rounds/);
  });

  test('a taken port or a dead network does not trip the breaker', async (t) => {
    for (const line of ['Error: listen EADDRINUSE: address already in use :::3000', 'Error: connect ECONNREFUSED 127.0.0.1:5432']) assert.equal(await stuck(session(sandbox(t)), `${line}\n1 failed`, 3), '', line);
  });

  test('an error a successful command only printed is no failure', async (t) => {
    for (const command of ['npm run build', 'python app.py']) assert.equal(await stuck(session(sandbox(t)), 'Error: cache is cold: rebuilding\n3 errors ignored', 5, command), '', command);
  });

  test('a stuck cheap worker is told to escalate', async (t) => {
    const s = sandbox(t);
    await s.run('haiku-worker', 'x', 'w0', 'AUTOROUTE_STATUS: done');
    await s.call('haiku-worker', 'fix it');
    await s.start('w1', 'haiku-worker');
    const me = { agent_id: 'w1', agent_type: 'autoroute:haiku-worker' };
    const w = session(s);
    let hint = '';
    for (let i = 0; i < 4; i++) {
      await w.edit('a.js', me);
      hint ||= await w.check('ℹ fail 2', 'npm test', me);
    }
    assert.match(hint, /AUTOROUTE_STATUS: escalate/);
  });

  test('edits made in the shell count as attempts', async (t) => {
    const w = session(sandbox(t));
    let hint = '';
    for (let i = 0; i < 4; i++) {
      await w.check('', "sed -i 's/a/b/' src/a.js");
      hint ||= await w.check('ℹ fail 2');
    }
    assert.match(hint, /4 rounds/);
  });

  test('scratch scripts written outside the project do not hide a long search', async (t) => {
    const w = session(sandbox(t));
    let hint = '';
    for (const command of ['cat > /tmp/search.mjs <<X\nX\nnode /tmp/search.mjs', 'cd /c/Users/Public/scratch && cat > lin.mjs <<X\nX\nnode lin.mjs', 'cat > C:/Users/Public/poly.mjs <<X\nX\nnode C:/Users/Public/poly.mjs', "cd /tmp/analysis && sed -i 's/a/b/' s.mjs && node s.mjs"]) {
      for (let i = 0; i < 4; i++) hint ||= await w.check('nothing', command);
    }
    assert.match(hint, /9 script runs in a row/);
  });

  test('a crashing script counts as a failed check', async (t) => {
    assert.match(await stuck(session(sandbox(t)), 'Traceback (most recent call last):\n  boom', 4, 'python app.py | tail'), /opus-advisor/);
  });
});

describe('cheaper', () => {
  test('no lookup note is added to the context', async (t) => {
    const s = sandbox(t);
    assert.equal(s.ctx(await s.prompt('git status and show me the diff')), '');
  });

  test('the model tip is for the user only, and shown once', async (t) => {
    const s = sandbox(t);
    await s.hook('PostModelSwitch', { to_model: 'claude-opus-5-6' });
    const first = await s.prompt('add a login page');
    assert.match(first.json.systemMessage, /\/model haiku/);
    assert.equal(s.ctx(first), '');
    assert.equal((await s.prompt('add a logout page')).out, '');
    const cheap = sandbox(t);
    await cheap.hook('PostModelSwitch', { to_model: model });
    assert.equal((await cheap.prompt('add a login page')).out, '');
  });
});
