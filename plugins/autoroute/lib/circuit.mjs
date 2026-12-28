// Failure-loop circuit breaker. Identical check output after edits is hashed so a
// cheap model cannot retry the same broken fix for many rounds before escalating.

const FAILING = /(fail|error|assert|exception|panic|expected|received|✖|✗|✘|not ok)/i;
// Words that appear in any summary. A line with nothing else does not say which failure it is.
const COUNTING = /\b(fail(ed|s|ures?)?|pass(ed|ing)?|tests?|total|errors?|suites?|ok)\b/gi;

export const failingLines = (output) => String(output ?? '').slice(-8_000).split('\n').filter((line) => FAILING.test(line));
export const isSpecific = (output) => failingLines(output).some((line) => /[a-z_]{3,}/i.test(line.replace(COUNTING, '')));

/** Stable fingerprint of a failing check: its failing lines, without durations and clock times. */
export function fingerprint(command, output) {
  const all = String(output ?? '').slice(-8_000);
  const failing = all.split('\n').filter((line) => FAILING.test(line));
  // Edits move line numbers and each run has new timestamps. Counts stay.
  const text = (failing.length ? failing.join('\n') : all)
    .replace(/\d{4}-\d\d-\d\dT[\d_:.]+Z?/g, '')
    .replace(/(\.\w{1,8})(:\d+(:\d+)?|\(\d+(,\d+)?\))/g, '$1:#')
    .replace(/\bline \d+/gi, 'line #')
    .replace(/^\s*\d+:\d+\b/gm, '#')
    .replace(/\b\d+(\.\d+)? ?m?s\b|\b\d\d:\d\d:\d\d(\.\d+)?\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(-2000);
  const cmd = String(command ?? '')
    .slice(0, 300)
    .replace(/\s+/g, ' ')
    .trim();
  return `${cmd}|${text}`;
}

/**
 * Update the repeat counter. `counted` is true when this failure is a new round
 * (an edit happened since the last counted failure).
 */
export function noteFailure(prev, print, counted) {
  const same = counted && prev?.fingerprint === print ? (prev.same ?? 1) + 1 : counted ? 1 : (prev?.same ?? 0);
  return { fingerprint: print, same };
}

/** True when the same error has now been seen `limit` counted rounds in a row. */
export function tripped(state, limit) {
  return limit > 0 && (state?.same ?? 0) >= limit;
}
