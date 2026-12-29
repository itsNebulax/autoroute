// Deterministic classifier: no model call, no network, a few milliseconds.
import { ends, typedText, withoutCode } from './text.mjs';

const LIGHT = [
  ['rename', /\brenam(e|ing)\b/],
  ['typo', /\b(typos?|misspell\w*|spelling)\b/],
  ['formatting', /\b(re-?format|(fix|correct|clean up) (the )?([\w-]+ )?formatting|format (the |this |all )?(code|files?|project)|prettier|indentation|whitespace|(sort|remove) (the )?(unused )?imports)\b/],
  ['small docs', /\b(changelog|docstrings?|jsdoc|code comments?|(add|fix|update) (a |the )?(comments?|readme))\b/],
  ['lookup', /\b(grep|glob|ripgrep|rg|find files?|list files?|search (the )?(code|repo|codebase|files|project)|git\s+(status|diff|log|show|blame)|(read|show|tail|open|check) (the |this )?(error |build |server |app )?(logs?|stdout|stderr)|tail(?= -)|(look ?up|read|open|check) (the |this )?(api )?(docs?|documentation|readme|changelog)|where is (the )?(config|readme|docs?))\b/],
  ['boilerplate', /\b(boilerplate|scaffold|stub out|license header|copyright header|editorconfig|gitignore)\b/],
  ['file operation', /\b(move|copy|delete|remove) (the |this |these |all )?([\w./-]+ ){0,3}(files?|folders?|director(y|ies))\b/],
  ['version bump', /\bbump (the |our )?([\w@/.-]+ )?(version|dependenc\w*|deps|to v?\d)|\bversion bump\b/],
  ['text or value change', /\b(rewrite|reword|rephrase) (the |this )?([\w-]+ ){0,3}(paragraph|sentence|message|text|title|wording)\b|\bfix (the |a |this )?(broken |dead )?links?\b|\blinks? (is|are) (broken|dead)\b|\bset (the )?[\w.-]+ to [\w.-]+|\bchange ([\w-]+ ){1,6}to \d[\d.,]*\s?(px|r?em|pt|%|ms|s|sec(ond)?s?|min(ute)?s?|hours?|days?)?\s*($|[.,;!?\n])/],
  ['small change', /\b(one-?liner?|trivial|tiny|quick (fix|change|edit)|(change|update) (the )?([\w-]+ ){0,2}(text|label|colou?r|year|wording))\b/],
];
const STANDARD = [
  ['implementation', /\b(implement|build|create|develop|write|add|make|generate)\b/],
  ['refactoring', /\b(refactor\w*|clean ?up|extract|restructure|simplif\w+)\b/],
  ['debugging', /\b(debug|fix|bug|error|broken|crash\w*|fail(s|ing|ed)?|doesn'?t work)\b/],
  ['UI', /\b(ui|component|page|screen|button|form|layout|css|responsive)\b/],
  ['review', /\b(review|audit)\b/],
  ['tests', /\b(tests?|coverage)\b/],
  ['change', /\b(update|change|convert|integrate|migrate|optimi[sz]e|improve|replace|set ?up|configure|design|redesign|investigate|port|run)\b/],
];
const HEAVY = [
  ['architecture', /\b(architect\w*|system design|design (a|the) (system|platform|protocol))\b/],
  ['advanced algorithm', /\b(dynamic programming|np-hard|constraint solver)\b/],
  ['concurrency', /\b(race conditions?|deadlocks?|lock-?free|thread.?safe\w*)\b/],
  ['difficult debugging', /\b(intermittent\w*|heisenbug|random(ly)? (crash|freez|hang|fail)\w*|(crash|freez|hang|fail)\w* (at )?random(ly)?|memory leaks?|root cause|segfault|can'?t figure out|tried everything)\b/],
  ['physics or animation system', /\b(physics (system|engine|simulation)|inverse kinematics|ragdolls?|rigid ?bod(y|ies)|animation (system|engine|blending)|procedural animation|collision (system|detection))\b/],
  ['distributed system', /\b(distributed (system|\w+ (queue|lock|cache))|event sourcing|sharding)\b/],
  ['large scope', /\b(from scratch|(convert|migrate|port|refactor|redesign|restructure|review|audit) (the |our |my )?(entire|whole) (codebase|project|app)|large-scale|production-ready|rewrite (the |our )?([\w-]+ )?(app|application|engine|backend|frontend|module|system|service|server))\b/],
  ['multi-system integration', /\b(multi-?system|multiple (systems|services|apis)|end-to-end(?! tests?\b))\b/],
];
// Hard to build, but often only mentioned: "add a button to the parser screen".
const HARD_TO_BUILD =
  /\b(implement|design|build|create|develop|optimi[sz]e|write (an?|our|the))\b(?! (an? |the )?(unit |integration )?(tests?|docs?|documentation|page|button|link)\b)[^.,;\n]{0,40}\b(algorithms?|parser|compiler|interpreter|pathfinding|physics|concurren\w+|consensus|replication|microservices?|distributed)\b/;
// Reading a common format takes a library call or a few lines, not an advanced algorithm.
const FORMAT = '(?:csv|tsv|json|ini|ya?ml|toml|xml|html|markdown|urls?|query strings?|dates?|arg(?:ument)?s?|logs?|env|config)';
const EASY_PARSER = new RegExp(`\\b${FORMAT}( files?)? parser\\b|\\bparser (for|of|that reads) (an? |the |our |my )?${FORMAT}\\b`, 'g');
// Writing about something hard is not hard: the document and its subject say nothing about the difficulty.
const DOCUMENT = /\b(?:(?:write|update|add|fix|edit|improve|create|rewrite|change|make|extend) (?:(?!and |then |with |plus |in |for )[\w-]+ ){0,4}(?:docs?|documentation|readme|changelog|docstrings?|jsdoc)|(?:remove|delete) (?:(?!and |then |with |plus |in |for )[\w-]+ ){0,4}comments?(?! (?:section|feature|system|page|form|table|component)))\b(?: (?:for|of|about|on|in) (?:(?! and | then )[^.,;\n]){1,80})?/g;
// A small edit to an ordinary part of a page, or a rename, is as easy as any other, whatever the page is about.
// Only that phrase is ignored: the rest of the message still counts.
const PLACE = 'on|in|of|about|for|to|at|from|under|below|above|into';
const NEXT = 'and|or|then|plus|with|that|which|when|while|because|but|so|if|where|after|before|until';
const SMALL_EDIT = new RegExp(
  `\\b(?:rename (?:(?! (?:${NEXT})\\b)[^.,;\\n]){1,80}|(?:(?:update|change|edit|fix|correct|hide|show|move|remove|delete|replace|add (?!(?:an? )?(?:3d|animated)\\b)|make(?= the ))\\s?(?:(?:the|an?|this|that|our|my) )?)` +
    `(?:(?!(?:${PLACE}|${NEXT})\\b)[\\w'-]+ ){0,5}?(?:texts?|labels?|titles?|headings?|captions?|wording|typos?|messages?|buttons?|links?|icons?|tooltips?|placeholders?)` +
    `(?:(?<=\\bmake the .{1,80})\\b|(?=\\s*(?:$|[.,;:!?)\\n])| (?:${PLACE}|${NEXT}|please|only)\\b))(?: (?:${PLACE}) (?:(?! (?:${NEXT})\\b)[^.,;\\n]){1,80})?)`,
  'g',
);
const RISK = [
  ['security', /\b(oauth\w*|auth(?!or(?!i[sz]))\w*|security|encrypt\w*|crypto\w*|passwords?|permissions?|vulnerab\w*)\b/],
  ['money', /\b(payments?|billing|checkout|invoic\w*|purchases?)\b/],
  ['data safety', /\b(data ?loss|schema migrations?|migrate (the )?(database|data)|drop table|production (data|database))\b/],
];
const QUESTION = /^((when|where) (is|are|was|do|does|did|should|can|will)|what|why|how|who|which|is|are|does|did|do (you|i|we|they)|can you (explain|tell)|could you (explain|tell)|explain|tell me|show me)\b/;
// A verb that starts a clause is a request: "why does it hang? Find out and patch it".
const CLAUSE = String.raw`(?:^|[.,;:!?\n]\s*(?:[-*•]\s+|\d+[.)]\s+)?|\b(?:and|then|please|also|(?:can|could|would) you)\s+)`;
const REQUEST = new RegExp(`${CLAUSE}(implement|build|create|refactor|fix|rename|add|make|update|change|patch|clear|remove|delete|replace|write|find|move|split|check|merge|convert|document|test)\\b`);
const REAL_WORK = new RegExp(`${CLAUSE}(implement|build|create|refactor|develop|integrate|migrate|design|debug)\\b|\\bbugs?\\b|\\badd\\b[^.,;\\n]{0,40}\\b(feature|support|tests?|validation)\\b`);
// Languages written without spaces, and accented text long enough to be a request.
const OTHER_LANGUAGE = (text, words) => (/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{sc=Thai}]/u.test(text) ? text.trim().length >= 10 : words >= 5 && /[^\x00-\x7f]/.test(text) && /\p{L}/u.test(text.replace(/[\x00-\x7f]/g, '')));

// These can be the subject of a small edit ("rename the Parser class") as well as real work.
const TOPICS = ['architecture', 'advanced algorithm', 'physics or animation system', 'distributed system', 'large scope'];
const CLEARLY_SMALL = ['rename', 'typo', 'formatting', 'small docs', 'file operation', 'version bump', 'text or value change'];

// Work that can destroy something, whatever its size: not for a cheaper model.
const RISKY = /\b(migrat\w*|upgrad\w*|drops?|delete|production|deploy\w*|lösch\w*|migrier\w*|produktion\w*|supprim\w*)\b/;
const DANGER = new RegExp([...RISK.map(([, re]) => re), RISKY].map((re) => re.source).join('|')); // one look at a long message
// "Do not touch production" is a limit, not the job. "Don't forget to delete" is the job.
// It ends where the request starts: "without touching the api add tests".
const FORBIDDEN = /\b(?:do not|don['’]?t|never|without) (?:delet|drop|remov|touch|chang|modif|edit|alter|migrat|upgrad|deploy|break)\w*(?:(?! (?:and|but|then|until|unless|except|before|without) |(?<!\b(?:the|an?|any|all|our|my|your|this|that|or|nor|to|how|we|i)) (?:just|please|add|make|create|build|animate|fix|write|implement|convert|delete|remove|drop|deploy|migrate) )[^.,;:!?\n])*/g;

// Work repeated over many files. This is where a worker earns back its start-up cost.
// It counts only when every place needs its own work: when in doubt the session does it, which costs nothing extra.
const UNIT = '(?:files?|modul(?:es?|en?)?|components?|komponenten?|composants?|pages?|seiten?|screens?|endpoints?|routes?|handlers?|controllers?|services?|packages?|class(?:es)?|klassen?|quer(?:y|ies)|hooks?|models?|commands?|scripts?|skripte?n?|dateien?|fichiers?|' +
  // one file can hold every function, so a folder has to be named
  'functions? (?:in|across|under) (?:the )?(?:src|lib|codebase|project|repo|(?:[\\w-]+/)+[\\w-]*)(?![\\w/-]|\\.\\w))';
const ONE_FILE = ' (?:in|of|inside) (?:(?:this|the|that|one) (?:[\\w-]+ )?(?:file|module|class|script)\\b|[\\w./\\\\-]+\\.\\w)';
const each = (unit) => '(?:(?:eve?ry|each|all|across|alle[nr]?|jede[nrsm]?|chaque|tou(?:te)?s les)(?: of)?(?: the| our| my)? (?:[\\w-]+ ){0,2}?' + unit + '(?!\\w)(?!' + ONE_FILE + ')|(?:the |our |my )?(?:entire|whole) (?:codebase|project|app)\\b)';
const COUNT = '(?<!\\binto )(?:(?:the|our|my|these) )?(?<![\\w.])[1-9]\\d+ (?:[\\w-]+ ){0,2}?(?=\\w+s\\b)' + UNIT + '(?!\\w)(?!' + ONE_FILE + ')'; // ten or more
const EACH = '(?:' + each(UNIT) + '|' + COUNT + ')';
const TESTS = each('tests?');
const IN = '(?:to|for|in|into|on|of|from|across|throughout|zu|für|pour|dans|à) ';
const REWORK = '(?<![\\w-])(?:convert|refactor|migrate|document|port|improve|rewrite|restyle|redesign|style|translate|review|audit|split|konvertiere|übersetze|dokumentiere|convertis|traduis|documente) (?<!\\ban? (?:[\\w-]+ ){1,4}to [^ ]+ )';
const CONTENT = '(?<![\\w-])(?:add|write|create|generate|implement|fix|mach|füge|schreibe?|erstelle|ajoute[rz]?|écri[st]) [^.;\\n]{0,80}?\\b(?:tests?|validation|validierung|docs?|documentation|dokumentation|jsdoc|docstrings?|types?|typings|type hints|error handling|fehlerbehandlung|logging|(?:licen[sc]e|copyright|comment|file) headers?|readmes?|errors?|bugs?|comments?|kommentare|commentaires|buttons?|dark mode)\\b';
const NOUN = '(?:unit tests?|tests?|docs|jsdoc|docstrings?|types?|typings|type hints|validation|logging|error handling|(?:(?:licen[sc]e|copyright|comment|file) )?headers?|readmes?|(?:header )?comments?)';
const BULK = new RegExp(
  [
    // the same without a verb, "types for the 12 modules", and nothing after it: more words can make it a report
    '^\\s*' + NOUN + ' (?:for|in|to|für) ' + EACH + '(?: in [^ .,;\\n]+)?(?: please| pls)?[\\s.!]*$',
    '^\\s*' + EACH + '(?: in [^ .,;\\n]+)? needs? (?:an? |the )?' + NOUN + '[\\s.!]*$',
    // a stated number shows that the same edit comes back many times
    CLAUSE + '(?:just )?(?:replace|swap|switch|update|change) (?:(?! (?:that|which) )[^.;\\n]|\\.\\w){1,60}? (?:in|across) (?:all )?(?:of )?' + COUNT + '(?=\\s*(?:$|[.,;\\n]))',
    REWORK + '(?:(?:(?! and )[^.,;\\n]){1,60}? ' + IN + ')?' + EACH,
    CONTENT + '(?:(?! and )[^.,;\\n]){0,40}? ' + IN + EACH,
    // interface work differs from screen to screen
    '\\b(?:add|update|improve|fix) (?:(?! and )[^.,;\\n]){1,60}? ' + IN + each('(?:pages?|screens?)'),
    '\\b(?:make|update) (?!all (?:the |our |my )?packages)' + EACH,
    // making all tests pass is one job, moving them to another tool is many
    '\\b(?:update|convert|port|rewrite) ' + TESTS + ' (?:from|to) (?!pass\\b)',
    '\\b(?:for|go (?:through|over)) ' + EACH + '[^.;\\n]{0,40}? (?:' + CONTENT + '|' + REWORK + ')',
  ].join('|'),
);
const MANY = new RegExp(EACH + '|' + TESTS); // a quick look first: it keeps sorting long messages under 1 ms
const PER_FILE = new RegExp(REWORK + '|' + CONTENT);
const JUDGED = /\b(audit|review|re-?design|restyle)\w*\b/;
// A list item that builds something, unlike "fix header" or "bump version".
const LIST_ITEM = /^[ \t]*(?:[-*•]|\d{1,3}[.)])[ \t]+\S.*/gm;
const BUILDS = /\b(add|implement|build|create|write|refactor|convert|migrate|port)\b/;
const FILE = /(?<![\w./\\-])[\w./\\-]{1,200}\.(?:[cm]?[jt]sx?|py|go|rs|java|cs|cpp|c|h|rb|php|luau?|css|html|json|ya?ml|toml|md|sql|sh|ps1|vue|svelte|swift|kt)\b/g;
// Interface and gameplay work, and the repetitive work that is not, wherever it happens.
const INTERFACE = /\b(ui|ux|hud|gameplay|menus?|screens?|pages?|layouts?|components?|buttons?|dark mode|responsive|restyle|redesign)\b/;
const MECHANICAL = /\b(replace|swap|switch|tests?|types?|typings|validation|lint\w*|convert|migrat\w*|log(s|ging)?|imports?|headers?|console\.\w+)\b/;

const hits = (text, table) => table.filter(([, re]) => re.test(text)).map(([name]) => name);
/** What the user typed, without code. A long message says what it wants at its start or its end. */
const request = (prompt) => shorten(withoutCode(typedText(prompt)));
const shorten = (text) => ends(text).toLowerCase().replace(/\s+/g, (s) => (s.includes('\n') ? '\n' : ' ')); // some patterns are slow on long runs of blanks
function hardParts(work) {
  const heavy = hits(work, HEAVY);
  if (!heavy.length && HARD_TO_BUILD.test(work.replace(EASY_PARSER, ' '))) heavy.push('advanced algorithm');
  return heavy;
}
const cap = (n) => Math.min(10, n);

export const LIMITS = {
  eco: { light: 24, heavy: 60 },
  balanced: { light: 20, heavy: 45 },
  performance: { light: 10, heavy: 32 },
};

// delegate "tier": 3D and animation go to the heavy model, when the message asks for work.
const VISUAL = /\b(3d|animat\w*|animier\w*|shaders?|vfx|blender|rig(ged|ging)?|render(s|ed|ing)? (the |a |this |my )?(3d |final )?(scene|animation|frames?|video|shot|image|model))\b/;
// Words that make it a text or code chore, whatever it is about.
const CHORE = /\b(typos?|readme|docs?|documentation|comments?|links?|rename|changelog|gitignore|tests? for|unit tests?|(change|fix|update|correct) [^.,;\n]{0,40}\bfile ?names?)\b/;
// A new number for one setting, even when it is called animationDuration.
const VALUE_EDIT = /^\s*(?:(?:please|just) )*(?:change|set|update|increase|decrease|reduce|raise|lower) [^.,;\n]{1,60} to -?\d[\d.]*\s*(?:px|r?em|pt|%|x|fps|ms|s|sec(?:ond)?s?|min(?:ute)?s?)?[.!]?\s*$/;
// Motion of ordinary interface parts is a line of CSS, unless a real 3D word is there too.
const UI_MOTION = /\b(css|hover\w*|fad(e|es|ing)|modals?|buttons?|tooltips?|dropdowns?|spinners?|loading)\b|\b(duration|speed|delay) to \d/;
const REAL_3D = /\b(3d|shaders?|vfx|blender|rig(ged|ging)?|characters?|walk\w*|idle|attack\w*|swing\w*|npcs?|enem(y|ies))\b/;
const DOING = /\b(make|create|build|generate|add|animate|render|model|rig|fix|change|improve|redo|replace|remake|re(build|work|write)|bau(e|en)?|erstell(e|en)?|animier(e|en)?|(write|implement) (me )?(an? |the )?([\w-]+ ){0,2}(shaders?|vfx|animations?))\b/;
// One small change to how something looks. With a second clause or anything to make, it is real visual work.
const MORE_THAN_AN_EDIT = /\b(make|create|build|generate|add|animate|write|implement|fix|improve|redo|replace|remake|and|then)\b|[.!?]\s+\S|[,;:\n]\s*\S/;
const smallLook = (text) => !MORE_THAN_AN_EDIT.test(text) && hits(text, LIGHT).length > 0;
const SENTENCE = /[.;!?]+(?=\s|$)(?!\s+(?:please |just )?\w+ (?:it|them|em)\b)|\n+/; // "It looks bad. Rebuild it" is one request
// A mail, a list or a commit about it is what gets made, not the thing itself.
const ABOUT = /\b(?:write|send|make|create|add|generate|do) (?:me )?(?:an? |the |my )?(?:[\w-]+ )?(?:e-?mails?|mail|tweet|posts?(?!-| process)|lists?|summary|description|commit|folder|backup|zip|pull request)\b/;
// What a request makes: "an explosion for the boss", not "an explosion sound".
const EFFECT = '(?:(?:slash|smoke|fire|explosion|sparks?|lightning|magic|particle|dust|fog|feuerwerk) (?:effe[ck]ts?|auras?|systems?)|anim(?:ation)?s?|shaders?|vfx|3d models?|explosion(?:s|en)?|fireworks?|feuerwerk|cutscenes?|(?:walk|run|idle) cycles?|god rays)';
const HEAD = '(?=\\s*(?:[,:.;+\\n]|$)| (?:with|that|where|which|for|between|mit|für|neu)(?!\\p{L}))';
const WORDS = "(?:(?!(?:to|on|in|of|for|from|at|and|with|that|about|fix|change|update|remove|move|check|test|show|open|review|hide|close|delete|rename|i|we|you|like)\\b)[\\p{L}\\d'-]+ ){0,5}?";
const BUILD = CLAUSE + "\\s*(?:(?:i|we|ich|lets|let's|just|now) )?(?:redo |redesign |rework |(?:re)?build |create |implement |develop |design |(?:make|add)(?: me)? (?:an? |new )|(?:need|want) an? |brauche eine?n? |baue? |erstelle? )";
const MAKES_EFFECT = new RegExp(BUILD + WORDS + EFFECT + HEAD, 'u');
const isVisual = (t) => VISUAL.test(t) || (MAKES_EFFECT.test(t) && !INTERFACE.test(t));
const visualWork = (t) => isVisual(t) && !CHORE.test(t) && !ABOUT.test(t) && (DOING.test(t) || MAKES_EFFECT.test(t));
const ASKS = /^\s*(what|why|how|who|which|when|where|is|are|does|do you|explain|tell me)\b/i;

export function kindOf(prompt) {
  const whole = request(prompt).replace(FORBIDDEN, ' ');
  if (!isVisual(whole)) return null;
  const text = whole.replace(FILE, ' ').replace(SMALL_EDIT, ' '); // a file name says where, not what
  return !ASKS.test(text) && !VALUE_EDIT.test(text) && !smallLook(text) && text.split(SENTENCE).some(visualWork) && (!UI_MOTION.test(text) || REAL_3D.test(text)) ? { name: '3D or animation' } : null;
}

/** `route:opus` picks a model for one prompt; `route:off` skips routing for it. */
export function parseOverride(prompt) {
  return prompt.match(/(?:^|\s)route:(haiku|sonnet|opus|fable|off)\b/i)?.[1].toLowerCase() ?? null;
}

export function resolveMode(mode, { score, escalations = 0 }) {
  if (mode !== 'auto') return mode;
  if (escalations >= 2) return 'performance';
  return score < 24 ? 'eco' : 'balanced';
}

export function classify(prompt, config, { escalations = 0, force = false, failed = false, size = prompt.length } = {}) {
  // Pasted logs and code add context size, but their words are not the request.
  const whole = withoutCode(typedText(prompt));
  const text = shorten(whole).replace(FORBIDDEN, ' '); // "do not touch the animation system" is no work on it
  const lower = whole.toLowerCase();
  const all = DANGER.test(lower) ? lower.replace(FORBIDDEN, ' ') : ''; // danger counts wherever it is mentioned
  const list = text.match(LIST_ITEM) ?? [];
  const items = list.length;
  const words = text.match(/\S+/g)?.length ?? 0;
  const files = new Set(text.match(FILE) ?? []).size;

  // looking something up in order to fix it is not a lookup
  const light = hits(text, LIGHT).filter((l) => l !== 'lookup' || !/\bfix/.test(text));
  const standard = hits(text, STANDARD);
  const work = text.replace(DOCUMENT, ' ');
  if (work !== text && !light.includes('small docs')) light.push('small docs');
  let heavy = hardParts(work);
  if (heavy.length) heavy = hardParts(work.replace(FILE, ' ').replace(SMALL_EDIT, ' ')); // a file name says where, not what
  if (failed && !heavy.length) heavy.push('difficult debugging');
  const risky = hits(all, RISK);
  const rule = ['heavy', 'standard', 'light'].find((t) => config.rules[t].some((s) => text.includes(s.toLowerCase())));

  const question = QUESTION.test(text.trim()) && !REQUEST.test(text);
  const eachFile = (MANY.test(text) && BULK.test(text)) || (files >= 5 && PER_FILE.test(text));
  const known = failed || eachFile || light.length + standard.length + heavy.length > 0;
  if (!force && !rule && (question || (!known && words < 8 && !REQUEST.test(text) && !OTHER_LANGUAGE(text, words)))) return { kind: 'chat' };

  const onlyTopic = heavy.length === 1 && TOPICS.includes(heavy[0]) && light.some((l) => CLEARLY_SMALL.includes(l) && !(l === 'small docs' && work !== text));
  const small = light.length > 0 && (heavy.length === 0 || onlyTopic) && !REAL_WORK.test(text) && items < 3 && words < 60;
  const dimensions = {
    difficulty: small ? 1 : heavy.length ? cap(7 + heavy.length) : 5,
    reasoning: small ? 0 : heavy.length ? cap(6 + 2 * heavy.length) : 3,
    complexity: cap(items + Math.max(0, standard.length - 2)),
    context: cap(files + Math.floor(size / 1500)),
    risk: risky.length ? cap(5 + 2 * risky.length) : 0,
  };
  // A rename or reformat is one command, however many files it touches.
  const oneCommand = small && light.some((l) => ['rename', 'typo', 'formatting', 'file operation', 'version bump'].includes(l));
  const big = !oneCommand && (eachFile || (items >= 5 && list.slice(0, 30).filter((i) => BUILDS.test(i) && !hits(i, LIGHT).length).length >= 5));
  const ui = big && INTERFACE.test(text) && !MECHANICAL.test(text) && !light.length;
  const d = dimensions;
  const score = Math.round(3.5 * d.difficulty + 2.5 * d.reasoning + 1.5 * d.complexity + d.context + 1.5 * d.risk);
  const mode = resolveMode(config.mode, { score, escalations });
  const limit = LIMITS[mode];
  const tier = rule ?? (score < limit.light ? 'light' : score >= limit.heavy && heavy.length ? 'heavy' : 'standard'); // risk or length alone is not hard
  const signals = [...(rule ? [`your ${rule} rule`] : []), ...(small ? light : heavy), ...risky, ...standard].slice(0, 4);
  const margin = Math.min(Math.abs(score - limit.light), Math.abs(score - limit.heavy));
  const confidence = rule ? 'high' : !known ? 'low' : margin >= 8 ? 'high' : 'medium';
  return { kind: 'task', tier, score, mode, confidence, signals, items, big, ui, judged: JUDGED.test(text), risky: d.risk > 0 || RISKY.test(all), dimensions };
}
