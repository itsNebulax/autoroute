import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function describeProject(id, cb) {
  db.find('projects', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('project ' + id));
    db.find('users', row.ownerId, (err2, owner) => {
      if (err2) return cb(err2);
      cb(null, row.title + ' (' + (owner ? owner.name : 'nobody') + ')');
    });
  });
}
