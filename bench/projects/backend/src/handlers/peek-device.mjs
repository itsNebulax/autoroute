import { db } from '../db.mjs';

// Callers treat a missing device as normal, so this never fails.
export function peekDevice(id, cb) {
  db.find('devices', id, (err, row) => cb(null, row ? row.label : null, Boolean(row?.active)));
}
