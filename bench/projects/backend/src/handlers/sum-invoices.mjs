import { db } from '../db.mjs';

export function sumInvoices(ids, cb) {
  let total = 0;
  let left = ids.length;
  if (!left) return cb(null, 0);
  for (const id of ids)
    db.find('invoices', id, (err, row) => {
      if (err) return cb(err);
      total += row?.amount ?? 0;
      if (--left === 0) cb(null, total);
    });
}
