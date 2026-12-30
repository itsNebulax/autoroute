import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { root } from './helpers.mjs';

/** Runs the hidden check of the console task against four small finished pages. */
function check(t, { label = '<label for="e">Email</label>', quote = '"' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autoroute-console-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const classes = 'button card input select badge alert table tabs modal avatar nav footer pagination progress toggle breadcrumb'.split(' ').map((c) => `<i class="ui-${c}"></i>`).join('');
  const pages = {
    home: ['/', `${classes}Dashboard Invoice due soon Storage 62% used<p role="alert"></p><p role="progressbar" aria-valuenow="62" aria-valuemin="0" aria-valuemax="100"></p>`],
    users: ['/users', '<table><th scope="col">Name</th><th scope="col">Role</th></table>Ada Admin Lin Viewer'],
    billing: ['/billing', 'Plan Pro Upgrade Cancel plan<div role="dialog" aria-modal="true" aria-labelledby="m"><h2 id="m">Confirm</h2></div>'],
    settings: ['/settings', `<div role="tablist"><b role="tab" aria-selected="true">Profile</b><b role="tab" aria-selected="false">Security</b></div>Language Newsletter Email${label}<input id="e" name="email" type="email">`],
  };
  fs.mkdirSync(path.join(dir, 'src/pages'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'styles'));
  for (const [name, [href, body]] of Object.entries(pages)) fs.writeFileSync(path.join(dir, 'src/pages', `${name}.mjs`), `export const ${name} = ({ theme = 'light' } = {}) => '<html data-theme="' + theme + '"><a href="${href}" aria-current="page">x</a>' + ${JSON.stringify(body)};\n`);
  const colors = ['bg', 'surface', 'text', 'accent', 'danger'].map((c) => `--color-${c}: #123;`).join('');
  fs.writeFileSync(path.join(dir, 'styles/tokens.css'), `:root {${colors}}\n[data-theme=${quote}dark${quote}] {${colors}}`);
  fs.copyFileSync(path.join(root, 'bench/checks/console.mjs'), path.join(dir, 'check.mjs'));
  return spawnSync(process.execPath, ['check.mjs'], { cwd: dir, encoding: 'utf8' }).stderr.match(/AssertionError[^\n\r]*/)?.[0] ?? 'pass';
}

test('the console check needs a label for every field', (t) => {
  assert.equal(check(t), 'pass');
  assert.match(check(t, { label: '' }), /settings label for input/);
});

test('the console check accepts single quotes in a CSS selector', (t) => assert.equal(check(t, { quote: "'" }), 'pass'));
