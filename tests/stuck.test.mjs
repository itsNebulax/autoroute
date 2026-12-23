import assert from 'node:assert/strict';
import test from 'node:test';
import { checkFailed } from '../plugins/autoroute/lib/stuck.mjs';

const cases = [
  [true, 'node --test 2>&1 | tail', '✖ adds (1ms)\nℹ pass 1\nℹ fail 1'],
  [false, 'node --test', '✔ adds\nℹ pass 10\nℹ fail 0'],
  [true, 'npx jest', 'Tests:       1 failed, 12 passed, 13 total'],
  [false, 'npx jest', 'Tests:       12 passed, 12 total'],
  [true, 'pytest -q', '2 failed, 10 passed in 0.12s'],
  [false, 'pytest -q', '10 passed in 0.12s'],
  [true, 'npx tsc --noEmit', "a.ts(3,1): error TS2304: Cannot find name 'x'."],
  [true, 'npm run lint', '✖ 3 problems (3 errors, 0 warnings)'],
  [true, 'cargo test', 'test result: FAILED. 3 passed; 1 failed'],
  [false, 'cargo test', 'test result: ok. 4 passed; 0 failed'],
  [true, 'go test ./...', '--- FAIL: TestX (0.00s)\nFAIL'],
  [false, 'go test ./...', 'ok  \tpkg\t0.1s'],
  [true, 'npm test; echo "exit $?"', 'exit 1'],
  [null, 'ls -la', '3 errors'],
  [null, 'git log', 'fix 2 failed tests'],
  [null, 'npm run build', 'compiling'],
];
for (const [want, command, output] of cases) test(`${want}: ${command} => ${output.split('\n').at(-1)}`, () => assert.equal(checkFailed(command, output, false), want));

test('a check that exits with an error failed', () => assert.equal(checkFailed('npm test', '', true), true));
test('huge output stays fast', () => {
  const start = performance.now();
  checkFailed('npm test', 'a 1 '.repeat(500_000), false);
  assert.ok(performance.now() - start < 500);
});
