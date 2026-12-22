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
    'change the button text to Sign up',
    'run prettier on the project',
    'move the file utils.js to lib/',
    'add a docstring to parse()',
    'change the label on the save button to Submit',
    'rename the auth variable in login.js',
    'rename the Parser class to Lexer',
    'fix the typo in the physics docs',
    'Rewrite the intro paragraph in the README',
    'Rewrite the error message shown when the email is invalid',
    'Set concurrency to 4 in ci.yml',
    'Fix the link to the algorithms page in the footer',
    'Delete the old migrations folder',
    'rename getUser to fetchUser across the entire codebase',
    'fix the typo in the build script',
    'reformat the parser file',
    'bump the version to 2.1',
    'sort the imports in main.py',
    'fix the typo in the error message',
    'add a docstring to the compiler class',
  ],
  standard: [
    'can you check my code for problems',
    'split utils.ts into smaller files',
    'add a dark mode toggle to the settings page',
    'refactor the cart module to use hooks',
    'fix the bug where the form submits twice',
    'review my changes',
    'style the checkout page',
    'Do these: add a login page, write tests',
    'write tests for the date helpers',
    'fix the checkout total, it is wrong when a coupon is used',
    'Fix the login redirect bug and update the changelog',
    'Implement CSV export for the orders table and add docstrings',
    'Implement the billing webhook handler and bump the version',
    'Refactor the user service into smaller modules, then run prettier',
    'Add a rename feature to the file explorer with undo support',
    'Build a spelling checker with a suggestions dropdown in the editor',
    'Add currency formatting to the invoice totals and handle negative amounts',
    'When the window is resized the sidebar overlaps the content, make it collapse',
    'When a user logs out, clear the cart and update the header badge',
    'Is there a dark mode toggle? If not, add one to the settings page',
    'Run the end-to-end tests and tell me what fails',
    'Add an end-to-end test for the signup form',
    'Add a retry button to the parser error screen',
    'fix the parser',
    'add a small sorting algorithm to the list page',
    'write a test for the parser',
    'implement tests for the parser',
    '<Button> is misaligned on the login page, fix it',
    'ログイン画面を作成してテストも追加してください',
    'añade una página de inicio de sesión',
  ],
  heavy: [
    'design a system architecture for our plugin marketplace',
    'there is a race condition when two workers save at once, find it',
    'build a ragdoll physics system with blended animation',
    'quick fix for the race condition in save()',
    'fix the typo and implement a compiler',
    'the test is flaky and I have tried everything',
    'implement a distributed job queue with replication',
    'Why does the worker pool deadlock under load? Find the root cause and patch it',
    'implement a pathfinding algorithm for enemies',
    'write a parser for our query language',
    'plan the architecture for the sync engine',
    'rewrite the backend in Go',
    'build a compiler for a small language',
    'optimize the concurrency of the job runner',
    'build a physics engine',
    'integrate multiple services end-to-end',
    'design a distributed cache with replication',
  ],
  chat: [
    'what does this function do?',
    'thanks!',
    'yes',
    'why is the sky blue',
    'ok continue',
    'how do I fix this?',
    'why does the build fail',
    'when should I use a mutex?',
    'danke schön',
    'what is a race condition?',
    'where is the config file?',
    'looks great, thanks a lot!',
    'はい',
  ],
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

test('big jobs are recognised, small ones are not', () => {
  const big = (p) => Boolean(classify(p, sanitize({})).big);
  for (const p of [
    'add JSDoc and tests to every module in src/lib',
    'add docstrings to all functions',
    'for each endpoint, add request validation and a test',
    'convert all of the class components to hooks',
    'fix the bug in a.ts, b.ts, c.ts, d.ts and e.ts',
    'Do this:\n- add login\n- add logout\n- add signup\n- add password reset\n- add profile page',
  ]) assert.equal(big(p), true, p);
  for (const p of [
    'add a login page',
    'rename getUser to fetchUser in all files',
    'fix the race condition in the queue',
    'Do these:\n- rename a to b\n- add a slugify module\n- add a cart module',
    'show all users on the page',
  ]) assert.equal(big(p), false, p);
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
