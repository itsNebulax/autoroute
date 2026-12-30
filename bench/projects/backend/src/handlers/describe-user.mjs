import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function describeUser(id, cb) {
  db.find('users', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('user ' + id));
    db.find('users', row.ownerId, (err2, owner) => {
      if (err2) return cb(err2);
      cb(null, row.name + ' (' + (owner ? owner.name : 'nobody') + ')');
    });
  });
}
