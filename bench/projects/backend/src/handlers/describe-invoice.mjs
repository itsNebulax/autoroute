import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function describeInvoice(id, cb) {
  db.find('invoices', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('invoice ' + id));
    db.find('users', row.ownerId, (err2, owner) => {
      if (err2) return cb(err2);
      cb(null, row.ref + ' (' + (owner ? owner.name : 'nobody') + ')');
    });
  });
}
