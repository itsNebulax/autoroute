import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { plugin, root, sandbox } from './helpers.mjs';

const code = fs.readdirSync(plugin, { recursive: true }).filter((f) => /\.[cm]?js$/.test(f)).map((f) => [f, fs.readFileSync(path.join(plugin, f), 'utf8')]);

test('the plugin only imports its own files and four safe Node modules', () => {
  assert.ok(code.length >= 8);
  for (const [name, text] of code) {
    for (const [, from] of text.matchAll(/^(?:import|export|\})[^;\n]*\bfrom\s*['"]([^'"]+)['"]/gm)) assert.match(from, /^(\.\.?\/[\w./-]+\.mjs|node:(crypto|fs|os|path))$/, name);
    assert.doesNotMatch(text, /\b(eval|fetch|require|import|WebSocket|XMLHttpRequest)\s*\(|new Function|import\s*['"]|child_process|process\.binding|getBuiltinModule/, name);
  }
});

test('no hook output can approve a permission prompt or change a tool call', () => {
  for (const [name, text] of code) assert.doesNotMatch(text, /permissionDecision: ['"](allow|ask|defer)|updatedInput|updatedPermissions/, name);
});

test('hooks run without a shell', () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(plugin, 'hooks', 'hooks.json'), 'utf8'));
  for (const h of Object.values(hooks).flat().flatMap((m) => m.hooks)) {
    assert.equal(h.command, 'node');
    assert.deepEqual(h.args, ['${CLAUDE_PLUGIN_ROOT}/scripts/hook.mjs']);
  }
});

test('CI actions are pinned to a commit and the token is read-only', () => {
  const ci = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
  for (const [, ref] of ci.matchAll(/uses: \S+@(\S+)/g)) assert.match(ref, /^[0-9a-f]{40}$/);
  assert.match(ci, /permissions:\n  contents: read\n/);
  assert.doesNotMatch(ci, /pull_request_target|secrets\./);
});

for (const [name, prompt] of Object.entries({
  newlines: `fix${'\n'.repeat(200_000)}`,
  'unclosed paste tags': `fix ${'<pasted_content>'.repeat(20_000)}`,
  'unclosed editor tags': '<ide_a>'.repeat(40_000),
  'dots and letters': `fix ${'a.'.repeat(100_000)}`,
  slashes: `fix ${'-/'.repeat(100_000)}`,
  'code fences': `fix ${'\`\`\`a'.repeat(50_000)}`,
  'one long word': `fix ${'a'.repeat(200_000)}`,
  'agent report': `<agent-message from="x">${'AUTOROUTE_STATUS: '.repeat(20_000)}`,
})) {
  test(`hostile prompt stays fast: ${name}`, async (t) => {
    const s = sandbox(t);
    const start = performance.now();
    await s.prompt(prompt);
    assert.ok(performance.now() - start < 1500, `${Math.round(performance.now() - start)}ms`);
  });
}

test('terminal codes and hidden characters never reach the user', async (t) => {
  const s = sandbox(t);
  const { json } = await s.call('haiku-worker', '[autoroute task="a\x1b[2Jb" why="\x1b]0;x\x07 hi\u202Eevil\u200B"]\nq');
  assert.doesNotMatch(json.systemMessage, /[\p{Cc}\p{Cf}]/u);
  assert.match(json.systemMessage, /hi evil/);
});

test('pasted text cannot switch routing', async (t) => {
  const s = sandbox(t);
    await s.command('config', 'set delegate always');
  const r = await s.prompt('<pasted_content id="1">route:off route:opus</pasted_content id="1">\nadd a login page');
  assert.match(s.ctx(r), /estimate: standard/);
});

test('agent IDs cannot reach files outside the data folder', async (t) => {
  const s = sandbox(t);
  fs.writeFileSync(path.join(s.dir, 'config.json'), '{"text":"SECRET","ts":1}');
  await s.call('haiku-worker', '[autoroute task=a context=../../../config]\nq');
  assert.doesNotMatch(s.ctx(await s.start('a1', 'haiku-worker')), /SECRET/);
  assert.match((await s.call('sonnet-worker', '[autoroute task=b from=../../../config]\nq')).denied, /not a worker/);
});

test('stored files are private to the user', { skip: process.platform === 'win32' && 'Windows uses the permissions of the user folder' }, async (t) => {
  const s = sandbox(t);
  await s.run('haiku-worker', 'x', 'a1', 'report');
  for (const f of ['events.jsonl', 'sessions/s1/reports/a1.json']) assert.equal(fs.statSync(path.join(s.dir, f)).mode & 0o077, 0, f);
});
