// The part of delegate "tier" that needs no files, so it can run inside the app without starting Node.
import { LIMITS, classify, kindOf, parseOverride } from './classify.mjs';
import { sanitize } from './settings.mjs';
import { typedText } from './text.mjs';

export { sanitize };

const WORKERS = { haiku: 'haiku-worker', sonnet: 'sonnet-worker', opus: 'opus-worker', fable: 'opus-worker' };
export const RANK = { haiku: 1, sonnet: 2, opus: 3, fable: 4 };
const title = (s) => s[0].toUpperCase() + s.slice(1);

// The user says that it has been tried before. The bare phrases count only where a message starts.
const START = String.raw`^(?:(?:no+|nope|nah|hm+|sorry|ok(?:ay)?|well|but|nein|ne)\b[\s,.!-]*)*`;
const NOT = String.raw`(?:didn['’]?t|did not|doesn['’]?t|does not)`;
const SAME = '(?:error|issue|problem|bug)';
const END = String.raw`\s*(?:$|[.,;!])`;
// "Add a retry when the upload still fails" describes a feature. "When I reload it still fails" is a complaint.
const CONDITION = String.raw`(?<!\b(?!(?:but|and)\b)\w+ (?:if|when|whether|while|until) (?:[\w'’-]+ ){0,3})`;
export const FAILED_BEFORE = new RegExp(
  [
    String.raw`\b${CONDITION}(?:${SAME} (?:still )?persists|(?:broken?|fail(?:s|ed)|crash(?:es|ed)) again)\b`,
    String.raw`\b${CONDITION}stil+ (?:(?:broken|fail(?:ing|s)?|wrong|crash\w*|hangs?|happen\w*|not (?:work|fix)\w*|${NOT} (?:work|help))\b|the same ${SAME}\b)`,
    String.raw`\b${CONDITION}${SAME}s?(?:['’]s| is| are)? still (?:there|here|exists?)\b`,
    String.raw`\b${CONDITION}(?:stil+ (?:getting|seeing|having)|(?:i|we) stil+ (?:get|see|have)) (?:(?:the|that|this|an?|same) (?:[\w-]+ ){0,2})?${SAME}s?(?=\s*(?:$|[.,;:!?\n])| (?:when|after|if|on|in|with|and|but|again|now|from)\b)`,
    String.raw`\b${CONDITION}(?:it|this|that) (?:still )?keeps (?:on )?(?:crashing|failing|breaking|hanging|freezing)\b`,
    String.raw`\b${NOT} (?:work|help|fix (?:it|this|that))\b.{0,40}\b(?:again|either)\b`,
    String.raw`\bsame ${SAME} (?:again|as before)\b`,
    String.raw`\bwork\w*[,.!;]? (?:the )?same ${SAME}\b`,
    String.raw`\byou broke (?:it|this|something)\b`,
    String.raw`\btried (?:everything|it twice|(?:two|three|several|many|multiple) (?:(?:different|other|more) )?(?:fix(?:es)?|things|times|ways|approaches|solutions))\b`,
    String.raw`${START}(?:(?:that|this|it) )?(?:still )?${NOT} (?:work|help|fix (?:it|this|that))\b(?! yet\b)`,
    String.raw`${START}(?:(?:that|this|it)(?:['’]?s| is)? )?not (?:fixed|working)\b(?! yet\b)`,
    String.raw`${START}(?:(?:the )?same ${SAME}|still nothing|no (?:change|difference)|(?:(?:that|this|it)(?:['’]?s| is)? )?still the same)${END}`,
    String.raw`${START}(?:the )?same (?:thing|result)(?: again)?[\s.!]*$`,
    String.raw`\b(?:immer ?noch|noch immer|weiterhin) (?:nicht|kaputt|falsch|defekt|der ?(?:gleiche|selbe) fehler)\b`,
    String.raw`${START}(?:(?:das|es) )?(?:geht|funktioniert|klappt) (?:(?:auch|wieder|leider) )?nicht\b(?! (?:um|darum)\b)`,
    String.raw`\b(?:sigue|todav[ií]a|a[uú]n) (?:sin funcionar|no funciona|fallando|falla|igual)\b`,
    String.raw`${START}no funcion(?:a|ó)${END}`,
    String.raw`\b(?:marche|fonctionne) toujours pas\b|\btoujours (?:la )?même erreur\b`,
    String.raw`${START}(?:(?:ça|ca|cela) )?(?:ne )?(?:marche|fonctionne) pas${END}`,
  ].join('|'),
  'i',
);
/** Clearly something else. When in doubt it is the same task, and what was tried is kept. */
export const NEW_TASK =
  /^(?:(?:route:\w+|ok(?:ay)?|now|next|then|great|thanks|thank you|and|also|please|(?:can|could) you|let['’]?s)\b[\s,.!:-]*)*(?:(?:add|build|create|implement|write|generate|design|redesign|animate|render|refactor|rename|convert|translate|migrate|document) |make (?:me )?an? )(?!(?:it|this|that|these|those|your)\b|(?:the|an?) (?:\w+ )?(?:fix|changes?|suggestions?|solution|diagnosis|patch)\b)(?!.*\b(?:again|still|missing|instead|checks?|logs|logging)\b)/i;
/** Text in quotes is what a page or a log says, not what the user says. */
export const failedBefore = (typed) => FAILED_BEFORE.test(typed.slice(0, 20_000).replace(/"[^"\n]*"|“[^”\n]*”/g, ' '));

/** How Claude names the worker for a model alias. Only Fable needs a model parameter. */
export const workerFor = (alias) => `autoroute:${WORKERS[alias]}${alias === 'fable' ? ' with model "fable"' : ''}`;

/**
 * A large job a much cheaper model can take over. From Sonnet the saving is too small to
 * cover the worker's start-up. Work that can destroy something or needs judgement stays, and so
 * does interface work, which was never measured. `main` can be unknown.
 */
export const goesLight = (c, models, main) => c.big && !c.risky && !c.judged && !c.ui && (!main || (RANK[main] >= RANK.opus && RANK[main] > RANK[models.light]));

/** A worker for a pinned model costs more than it saves when the model is cheaper or the job is light, unless the job is large. */
export const pinStays = (c, pin, main, delegate) => Boolean(main) && (RANK[pin] < RANK[main] || c.tier === 'light') && !c.big && delegate !== 'always';

/**
 * The note that hands a message over, or null when it is best done where it is. A worker
 * starts from nothing and reads the project again, so ordinary work is cheapest done here.
 */
export function tierHint(c, kind, models, main) {
  const [what, target] =
    kind || c.tier === 'heavy' ? [kind?.name ?? 'hard task', models.heavy]
    : c.ui && RANK[main] < RANK[models.standard] ? // measured: from Opus to Sonnet saves nothing
      ['large interface job', models.standard]
    : main && goesLight(c, models, main) ? ['large job', models.light]
    : [];
  // only a large job goes down: anything else stays with a session that is at least as strong
  if (!target || (what !== 'large job' && RANK[main] >= RANK[target])) return null;
  return `AutoRoute: ${what}. Hand it to ${workerFor(target)} unless you already run on ${title(target)}. Start its prompt with [autoroute task=<name> files=<paths>], then the goal and how to check it. No file contents, no exploring first.`;
}

/** The row's text: who does the work, read from the note Claude really got. */
export function whoDoes(note, main) {
  const to = /(?:[Hh]and(?:ed)? (?:it )?to (?:a single )?|Matching worker: )autoroute:(\w+)-worker( with model "fable")?/.exec(note ?? '');
  // without a known session model the note leaves it to Claude
  if (!to || /[Ii]f this session runs on/.test(note)) return main ? `${title(main)}, this session` : 'this session';
  const what = /3D or animation|(large interface|large) job|hard task/.exec(note)?.[0];
  const reason = /user selected/.test(note) ? ' (your pick)' : what ? ` for ${/^3D/.test(what) ? '' : 'a '}${what}` : '';
  return title(to[2] ? 'fable' : to[1]) + reason;
}

/**
 * One pass over a message: the note for Claude, whether it is a task (null: not from the user), and whether
 * the message has to wait for the Node hook, because only stored state can settle its note.
 * `wait` mirrors onPrompt in router.mjs: false only where that never returns a note.
 */
export function fastRoute(prompt, raw, main, planning = false) {
  if (/^\s*<(agent-message from=|task-notification>)/.test(prompt)) return { wait: true, note: null, task: null };
  const text = typedText(prompt).trimStart();
  const explicit = /^\/autoroute:route\s+\S/.test(text);
  if (/^\/[\w:-]+(\s|$)/.test(text)) return { wait: explicit && !planning, note: null, task: null };
  if (text.startsWith('<')) return { wait: true, note: null, task: null };

  const override = parseOverride(text.slice(0, 20_000));
  const config = sanitize(raw); // the file can be edited by hand
  const pick = override ?? (config.pin === 'none' ? null : config.pin);
  if (planning || !config.enabled) return { wait: override === 'off', note: null, task: false };

  const failed = failedBefore(text);
  const kind = kindOf(prompt);
  const c = classify(prompt, config, { force: Boolean(kind), failed });
  const task = c.kind !== 'chat';
  if (override || config.oss.enabled || failed) return { wait: true, note: null, task };
  if (pick && pinStays(c, pick, main, config.delegate)) return { wait: false, note: null, task };
  if (pick || config.delegate === 'always') return { wait: task, note: null, task };
  if (config.delegate === 'tier') return { wait: false, note: task ? tierHint(c, kind, config.models, main) : null, task };
  // Earlier escalations are stored state and can lower the limit to that of performance mode.
  return { wait: task && (c.tier === 'heavy' || c.big || c.score >= LIMITS.performance.heavy), note: null, task };
}
