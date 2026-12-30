import { db } from '../db.mjs';

export function listInvoices(ownerId, options, cb) {
  if (typeof options === 'function') {
    cb = options;
    options = {};
  }
  db.where('invoices', (r) => r.ownerId === ownerId && (options.all || r.active), (err, rows) => {
    if (err) return cb(err);
    cb(null, rows.map((r) => r.ref));
  });
}
