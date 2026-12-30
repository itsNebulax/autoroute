// Prompts can hold huge or hostile pasted text. These helpers scan it once, without
// regular expressions that could slow down on it.

function cut(text, open, close, end) {
  let out = '';
  let at = 0;
  for (;;) {
    const a = text.indexOf(open, at);
    const b = a < 0 ? -1 : text.indexOf(close, a + open.length);
    if (b < 0) return out + text.slice(at);
    const c = text.indexOf(end, b);
    out += `${text.slice(at, a)} `;
    if (c < 0) return out;
    at = c + end.length;
  }
}

// Timestamps, levels, stack frames and compiler positions at the start of a line, with or without a bullet.
const LOG_LINE =
  /^\s*(?:(?:[-*•]|\d{1,5}[.)])\s+)?(?:\[?\d{4}-\d\d-\d\d[T ]\d\d:|\[?\d\d:\d\d:\d\d|\[?(?:ERROR|WARN(?:ING)?|INFO|DEBUG|TRACE|FATAL)\b|\[(?:error|warn(?:ing)?|info|debug|trace|fatal)\]|[✖✗✘✔✓] )|^\s+at \S|^\s*File "[^"]*", line \d|^\s*npm (?:ERR!|error|warn) |^\s*\w{0,60}(?:Error|Exception): |^\s*[\w./\\-]{1,200}\.\w{1,8}[:(]\d+/;

/** Drops a log that was pasted without a mark: five or more such lines in one block, and what lies between them. */
function withoutLogs(text) {
  const lines = text.split('\n');
  if (lines.length < 5) return text;
  const out = [];
  let first = 0; // where the current block's log starts in `out`
  let last = 0;
  let found = 0;
  const close = () => {
    if (found >= 5) out.splice(first, last - first);
    found = 0;
  };
  for (const line of lines) {
    if (found && !line.trim()) close();
    out.push(line);
    if (line.length < 6 || !LOG_LINE.test(line.slice(0, 300))) continue;
    if (!found++) first = out.length - 1;
    last = out.length;
  }
  close();
  return out.join('\n');
}

/** Remembers the last answer: sorting asks for the same message several times. */
const once = (f, key, value) => (text) => (text === key ? value : (value = f((key = text))));
/** Removes pasted text, logs and editor context, leaving what the user typed. */
export const typedText = once((prompt) => withoutLogs(cut(cut(prompt, '<pasted_content', '</pasted_content', '>'), '<ide_', '</ide_', '>')));

export const withoutCode = once((text) => cut(text, '```', '```', '```').split('```')[0]);

/** One plain line: no terminal control codes, no invisible or text-reversing characters. */
export const plain = (s) => String(s).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').trim();

// ---------------------------------------------------------------- what the sorting model reads

export const SLOTS = 1 << 14;
const PRIME = 0x01000193;
/** Mixes a hash and brings it down to one of the model's slots. */
const slot = (h) => {
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 12)) & (SLOTS - 1);
};
const hashOf = (s, h) => {
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), PRIME);
  return h;
};
const WHOLE = 0x811c9dc5;
const START = 11;
/**
 * Groups of words that belong together, "sword schwert espada", as a map from hash to slots after the hashed ones.
 * "=" ends a whole word; the rest are starts of words, 3 to 7 letters long.
 */
export function groupMap(groups) {
  const map = new Map();
  groups.forEach((words, i) => {
    for (const w of words.split(' ')) {
      const key = w.endsWith('=') ? hashOf(w.slice(0, -1), WHOLE) : hashOf(w, START);
      map.set(key, [...(map.get(key) ?? []), SLOTS + i]);
    }
  });
  return map;
}

