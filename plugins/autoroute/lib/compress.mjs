// Compact hook payloads and escalation handoffs. A short report is left intact.
// A long report keeps its start and end, the failing lines and file:line hits between, and the status line.

const FAIL_LINE = /(fail|error|assert|exception|traceback|expected|received|✖|✗|not ok)/i;
const FILE_LINE = /\b[\w./\\-]+\.[A-Za-z][\w]{0,8}:\d+\b/;
const STATUS = /AUTOROUTE_STATUS:[^\n]*/gi;

/** Collapse runs of blank lines and trim a hook hint to a cache-friendly size. */
export function compactText(text, limit = 1200) {
  const clean = String(text ?? '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return clean.length > limit ? `${clean.slice(0, limit - 6)}\n[cut]` : clean;
}

/**
 * Build a structured handoff packet: status, start of the report (what was tried), its end
 * (the next step), and the failing lines and file references from the rest. A report that would not get shorter is returned unchanged.
 */
export function compressHandoff(text, { limit = 3600 } = {}) {
  const raw = String(text ?? '');
  const start = Math.floor(limit * 0.55);
  if (raw.length <= start) return raw;

  const lines = raw.slice(start).split(/\r?\n/);
  const status = raw.match(STATUS)?.at(-1) ?? '';
  const fails = [];
  const files = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (FAIL_LINE.test(trimmed) && fails.length < 12) fails.push(trimmed.slice(0, 220));
    const hit = trimmed.match(FILE_LINE)?.[0];
    if (hit && files.length < 8 && !files.includes(hit)) files.push(hit);
  }

  const packet = [
    'HANDOFF',
    status && `status: ${status.replace(/^AUTOROUTE_STATUS:\s*/i, '')}`,
    `excerpt:\n${raw.slice(0, start).trim()}`,
    `end:\n${raw.slice(Math.max(start, raw.length - Math.floor(limit * 0.2))).trim()}`,
    fails.length ? `failing:\n${fails.map((l) => `- ${l}`).join('\n')}` : null,
    files.length ? `files: ${files.join(', ')}` : null,
    `note: original report was ${raw.length} chars; middle omitted`,
  ]
    .filter(Boolean)
    .join('\n');
  const short = compactText(packet, limit);
  return short.length < raw.length ? short : raw;
}
