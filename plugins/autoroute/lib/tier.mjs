// The part of delegate "tier" that needs no files, so it can run inside the app without starting Node.
import { classify, parseOverride } from './classify.mjs';
import { rated, sanitize } from './settings.mjs';
import { typedText } from './text.mjs';

export { rated, sanitize };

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
const FIRST = new RegExp(
  START +
    '(?:' +
    [
      String.raw`(?:(?:that|this|it) )?(?:still )?${NOT} (?:work|help|fix (?:it|this|that))\b(?! yet\b)`,
      String.raw`(?:(?:that|this|it)(?:['’]?s| is)? )?not (?:fixed|working)\b(?! yet\b)`,
      String.raw`(?:(?:the )?same ${SAME}|still nothing|no (?:change|difference)|(?:(?:that|this|it)(?:['’]?s| is)? )?still the same)${END}`,
      String.raw`(?:the )?same (?:thing|result)(?: again)?[\s.!]*$`,
      String.raw`(?:(?:das|es) )?(?:geht|funktioniert|klappt) (?:(?:auch|wieder|leider) )?nicht\b(?! (?:um|darum)\b)`,
      String.raw`no funcion(?:a|ó)${END}`,
      String.raw`(?:(?:ça|ca|cela) )?(?:ne )?(?:marche|fonctionne) pas${END}`,
    ].join('|') +
    ')',
  'i',
);
const LATER = [
  // looking back for a condition is slow, so only at words that can start a complaint
  String.raw`\b(?=stil|brok|fail|crash|${SAME}|(?:i|we) stil|(?:it|this|that) (?:still )?keeps)${CONDITION}(?:` +
    [
      String.raw`(?:${SAME} (?:still )?persists|(?:broken?|fail(?:s|ed)|crash(?:es|ed)) again)\b`,
      String.raw`stil+ (?:(?:broken|fail(?:ing|s)?|wrong|crash\w*|hangs?|happen\w*|not (?:work|fix)\w*|${NOT} (?:work|help))\b|the same ${SAME}\b)`,
      String.raw`${SAME}s?(?:['’]s| is| are)? still (?:there|here|exists?)\b`,
      String.raw`(?:stil+ (?:getting|seeing|having)|(?:i|we) stil+ (?:get|see|have)) (?:(?:the|that|this|an?|same) (?:[\w-]+ ){0,2})?${SAME}s?(?=\s*(?:$|[.,;:!?\n])| (?:when|after|if|on|in|with|and|but|again|now|from)\b)`,
      String.raw`(?:it|this|that) (?:still )?keeps (?:on )?(?:crashing|failing|breaking|hanging|freezing)\b`,
    ].join('|') +
    ')',
  String.raw`\b${NOT} (?:work|help|fix (?:it|this|that))\b.{0,40}\b(?:again|either)\b`,
  String.raw`\bsame ${SAME} (?:again|as before)\b`,
  String.raw`\bwork\w*[,.!;]? (?:the )?same ${SAME}\b`,
  String.raw`\byou broke (?:it|this|something)\b`,
  String.raw`\btried (?:everything|it twice|(?:two|three|several|many|multiple) (?:(?:different|other|more) )?(?:fix(?:es)?|things|times|ways|approaches|solutions))\b`,
  String.raw`\b(?:immer ?noch|noch immer|weiterhin) (?:nicht|kaputt|falsch|defekt|der ?(?:gleiche|selbe) fehler)\b`,
  String.raw`\b(?:sigue|todav[ií]a|a[uú]n) (?:sin funcionar|no funciona|fallando|falla|igual)\b`,
  String.raw`\b(?:marche|fonctionne) toujours pas\b|\btoujours (?:la )?même erreur\b`,
];
const ANYWHERE = new RegExp(LATER.join('|'), 'i');
/** Clearly something else. When in doubt it is the same task, and what was tried is kept. */
export const NEW_TASK =
  /^(?:(?:route:\w+|ok(?:ay)?|now|next|then|great|thanks|thank you|and|also|please|(?:can|could) you|let['’]?s)\b[\s,.!:-]*)*(?:(?:add|build|create|implement|write|generate|design|redesign|animate|render|refactor|rename|convert|translate|migrate|document) |make (?:me )?an? )(?!(?:it|this|that|these|those|your)\b|(?:the|an?) (?:\w+ )?(?:fix|changes?|suggestions?|solution|diagnosis|patch)\b)(?!.*\b(?:again|still|missing|instead|checks?|logs|logging)\b)/i;
/** Text in quotes is what a page or a log says, not what the user says. */
export const failedBefore = (typed) => {
  const said = typed.slice(0, 20_000).replace(/"[^"\n]*"|“[^”\n]*”/g, ' ');
  return FIRST.test(said) || ANYWHERE.test(said);
};

const OPUS = String.raw`(?:the |an? |claude |autoroute:)*(?:(?:opus|fable)(?:[- ](?:advisor|worker))?|advisor)\b(?! (?:codecs?|audio|files?|encod|decod|format|stream|pricing|prices?))`;
// Said as a request. "Update the Opus pricing table" and "the call advisor button" are none.
const REQUEST = new RegExp(
  [
    String.raw`(?<!\b(?:the|an?|this|that|our|your|my) )\b(?:us(?:e|ing)|ask|get|start|let|have|call|try|run|want|need|bring in|(?:hand|give|send) (?:it|this|that) to|(?:escalate|switch|change) to|go with|be?nutze|nutze|verwende|nimm|frage?) ${OPUS}`,
    String.raw`\b(?:do|try|fix|solve|finish|handle|run|redo|retry) (?:it|this|that) (?:with|on|using) ${OPUS}`,
    String.raw`^\s*(?:yes |with )?${OPUS}(?: please| bitte)?\s*$`,
  ].join('|'),
  'i',
);
const NEGATED = /\b(?:(?<!why )not|never|without|stop|avoid|no (?:need|reason)|\w+n['’]t|(?:do|does|did|ca|wo|should)nt|nicht|nie|kein\w*)\b/i;
/** Whether the user asks for Opus or the advisor (true), forbids it (false) or says neither (null). */
export function opusWish(typed) {
  const text = typed.slice(0, 20_000);
  if (!/opus|fable|advisor/i.test(text)) return null;
  let wish = null;
  for (const clause of text.split(/[.,;!?\n]|:\s|\b(?:but|so|and|then|now)\b/i)) {
    const at = clause.search(REQUEST);
    if (at < 0) continue;
    if (NEGATED.test(clause.slice(0, at + 1))) return false;
    wish = true;
  }
  return wish;
}

/** For a large job. Claude's own long brief cost more than it helped: the request already says what to do. */
export const BRIEF =
  'Start its prompt with [autoroute task=<short-name> files=<paths it may change> why="<few words>"], then the user\'s request word for word, plus only the paths, limits and check command it does not name yet. No steps, no file contents, no exploring first. When it reports done, run the check once and do not reopen the files.';

/** How Claude names the worker for a model alias. Only Fable needs a model parameter. */
export const workerFor = (alias) => `autoroute:${WORKERS[alias]}${alias === 'fable' ? ' with model "fable"' : ''}`;

/**
 * The same work in many places, which a much cheaper model can take over. From Sonnet the saving is
 * too small to cover the worker's start-up. Work that can destroy something or needs judgement stays, and so
 * does what the user's ratings made doubtful. `main` can be unknown.
 */
export const goesLight = (c, models, main) => c.big && !c.risky && !c.judged && !c.doubted && (!main || (RANK[main] >= RANK.opus && RANK[main] > RANK[models.light]));

/** A worker for a pinned model costs more than it saves when the model is cheaper or the job is light, unless the job is large. */
export const pinStays = (c, pin, main, delegate) => (RANK[pin] < RANK[main] || c.tier === 'light') && !c.big && delegate !== 'always';

/**
 * The note that hands a message over, or null when it is best done where it is. A worker
 * starts from nothing and reads the project again, so ordinary work is cheapest done here.
 */
export function tierHint(c, models, main) {
  // Only 3D work and the user's own heavy words go up. UI, gameplay and bug work is tried in the session
  // first: handing it over cost 5 to 13 times more in our few runs, and stuck detection still covers it.
  if (((c.visual && !c.doubted) || c.rule === 'heavy') && !(RANK[main] >= RANK[models.heavy])) {
    const what = c.visual ? '3D or animation' : 'hard task';
    return `AutoRoute: ${what}. Hand it to ${workerFor(models.heavy)} unless you already run on ${title(models.heavy)}. Start its prompt with [autoroute task=<name> files=<paths>], then the goal and how to check it. No file contents, no exploring first.`;
  }
  return main && goesLight(c, models, main) ? `AutoRoute: large job. Hand it to ${workerFor(models.light)}. ${BRIEF}` : null;
}

/** The row's text: who does the work, read from the note Claude really got. */
export function whoDoes(note, main) {
  const to = /(?:[Hh]and(?:ed)? (?:it )?to (?:a single )?|Matching worker: )autoroute:(\w+)-worker( with model "fable")?/.exec(note ?? '');
  // without a known session model the note leaves it to Claude
  if (!to || /[Ii]f this session runs on/.test(note)) return main ? `${title(main)}, this session` : 'this session';
  const what = /3D or animation|large job|hard task/.exec(note)?.[0];
  const reason = /user selected/.test(note) ? ' (your pick)' : what ? ` for ${/^3D/.test(what) ? '' : 'a '}${what}` : '';
  return title(to[2] ? 'fable' : to[1]) + reason;
}

/**
 * One pass over a message: the note for Claude, whether it is a task (null: not from the user), and whether
 * the message has to wait for the Node hook, because only stored state can settle its note.
 * `wait` mirrors onPrompt in router.mjs: false only where that never returns a note. `kind` names an upfront
 * hand-over the user can rate, `would` is the note that shadow mode keeps back.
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
  const c = classify(text, config, { failed });
  const task = c.kind !== 'chat';
  const sorting = config.delegate === 'tier';
  const hint = task && !pick && !failed && (sorting || goesLight(c, config.models, main)) ? tierHint(c, config.models, main) : null;
  const barred = hint?.includes('autoroute:opus-') && opusWish(text) === false;
  if (barred) return { wait: config.oss.enabled && !config.shadow, note: null, task };
  const kind = !hint || c.rule ? null : c.visual ? 'visual' : 'large'; // the user's own rule is not a guess to rate
  const quiet = config.shadow && !override;
  const rest = { note: null, task, kind, would: quiet ? hint : null };
  if (quiet) return { ...rest, wait: false };
  if (override || config.oss.enabled || failed) return { ...rest, wait: true };
  if (pick && pinStays(c, pick, main, config.delegate)) return { ...rest, wait: false };
  if (pick || config.delegate === 'always') return { ...rest, wait: task };
  if (sorting) return { ...rest, wait: false, note: hint };
  // only performance mode hands a hard task over right away, and not from a session as strong as the heavy model
  const hard = c.tier === 'heavy' && c.mode === 'performance' && !(RANK[main] >= RANK[config.models.heavy]);
  return { ...rest, wait: task && (hard || goesLight(c, config.models, main)) };
}
