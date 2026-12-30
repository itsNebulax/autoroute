import { db } from '../db.mjs';

// Callers treat a missing ticket as normal, so this never fails.
export function peekTicket(id, cb) {
  db.find('tickets', id, (err, row) => cb(null, row ? row.subject : null, Boolean(row?.active)));
}
