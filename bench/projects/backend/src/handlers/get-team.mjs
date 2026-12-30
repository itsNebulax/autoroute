import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function getTeam(id, cb) {
  db.find('teams', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('team ' + id));
    cb(null, row);
  });
}
