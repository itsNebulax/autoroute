import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { plugin, sandbox } from './helpers.mjs';
import { classify } from '../plugins/autoroute/lib/classify.mjs';
import { sanitize } from '../plugins/autoroute/lib/config.mjs';
import { Session } from '../plugins/autoroute/lib/state.mjs';
import { fastRoute, whoDoes } from '../plugins/autoroute/lib/tier.mjs';

const note = (prompt, main, raw) => fastRoute(prompt, { delegate: 'tier', ...raw }, main).note;
const sorted = (prompt, main, raw) => note(prompt, main, raw)?.match(/autoroute:(\w+)-worker/)?.[1] ?? 'stays';
const all = (main, target, prompts) => {
  for (const p of prompts) assert.equal(sorted(p, main), target, p);
};
const BULK = 'add tests to every module in src';
const HARD = 'fix the race condition in the job queue';
const MODEL3D = 'animate the door swinging open in blender';

test('interface, gameplay and bug work stays in every session', () => {
  const work = ['add a new settings page with a toggle, a slider and a button', 'restyle every menu of the game', 'build a kanban board with draggable cards', 'add a dash with a cooldown and a stamina bar'];
  for (const main of ['haiku', 'sonnet', 'opus', 'fable']) all(main, 'stays', [...work, HARD]);
  assert.match(whoDoes(note(MODEL3D, 'haiku'), 'haiku'), /^Opus for 3D or animation$/);
});

test('repeated work of any kind goes from Opus to Haiku, a risky one does not', () => {
  all('opus', 'haiku', [BULK, 'write docs for all 25 api clients', 'document every function in src/api', 'strip dead imports from all 40 modules']);
  all('opus', 'stays', [BULK + ' and deploy to production', 'delete the old handlers in all 40 services', 'go through all 40 repos deleting old branches', 'move the secrets in all 12 services to the vault', 'wipe the cache tables in all 20 services', 'rotate the api passwords in all 30 services', 'add types to every function in this file']);
});

test('a large job that can lose data, money or security stays, a harmless one near it does not', () => {
  all('opus', 'stays', ['remove every inactive customer record from all 40 tenant tables', 'entferne alle alten Benutzer aus allen 20 Tabellen', 'replace the stripe key in every service', 'add login checks to every endpoint', 'add csrf protection to every form handler', 'sanitize the sql input in every query of the api', 'add rate limits to every login route', 'update the session cookie handling in all 14 services', 'close every dormant customer account in all 12 regions', 'rotate signing tokens for all 20 repos', 'rename every column in all 15 tables to snake case']);
  all('opus', 'haiku', ['add tests to every service that uses the orders table', 'add tests to every module in src. Do not touch the login code.']);
  // these words count for large jobs only: a small one near them is still light work
  assert.equal(fastRoute('fix the typo on the login button', { pin: 'sonnet' }, null).wait, false);
});

test('a script, a question, a condition or a complaint about all files is one job', () => {
  all('opus', 'stays', ['write a script to convert all files to webp', 'write a script that adds a header to every file', 'go through all files and tell me what they do', 'all packages need tests to pass before we merge', 'logging in every service keeps filling the disk']);
});

test('wrong hand-overs that were fixed', () => {
  all('haiku', 'stays', ['rebuild the page: clear the cache, restart and check', 'fix the effect cleanup, effects run twice on mount', 'fix the bug in a.ts, b.ts, c.ts, d.ts and e.ts']);
});

test('a light task starts no worker for a cheaper or equal pin, a standard one does', () => {
  const pinned = (p) => fastRoute(p, { pin: 'sonnet' }, 'haiku').wait;
  assert.equal(pinned('fix the typo in the README'), false);
  assert.equal(pinned('add CSV export for the orders with filters and a date range'), true);
});

test('only a note that can come makes a message wait for Node', () => {
  const waits = (p, main, raw = {}) => fastRoute(p, raw, main).wait;
  assert.deepEqual(['haiku', 'sonnet', 'opus', null].map((m) => waits(HARD, m)), [false, false, false, false]);
  assert.deepEqual(['haiku', 'sonnet', 'opus', null].map((m) => waits(HARD, m, { mode: 'performance' })), [true, true, false, true]);
  assert.deepEqual(['haiku', 'sonnet', 'opus', null].map((m) => waits(BULK, m)), [false, false, true, true]);
});

test('a user rule does not match what must not be touched', () => {
  const raw = { rules: { heavy: ['ledger'] } };
  for (const main of ['haiku', 'sonnet']) for (const p of ['Do not touch the ledger. Rename the title to Home', 'rename the title to Home, without changing the ledger', 'make the button blue but never touch the ledger code']) assert.equal(sorted(p, main, raw), 'stays', p);
  assert.equal(sorted('fix a typo in the ledger', 'haiku', raw), 'opus');
  assert.equal(sorted(BULK + '. Do not touch the ledger.', 'opus', { rules: { standard: ['ledger'] } }), 'haiku');
});

test('user rules win over the model, wherever they match', () => {
  const rules = (tier, word) => ({ rules: { [tier]: [word] } });
  assert.equal(sorted('rename the ledger file', 'haiku', rules('heavy', 'Ledger')), 'opus');
  assert.equal(sorted(HARD, 'haiku', rules('light', 'queue')), 'stays');
  assert.equal(sorted(HARD, 'haiku', rules('standard', 'queue')), 'stays');
  assert.equal(sorted(BULK, 'opus', rules('light', 'tests')), 'haiku');
  assert.equal(sorted(BULK, 'opus', rules('standard', 'tests')), 'stays');
});

