import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { normalizePath, overlaps, parseHeader } from '../plugins/autoroute/lib/header.mjs';
import { parseStatus } from '../plugins/autoroute/lib/router.mjs';
import { prune } from '../plugins/autoroute/lib/state.mjs';
import { sandbox } from './helpers.mjs';

// Every test has its own data folder, so they can overlap.
describe('hooks', { concurrency: 4 }, () => {
  test('header parsing', () => {
    const h = parseHeader('[autoroute task=x files=src/a.ts,"my dir/b.ts" from=abc context=d1,d2 why="a [b] c"]\nDo it');
    assert.deepEqual(h, { found: true, task: 'x', why: 'a [b] c', from: 'abc', context: ['d1', 'd2'], files: ['src/a.ts', 'my dir/b.ts'] });
    assert.equal(parseHeader('no header').found, false);
  });

  test('path overlap', () => {
    const n = (f) => normalizePath(f, '/repo', 'linux');
    assert.ok(overlaps(n('src'), n('./src/a.ts')));
    assert.ok(overlaps(n('src/**/*.ts'), n('src/x/a.ts')));
    assert.ok(!overlaps(n('src/a.ts'), n('src/a.tsx')));
    assert.equal(normalizePath('SRC\\a.ts', 'C:\\Repo', 'win32'), 'c:/repo/src/a.ts');
  });

  test('status line parsing takes the last one', () => {
    assert.deepEqual(parseStatus('AUTOROUTE_STATUS: done\n**AUTOROUTE_STATUS: escalate - needs design**')?.status, 'escalate');
    assert.equal(parseStatus('all good'), null);
  });

  test('prompts: estimate, override, and the ones left alone', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set delegate always');
    assert.match(s.ctx(await s.prompt('rename foo to bar in a.js')), /light task.*haiku-worker/);
    assert.match(s.ctx(await s.prompt('route:opus rename foo to bar')), /user selected opus.*opus-worker/);
    for (const p of ['route:off add a page', '/clear', 'what is this?', '<system-thing>add a page</system-thing>']) assert.equal((await s.prompt(p)).out, '', p);
    assert.equal((await s.prompt('add a page', { permission_mode: 'plan' })).out, '');
    await s.command('config', 'set models.heavy fable');
    assert.match(s.ctx(await s.prompt('fix the race condition and the deadlock')), /opus-worker with model "fable"/);
    await s.command('config', 'set pin sonnet');
    assert.match(s.ctx(await s.prompt('fix the race condition')), /selected sonnet/);
  });

  test('prompts that start with a paste, editor context or a path are routed', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set delegate always');
    for (const p of [
      '<pasted_content id="1">\nTypeError: x\n</pasted_content id="1">\nfix this bug in the cart',
      '<ide_opened_file>src/a.ts</ide_opened_file>\n<ide_selection>x</ide_selection>\nadd a login page',
      '/Users/me/app.ts crashes on start, fix it',
    ]) assert.match(s.ctx(await s.prompt(p)), /sonnet-worker/, p);
  });

  test('/autoroute:route uses pins, works while disabled and always gives an estimate', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set pin opus');
    await s.command('disable');
    assert.match(s.ctx(await s.prompt('/autoroute:route rename a to b')), /selected opus/);
    await s.command('config', 'set pin none');
    assert.match(s.ctx(await s.prompt('/autoroute:route the login thing')), /sonnet-worker/);
    assert.equal((await s.prompt('/autoroute:route')).out, '');
  });

  test('slash commands start a new budget, AutoRoute commands do not', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set maxAgentsPerPrompt 1');
    await s.prompt('add a page');
    await s.run('haiku-worker', 'one', 'a1', 'done');
    await s.prompt('/autoroute:status');
    assert.match((await s.call('haiku-worker', 'two')).denied, /already started/);
    await s.prompt('/other:command x');
    assert.equal((await s.call('haiku-worker', 'two')).denied, undefined);
  });

  test('an escalation is not blocked by the worker it replaces', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set maxParallel 1');
    const call = await s.call('haiku-worker', '[autoroute task=bug files=a.js]\nfix');
    await s.start('a1', 'haiku-worker');
    await s.launched(call, 'a1');
    assert.match((await s.call('sonnet-worker', '[autoroute task=bug files=a.js from=a1]\nfix')).denied, /still running/);
    // Auto mode: the report arrives shortly before SubagentStop.
    await s.hook('PostToolUse', { tool_name: 'SubagentHandback', agent_id: 'a1', agent_type: 'autoroute:haiku-worker', tool_input: { message: 'AUTOROUTE_STATUS: escalate - x' } });
    assert.equal((await s.call('sonnet-worker', '[autoroute task=bug files=a.js from=a1]\nfix')).denied, undefined);
  });

  test('a launch shows the model and the reason', async (t) => {
    const s = sandbox(t);
    const r = await s.call('haiku-worker', '[autoroute task=ren why="simple rename"]\nrename');
    assert.equal(r.json.systemMessage, 'AutoRoute → Haiku (haiku-worker): ren · simple rename');
    assert.equal(r.json.hookSpecificOutput, undefined, 'permission stays with the user');
  });

  test('other agents are untouched', async (t) => {
    const s = sandbox(t);
    assert.equal((await s.call('x', 'p', { tool_input: { subagent_type: 'Explore' } })).out, '');
  });

  test('workers cannot delegate', async (t) => {
    const s = sandbox(t);
    assert.match((await s.call('haiku-worker', 'p', { agent_id: 'a', agent_type: 'autoroute:opus-worker' })).denied, /do not delegate/);
    assert.match((await s.call('haiku-worker', 'p', { agent_id: 'a', agent_type: 'general-purpose' })).denied, /only the main/);
  });

  test('parallel limit holds when calls arrive at the same moment', async (t) => {
    const s = sandbox(t);
    s.useProcesses();
    await s.command('config', 'set maxParallel 3');
    const all = await Promise.all(Array.from({ length: 8 }, (_, i) => s.call('haiku-worker', `task ${i}`)));
    const allowed = all.filter((r) => !r.denied);
    assert.equal(allowed.length, 3);
    assert.ok(all.filter((r) => r.denied).every((r) => /already running/.test(r.denied)));
  });

  test('a slot is freed when a worker stops', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set maxParallel 1');
    await s.run('haiku-worker', 'one', 'a1', 'AUTOROUTE_STATUS: done');
    assert.equal((await s.call('haiku-worker', 'two')).denied, undefined);
    assert.match((await s.call('haiku-worker', 'three')).denied, /1 workers are already running/);
  });

  test('duplicate tasks and overlapping files are refused', async (t) => {
    const s = sandbox(t);
    await s.call('haiku-worker', '[autoroute task=a files=src]\nsame text');
    assert.match((await s.call('sonnet-worker', '[autoroute task=b]\nsame  text')).denied, /same task/);
    assert.match((await s.call('sonnet-worker', '[autoroute task=c files=src/x.ts]\nother')).denied, /changing some of these files/);
    assert.equal((await s.call('sonnet-worker', '[autoroute task=d files=lib/x.ts]\nmore')).denied, undefined);
  });

  test('budget per user prompt ignores background reports', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set maxAgentsPerPrompt 2');
    await s.prompt('add a page');
    await s.run('haiku-worker', 'one', 'a1', 'done');
    await s.run('haiku-worker', 'two', 'a2', 'done');
    await s.prompt('<task-notification>\n<task-id>a2</task-id>\n<status>completed</status></task-notification>');
    assert.match((await s.call('haiku-worker', 'three')).denied, /2 workers were already started/);
    await s.prompt('add another page');
    assert.equal((await s.call('haiku-worker', 'three')).denied, undefined);
  });

  test('escalation: hint, forwarded report, upward only, once, capped', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set maxEscalations 1');
    await s.run('haiku-worker', '[autoroute task=bug]\nfix', 'a1', 'Tried X, saw Y.\nAUTOROUTE_STATUS: escalate - unclear cause');
    await s.hook('PostModelSwitch', { to_model: 'claude-haiku-5-5' });
    const hint = s.ctx(await s.prompt('<task-notification>\n<task-id>a1</task-id>\n<status>completed</status>\n<result>AUTOROUTE_STATUS: escalate - unclear cause</result></task-notification>'));
    assert.match(hint, /Next worker: autoroute:sonnet-worker, with from=a1/);

    assert.match((await s.call('haiku-worker', '[autoroute task=bug from=a1]\nagain')).denied, /stronger model/);
    assert.match((await s.call('opus-worker', '[autoroute task=bug from=nope]\nagain')).denied, /not a worker/);
    const up = await s.call('sonnet-worker', '[autoroute task=bug from=a1]\nagain');
    assert.equal(up.denied, undefined);
    assert.match(up.json.systemMessage, /Sonnet.*escalation/);
    assert.match(s.ctx(await s.start('a2', 'sonnet-worker')), /--- agent a1 ---\nTried X, saw Y\./);
    await s.launched(up, 'a2', 'claude-sonnet-5-6');
    await s.stop('a2', 'sonnet-worker', 'AUTOROUTE_STATUS: escalate - design needed');
    assert.match((await s.call('opus-worker', '[autoroute task=bug from=a1]\nx')).denied, /already escalated/);
    assert.match((await s.call('opus-worker', '[autoroute task=bug from=a2]\nx')).denied, /limit of 1/);
    assert.match(s.ctx(await s.prompt('<agent-message from="a2">\nAUTOROUTE_STATUS: escalate - design needed</agent-message>')), /limit of 1 is used up/);
  });

  test('an API error leads to a resume, not an escalation, and frees the slot', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set maxParallel 1');
    const call = await s.call('haiku-worker', 'one');
    await s.start('a1', 'haiku-worker');
    await s.launched(call, 'a1');
    assert.match(s.ctx(await s.prompt('<task-notification>\n<task-id>a1</task-id>\n<status>failed</status></task-notification>')), /error rather than on difficulty/);
    assert.equal((await s.call('haiku-worker', 'two')).denied, undefined);
  });

  test('the launch result may arrive before the start event', async (t) => {
    const s = sandbox(t);
    await s.run('haiku-worker', 'zero', 'a0', 'Finding: Z\nAUTOROUTE_STATUS: done');
    const one = await s.call('haiku-worker', '[autoroute task=one context=a0]\n1');
    await s.call('haiku-worker', '[autoroute task=two]\n2');
    await s.launched(one, 'a1');
    assert.match(s.ctx(await s.start('a1', 'haiku-worker')), /Finding: Z/);
    assert.match(await s.command('status'), /Running now: +one on haiku, two on haiku/);
  });

  test('auto mode delivers the report through SubagentHandback', async (t) => {
    const s = sandbox(t);
    const call = await s.call('haiku-worker', 'one');
    await s.start('a1', 'haiku-worker');
    await s.launched(call, 'a1');
    await s.hook('PostToolUse', { tool_name: 'SubagentHandback', agent_id: 'a1', agent_type: 'autoroute:haiku-worker', tool_input: { message: 'Report.\nAUTOROUTE_STATUS: partial - tests left' } });
    await s.stop('a1', 'haiku-worker', undefined);
    assert.match(await s.command('stats'), /partial 1/);
  });

  test('two workers cannot edit one file', async (t) => {
    const s = sandbox(t);
    s.useProcesses();
    for (const id of ['a1', 'a2']) {
      const call = await s.call('haiku-worker', id);
      await s.start(id, 'haiku-worker');
      await s.launched(call, id);
    }
    const edit = (agent_id, extra = {}) => s.hook('PreToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(s.dir, 'x.js') }, ...(agent_id && { agent_id, agent_type: 'autoroute:haiku-worker' }), ...extra });
    const [r1, r2] = await Promise.all([edit('a1'), edit('a2')]);
    assert.equal([r1, r2].filter((r) => r.json?.hookSpecificOutput.permissionDecision === 'deny').length, 1);
    const winner = r1.json ? 'a2' : 'a1';
    assert.equal((await edit(winner)).out, '', 'the holder keeps editing');
    assert.match(s.ctx(await edit(null)), /still running/, 'the main session is warned');
    assert.equal((await edit('g1', { agent_type: 'general-purpose' })).json.hookSpecificOutput.permissionDecision, 'deny');
    await s.stop(winner, 'haiku-worker', 'AUTOROUTE_STATUS: done');
    assert.equal((await edit(winner === 'a1' ? 'a2' : 'a1')).out, '', 'released after the stop');
  });

  test('stats report only what was measured', async (t) => {
    const s = sandbox(t);
    s.useProcesses();
    assert.match(await s.command('stats'), /No worker runs/);
    await s.run('haiku-worker', 'one', 'a1', 'AUTOROUTE_STATUS: done');
    await s.start('a1', 'haiku-worker'); // resumed: same task, second run
    await s.stop('a1', 'haiku-worker', 'AUTOROUTE_STATUS: done');
    const text = await s.command('stats', 'session');
    assert.match(text, /claude-haiku-5-5 +1 /);
    assert.match(text, /Resumed runs: 1/);
    assert.match(text, /Tokens: +not reported/);

    const call = await s.call('sonnet-worker', 'two');
    await s.hook('PostToolUse', { tool_name: 'Agent', tool_use_id: call.tool_use_id, tool_input: call.tool_input, tool_response: { status: 'completed', agentId: 'a2', resolvedModel: 'claude-sonnet-5-6', totalTokens: 12450, content: [{ type: 'text', text: 'ok' }] } });
    assert.match(await s.command('stats'), /12,450 in the final requests of 1 foreground/);
    assert.match(await s.command('status'), /haiku +last ran as claude-haiku-5-5/);
    assert.match(await s.command('stats', 'reset'), /permanently deletes/);
    assert.match(await s.command('stats'), /claude-haiku-5-5/, 'nothing is deleted without confirm');
    await s.command('stats', 'reset confirm');
    assert.match(await s.command('stats'), /No worker runs/);
  });

  test('a substituted model is reported', async (t) => {
    const s = sandbox(t);
    s.useProcesses();
    const call = await s.call('haiku-worker', 'one');
    assert.match((await s.launched(call, 'a1', 'claude-sonnet-5-6')).json.systemMessage, /haiku was requested, but Claude Code ran claude-sonnet-5-6/);
    assert.match((await s.hook('UserPromptExpansion', { command_name: 'autoroute:status' }, { CLAUDE_CODE_SUBAGENT_MODEL_FORCE: '1' })).json.reason, /routing has no effect/);
  });

  test('bad input never breaks the session', async (t) => {
    const s = sandbox(t);
    s.useProcesses();
    for (const raw of ['', 'not json', '{}', '{"hook_event_name":"PreToolUse","tool_name":"Agent"}', '{"hook_event_name":"UserPromptSubmit"}']) {
      const r = await s.hook('x', raw);
      assert.equal(r.code, 0);
      assert.equal(r.out, '');
    }
    await s.hook('SubagentStart', { session_id: '../../evil', agent_id: '../x', agent_type: 'autoroute:haiku-worker' });
    assert.deepEqual(fs.readdirSync(path.join(s.dir, 'sessions')).filter((n) => n.includes('.')), []);
  });

  test('prune removes only old sessions', (t) => {
    const s = sandbox(t);
    for (const name of ['old', 'new']) fs.mkdirSync(path.join(s.dir, 'sessions', name), { recursive: true });
    const past = new Date(Date.now() - 8 * 86_400_000);
    fs.utimesSync(path.join(s.dir, 'sessions', 'old'), past, past);
    prune(s.dir);
    assert.deepEqual(fs.readdirSync(path.join(s.dir, 'sessions')), ['new']);
  });

  test('a failed or denied launch uses up nothing', async (t) => {
    for (const event of ['PostToolUseFailure', 'PermissionDenied']) {
      const s = sandbox(t);
      await s.command('config', 'set maxAgentsPerPrompt 2');
      await s.prompt('add a page');
      await s.run('haiku-worker', '[autoroute task=a]\nx', 'a1', 'AUTOROUTE_STATUS: escalate - hard');
      const call = await s.call('sonnet-worker', '[autoroute task=a from=a1]\nx');
      await s.hook(event, { tool_name: 'Agent', tool_use_id: call.tool_use_id, tool_input: call.tool_input });
      assert.equal((await s.call('sonnet-worker', '[autoroute task=a from=a1]\nx')).denied, undefined, event);
    }
  });

  test('resuming a session frees slots of workers that died with it, compaction does not', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set maxParallel 1');
    const call = await s.call('haiku-worker', 'one');
    await s.start('a1', 'haiku-worker');
    await s.launched(call, 'a1');
    await s.hook('SessionStart', { source: 'compact' });
    assert.match((await s.call('haiku-worker', 'two')).denied, /already running/);
    await s.hook('SessionStart', { source: 'resume' });
    assert.equal((await s.call('haiku-worker', 'two')).denied, undefined);
  });

  test('several reports in one message are all handled', async (t) => {
    const s = sandbox(t);
    for (const id of ['a1', 'a2']) {
      const call = await s.call('haiku-worker', id);
      await s.start(id, 'haiku-worker');
      await s.launched(call, id);
    }
    const note = (id) => `<task-notification>\n<task-id>${id}</task-id>\n<status>failed</status>\n</task-notification>`;
    const text = s.ctx(await s.prompt(`${note('a1')}\n${note('a2')}`));
    assert.match(text, /agent a1[\s\S]*agent a2/);
    assert.match(await s.command('status'), /Running now: +nothing/);
  });

  test('a resumed worker cannot be escalated until it reports again', async (t) => {
    const s = sandbox(t);
    await s.run('haiku-worker', '[autoroute task=a files=x.js]\nx', 'a1', 'AUTOROUTE_STATUS: partial - rest');
    await new Promise((r) => setTimeout(r, 5));
    await s.start('a1', 'haiku-worker');
    assert.match((await s.call('sonnet-worker', '[autoroute task=b files=x.js from=a1]\ny')).denied, /still running/);
  });

  test('workers of one type starting out of order still get their reports', async (t) => {
    const s = sandbox(t);
    await s.run('haiku-worker', 'zero', 'a0', 'Finding: Z\nAUTOROUTE_STATUS: done');
    await s.call('sonnet-worker', '[autoroute task=needs context=a0]\n1');
    const other = await s.call('sonnet-worker', '[autoroute task=other]\n2');
    await s.start('b2', 'sonnet-worker'); // belongs to the second launch
    await s.launched(other, 'b2');
    assert.match(s.ctx(await s.start('b1', 'sonnet-worker')), /Finding: Z/);
  });

  test('a declared file is reserved before its owner edits it', async (t) => {
    const s = sandbox(t);
    for (const [id, file] of [['a1', 'x.js'], ['a2', 'y.js']]) {
      const call = await s.call('haiku-worker', `[autoroute task=${id} files=${file}]\n${id}`);
      await s.start(id, 'haiku-worker');
      await s.launched(call, id);
    }
    const edit = (agent_id) => s.hook('PreToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(s.dir, 'x.js') }, agent_id, agent_type: 'autoroute:haiku-worker' });
    assert.match((await edit('a2')).json.hookSpecificOutput.permissionDecisionReason, /belongs to agent a1/);
    assert.equal((await edit('a1')).out, '');
  });

  test('a reviewer does not reserve the files it reads', async (t) => {
    const s = sandbox(t);
    await s.call('sonnet-reviewer', '[autoroute task=review files=src]\nreview');
    assert.equal((await s.call('haiku-worker', '[autoroute task=edit files=src/a.js]\nedit')).denied, undefined);
  });

  test('a very long report keeps its status', async (t) => {
    const s = sandbox(t);
    const call = await s.call('haiku-worker', 'x');
    await s.start('a1', 'haiku-worker');
    await s.launched(call, 'a1');
    await s.hook('PostToolUse', { tool_name: 'SubagentHandback', agent_id: 'a1', agent_type: 'autoroute:haiku-worker', tool_input: { message: `${'x'.repeat(20_000)}\nAUTOROUTE_STATUS: escalate - hard` } });
    await s.stop('a1', 'haiku-worker', undefined);
    assert.match(await s.command('stats'), /escalate 1/);
  });

  test('ordinary tasks get no hint, large and too-hard ones do', async (t) => {
    const s = sandbox(t);
    const big = 'add tests for every module in src';
    const hard = 'fix the race condition in save()';
    const small = ['add a login page', 'rename a to b', 'Do these:\n- fix the header\n- add a footer'];
    for (const p of small) assert.equal((await s.prompt(p)).out, '', p);
    // Session model unknown: the hint says when it applies.
    assert.match(s.ctx(await s.prompt(big)), /large job\. If this session runs on Opus or Fable.*single autoroute:haiku-worker/);
    assert.match(s.ctx(await s.prompt(hard)), /weaker model than Opus: it is tried here first.*autoroute:opus-worker takes over/);

    const on = (model) => s.hook('PostModelSwitch', { to_model: model });
    await on('claude-opus-5-5');
    assert.equal((await s.prompt(hard)).out, '');
    assert.match(s.ctx(await s.prompt(big)), /haiku-worker/);
    assert.match(await s.command('status'), /Tip: a session on Haiku or Sonnet/);
    await on('claude-sonnet-5-5');
    assert.match(s.ctx(await s.prompt(hard)), /opus-worker/);
    assert.equal(s.ctx(await s.prompt(big)), '');
    assert.doesNotMatch(await s.command('status'), /Tip/);
    await on('claude-haiku-5-5');
    assert.match(s.ctx(await s.prompt(hard)), /opus-worker/);
    assert.equal(s.ctx(await s.prompt(big)), '');
    assert.match(s.ctx(await s.prompt('route:sonnet add a login page')), /selected sonnet/);
    await s.command('mode', 'performance');
    assert.match(s.ctx(await s.prompt(hard)), /handed to autoroute:opus-worker right away/);
  });

  test('the session model is learned from an edit', async (t) => {
    const s = sandbox(t);
    await s.hook('PostToolUse', { tool_name: 'Edit', model: 'claude-opus-5-5', tool_input: { file_path: 'x.js' } });
    assert.equal((await s.prompt('fix the race condition in save()')).out, '');
  });

  test('delegate always brings back a worker for every task', async (t) => {
    const s = sandbox(t);
    await s.command('config', 'set delegate always');
    assert.match(s.ctx(await s.prompt('add a login page')), /Matching worker: autoroute:sonnet-worker/);
  });

  test('a second stop event does not change the result', async (t) => {
    const s = sandbox(t);
    await s.run('haiku-worker', 'x', 'a1', 'AUTOROUTE_STATUS: done');
    await s.stop('a1', 'haiku-worker', undefined);
    assert.match(await s.command('stats'), /Results: +done 1\n/);
  });

  const model = 'claude-haiku-5-5';
  const session = (s, m = model) => ({
    edit: (file_path = 'a.js') => s.hook('PostToolUse', { tool_name: 'Edit', model: m, tool_input: { file_path } }),
    // Piped output: the command itself succeeds although tests failed.
    check: async (stdout, command = 'npm test 2>&1 | tail -20') => s.ctx(await s.hook('PostToolUse', { tool_name: 'Bash', model: m, tool_input: { command }, tool_response: { stdout, stderr: '' } })),
  });

  test('a model that keeps failing its checks is told to hand over, once', async (t) => {
    const s = sandbox(t);
    const { edit, check } = session(s);
    await s.prompt('add a login page');
    for (let i = 1; i <= 6; i++) {
      await edit();
      const hint = await check('ℹ pass 3\nℹ fail 2');
      if (i === 4) assert.match(hint, /failed after 4 rounds.*autoroute:opus-advisor/);
      else assert.equal(hint, '', `round ${i}`);
      assert.equal(await check('ℹ pass 3\nℹ fail 2'), '', 'running it again is not another round');
    }
    assert.match(await s.command('stats'), /Got stuck: +1/);
    await s.prompt('now add a logout page');
    await edit();
    assert.equal(await check('ℹ fail 2'), '', 'a new request starts from zero');
  });

  test('changes to tests and scratch files are not attempts at the fix', async (t) => {
    const s = sandbox(t);
    const { edit, check } = session(s);
    for (let i = 0; i < 8; i++) {
      await edit(i % 2 ? 'test/a.test.js' : path.join(s.dir, '..', 'scratch.js'));
      assert.equal(await check('1 failed'), '');
    }
  });

  test('a long search without progress counts as stuck', async (t) => {
    const s = sandbox(t);
    const { edit, check } = session(s);
    for (let i = 0; i < 30; i++) assert.equal(await check('x', 'git log && grep -rn foo src'), '', 'reading is not a search');
    for (let i = 0; i < 8; i++) assert.equal(await check('nothing', 'node search.mjs'), '');
    await edit();
    for (let i = 0; i < 8; i++) assert.equal(await check('nothing', 'node search.mjs'), '');
    assert.match(await check('nothing', 'node search.mjs'), /9 script runs in a row/);
  });

  test('a passing check resets the count, and strong sessions are left alone', async (t) => {
    const s = sandbox(t);
    const { edit, check } = session(s);
    for (const out of ['1 failed, 4 passed', '1 failed', '1 failed', '5 passed', '1 failed', '1 failed', '1 failed']) {
      await edit();
      assert.equal(await check(out), '');
    }
    const strong = session(sandbox(t), 'claude-opus-5-5');
    for (let i = 0; i < 12; i++) {
      await strong.edit();
      assert.equal(await strong.check('1 failed'), '');
    }
  });

  test('stuck detection respects route:off, disable and its setting', async (t) => {
    for (const setup of [(s) => s.prompt('route:off add a page'), (s) => s.command('disable'), (s) => s.command('config', 'set stuckAfter 0')]) {
      const s = sandbox(t);
      await setup(s);
      const { edit, check } = session(s);
      for (let i = 0; i < 6; i++) {
        await edit();
        assert.equal(await check('1 failed'), '');
      }
    }
  });

  test('a user who says it still fails gets the stronger model at once', async (t) => {
    const s = sandbox(t);
    await s.hook('PostModelSwitch', { to_model: model });
    for (const p of ['the login test is still failing, fix it', 'I already tried two fixes for this bug', "that didn't fix it, the button is broken again"]) {
      assert.match(s.ctx(await s.prompt(p)), /did not work.*opus-advisor/, p);
    }
    assert.equal((await s.prompt('add a page that still works without javascript')).out, '');
  });
});
