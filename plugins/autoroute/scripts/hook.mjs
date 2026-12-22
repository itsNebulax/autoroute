// Single entry point for every AutoRoute hook. It must never break a session:
// any internal error exits 0 with no output, so Claude Code carries on as usual.
import fs from 'node:fs';
import path from 'node:path';
import { handle } from '../lib/handle.mjs';
import { dataDir } from '../lib/state.mjs';

try {
  const out = handle(JSON.parse(fs.readFileSync(0, 'utf8')), dataDir());
  if (out) process.stdout.write(JSON.stringify(out));
} catch (err) {
  try {
    fs.mkdirSync(dataDir(), { recursive: true });
    fs.writeFileSync(path.join(dataDir(), 'last-error.txt'), `${new Date().toISOString()}\n${err?.stack ?? err}\n`);
  } catch {
    /* nothing left to try */
  }
}
