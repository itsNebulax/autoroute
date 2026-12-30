import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run } from '../src/cli.mjs';

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-')), 'data.json');
assert.equal(run(['add', 'Write report'], { file }), 'added #1');
assert.equal(run(['list'], { file }), '#1 [ ] Write report');
console.log('ok');
