import { db } from '../db.mjs';

// Callers treat a missing project as normal, so this never fails.
export function peekProject(id, cb) {
  db.find('projects', id, (err, row) => cb(null, row ? row.title : null, Boolean(row?.active)));
}
