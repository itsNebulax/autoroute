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

/** Removes pasted text and editor context, leaving what the user typed. */
export const typedText = (prompt) => cut(cut(prompt, '<pasted_content', '</pasted_content', '>'), '<ide_', '</ide_', '>');

export const withoutCode = (text) => cut(text, '```', '```', '```').split('```')[0];

/** One plain line: no terminal control codes, no invisible or text-reversing characters. */
export const plain = (s) => String(s).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').trim();
