// Opt-in open-source tool router. The hook never starts these programs and never
// opens a network connection. It only names the tool Claude should call, so HTML
// scraping, search, browser loops, TTS and sandboxes do not burn Claude tokens.

export const PROFILES = {
  crawl4ai: {
    group: 'scrape',
    title: 'Crawl4AI',
    match: /\b(crawl4ai|scrape|scraping|extract (the )?(page|article|html)|html to markdown|download (the )?(page|url|site))\b/i,
    hint: 'Use Crawl4AI to download the page and return clean Markdown. Do not paste raw HTML into this conversation.',
  },
  scrapling: {
    group: 'scrape',
    title: 'Scrapling',
    match: /\b(scrapling|css selector scrape|xpath scrape)\b/i,
    hint: 'Use Scrapling for the structured scrape and return only the extracted fields.',
  },
  searxng: {
    group: 'search',
    title: 'SearXNG',
    match: /\b(searxng|web search|search the web|google (for|this)|look up online)\b/i,
    hint: 'Use the local SearXNG instance for web search and read only the result snippets.',
  },
  playwright: {
    group: 'browser',
    title: 'Playwright MCP',
    match: /\b(playwright|browser automation|click through|fill (the |this )?form|screenshot (the |this )?page)\b/i,
    hint: 'Use Playwright MCP for the browser steps. Return the snapshot or assertion, not a full page dump.',
  },
  browseruse: {
    group: 'browser',
    title: 'Browser Use',
    match: /\b(browser[- ]use|autonomous browser)\b/i,
    hint: 'Use Browser Use for the multi-step browser task and report only the outcome.',
  },
  steel: {
    group: 'browser',
    title: 'Steel Browser',
    match: /\b(steel browser|steel\.dev)\b/i,
    hint: 'Use Steel Browser for the isolated browser session.',
  },
  activepieces: {
    group: 'workflow',
    title: 'Activepieces',
    match: /\b(activepieces|workflow automation|automate (the |this )?(workflow|pipeline))\b/i,
    hint: 'Use Activepieces for the workflow. Do not rebuild the loop in Claude tokens.',
  },
  windmill: {
    group: 'workflow',
    title: 'Windmill',
    match: /\b(windmill|windmill\.dev)\b/i,
    hint: 'Use Windmill for the workflow or script job.',
  },
  kokoro: {
    group: 'tts',
    title: 'Kokoro-82M',
    match: /\b(kokoro|text[- ]to[- ]speech|tts|speak (this|the) (text|line)|read (this|it) aloud)\b/i,
    hint: 'Use local Kokoro-82M for CPU text-to-speech. Do not send the audio job to a Claude model.',
  },
  qwen3tts: {
    group: 'tts',
    title: 'Qwen3-TTS',
    match: /\b(qwen3[- ]tts|qwen tts)\b/i,
    hint: 'Use the Qwen3-TTS profile for local speech synthesis.',
  },
  chatterbox: {
    group: 'tts',
    title: 'Chatterbox',
    match: /\b(chatterbox|voice clone)\b/i,
    hint: 'Use the Chatterbox profile for local speech synthesis.',
  },
  e2b: {
    group: 'sandbox',
    title: 'E2B OSS',
    match: /\b(e2b|code sandbox|isolated sandbox|run (this|the) (code|snippet) in a sandbox)\b/i,
    hint: 'Use the E2B OSS sandbox to run untrusted or throwaway code. Return stdout and the exit code only.',
  },
  daytona: {
    group: 'sandbox',
    title: 'Daytona',
    match: /\b(daytona|dev sandbox|workspace sandbox)\b/i,
    hint: 'Use Daytona for the isolated workspace. Return the command result, not the whole environment.',
  },
};

export const GROUPS = ['scrape', 'search', 'browser', 'workflow', 'tts', 'sandbox'];

const enabledProfiles = (config) => {
  if (!config?.oss?.enabled) return [];
  const wanted = config.oss.profiles?.length ? config.oss.profiles : Object.keys(PROFILES);
  return wanted.filter((name) => PROFILES[name] && config.oss[name] !== false);
};

/** First matching enabled profile, or null. */
export function matchOss(prompt, config) {
  const text = String(prompt ?? '').slice(0, 20_000);
  for (const name of enabledProfiles(config)) {
    const profile = PROFILES[name];
    if (profile.match.test(text)) return { name, ...profile };
  }
  return null;
}

export function ossHint(match, config) {
  if (!match) return null;
  const endpoint = config?.oss?.endpoints?.[match.name];
  const where = endpoint ? ` Endpoint: ${endpoint}.` : '';
  return `AutoRoute OSS: ${match.title}.${where} ${match.hint}`;
}

export function listProfiles(config) {
  const on = new Set(enabledProfiles(config));
  return Object.entries(PROFILES).map(([name, p]) => ({
    name,
    group: p.group,
    title: p.title,
    enabled: on.has(name),
  }));
}
