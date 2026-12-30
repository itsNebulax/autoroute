import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function describeDevice(id, cb) {
  db.find('devices', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('device ' + id));
    db.find('users', row.ownerId, (err2, owner) => {
      if (err2) return cb(err2);
      cb(null, row.label + ' (' + (owner ? owner.name : 'nobody') + ')');
    });
  });
}
