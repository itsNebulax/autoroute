// Hooks run as separate processes, often at the same time. State is therefore one
// small file per agent or path, plus an append-only event log. Checks that must see
// every earlier launch run inside lock().
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readText, retry, sleep, writeAtomic } from './files.mjs';

const PENDING_TTL = 15_000; // allowed by the hook, but never started
const ACTIVE_TTL = 2 * 3600_000; // started, but its stop was never seen
const SESSION_TTL = 7 * 86_400_000;
const LOCK_STALE = 5_000;
const LOG_LIMIT = 5 * 1024 * 1024;

export const dataDir = () => process.env.CLAUDE_PLUGIN_DATA || path.join(os.homedir(), '.claude', 'plugins', 'data', 'autoroute');
export const hash = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 24);
export const newId = () => crypto.randomUUID().slice(0, 8);
const safe = (id) => String(id ?? 'unknown').replace(/[^\w-]/g, '_').slice(0, 100);

function readJson(file) {
  const text = readText(file);
  try {
    return text && JSON.parse(text);
  } catch {
    return null;
  }
}

export class Session {
  constructor(dir, id) {
    this.data = dir;
    this.id = safe(id);
    this.root = path.join(dir, 'sessions', this.id);
  }
  file(kind, id) {
    return path.join(this.root, kind, `${safe(id)}.json`);
  }
  get(kind, id) {
    return readJson(this.file(kind, id));
  }
  put(kind, id, value) {
    writeAtomic(this.file(kind, id), JSON.stringify(value));
  }
  drop(kind, id) {
    retry(() => fs.rmSync(this.file(kind, id), { force: true }));
  }
  list(kind) {
    let names = [];
    try {
      names = fs.readdirSync(path.join(this.root, kind));
    } catch {
      /* nothing stored yet */
    }
    return names
      .filter((n) => n.endsWith('.json'))
      .map((n) => ({ key: n.slice(0, -5), ...readJson(path.join(this.root, kind, n)) }))
      .filter((r) => r.ts)
      .sort((a, b) => a.ts - b.ts || (a.key < b.key ? -1 : 1));
  }
  /** Agents holding a slot: started and not stopped, or allowed and about to start. */
  running(now = Date.now()) {
    return [
      ...this.list('active').filter((r) => now - r.ts < ACTIVE_TTL),
      ...this.list('pending').filter((r) => now - r.ts < PENDING_TTL),
    ];
  }
  /** Workers that really started, or are about to. Refused launches and those that never started do not count. */
  started() {
    return [...new Map([...this.list('starts'), ...this.running(), ...this.list('agents')].map((r) => [r.key, r])).values()];
  }
  isActive(agentId) {
    const rec = this.get('active', agentId);
    return Boolean(rec && Date.now() - rec.ts < ACTIVE_TTL);
  }
  /** Runs fn while no other hook of this session is inside lock(). */
  lock(fn) {
    const dir = path.join(this.root, 'lock');
    fs.mkdirSync(this.root, { recursive: true, mode: 0o700 });
    const giveUp = Date.now() + LOCK_STALE + 1000;
    let held = false;
    while (!held && Date.now() < giveUp) {
      try {
        fs.mkdirSync(dir); // atomic: exactly one process succeeds
        held = true;
      } catch (err) {
        // Windows reports EPERM while another process is removing the folder.
        if (!['EEXIST', 'EPERM', 'EACCES'].includes(err.code)) throw err;
        try {
          if (Date.now() - fs.statSync(dir).mtimeMs > LOCK_STALE) fs.rmdirSync(dir); // its owner crashed
        } catch {
          /* already gone */
        }
        sleep(15);
      }
    }
    try {
      return fn(); // without the lock after a long wait: a loose limit beats a stuck session
    } finally {
      if (held) retry(() => fs.rmdirSync(dir));
    }
  }
  /** Returns the agent that already holds this path, or null once it is ours. */
  claim(target, agentId) {
    const key = hash(target);
    if (this.get('claims', key)?.agentId === agentId) return null;
    return this.lock(() => {
      const holder = this.get('claims', key)?.agentId;
      if (holder && holder !== agentId && this.isActive(holder)) return holder;
      this.put('claims', key, { ts: Date.now(), agentId, target });
      return null;
    });
  }
  holder(target) {
    const holder = this.get('claims', hash(target))?.agentId;
    return holder && this.isActive(holder) ? holder : null;
  }
  release(agentId) {
    for (const c of this.list('claims')) if (c.agentId === agentId) this.drop('claims', c.key);
  }
  log(event) {
    fs.mkdirSync(this.data, { recursive: true });
    retry(() => fs.appendFileSync(path.join(this.data, 'events.jsonl'), `${JSON.stringify({ ts: Date.now(), session: this.id, ...event })}\n`, { mode: 0o600 }));
  }
}

export function readEvents(dir) {
  const out = [];
  for (const name of ['events.jsonl.1', 'events.jsonl']) {
    for (const line of (readText(path.join(dir, name)) ?? '').split('\n')) {
      try {
        if (line) out.push(JSON.parse(line));
      } catch {
        /* skip a torn line */
      }
    }
  }
  return out;
}

/** Runs once per session start. */
export function prune(dir, now = Date.now()) {
  const log = path.join(dir, 'events.jsonl');
  try {
    if (fs.statSync(log).size > LOG_LIMIT) fs.renameSync(log, `${log}.1`);
  } catch {
    /* no log yet */
  }
  const root = path.join(dir, 'sessions');
  let names = [];
  try {
    names = fs.readdirSync(root);
  } catch {
    return;
  }
  for (const name of names) {
    const target = path.join(root, name);
    const times = [target, ...['active', 'agents', 'meta'].map((k) => path.join(target, k))].map((p) => {
      try {
        return fs.statSync(p).mtimeMs;
      } catch {
        return 0;
      }
    });
    try {
      if (now - Math.max(...times) > SESSION_TTL) fs.rmSync(target, { recursive: true, force: true });
    } catch {
      /* another session start is deleting it too */
    }
  }
}
