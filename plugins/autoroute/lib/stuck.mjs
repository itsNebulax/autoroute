// Notices when the session's own model keeps failing its checks. A model often pipes test
// output through grep or tail, which hides the exit code, so the output itself is read.

const CHECK = /\b(tests?|spec|jest|vitest|mocha|pytest|unittest|rspec|phpunit|ctest|tsc|typecheck|lint|build|check|cargo|make|gradlew?|mvn)\b/;
const FAILED = [
  /^\s*(ℹ|#) fail [1-9]/m, // node:test
  /^\s*(✖|✗|✘|×) /m,
  /^not ok \d/m, // TAP
  /\b[1-9]\d* (failed|failing|failures?|errors?)\b/i, // jest, vitest, mocha, pytest, tsc, eslint
  /^(FAIL|FAILED|--- FAIL)\b/m, // jest, go
  /test result: FAILED|BUILD FAILED|error(\[E\d+\]| TS\d+)|npm (ERR!|error)/,
  /\bexit(ed)?( code| status)?:? [1-9]/i,
];
const PASSED = [/^\s*(ℹ|#) fail 0\b/m, /\b[1-9]\d* (passed|passing)\b/i, /test result: ok|BUILD SUCCESS/, /^ok\s/m, /\b0 errors\b/i, /\bexit(ed)?( code| status)?:? 0\b/i];

/** Runs code, as opposed to reading files or using git. */
export const runsCode = (command) => /(^|[\s;&|(])(node|python3?|py|deno|bun|ruby|php|perl|java|go run|cargo run|npx|npm|pnpm|yarn)\s/.test(String(command ?? '').slice(0, 20_000));

/** Writing or correcting a test is not another attempt at the fix. */
export const isTestFile = (file) => /(^|[\\/._-])(tests?|specs?|__tests__)([\\/._-]|$)/i.test(String(file ?? ''));

/** true: a check failed, false: it passed, null: not a check, or no way to tell. */
export function checkFailed(command, output, errored) {
  if (!CHECK.test(String(command ?? '').slice(0, 5000))) return null;
  if (errored) return true;
  const text = String(output ?? '').slice(-20_000);
  if (FAILED.some((re) => re.test(text))) return true;
  return PASSED.some((re) => re.test(text)) ? false : null;
}
