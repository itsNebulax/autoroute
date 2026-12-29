import path from 'node:path';
import { plain } from './text.mjs';

/**
 * First line of a delegation prompt:
 *   [autoroute task=fix-login files=src/a.ts,"my dir/b.ts" from=<agentId> context=<agentId>,<agentId> why="short reason"]
 */
export function parseHeader(prompt = '') {
  const line = prompt.slice(0, 10_000).match(/^\s*\[autoroute\b((?:"[^"]*"|[^\]"])*)\]/)?.[1];
  const out = { found: line !== undefined, task: null, why: null, from: null, context: [], files: [] };
  if (!out.found) return out;
  for (const [, key, value] of line.matchAll(/(\w+)=((?:"[^"]*"|[^\s"])+)/g)) {
    const list = (value.match(/(?:"[^"]*"|[^,"])+/g) ?? []).map((s) => plain(s.replaceAll('"', ''))).filter(Boolean);
    if (key === 'files') out.files = list.slice(0, 50);
    else if (key === 'context') out.context = list.filter((id) => ID.test(id)).slice(0, 10);
    else if (['task', 'why', 'from'].includes(key)) out[key] = plain(value.replaceAll('"', '')).slice(0, 160) || null;
  }
  return out;
}

const ID = /^[\w-]{1,64}$/;

export const stripHeader = (prompt = '') => prompt.replace(/^\s*\[autoroute\b(?:"[^"]*"|[^\]"])*\]/, '');

export function normalizePath(file, cwd, platform = process.platform) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  if (platform === 'win32') file = file.replace(/^\/([a-z])(?=\/|$)/i, '$1:/'); // Git Bash writes C:\ as /c/
  // A glob covers everything below the folder before its first wildcard.
  const wild = file.search(/[*?{]/);
  const base = wild < 0 ? file : file.slice(0, Math.max(file.lastIndexOf('/', wild), file.lastIndexOf('\\', wild), 0)) || '.';
  const full = p.resolve(cwd || '.', base).replaceAll('\\', '/').replace(/\/+$/, '');
  // Windows and default macOS file systems ignore case.
  return platform === 'linux' ? full : full.toLowerCase();
}

export const overlaps = (a, b) => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
