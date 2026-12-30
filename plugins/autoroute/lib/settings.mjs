// The settings and their checks. No imports: the in-app part uses this file too, and there is no Node there.
export const MODES = ['eco', 'balanced', 'performance', 'auto'];
export const TIERS = ['light', 'standard', 'heavy'];
// Aliases only: Claude Code resolves each one to the current model version.
export const MODELS = ['haiku', 'sonnet', 'opus', 'fable'];

export const OSS_PROFILES = ['crawl4ai', 'scrapling', 'searxng', 'playwright', 'browseruse', 'steel', 'activepieces', 'windmill', 'kokoro', 'qwen3tts', 'chatterbox', 'e2b', 'daytona'];

export const DEFAULTS = Object.freeze({
  enabled: true,
  mode: 'auto',
  pin: 'none',
  delegate: 'big',
  stuckAfter: 4,
  circuitAfter: 3,
  compress: true,
  announce: true,
  maxParallel: 4,
  maxEscalations: 2,
  maxAgentsPerPrompt: 12,
  maxOpusPerSession: 4,
  shadow: false,
  feedback: { large: 0, visual: 0 },
  models: { light: 'haiku', standard: 'sonnet', heavy: 'opus' },
  rules: { light: [], standard: [], heavy: [] },
  oss: { enabled: false, profiles: [], endpoints: {} },
});

const bool = (v) => (v === true || v === 'true' || v === 'on' ? true : v === false || v === 'false' || v === 'off' ? false : undefined);
const oneOf = (list) => (v) => (list.includes(v) ? v : undefined);
const int = (min, max) => (v) => {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v;
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
};

export const SETTINGS = {
  enabled: { parse: bool, hint: 'on | off' },
  mode: { parse: oneOf(MODES), hint: MODES.join(' | ') },
  pin: { parse: oneOf(['none', ...MODELS]), hint: ['none', ...MODELS].join(' | ') },
  delegate: { parse: oneOf(['big', 'always', 'tier']), hint: 'big | always | tier' },
  stuckAfter: { parse: int(0, 20), hint: '0-20, 0 is off' },
  circuitAfter: { parse: int(0, 10), hint: '0-10 identical failures, 0 is off' },
  compress: { parse: bool, hint: 'on | off' },
  announce: { parse: bool, hint: 'on | off' },
  'oss.enabled': { parse: bool, hint: 'on | off' },
  maxParallel: { parse: int(1, 16), hint: '1-16' },
  maxEscalations: { parse: int(0, 3), hint: '0-3' },
  maxAgentsPerPrompt: { parse: int(1, 50), hint: '1-50' },
  maxOpusPerSession: { parse: int(0, 50), hint: '0-50 Opus starts AutoRoute may suggest, 0 is no limit' },
  shadow: { parse: bool, hint: 'on | off' },
  'feedback.large': { parse: int(0, 6), hint: '0-6, "not needed" ratings of large-job hand-overs' },
  'feedback.visual': { parse: int(0, 6), hint: '0-6, the same for 3D and animation' },
  'models.light': { parse: oneOf(MODELS), hint: MODELS.join(' | ') },
  'models.standard': { parse: oneOf(MODELS), hint: MODELS.join(' | ') },
  'models.heavy': { parse: oneOf(MODELS), hint: MODELS.join(' | ') },
};

/** The stored count after one rating. "Good call" only takes back earlier "not needed" ratings. */
export const rated = (count, good) => Math.max(0, Math.min(6, count + (good ? -1 : 1)));

const get = (obj, key) => key.split('.').reduce((o, k) => o?.[k], obj);
export function setKey(obj, key, value) {
  const [a, b] = key.split('.');
  if (b) obj[a][b] = value;
  else obj[a] = value;
}

/** Keep valid values, fall back to defaults for the rest. */
export function sanitize(raw) {
  const cfg = JSON.parse(JSON.stringify(DEFAULTS));
  for (const [key, { parse }] of Object.entries(SETTINGS)) {
    const value = parse(get(raw, key));
    if (value !== undefined) setKey(cfg, key, value);
  }
  for (const tier of TIERS) {
    const list = raw?.rules?.[tier];
    if (Array.isArray(list)) cfg.rules[tier] = list.filter((s) => typeof s === 'string' && s.trim()).slice(0, 50);
  }
  const oss = raw?.oss && typeof raw.oss === 'object' ? raw.oss : {};
  const enabled = bool(oss.enabled);
  if (enabled !== undefined) cfg.oss.enabled = enabled;
  if (Array.isArray(oss.profiles)) cfg.oss.profiles = oss.profiles.filter((s) => OSS_PROFILES.includes(s)).slice(0, 20);
  if (oss.endpoints && typeof oss.endpoints === 'object') {
    for (const name of OSS_PROFILES) {
      const value = oss.endpoints[name];
      if (typeof value === 'string' && value.trim() && value.length <= 200) cfg.oss.endpoints[name] = value.trim();
    }
  }
  for (const name of OSS_PROFILES) {
    const flag = bool(oss[name]);
    if (flag !== undefined) cfg.oss[name] = flag;
  }
  return cfg;
}