const WORD = /[\p{L}\p{N}_'’+#./\\-]+/gu;const EDGES = ".'’/\\-";
const EDGE = /^[.'’/\\-]+|[.'’/\\-]+$/g;
const FILE_NAME = /^[\w./\\-]{1,200}\.(?:[cm]?[jt]sx?|py|go|rs|java|cs|cpp|c|h|rb|php|luau?|css|html|json|ya?ml|toml|md|sql|sh|ps1|vue|svelte|swift|kt|gd|glsl|blend|fbx)$/;
const EVERY = /^(?:all|every|each|entire|whole|across|everywhere|throughout|both|alle[nrs]?|jede[nrsm]?|ganze[nrs]?|überall|todos|todas|cada|tous|toutes|chaque)$/;

/** One sentence as slots (word, word pair, starts and ends of words, word groups) and a few counts. */
function sentence(text, groups) {
  const slots = [];
  let grouped = 0; // a word of a group must not weigh less for it, so these are not part of the length
  const group = (key) => {
    const found = groups.get(key);
    if (!found) return;
    slots.push(...found);
    grouped += found.length;
  };
  let words = 0;
  let files = 0;
  let every = 0;
  let many = 0;
  let before = 1;
  for (let word of text.match(WORD) ?? []) {
    if (EDGES.includes(word[0]) || EDGES.includes(word.at(-1))) word = word.replace(EDGE, '');
    if (!word) continue;
    words++;
    const digit = word.charCodeAt(0) < 58 && word.charCodeAt(0) > 47;
    if (digit) {
      const n = Number(word);
      const big = n >= 10 && n < 2000 && Number.isInteger(n);
      if (big) many++;
      word = big ? '#many' : n >= 5 ? '#some' : n >= 0 ? '#few' : '#num';
    } else if (word.includes('.') && FILE_NAME.test(word)) files++;
    else if (EVERY.test(word)) every++;
    const h = hashOf(word, WHOLE);
    slots.push(slot(h), slot(Math.imul(before, 31) ^ h));
    before = h;
    if (digit) continue;
    group(h);
    const size = word.length;
    let g = START;
    for (let k = 0; k < size && k < 7; k++) {
      g = Math.imul(g ^ word.charCodeAt(k), PRIME);
      if (k < 2) continue;
      slots.push(slot(g));
      group(g);
    }
    if (size < 5) continue;
    g = 13;
    for (let k = 1; k <= 5; k++) {
      g = Math.imul(g ^ word.charCodeAt(size - k), PRIME);
      if (k === 3 || k === 5) slots.push(slot(g));
    }
  }
  return { slots, length: slots.length - grouped, words, files, every, many, commas: text.split(',').length - 1, items: /^\s*(?:[-*•]|\d+[.)])\s/.test(text) ? 1 : 0, asks: /\?\s*$/.test(text) };
}

/** The verbs that start a request. */
export const VERB =
  '(?:implement|build|create|refactor|fix|rename|add|make|update|change|patch|clear|remove|delete|replace|write|find|move|split|check|merge|convert|document|test|animate|render|design|redesign|rewrite|port|migrate|optimi[sz]e|re-?format|format|sort|bump|git|run|baue?|erstelle?|mach|füge|schreibe?|crea|añade|ajoute|crée)';
// "Rename a and fix the leak" is two requests.
const BREAK = new RegExp('(?<=[.;!?])\\s+|\\n+|,? (?:and|then|also) (?=' + VERB + '\\b)');
export const sentences = (text, groups) => text.split(BREAK).filter((s) => s.trim()).map((s) => sentence(s, groups));

/** Slots for the shape of a message or of one sentence: length, counts, lists and whether it ends as a question. */
export function shape(list) {
  const sum = (key) => list.reduce((n, s) => n + s[key], 0);
  const words = sum('words');
  const every = sum('every');
  const many = sum('many');
  return [
    'n' + Math.min(9, Math.floor(Math.log2(words + 1) * 1.5)),
    'f' + Math.min(5, sum('files')),
    'a' + Math.min(2, every),
    'b' + Math.min(2, many),
    'i' + Math.min(6, sum('items')),
    'c' + Math.min(4, sum('commas')),
    's' + Math.min(5, list.length),
    'q' + Boolean(list.at(-1)?.asks),
    'm' + (every > 0) + (many > 0) + (words > 8),
  ].flatMap((s) => [slot(hashOf(s, 99)), slot(hashOf(s, 98))]);
}
