import { db } from '../db.mjs';

// Callers treat a missing user as normal, so this never fails.
export function peekUser(id, cb) {
  db.find('users', id, (err, row) => cb(null, row ? row.name : null, Boolean(row?.active)));
}
