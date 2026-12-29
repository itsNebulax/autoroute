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
  [true, 'npx tsc --noEmit | head', "a.ts(3,1): error TS2304: Cannot find name 'x'."],
  [true, 'npm run lint', '✖ 3 problems (3 errors, 0 warnings)'],
  [true, 'cargo test', 'test result: FAILED. 3 passed; 1 failed'],
  [false, 'cargo test', 'test result: ok. 4 passed; 0 failed'],
  [true, 'go test ./...', '--- FAIL: TestX (0.00s)\nFAIL'],
  [false, 'go test ./...', 'ok  \tpkg\t0.1s'],
  [true, 'npm test; echo "exit $?"', 'exit 1'],
  [null, 'ls -la', '3 errors'],
  [null, 'git log', 'fix 2 failed tests'],
  [false, 'npm run build', 'compiling'],
  // the runner's summary decides, whatever else was printed
  [false, 'npm test 2>&1 | tail', '2 errors found in fixture\nTests:       14 passed, 14 total'],
  [false, 'node --test | tail', '✖ 3 problems\nerror TS1 in fixture\nℹ pass 5\nℹ fail 0'],
  [false, 'pytest | tail', 'ERROR root: 1 failed login\n===== 5 passed in 0.12s ====='],
  [false, 'npm run lint | tail', '✖ 4 problems (0 errors, 4 warnings)'],
  [false, 'npx vitest run | tail', 'stderr: 1 failed\n Test Files  3 passed (3)\n      Tests  10 passed (10)'],
  [false, 'cargo test | tail', 'error[E0001] in a doc test\ntest result: ok. 4 passed; 0 failed'],
  [false, 'python -m unittest | tail', 'ERROR: 3 failed\nRan 5 tests in 0.1s\n\nOK'],
  [true, 'python -m unittest | tail', 'Ran 5 tests in 0.1s\n\nFAILED (failures=1)'],
  [true, 'npx jest | tail', 'Test Suites: 1 failed, 2 passed, 3 total\nTests:       12 passed, 12 total'],
  [true, 'npx mocha | tail', '  12 passing (20ms)\n  1 failing'],
  [true, 'go test ./... | tail', 'ok  \ta\t0.1s\n--- FAIL: TestX (0.00s)\nFAIL\nFAIL\tb\t0.1s'],
  // the next check in a chain has its own result
  [true, 'npm test; npx tsc | tail', "ℹ fail 0\nsrc/a.ts(3,1): error TS2304: Cannot find name 'x'."],
  [true, 'npm run lint; npm test', '✖ 4 problems (1 error, 3 warnings)\nℹ fail 0'],
  // it succeeded, so loose words prove nothing
  [false, 'npm run build', 'compiled, 2 errors ignored'],
  [false, 'npx vite build', '✓ built in 1.2s'],
  [false, 'cd app && cargo build', '    Finished dev [unoptimized] target(s) in 0.5s'],
  [false, 'bun test', ' 3 pass\n 0 fail\nRan 3 tests across 1 file.'],
  // unless it was a script, or the exit code is not the check's own
  [null, 'python check.py', 'nothing'],
  [null, 'npm run build &', 'compiling'],
  [null, 'npm run build | tail', 'compiling'],
  // failures behind a pipe
  [true, 'bun test | tail -4', ' 3 pass\n 1 fail\nRan 4 tests across 1 file.'],
  [false, 'bun test | tail -4', ' 4 pass\n 0 fail\nRan 4 tests across 1 file.'],
  [true, 'mvn test | tail', '[INFO] BUILD FAILURE\n[INFO] Total time:  2 s'],
  [true, 'mvn test | tail -3', '[ERROR] For more information about the errors and possible solutions'],
  [false, 'mvn test | tail', '[ERROR] logged by a test\n[INFO] BUILD SUCCESS\n[INFO] Total time:  2 s'],
  [true, 'npx vite build | tail', 'error during build:\nCould not resolve "./x"'],
  [true, 'npx next build | tail', 'Failed to type check.'],
  [true, 'npx next build | tail', '> Build error occurred'],
  [true, 'dotnet build | tail', 'Build FAILED.\n    0 Warning(s)'],
];
for (const [want, command, output] of cases) test(`${want}: ${command} => ${output.split('\n').at(-1)}`, () => assert.equal(checkFailed(command, output, false), want));

test('a check that exits with an error failed', () => assert.equal(checkFailed('npm test', '', true), true));
test('huge output stays fast', () => {
  const start = performance.now();
  checkFailed('npm test', 'a 1 '.repeat(500_000), false);
  assert.ok(performance.now() - start < 500);
});
