import fs from 'node:fs';
import path from 'node:path';
import { readText, writeAtomic } from './files.mjs';
import { sanitize } from './settings.mjs';

export * from './settings.mjs';

const file = (dir) => path.join(dir, 'config.json');

export function loadConfig(dir) {
  const text = readText(file(dir));
  if (text === null) return { config: sanitize({}), problem: null };
  try {
    return { config: sanitize(JSON.parse(text)), problem: null };
  } catch {
    return { config: sanitize({}), problem: 'config.json is not valid JSON, so defaults are in use' };
  }
}

export function saveConfig(dir, config) {
  // Keep a hand-edited file that no longer parses instead of overwriting it.
  if (loadConfig(dir).problem) fs.renameSync(file(dir), `${file(dir)}.bad`);
  writeAtomic(file(dir), `${JSON.stringify(config, null, 2)}\n`);
}
