import assert from 'node:assert/strict';
import test from 'node:test';
import { classify, parseOverride, resolveMode } from '../plugins/autoroute/lib/classify.mjs';
import { sanitize } from '../plugins/autoroute/lib/config.mjs';

const tier = (prompt, mode = 'balanced') => {
  const c = classify(prompt, sanitize({ mode }));
  return c.kind === 'chat' ? 'chat' : c.tier;
};
const cases = {
  light: [
    'rename getUser to fetchUser in src/api.ts',
    'fix the typo in the README',
    'run prettier on the project',
    'move the file utils.js to lib/',
    'add a docstring to parse()',
    'change the label on the save button to Submit',
    'rename the auth variable in login.js',
    'rename the Parser class to Lexer',
    'fix the typo in the physics docs',
  ],
  standard: [
    'add a dark mode toggle to the settings page',
    'refactor the cart module to use hooks',
    'fix the bug where the form submits twice',
    'review my changes',
    'style the checkout page',
    'Do these: add a login page, write tests',
    'write tests for the date helpers',
    'fix the checkout total, it is wrong when a coupon is used',
  ],
  heavy: [
    'design a system architecture for our plugin marketplace',
    'there is a race condition when two workers save at once, find it',
    'build a ragdoll physics system with blended animation',
    'quick fix for the race condition in save()',
    'fix the typo and implement a compiler',
    'the test is flaky and I have tried everything',
    'implement a distributed job queue with replication',
  ],
  chat: ['what does this function do?', 'thanks!', 'yes', 'why is the sky blue', 'ok continue'],
};
for (const [want, prompts] of Object.entries(cases)) {
  for (const p of prompts) {
    test(`${want}: ${p}`, () => {
      assert.equal(tier(p, 'balanced'), want);
      assert.equal(tier(p, 'auto'), want, 'in auto, the default mode');
    });
  }
}

test('modes shift the same task between models', () => {
  const risky = 'add a new payment method to checkout with encrypted storage and tests for the page';
  assert.equal(tier(risky, 'eco'), 'standard');
  assert.equal(tier(risky, 'performance'), 'heavy');
  assert.equal(tier('fix the race condition in the queue', 'eco'), 'standard');
});

test('auto mode follows risk, difficulty and earlier escalations', () => {
  assert.equal(resolveMode('auto', { score: 10, risk: 0 }), 'eco');
  assert.equal(resolveMode('auto', { score: 30, risk: 0 }), 'balanced');
  assert.equal(resolveMode('auto', { score: 30, risk: 7 }), 'balanced');
  assert.equal(resolveMode('auto', { score: 30, risk: 9 }), 'performance');
  assert.equal(resolveMode('auto', { score: 10, risk: 0, escalations: 2 }), 'performance');
  assert.equal(resolveMode('eco', { score: 90, risk: 9 }), 'eco');
});

test('pasted code and logs do not count as the request', () => {
  assert.equal(tier('rename foo to bar\n```\n// distributed consensus algorithm race condition\n```'), 'light');
  assert.equal(tier('fix the typo\n<pasted_content id="1">deadlock physics</pasted_content id="1">'), 'light');
});

test('user rules win over keywords', () => {
  const config = sanitize({ mode: 'balanced', rules: { heavy: ['ledger'] } });
  assert.equal(classify('fix a typo in the Ledger module', config).tier, 'heavy');
});

test('unknown wording is standard with low confidence', () => {
  const c = classify('bitte mach die Seite schneller und zeige danach alle neuen Kunden an', sanitize({}));
  assert.equal(c.confidence, 'low');
  assert.equal(c.tier, 'standard');
});

test('listed items are counted', () => {
  assert.equal(classify('Do this:\n- add a login page\n- fix the footer\n1. write tests', sanitize({})).items, 3);
});

test('overrides', () => {
  assert.equal(parseOverride('route:opus fix this'), 'opus');
  assert.equal(parseOverride('fix this route:OFF'), 'off');
  assert.equal(parseOverride('add a route:opusculum'), null);
  assert.equal(parseOverride('see myroute:opus'), null);
});

test('large input stays fast', () => {
  const start = performance.now();
  classify(`fix ${'the parser a.ts - x\n'.repeat(20_000)}`, sanitize({}));
  assert.ok(performance.now() - start < 1000);
});
