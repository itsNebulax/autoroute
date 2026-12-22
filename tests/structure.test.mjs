import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { plugin, root } from './helpers.mjs';

const json = (...p) => JSON.parse(fs.readFileSync(path.join(...p), 'utf8'));
const front = (file) => Object.fromEntries(fs.readFileSync(file, 'utf8').split(/^---\r?$/m)[1].trim().split(/\r?\n/).map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));

test('marketplace and plugin names match', () => {
  const [entry] = json(root, '.claude-plugin', 'marketplace.json').plugins;
  assert.equal(entry.name, json(plugin, '.claude-plugin', 'plugin.json').name);
  assert.ok(fs.existsSync(path.join(root, entry.source)));
});

test('agents use model aliases and cannot delegate', () => {
  for (const f of fs.readdirSync(path.join(plugin, 'agents'))) {
    const a = front(path.join(plugin, 'agents', f));
    assert.equal(`${a.name}.md`, f);
    assert.equal(a.model, a.name.split('-')[0]);
    assert.ok(a.disallowedTools === 'Agent' || (a.tools && !/Agent|Task/.test(a.tools)), f);
  }
});

test('the reviewer cannot edit', () => {
  assert.doesNotMatch(front(path.join(plugin, 'agents', 'sonnet-reviewer.md')).tools, /Edit|Write/);
});

test('every command skill is wired to the hook', () => {
  const { matcher } = json(plugin, 'hooks', 'hooks.json').hooks.UserPromptExpansion[0];
  for (const name of fs.readdirSync(path.join(plugin, 'skills'))) {
    assert.equal(front(path.join(plugin, 'skills', name, 'SKILL.md')).name, name);
    assert.equal(new RegExp(matcher).test(`autoroute:${name}`), name !== 'route', name);
  }
});

test('no pinned model IDs in the plugin', () => {
  for (const f of fs.readdirSync(plugin, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())) {
    assert.doesNotMatch(fs.readFileSync(path.join(f.parentPath ?? f.path, f.name), 'utf8'), /claude-(haiku|sonnet|opus|fable)-\d/, f.name);
  }
});
