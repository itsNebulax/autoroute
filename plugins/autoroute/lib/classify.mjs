// Sorts a message with a small local model: no model call, no network, about a millisecond.
// The weights are in model.mjs, made by bench/train-router.mjs. Only what must never depend on a guess is a fixed rule here.
import { BIAS, GROUPS, GROUP_WEIGHTS, SCALE, WEIGHTS } from './model.mjs';
import { VERB, groupMap, sentences, shape, typedText, withoutCode } from './text.mjs';

const RISK = [
  ['security', /\b(oauth\w*|auth(?!or(?!i[sz]))\w*|security|encrypt\w*|crypto\w*|passwords?|permissions?|vulnerab\w*)\b/],
  ['money', /\b(payments?|billing|checkout|invoic\w*|purchases?)\b/],
  ['data safety', /\b(data ?loss|schema migrations?|migrate (the )?(database|data)|drop table|production (data|database))\b/],
];
// Work that can destroy something, whatever its size: not for a cheaper model.
const RISKY = /\b(migrat\w*|upgrad\w*|drops?|delet(?:e|es|ed|ing)|wip(?:e|es|ed|ing)|purg(?:e|es|ed|ing)|truncate|overwrit\w*|secrets?|credentials?|api keys?|production|prod|deploy\w*|lösch\w*|migrier\w*|produktion\w*|supprim\w*|elimina\w*|borra\w*|producción)\b/;
const DANGER = new RegExp([...RISK.map(([, re]) => re), RISKY].map((re) => re.source).join('|')); // one look at a long message
// Checked only when a job in many places could go to a cheaper model, so it can be broad: a miss costs less than damage.
const DATA = String.raw`(?:records?|rows?|users?|accounts?|customers?|tables?|databases?|schemas?|sessions?|backups?|orders?|carts?|invoices?|subscriptions?|balances?|wallets?|buckets?|servers?|tabellen?|datenbank\w*|benutzer|kunden|konten|tablas?|usuarios?|clientes?|cuentas?|clients|comptes?|utilisateurs?)`;
const BULK_RISK = new RegExp(
  [
    String.raw`\b(?:remov|eras|clear|clean|empt|reset|revok|cancel|clos|expir|kill|zero|merg|dedup|deactivat|disabl|entfern|leer|vac[ií]a|quita|vide|efface)\w*\b[^.;\n]{0,60}\b${DATA}\b`,
    String.raw`\b(?:renam|alter|reindex|vacuum)\w*\b[^.;\n]{0,40}\b(?:columns?|tables?|schemas?|databases?|spalten|columnas?)\b`,
    String.raw`\b(?:refund|revok|rotat|unsubscrib|roll(?:ing)? ?out|force[- ]push|sudo|chmod)\w*\b`,
    String.raw`\b(?:stripe|paypal|api|secret|access|private|signing|encryption) ?(?:keys?|tokens?)\b`,
    String.raw`\b(?:csrf|xss|cors|pentest|origin checks?|injections?|sql inputs?|sanitiz\w*|sanitis\w*|escap\w*|firewalls?|log-?in|sign-?in|cookies?|certificates?|2fa|mfa|jwt|rate[- ]limit\w*|access control|balances?)\b`,
    String.raw`\blive (?:db|databases?|data|servers?|site|system|saves?)\b`,
  ].join('|'),
);
// A script, a question, a condition or a complaint about all files is one job, however many files it names.
const ONE_JOB =
  /^(?:(?!\b(?:every|each|all)\b)[^.\n])*\b(?:script|program|tool|command|function|macro|helper) (?:that|which|to (?!(?:every|each|all|the \d+)\b))|\b(?:tell|show) me (?:what|which|how|if|whether|where|why|who)\b|\bneeds? (?:[\w-]+ ){0,3}to (?:pass|succeed|work|be (?:green|done|ready))\b|\bkeeps? \w+ing\b/;
