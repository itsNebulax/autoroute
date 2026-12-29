import { normalizePath } from './header.mjs';

// Notices when the session's own model keeps failing its checks. A model often pipes test
// output through grep or tail, which hides the exit code, so the output itself is read.

const CHECK = /\b(tests?|spec|jest|vitest|mocha|pytest|unittest|rspec|phpunit|ctest|tsc|typecheck|lint|build|check|cargo|make|gradlew?|mvn)\b/;
const READER = /^\s*(cd|cat|head|tail|grep|rg|ls|dir|type|less|more|git|find|sed|awk|Get-Content|Select-String)\b/i;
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

/** Changes a project file without the edit tools, such as `sed -i` or a redirect. */
export function shellEdits(command, cwd = '.') {
  const text = String(command ?? '').slice(0, 5000);
  // Git Bash writes C:\ as /c/. Scratch scripts outside the project are part of a search, not a fix.
  const full = (file, from) => normalizePath(file.replace(/^\/([a-z])\//i, '$1:/'), from);
  const project = full('.', cwd);
  const moved = text.match(/\bcd\s+["']?([^"'&;|\n]+)/)?.[1].trim();
  const from = moved ? full(moved, cwd) : cwd;
  const inside = `${full('.', from)}/`.startsWith(`${project}/`);
  if (inside && /\bsed\s[^|;&]*-i|\bgit apply\b|\bpatch\s+-p|\b(Set-Content|Add-Content|Out-File)\b/.test(text)) return true;
  const targets = text.matchAll(/(?:^|[^0-9&>=-])>{1,2}\s*["']?([\w./:\\-]+\.(?:[cm]?[jt]sx?|py|go|rs|java|cs|cpp|c|h|rb|php|luau?|css|html|json|ya?ml|toml|sql|sh|ps1|vue|svelte))\b/g);
  return [...targets].some(([, file]) => !isTestFile(file) && full(file, from).startsWith(`${project}/`));
}

/** A script that crashed, whatever the command was called. */
export const crashed = (output) => /Traceback \(most recent call last\)|^\s*(Uncaught )?\w*(Error|Exception)\b.*:/m.test(String(output ?? '').slice(-20_000));

/** Writing or correcting a test is not another attempt at the fix. */
export const isTestFile = (file) =>
  /(^|[\\/])(tests?|specs?|__tests__)[\\/]|[._-](test|spec)\.\w+$|(^|[\\/])test_[^\\/]*\.py$/i.test(String(file ?? ''));

/** true: a check failed, false: it passed, null: not a check, or no way to tell. */
export function checkFailed(command, output, errored) {
  // Reading a build log or grepping for "test" is not running a check.
  const parts = String(command ?? '').slice(0, 5000).split(/&&|\|\||[;|\n]/);
  if (!parts.some((part) => !READER.test(part) && CHECK.test(part))) return null;
  if (errored) return true;
  const text = String(output ?? '').slice(-20_000);
  if (FAILED.some((re) => re.test(text))) return true;
  // A check that succeeds without a word, such as `tsc --noEmit`, passed. Behind a pipe, silence proves nothing.
  if (!text.trim() && !String(command).includes('|')) return false;
  return PASSED.some((re) => re.test(text)) ? false : null;
}
