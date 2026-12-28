// Zero-extra-LLM-call pre-router. File searches, git reads, log tails, doc lookups
// and boilerplate stay on the light tier so a cheap session does not spend Opus
// tokens exploring. Implementation and tests stay on the standard tier. Heavy
// architecture and verified multi-failure debugging stay on the heavy tier.

const LOOKUP = [
  ['file search', /\b((grep|glob|ripgrep)\b|\brg\b|find files?|list files?|search (the )?(code|repo|codebase|files|project))\b/],
  ['git read', /\bgit\s+(status|diff|log|show|blame)\b/],
  ['log read', /\b(read|show|tail|open|check) (the |this )?(error |build |server |app )?(logs?|stdout|stderr)\b|\btail (-f )?/],
  ['doc lookup', /\b(look ?up|read|open|check) (the |this )?(docs?|documentation|readme|changelog|api docs?)\b|\bwhere is (the )?(config|readme|docs?)\b/],
];
const BOILERPLATE = /\b(boilerplate|scaffold|stub out|license header|copyright header|editorconfig|gitignore)\b/;
const IMPLEMENT = /\b(implement|build|create|refactor|write tests?|add tests?|fix the bug|debug)\b/;
const ARCHITECTURE = /\b(architect\w*|system design|root cause|race conditions?|deadlocks?|from scratch)\b/;

const hits = (text, table) => table.filter(([, re]) => re.test(text)).map(([name]) => name);

/**
 * Classify the cheap lane of a prompt. Returns null when the existing tier
 * classifier should decide alone.
 */
export function preroute(prompt) {
  const text = String(prompt ?? '').slice(0, 20_000).toLowerCase();
  const words = text.split(/\s+/).filter(Boolean).length;
  if (!text.trim() || words > 80) return null;

  const lookups = hits(text, LOOKUP);
  if (lookups.length && !/\bfix/.test(text) && !IMPLEMENT.test(text) && !ARCHITECTURE.test(text)) {
    return { lane: 'lookup', tier: 'light', signals: lookups.slice(0, 3), stay: 'haiku' };
  }
  if (BOILERPLATE.test(text) && !IMPLEMENT.test(text) && !ARCHITECTURE.test(text) && words < 40) {
    return { lane: 'boilerplate', tier: 'light', signals: ['boilerplate'], stay: 'haiku' };
  }
  if (ARCHITECTURE.test(text)) return { lane: 'architecture', tier: 'heavy', signals: ['architecture'], stay: 'opus' };
  if (IMPLEMENT.test(text)) return { lane: 'implement', tier: 'standard', signals: ['implementation'], stay: 'sonnet' };
  return null;
}
