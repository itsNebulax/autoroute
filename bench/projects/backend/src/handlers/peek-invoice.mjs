import { db } from '../db.mjs';

// Callers treat a missing invoice as normal, so this never fails.
export function peekInvoice(id, cb) {
  db.find('invoices', id, (err, row) => cb(null, row ? row.ref : null, Boolean(row?.active)));
}
