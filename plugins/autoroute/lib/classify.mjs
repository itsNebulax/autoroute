// Deterministic classifier: no model call, no network, a few milliseconds.
import { preroute } from './preroute.mjs';
import { typedText, withoutCode } from './text.mjs';

const LIGHT = [
  ['rename', /\brenam(e|ing)\b/],
  ['typo', /\b(typos?|misspell\w*|spelling)\b/],
  ['formatting', /\b(re-?format|(fix|correct|clean up) (the )?([\w-]+ )?formatting|format (the |this |all )?(code|files?|project)|prettier|indentation|whitespace|sort (the )?imports)\b/],
  ['small docs', /\b(changelog|docstrings?|jsdoc|code comments?|(add|fix|update) (a |the )?(comments?|readme))\b/],
  ['lookup', /\b((grep|glob|ripgrep)\b|\brg\b|find files?|list files?|git\s+(status|diff|log|show|blame)|read (the |this )?(error |build )?(logs?|docs?|documentation|readme))\b/],
  ['boilerplate', /\b(boilerplate|scaffold|stub out|license header|copyright header)\b/],
  ['file operation', /\b(move|copy|delete|remove) (the |this |these |all )?([\w./-]+ ){0,3}(files?|folders?|director(y|ies))\b/],
  ['version bump', /\bbump (the |our )?([\w@/.-]+ )?(version|dependenc\w*|deps|to v?\d)|\bversion bump\b/],
  ['text or value change', /\b(rewrite|reword|rephrase) (the |this )?([\w-]+ ){0,3}(paragraph|sentence|message|text|title|wording)\b|\bfix (the |a |this )?(broken |dead )?links?\b|\bset (the )?[\w.-]+ to [\w.-]+/],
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
  ['difficult debugging', /\b(intermittent\w*|flaky|heisenbug|memory leaks?|root cause|segfault|can'?t figure out|still (broken|failing|crash\w*)|tried everything)\b/],
  ['physics or animation system', /\b(physics (system|engine|simulation)|inverse kinematics|ragdolls?|rigid ?bod(y|ies)|animation (system|engine|blending)|procedural animation|collision (system|detection))\b/],
  ['distributed system', /\b(distributed (system|\w+ (queue|lock|cache))|event sourcing|sharding)\b/],
  ['large scope', /\b(from scratch|entire (codebase|project|app)|whole (codebase|project)|large-scale|production-ready|rewrite (the |our )?([\w-]+ )?(app|application|engine|backend|frontend|module|system|service|server))\b/],
  ['multi-system integration', /\b(multi-?system|multiple (systems|services|apis)|end-to-end(?! tests?\b))\b/],
];
// Hard to build, but often only mentioned: "add a button to the parser screen".
const HARD_TO_BUILD =
  /\b(implement|design|build|create|develop|optimi[sz]e|write (an?|our|the))\b(?! (an? |the )?(unit |integration )?(tests?|docs?|documentation|page|button|link)\b)[^.,;\n]{0,40}\b(algorithms?|parser|compiler|interpreter|pathfinding|physics|concurren\w+|consensus|replication|microservices?|distributed)\b/;
const RISK = [
  ['security', /\b(oauth\w*|auth(?!or(?!i[sz]))\w*|security|encrypt\w*|crypto\w*|passwords?|permissions?|vulnerab\w*)\b/],
  ['money', /\b(payments?|billing|checkout|invoic\w*|purchases?)\b/],
  ['data safety', /\b(data ?loss|schema migrations?|migrate (the )?(database|data)|drop table|production (data|database))\b/],
];
const QUESTION = /^((when|where) (is|are|was|do|does|did|should|can|will)|what|why|how|who|which|is|are|does|did|do (you|i|we|they)|can you (explain|tell)|could you (explain|tell)|explain|tell me|show me)\b/;
// A verb that starts a clause is a request: "why does it hang? Find out and patch it".
const CLAUSE = String.raw`(?:^|[.,;:!?\n]\s*(?:[-*•]\s+|\d+[.)]\s+)?|\b(?:and|then|please|also|(?:can|could|would) you)\s+)`;
const REQUEST = new RegExp(`${CLAUSE}(implement|build|create|refactor|fix|rename|add|make|update|change|patch|clear|remove|delete|replace|write|find|move|split|check|merge|convert|test)\\b`);
const REAL_WORK = new RegExp(`${CLAUSE}(implement|build|create|refactor|develop|integrate|migrate|design|debug)\\b|\\bbugs?\\b|\\badd\\b[^.,;\\n]{0,40}\\b(feature|support|tests?|validation)\\b`);
// Languages written without spaces, and accented text long enough to be a request.
const OTHER_LANGUAGE = (text, words) => (/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{sc=Thai}]/u.test(text) ? text.trim().length >= 10 : words >= 5 && /[^\x00-\x7f]/.test(text) && /\p{L}/u.test(text.replace(/[\x00-\x7f]/g, '')));

// These can be the subject of a small edit ("rename the Parser class") as well as real work.
const TOPICS = ['architecture', 'advanced algorithm', 'physics or animation system', 'distributed system', 'large scope'];
const CLEARLY_SMALL = ['rename', 'typo', 'formatting', 'small docs', 'file operation', 'version bump', 'text or value change'];

// Work repeated over many files. This is where a worker earns back its start-up cost.
const BULK = /\b(every|each|all|across)( of)?( the| our| my)? ([\w-]+ ){0,2}(modules|files|components|pages|endpoints|functions|screens|services|packages|classes|routes|models|commands|module|file|component|page|endpoint|function|screen|service|package|class|route|model|command)\b/;

const hits = (text, table) => table.filter(([, re]) => re.test(text)).map(([name]) => name);
const SCAN_LIMIT = 20_000; // characters; the hook runs before every prompt
const cap = (n) => Math.min(10, n);

const LIMITS = {
  eco: { light: 24, heavy: 60 },
  balanced: { light: 20, heavy: 45 },
  performance: { light: 10, heavy: 32 },
};

// delegate "tier": 3D and animation go to the heavy model, when the message asks for work.
const VISUAL = /\b(3d|animat\w*|shaders?|vfx|blender|rig(ged|ging)?|render(s|ed|ing)? (the |a |this |my )?(3d |final )?(scene|animation|frames?|video|shot|image|model))\b/;
// Words that make it a text or code chore, whatever it is about.
const CHORE = /\b(typos?|readme|docs?|comments?|links?|rename|changelog)\b/;
const DOING = /\b(make|create|build|generate|add|animate|render|model|rig|fix|change|improve|redo|replace|remake)\b/;
const ASKS = /^\s*(what|why|how|who|which|when|where|is|are|does|do you|explain|tell me)\b/i;

export function kindOf(prompt) {
  const text = withoutCode(typedText(prompt)).slice(0, SCAN_LIMIT).toLowerCase();
  return !ASKS.test(text) && !CHORE.test(text) && VISUAL.test(text) && DOING.test(text) ? { name: '3D or animation' } : null;
}

/**
 * A worker starts from nothing and reads the project again, so ordinary work is cheapest
 * done here. Only hard, visual or large jobs are handed over; being stuck is caught later.
 */
export function tierByKind(c, kind) {
  if (c.tier === 'heavy' || kind) return 'heavy';
  return c.big || c.items >= 3 ? 'standard' : 'light';
}

/** Which tier a prompt goes to when sorting by kind, or null for chat. */
export function sortFor(prompt, config) {
  const kind = kindOf(prompt);
  const c = classify(prompt, config, { force: Boolean(kind) });
  if (c.kind === 'chat') return null;
  const tier = tierByKind(c, kind);
  return { tier, why: kind?.name ?? (tier === 'standard' ? 'a large job' : `a ${tier === 'light' ? 'small' : 'hard'} task`) };
}

/** `route:opus` picks a model for one prompt; `route:off` skips routing for it. */
export function parseOverride(prompt) {
  return prompt.match(/(?:^|\s)route:(haiku|sonnet|opus|fable|off)\b/i)?.[1].toLowerCase() ?? null;
}

export function resolveMode(mode, { score, risk, escalations = 0 }) {
  if (mode !== 'auto') return mode;
  if (risk >= 9 || escalations >= 2) return 'performance';
  return score < 24 ? 'eco' : 'balanced';
}

export function classify(prompt, config, { escalations = 0, force = false, size = prompt.length } = {}) {
  // Pasted logs and code add context size, but their words are not the request.
  const text = withoutCode(typedText(prompt)).slice(0, SCAN_LIMIT).toLowerCase();
  const items = (text.match(/^[ \t]*(?:[-*•]|\d{1,3}[.)])[ \t]+\S/gm) ?? []).length;
  const words = text.split(/\s+/).filter(Boolean).length;
  const files = new Set(text.match(/\b[\w/\\-]{1,200}\.(?:[cm]?[jt]sx?|py|go|rs|java|cs|cpp|c|h|rb|php|luau?|css|html|json|ya?ml|toml|md|sql|sh|ps1|vue|svelte|swift|kt)\b/g) ?? []).size;

  const light = hits(text, LIGHT);
  const standard = hits(text, STANDARD);
  const heavy = hits(text, HEAVY);
  if (!heavy.length && HARD_TO_BUILD.test(text)) heavy.push('advanced algorithm');
  const risky = hits(text, RISK);
  const rule = ['heavy', 'standard', 'light'].find((t) => config.rules[t].some((s) => text.includes(s.toLowerCase())));

  const question = QUESTION.test(text.trim()) && !REQUEST.test(text);
  const pre = preroute(text);
  if (pre?.tier === 'light' && !light.includes(pre.lane === 'boilerplate' ? 'boilerplate' : 'lookup')) {
    light.push(pre.lane === 'boilerplate' ? 'boilerplate' : 'lookup');
  }
  const known = light.length + standard.length + heavy.length > 0;
  if (!force && !rule && (question || (!known && words < 8 && !REQUEST.test(text) && !OTHER_LANGUAGE(text, words)))) return { kind: 'chat' };

  const onlyTopic = heavy.length === 1 && TOPICS.includes(heavy[0]) && light.some((l) => CLEARLY_SMALL.includes(l));
  const lookupOnly = pre?.tier === 'light' && heavy.length === 0 && !REAL_WORK.test(text);
  const small = (light.length > 0 && (heavy.length === 0 || onlyTopic) && !REAL_WORK.test(text) && items < 3 && words < 60) || lookupOnly;
  const dimensions = {
    difficulty: small ? 1 : heavy.length ? cap(7 + heavy.length) : 5,
    reasoning: small ? 0 : heavy.length ? cap(6 + 2 * heavy.length) : 3,
    complexity: cap(items + Math.max(0, standard.length - 2)),
    context: cap(files + Math.floor(size / 1500)),
    risk: risky.length ? cap(5 + 2 * risky.length) : 0,
  };
  // A rename or reformat is one command, however many files it touches.
  const oneCommand = small && light.some((l) => ['rename', 'typo', 'formatting', 'file operation', 'version bump'].includes(l));
  const big = !oneCommand && (items >= 5 || files >= 5 || BULK.test(text));
  const d = dimensions;
  const score = Math.round(3.5 * d.difficulty + 2.5 * d.reasoning + 1.5 * d.complexity + d.context + 1.5 * d.risk);
  const mode = resolveMode(config.mode, { score, risk: d.risk, escalations });
  const limit = LIMITS[mode];
  let tier = rule ?? (score < limit.light ? 'light' : score >= limit.heavy ? 'heavy' : 'standard');
  // Lookups and boilerplate stay on the light tier even when the score sits near the edge.
  if (!rule && pre?.tier === 'light' && heavy.length === 0 && !REAL_WORK.test(text)) tier = 'light';
  const lane = pre?.lane ?? (tier === 'light' ? 'light' : tier === 'heavy' ? 'heavy' : 'standard');
  const signals = [...(rule ? [`your ${rule} rule`] : []), ...(small ? light : heavy), ...risky, ...standard].slice(0, 4);
  const margin = Math.min(Math.abs(score - limit.light), Math.abs(score - limit.heavy));
  const confidence = rule ? 'high' : !known ? 'low' : margin >= 8 ? 'high' : 'medium';
  return { kind: 'task', tier, lane, score, mode, confidence, signals, items, big, dimensions };
}
