import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function getInvoice(id, cb) {
  db.find('invoices', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('invoice ' + id));
    cb(null, row);
  });
}
