// Failure-loop circuit breaker. Identical check output after edits is hashed so a
// cheap model cannot retry the same broken fix for many rounds before escalating.

import { hash } from './state.mjs';

const FAILING = /(fail|error|assert|exception|panic|expected|received|✖|✗|✘|not ok)/i;
// Words that appear in any summary. A line with nothing else does not say which failure it is.
const COUNTING = /\b(fail(ed|s|ures?)?|pass(ed|ing)?|tests?|total|errors?|suites?|ok)\b/gi;

export const failingLines = (output) => String(output ?? '').slice(-8_000).split('\n').filter((line) => FAILING.test(line));
export const isSpecific = (output) => failingLines(output).some((line) => /[a-z_]{3,}/i.test(line.replace(COUNTING, '')));

/** Caused by the machine or the network, not by the code. */
export const isEnvironment = (output) => failingLines(output).some((line) => /\b(EADDRINUSE|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ENOSPC|EBUSY)\b|address already in use/i.test(line));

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

/** The sum of the numbers `pattern` finds, or null when there are none. */
function sum(output, pattern) {
  const counts = [...String(output ?? '').slice(-8_000).matchAll(pattern)].map((m) => Number(m[1] ?? m[2]));
  return counts.length ? counts.reduce((a, b) => a + b) : null;
}

/** How many failures the output reports, or null when it does not say. */
function failureCount(output) {
  const text = String(output ?? '').slice(-8_000);
  return sum(text, /\b(\d{1,9}) (?:fail(?:ed|ing|ures?)?|errors?)\b|\bfail (\d{1,9})\b/gi) ?? text.match(/error TS\d+|--- FAIL/g)?.length ?? null;
}

/**
 * Whether a failed round got further: fewer failures or more passes than ever in this streak,
 * or an error not seen in it. `id` names the failure, to know one that was there before any edit. Going back and forth between two errors, or another wrong value, is neither.
 * Each command has its own lowest count: a smaller check does not hide progress in a larger one.
 */
export function progress(old, command, output) {
  const check = String(command).split(/\||2>&1/)[0].trim().slice(0, 200);
  const values = (line) => line.replace(/"[^"]*"|'[^']*'/g, '~');
  const said = String(output).slice(-8_000).replace(/^.*(?:expected|received|assert).*$/gim, values);
  const count = failureCount(output);
  const passes = sum(output, /\b(\d{1,9}) pass(?:ed|ing)?\b|\bpass (\d{1,9})\b/gi);
  const lowest = old.lowest?.[check] ?? null;
  const most = old.most?.[check] ?? null;
  const known = old.errors ?? [];
  const error = isSpecific(output) ? hash(fingerprint('', said).replace(/\b\d+(\.\d+)?\b/g, '#')) : null;
  const fewer = count !== null && lowest !== null && count < lowest;
  const fresh = error !== null && known.length > 0 && !known.includes(error) && !(lowest !== null && count > lowest);
  return {
    id: error || count !== null ? `${error}:${count}` : null,
    better: fewer || fresh || (passes !== null && most !== null && passes > most),
    most: passes === null ? old.most : { ...old.most, [check]: Math.max(passes, most ?? 0) },
    lowest: count === null ? old.lowest : { ...old.lowest, [check]: Math.min(count, lowest ?? count) },
    errors: error && !known.includes(error) ? [...known, error].slice(-10) : known,
  };
}
