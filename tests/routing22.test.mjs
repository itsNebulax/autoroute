import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fastRoute } from '../plugins/autoroute/lib/tier.mjs';

const sorted = (prompt, main) => fastRoute(prompt, { delegate: 'tier' }, main).note?.match(/autoroute:(\w+)-worker/)?.[1] ?? 'stays';
const all = (main, target, prompts) => { for (const p of prompts) assert.equal(sorted(p, main), target, p); };

test('what must not be touched is not the job', () => {
  all('haiku', 'stays', ['change the button text to Sign up. Do not touch the animation system.', 'make the login button wider. Do not change the architecture.']);
  all('opus', 'haiku', ['add tests to every module in src. Do not touch the animation system.']);
});

test('3D work is recognised within one sentence', () => {
  all('haiku', 'stays', ['fix the bug where the form submits twice. The walk animation already works.']);
  all('haiku', 'opus', ['animate the door. Also add comments to the code.', 'The door animation looks bad. Rebuild it.']);
});

test('risk or length alone does not make a message wait for Node', () => {
  assert.equal(fastRoute(`add a login page ${'with a clear layout '.repeat(600)}`, {}, 'haiku').wait, false);
  assert.equal(fastRoute('fix the race condition in save()', {}, 'haiku').wait, true);
});

test('effects and film work go to Opus, mentions of them do not', () => {
  all('haiku', 'opus', ['make a sword slash effect with sparks and a trail', 'need a cutscene where the ship crashes into the bay', 'create idle anims for the wolf boss', 'add a post-processing shader with bloom', 'animate the mail truck in blender', 'erstelle eine explosion mit rauch und funken']);
  all('haiku', 'stays', ['make the particles blue', 'fix the side effect in useEffect, it runs twice', 'fix the effect cleanup, effects run twice on mount', 'fix the crash when the enemy dies during the cutscene', 'the explosion looks great now, thanks', 'write a mail to tom about the new particle effects', 'show a flash message after login']);
  all('haiku', 'stays', ['make a weather app page with fog, smoke and dust levels']);
});

test('the same edit in many files goes from Opus to Haiku, with or without a verb', () => {
  all('opus', 'haiku', ['types for the 12 modules in packages/core', 'all 28 scripts need a header comment', 'replace console.log with logger.debug in all 50 files', 'add a copyright header to every source file']);
  all('opus', 'stays', ['split this file into 12 modules', 'the types for all modules are done', 'tests for all modules are failing', 'limit uploads to 20 files', 'run tests for all packages', 'do all modules need tests?', 'not every file needs a header', 'add cors headers to all endpoints', 'create a script to replace foo with bar in 30 files', 'rename getCwd to cwd across all 60 files', 'replace the old api in all 30 services and deploy to production']);
});

test('hostile text stays fast', () => {
  for (const p of ['a'.repeat(3000), 'build '.repeat(500), 'smoke fog '.repeat(300), 'make a new x '.repeat(230), 'all 20 files need '.repeat(160), 'menu, '.repeat(500), '- '.repeat(1500)]) {
    fastRoute(p, { delegate: 'tier' }, 'haiku');
    const t = performance.now();
    fastRoute(p, { delegate: 'tier' }, 'haiku');
    assert.ok(performance.now() - t < 100, p.slice(0, 20));
  }
});

test('a word near an effect does not make it effects work', () => {
  all('haiku', 'stays', ['add an explosion sound when the bomb hits', 'make the explosion sound quieter and shorter', 'change the fog and lighting color to blue in the lobby', 'make the flash and the glow on the sword a bit smaller', 'fix the null check in the particle emitter pool class', 'create a spark job that reads the dust collection and writes parquet', 'make a flash sale banner and lighting deals row', 'make the sparks and debris pick up give 5 coins', 'delete old meteors and craters after 10 seconds to fix lag', 'create an effect that fetches the user when the id changes', 'animations for mobile users lag badly', 'explosions in the arena cause lag and drop frames']);
  all('haiku', 'opus', ['make an explosion that throws the crates around', 'i need a walk animation for the horse']);
});

test('a report about many files is no large job', () => {
  all('opus', 'stays', ['tests in all packages take forever', 'logging in every service keeps filling the disk', 'types in all modules seem wrong, why', 'comments in all files explain the old api', 'docs for all modules live in /docs', 'tests for all modules, how long would that take?', 'all packages need tests to pass before we merge']);
  all('haiku', 'stays', ['replace the logo in 10 pages']);
});

test('chores, commands and values on a screen or a game are no large interface job', () => {
  all('haiku', 'stays', ['quests: fix typo in 1, 2 and 3', 'the menu: rename play to start, quit to exit, and options to settings', 'enemies: set hp to 100, damage 5, speed 3', 'inventory: remove the sword, shield and potion', 'rounds: 3, time: 60, players: 8', "pets, eggs and coins don't save, fix it", 'build the page, run the tests, and commit', 'build the game, run it and tell me the fps', 'rebuild the page: clear the cache, restart and check', 'create a form with name, email and password', 'when i create a page with tabs, images and links it crashes on save', 'make a quest where you collect 5 apples, 3 pears and a hat', 'add a new settings page with a toggle, a slider and a button', 'design a menu: burger, fries and coke for the restaurant']);
});

test('a limit ends where the request starts', () => {
  all('haiku', 'opus', ['without touching the ui animate the castle door', 'dont change the colors just make a 3d model of a sword']);
  all('haiku', 'stays', ["don't touch the create page animation, fix the typo in the header", 'do not change the ui or add animations to the door, just rename the class']);
  all('opus', 'haiku', ['without changing the api add tests to every module']);
  all('opus', 'stays', ['without changing the api delete the users and add tests to every module']);
});

test('a list or a mail inside 3D work does not cancel it, making one does not start it', () => {
  all('haiku', 'opus', ['build a 3d dungeon and show me a list of rooms you made', 'make an animation of a dragon flying to a list of waypoints', 'add a fire vfx to the sword with ideas from the reference']);
  all('haiku', 'stays', ['write a mail to tom about the new animation', 'make a commit with the new shader files', 'create a folder called animations']);
});

test('a pin starts no worker for a light task when the session model is unknown', () => {
  assert.equal(fastRoute('fix the typo in the README', { pin: 'sonnet' }, null).wait, false);
  assert.equal(fastRoute('add a login page', { pin: 'sonnet' }, null).wait, true);
});

test('sorting long and odd messages takes about a millisecond', () => {
  const prose = 'The player walks into the shop and opens the inventory. ';
  for (const part of [prose, '\n', '\r\n', ' ', 'a-', 'a/', 'x\n', "didn't work ", 'make a ', '! ']) {
    const runs = Array.from({ length: 41 }, (_, i) => {
      const text = 'animate it. ' + i + part.repeat(20_000 / part.length); // a new text each time, so nothing is remembered
      const start = performance.now();
      fastRoute(text, { delegate: 'tier' }, 'haiku');
      return performance.now() - start;
    });
    const median = runs.sort((a, b) => a - b)[20];
    assert.ok(median < 4, JSON.stringify(part) + ' ' + median); // about 1 ms here; test machines are slower
  }
});
