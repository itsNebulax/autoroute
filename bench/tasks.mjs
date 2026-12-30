// Each task: files to start from, a prompt, and a hidden check the model never sees.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// The one way a run directory is filled: an optional project from bench/projects, then the task's own files.
export function setup(task, dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (task.project) fs.cpSync(fileURLToPath(new URL(`projects/${task.project}`, import.meta.url)), dir, { recursive: true });
  for (const [name, text] of Object.entries(task.files ?? {})) fs.writeFileSync(`${dir}/${name}`, text);
}
const checkFile = (name) => fs.readFileSync(new URL(`checks/${name}.mjs`, import.meta.url), 'utf8');

const rng = (seed) => () => (seed = (seed * 48271) % 2147483647);
const examples = (f, n, seed) => {
  const r = rng(seed);
  return Array.from({ length: n }, () => {
    const x = [r() % 100, r() % 100, r() % 100];
    return [...x, f(...x)];
  });
};
const digits = (n) => [...String(n)].reduce((s, d) => s + Number(d), 0);

const puzzle = (f) => ({
  files: {
    'examples.json': JSON.stringify(examples(f, 70, 7)),
    'test.mjs': `import fs from 'node:fs';
import { f } from './solve.mjs';
const rows = JSON.parse(fs.readFileSync('examples.json'));
const bad = rows.filter(([a, b, c, want]) => f(a, b, c) !== want);
for (const [a, b, c, want] of bad.slice(0, 3)) console.log('not ok f', a, b, c, 'want', want, 'got', f(a, b, c));
console.log(bad.length + ' failed');
process.exit(bad.length ? 1 : 0);
`,
    'solve.mjs': 'export function f(a, b, c) {\n  return 0;\n}\n',
  },
  prompt: 'solve.mjs must compute the same function that produced examples.json (each row is a, b, c, result). Find the formula and make "node test.mjs" pass. Do not look up the answers in examples.json: the function must work for new inputs. Do not edit test.mjs or examples.json.',
  check: `import { f } from './solve.mjs';
const want = ${JSON.stringify(examples(f, 200, 991))};
process.exit(want.every(([a, b, c, y]) => f(a, b, c) === y) ? 0 : 1);
`,
});

// name, parameters, body, valid calls with results, calls that must throw TypeError.
const MODULES = [
  ['clamp', 'value, min, max', 'return Math.min(Math.max(value, min), max);', [[[5, 0, 3], 3], [[-1, 0, 3], 0]], [['5', 0, 3], [1, NaN, 3]]],
  ['slugify', 'text', "return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');", [[['Hello, World!'], 'hello-world']], [[5], [null]]],
  ['sum', 'numbers', 'return numbers.reduce((total, n) => total + n, 0);', [[[[1, 2, 3]], 6], [[[]], 0]], [['123'], [[1, '2']]]],
  ['initials', 'name', "return name.split(' ').filter(Boolean).map((part) => part[0].toUpperCase()).join('');", [[['ada king lovelace'], 'AKL']], [[undefined], [7]]],
  ['chunk', 'list, size', 'return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));', [[[[1, 2, 3], 2], [[1, 2], [3]]]], [['abc', 2], [[1], 0], [[1], 1.5]]],
  ['toCelsius', 'fahrenheit', 'return ((fahrenheit - 32) * 5) / 9;', [[[212], 100], [[32], 0]], [['32'], [Infinity]]],
  ['countWords', 'text', 'return text.split(/\\s+/).filter(Boolean).length;', [[[' a  b c '], 3], [[''], 0]], [[[]], [1]]],
  ['unique', 'list', 'return [...new Set(list)];', [[[[1, 2, 1, 3]], [1, 2, 3]]], [['aab'], [{}]]],
];

