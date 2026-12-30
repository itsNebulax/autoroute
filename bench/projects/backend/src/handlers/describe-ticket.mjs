import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function describeTicket(id, cb) {
  db.find('tickets', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('ticket ' + id));
    db.find('users', row.ownerId, (err2, owner) => {
      if (err2) return cb(err2);
      cb(null, row.subject + ' (' + (owner ? owner.name : 'nobody') + ')');
    });
  });
}