test('a rule and a hard second request in the middle of a long paste count', () => {
  const filler = 'We talked about the weather and the office plants again. '.repeat(170);
  const middle = (s) => 'Change the title to Home. ' + filler + s + ' ' + filler;
  assert.equal(sorted(middle('The ledger is mentioned here.'), 'haiku', { rules: { heavy: ['ledger'] } }), 'opus');
  assert.equal(sorted(middle(''), 'haiku'), 'stays');
  assert.equal(classify(middle('It runs on the production database.'), sanitize({})).risky, true, 'danger counts anywhere');
});

test('risky work is never called light, whatever is delegated', () => {
  for (const p of ['delete the users table', 'rename the auth variable in login.js', 'bump the password length to 12']) assert.notEqual(classify(p, sanitize({})).tier, 'light', p);
});

test('plan mode, commands, overrides and pins do not ask the model', () => {
  assert.equal(fastRoute(HARD, { delegate: 'tier' }, 'haiku', true).note, null);
  for (const p of ['/fix the race condition in the job queue', 'route:off ' + HARD, 'route:sonnet ' + HARD]) assert.equal(note(p, 'haiku'), null, p);
  assert.equal(note(HARD, 'haiku', { pin: 'sonnet' }), null);
});

test('other models for the tiers and an unknown session model', () => {
  assert.match(note(MODEL3D, 'haiku', { models: { heavy: 'fable' } }), /with model "fable"/);
  assert.equal(sorted(MODEL3D, 'sonnet', { models: { heavy: 'sonnet' } }), 'stays');
  assert.equal(sorted(MODEL3D, null), 'opus');
  assert.equal(sorted('build a kanban board with draggable cards', null), 'stays');
});

test('in the default mode a task that looks hard gets no note', async (t) => {
  const s = sandbox(t);
  await s.hook('PostModelSwitch', { to_model: 'claude-haiku-5-5' });
  assert.equal((await s.prompt(HARD)).out, '');
});

test('the app and the Node hook give the same note', async (t) => {
  const s = sandbox(t);
  await s.command('config', 'set delegate tier');
  const messages = fs.readFileSync(new URL('../bench/router-data.jsonl', import.meta.url), 'utf8').split('\n').filter(Boolean).filter((_, i) => i % 30 === 0).map((l) => JSON.parse(l).text);
  for (const main of ['haiku', 'sonnet', 'opus']) {
    await s.hook('PostModelSwitch', { to_model: 'claude-' + main });
    for (const p of messages) {
      const fast = fastRoute(p, { delegate: 'tier' }, main);
      if (!fast.wait) assert.equal(s.ctx(await s.prompt(p)), fast.note ?? '', main + ': ' + p);
    }
  }
});

test('without Node nothing is missed after escalations either', async (t) => {
  const s = sandbox(t);
  await s.hook('PostModelSwitch', { to_model: 'claude-haiku-5-5' });
  const session = new Session(s.dir, 's1');
  for (const id of ['a', 'b']) session.put('agents', id, { ts: 1, from: 'x' });
  const messages = fs.readFileSync(new URL('../bench/router-data.jsonl', import.meta.url), 'utf8').split('\n').filter(Boolean).filter((_, i) => i % 12 === 0).map((l) => JSON.parse(l).text);
  for (const [i, p] of messages.entries()) for (const text of [p, p + '. ' + messages[(i + 7) % messages.length]]) {
    if (!fastRoute(text, {}, 'haiku').wait) assert.equal(s.ctx(await s.prompt(text)), '', text);
  }
});

test('the model file stays small', () => {
  assert.ok(fs.statSync(path.join(plugin, 'lib', 'model.mjs')).size < 200_000);
});

// Expectations of 2.2 that changed with the rubric (domain, size, risk):
// - interface, gameplay and bug work stays: only 3D, the user's heavy words and large jobs are handed over
// - "all/every X" outside interface work is one large job, but reviews and audits stay as in 2.2
// - that is about 10 places or more, so five named files or a list of five features are no large job
// - interface work in many places is no job for Haiku: "add a loading spinner to every screen", "update the layout of every page"
// - a new value is small: "change the walk animation to 12 frames", "animate the door faster"
// - a crash without a known cause is hard: "fix the crash when the enemy dies during the cutscene"
// - light and standard work both stay, so tests no longer tell them apart; topic names like "version bump" are gone with the word lists
// - in the default mode a task that looks hard gets no note, because the work stays in the session anyway
// Known mistakes of the model, kept in sight. One that passes can move to a real test.
// A 3D request buried in a long paste about other things is not recognised: the whole message decides the domain.
test('known miss, a 3D request in the middle of a long paste', { todo: true }, () => assert.equal(sorted('Change the title to Home. ' + 'We talked about the office plants. '.repeat(250) + 'Also animate the castle door in blender.', 'haiku'), 'opus'));
const MISSES = {
  haiku: {
    opus: ['make an explosion that throws the crates around', 'erstelle eine explosion mit rauch und funken', 'fix the bump animation on the car', 'add a hover animation to the 3d chair', 'change the color of the 3d chair and animate it', 'add a post-processing shader with bloom', 'build a 3d dungeon and show me a list of rooms you made', 'add a fire vfx to the sword with ideas from the reference', 'make a 3d button', 'add an animated title in blender', 'change the character model to 3d', 'create idle anims for the wolf boss'],
  },
  opus: {
    haiku: ['for each endpoint, add request validation and a test', 'please convert every page to tailwind', 'update all tests to vitest', 'all 28 scripts need a header comment', 'port the 40 python scripts to node', 'convert all of the class components to hooks', 'fix the lint errors across the whole project', 'add docs to evry module'],
  },
};
for (const [main, wants] of Object.entries(MISSES)) for (const [want, prompts] of Object.entries(wants)) for (const p of prompts) test('known miss, ' + main + ' to ' + want + ': ' + p, { todo: true }, () => assert.equal(sorted(p, main), want));
