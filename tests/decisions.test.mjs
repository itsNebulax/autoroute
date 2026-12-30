import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.mjs';
import { classify } from '../plugins/autoroute/lib/classify.mjs';
import { sanitize } from '../plugins/autoroute/lib/config.mjs';
import * as tier from '../plugins/autoroute/lib/tier.mjs';

const HAIKU = 'claude-haiku-5-5';
const OPUS = 'claude-opus-5-6';
const BULK = 'add tests to every module in src';
const VISUAL = 'animate the door swinging open in blender';
const at = async (t, model, ...settings) => {
  const s = sandbox(t);
  await s.hook('PostModelSwitch', { to_model: model });
  for (const x of settings) assert.match(await s.command('config', `set ${x}`), / is now /, x);
  return s;
};
const events = (s) => fs.readFileSync(path.join(s.dir, 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const decisions = (s) => events(s).filter((e) => e.did);
const shell = async (s, stdout, model = HAIKU) => s.ctx(await s.hook('PostToolUse', { tool_name: 'Bash', model, tool_input: { command: 'npm test | tail' }, tool_response: { stdout } }));
/** Edits and failing checks until a hint comes, at most four rounds. */
const stuck = async (s) => {
  for (let i = 0; i < 4; i++) {
    await s.hook('PostToolUse', { tool_name: 'Edit', model: HAIKU, tool_input: { file_path: 'a.js' } });
    const hint = await shell(s, '2 failed');
    if (hint) return hint;
  }
  return '';
};
let n = 0;
/** Does what a hint says: starts the Opus agent it names, which reports. Gives the refusal, if any. */
const obey = async (s, hint) => {
  const worker = hint.match(/autoroute:(opus-\w+)/)?.[1];
  if (!worker) return null;
  const call = await s.call(worker, `[autoroute task=t${++n}]\ntry ${n}`, { model: HAIKU });
  if (call.denied) return call.denied;
  await s.start(`w${n}`, worker);
  await s.launched(call, `w${n}`, OPUS);
  await s.stop(`w${n}`, worker, 'AUTOROUTE_STATUS: done');
  return null;
};

// This text is what was measured at 39% less than Opus alone. Change it only with a new measurement.
const BRIEF = 'Start its prompt with [autoroute task=<short-name> files=<paths it may change> why="<few words>"], then the user\'s request word for word, plus only the paths, limits and check command it does not name yet. No steps, no file contents, no exploring first. When it reports done, run the check once and do not reopen the files.';
test('the large-job notes are exactly the measured ones', async (t) => {
  const s = await at(t, OPUS);
  assert.equal(s.ctx(await s.prompt(BULK)), `AutoRoute: this is a large job. The user wants it handed to a single autoroute:haiku-worker, which does this kind of work for far less. The exceptions are parts that need difficult judgement. ${BRIEF}`);
  assert.equal(tier.fastRoute(BULK, { delegate: 'tier' }, 'opus').note, `AutoRoute: large job. Hand it to autoroute:haiku-worker. ${BRIEF}`);
});

test('reviews and audits of many files stay off Haiku', async (t) => {
  const s = await at(t, OPUS);
  for (const p of ['review every module in src', 'audit every module', 'review each of the 22 services for missing error handling']) {
    assert.equal(s.ctx(await s.prompt(p)), '', p);
    assert.equal(tier.fastRoute(p, { delegate: 'tier' }, 'opus').note, null, p);
  }
});

test('earlier escalations do not send later messages to Opus right away', async (t) => {
  const s = await at(t, HAIKU);
  for (const id of ['a', 'b']) {
    await s.run('haiku-worker', `[autoroute task=${id}]\n${id}`, id, 'AUTOROUTE_STATUS: escalate - hard');
    await s.run('sonnet-worker', `[autoroute task=${id}2 from=${id}]\n${id}`, `${id}2`, 'AUTOROUTE_STATUS: done');
  }
  await s.hook('PostModelSwitch', { to_model: HAIKU });
  assert.equal(s.ctx(await s.prompt('fix the race condition in save()')), '');
});

test('3D work is handed over only when 3D itself is likely', () => {
  const note = (p) => tier.fastRoute(p, { delegate: 'tier' }, 'haiku').note;
  assert.equal(note('add a modal with a slide in animation and a form'), null);
  assert.match(note(VISUAL), /opus-worker/);
});

test('every decision leaves one record without prompt text', async (t) => {
  const s = await at(t, OPUS);
  await s.command('config', 'add-rule heavy zebra');
  for (const p of [BULK + ' of project zebrafish', 'add a login page for zanzibar', BULK]) await s.prompt(p);
  const list = decisions(s);
  assert.equal(list.length, 3);
  assert.equal(new Set(list.map((e) => e.id)).size, 3);
  for (const e of list) for (const k of ['id', 'session', 'model', 'domain', 'confidence', 'would', 'did', 'reason']) assert.ok(e[k] !== undefined, k);
  assert.deepEqual(list.map((e) => [e.would, e.did]), [['stay', 'stay'], ['stay', 'stay'], ['haiku-worker', 'sent']]);
  assert.doesNotMatch(fs.readFileSync(path.join(s.dir, 'events.jsonl'), 'utf8'), /zebra|zanzibar|every module/);
});

test('shadow mode records hand-overs and keeps quiet', async (t) => {
  const s = await at(t, OPUS, 'shadow on');
  assert.equal((await s.prompt(BULK)).out, '');
  assert.deepEqual(decisions(s).map((e) => [e.would, e.did]), [['haiku-worker', 'shadow']]);
  assert.match(s.ctx(await s.prompt('route:haiku ' + BULK)), /haiku-worker/, 'asked for');
  assert.match(s.ctx(await s.prompt('/autoroute:route ' + BULK)), /sonnet-worker/, 'asked for');
  assert.match(await s.command('stats'), /Recorded only: 1 \(haiku-worker 1\)/);
  assert.match(await s.command('status'), /Shadow mode: +on/);
});

test('shadow mode records a stuck session once, and that it got out alone', async (t) => {
  const s = await at(t, HAIKU, 'shadow on');
  await s.prompt('add a login page');
  assert.equal(await stuck(s), '');
  await s.prompt('continue');
  assert.equal(await stuck(s), '');
  assert.deepEqual(decisions(s).filter((e) => e.e === 'stuck').map((e) => [e.would, e.did, e.model]), [['opus-advisor', 'shadow', 'haiku']]);
  assert.equal(s.ctx(await s.prompt('it is still broken')), '');
  assert.doesNotMatch(await s.command('stats'), /help after [1-9]|Got stuck/);
  await shell(s, 'ℹ pass 3\nℹ fail 0');
  assert.match(await s.command('stats'), /passed without help after 2/);
});

test('a check that passes after a worker started was not solved alone', async (t) => {
  const s = await at(t, HAIKU, 'shadow on');
  await stuck(s);
  await s.prompt('route:opus fix it');
  await s.call('opus-worker', 'fix it', { model: HAIKU });
  await shell(s, 'ℹ pass 3\nℹ fail 0');
  assert.match(await s.command('stats'), /passed without help after 0/);
});

test('ratings make AutoRoute surer, never bolder, and leave rules alone', async (t) => {
  let count = 0;
  for (let i = 0; i < 20; i++) count = tier.rated(count, false);
  assert.equal(count, 6, 'capped');
  assert.equal(tier.rated(0, true), 0, 'a good call never lowers the bar');
  const feedback = { large: 6, visual: 6 };
  // sure enough before the ratings, not after them
  const near = fs.readFileSync(new URL('../bench/router-data.jsonl', import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).text);
  const kinds = new Set();
  for (const p of near) {
    const plain = tier.fastRoute(p, { delegate: 'tier' }, 'opus').note;
    const strict = tier.fastRoute(p, { delegate: 'tier', feedback }, 'opus').note;
    if (strict) assert.equal(strict, plain, p);
    const c = classify(p, sanitize({ feedback }));
    if (c.doubted) kinds.add(c.big ? 'large' : 'visual');
    if (c.doubted) assert.ok(c.chance <= 0.8, p);
    assert.ok(!classify(p, sanitize({ feedback: { large: 2, visual: 2 } })).doubted, 'two ratings change nothing');
  }
  assert.ok(kinds.has('large'));
  const maybe3d = 'need a cutscene where the ship crashes into the bay';
  assert.match(tier.fastRoute(maybe3d, { delegate: 'tier' }, 'haiku').note, /opus-worker/);
  assert.equal(tier.fastRoute(maybe3d, { delegate: 'tier', feedback }, 'haiku').note, null);
  assert.match(tier.fastRoute('fix a typo in the ledger', { delegate: 'tier', feedback, rules: { heavy: ['ledger'] } }, 'haiku').note, /opus-worker/);

  const s = await at(t, HAIKU, 'feedback.large 6', 'pin opus');
  await s.command('mode', 'eco');
  const saved = () => JSON.parse(fs.readFileSync(path.join(s.dir, 'config.json'), 'utf8'));
  assert.equal(saved().feedback.large, 6, 'other commands keep the ratings');
  await s.command('config', 'reset feedbak');
  assert.equal(saved().pin, 'opus', 'a typo does not reset everything');
  assert.match(await s.command('config', 'reset feedback'), /cleared/);
  assert.deepEqual([saved().feedback.large, saved().pin], [0, 'opus']);
});

test('only a hand-over by estimate can be rated', () => {
  const kind = (p, raw, main) => tier.fastRoute(p, raw, main).kind ?? null;
  assert.equal(kind(BULK, {}, 'opus'), 'large');
  assert.equal(kind(BULK, { shadow: true }, 'opus'), 'large');
  assert.equal(kind(VISUAL, { delegate: 'tier' }, 'haiku'), 'visual');
  for (const [p, raw, main] of [[BULK, {}, 'haiku'], ['add a login page', {}, 'opus'], ['route:haiku ' + BULK, {}, 'opus'], [BULK, { pin: 'haiku' }, 'opus'], ['fix the ledger', { delegate: 'tier', rules: { heavy: ['ledger'] } }, 'haiku']]) assert.equal(kind(p, raw, main), null, p);
});

test('an escalation loop stops at the session limit', async (t) => {
  const s = await at(t, HAIKU, 'maxOpusPerSession 3');
  await stuck(s);
  let starts = 0;
  let last = '';
  for (let i = 0; i < 10; i++) {
    last = s.ctx(await s.prompt('it is still broken'));
    if (/autoroute:opus/.test(last)) {
      assert.equal(await obey(s, last), null);
      starts++;
    }
  }
  assert.equal(starts, 3);
  assert.match(last, /limit of 3 Opus start.*ask the user/);
  assert.match(await stuck(s), /limit of 3 Opus start/);
  assert.match((await s.call('opus-worker', 'once more', { model: HAIKU })).denied, /limit of 3/, 'Claude cannot go on by itself');
  assert.match(await s.command('status'), /3 suggested by AutoRoute in this session, limit 3/);
  const asked = s.ctx(await s.prompt('route:opus fix it'));
  assert.match(asked, /opus-worker/, 'the user can');
  assert.equal(await obey(s, asked), null);
});

test('at the limit the note for 3D work says so too, so the app does not send its own', async (t) => {
  const s = await at(t, HAIKU, 'delegate tier', 'maxOpusPerSession 1');
  assert.equal(await obey(s, s.ctx(await s.prompt(VISUAL))), null);
  const denied = async () => (await s.call('opus-worker', `again ${++n}`, { model: HAIKU })).denied ?? '';
  assert.match(s.ctx(await s.prompt(VISUAL)), /limit of 1 Opus start/);
  assert.match(await denied(), /limit of 1/);
  await s.prompt('add a login page');
  assert.match(await stuck(s), /limit of 1/);
  assert.match(await denied(), /limit of 1/, 'also in a new task');
  await s.prompt("it is still broken, don't use opus");
  assert.match(await denied(), /limit of 1/);
  await s.prompt('it is still broken: the advisor dashboard');
  assert.match(await denied(), /limit of 1/);
  await s.prompt('ask the advisor about it');
  assert.equal(await denied(), '');
});

test('a diagnosis that never came is not replaced by an older one', async (t) => {
  const s = await at(t, HAIKU);
  await s.run('opus-advisor', 'old', 'old', 'About another task.\nAUTOROUTE_STATUS: done');
  await s.hook('PostModelSwitch', { to_model: HAIKU });
  await stuck(s);
  const call = await s.call('opus-advisor', 'new', { model: HAIKU });
  await s.start('new', 'opus-advisor');
  await s.launched(call, 'new', OPUS);
  const hint = await stuck(s);
  assert.match(hint, /opus-worker/);
  assert.doesNotMatch(hint, /context=/);
});

test('the Opus worker gets the diagnosis, the attempts and the files', async (t) => {
  for (const ask of [stuck, async (s) => s.ctx(await s.prompt('it is still broken'))]) {
    const s = await at(t, HAIKU);
    await stuck(s);
    const advice = await s.call('opus-advisor', 'why?', { model: HAIKU });
    await s.start('adv', 'opus-advisor');
    await s.launched(advice, 'adv', OPUS);
    await s.stop('adv', 'opus-advisor', 'The cache key ignores the locale.\nAUTOROUTE_STATUS: done');
    const hint = await ask(s);
    assert.match(hint, /opus-worker/);
    const context = hint.match(/context=\w+/)?.[0];
    assert.equal(context, 'context=adv');
    await s.call('opus-worker', `[autoroute task=fix ${context}]\nfix it`, { model: HAIKU });
    const given = s.ctx(await s.start('op', 'opus-worker'));
    for (const part of [/ignores the locale/, /a\.js/, /npm test/, /2 failed/]) assert.match(given, part);
  }
});

test('settings saved by 2.0 to 2.2 load unchanged, with the new ones at their defaults', () => {
  const old = { enabled: true, mode: 'eco', pin: 'haiku', delegate: 'tier', stuckAfter: 6, circuitAfter: 2, compress: false, announce: false, maxParallel: 2, maxEscalations: 1, maxAgentsPerPrompt: 5, models: { light: 'haiku', standard: 'sonnet', heavy: 'fable' }, rules: { light: ['a'], standard: [], heavy: ['b'] }, oss: { enabled: true, profiles: ['crawl4ai'], endpoints: {} } };
  assert.deepEqual(sanitize(old), { ...old, maxOpusPerSession: 4, shadow: false, feedback: { large: 0, visual: 0 } });
});

test('an Opus worker that fails or is stopped still counts towards the limits', async (t) => {
  for (const setting of ['maxOpusPerSession 2', 'maxAgentsPerPrompt 2']) for (const failed of [true, false]) {
    const s = await at(t, HAIKU, setting);
    await s.prompt('it is still broken');
    let starts = 0;
    for (let i = 0; i < 5; i++) {
      const call = await s.call('opus-advisor', `try ${i}`, { model: HAIKU });
      if (call.denied) break;
      await s.start(`f${i}`, 'opus-advisor');
      await s.stop(`f${i}`, 'opus-advisor', 'stopped');
      if (failed) await s.hook('PostToolUseFailure', { tool_name: 'Agent', tool_use_id: call.tool_use_id, tool_input: call.tool_input, error: 'API error' });
      starts++;
    }
    assert.equal(starts, 2, `${setting}, failed: ${failed}`);
  }
});

test('a worker that never finishes is not resumed for ever, and shadow mode does not ask for it', async (t) => {
  for (const [shadow, want] of [['off', 2], ['on', 0]]) {
    const s = await at(t, HAIKU, `shadow ${shadow}`);
    await s.run('opus-worker', 'go', 'r1', 'AUTOROUTE_STATUS: partial - x');
    let resumes = 0;
    let last = '';
    for (let i = 0; i < 5; i++) {
      last = s.ctx(await s.prompt('<agent-message from="r1">\nAUTOROUTE_STATUS: partial - x\n</agent-message>'));
      if (/Resuming it/.test(last)) resumes++;
    }
    assert.equal(resumes, want, shadow);
    assert.match(last, shadow === 'on' ? /^$/ : /limit of 2 resume.*asking the user/);
    assert.ok(decisions(s).some((e) => e.would === 'resume' && e.did === (shadow === 'on' ? 'shadow' : 'sent')));
  }
});

test('asking for Opus lifts the limit, forbidding or mentioning it does not', async (t) => {
  const full = async () => {
    const s = await at(t, HAIKU, 'maxOpusPerSession 1');
    await stuck(s);
    await obey(s, 'autoroute:opus-advisor');
    return s;
  };
  const refused = async (s) => Boolean((await s.call('opus-worker', `fix ${++n}`, { model: HAIKU })).denied);
  const after = async (p) => {
    const s = await full();
    const hint = s.ctx(await s.prompt(p));
    return [await refused(s), hint];
  };
  for (const p of ['have opus look at it', 'bring in opus', 'do this with opus', 'I want opus to fix this', 'opus please', 'use autoroute:opus-worker for this', 'nutze opus dafür', 'switch to opus for this one', 'it did not work, so ask opus', 'ask opus why it does not work']) assert.equal((await after(p))[0], false, p);
  for (const p of ["it still fails and I don't want you to use opus", 'it still fails. never ever use opus', 'it still fails, stop trying to use opus']) assert.deepEqual(await after(p), [true, ''], p);
  for (const p of ['it is still broken, the call advisor button', 'update the Opus pricing table', 'yes']) assert.equal((await after(p))[0], true, p);

  const s = await full();
  assert.equal(await refused(s), true);
  await s.prompt('yes, go ahead');
  assert.equal(await refused(s), false, 'the answer to the question');
  await s.prompt('continue');
  assert.equal(await refused(s), true);
  await s.prompt('continue');
  await s.prompt('yes');
  assert.equal(await refused(s), true, 'a yes to something else');
  // the app sends its own note for 3D work, so it has to know too
  assert.equal(tier.fastRoute(VISUAL + ", don't use opus", { delegate: 'tier' }, 'haiku').note, null);
});

test('shadow mode sends no open-source tool notes either', async (t) => {
  const s = await at(t, HAIKU, 'oss.enabled on');
  const scrape = 'scrape the products from this website into a csv';
  const question = 'how do I use crawl4ai?';
  for (const p of [scrape, question]) assert.match(s.ctx(await s.prompt(p)), /AutoRoute OSS/, p);
  await s.command('config', 'set shadow on');
  for (const p of [scrape, question]) assert.equal(s.ctx(await s.prompt(p)), '', p);
  assert.equal(tier.fastRoute(scrape, { shadow: true, oss: { enabled: true } }, 'haiku').wait, false);
});
