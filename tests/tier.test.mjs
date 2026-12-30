import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.mjs';

test('delegate tier hands over only what is worth a second model', async (t) => {
  const s = sandbox(t);
  await s.command('config', 'set delegate tier');
  await s.hook('PostModelSwitch', { to_model: 'claude-haiku-5-5' });
  const to = async (p) => s.ctx(await s.prompt(p)).match(/autoroute:(\w+)-worker/)?.[1] ?? 'stays';
  for (const p of ['make a 3d model of a chair', 'animate the door', 'render the scene', 'fix the walk animation']) assert.equal(await to(p), 'opus', p);
  assert.equal(await to('fix the race condition in the message queue'), 'stays', 'bugs are tried here first');
  assert.match(s.ctx(await s.prompt('the animation is still broken')), /did not work.*opus-advisor/);
  assert.equal(await to('redesign every screen of the shop ui'), 'stays');
  assert.equal(await to('add tests and input validation to every module in src'), 'stays', 'never to a pricier model');
  // A worker starts from nothing, so ordinary work costs more handed over than done here.
  for (const p of ['edit the shop ui', 'change the gameplay so jumps are higher', 'add a Quit button to the menu', 'fix the bug in my script', 'edit my calendar', 'write a text to my friend', 'how far is the render now', 'what is a 3d model?', 'u remember the 3d sniper u built on blender', 'save your progress to the obsidian vault']) assert.equal(await to(p), 'stays', p);
});
