import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DEFAULTS, sanitize } from '../plugins/autoroute/lib/config.mjs';
import { sandbox } from './helpers.mjs';

test('invalid values fall back one by one', () => {
  const c = sanitize({ mode: 'turbo', maxParallel: 999, maxEscalations: 1, models: { heavy: 'fable', light: 'gpt' }, rules: { light: ['ok', 5, ''] } });
  assert.equal(c.mode, DEFAULTS.mode);
  assert.equal(c.maxParallel, DEFAULTS.maxParallel);
  assert.equal(c.maxEscalations, 1);
  assert.deepEqual(c.models, { light: 'haiku', standard: 'sonnet', heavy: 'fable' });
  assert.deepEqual(c.rules.light, ['ok']);
  assert.deepEqual(DEFAULTS.rules.light, []);
});

test('mode, set and rules persist', async (t) => {
  const s = sandbox(t);
  assert.match(await s.command('mode', 'eco'), /set to eco/);
  assert.match(await s.command('mode', 'turbo'), /Unknown mode/);
  assert.match(await s.command('config', 'set maxparallel 2'), /maxParallel is now 2/);
  assert.match(await s.command('config', 'set maxParallel 0'), /accepts: 1-16/);
  assert.match(await s.command('config', 'set __proto__ x'), /Unknown setting/);
  assert.match(await s.command('config', 'add-rule heavy "Payment Gateway"'), /count as heavy/);
  const saved = JSON.parse(fs.readFileSync(path.join(s.dir, 'config.json'), 'utf8'));
  assert.equal(saved.mode, 'eco');
  assert.equal(saved.maxParallel, 2);
  assert.deepEqual(saved.rules.heavy, ['payment gateway']);
  assert.match(await s.command('config'), /payment gateway/);
  assert.match(await s.command('config', 'remove-rule heavy payment gateway'), /Removed/);
  assert.match(await s.command('config', 'reset'), /defaults/);
});

test('a broken config file is reported and kept', async (t) => {
  const s = sandbox(t);
  fs.writeFileSync(path.join(s.dir, 'config.json'), '{ oops');
  assert.match(await s.command('status'), /not valid JSON/);
  await s.command('mode', 'eco');
  assert.equal(fs.readFileSync(path.join(s.dir, 'config.json.bad'), 'utf8'), '{ oops');
});

test('disable stops estimates and enable brings them back', async (t) => {
  const s = sandbox(t);
    await s.command('config', 'set delegate always');
  await s.command('disable');
  assert.equal((await s.prompt('add a login page')).out, '');
  assert.match(await s.command('status'), /AutoRoute is off/);
  await s.command('enable');
  assert.match(s.ctx(await s.prompt('add a login page')), /sonnet-worker/);
});