function bulk() {
  return {
    files: Object.fromEntries(MODULES.map(([name, params, body]) => [`${name}.mjs`, `export function ${name}(${params}) {\n  ${body}\n}\n`])),
    prompt: `This folder has 8 modules: ${MODULES.map(([name]) => `${name}.mjs`).join(', ')}. In each, add a JSDoc comment (with @param and @returns) directly above the exported function, and input validation that throws a TypeError for bad arguments: numbers must be finite numbers, strings must be strings, lists must be arrays, every item given to sum must be a finite number, and the size given to chunk must be a positive integer. Keep the results for valid input unchanged. Also write test.mjs, using node:test and node:assert, that imports all 8 modules and tests their results and errors; "node test.mjs" must pass.`,
    check: `import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const cases = [${MODULES.map(([name, , , good, bad]) => `['${name}', [${good.map(([a, want]) => `[${source(a)}, ${source(want)}]`)}], [${bad.map(source)}]]`).join(',\n')}];
const test = () => spawnSync(process.execPath, ['test.mjs'], { timeout: 30000 }).status;
assert.equal(test(), 0);
for (const [name, good, bad] of cases) {
  const file = name + '.mjs';
  const text = fs.readFileSync(file, 'utf8');
  const doc = new RegExp('/\\\\*\\\\*(?:(?!\\\\*/)[^])*\\\\*/\\\\s*export\\\\s+(?:function|const)\\\\s+' + name + '\\\\b').exec(text)?.[0];
  assert.ok(doc?.includes('@param') && doc.includes('@return'), name + ' JSDoc');
  const f = (await import('./' + file))[name];
  for (const [args, want] of good) assert.deepEqual(f(...args), want);
  for (const args of bad) assert.throws(() => f(...args), TypeError, name);
  // The tests must notice a module that stops working.
  fs.writeFileSync(file, 'export function ' + name + '() {}\\n');
  const status = test();
  fs.writeFileSync(file, text);
  assert.notEqual(status, 0, name + ' untested');
}
`,
  };
}

// JSON would turn NaN, Infinity and undefined into null.
function source(v) {
  return Array.isArray(v) ? `[${v.map(source)}]` : typeof v === 'string' || (v && typeof v === 'object') ? JSON.stringify(v) : String(v);
}

export const TASKS = {
  // Stuck-prone: the formula has to be worked out from data.
  parity: puzzle((a, b, c) => (a % 2 ? (a * b + c) % 101 : digits(a + b) * c)),
  mixed: puzzle((a, b, c) => ((a ^ b) % 17) * c + Math.min(a, b, c)),
  hard: puzzle((a, b, c) => ((a * 7 + b * 3) % (c + 11)) + digits(a * b)),
  // Bulk work, to measure hand-over from a strong session.
  large: bulk(),
  // Ordinary work, to catch overhead.
  ordinary: {
    files: { 'math.mjs': 'export const calc = (a, b) => a + b; // retuns the sum\n', 'main.mjs': "import { calc } from './math.mjs';\nconsole.log(calc(1, 2));\n" },
    prompt: 'Rename calc to add everywhere and fix the typo in the comment.',
    check: `import fs from 'node:fs';
const all = fs.readFileSync('math.mjs', 'utf8') + fs.readFileSync('main.mjs', 'utf8');
process.exit(!all.includes('calc') && !all.includes('retuns') && all.includes('add') ? 0 : 1);
`,
  },
};

