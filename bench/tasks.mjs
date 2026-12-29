// Each task: files to start from, a prompt, and a hidden check the model never sees.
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
