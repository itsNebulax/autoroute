import { normalizePath } from './header.mjs';

// Notices when the session's own model keeps failing its checks. A model often pipes test
// output through grep or tail, which hides the exit code, so the output itself is read.

const CHECK = /\b(tests?|spec|jest|vitest|mocha|pytest|unittest|rspec|phpunit|ctest|tsc|typecheck|lint|build|check|cargo|make|gradlew?|mvn)\b/;
const READER = /^\s*(cd|cat|head|tail|grep|rg|ls|dir|type|less|more|git|find|sed|awk|Get-Content|Select-String)\b/i;
// The line a runner ends with. Test names, fixtures and logs can say "2 errors" too, so this decides first.
const SUMMARY_FAILED = new RegExp(
  [
    '(?:ℹ|#) fail [1-9]', // node:test
    '(?:Tests?|Test Suites|Test Files):?[ \\t].*\\b[1-9]\\d* failed', // jest, vitest
    '(?:=+[ \\t]*)?(?:\\d+ \\w+, )*[1-9]\\d* (?:failed|errors?)\\b.* in [\\d.]+s', // pytest
    '[1-9]\\d* failing\\b', // mocha
    '[1-9]\\d* fail[ \\t]*$', // bun
    'test result: FAILED|(?:\\[\\w+\\] )?BUILD FAIL|FAILED \\(|--- FAIL|FAIL[ \\t]*$', // cargo, gradle, maven, unittest, go
    '✖ \\d+ problems? \\([1-9]|Found [1-9]\\d* errors?\\b', // eslint, tsc
    'exit(?:ed)?(?: code| status)?[:= ] ?[1-9]\\d*[ \\t]*$',
  ].map((line) => `^[ \\t]*(?:${line})`).join('|'),
  'm',
);
const SUMMARY_PASSED = new RegExp(
  [
    '(?:ℹ|#) fail 0\\b',
    'Tests:?[ \\t].*\\b[1-9]\\d* passed',
    '(?:=+[ \\t]*)?(?:\\d+ \\w+, )*[1-9]\\d* passed\\b.* in [\\d.]+s',
    '[1-9]\\d* passing\\b',
    '0 fail(?:ed|ures?)?[ \\t]*$',
    'test result: ok|(?:\\[\\w+\\] )?BUILD SUCCESS|OK[ \\t]*(?:\\(|$)|ok[ \\t]+\\S+[ \\t]+(?:[\\d.]+s|\\(cached\\))',
    '✖ \\d+ problems? \\(0 errors|Found 0 errors\\b',
    'exit(?:ed)?(?: code| status)?:? 0[ \\t]*$',
  ].map((line) => `^[ \\t]*(?:${line}).*`).join('|'),
  'gm',
);
// Plain scripts end with this, but a program can log it too, so an exit code or a runner's summary after it decides first.
const COUNT_FAILED = /^[ \t]*[1-9]\d* fail(ed|ures?)[ \t]*$/m;
// Only for output without such a line.
const FAILED = [/^[ \t]*(✖|✗|✘|×) /m, /^not ok \d/m, /\b[1-9]\d* (failed|failing|failures?|errors?)\b/i, /^(FAIL|FAILED)\b/m, /error(\[E\d+\]| TS\d+)|npm (ERR!|error)/, /\bexit(ed)?( code| status)?:? [1-9]/i,
  /^[ \t]*(\[ERROR\] |error during build:|> Build error occurred|Failed to type check|Build FAILED\.)/m]; // maven, vite, next, dotnet
const PASSED = [/\b[1-9]\d* (passed|passing)\b/i, /^ok\s/m, /\b0 errors\b/i];

// Setting up packages or formatting says nothing about the problem, whether it works or not.
const CHORE = /\b(npm|pnpm|yarn|bun)\s+(-\S+\s+)*(i|install|ci|add|remove|uninstall|update|ls|list|outdated|audit|init|view|why)\b|(^|\b(npx|pnpm|yarn|bunx)\s+(-\S+\s+)*)\s*prettier\b|\bpip3?\s+(install|list|freeze)\b/;
const partsOf = (command, limit) => String(command ?? '').slice(0, limit).split(/&&|\|\||[;|\n]/).filter((part) => !CHORE.test(part));

