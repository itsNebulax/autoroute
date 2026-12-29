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
    if (!line.trim()) close();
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

const SCAN_LIMIT = 3_000; // sorting has to stay under 1 ms, and a long message says what it wants at its start or its end
export const ends = (text) => (text.length > SCAN_LIMIT ? `${text.slice(0, SCAN_LIMIT / 2)}\n${text.slice(-SCAN_LIMIT / 2)}` : text);
export const withoutCode = once((text) => cut(text, '```', '```', '```').split('```')[0]);

/** One plain line: no terminal control codes, no invisible or text-reversing characters. */
export const plain = (s) => String(s).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').trim();