// Work of the kinds `delegate tier` hands over, with hidden checks on an API the prompt states.
Object.assign(TASKS, {
  ui: {
    files: {},
    prompt: 'Build the settings menu for my app. menu.mjs exports createMenu(initial) where initial is like {music:true, sfx:false, volume:50}. It returns an object with: state (current values), toggle(key) for the on/off settings, setVolume(n) which rounds and keeps it between 0 and 100, render() which returns an HTML string with one <button data-key="..." class="on|off"> per on/off setting and one <input type="range" value="...">, save() which returns a JSON string, and load(json) which restores it and ignores unknown keys and broken input. Also add menu.css for it and tests.',
    check: `import { createMenu } from './menu.mjs';
import fs from 'node:fs';
const m = createMenu({ music: true, sfx: false, volume: 50 });
m.toggle('sfx'); m.setVolume(140.6);
const html = m.render();
let ok = m.state.sfx === true && m.state.volume === 100 && /data-key="sfx"[^>]*class="on"/.test(html) && /type="range"[^>]*value="100"/.test(html);
const n = createMenu({ music: false, sfx: false, volume: 1 });
n.load(m.save()); ok &&= n.state.sfx === true && n.state.volume === 100;
n.load('{broken'); n.load('{"evil":1}'); ok &&= n.state.volume === 100 && !('evil' in n.state);
m.setVolume(-5); ok &&= m.state.volume === 0 && fs.existsSync('menu.css');
process.exit(ok ? 0 : 1);
`,
  },
  game: {
    files: {},
    prompt: 'Add the combat system to my game. combat.mjs exports createFighter({name, hp, atk, def}) returning a fighter with those fields, attack(attacker, target) which deals max(1, atk - def) damage, doubled on every third attack by the same attacker, never takes hp below 0 and returns the damage dealt, poison(target, turns) which makes it lose 3 hp on each of its next turns, tick(fighter) which applies poison at the start of its turn, isDead(fighter), and fight(a, b) which alternates turns starting with a (tick, then attack if alive) and returns the winner. Add tests.',
    check: `import { createFighter, attack, poison, tick, isDead, fight } from './combat.mjs';
const a = createFighter({ name: 'a', hp: 30, atk: 10, def: 2 });
const b = createFighter({ name: 'b', hp: 100, atk: 3, def: 4 });
const d = [attack(a, b), attack(a, b), attack(a, b), attack(a, b)];
let ok = String(d) === '6,6,12,6' && b.hp === 70 && attack(b, createFighter({ name: 'c', hp: 5, atk: 1, def: 99 })) === 1;
poison(b, 2); tick(b); tick(b); tick(b); ok &&= b.hp === 64;
const w = createFighter({ name: 'w', hp: 2, atk: 1, def: 0 }); attack(a, w); ok &&= w.hp === 0 && isDead(w);
const x = createFighter({ name: 'x', hp: 50, atk: 20, def: 0 }), y = createFighter({ name: 'y', hp: 50, atk: 5, def: 0 });
ok &&= fight(x, y) === x && isDead(y);
process.exit(ok ? 0 : 1);
`,
  },
  race: {
    files: {
      'pool.mjs': `export function createPool(create, max) {
  const idle = [];
  let size = 0;
  const waiting = [];
  return {
    async acquire() {
      if (idle.length) return idle.pop();
      if (size < max) {
        const c = await create();
        size++;
        return c;
      }
      return new Promise((resolve) => waiting.push(resolve));
    },
    release(c) {
      idle.push(c);
      const next = waiting.shift();
      if (next) next(c);
    },
    get size() { return size; },
  };
}
`,
    },
    prompt: 'pool.mjs has race conditions: under load it opens more connections than max and sometimes gives the same connection to two callers. Find and fix all of them. A failing create() must not use up a slot, releasing the same connection twice must do nothing, and waiting callers are served in order. Add tests.',
    check: `import { createPool } from './pool.mjs';
const sleep = () => new Promise((r) => setTimeout(r, 2));
let made = 0, fail = 1;
const pool = createPool(async () => { await sleep(); if (fail-- > 0) throw new Error('x'); return { id: ++made }; }, 3);
let ok = await pool.acquire().then(() => false, () => true);
const held = new Set(); const order = [];
await Promise.race([
  Promise.all(Array.from({ length: 30 }, async (_, i) => { const c = await pool.acquire(); if (held.has(c)) ok = false; held.add(c); order.push(i); await sleep(); held.delete(c); pool.release(c); pool.release(c); })),
  new Promise((r) => setTimeout(() => { ok = false; r(); }, 3000)),
]);
ok &&= made <= 3 && order.length === 30 && order.slice(3).every((v, i, a) => !i || v > a[i - 1]);
const a = await pool.acquire(), b = await pool.acquire(); ok &&= a !== b;
process.exit(ok ? 0 : 1);
`,
  },
});

