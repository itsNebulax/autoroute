import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function getUser(id, cb) {
  db.find('users', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('user ' + id));
    cb(null, row);
  });
}
