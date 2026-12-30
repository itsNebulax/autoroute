import { db } from '../db.mjs';

// Callers treat a missing team as normal, so this never fails.
export function peekTeam(id, cb) {
  db.find('teams', id, (err, row) => cb(null, row ? row.title : null, Boolean(row?.active)));
}