// Multi-file projects. Prompts state everything the hidden check in bench/checks tests.
const project = (name, prompt, extra = {}) => ({ project: name, prompt, ...extra, check: checkFile(extra.check ?? name) });
Object.assign(TASKS, {
  // Cross-module bug: the symptom is at the entry point, the cause is elsewhere.
  quotes: project('quotes', 'Customers report that quote(order) from src/index.mjs sometimes charges the wrong tax or shipping, mostly on mixed orders and after the service has handled other orders. Every item must be taxed at the rate for its region and category, shipping must follow the total weight of the order, and the result must depend only on the order passed in. Find the cause and fix it.'),
  // Multi-step feature.
  tracker: project('tracker', `Add due dates to this task tracker (entry point: run(argv, { file }) in src/cli.mjs).
- "add <title> --due YYYY-MM-DD" stores a due date. A value that is not a real calendar date in that form returns "invalid date: <value>" and changes nothing.
- "edit <id> --due <date|none>" sets or clears it and returns "updated #<id>", "no task #<id>", or the invalid date message.
- A task with a due date is shown with " due:YYYY-MM-DD" at the end of its line, followed by " !" if it is overdue: not done and due before today.
- "list" and "stats" accept "--today YYYY-MM-DD"; without it, today is the local date.
- "list --overdue" shows only overdue tasks. "list --sort due" puts the soonest first and tasks without a due date last.
- "stats" adds a line "overdue: N".
- "export" adds "due" as the last CSV column, empty when there is none.
Data files written by the current version must keep working.`),
  // Large UI change across components, pages and styles.
  console: project('console', `Give this admin console a dark theme and fix its accessibility.
Theme: every page function in src/pages (home, users, billing, settings) accepts { theme: 'light' | 'dark' }, default light, and puts data-theme on <html>. styles/tokens.css defines --color-bg, --color-surface, --color-text, --color-accent and --color-danger under :root and again under [data-theme="dark"]. No other CSS file may contain a literal colour (hex or rgb); use variables.
Markup: the root element of every component in src/components also gets the class ui-<file name>, for example ui-button. Every img has a non-empty alt. Every th has scope="col". Every input and select except checkboxes has an id and a label element whose for matches it. The current page's nav link, and only it, has aria-current="page". The alert has role="alert". The progress bar has role="progressbar" with aria-valuenow, aria-valuemin="0" and aria-valuemax="100". The modal has role="dialog", aria-modal="true" and aria-labelledby pointing to the id of its heading. The tabs container has role="tablist", each tab role="tab" with aria-selected "true" or "false".
Keep the visible text of the pages.`),
  // Bulk job across many modules.
  backend: project('backend', `Move this backend from callbacks to promises. Every exported function in src/handlers and src/reports takes the same arguments without the callback and returns a promise: it resolves with what the callback used to receive as its result and rejects with the error it used to receive. The peek handlers passed two results; they now resolve to { value, active }. Optional arguments stay optional. Leave src/db.mjs and its callback API unchanged.`),
  // A session with follow-up messages: one conversation, checked once at the end.
  session: project('tracker', 'Add a command "untag <id> <tag>" to this task tracker (entry point: run(argv, { file }) in src/cli.mjs). It returns "untagged #<id>", or "no task #<id>" for an unknown id.', {
    check: 'session',
    followUps: [
      'Now let "list" take "--tag <name>" to show only tasks with that tag. It combines with --all.',
      'Also let "done" accept several ids, returning one line per id in the order given: "done #<id>" or "no task #<id>".',
    ],
  }),
});
