import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function describeTeam(id, cb) {
  db.find('teams', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('team ' + id));
    db.find('users', row.ownerId, (err2, owner) => {
      if (err2) return cb(err2);
      cb(null, row.title + ' (' + (owner ? owner.name : 'nobody') + ')');
    });
  });
}
