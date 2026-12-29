import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.mjs';
import { classify, kindOf } from '../plugins/autoroute/lib/classify.mjs';
import { sanitize, saveConfig } from '../plugins/autoroute/lib/config.mjs';
import { Session } from '../plugins/autoroute/lib/state.mjs';
import { fastRoute } from '../plugins/autoroute/lib/tier.mjs';

const MESSAGES = [
  'add a login page', 'thanks!', 'rename a to b', 'what is a race condition?', 'fix the race condition in save()', 'add tests to every module in src',
  'Redesign all screens', 'review all files for bugs', 'nope same error', 'doesnt work', 'change animationDuration to 300',
  'fix the password reset and the payment checkout', 'it is still broken', 'animate the door', 'fix the walk animation', 'route:sonnet add a page', 'route:off add a page',
  'git status', 'fix the typo in the README', 'add tests for all 40 controllers', 'fix the label on the checkout password field', 'still nothing', 'ok continue', 'füge tests zu allen modulen hinzu', 'audit every module',
  '/compact', '/autoroute:route add a page', '/home/me/app.js crashes, fix it', '<Button> is misaligned, fix it', '<system-reminder>fix the race condition</system-reminder>',
  '<pasted_content id="1">still broken deadlock</pasted_content id="1"> add a login page', 'fix this\n<pasted_content id="1">the test is still failing</pasted_content id="1">',
];

test('a message is only let through without Node when Node has nothing to add', async (t) => {
  const s = sandbox(t);
  for (const raw of [{}, { delegate: 'always' }, { delegate: 'tier' }, { pin: 'sonnet' }, { pin: 'haiku' }, { pin: 'opus' }, { pin: 'haiku', delegate: 'always' }, { enabled: false }, { mode: 'performance' }, { oss: { enabled: true, profiles: ['crawl4ai'] } }]) {
    saveConfig(s.dir, sanitize(raw));
    for (const main of ['haiku', 'opus']) for (const escalated of [0, 2]) for (const permission_mode of ['default', 'plan']) for (const prompt of MESSAGES) {
      if (raw.delegate === 'tier' && escalated) continue; // sorting mode never looked at earlier escalations
      const session_id = `${main}-${escalated}`;
      const session = new Session(s.dir, session_id);
      session.put('meta', 'main', { ts: 1, model: `claude-${main}` });
      for (let i = 0; i < escalated; i++) session.put('agents', `a${i}`, { ts: 1, from: 'x' });
      const fast = fastRoute(prompt, raw, main, permission_mode === 'plan');
      const node = s.ctx(await s.hook('UserPromptSubmit', { prompt, session_id, permission_mode })) || null;
      if (!fast.wait) assert.equal(fast.note, node, JSON.stringify({ raw, main, escalated, permission_mode, prompt }));
    }
  }
});

test('ordinary messages do not wait in any mode that has nothing to say', () => {
  for (const p of ['add a login page', 'thanks!', 'rename a to b', '/compact', 'fix this\n<pasted_content id="1">the test is still failing</pasted_content id="1">']) assert.equal(fastRoute(p, {}, 'haiku').wait, false, p);
  for (const p of ['fix the race condition in save()', 'it is still broken', 'route:off add a page']) assert.equal(fastRoute(p, {}, 'haiku').wait, true, p);
});

test('small interface motion stays, real animation and shaders go to the heavy model', () => {
  for (const p of ['change the animation duration to 200ms', 'make the fade animation on the modal faster', 'add a hover animation to the button', 'add tests for the animation module', 'write a caption for my animation video', 'design a landing page for my 3d printing shop']) assert.equal(kindOf(p), null, p);
  for (const p of ['write a water shader', 'make a run animation for my character', 'animate the door and test it', 'add a hover animation to the 3d chair', 'make smooth transitions between the walk and idle animations', 'make the enemies fade out with an animation']) assert.ok(kindOf(p), p);
});

test('naming the whole project or a flaky test is not a hard task by itself, random crashes are', () => {
  const heavy = (p) => classify(p, sanitize({})).tier === 'heavy';
  for (const p of ['search the entire project for console.log', 'add a new page to the entire app menu', 'fix the flaky test in cart.test.js']) assert.equal(heavy(p), false, p);
  for (const p of ['port the entire app from vue to react', 'the app crashes randomly, fix it', 'the game randomly freezes, find out why', 'change the physics engine to 2d', 'change the architecture to 3 services']) assert.equal(heavy(p), true, p);
  // large rather than hard: to a cheaper worker, or nowhere
  for (const p of ['add tests to the entire codebase', 'fix the lint errors across the whole project']) {
    assert.equal(fastRoute(p, { delegate: 'tier' }, 'haiku').note, null, p);
    assert.match(fastRoute(p, { delegate: 'tier' }, 'opus').note ?? '', /haiku-worker/, p);
  }
});

test('changing one number and removing unused imports are light work', () => {
  for (const p of ['change the timeout from 30 to 60 seconds', 'change the price of the sword to 500', 'remove the unused imports in app.js']) assert.equal(classify(p, sanitize({})).tier, 'light', p);
});
