// The part of delegate "tier" that needs no files, so it can run inside the app without starting Node.
import { classify, kindOf, tierByKind } from './classify.mjs';

const WORKERS = { haiku: 'haiku-worker', sonnet: 'sonnet-worker', opus: 'opus-worker', fable: 'opus-worker' };
const MODELS = { light: 'haiku', standard: 'sonnet', heavy: 'opus' };
const title = (s) => s[0].toUpperCase() + s.slice(1);

// The user says that it has been tried before.
export const FAILED_BEFORE = /\b(still (broken|failing|fails|wrong|crash\w*|hangs?|happen\w*|not (work|fix)\w*|doesn'?t (work|help))|(didn'?t|did not|doesn'?t|does not) (work|help|fix (it|this|that))\b.{0,40}\b(again|either)|same (error|issue|problem|bug) (again|as before)|still the same (error|issue|problem|bug)|work\w*[,.!;]? (the )?same (error|issue|problem|bug)|you broke (it|this|something)|(already )?tried (everything|two|three|several|many|multiple|it twice))\b/i;

/** How Claude names the worker for a model alias. Only Fable needs a model parameter. */
export const workerFor = (alias) => `autoroute:${WORKERS[alias]}${alias === 'fable' ? ' with model "fable"' : ''}`;

/** The note that hands a message over, or null when it is best done where it is. */
export function tierHint(c, kind, models, main) {
  const tier = tierByKind(c, kind);
  const target = models[tier];
  if (tier === 'light' || target === main) return null;
  return `AutoRoute: ${kind?.name ?? (tier === 'standard' ? 'large job' : 'hard task')}. Hand it to ${workerFor(target)} unless you already run on ${title(target)}. Start its prompt with [autoroute task=<name> files=<paths>], then the goal and how to check it. No file contents, no exploring first.`;
}

/** The whole fast path: read, sort, and word the note. */
export function fastRoute(prompt, raw, main) {
  const rules = { light: [], standard: [], heavy: [], ...raw.rules };
  const kind = kindOf(prompt);
  const c = classify(prompt, { mode: raw.mode ?? 'auto', rules }, { force: Boolean(kind) });
  return c.kind === 'chat' ? null : tierHint(c, kind, { ...MODELS, ...raw.models }, main);
}

/** Plain messages in sorting mode. Anything with state behind it goes to the Node hook. */
export const isFast = (text, raw) =>
  raw.enabled !== false && raw.delegate === 'tier' && (raw.pin ?? 'none') === 'none' && !raw.oss?.enabled && !/^\s*[<\/]/.test(text) && !/\broute:/i.test(text) && !FAILED_BEFORE.test(text.slice(0, 20_000));