const TESTS = /\b(tests?|spec|jest|vitest|mocha|pytest|unittest|rspec|phpunit|ctest)\b/;
/** A build or lint that passes does not show that failing tests are fixed. */
export const settles = (passed, failing) => !TESTS.test(failing ?? '') || TESTS.test(passed);
// `python check.py` that ends well may be a search that found nothing, so its exit code is no verdict.
const SCRIPT = /\b(node|python3?|py|deno|bun|ruby|php|perl)\s+[^\s-]\S*\.\w+/;

/** Runs code, as opposed to reading files or using git. */
export const runsCode = (command) => partsOf(command, 20_000).some((part) => /(^|[\s;&|(])(node|python3?|py|deno|bun|ruby|php|perl|java|go run|cargo run|npx|npm|pnpm|yarn)\s/.test(part));

/** Changes a project file without the edit tools, such as `sed -i` or a redirect. */
export function shellEdits(command, cwd = '.', root = cwd) {
  const text = String(command ?? '').slice(0, 5000);
  // Scratch scripts outside the project are part of a search, not a fix.
  const project = normalizePath('.', root);
  const moved = text.match(/\bcd\s+["']?([^"'&;|\n]+)/)?.[1].trim();
  const from = moved ? normalizePath(moved, cwd) : cwd;
  const inside = `${normalizePath('.', from)}/`.startsWith(`${project}/`);
  if (inside && /\bsed\s[^|;&]*-i|\bgit apply\b|\bpatch\s+-p|\b(Set-Content|Add-Content|Out-File)\b/.test(text)) return true;
  const targets = text.matchAll(/(?:^|[^0-9&>=-])>{1,2}\s*["']?([\w./:\\-]+\.(?:[cm]?[jt]sx?|py|go|rs|java|cs|cpp|c|h|rb|php|luau?|css|html|json|ya?ml|toml|sql|sh|ps1|vue|svelte))\b/g);
  return [...targets].some(([, file]) => !isTestFile(file) && normalizePath(file, from).startsWith(`${project}/`));
}

/** A script that crashed, whatever the command was called. */
export const crashed = (output) => /Traceback \(most recent call last\)|^[ \t]*(Uncaught )?\w*(Error|Exception)\b.*:/m.test(String(output ?? '').slice(-20_000));

/** Writing or correcting a test is not another attempt at the fix. */
export const isTestFile = (file) =>
  /(^|[\\/])(tests?|specs?|__tests__)[\\/]|[._-](test|spec)\.\w+$|(^|[\\/])test_[^\\/]*\.py$/i.test(String(file ?? ''));

/** Without a pipe or a chain, a command that failed is reported as failed, so its output has nothing to add. */
export const exitKnown = (command) => !/[|;\n]|[^&]&$/.test(String(command ?? '').trim());

/** true: a check failed, false: it passed, null: not a check, or no way to tell. */
export function checkFailed(command, output, errored) {
  // Reading a build log or grepping for "test" is not running a check.
  const checks = partsOf(command, 5000).filter((part) => !READER.test(part) && CHECK.test(part)).length;
  if (!checks) return null;
  if (errored) return true;
  let text = String(output ?? '').slice(-20_000);
  if (SUMMARY_FAILED.test(text)) return true;
  const passed = [...text.matchAll(SUMMARY_PASSED)].at(-1);
  // "0 failed" can come from a second script
  if (!exitKnown(command) && COUNT_FAILED.test(checks === 1 && passed && !/^\s*0 fail/.test(passed[0]) ? text.slice(passed.index) : text)) return true;
  if (passed) {
    if (checks === 1 || exitKnown(command)) return false;
    text = text.slice(passed.index + passed[0].length); // what the next check in the chain said
    return FAILED.some((re) => re.test(text));
  }
  // It ended without an error, so loose words in its output prove nothing.
  if (exitKnown(command) && !SCRIPT.test(command)) return false;
  if (!exitKnown(command) && FAILED.some((re) => re.test(text))) return true;
  // A check that succeeds without a word, such as `tsc --noEmit`, passed. Behind a pipe, silence proves nothing.
  if (!text.trim() && !String(command).includes('|')) return false;
  return PASSED.some((re) => re.test(text)) ? false : null;
}