// "Do not touch production" is a limit, not the job. "Don't forget to delete" is the job.
// It ends where the request starts: "without touching the api add tests".
const FORBIDDEN = /\b(?:do not|don['’]?t|never|without) (?:delet|drop|remov|touch|chang|modif|edit|alter|migrat|upgrad|deploy|break)\w*(?:(?! (?:and|but|then|until|unless|except|before|without) |(?<!\b(?:the|an?|any|all|our|my|your|this|that|or|nor|to|how|we|i)) (?:just|please|add|make|create|build|animate|fix|write|implement|convert|delete|remove|drop|deploy|migrate) )[^.,;:!?\n])*/g;

const QUESTION = /^((when|where) (is|are|was|do|does|did|should|can|will)|what|why|how|who|which|is|are|does|did|do (you|i|we|they)|can you (explain|tell)|could you (explain|tell)|explain|tell me|show me)\b/;
// A verb that starts a clause is a request: "why does it hang? Find out and patch it".
const CLAUSE = String.raw`(?:^|[.,;:!?\n]\s*(?:[-*•]\s+|\d+[.)]\s+)?|\b(?:and|then|please|also|(?:can|could|would) you)\s+)`;
const REQUEST = new RegExp(CLAUSE + VERB + '\\b');
const REQUESTS = new RegExp('(?:^|[.;:!?\\n]\\s*|\\b(?:and|then|please|also|you)\\s+)' + VERB + '\\b[^.;!?\\n]{0,200}', 'g');
// "Types for every function in this file" is one place, however many functions it holds.
const ONE_FILE = /\b(?:in|of|inside) (?:this|the|that|one) (?:[\w-]+ )?(?:file|module|class|script)\b/;
const LIST_ITEM = /^[ \t]*(?:[-*•]|\d{1,3}[.)])[ \t]+\S.*/gm;
const JUDGED = /\b(audit|review|re-?design|restyle)\w*\b/;

const LONG = 800; // a longer one takes the app milliseconds
const END = 250;
/** A long message says what it wants at its start or its end. From the middle only what reads like a request is kept. */
function gist(text) {
  if (text.length <= LONG) return text.toLowerCase();
  let middle = '';
  for (const [line] of text.slice(END, -END).toLowerCase().matchAll(REQUESTS)) if ((middle += line.replace(/^[.;:!?\s]*/, '\n')).length > 200) break;
  return `${text.slice(0, END).toLowerCase()}${middle}\n${text.slice(-END).toLowerCase()}`;
}
/** What sorting reads: typed text without code, limits or runs of blanks. The training script uses it too. */
export const request = (prompt) => gist(withoutCode(typedText(prompt)).replace(/\s{2,}/g, (s) => (s.includes('\n') ? '\n' : ' '))).replace(FORBIDDEN, ' ');

// The columns of the model. "other", "small" and "not risky" have none: theirs would always be 0.
const COLUMNS = 8;
const ZERO = 66; // the character that stands for a weight of 0
const DOMAINS = ['other', '3d', 'ui', 'gameplay', 'hard', 'mechanical'];

function shares(...z) {
  const e = [1, ...z.map(Math.exp)];
  const sum = e.reduce((a, b) => a + b);
  return e.map((v) => v / sum);
}

let table = null; // the weights as numbers, made for the first message: the app reads those much faster than characters
function read(z, slots) {
  if (!table) {
    table = new Int16Array(WEIGHTS.length + GROUP_WEIGHTS.length);
    for (let i = 0; i < WEIGHTS.length; i++) table[i] = WEIGHTS.charCodeAt(i) - ZERO;
    table.set(GROUP_WEIGHTS, WEIGHTS.length);
  }
  const w = table;
  let [a, b, c, d, e, f, g, h] = z;
  for (let i = 0; i < slots.length; i++) {
    const at = slots[i] * COLUMNS;
    a += w[at];
    b += w[at + 1];
    c += w[at + 2];
    d += w[at + 3];
    e += w[at + 4];
    f += w[at + 5];
    g += w[at + 6];
    h += w[at + 7];
  }
  z.splice(0, COLUMNS, a, b, c, d, e, f, g, h);
}

/** The chance of each answer, from the summed weights of n slots. */
function answer(z, n, form) {
  const sum = [...z];
  read(sum, form);
  const [a, b, c, d, e, f, g, h] = sum.map((v, k) => (v * SCALE) / Math.sqrt(n + form.length) + BIAS[k]);
  const domain = shares(a, b, c, d, e);
  const size = shares(f, g);
  const work = 1 - size[0];
  return {
    domain,
    small: size[0],
    heavy: work * (domain[1] + domain[4]), // 3D or a hard problem
    middle: work * (domain[2] + domain[3]), // interface or gameplay
    bulk: size[2] * (domain[0] + domain[5]),
    risk: shares(h)[1],
  };
}

let groups = null; // made for the first message that needs it
/** The answer for the whole message, and for each sentence of a message that has several. */
export function predict(text) {
  const list = sentences(text, (groups ??= groupMap(GROUPS)));
  const sum = new Array(COLUMNS).fill(0);
  let n = 0;
  const parts = [];
  for (const s of list) {
    n += s.length;
    if (list.length === 1 || s.words < 3) {
      read(sum, s.slots);
      continue;
    }
    const z = new Array(COLUMNS).fill(0);
    read(z, s.slots);
    for (let k = 0; k < COLUMNS; k++) sum[k] += z[k];
    parts.push(answer(z, s.length, shape([s])));
  }
  return { ...answer(sum, n, shape(list)), parts };
}

// How sure the model has to be. A wrong hand-over costs money, a missed one only quality. Chosen by cross-validation.
export const LIMITS = { eco: 0.75, balanced: 0.7, performance: 0.55 };
const BULK = 0.7;
const VISUAL = 0.55; // the share of 3D itself, on top of being sure that the work is 3D or hard
const PART = 0.75; // one sentence of several, without the rest
const HINT = 0.3; // the least one sentence must show when the whole message says so
const SMALL = 0.87; // sure enough to call it light work

/** How much surer a hand-over must be after this many "not needed" ratings: 0.05 for every 3, at most 0.1. */
const caution = (ratings) => Math.floor(ratings / 3) * 0.05;

/** `route:opus` picks a model for one prompt; `route:off` skips routing for it. */
export function parseOverride(prompt) {
  return prompt.match(/(?:^|\s)route:(haiku|sonnet|opus|fable|off)\b/i)?.[1].toLowerCase() ?? null;
}

export function resolveMode(mode, { score }) {
  if (mode !== 'auto') return mode;
  return score < 24 ? 'eco' : 'balanced';
}

export function classify(prompt, config, { force = false, failed = false } = {}) {
  // Pasted logs and code add context size, but their words are not the request.
  const lower = withoutCode(typedText(prompt)).toLowerCase();
  const asked = lower.replace(FORBIDDEN, ' ');
  const all = DANGER.test(asked) ? asked : ''; // danger counts wherever it is mentioned
  const text = request(prompt);
  const p = predict(text);
  const items = text.match(LIST_ITEM)?.length ?? 0;
  const rule = ['heavy', 'standard', 'light'].find((t) => config.rules[t].some((s) => asked.includes(s.toLowerCase())));

  const words = text.match(/\S+/g)?.length ?? 0;
  const brief = words < 8 && !(text.length > 9 && /[^\x00-\xff]/.test(text)); // some languages write without spaces
  const chat = p.small >= 0.5 && !REQUEST.test(text) && (QUESTION.test(text.trim()) || (brief && p.domain[0] >= 0.5));
  if (!force && !rule && !failed && chat) return { kind: 'chat' };

  // 0 is a small job, 40 ordinary work, 100 hard or visual work
  const score = Math.round(100 * (p.heavy + 0.4 * (1 - p.small - p.heavy)));
  const mode = resolveMode(config.mode, { score });
  const sure = LIMITS[mode];
  const part = Math.max(sure, PART);
  // Many harmless sentences add up to what looks like work, so one of them has to look like it by itself.
  const seen = (share) => p.parts.length < 2 || p.parts.some((s) => share(s) >= HINT);
  const heavy = failed || (p.heavy >= sure && seen((s) => s.heavy + s.middle)) || p.parts.some((s) => s.heavy >= part);
  const risks = all ? RISK.filter(([, re]) => re.test(all)).map(([name]) => name) : [];
  const risky = risks.length > 0 || RISKY.test(all) || p.risk >= 0.5;
  const tier = rule ?? (heavy ? 'heavy' : p.small >= SMALL && !risky ? 'light' : 'standard');
  const big = !heavy && !ONE_FILE.test(text) && !ONE_JOB.test(text) && (!rule || rule === 'light') && ((p.bulk >= BULK && seen((s) => s.bulk)) || p.parts.some((s) => s.bulk >= BULK));
  const domain = DOMAINS[p.domain.indexOf(Math.max(...p.domain))];
  // 3D has to be likely by itself: a mix of "maybe 3D" and "maybe a hard bug" is no reason to hand over.
  const solid = Math.max(...[p, ...p.parts].map((s) => (1 - s.small) * s.domain[1]));
  const visual = heavy && !rule && !failed && solid >= VISUAL;
  const chance = big ? Math.max(p.bulk, ...p.parts.map((s) => s.bulk)) : visual ? solid : Math.max(...p.domain);
  const doubted = !rule && (big ? chance < BULK + caution(config.feedback.large) : visual && chance < VISUAL + caution(config.feedback.visual));
  const what = failed ? 'failed before' : { '3d': '3D or animation', hard: 'hard problem', other: 'general' }[domain] ?? domain;
  const signals = [...(rule ? [`your ${rule} rule`] : []), what, ...(big ? ['many places'] : []), ...risks];
  const confidence = rule || Math.abs(p.small - 0.5) > 0.35 ? 'high' : Math.max(...p.domain) < 0.4 ? 'low' : 'medium';
  return { kind: 'task', tier, rule, visual, doubted, domain, chance: Math.round(chance * 100) / 100, score, mode, confidence, signals, items, big, judged: JUDGED.test(text), risky: risky || (big && BULK_RISK.test(asked)) };
}
